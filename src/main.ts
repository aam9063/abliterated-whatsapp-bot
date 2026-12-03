import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ConfigError, loadConfig } from './config/index.ts';
import { createFakeLlm, createHttpLlmClient, type LlmClient } from './features/llm/index.ts';
import { createFakeTransport } from './features/transport-whatsapp/index.ts';
import { createFileLogger } from './infra/logger.ts';
import {
  ScenarioError,
  UsageError,
  loadScenario,
  parseArgs,
  runRepl,
  runScenario,
} from './sim/index.ts';

const EXIT_OK = 0;
const EXIT_FAILURE = 1;
const EXIT_USAGE = 2;

const USAGE = [
  'Usage:',
  '  pnpm sim -- --scenario <file> [--out <file>] [--live]',
  '  pnpm sim:repl -- [--live]',
  '',
  'Without --live the simulator uses a deterministic fake model (no GPU, no network).',
].join('\n');

function write(line: string): void {
  process.stdout.write(`${line}\n`);
}

function buildLiveClient(): LlmClient {
  const config = loadConfig();

  return createHttpLlmClient({
    baseUrl: config.llmBaseUrl,
    model: config.llmModel,
    timeoutMs: config.llmTimeoutMs,
    queueMax: config.llmQueueMax,
    disableThinking: config.llmDisableThinking,
  });
}

async function runSim(argv: readonly string[]): Promise<number> {
  const args = parseArgs(argv);
  const config = loadConfig();
  const logger = createFileLogger({ level: config.logLevel, file: config.logFile });

  if (args.mode === 'repl') {
    const llm = args.live
      ? buildLiveClient()
      : createFakeLlm(['(modo offline: pedile al simulador --live para hablar con el modelo real)']);

    await runRepl({ llm, maxTokens: config.llmMaxTokens, write });
    return EXIT_OK;
  }

  if (args.scenarioPath === undefined) {
    throw new UsageError('a scenario run needs --scenario <file>');
  }

  const scenario = await loadScenario(args.scenarioPath);
  const llm = args.live ? buildLiveClient() : createFakeLlm(scenario.replies);
  const { transcript } = await runScenario({
    scenario,
    transport: createFakeTransport(),
    llm,
    config,
    logger,
  });

  write(transcript);

  if (args.outPath !== undefined) {
    await mkdir(dirname(args.outPath), { recursive: true });
    await writeFile(args.outPath, transcript, 'utf8');
  }

  return EXIT_OK;
}

async function main(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv;

  if (command === 'sim') {
    return runSim(rest);
  }

  process.stderr.write(`${USAGE}\n`);
  return EXIT_USAGE;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  if (
    error instanceof ConfigError ||
    error instanceof ScenarioError ||
    error instanceof UsageError
  ) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = EXIT_FAILURE;
  } else {
    throw error;
  }
}
