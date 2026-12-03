import { describe, expect, it } from 'vitest';
import { createBot, type Bot } from './app.ts';
import { loadConfig } from './config/index.ts';
import { createFakeLlm } from './features/llm/index.ts';
import {
  createFakeTransport,
  createSendToChat,
  type IncomingMessage,
} from './features/transport-whatsapp/index.ts';
import { fixedClock } from './infra/clock.ts';
import { createLogger, type Logger } from './infra/logger.ts';

const GROUP = '120363000000000001@g.us';
const BOT = '34600000009@s.whatsapp.net';
const ALICE = '34600000001@s.whatsapp.net';
const CANARY = 'canario-8f3a2b-no-debe-aparecer';

interface Harness {
  readonly bot: Bot;
  readonly typing: readonly string[];
  readonly logger: Logger;
  readonly logs: string[];
  readonly sent: readonly { readonly chatId: string; readonly text: string }[];
}

interface HarnessOptions {
  readonly replies?: readonly string[];
  readonly allowedChats?: readonly string[];
  readonly sendAllowlist?: readonly string[];
  readonly adminIds?: readonly string[];
}

function harness(options: HarnessOptions = {}): Harness {
  const logs: string[] = [];
  const logger = createLogger({
    level: 'trace',
    destination: {
      write: (chunk: string) => {
        logs.push(chunk);
      },
    },
  });
  const transport = createFakeTransport();

  const bot = createBot({
    config: {
      ...loadConfig({}),
      allowedChats: options.allowedChats ?? [GROUP],
      adminIds: options.adminIds ?? [],
    },
    transport,
    sendToChat: createSendToChat((chatId, text) => transport.send(chatId, text), options.sendAllowlist ?? [GROUP]),
    llm: createFakeLlm(options.replies ?? ['respuesta']),
    clock: fixedClock('2026-12-02T10:00:00.000Z'),
    logger,
    botIds: [BOT],
  });

  return { bot, logger, logs, sent: transport.sent, typing: transport.typing };
}

function message(text: string, overrides?: Partial<IncomingMessage>): IncomingMessage {
  return {
    chatId: GROUP,
    senderId: ALICE,
    text,
    receivedAt: new Date('2026-12-02T10:00:00.000Z'),
    fromSelf: false,
    ...overrides,
  };
}

describe('createBot privacy (canary)', () => {
  it('never writes the message text to the logs, even at trace level', async () => {
    const { bot, logs } = harness({ replies: ['una respuesta'] });

    await bot.handle(message(`!bot ${CANARY}`));

    expect(logs.join('')).not.toContain(CANARY);
  });

  it('logs outbound metadata instead of the reply text', async () => {
    const { bot, logs } = harness({ replies: ['una respuesta'] });

    await bot.handle(message(`!bot ${CANARY}`));

    const joined = logs.join('');
    expect(joined).toContain('outbound message sent');
    expect(joined).toContain(GROUP);
    expect(joined).not.toContain('una respuesta');
  });

  it('never writes a rate limited message text to the logs', async () => {
    const { bot, logs } = harness({ replies: ['una', 'dos', 'tres'] });

    for (const text of ['uno', 'dos', 'tres', `cuatro ${CANARY}`]) {
      await bot.handle(message(`!bot ${text}`));
    }

    expect(logs.join('')).not.toContain(CANARY);
  });
});

describe('createBot typing signal', () => {
  it('signals typing in the chat before the model is called', async () => {
    const { bot, typing } = harness({ replies: ['una respuesta'] });

    await bot.handle(message('!bot hola'));

    expect(typing).toEqual([GROUP]);
  });

  it('does not signal typing for a message it ignores', async () => {
    const { bot, typing } = harness({ replies: ['una respuesta'] });

    await bot.handle(message('che, ¿vieron el partido?'));

    expect(typing).toEqual([]);
  });
});

describe('createBot administration', () => {
  const ADMIN = '34600000001@s.whatsapp.net';
  const STRANGER = '34600000099@s.whatsapp.net';

  it('pauses on an admin command and stops answering afterwards', async () => {
    const { bot, sent } = harness({ replies: ['respuesta'], adminIds: [ADMIN] });

    await bot.handle(message('!bot pausa', { senderId: ADMIN }));
    await bot.handle(message('!bot hola', { senderId: STRANGER }));

    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toMatch(/paus/i);
  });

  it('ignores a pause from someone who is not an administrator, and keeps answering', async () => {
    const { bot, sent } = harness({ replies: ['respuesta'], adminIds: [ADMIN] });

    await bot.handle(message('!bot pausa', { senderId: STRANGER }));
    await bot.handle(message('!bot hola', { senderId: STRANGER }));

    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toBe('respuesta');
  });

  it('resumes on an admin command even while paused', async () => {
    const { bot, sent } = harness({ replies: ['respuesta'], adminIds: [ADMIN] });

    await bot.handle(message('!bot pausa', { senderId: ADMIN }));
    await bot.handle(message('!bot reanuda', { senderId: ADMIN }));
    await bot.handle(message('!bot hola', { senderId: STRANGER }));

    expect(sent).toHaveLength(3);
    expect(sent[1]?.text).toMatch(/vuelto|respondiendo/i);
    expect(sent[2]?.text).toBe('respuesta');
  });

  it('reports status with the counters', async () => {
    const { bot, sent } = harness({ replies: ['respuesta'], adminIds: [ADMIN] });

    await bot.handle(message('!bot hola', { senderId: STRANGER }));
    await bot.handle(message('!bot estado', { senderId: ADMIN }));

    const status = sent[1]?.text ?? '';
    expect(status).toMatch(/1/);
    expect(status).toMatch(/paus|activo/i);
  });

  it('matches an administrator written with a device suffix', async () => {
    const { bot, sent } = harness({
      replies: ['respuesta'],
      adminIds: ['34600000001:12@s.whatsapp.net'],
    });

    await bot.handle(message('!bot pausa', { senderId: ADMIN }));

    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toMatch(/paus/i);
  });
});

describe('createBot outbound guard', () => {
  it('refuses to send when the chat is missing from the send allowlist', async () => {
    const { bot, logs, sent } = harness({ replies: ['una respuesta'], sendAllowlist: [] });

    await bot.handle(message('!bot hola'));

    expect(sent).toEqual([]);
    expect(logs.join('')).toContain('outbound message refused');
  });

  it('does not crash when a send is refused', async () => {
    const { bot } = harness({ replies: ['una respuesta'], sendAllowlist: [] });

    await expect(bot.handle(message('!bot hola'))).resolves.toBeUndefined();
  });
});

describe('createBot failure isolation', () => {
  it('never rejects when the model client throws instead of returning a failure', async () => {
    const logs: string[] = [];
    const logger = createLogger({
      level: 'trace',
      destination: {
        write: (chunk: string) => {
          logs.push(chunk);
        },
      },
    });
    const transport = createFakeTransport();
    const bot = createBot({
      config: { ...loadConfig({}), allowedChats: [GROUP] },
      transport,
      sendToChat: createSendToChat(
        (chatId, text) => transport.send(chatId, text),
        [GROUP],
      ),
      llm: { complete: () => Promise.reject(new Error('boom')) },
      clock: fixedClock('2026-12-02T10:00:00.000Z'),
      logger,
      botIds: [BOT],
    });

    await expect(bot.handle(message('!bot hola'))).resolves.toBeUndefined();
    expect(transport.sent).toEqual([]);
    expect(logs.join('')).toContain('message handler failed');
  });
});
