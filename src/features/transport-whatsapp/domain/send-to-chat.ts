export class ChatNotAllowedError extends Error {
  constructor(chatId: string) {
    super(`chat ${chatId} is not in the allowlist`);
    this.name = 'ChatNotAllowedError';
  }
}

export type ChatSender = (chatId: string, text: string) => Promise<void>;

export function createSendToChat(
  send: ChatSender,
  allowedChats: readonly string[],
): ChatSender {
  const allowed = new Set(allowedChats);

  return async (chatId: string, text: string): Promise<void> => {
    if (!allowed.has(chatId)) {
      throw new ChatNotAllowedError(chatId);
    }

    await send(chatId, text);
  };
}
