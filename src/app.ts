import type { AppConfig } from './config/index.ts';
import {
  SYSTEM_PROMPT,
  buildPrompt,
  createConversationBuffer,
} from './features/conversation/index.ts';
import { adminReply, isAdministrator, parseAdminCommand } from './features/admin/index.ts';
import type { AdminStatus } from './features/admin/index.ts';
import { createRateLimiter, shapeOutput } from './features/guardrails/index.ts';
import type { LlmFailureReason } from './features/llm/index.ts';
import { decideInvocation } from './features/trigger/index.ts';
import { ChatNotAllowedError, type ChatSender, type IncomingMessage, type Transport } from './features/transport-whatsapp/index.ts';
import type { Clock } from './infra/clock.ts';
import type { Logger } from './infra/logger.ts';
import type { LlmClient } from './features/llm/index.ts';

const BOT_SENDER_ID = 'bot';

const EMPTY_INVOCATION_PROMPT = 'Preséntate en una frase corta.';

const FAILURE_REPLIES: Readonly<Record<LlmFailureReason, string>> = {
  busy: 'Estoy ocupado con otra respuesta, prueba en un rato.',
  timeout: 'Me he quedado pensando y no he llegado a responder.',
  unavailable: 'No puedo hablar con el modelo ahora mismo.',
};

export interface BotOptions {
  readonly config: AppConfig;
  readonly transport: Transport;
  readonly sendToChat: ChatSender;
  readonly llm: LlmClient;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly botIds: readonly string[];
}

export interface Bot {
  start(): Promise<void>;
  stop(): Promise<void>;
  handle(message: IncomingMessage): Promise<void>;
}

export function createBot(options: BotOptions): Bot {
  const { config } = options;
  const conversations = createConversationBuffer(config.historyMaxMessages);
  const limiter = createRateLimiter(
    {
      perUserPerMinute: config.ratePerUserPerMinute,
      globalPerMinute: config.rateGlobalPerMinute,
    },
    options.clock,
  );

  let connectedAt = options.clock.now();
  let paused = false;
  let answered = 0;
  let ignored = 0;
  let rateLimited = 0;

  const status = (): AdminStatus => ({ paused, answered, ignored, rateLimited });

  const deliver = async (
    chatId: string,
    text: string,
    context: { readonly senderId: string; readonly kind: 'reply' | 'notice' },
  ): Promise<boolean> => {
    try {
      await options.sendToChat(chatId, text);
      options.logger.info({ ...context, chatId, chars: text.length }, 'outbound message sent');
      return true;
    } catch (error) {
      if (error instanceof ChatNotAllowedError) {
        options.logger.warn({ chatId, kind: context.kind }, 'outbound message refused');
        return false;
      }

      options.logger.error({ chatId, kind: context.kind }, 'outbound message failed');
      return false;
    }
  };

  const handleMessage = async (message: IncomingMessage): Promise<void> => {
    const decision = decideInvocation({
      message,
      prefix: config.botPrefix,
      botIds: options.botIds,
      allowedChats: config.allowedChats,
      connectedAt,
    });

    if (!decision.invoked) {
      options.logger.debug(
        { chatId: message.chatId, reason: decision.reason },
        'message ignored',
      );
      return;
    }

    const command = parseAdminCommand(decision.text);

    if (command.kind === 'admin') {
      if (!isAdministrator(message.senderId, config.adminIds)) {
        ignored += 1;
        options.logger.info(
          { chatId: message.chatId, senderId: message.senderId, action: command.action },
          'admin command from a non administrator ignored',
        );

        return;
      }

      if (command.action === 'pause') {
        paused = true;
      }

      if (command.action === 'resume') {
        paused = false;
      }

      options.logger.info({ action: command.action, paused }, 'admin command applied');

      await deliver(message.chatId, adminReply(command.action, status()), {
        senderId: message.senderId,
        kind: 'notice',
      });

      return;
    }

    if (paused) {
      ignored += 1;
      options.logger.debug({ chatId: message.chatId }, 'invocation ignored while paused');

      return;
    }

    const rate = limiter.check({ chatId: message.chatId, senderId: message.senderId });

    if (!rate.allowed) {
      rateLimited += 1;
      options.logger.info(
        { chatId: message.chatId, senderId: message.senderId, reason: rate.reason },
        'invocation rate limited',
      );
      return;
    }

    const history = conversations.recent(message.chatId);
    const userText = decision.text.length > 0 ? decision.text : EMPTY_INVOCATION_PROMPT;

    conversations.append(message.chatId, {
      senderId: message.senderId,
      text: userText,
      at: message.receivedAt,
      fromBot: false,
    });

    const messages = buildPrompt({
      systemPrompt: SYSTEM_PROMPT,
      history,
      userText,
      contextTokenBudget: config.contextTokenBudget,
    });

    try {
      await options.transport.notifyTyping(message.chatId);
    } catch (error) {
      options.logger.debug(
        { chatId: message.chatId, name: error instanceof Error ? error.name : 'unknown' },
        'typing signal failed',
      );
    }

    const result = await options.llm.complete({
      messages,
      maxTokens: config.llmMaxTokens,
    });

    if (!result.ok) {
      options.logger.warn(
        { chatId: message.chatId, reason: result.reason },
        'model call failed',
      );
      await deliver(message.chatId, FAILURE_REPLIES[result.reason], {
        senderId: message.senderId,
        kind: 'notice',
      });
      return;
    }

    const text = shapeOutput(result.text, { maxChars: config.replyMaxChars });

    if (text.length === 0) {
      options.logger.debug({ chatId: message.chatId }, 'empty model reply dropped');
      return;
    }

    const delivered = await deliver(message.chatId, text, {
      senderId: message.senderId,
      kind: 'reply',
    });

    if (delivered) {
      answered += 1;
      conversations.append(message.chatId, {
        senderId: BOT_SENDER_ID,
        text,
        at: options.clock.now(),
        fromBot: true,
      });
    }
  };

  // WHY: the transport never awaits this handler, so a rejection here becomes an unhandled
  // rejection and, on the real WhatsApp socket, a process crash.
  const handle = async (message: IncomingMessage): Promise<void> => {
    try {
      await handleMessage(message);
    } catch (error) {
      const name = error instanceof Error ? error.name : 'unknown';
      options.logger.error({ chatId: message.chatId, name }, 'message handler failed');
    }
  };

  return {
    handle,
    start: async () => {
      connectedAt = options.clock.now();
      options.transport.onMessage(handle);
      await options.transport.start();
    },
    stop: async () => {
      await options.transport.stop();
    },
  };
}
