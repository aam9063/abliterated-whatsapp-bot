import { describe, expect, it } from 'vitest';
import { buildChatCompletionBody } from './request.ts';

const REQUEST = {
  messages: [{ role: 'user' as const, content: 'hola' }],
  maxTokens: 300,
};

describe('buildChatCompletionBody', () => {
  it('sends the model, messages, max_tokens and a non streaming request', () => {
    expect(buildChatCompletionBody(REQUEST, { model: 'local', disableThinking: true })).toEqual({
      model: 'local',
      messages: REQUEST.messages,
      max_tokens: 300,
      stream: false,
      chat_template_kwargs: { enable_thinking: false },
    });
  });

  it('never includes tools or functions', () => {
    const serialized = JSON.stringify(
      buildChatCompletionBody(REQUEST, { model: 'local', disableThinking: true }),
    );

    expect(serialized).not.toContain('"tools"');
    expect(serialized).not.toContain('"functions"');
  });

  it('omits the thinking kwargs when thinking is left enabled', () => {
    const body = buildChatCompletionBody(REQUEST, { model: 'local', disableThinking: false });

    expect(body).not.toHaveProperty('chat_template_kwargs');
  });
});
