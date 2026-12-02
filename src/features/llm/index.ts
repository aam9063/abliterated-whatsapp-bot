export { createFakeLlm } from './adapters/fake-llm.ts';
export type { FakeLlm } from './adapters/fake-llm.ts';
export { createHttpLlmClient } from './adapters/http-client.ts';
export type { HttpLlmClientOptions } from './adapters/http-client.ts';
export type {
  ChatMessage,
  ChatRole,
  LlmClient,
  LlmFailureReason,
  LlmRequest,
  LlmResult,
} from './domain/ports.ts';
export { stripThinking } from './domain/strip-thinking.ts';
