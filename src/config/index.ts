import { z } from 'zod';

export type EnvSource = Readonly<Record<string, string | undefined>>;

const rawSchema = z.object({
  LLM_BASE_URL: z.url().default('http://127.0.0.1:8080'),
  LLM_MODEL: z.string().min(1).default('local-model'),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),
  LLM_MAX_TOKENS: z.coerce.number().int().positive().default(300),
  LLM_QUEUE_MAX: z.coerce.number().int().nonnegative().default(3),
  LLM_DISABLE_THINKING: z.enum(['true', 'false']).default('true'),
});

export interface AppConfig {
  readonly llmBaseUrl: string;
  readonly llmModel: string;
  readonly llmTimeoutMs: number;
  readonly llmMaxTokens: number;
  readonly llmQueueMax: number;
  readonly llmDisableThinking: boolean;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export function loadConfig(env: EnvSource = process.env): AppConfig {
  const parsed = rawSchema.safeParse({
    LLM_BASE_URL: env['LLM_BASE_URL'],
    LLM_MODEL: env['LLM_MODEL'],
    LLM_TIMEOUT_MS: env['LLM_TIMEOUT_MS'],
    LLM_MAX_TOKENS: env['LLM_MAX_TOKENS'],
    LLM_QUEUE_MAX: env['LLM_QUEUE_MAX'],
    LLM_DISABLE_THINKING: env['LLM_DISABLE_THINKING'],
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new ConfigError(`Invalid environment configuration: ${details}`);
  }

  return {
    llmBaseUrl: parsed.data.LLM_BASE_URL,
    llmModel: parsed.data.LLM_MODEL,
    llmTimeoutMs: parsed.data.LLM_TIMEOUT_MS,
    llmMaxTokens: parsed.data.LLM_MAX_TOKENS,
    llmQueueMax: parsed.data.LLM_QUEUE_MAX,
    llmDisableThinking: parsed.data.LLM_DISABLE_THINKING === 'true',
  };
}
