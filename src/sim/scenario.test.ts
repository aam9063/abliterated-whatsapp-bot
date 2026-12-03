import { describe, expect, it } from 'vitest';
import { ScenarioError, loadScenario, parseScenario } from './scenario.ts';

const VALID = {
  name: 'hola',
  allowedChats: ['120363000000000001@g.us'],
  botIds: ['34600000009@s.whatsapp.net'],
  messages: [
    {
      chatId: '120363000000000001@g.us',
      senderId: '34600000001@s.whatsapp.net',
      text: '!bot hola',
      at: '2026-12-02T10:00:00.000Z',
    },
  ],
  replies: ['Hola colega'],
};

describe('parseScenario', () => {
  it('accepts a scenario with an allowlist, bot ids, messages and replies', () => {
    expect(parseScenario(VALID)).toMatchObject({
      name: 'hola',
      allowedChats: VALID.allowedChats,
      botIds: VALID.botIds,
      replies: ['Hola colega'],
    });
  });

  it('defaults a message to a human, non quoted message', () => {
    const scenario = parseScenario(VALID);

    expect(scenario.messages[0]).toMatchObject({ fromSelf: false, senderIsBot: false });
  });

  it('rejects a scenario without messages, naming the field', () => {
    expect(() => parseScenario({ ...VALID, messages: [] })).toThrow(/messages/);
  });

  it('rejects a scenario without an allowlist', () => {
    expect(() => parseScenario({ ...VALID, allowedChats: [] })).toThrow(/allowedChats/);
  });

  it('rejects a message with an invalid timestamp', () => {
    expect(() =>
      parseScenario({
        ...VALID,
        messages: [{ ...VALID.messages[0], at: 'ayer' }],
      }),
    ).toThrow(ScenarioError);
  });
});

describe('loadScenario', () => {
  it('loads the versioned hola fixture', async () => {
    const scenario = await loadScenario('fixtures/scenarios/hola.json');

    expect(scenario.name).toBe('hola');
    expect(scenario.messages).toHaveLength(1);
  });

  it('reports a missing file instead of throwing a raw fs error', async () => {
    await expect(loadScenario('fixtures/scenarios/nope.json')).rejects.toThrow(
      /Cannot read scenario file/,
    );
  });
});
