import type { IncomingMessage } from '../../transport-whatsapp/index.ts';

/** Everything the invocation rule needs from composition and the current message. */
export interface InvocationRequest {
  readonly message: IncomingMessage;
  readonly prefix: string;
  readonly botIds: readonly string[];
  readonly allowedChats: readonly string[];
  readonly connectedAt: Date;
}

export type InvocationReason =
  | 'self'
  | 'bot'
  | 'stale'
  | 'chat-not-allowed'
  | 'not-addressed';

export type InvocationDecision =
  | { readonly invoked: false; readonly reason: InvocationReason }
  | { readonly invoked: true; readonly via: 'prefix' | 'mention' | 'reply'; readonly text: string };

const MENTION_TOKEN_PREFIX = '@';

/**
 * WhatsApp identifies the same account in several shapes: `34600000009@s.whatsapp.net`,
 * `34600000009:12@s.whatsapp.net` (a device), `99887766554433@lid`, or just the number rendered
 * inside a mention text. Comparisons and mention stripping work on the user part so a device
 * suffix never hides a real match.
 */
function userPart(jid: string): string {
  const withoutServer = jid.split('@')[0] ?? jid;

  return withoutServer.split(':')[0] ?? withoutServer;
}

function mentionTokens(botId: string): readonly string[] {
  const withoutServer = botId.split('@')[0] ?? botId;
  const tokens = [botId, withoutServer, userPart(botId)];

  return [...new Set(tokens)].sort((left, right) => right.length - left.length);
}

function isBotUser(jid: string | undefined, botIds: readonly string[]): boolean {
  if (jid === undefined) {
    return false;
  }

  return botIds.some((botId) => userPart(botId) === userPart(jid));
}

/**
 * Removes every form of the bot mention (`@<jid>`, `@<device jid>` or `@<number>`) and trims the
 * result, so the model never receives a dangling mention token as part of the user turn.
 */
function stripBotMentions(text: string, botIds: readonly string[]): string {
  const withoutMentions = botIds
    .flatMap(mentionTokens)
    .reduce(
      (current, token) => current.replaceAll(MENTION_TOKEN_PREFIX + token, ''),
      text,
    );

  return withoutMentions.trim();
}

/**
 * Decides whether a message addresses the bot, applying the rejection rules
 * (self, other bot, stale, chat not allowed) before the invocation rules
 * (prefix, mention, reply), in that fixed order, first match wins.
 */
export function decideInvocation(request: InvocationRequest): InvocationDecision {
  const { message, prefix, botIds, allowedChats, connectedAt } = request;

  if (message.fromSelf) {
    return { invoked: false, reason: 'self' };
  }
  if (message.senderIsBot === true) {
    return { invoked: false, reason: 'bot' };
  }
  if (message.receivedAt.getTime() < connectedAt.getTime()) {
    return { invoked: false, reason: 'stale' };
  }
  if (!allowedChats.includes(message.chatId)) {
    return { invoked: false, reason: 'chat-not-allowed' };
  }

  const text = message.text;
  const trimmedStart = text.trimStart();
  if (trimmedStart.toLowerCase().startsWith(prefix.toLowerCase())) {
    return {
      invoked: true,
      via: 'prefix',
      text: stripBotMentions(trimmedStart.slice(prefix.length), botIds),
    };
  }

  if (message.mentions?.some((mention) => isBotUser(mention, botIds)) === true) {
    return { invoked: true, via: 'mention', text: stripBotMentions(text, botIds) };
  }

  if (isBotUser(message.quotedSenderId, botIds)) {
    return { invoked: true, via: 'reply', text: stripBotMentions(text, botIds) };
  }

  return { invoked: false, reason: 'not-addressed' };
}
