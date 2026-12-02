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

export function createConversationBuffer(maxMessages: number): ConversationBuffer {
  if (maxMessages < 1) {
    throw new RangeError(`maxMessages must be at least 1, received: ${String(maxMessages)}`);
  }

  const rings = new Map<string, StoredMessage[]>();

  return {
    append(chatId, message) {
      let ring = rings.get(chatId);
      if (ring === undefined) {
        ring = [];
        rings.set(chatId, ring);
      }
      ring.push(message);
      if (ring.length > maxMessages) {
        ring.shift();
      }
    },
    recent(chatId) {
      return [...(rings.get(chatId) ?? [])];
    },
    size(chatId) {
      return rings.get(chatId)?.length ?? 0;
    },
  };
}
