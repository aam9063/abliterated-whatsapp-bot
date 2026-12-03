export interface IncomingMessage {
  readonly chatId: string;
  readonly senderId: string;
  readonly text: string;
  readonly receivedAt: Date;
  readonly fromSelf: boolean;
  readonly senderIsBot?: boolean;
  readonly mentions?: readonly string[];
  readonly quotedSenderId?: string;
}

export type MessageHandler = (message: IncomingMessage) => Promise<void>;

export interface Transport {
  start(): Promise<void>;
  stop(): Promise<void>;
  /** Raw write. Callers must go through `createSendToChat` so the allowlist always applies. */
  send(chatId: string, text: string): Promise<void>;
  /** Best-effort "typing" signal; a failure here must never break a reply. */
  notifyTyping(chatId: string): Promise<void>;
  onMessage(handler: MessageHandler): void;
}
