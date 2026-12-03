export { createFakeTransport } from './adapters/fake-transport.ts';
export type { FakeTransport, SentMessage } from './adapters/fake-transport.ts';
export { createBaileysTransport } from './adapters/baileys-transport.ts';
export type {
  BaileysTransportOptions,
  ConnectionUpdate,
  SocketFactory,
  UpsertEvent,
  WhatsAppSocket,
} from './adapters/baileys-transport.ts';
export { createBaileysSocketFactory } from './adapters/baileys-socket.ts';
export type { BaileysSocketOptions } from './adapters/baileys-socket.ts';
export { ChatNotAllowedError, createSendToChat } from './domain/send-to-chat.ts';
export type { ChatSender } from './domain/send-to-chat.ts';
export type {
  IncomingMessage,
  MessageHandler,
  Transport,
} from './domain/ports.ts';
