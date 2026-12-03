import type { IncomingMessage, MessageHandler, Transport } from '../domain/ports.ts';

export interface SentMessage {
  readonly chatId: string;
  readonly text: string;
}

export interface FakeTransport extends Transport {
  readonly sent: readonly SentMessage[];
  readonly typing: readonly string[];
  deliver(message: IncomingMessage): Promise<void>;
}

export function createFakeTransport(): FakeTransport {
  const sent: SentMessage[] = [];
  const typing: string[] = [];
  let handler: MessageHandler | undefined;

  return {
    sent,
    typing,
    start: () => Promise.resolve(),
    stop: () => Promise.resolve(),
    send: (chatId: string, text: string) => {
      sent.push({ chatId, text });
      return Promise.resolve();
    },
    notifyTyping: (chatId: string) => {
      typing.push(chatId);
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
