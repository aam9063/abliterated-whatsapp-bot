import { describe, expect, it } from 'vitest';
import type { IncomingMessage } from '../domain/ports.ts';
import { createFakeTransport } from './fake-transport.ts';

const MESSAGE: IncomingMessage = {
  chatId: '120363000000000001@g.us',
  senderId: '34600000001@s.whatsapp.net',
  text: '!bot hola',
  receivedAt: new Date('2026-12-02T10:00:00.000Z'),
  fromSelf: false,
};

describe('createFakeTransport', () => {
  it('records everything it sends', async () => {
    const transport = createFakeTransport();

    await transport.send(MESSAGE.chatId, 'hola colega');

    expect(transport.sent).toEqual([{ chatId: MESSAGE.chatId, text: 'hola colega' }]);
  });

  it('hands a delivered message to the registered handler', async () => {
    const transport = createFakeTransport();
    const received: IncomingMessage[] = [];

    transport.onMessage((message) => {
      received.push(message);
      return Promise.resolve();
    });
    await transport.deliver(MESSAGE);

    expect(received).toEqual([MESSAGE]);
  });

  it('ignores a delivery when no handler is registered', async () => {
    const transport = createFakeTransport();

    await expect(transport.deliver(MESSAGE)).resolves.toBeUndefined();
    expect(transport.sent).toEqual([]);
  });
});
