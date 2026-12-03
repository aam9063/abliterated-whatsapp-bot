import { describe, expect, it } from 'vitest';
import { isAllowedChat, shapeOutput } from './output.ts';

const ALLOWED_CHATS = ['chat-1@g.us', 'chat-2@g.us'];
const SHORT_TEXT = '  hola colega  ';
const TRIMMED_SHORT_TEXT = 'hola colega';

describe('shapeOutput', () => {
  it('returns short text trimmed and unchanged', () => {
    expect(shapeOutput(SHORT_TEXT, { maxChars: 20 })).toBe(TRIMMED_SHORT_TEXT);
  });

  it('cuts long text to exactly maxChars characters ending with the ellipsis', () => {
    const longText = 'abcdefghij';
    const shaped = shapeOutput(longText, { maxChars: 5 });

    expect(shaped).toHaveLength(5);
    expect(shaped).toBe('abcd…');
  });

  it('throws RangeError when maxChars is below the minimum', () => {
    expect(() => shapeOutput(TRIMMED_SHORT_TEXT, { maxChars: 1 })).toThrow(RangeError);
  });
});

describe('isAllowedChat', () => {
  it('accepts a chat that is in the allowlist', () => {
    expect(isAllowedChat('chat-1@g.us', ALLOWED_CHATS)).toBe(true);
  });

  it('rejects a chat that is not in the allowlist', () => {
    expect(isAllowedChat('unknown@g.us', ALLOWED_CHATS)).toBe(false);
  });

  it('rejects everything when the allowlist is empty', () => {
    expect(isAllowedChat('chat-1@g.us', [])).toBe(false);
  });
});
