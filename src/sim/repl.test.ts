import { PassThrough, Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createFakeLlm } from '../features/llm/index.ts';
import { runRepl } from './repl.ts';

interface ReplHarness {
  readonly lines: string[];
  readonly done: Promise<void>;
}

function startRepl(script: readonly string[], replies: readonly string[]): ReplHarness {
  const lines: string[] = [];
  const output = new PassThrough();
  output.resume();

  const done = runRepl({
    llm: createFakeLlm(replies),
    maxTokens: 100,
    write: (line) => lines.push(line),
    input: Readable.from(script.map((line) => `${line}\n`)),
    output,
  });

  return { lines, done };
}

describe('runRepl', () => {
  it('answers every line through the model and exits on /salir', async () => {
    const harness = startRepl(['hola', '/salir', 'esto no se responde'], ['Hola colega']);

    await harness.done;

    expect(harness.lines).toEqual([
      'Simulador interactivo. Escribí /salir para cortar.',
      'bot> Hola colega',
    ]);
  });

  it('returns when the input closes instead of waiting forever', async () => {
    const harness = startRepl(['hola'], ['Hola colega']);

    await expect(harness.done).resolves.toBeUndefined();
    expect(harness.lines.at(-1)).toBe('bot> Hola colega');
  });

  it('skips blank lines', async () => {
    const harness = startRepl(['   ', '/salir'], ['no debería usarse']);

    await harness.done;

    expect(harness.lines).toHaveLength(1);
  });
});
