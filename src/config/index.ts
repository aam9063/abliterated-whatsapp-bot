import { z } from 'zod';

export type EnvSource = Readonly<Record<string, string | undefined>>;

const chatList = z
  .string()
  .default('')
  .transform((raw) =>
    raw
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0),
  );

const rawSchema = z.object({
  LLM_BASE_URL: z.url().default('http://127.0.0.1:8080'),
  LLM_MODEL: z.string().min(1).default('local-model'),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),
  LLM_MAX_TOKENS: z.coerce.number().int().positive().default(300),
  LLM_QUEUE_MAX: z.coerce.number().int().nonnegative().default(3),
  LLM_DISABLE_THINKING: z.enum(['true', 'false']).default('true'),
  ALLOWED_GROUPS: chatList,
  BOT_PREFIX: z.string().min(1).default('!bot'),
  HISTORY_MAX_MESSAGES: z.coerce.number().int().positive().default(20),
  CONTEXT_TOKEN_BUDGET: z.coerce.number().int().positive().default(3000),
  REPLY_MAX_CHARS: z.coerce.number().int().positive().default(1200),
  RATE_PER_USER_PER_MINUTE: z.coerce.number().int().positive().default(3),
  RATE_GLOBAL_PER_MINUTE: z.coerce.number().int().positive().default(10),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  LOG_FILE: z.string().min(1).default('logs/app.log'),
  WA_AUTH_DIR: z.string().min(1).default('auth'),
  WA_PHONE_NUMBER: z.string().min(5).optional(),
  BOT_IDS: chatList,
  ADMIN_IDS: chatList,
});

export interface AppConfig {
  readonly llmBaseUrl: string;
  readonly llmModel: string;
  readonly llmTimeoutMs: number;
  readonly llmMaxTokens: number;
  readonly llmQueueMax: number;
  readonly llmDisableThinking: boolean;
  readonly allowedChats: readonly string[];
  readonly botPrefix: string;
  readonly historyMaxMessages: number;
  readonly contextTokenBudget: number;
  readonly replyMaxChars: number;
  readonly ratePerUserPerMinute: number;
  readonly rateGlobalPerMinute: number;
  readonly logLevel: string;
  readonly logFile: string;
  readonly waAuthDir: string;
  readonly waPhoneNumber?: string;
  readonly botIds: readonly string[];
  readonly adminIds: readonly string[];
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
    ALLOWED_GROUPS: env['ALLOWED_GROUPS'],
    BOT_PREFIX: env['BOT_PREFIX'],
    HISTORY_MAX_MESSAGES: env['HISTORY_MAX_MESSAGES'],
    CONTEXT_TOKEN_BUDGET: env['CONTEXT_TOKEN_BUDGET'],
    REPLY_MAX_CHARS: env['REPLY_MAX_CHARS'],
    RATE_PER_USER_PER_MINUTE: env['RATE_PER_USER_PER_MINUTE'],
    RATE_GLOBAL_PER_MINUTE: env['RATE_GLOBAL_PER_MINUTE'],
    LOG_LEVEL: env['LOG_LEVEL'],
    LOG_FILE: env['LOG_FILE'],
    WA_AUTH_DIR: env['WA_AUTH_DIR'],
    WA_PHONE_NUMBER: env['WA_PHONE_NUMBER'],
    BOT_IDS: env['BOT_IDS'],
    ADMIN_IDS: env['ADMIN_IDS'],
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
    allowedChats: parsed.data.ALLOWED_GROUPS,
    botPrefix: parsed.data.BOT_PREFIX,
    historyMaxMessages: parsed.data.HISTORY_MAX_MESSAGES,
    contextTokenBudget: parsed.data.CONTEXT_TOKEN_BUDGET,
    replyMaxChars: parsed.data.REPLY_MAX_CHARS,
    ratePerUserPerMinute: parsed.data.RATE_PER_USER_PER_MINUTE,
    rateGlobalPerMinute: parsed.data.RATE_GLOBAL_PER_MINUTE,
    logLevel: parsed.data.LOG_LEVEL,
    logFile: parsed.data.LOG_FILE,
    waAuthDir: parsed.data.WA_AUTH_DIR,
    botIds: parsed.data.BOT_IDS,
    adminIds: parsed.data.ADMIN_IDS,
    ...(parsed.data.WA_PHONE_NUMBER === undefined
      ? {}
      : { waPhoneNumber: parsed.data.WA_PHONE_NUMBER }),
  };
}
