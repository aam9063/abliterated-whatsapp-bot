import { describe, expect, it } from 'vitest';
import { UsageError, parseArgs } from './args.ts';

describe('parseArgs', () => {
  it('reads a scenario run with an output file', () => {
    expect(parseArgs(['--scenario', 'fixtures/scenarios/hola.json', '--out', '.evidence/x.md'])).toEqual(
      {
        mode: 'scenario',
        live: false,
        scenarioPath: 'fixtures/scenarios/hola.json',
        outPath: '.evidence/x.md',
      },
    );
  });

  it('accepts the separator pnpm forwards as a literal argument', () => {
    expect(parseArgs(['--', '--scenario', 'fixtures/scenarios/hola.json'])).toMatchObject({
      scenarioPath: 'fixtures/scenarios/hola.json',
    });
  });

  it('reads a repl run in live mode', () => {
    expect(parseArgs(['--repl', '--live'])).toEqual({ mode: 'repl', live: true });
  });

  it('requires a scenario file for a scenario run', () => {
    expect(() => parseArgs([])).toThrow(/needs --scenario/);
  });

  it('rejects an unknown argument', () => {
    expect(() => parseArgs(['--wat'])).toThrow(UsageError);
  });

  it('rejects a flag without its value', () => {
    expect(() => parseArgs(['--scenario', '--live'])).toThrow(/needs a value/);
  });
});
