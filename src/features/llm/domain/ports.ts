export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  readonly role: ChatRole;
  readonly content: string;
}

export interface LlmRequest {
  readonly messages: readonly ChatMessage[];
  readonly maxTokens: number;
}

export type LlmFailureReason = 'busy' | 'timeout' | 'unavailable';

export type LlmResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly reason: LlmFailureReason };

export interface LlmClient {
  complete(request: LlmRequest): Promise<LlmResult>;
}
