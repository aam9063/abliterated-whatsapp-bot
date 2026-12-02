import type { IncomingMessage, MessageHandler, Transport } from '../domain/ports.ts';

export interface SentMessage {
  readonly chatId: string;
  readonly text: string;
}

export interface FakeTransport extends Transport {
  readonly sent: readonly SentMessage[];
  deliver(message: IncomingMessage): Promise<void>;
}

export function createFakeTransport(): FakeTransport {
  const sent: SentMessage[] = [];
  let handler: MessageHandler | undefined;

  return {
    sent,
    start: () => Promise.resolve(),
    stop: () => Promise.resolve(),
    send: (chatId: string, text: string) => {
      sent.push({ chatId, text });
      return Promise.resolve();
    },
    onMessage: (next: MessageHandler) => {
      handler = next;
    },
    deliver: async (message: IncomingMessage) => {
      if (handler !== undefined) {
        await handler(message);
      }
    },
  };
}
