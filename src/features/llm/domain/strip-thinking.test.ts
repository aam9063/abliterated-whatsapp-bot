import { describe, expect, it } from 'vitest';
import { stripThinking } from './strip-thinking.ts';

describe('stripThinking', () => {
  it('removes a closed think block and keeps the answer', () => {
    expect(stripThinking('<think>dudando un rato</think>Hola colega')).toBe('Hola colega');
  });

  it('removes every think block in the text', () => {
    expect(stripThinking('<think>uno</think>Hola <think>dos</think>colega')).toBe('Hola colega');
  });

  it('removes an unterminated think block cut by max_tokens', () => {
    expect(stripThinking('Hola<think>me quedé pensando y no')).toBe('Hola');
    expect(stripThinking('<think>me quedé pensando')).toBe('');
  });

  it('leaves text without thinking untouched, trimmed', () => {
    expect(stripThinking('  Hola colega  ')).toBe('Hola colega');
  });

  it('removes a stray closing tag with no opening tag', () => {
    expect(stripThinking('</think>Soy el bot del grupo')).toBe('Soy el bot del grupo');
  });

  it('removes stray closing tags anywhere in the answer', () => {
    expect(stripThinking('Hola </think> colega')).toBe('Hola  colega');
  });

  it('matches the tag case-insensitively', () => {
    expect(stripThinking('<THINK>ruido</THINK>Hola')).toBe('Hola');
  });
});
