import { describe, expect, it, vi } from 'vitest';
import { fixedClock } from '../../../infra/clock.ts';
import { createLogger } from '../../../infra/logger.ts';
import type { IncomingMessage } from '../domain/ports.ts';
import {
  createBaileysTransport,
  type ConnectionUpdate,
  type SocketFactory,
  type UpsertEvent,
  type WhatsAppSocket,
} from './baileys-transport.ts';

const GROUP = '120363000000000001@g.us';
const ANA = '34600000001@s.whatsapp.net';
const CONNECTED_AT = new Date('2025-12-02T10:00:00.000Z');
const PHONE = '34600000009';

interface FakeSocket {
  readonly socket: WhatsAppSocket;
  readonly sent: { jid: string; text: string }[];
  readonly presence: { type: string; jid?: string }[];
  readonly pairingRequests: string[];
  readonly connectionHandlers: ((update: ConnectionUpdate) => void)[];
  ends: number;
  emitUpsert(event: UpsertEvent): void;
  emitConnection(update: ConnectionUpdate): void;
  emitCreds(): void;
}

function fakeSocket(options: { registered?: boolean; pairCode?: string } = {}): FakeSocket {
  const sent: { jid: string; text: string }[] = [];
  const presence: { type: string; jid?: string }[] = [];
  const pairingRequests: string[] = [];
  const connectionHandlers: ((update: ConnectionUpdate) => void)[] = [];
  const upsertHandlers: ((event: UpsertEvent) => void)[] = [];
  const credsHandlers: (() => void)[] = [];

  const state: FakeSocket = {
    sent,
    presence,
    pairingRequests,
    connectionHandlers,
    ends: 0,
    emitUpsert: (event) => {
      for (const handler of upsertHandlers) {
        handler(event);
      }
    },
    emitConnection: (update) => {
      for (const handler of connectionHandlers) {
        handler(update);
      }
    },
    emitCreds: () => {
      for (const handler of credsHandlers) {
        handler();
      }
    },
    socket: {
      ev: {
        on: (event: string, handler: never) => {
          if (event === 'connection.update') {
            connectionHandlers.push(handler);
          }
          if (event === 'messages.upsert') {
            upsertHandlers.push(handler);
          }
          if (event === 'creds.update') {
            credsHandlers.push(handler);
          }
        },
      },
      authState: { creds: { registered: options.registered ?? false } },
      requestPairingCode: (phoneNumber: string) => {
        pairingRequests.push(phoneNumber);
        return Promise.resolve(options.pairCode ?? 'ABCD-1234');
      },
      sendMessage: (jid: string, content: { readonly text: string }) => {
        sent.push({ jid, text: content.text });
        return Promise.resolve(undefined);
      },
      sendPresenceUpdate: (type: string, jid?: string) => {
        presence.push({ type, ...(jid === undefined ? {} : { jid }) });
        return Promise.resolve();
      },
      end: () => {
        state.ends += 1;
        return Promise.resolve();
      },
    },
  };

  return state;
}

interface Harness {
  readonly transport: ReturnType<typeof createBaileysTransport>;
  readonly sockets: FakeSocket[];
  readonly logs: string[];
  readonly sleeps: number[];
  readonly received: IncomingMessage[];
  readonly saveCredsCalls: number;
}

function harness(options: {
  readonly phoneNumber?: string;
  readonly registered?: boolean;
  readonly reconnectDelay?: (attempt: number) => number;
}): Harness {
  const sockets: FakeSocket[] = [];
  const logs: string[] = [];
  const sleeps: number[] = [];
  const received: IncomingMessage[] = [];
  let saveCredsCalls = 0;

  const createSocket: SocketFactory = () => {
    const created = fakeSocket({
      ...(options.registered === undefined ? {} : { registered: options.registered }),
    });
    sockets.push(created);

    return Promise.resolve({
      socket: created.socket,
      saveCreds: () => {
        saveCredsCalls += 1;
        return Promise.resolve();
      },
    });
  };

  const transport = createBaileysTransport({
    createSocket,
    ...(options.phoneNumber === undefined ? {} : { phoneNumber: options.phoneNumber }),
    clock: fixedClock(CONNECTED_AT.toISOString()),
    logger: createLogger({
      level: 'trace',
      destination: {
        write: (chunk: string) => {
          logs.push(chunk);
        },
      },
    }),
    reconnectDelay: options.reconnectDelay ?? (() => 0),
    sleep: (ms: number) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
  });

  transport.onMessage((message) => {
    received.push(message);
    return Promise.resolve();
  });

  return {
    transport,
    sockets,
    logs,
    sleeps,
    received,
    get saveCredsCalls() {
      return saveCredsCalls;
    },
  };
}

function textMessage(text: string, seconds: number): UpsertEvent {
  return {
    type: 'notify',
    messages: [
      {
        key: { remoteJid: GROUP, participant: ANA, fromMe: false },
        message: { conversation: text },
        messageTimestamp: seconds,
      },
    ],
  };
}

describe('createBaileysTransport pairing', () => {
  it('requests one pairing code when the session is not registered', async () => {
    const test = harness({ phoneNumber: PHONE });
    await test.transport.start();

    test.sockets[0]?.emitConnection({ connection: 'connecting' });
    await vi.waitFor(() => {
      expect(test.sockets[0]?.pairingRequests).toEqual([PHONE]);
    });

    test.sockets[0]?.emitConnection({ connection: 'connecting', qr: 'base64-qr' });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(test.sockets[0]?.pairingRequests).toEqual([PHONE]);
    expect(test.logs.join('')).toContain('ABCD-1234');
  });

  it('never asks for a code when the session is already registered', async () => {
    const test = harness({ phoneNumber: PHONE, registered: true });
    await test.transport.start();

    test.sockets[0]?.emitConnection({ connection: 'connecting' });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(test.sockets[0]?.pairingRequests).toEqual([]);
  });

  it('never asks for a code when no number is configured', async () => {
    const test = harness({});
    await test.transport.start();

    test.sockets[0]?.emitConnection({ connection: 'connecting' });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(test.sockets[0]?.pairingRequests).toEqual([]);
  });
});

describe('createBaileysTransport messages', () => {
  it('delivers only fresh notify messages, dropping history and anything before the connection', async () => {
    const test = harness({});
    await test.transport.start();
    test.sockets[0]?.emitConnection({ connection: 'open' });
    await vi.waitFor(() => {
      expect(test.logs.join('')).toContain('whatsapp connection open');
    });

    test.sockets[0]?.emitUpsert({ ...textMessage('viejo', 1764669599), type: 'append' });
    test.sockets[0]?.emitUpsert(textMessage('anterior', 1764669599));
    test.sockets[0]?.emitUpsert(textMessage('!bot hola', 1764670800));

    await vi.waitFor(() => {
      expect(test.received.map((message) => message.text)).toEqual(['!bot hola']);
    });
  });

  it('ignores everything until the connection is open', async () => {
    const test = harness({});
    await test.transport.start();

    test.sockets[0]?.emitUpsert(textMessage('!bot hola', 1764670800));
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(test.received).toEqual([]);
  });

  it('persists credentials when the client asks for it', async () => {
    const test = harness({});
    await test.transport.start();

    test.sockets[0]?.emitCreds();

    await vi.waitFor(() => {
      expect(test.saveCredsCalls).toBe(1);
    });
  });
});

describe('createBaileysTransport failure isolation', () => {
  it('logs instead of crashing when a message handler rejects', async () => {
    const test = harness({});
    test.transport.onMessage(() => Promise.reject(new Error('boom')));
    await test.transport.start();
    test.sockets[0]?.emitConnection({ connection: 'open' });
    await vi.waitFor(() => {
      expect(test.logs.join('')).toContain('whatsapp connection open');
    });

    test.sockets[0]?.emitUpsert(textMessage('!bot hola', 1764670800));

    await vi.waitFor(() => {
      expect(test.logs.join('')).toContain('whatsapp event handler failed');
    });
  });
});

describe('createBaileysTransport sending', () => {
  it('sends text through the socket and throws before the socket exists', async () => {
    const test = harness({});

    await expect(test.transport.send(GROUP, 'hola')).rejects.toThrow(/not connected/);

    await test.transport.start();
    await test.transport.send(GROUP, 'hola');

    expect(test.sockets[0]?.sent).toEqual([{ jid: GROUP, text: 'hola' }]);
  });

  it('sends a typing signal and never fails a reply when it breaks', async () => {
    const test = harness({});
    await test.transport.start();
    const socket = test.sockets[0];

    if (socket === undefined) {
      throw new Error('no socket');
    }

    socket.socket.sendPresenceUpdate = () => Promise.reject(new Error('presence down'));

    await expect(test.transport.notifyTyping(GROUP)).resolves.toBeUndefined();
  });
});

describe('createBaileysTransport reconnection', () => {
  it('does not reconnect after a logged out session', async () => {
    const test = harness({});
    await test.transport.start();

    test.sockets[0]?.emitConnection({
      connection: 'close',
      lastDisconnect: { error: { output: { statusCode: 401 } } },
    });

    await vi.waitFor(() => {
      expect(test.logs.join('')).toContain('not reconnecting');
    });
    expect(test.sockets).toHaveLength(1);
  });

  it('reconnects immediately after restartRequired', async () => {
    const test = harness({ reconnectDelay: (attempt) => (attempt === 0 ? 0 : 60_000) });
    await test.transport.start();

    test.sockets[0]?.emitConnection({
      connection: 'close',
      lastDisconnect: { error: { output: { statusCode: 515 } } },
    });

    await vi.waitFor(() => {
      expect(test.sockets).toHaveLength(2);
    });
    expect(test.sleeps).toEqual([]);
  });

  it('backs off with the configured delay on any other close', async () => {
    const test = harness({ reconnectDelay: (attempt) => attempt * 1_000 });
    await test.transport.start();

    test.sockets[0]?.emitConnection({
      connection: 'close',
      lastDisconnect: { error: { output: { statusCode: 428 } } },
    });

    await vi.waitFor(() => {
      expect(test.sockets).toHaveLength(2);
    });
    expect(test.sleeps).toEqual([1_000]);
  });

  it('stops reconnecting after stop and ends the socket once', async () => {
    const test = harness({});
    await test.transport.start();
    await test.transport.stop();

    test.sockets[0]?.emitConnection({
      connection: 'close',
      lastDisconnect: { error: { output: { statusCode: 428 } } },
    });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(test.sockets).toHaveLength(1);
    expect(test.sockets[0]?.ends).toBe(1);
  });
});
