export type SimMode = 'scenario' | 'repl';

export interface SimArgs {
  readonly mode: SimMode;
  readonly live: boolean;
  readonly scenarioPath?: string;
  readonly outPath?: string;
}

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

function readValue(argv: readonly string[], index: number, flag: string): string {
  const value = argv[index + 1];

  if (value === undefined || value.startsWith('--')) {
    throw new UsageError(`${flag} needs a value`);
  }

  return value;
}

export function parseArgs(argv: readonly string[]): SimArgs {
  let mode: SimMode = 'scenario';
  let live = false;
  let scenarioPath: string | undefined;
  let outPath: string | undefined;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    switch (argument) {
      case '--':
        break;
      case '--repl':
        mode = 'repl';
        break;
      case '--live':
        live = true;
        break;
      case '--scenario':
        scenarioPath = readValue(argv, index, '--scenario');
        index += 1;
        break;
      case '--out':
        outPath = readValue(argv, index, '--out');
        index += 1;
        break;
      default:
        throw new UsageError(`Unknown argument: ${argument ?? ''}`);
    }
  }

  if (mode === 'scenario' && scenarioPath === undefined) {
    throw new UsageError('a scenario run needs --scenario <file>');
  }

  return {
    mode,
    live,
    ...(scenarioPath === undefined ? {} : { scenarioPath }),
    ...(outPath === undefined ? {} : { outPath }),
  };
}
