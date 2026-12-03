import { describe, expect, it } from 'vitest';
import { createFakeLlm } from './fake-llm.ts';

const REQUEST = {
  messages: [{ role: 'user' as const, content: 'hola' }],
  maxTokens: 120,
};

describe('createFakeLlm', () => {
  it('returns the scripted replies in order and cycles at the end', async () => {
    const llm = createFakeLlm(['uno', 'dos']);

    await expect(llm.complete(REQUEST)).resolves.toEqual({ ok: true, text: 'uno' });
    await expect(llm.complete(REQUEST)).resolves.toEqual({ ok: true, text: 'dos' });
    await expect(llm.complete(REQUEST)).resolves.toEqual({ ok: true, text: 'uno' });
  });

  it('records every request it receives', async () => {
    const llm = createFakeLlm(['uno']);

    await llm.complete(REQUEST);

    expect(llm.requests).toEqual([REQUEST]);
  });

  it('returns the configured failure without a scripted reply', async () => {
    const llm = createFakeLlm([], { ok: false, reason: 'timeout' });

    await expect(llm.complete(REQUEST)).resolves.toEqual({ ok: false, reason: 'timeout' });
  });

  it('answers with an empty string when no reply is scripted', async () => {
    const llm = createFakeLlm([]);

    await expect(llm.complete(REQUEST)).resolves.toEqual({ ok: true, text: '' });
  });
});
