import type { IncomingMessage } from '../../transport-whatsapp/index.ts';

/** Everything the invocation rule needs from composition and the current message. */
export interface InvocationRequest {
  readonly message: IncomingMessage;
  readonly prefix: string;
  readonly botIds: readonly string[];
  readonly allowedChats: readonly string[];
  readonly connectedAt: Date;
}

export type InvocationReason =
  | 'self'
  | 'bot'
  | 'stale'
  | 'chat-not-allowed'
  | 'not-addressed';

export type InvocationDecision =
  | { readonly invoked: false; readonly reason: InvocationReason }
  | { readonly invoked: true; readonly via: 'prefix' | 'mention' | 'reply'; readonly text: string };

const MENTION_TOKEN_PREFIX = '@';

/**
 * Removes every bot mention token (`@` plus the id) and trims the result, so the model
 * never receives a dangling `@<bot id>` as part of the user turn.
 */
function stripBotMentions(text: string, botIds: readonly string[]): string {
  const withoutMentions = botIds.reduce(
    (current, botId) => current.replaceAll(MENTION_TOKEN_PREFIX + botId, ''),
    text,
  );

  return withoutMentions.trim();
}

/**
 * Decides whether a message addresses the bot, applying the rejection rules
 * (self, other bot, stale, chat not allowed) before the invocation rules
 * (prefix, mention, reply), in that fixed order, first match wins.
 */
export function decideInvocation(request: InvocationRequest): InvocationDecision {
  const { message, prefix, botIds, allowedChats, connectedAt } = request;

  if (message.fromSelf) {
    return { invoked: false, reason: 'self' };
  }
  if (message.senderIsBot === true) {
    return { invoked: false, reason: 'bot' };
  }
  if (message.receivedAt.getTime() < connectedAt.getTime()) {
    return { invoked: false, reason: 'stale' };
  }
  if (!allowedChats.includes(message.chatId)) {
    return { invoked: false, reason: 'chat-not-allowed' };
  }

  const text = message.text;
  const trimmedStart = text.trimStart();
  if (trimmedStart.toLowerCase().startsWith(prefix.toLowerCase())) {
    return {
      invoked: true,
      via: 'prefix',
      text: stripBotMentions(trimmedStart.slice(prefix.length), botIds),
    };
  }

  if (botIds.some((botId) => message.mentions?.includes(botId) === true)) {
    return { invoked: true, via: 'mention', text: stripBotMentions(text, botIds) };
  }

  if (message.quotedSenderId !== undefined && botIds.includes(message.quotedSenderId)) {
    return { invoked: true, via: 'reply', text: stripBotMentions(text, botIds) };
  }

  return { invoked: false, reason: 'not-addressed' };
}
