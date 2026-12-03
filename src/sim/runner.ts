import { createBot } from '../app.ts';
import type { AppConfig } from '../config/index.ts';
import type { LlmClient } from '../features/llm/index.ts';
import {
  createSendToChat,
  type FakeTransport,
} from '../features/transport-whatsapp/index.ts';
import { fixedClock } from '../infra/clock.ts';
import type { Clock } from '../infra/clock.ts';
import type { Logger } from '../infra/logger.ts';
import type { Scenario } from './scenario.ts';

export interface RunScenarioOptions {
  readonly scenario: Scenario;
  readonly transport: FakeTransport;
  readonly llm: LlmClient;
  readonly config: AppConfig;
  readonly logger: Logger;
  readonly clock?: Clock;
}

export interface RunScenarioResult {
  readonly transcript: string;
}

function simulationClock(scenario: Scenario, clock: Clock | undefined): Clock {
  if (clock !== undefined) {
    return clock;
  }

  if (scenario.connectedAt !== undefined) {
    return fixedClock(scenario.connectedAt);
  }

  const first = scenario.messages[0];

  return first === undefined ? fixedClock(new Date(0).toISOString()) : fixedClock(first.at);
}

/**
 * Drives a scripted group through the real pipeline: trigger, rate limits, history,
 * prompt assembly, model call and the allowlisted outbound path.
 */
export async function runScenario(options: RunScenarioOptions): Promise<RunScenarioResult> {
  const { scenario } = options;
  const clock = simulationClock(scenario, options.clock);
  const transport = options.transport;
  const config: AppConfig = {
    ...options.config,
    allowedChats: scenario.allowedChats,
    adminIds: scenario.adminIds,
  };
  const bot = createBot({
    config,
    transport,
    sendToChat: createSendToChat((chatId, text) => transport.send(chatId, text), scenario.allowedChats),
    llm: options.llm,
    clock,
    logger: options.logger,
    botIds: scenario.botIds,
  });

  await bot.start();

  const lines: string[] = [`# Scenario: ${scenario.name}`, ''];

  for (const message of scenario.messages) {
    const sentBefore = transport.sent.length;

    lines.push(`> ${message.senderId}: ${message.text}`);

    await transport.deliver({
      chatId: message.chatId,
      senderId: message.senderId,
      text: message.text,
      receivedAt: new Date(message.at),
      fromSelf: message.fromSelf,
      senderIsBot: message.senderIsBot,
      ...(message.mentions === undefined ? {} : { mentions: message.mentions }),
      ...(message.quotedSenderId === undefined ? {} : { quotedSenderId: message.quotedSenderId }),
    });

    const replies = transport.sent.slice(sentBefore);
    const reply = replies[0];

    lines.push(`< bot: ${reply === undefined ? '(sin respuesta)' : reply.text}`, '');
  }

  await bot.stop();

  return { transcript: lines.join('\n') };
}
