import { describe, expect, it } from 'vitest';
import { createFakeLlm } from '../features/llm/index.ts';
import { createFakeTransport } from '../features/transport-whatsapp/index.ts';
import { runScenario } from './runner.ts';
import { parseScenario } from './scenario.ts';

const SCENARIO = parseScenario({
  name: 'hola',
  messages: [
    {
      chatId: '120363000000000001@g.us',
      senderId: '34600000001@s.whatsapp.net',
      text: '!bot hola',
      at: '2026-12-02T10:00:00.000Z',
    },
    {
      chatId: '120363000000000001@g.us',
      senderId: '34600000002@s.whatsapp.net',
      text: '!bot ¿y el fantasy?',
      at: '2026-12-02T10:00:05.000Z',
    },
  ],
  replies: ['Hola colega', 'El fantasy es una ruina'],
});

describe('runScenario', () => {
  it('sends one model reply per message and renders a transcript', async () => {
    const transport = createFakeTransport();

    const { transcript } = await runScenario({
      scenario: SCENARIO,
      transport,
      llm: createFakeLlm(SCENARIO.replies),
      maxTokens: 300,
    });

    expect(transport.sent).toEqual([
      { chatId: '120363000000000001@g.us', text: 'Hola colega' },
      { chatId: '120363000000000001@g.us', text: 'El fantasy es una ruina' },
    ]);
    expect(transcript).toContain('# Scenario: hola');
    expect(transcript).toContain('> 34600000001@s.whatsapp.net: !bot hola');
    expect(transcript).toContain('< bot: Hola colega');
  });

  it('sends the agent message as a user turn with the scenario system prompt', async () => {
    const llm = createFakeLlm(['ok']);

    await runScenario({
      scenario: { ...SCENARIO, systemPrompt: 'Sos un tests' },
      transport: createFakeTransport(),
      llm,
      maxTokens: 42,
    });

    expect(llm.requests[0]).toEqual({
      messages: [
        { role: 'system', content: 'Sos un tests' },
        { role: 'user', content: '!bot hola' },
      ],
      maxTokens: 42,
    });
  });

  it('answers with the busy notice when the model queue is full', async () => {
    const transport = createFakeTransport();

    await runScenario({
      scenario: SCENARIO,
      transport,
      llm: createFakeLlm([], { ok: false, reason: 'busy' }),
      maxTokens: 300,
    });

    expect(transport.sent[0]).toEqual({
      chatId: '120363000000000001@g.us',
      text: 'Estoy ocupado con otra respuesta, probá en un rato.',
    });
  });
});
