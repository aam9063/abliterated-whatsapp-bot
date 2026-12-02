import type { LlmClient, LlmRequest, LlmResult } from '../domain/ports.ts';

export interface FakeLlm extends LlmClient {
  readonly requests: readonly LlmRequest[];
}

export function createFakeLlm(replies: readonly string[], failure?: LlmResult): FakeLlm {
  const requests: LlmRequest[] = [];
  let cursor = 0;

  return {
    requests,
    complete(request: LlmRequest): Promise<LlmResult> {
      requests.push(request);

      if (failure !== undefined) {
        return Promise.resolve(failure);
      }

      const reply = replies[cursor % Math.max(replies.length, 1)] ?? '';
      cursor += 1;

      return Promise.resolve({ ok: true, text: reply });
    },
  };
}
