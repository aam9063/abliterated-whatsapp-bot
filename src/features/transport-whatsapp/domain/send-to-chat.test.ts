import { describe, expect, it } from 'vitest';
import { ChatNotAllowedError, createSendToChat } from './send-to-chat.ts';

const ALLOWED = '120363000000000001@g.us';

describe('createSendToChat', () => {
  it('sends to a chat in the allowlist', async () => {
    const sent: string[] = [];
    const sendToChat = createSendToChat((_chatId, text) => {
      sent.push(text);
      return Promise.resolve();
    }, [ALLOWED]);

    await sendToChat(ALLOWED, 'hola');

    expect(sent).toEqual(['hola']);
  });

  it('refuses a chat outside the allowlist and writes nothing', async () => {
    const sent: string[] = [];
    const sendToChat = createSendToChat((_chatId, text) => {
      sent.push(text);
      return Promise.resolve();
    }, [ALLOWED]);

    await expect(sendToChat('120363000000000099@g.us', 'hola')).rejects.toBeInstanceOf(
      ChatNotAllowedError,
    );
    expect(sent).toEqual([]);
  });

  it('refuses every chat when the allowlist is empty', async () => {
    const sendToChat = createSendToChat(
      (_chatId, _text) => Promise.resolve(),
      [],
    );

    await expect(sendToChat(ALLOWED, 'hola')).rejects.toBeInstanceOf(ChatNotAllowedError);
  });

  it('does not accept a chat that only shares a prefix with an allowed one', async () => {
    const sendToChat = createSendToChat(
      (_chatId, _text) => Promise.resolve(),
      [ALLOWED],
    );

    await expect(
      sendToChat(`${ALLOWED}.evil`, 'hola'),
    ).rejects.toBeInstanceOf(ChatNotAllowedError);
  });
});
