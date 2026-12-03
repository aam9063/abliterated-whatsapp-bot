import type { StoredMessage } from './buffer.ts';
import type { ChatMessage } from '../../llm/index.ts';

export const SYSTEM_PROMPT = [
  'Eres el bot del grupo de WhatsApp de un grupo de amigos.',
  'Hablas en español de España, con humor seco y bromas internas.',
  'Respondes corto: dos o tres frases como máximo.',
  'Nunca inventas datos personales ni hablas de temas privados que no estén en el mensaje.',
  'Escribes en texto plano: nada de markdown, viñetas ni comillas de código, que WhatsApp no los interpreta.',
  'Usas solo palabras que existan en español; si no hay una, explicas la idea con otras.',
].join('\n');

export const CHARS_PER_TOKEN = 4;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

export interface PromptRequest {
  readonly systemPrompt: string;
  readonly history: readonly StoredMessage[];
  readonly userText: string;
  readonly contextTokenBudget: number;
}

const SENDER_SEPARATOR = ': ';

function toChatMessage(message: StoredMessage): ChatMessage {
  if (message.fromBot) {
    return { role: 'assistant', content: message.text };
  }
  return { role: 'user', content: message.senderId + SENDER_SEPARATOR + message.text };
}

export function buildPrompt(request: PromptRequest): readonly ChatMessage[] {
  const systemMessage: ChatMessage = { role: 'system', content: request.systemPrompt };
  const userMessage: ChatMessage = { role: 'user', content: request.userText };
  const historyEntries = request.history.map(toChatMessage);

  const fixedCost = estimateTokens(request.systemPrompt) + estimateTokens(request.userText);
  const historyBudget = Math.max(request.contextTokenBudget - fixedCost, 0);

  const keptSuffixStart = newestSuffixThatFits(historyEntries, historyBudget);
  const kept = historyEntries.slice(keptSuffixStart);

  return [systemMessage, ...kept, userMessage];
}

function newestSuffixThatFits(
  entries: readonly ChatMessage[],
  budget: number,
): number {
  let start = entries.length;
  let used = 0;
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const cost = estimateTokens(entries[index]?.content ?? '');
    if (used + cost > budget) {
      break;
    }
    used += cost;
    start = index;
  }
  return start;
}
