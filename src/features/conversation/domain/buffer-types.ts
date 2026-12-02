export interface StoredMessage {
  readonly senderId: string;
  readonly text: string;
  readonly at: Date;
  readonly fromBot: boolean;
}

export interface ConversationBuffer {
  append(chatId: string, message: StoredMessage): void;
  recent(chatId: string): readonly StoredMessage[];
  size(chatId: string): number;
}
