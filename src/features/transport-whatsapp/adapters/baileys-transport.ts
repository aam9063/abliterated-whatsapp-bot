import type { Logger } from '../../../infra/logger.ts';
import type { Clock } from '../../../infra/clock.ts';
import { reconnectDelayMs } from '../domain/backoff.ts';
import { extractIncoming, type RawIncoming } from '../domain/extract-incoming.ts';
import type { IncomingMessage, MessageHandler, Transport } from '../domain/ports.ts';

export interface ConnectionUpdate {
  readonly connection?: 'open' | 'connecting' | 'close';
  readonly lastDisconnect?: { readonly error?: unknown };
  readonly qr?: string;
  readonly isNewLogin?: boolean;
}

export interface UpsertEvent {
  readonly type: 'append' | 'notify';
  readonly messages: readonly RawIncoming[];
}

/**
 * The slice of a WhatsApp socket this transport uses. It is structural on purpose: the real
 * client satisfies it, and tests inject a fake that never touches the network.
 */
export interface WhatsAppSocket {
  readonly ev: {
    on(event: 'connection.update', handler: (update: ConnectionUpdate) => void): void;
    on(event: 'creds.update', handler: () => void): void;
    on(event: 'messages.upsert', handler: (event: UpsertEvent) => void): void;
  };
  readonly authState?: { readonly creds: { readonly registered?: boolean } };
  requestPairingCode(phoneNumber: string): Promise<string>;
  sendMessage(jid: string, content: { readonly text: string }): Promise<unknown>;
  sendPresenceUpdate(type: 'composing' | 'paused', jid?: string): Promise<void>;
  end(error?: Error): Promise<void>;
}

export type SocketFactory = () => Promise<{
  readonly socket: WhatsAppSocket;
  readonly saveCreds: () => Promise<void>;
}>;

export interface BaileysTransportOptions {
  readonly createSocket: SocketFactory;
  readonly phoneNumber?: string;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly reconnectDelay?: (attempt: number) => number;
  readonly sleep?: (ms: number) => Promise<void>;
}

const LOGGED_OUT = 401;
const RESTART_REQUIRED = 515;

function statusCodeOf(error: unknown): number | undefined {
  const candidate = error as { output?: { statusCode?: number } } | null | undefined;
  const status = candidate?.output?.statusCode;

  return typeof status === 'number' ? status : undefined;
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : 'unknown';
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * WhatsApp transport over a socket factory. Pairing is a one-shot human step: the transport asks
 * for a pairing code once per process, prints it and never touches `auth/` on its own.
 */
export function createBaileysTransport(options: BaileysTransportOptions): Transport {
  const delayFor = options.reconnectDelay ?? reconnectDelayMs;
  const sleep = options.sleep ?? defaultSleep;

  let handler: MessageHandler | undefined;
  let socket: WhatsAppSocket | undefined;
  let connectedAt: Date | undefined;
  let attempt = 0;
  let pairingRequested = false;
  let stopped = false;

  // Socket event handlers cannot be awaited, so each task swallows its own rejection.
  const safely = (event: string, task: () => Promise<unknown>): void => {
    void task().catch((error: unknown) => {
      options.logger.error({ event, name: errorName(error) }, 'whatsapp event handler failed');
    });
  };

  const deliver = async (event: UpsertEvent): Promise<void> => {    if (event.type !== 'notify' || handler === undefined || connectedAt === undefined) {
      return;
    }

    const connectionInstant = connectedAt.getTime();

    for (const raw of event.messages) {
      const message: IncomingMessage | undefined = extractIncoming(raw);

      if (message === undefined || message.receivedAt.getTime() < connectionInstant) {
        continue;
      }

      await handler(message);
    }
  };

  const maybeRequestPairing = async (current: WhatsAppSocket): Promise<void> => {
    if (
      options.phoneNumber === undefined ||
      pairingRequested ||
      current.authState?.creds.registered === true
    ) {
      return;
    }

    pairingRequested = true;

    try {
      const code = await current.requestPairingCode(options.phoneNumber);
      options.logger.info({ code }, 'whatsapp pairing code requested');
    } catch (error) {
      pairingRequested = false;
      options.logger.warn(
        { name: errorName(error) },
        'whatsapp pairing code request failed',
      );
    }
  };

  const reconnect = async (status: number | undefined): Promise<void> => {
    attempt = status === RESTART_REQUIRED ? 0 : attempt + 1;

    const delay = delayFor(attempt);
    options.logger.warn({ status, delayMs: delay }, 'whatsapp connection closed; reconnecting');

    if (delay > 0) {
      await sleep(delay);
    }

    if (!stopped) {
      await connect();
    }
  };

  const onUpdate = async (
    current: WhatsAppSocket,
    update: ConnectionUpdate,
  ): Promise<void> => {
    if (stopped || current !== socket) {
      return;
    }

    if (update.connection === 'open') {
      connectedAt = options.clock.now();
      attempt = 0;
      options.logger.info({}, 'whatsapp connection open');

      return;
    }

    if (update.connection === 'connecting' || update.qr !== undefined) {
      await maybeRequestPairing(current);

      return;
    }

    if (update.connection === 'close') {
      const status = statusCodeOf(update.lastDisconnect?.error);

      if (status === LOGGED_OUT) {
        stopped = true;
        options.logger.error({ status }, 'whatsapp session logged out; not reconnecting');

        return;
      }

      await reconnect(status);
    }
  };

  const connect = async (): Promise<void> => {
    if (stopped) {
      return;
    }

    const created = await options.createSocket();
    socket = created.socket;

    created.socket.ev.on('creds.update', () => {
      safely('creds.update', created.saveCreds);
    });
    created.socket.ev.on('messages.upsert', (event) => {
      safely('messages.upsert', () => deliver(event));
    });
    created.socket.ev.on('connection.update', (update) => {
      safely('connection.update', () => onUpdate(created.socket, update));
    });
  };

  return {
    onMessage: (next: MessageHandler) => {
      handler = next;
    },
    start: async () => {
      stopped = false;
      attempt = 0;
      await connect();
    },
    stop: async () => {
      stopped = true;

      const current = socket;
      socket = undefined;

      if (current !== undefined) {
        await current.end(undefined);
      }
    },
    send: async (chatId: string, text: string) => {
      if (socket === undefined) {
        throw new Error('the whatsapp socket is not connected');
      }

      await socket.sendMessage(chatId, { text });
    },
    notifyTyping: async (chatId: string) => {
      if (socket === undefined) {
        return;
      }

      try {
        await socket.sendPresenceUpdate('composing', chatId);
      } catch (error) {
        options.logger.debug({ name: errorName(error) }, 'whatsapp typing signal failed');
      }
    },
  };
}
