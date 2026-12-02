const THINK_BLOCK = /<think\b[^>]*>[\s\S]*?<\/think>/gi;
const UNTERMINATED_THINK_BLOCK = /<think\b[^>]*>[\s\S]*$/i;

export function stripThinking(text: string): string {
  return text.replace(THINK_BLOCK, '').replace(UNTERMINATED_THINK_BLOCK, '').trim();
}
