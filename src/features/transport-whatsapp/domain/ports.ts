export interface IncomingMessage {
  readonly chatId: string;
  readonly senderId: string;
  readonly text: string;
  readonly receivedAt: Date;
  readonly fromSelf: boolean;
}

export type MessageHandler = (message: IncomingMessage) => Promise<void>;

export interface Transport {
  start(): Promise<void>;
  stop(): Promise<void>;
  send(chatId: string, text: string): Promise<void>;
  onMessage(handler: MessageHandler): void;
}
