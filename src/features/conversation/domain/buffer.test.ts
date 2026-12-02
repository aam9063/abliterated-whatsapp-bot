import { describe, expect, it } from 'vitest';
import { createConversationBuffer } from './buffer.ts';
import type { StoredMessage } from './buffer.ts';

function message(text: string, senderId = 'user-1', fromBot = false): StoredMessage {
  return { senderId, text, at: new Date(0), fromBot };
}

describe('createConversationBuffer', () => {
  it('keeps at most maxMessages, dropping the oldest', () => {
    const buffer = createConversationBuffer(3);

    for (const text of ['a', 'b', 'c', 'd', 'e']) {
      buffer.append('chat-1', message(text));
    }

    expect(buffer.recent('chat-1').map((stored) => stored.text)).toEqual(['c', 'd', 'e']);
    expect(buffer.size('chat-1')).toBe(3);
  });

  it('keeps one independent ring per chat', () => {
    const buffer = createConversationBuffer(3);

    buffer.append('chat-1', message('a'));
    buffer.append('chat-2', message('b'));
    buffer.append('chat-1', message('c'));

    expect(buffer.recent('chat-1').map((stored) => stored.text)).toEqual(['a', 'c']);
    expect(buffer.recent('chat-2').map((stored) => stored.text)).toEqual(['b']);
    expect(buffer.size('chat-1')).toBe(2);
    expect(buffer.size('chat-2')).toBe(1);
  });

  it('returns history in chronological order', () => {
    const buffer = createConversationBuffer(10);
    const earlier = message('earlier');
    const later = { ...message('later'), at: new Date(1) };

    buffer.append('chat-1', later);
    buffer.append('chat-1', earlier);

    expect(buffer.recent('chat-1').map((stored) => stored.text)).toEqual(['later', 'earlier']);
  });

  it('recent returns a copy: snapshots stay independent of later appends', () => {
    const buffer = createConversationBuffer(3);
    buffer.append('chat-1', message('a'));

    const before = buffer.recent('chat-1');
    expect(buffer.recent('chat-1')).not.toBe(before);

    buffer.append('chat-1', message('b'));

    expect(before.map((stored) => stored.text)).toEqual(['a']);
    expect(buffer.recent('chat-1').map((stored) => stored.text)).toEqual(['a', 'b']);
    expect(buffer.size('chat-1')).toBe(2);
  });

  it('reports an unknown chat as empty', () => {
    const buffer = createConversationBuffer(3);

    expect(buffer.recent('chat-unknown')).toEqual([]);
    expect(buffer.size('chat-unknown')).toBe(0);
  });

  it('throws a RangeError when maxMessages is below 1', () => {
    expect(() => createConversationBuffer(0)).toThrow(RangeError);
    expect(() => createConversationBuffer(-1)).toThrow(RangeError);
  });
});
