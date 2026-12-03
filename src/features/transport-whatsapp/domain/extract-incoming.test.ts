import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { extractIncoming, type RawIncoming } from './extract-incoming.ts';

const GROUP = '120363000000000001@g.us';
const BOT = '34600000009@s.whatsapp.net';
const ANA_LID = '99887766554433@lid';

async function recordedEvent(name: string): Promise<RawIncoming> {
  const raw = await readFile(`fixtures/events/${name}.json`, 'utf8');
  const event = JSON.parse(raw) as { messages?: RawIncoming[] };
  const first = event.messages?.[0];

  if (first === undefined) {
    throw new Error(`fixture ${name} has no message`);
  }

  return first;
}

describe('extractIncoming', () => {
  it('reads a plain group text and turns the seconds timestamp into a Date', async () => {
    expect(extractIncoming(await recordedEvent('group-text'))).toEqual({
      chatId: GROUP,
      senderId: '34600000001@s.whatsapp.net',
      text: '!bot hola',
      receivedAt: new Date(1764670800 * 1000),
      fromSelf: false,
    });
  });

  it('keeps the mentions and the quoted author from an extended text', async () => {
    const incoming = extractIncoming(await recordedEvent('group-extended-mentions'));

    expect(incoming).toMatchObject({
      chatId: GROUP,
      text: '@34600000009 contame algo',
      mentions: [BOT],
      quotedSenderId: BOT,
    });
  });

  it('reads a quoted reply that carries no mentions', async () => {
    const incoming = extractIncoming(await recordedEvent('group-quoted-reply'));

    expect(incoming).toMatchObject({ text: 'y vos qué opinás', quotedSenderId: BOT });
    expect(incoming).not.toHaveProperty('mentions');
  });

  it('marks the bot own message as from itself', async () => {
    expect(extractIncoming(await recordedEvent('own-message'))).toMatchObject({
      fromSelf: true,
      text: 'respuesta del bot',
    });
  });

  it('drops a message without text, such as an image without caption', async () => {
    expect(extractIncoming(await recordedEvent('image-without-text'))).toBeUndefined();
  });

  it('accepts a timestamp that arrives as a string', () => {
    const incoming = extractIncoming({
      key: { remoteJid: GROUP, participant: '34600000002@s.whatsapp.net', fromMe: false },
      message: { conversation: 'hola' },
      messageTimestamp: '1764670800',
    });

    expect(incoming?.receivedAt).toEqual(new Date(1764670800 * 1000));
  });

  it('drops a message with no chat id', () => {
    expect(
      extractIncoming({ key: { fromMe: false }, message: { conversation: 'hola' } }),
    ).toBeUndefined();
  });

  it('drops a message with no usable timestamp', () => {
    expect(
      extractIncoming({
        key: { remoteJid: GROUP, participant: '34600000002@s.whatsapp.net', fromMe: false },
        message: { conversation: 'hola' },
      }),
    ).toBeUndefined();
  });

  it('uses the participant as sender and falls back to the chat for a direct message', () => {
    const group = extractIncoming({
      key: { remoteJid: GROUP, participant: '34600000002@s.whatsapp.net', fromMe: false },
      message: { conversation: 'hola' },
      messageTimestamp: 1764670800,
    });
    const direct = extractIncoming({
      key: { remoteJid: ANA_LID, fromMe: false },
      message: { conversation: 'hola' },
      messageTimestamp: 1764670800,
    });

    expect(group?.senderId).toBe('34600000002@s.whatsapp.net');
    expect(direct?.senderId).toBe(ANA_LID);
  });
});
