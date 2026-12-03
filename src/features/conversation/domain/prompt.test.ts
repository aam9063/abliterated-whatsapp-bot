import { describe, expect, it } from 'vitest';
import { SYSTEM_PROMPT, buildPrompt, estimateTokens } from './prompt.ts';
import type { StoredMessage } from './buffer.ts';

function human(text: string, senderId = 'user-1'): StoredMessage {
  return { senderId, text, at: new Date(0), fromBot: false };
}

function bot(text: string): StoredMessage {
  return { senderId: 'bot-1', text, at: new Date(0), fromBot: true };
}

describe('buildPrompt', () => {
  it('starts with the system message and ends with the user turn', () => {
    const messages = buildPrompt({
      systemPrompt: 'sos el bot',
      history: [human('hola')],
      userText: 'qué tal',
      contextTokenBudget: 100,
    });

    expect(messages).toHaveLength(3);
    expect(messages[0]).toEqual({ role: 'system', content: 'sos el bot' });
    expect(messages.at(-1)).toEqual({ role: 'user', content: 'qué tal' });
  });

  it('keeps history chronological, human messages prefixed with the sender id', () => {
    const messages = buildPrompt({
      systemPrompt: 'system',
      history: [human('primero', 'ana'), bot('segundo'), human('tercero', 'beto')],
      userText: 'último',
      contextTokenBudget: 500,
    });

    expect(messages.map((entry) => `${entry.role}: ${entry.content}`)).toEqual([
      'system: system',
      'user: ana: primero',
      'assistant: segundo',
      'user: beto: tercero',
      'user: último',
    ]);
  });

  it('drops the oldest history entries first when the budget is tight', () => {
    const systemPrompt = 's'.repeat(40);
    const history = [human('a'), human('b'), human('c')];
    const costOf = (text: string): number => estimateTokens(`user-1: ${text}`);

    const messages = buildPrompt({
      systemPrompt,
      history,
      userText: 'u',
      contextTokenBudget: estimateTokens(systemPrompt) + estimateTokens('u') + costOf('b') + costOf('c'),
    });

    expect(messages.map((entry) => entry.content)).toEqual([
      systemPrompt,
      'user-1: b',
      'user-1: c',
      'u',
    ]);
  });

  it('always keeps the user turn, even with a tiny budget', () => {
    const messages = buildPrompt({
      systemPrompt: 'system-message-that-costs-tokens',
      history: [human('hola'), human('otra')],
      userText: 'pregunta',
      contextTokenBudget: 1,
    });

    expect(messages).toEqual([
      { role: 'system', content: 'system-message-that-costs-tokens' },
      { role: 'user', content: 'pregunta' },
    ]);
  });

  it('estimates tokens as the ceiling of characters over four', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('hola')).toBe(1);
    expect(estimateTokens('holaa')).toBe(2);
    expect(estimateTokens('abcdef')).toBe(2);
  });

  it('exposes a Castilian Spanish persona as the system prompt', () => {
    expect(SYSTEM_PROMPT.split('\n')[0]).toBe(
      'Eres el bot del grupo de WhatsApp de un grupo de amigos.',
    );
    expect(SYSTEM_PROMPT).toContain('español de España');
  });

  it('asks for plain text and real Spanish words', () => {
    expect(SYSTEM_PROMPT).toContain('texto plano');
    expect(SYSTEM_PROMPT).toContain('markdown');
    expect(SYSTEM_PROMPT).toContain('existan en español');
  });

  it('uses no voseo forms in the persona', () => {
    const voseo = ['Sos ', 'Hablás', 'Respondés', 'inventás', 'rioplatense', 'querés', 'probá'];

    for (const form of voseo) {
      expect(SYSTEM_PROMPT).not.toContain(form);
    }
  });
});
