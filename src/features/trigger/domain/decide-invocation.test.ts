import { describe, expect, it } from 'vitest';
import { decideInvocation } from './decide-invocation.ts';

const CONNECTED_AT = new Date('2026-12-02T10:00:00.000Z');
const AFTER_CONNECTED_AT = new Date('2026-12-02T10:05:00.000Z');
const BEFORE_CONNECTED_AT = new Date('2026-12-02T09:55:00.000Z');

const ALLOWED_CHAT = 'chat-allowed@g.us';
const OTHER_CHAT = 'chat-other@g.us';
const BOT_ID = '111111111';
const OTHER_BOT_ID = '222222222';
const PREFIX = '!colega';

const ALLOWED_CHATS = [ALLOWED_CHAT];
const BOT_IDS = [BOT_ID, OTHER_BOT_ID];

function baseFixture(): {
  chatId: string;
  senderId: string;
  text: string;
  receivedAt: Date;
  fromSelf: boolean;
} {
  return {
    chatId: ALLOWED_CHAT,
    senderId: 'sender-1',
    text: '',
    receivedAt: AFTER_CONNECTED_AT,
    fromSelf: false,
  };
}

describe('decideInvocation', () => {
  it('rule 1: ignores its own message', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), fromSelf: true, text: `${PREFIX} hola` },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: false, reason: 'self' });
  });

  it('rule 2: ignores a message sent by another bot', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), senderIsBot: true, text: `${PREFIX} hola` },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: false, reason: 'bot' });
  });

  it('rule 3: ignores a message that arrived before the connection time', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), text: `${PREFIX} hola`, receivedAt: BEFORE_CONNECTED_AT },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: false, reason: 'stale' });
  });

  it('rule 4: ignores a chat outside the allowlist', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), chatId: OTHER_CHAT, text: `${PREFIX} hola` },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: false, reason: 'chat-not-allowed' });
  });

  it('rule 5: invokes on the prefix and returns the remainder trimmed', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), text: `${PREFIX} hola que tal` },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'prefix', text: 'hola que tal' });
  });

  it('rule 6: invokes on a mention and removes the mention token', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), text: `@${BOT_ID} hola que tal`, mentions: [BOT_ID] },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'mention', text: 'hola que tal' });
  });

  it('rule 6: removes every bot mention token from the text', () => {
    const decision = decideInvocation({
      message: {
        ...baseFixture(),
        text: `@${BOT_ID} @${OTHER_BOT_ID} hola`,
        mentions: [BOT_ID, OTHER_BOT_ID],
      },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'mention', text: 'hola' });
  });

  it('rule 7: invokes when replying to a bot message', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), text: ' hola bot ', quotedSenderId: OTHER_BOT_ID },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'reply', text: 'hola bot' });
  });

  it('removes the bot mention token from a quoted reply too', () => {
    const decision = decideInvocation({
      message: {
        ...baseFixture(),
        text: `@${BOT_ID} y vos qué opinás`,
        quotedSenderId: BOT_ID,
      },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'reply', text: 'y vos qué opinás' });
  });

  it('rule 8: ignores a message that does not address the bot', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), text: 'hola grupo' },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: false, reason: 'not-addressed' });
  });

  it('matches the prefix case-insensitively', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), text: '!Colega hola' },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'prefix', text: 'hola' });
  });

  it('ignores leading spaces before the prefix', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), text: `   ${PREFIX} hola` },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'prefix', text: 'hola' });
  });

  it('invokes with an empty text when only the prefix was typed', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), text: PREFIX },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'prefix', text: '' });
  });

  it('strips a mention rendered as a bare number', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), text: '@34600000009 hola', mentions: ['34600000009@s.whatsapp.net'] },
      prefix: PREFIX,
      botIds: ['34600000009@s.whatsapp.net'],
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'mention', text: 'hola' });
  });

  it('matches a bot id that carries a device suffix against a plain mention', () => {
    const decision = decideInvocation({
      message: { ...baseFixture(), text: '@34600000009 hola', mentions: ['34600000009@s.whatsapp.net'] },
      prefix: PREFIX,
      botIds: ['34600000009:12@s.whatsapp.net'],
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'mention', text: 'hola' });
  });

  it('does not invoke on a mention of somebody who is not the bot', () => {
    const decision = decideInvocation({
      message: {
        ...baseFixture(),
        text: `@999999999 vamos todos`,
        mentions: ['999999999'],
      },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: false, reason: 'not-addressed' });
  });

  it('does not invoke a stale message from an allowed chat even when addressed', () => {
    const decision = decideInvocation({
      message: {
        ...baseFixture(),
        text: `${PREFIX} hola`,
        receivedAt: BEFORE_CONNECTED_AT,
        mentions: [BOT_ID],
        quotedSenderId: BOT_ID,
      },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: false, reason: 'stale' });
  });

  it('prefix wins over mention when both apply', () => {
    const decision = decideInvocation({
      message: {
        ...baseFixture(),
        text: `${PREFIX} @${BOT_ID} hola`,
        mentions: [BOT_ID],
      },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'prefix', text: 'hola' });
  });

  it('removes the bot mention token from the prefix remainder too', () => {
    const decision = decideInvocation({
      message: {
        ...baseFixture(),
        text: `${PREFIX} @${BOT_ID} hola`,
        mentions: [BOT_ID],
      },
      prefix: PREFIX,
      botIds: BOT_IDS,
      allowedChats: ALLOWED_CHATS,
      connectedAt: CONNECTED_AT,
    });

    expect(decision).toEqual({ invoked: true, via: 'prefix', text: 'hola' });
  });
});
