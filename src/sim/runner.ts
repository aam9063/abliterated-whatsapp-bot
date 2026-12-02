import type { LlmClient, LlmFailureReason } from '../features/llm/index.ts';
import type { FakeTransport, IncomingMessage } from '../features/transport-whatsapp/index.ts';
import { SIM_SYSTEM_PROMPT } from './persona.ts';
import type { Scenario } from './scenario.ts';

const FAILURE_REPLIES: Readonly<Record<LlmFailureReason, string>> = {
  busy: 'Estoy ocupado con otra respuesta, probá en un rato.',
  timeout: 'Me colgué pensando, no llegué a responder.',
  unavailable: 'No puedo hablar con el modelo ahora mismo.',
};

export interface RunScenarioOptions {
  readonly scenario: Scenario;
  readonly transport: FakeTransport;
  readonly llm: LlmClient;
  readonly maxTokens: number;
}

export interface RunScenarioResult {
  readonly transcript: string;
}

export function createMessageHandler(
  llm: LlmClient,
  transport: FakeTransport,
  options: { readonly systemPrompt: string; readonly maxTokens: number },
) {
  return async (message: IncomingMessage): Promise<void> => {
    const result = await llm.complete({
      messages: [
        { role: 'system', content: options.systemPrompt },
        { role: 'user', content: message.text },
      ],
      maxTokens: options.maxTokens,
    });

    await transport.send(message.chatId, result.ok ? result.text : FAILURE_REPLIES[result.reason]);
  };
}

export async function runScenario(options: RunScenarioOptions): Promise<RunScenarioResult> {
  const systemPrompt = options.scenario.systemPrompt ?? SIM_SYSTEM_PROMPT;
  const handler = createMessageHandler(options.llm, options.transport, {
    systemPrompt,
    maxTokens: options.maxTokens,
  });

  options.transport.onMessage(handler);
  await options.transport.start();

  const lines: string[] = [`# Scenario: ${options.scenario.name}`, ''];

  for (const [index, message] of options.scenario.messages.entries()) {
    lines.push(`> ${message.senderId}: ${message.text}`);
    await options.transport.deliver({
      chatId: message.chatId,
      senderId: message.senderId,
      text: message.text,
      receivedAt: new Date(message.at),
      fromSelf: false,
    });

    const reply = options.transport.sent[index];
    lines.push(`< bot: ${reply === undefined ? '(sin respuesta)' : reply.text}`, '');
  }

  await options.transport.stop();

  return { transcript: lines.join('\n') };
}
