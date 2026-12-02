import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './index.ts';

describe('loadConfig', () => {
  it('applies the documented defaults', () => {
    expect(loadConfig({})).toEqual({
      llmBaseUrl: 'http://127.0.0.1:8080',
      llmModel: 'local-model',
      llmTimeoutMs: 60_000,
      llmMaxTokens: 300,
      llmQueueMax: 3,
      llmDisableThinking: true,
    });
  });

  it('reads overrides from the injected environment source', () => {
    const config = loadConfig({
      LLM_BASE_URL: 'http://127.0.0.1:9090/',
      LLM_MODEL: 'qwen3-14b-abliterated',
      LLM_TIMEOUT_MS: '1500',
      LLM_MAX_TOKENS: '120',
      LLM_QUEUE_MAX: '0',
      LLM_DISABLE_THINKING: 'false',
    });

    expect(config).toEqual({
      llmBaseUrl: 'http://127.0.0.1:9090/',
      llmModel: 'qwen3-14b-abliterated',
      llmTimeoutMs: 1500,
      llmMaxTokens: 120,
      llmQueueMax: 0,
      llmDisableThinking: false,
    });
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
});
