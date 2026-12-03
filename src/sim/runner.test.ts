import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config/index.ts';
import { createFakeLlm } from '../features/llm/index.ts';
import { createFakeTransport } from '../features/transport-whatsapp/index.ts';
import { fixedClock } from '../infra/clock.ts';
import { silentLogger } from '../infra/logger.ts';
import { runScenario } from './runner.ts';
import { parseScenario } from './scenario.ts';

const GROUP = '120363000000000001@g.us';
const OTHER_GROUP = '120363000000000099@g.us';
const BOT = '34600000009@s.whatsapp.net';
const ALICE = '34600000001@s.whatsapp.net';

function scenarioWith(messages: readonly Record<string, unknown>[], replies: readonly string[]) {
  return parseScenario({
    name: 'test',
    allowedChats: [GROUP],
    botIds: [BOT],
    messages: messages.map((message) => ({
      chatId: GROUP,
      senderId: ALICE,
      at: '2026-12-02T10:00:00.000Z',
      ...message,
    })),
    replies,
  });
}

function config() {
  return { ...loadConfig({}), allowedChats: [GROUP] };
}

describe('runScenario (full pipeline)', () => {
  it('answers a valid invocation and renders the transcript', async () => {
    const transport = createFakeTransport();
    const scenario = scenarioWith([{ text: '!bot hola' }], ['Hola colega']);

    const { transcript } = await runScenario({
      scenario,
      transport,
      llm: createFakeLlm(['Hola colega']),
      config: config(),
      logger: silentLogger(),
      clock: fixedClock('2026-12-02T10:00:00.000Z'),
    });

    expect(transport.sent).toEqual([{ chatId: GROUP, text: 'Hola colega' }]);
    expect(transcript).toContain('> 34600000001@s.whatsapp.net: !bot hola');
    expect(transcript).toContain('< bot: Hola colega');
  });

  it('stays silent when the message does not invoke the bot', async () => {
    const transport = createFakeTransport();
    const scenario = scenarioWith([{ text: 'che, ¿vieron el partido?' }], []);

    const { transcript } = await runScenario({
      scenario,
      transport,
      llm: createFakeLlm([]),
      config: config(),
      logger: silentLogger(),
      clock: fixedClock('2026-12-02T10:00:00.000Z'),
    });

    expect(transport.sent).toEqual([]);
    expect(transcript).toContain('< bot: (sin respuesta)');
  });

  it('ignores its own messages and other bots', async () => {
    const transport = createFakeTransport();
    const scenario = scenarioWith(
      [{ text: '!bot hola', fromSelf: true }, { text: '!bot hola', senderIsBot: true }],
      [],
    );

    await runScenario({
      scenario,
      transport,
      llm: createFakeLlm([]),
      config: config(),
      logger: silentLogger(),
      clock: fixedClock('2026-12-02T10:00:00.000Z'),
    });

    expect(transport.sent).toEqual([]);
  });

  it('ignores a chat outside the allowlist', async () => {
    const transport = createFakeTransport();
    const scenario = scenarioWith([{ chatId: OTHER_GROUP, text: '!bot hola' }], []);

    await runScenario({
      scenario,
      transport,
      llm: createFakeLlm([]),
      config: config(),
      logger: silentLogger(),
      clock: fixedClock('2026-12-02T10:00:00.000Z'),
    });

    expect(transport.sent).toEqual([]);
  });

  it('ignores a message older than the connection time', async () => {
    const transport = createFakeTransport();
    const scenario = parseScenario({
      name: 'stale',
      allowedChats: [GROUP],
      botIds: [BOT],
      connectedAt: '2026-12-02T10:00:00.000Z',
      messages: [
        {
          chatId: GROUP,
          senderId: ALICE,
          text: '!bot hola',
          at: '2026-12-02T09:59:00.000Z',
        },
      ],
      replies: [],
    });

    await runScenario({
      scenario,
      transport,
      llm: createFakeLlm([]),
      config: config(),
      logger: silentLogger(),
    });

    expect(transport.sent).toEqual([]);
  });

  it('answers only three times when one user spams four invocations', async () => {
    const transport = createFakeTransport();
    const scenario = scenarioWith(
      [
        { text: '!bot uno', at: '2026-12-02T10:00:00.000Z' },
        { text: '!bot dos', at: '2026-12-02T10:00:01.000Z' },
        { text: '!bot tres', at: '2026-12-02T10:00:02.000Z' },
        { text: '!bot cuatro', at: '2026-12-02T10:00:03.000Z' },
      ],
      ['uno', 'dos', 'tres'],
    );

    const { transcript } = await runScenario({
      scenario,
      transport,
      llm: createFakeLlm(['uno', 'dos', 'tres']),
      config: config(),
      logger: silentLogger(),
      clock: fixedClock('2026-12-02T10:00:00.000Z'),
    });

    expect(transport.sent).toHaveLength(3);
    expect(transcript).toContain('< bot: (sin respuesta)');
  });

  it('sends the busy notice when the model queue is full', async () => {
    const transport = createFakeTransport();
    const scenario = scenarioWith([{ text: '!bot hola' }], ['nunca']);

    await runScenario({
      scenario,
      transport,
      llm: createFakeLlm([], { ok: false, reason: 'busy' }),
      config: config(),
      logger: silentLogger(),
      clock: fixedClock('2026-12-02T10:00:00.000Z'),
    });

    expect(transport.sent[0]?.text).toBe('Estoy ocupado con otra respuesta, prueba en un rato.');
  });

  it('keeps the previous turn in the history of the next prompt', async () => {
    const transport = createFakeTransport();
    const llm = createFakeLlm(['primera', 'segunda']);
    const scenario = scenarioWith(
      [
        { text: '!bot hola', at: '2026-12-02T10:00:00.000Z' },
        { text: '!bot ¿y ahora?', at: '2026-12-02T10:00:30.000Z' },
      ],
      [],
    );

    await runScenario({
      scenario,
      transport,
      llm,
      config: config(),
      logger: silentLogger(),
      clock: fixedClock('2026-12-02T10:00:00.000Z'),
    });

    const secondPrompt = llm.requests[1]?.messages.map((message) => message.content) ?? [];

    expect(secondPrompt.join('\n')).toContain('primera');
  });
});
