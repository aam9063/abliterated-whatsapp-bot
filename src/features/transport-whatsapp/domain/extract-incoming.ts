import type { IncomingMessage } from './ports.ts';

/**
 * The subset of a WhatsApp message the normalizer needs, expressed structurally so the domain
 * stays free of the client library. The adapter hands over a real message; tests hand over a
 * recorded event.
 */
export interface RawIncoming {
  readonly key?: {
    readonly remoteJid?: string | null;
    readonly participant?: string | null;
    readonly participantAlt?: string | null;
    readonly fromMe?: boolean | null;
  } | null;
  readonly message?: {
    readonly conversation?: string | null;
    readonly extendedTextMessage?: {
      readonly text?: string | null;
      readonly contextInfo?: {
        readonly mentionedJid?: readonly string[] | null;
        readonly participant?: string | null;
      } | null;
    } | null;
  } | null;
  readonly messageTimestamp?: number | string | { toString(): string } | null;
}

const MILLISECONDS_PER_SECOND = 1000;

function toSeconds(value: RawIncoming['messageTimestamp']): number | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }

  const seconds = typeof value === 'number' ? value : Number(value.toString());

  return Number.isFinite(seconds) ? seconds : undefined;
}

/**
 * Turns a WhatsApp message into the transport-neutral shape the pipeline understands, or
 * `undefined` when there is nothing to answer (no chat, no text, no usable timestamp).
 * Sender alternates (LID vs phone number) are kept out of the answer because the reply always
 * goes to the chat, never to the sender.
 */
export function extractIncoming(raw: RawIncoming): IncomingMessage | undefined {
  const chatId = raw.key?.remoteJid;
  const content = raw.message;

  if (typeof chatId !== 'string' || chatId.length === 0) {
    return undefined;
  }

  const text = content?.conversation ?? content?.extendedTextMessage?.text ?? '';

  if (text.length === 0) {
    return undefined;
  }

  const seconds = toSeconds(raw.messageTimestamp);

  if (seconds === undefined) {
    return undefined;
  }

  const senderId = raw.key?.participant ?? chatId;
  const contextInfo = content?.extendedTextMessage?.contextInfo;
  const mentions = contextInfo?.mentionedJid ?? [];
  const quotedSenderId = contextInfo?.participant;

  return {
    chatId,
    senderId,
    text,
    receivedAt: new Date(seconds * MILLISECONDS_PER_SECOND),
    fromSelf: raw.key?.fromMe === true,
    ...(mentions.length === 0 ? {} : { mentions: [...mentions] }),
    ...(typeof quotedSenderId === 'string' && quotedSenderId.length > 0
      ? { quotedSenderId }
      : {}),
  };
}
