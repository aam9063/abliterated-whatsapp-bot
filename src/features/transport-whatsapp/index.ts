export { createFakeTransport } from './adapters/fake-transport.ts';
export type { FakeTransport, SentMessage } from './adapters/fake-transport.ts';
export { ChatNotAllowedError, createSendToChat } from './domain/send-to-chat.ts';
export type { ChatSender } from './domain/send-to-chat.ts';
export type {
  IncomingMessage,
  MessageHandler,
  Transport,
} from './domain/ports.ts';
