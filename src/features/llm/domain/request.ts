import type { ChatMessage, LlmRequest } from './ports.ts';

export interface ChatCompletionBody {
  readonly model: string;
  readonly messages: readonly ChatMessage[];
  readonly max_tokens: number;
  readonly stream: false;
  readonly chat_template_kwargs?: { readonly enable_thinking: boolean };
}

export interface BuildBodyOptions {
  readonly model: string;
  readonly disableThinking: boolean;
}

export function buildChatCompletionBody(
  request: LlmRequest,
  options: BuildBodyOptions,
): ChatCompletionBody {
  return {
    model: options.model,
    messages: request.messages,
    max_tokens: request.maxTokens,
    stream: false,
    ...(options.disableThinking
      ? { chat_template_kwargs: { enable_thinking: false } }
      : {}),
  };
}
