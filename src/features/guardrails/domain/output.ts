const MIN_MAX_CHARS = 2;
const ELLIPSIS = '…';

export interface OutputOptions {
  readonly maxChars: number;
}

export function shapeOutput(text: string, options: OutputOptions): string {
  if (options.maxChars < MIN_MAX_CHARS) {
    throw new RangeError('maxChars must be at least 2');
  }

  const trimmed = text.trim();
  if (trimmed.length <= options.maxChars) {
    return trimmed;
  }

  return `${trimmed.slice(0, options.maxChars - 1)}${ELLIPSIS}`;
}

export function isAllowedChat(chatId: string, allowedChats: readonly string[]): boolean {
  return allowedChats.includes(chatId);
}
