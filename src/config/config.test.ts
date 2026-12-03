import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './index.ts';

const DEFAULTS = {
  llmBaseUrl: 'http://127.0.0.1:8080',
  llmModel: 'local-model',
  llmTimeoutMs: 60_000,
  llmMaxTokens: 300,
  llmQueueMax: 3,
  llmDisableThinking: true,
  allowedChats: [],
  botPrefix: '!bot',
  historyMaxMessages: 20,
  contextTokenBudget: 3000,
  replyMaxChars: 1200,
  ratePerUserPerMinute: 3,
  rateGlobalPerMinute: 10,
  logLevel: 'info',
  logFile: 'logs/app.log',
  waAuthDir: 'auth',
  botIds: [],
  adminIds: [],
};

describe('loadConfig', () => {
  it('applies the documented defaults', () => {
    expect(loadConfig({})).toEqual(DEFAULTS);
  });

  it('reads overrides from the injected environment source', () => {
    const config = loadConfig({
      LLM_BASE_URL: 'http://127.0.0.1:9090/',
      LLM_MODEL: 'qwen3-14b-abliterated',
      LLM_TIMEOUT_MS: '1500',
      LLM_MAX_TOKENS: '120',
      LLM_QUEUE_MAX: '0',
      LLM_DISABLE_THINKING: 'false',
      BOT_PREFIX: '!colega',
      REPLY_MAX_CHARS: '600',
      LOG_LEVEL: 'debug',
    });

    expect(config).toMatchObject({
      llmBaseUrl: 'http://127.0.0.1:9090/',
      llmModel: 'qwen3-14b-abliterated',
      llmTimeoutMs: 1500,
      llmMaxTokens: 120,
      llmQueueMax: 0,
      llmDisableThinking: false,
      botPrefix: '!colega',
      replyMaxChars: 600,
      logLevel: 'debug',
    });
  });

  it('splits the allowlist on commas and trims every entry', () => {
    expect(
      loadConfig({ ALLOWED_GROUPS: ' 120363000000000001@g.us , 120363000000000002@g.us ' })
        .allowedChats,
    ).toEqual(['120363000000000001@g.us', '120363000000000002@g.us']);
  });

  it('keeps an empty allowlist empty, so nothing may be sent', () => {
    expect(loadConfig({ ALLOWED_GROUPS: ' , ' }).allowedChats).toEqual([]);
  });

  it('rejects a value that is not a url', () => {
    expect(() => loadConfig({ LLM_BASE_URL: 'not a url' })).toThrow(ConfigError);
  });

  it('rejects a timeout that is not a number, naming the variable', () => {
    expect(() => loadConfig({ LLM_TIMEOUT_MS: 'soon' })).toThrow(/LLM_TIMEOUT_MS/);
  });

  it('rejects a negative queue size', () => {
    expect(() => loadConfig({ LLM_QUEUE_MAX: '-1' })).toThrow(/LLM_QUEUE_MAX/);
  });

  it('reads the whatsapp session dir and an optional pairing number', () => {
    const config = loadConfig({ WA_AUTH_DIR: 'auth-test', WA_PHONE_NUMBER: '34600000009' });

    expect(config.waAuthDir).toBe('auth-test');
    expect(config.waPhoneNumber).toBe('34600000009');
  });

  it('reads the administrator allowlist', () => {
    const config = loadConfig({ ADMIN_IDS: ' 34600000001@s.whatsapp.net , 34600000002 ' });

    expect(config.adminIds).toEqual(['34600000001@s.whatsapp.net', '34600000002']);
  });

  it('rejects an unknown log level', () => {
    expect(() => loadConfig({ LOG_LEVEL: 'verbose' })).toThrow(/LOG_LEVEL/);
  });
});
