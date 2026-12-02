import { z } from 'zod';
import type { LlmClient, LlmFailureReason, LlmRequest, LlmResult } from '../domain/ports.ts';
import { QueueFullError, createQueue } from '../domain/queue.ts';
import { buildChatCompletionBody } from '../domain/request.ts';
import { stripThinking } from '../domain/strip-thinking.ts';

const completionSchema = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string() }) }))
    .min(1),
});

export interface HttpLlmClientOptions {
  readonly baseUrl: string;
  readonly model: string;
  readonly timeoutMs: number;
  readonly queueMax: number;
  readonly disableThinking: boolean;
  readonly fetchImpl?: typeof fetch;
}

function failureReason(error: unknown): LlmFailureReason {
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
    return 'timeout';
  }
  return 'unavailable';
}

export function createHttpLlmClient(options: HttpLlmClientOptions): LlmClient {
  const queue = createQueue(options.queueMax);
  const performFetch = options.fetchImpl ?? globalThis.fetch;
  const endpoint = new URL('/v1/chat/completions', options.baseUrl);

  async function call(request: LlmRequest): Promise<LlmResult> {
    const body = buildChatCompletionBody(request, {
      model: options.model,
      disableThinking: options.disableThinking,
    });

    try {
      const response = await performFetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(options.timeoutMs),
      });

      if (!response.ok) {
        return { ok: false, reason: 'unavailable' };
      }

      const parsed = completionSchema.safeParse(await response.json());
      const completion = parsed.success ? parsed.data.choices[0] : undefined;

      if (completion === undefined) {
        return { ok: false, reason: 'unavailable' };
      }

      return { ok: true, text: stripThinking(completion.message.content) };
    } catch (error) {
      return { ok: false, reason: failureReason(error) };
    }
  }

  return {
    async complete(request: LlmRequest): Promise<LlmResult> {
      try {
        return await queue.run(() => call(request));
      } catch (error) {
        if (error instanceof QueueFullError) {
          return { ok: false, reason: 'busy' };
        }
        throw error;
      }
    },
  };
}
