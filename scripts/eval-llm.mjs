#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { loadConfig } from '../src/config/index.ts';
import { SYSTEM_PROMPT } from '../src/features/conversation/index.ts';
import { stripThinking } from '../src/features/llm/index.ts';
import { buildChatCompletionBody } from '../src/features/llm/domain/request.ts';

const DEFAULT_RUNS = 3;

function parseArgs(argv) {
  const options = { runs: DEFAULT_RUNS, out: undefined, label: 'model' };
  for (let index = 0; index < argv.length; index += 1) {
    const [flag, value] = [argv[index], argv[index + 1]];
    if (value === undefined) throw new Error(`${flag} needs a value`);
    if (flag === '--runs') {
      options.runs = Number.parseInt(value, 10);
      index += 1;
    } else if (flag === '--out') {
      options.out = value;
      index += 1;
    } else if (flag === '--label') {
      options.label = value;
      index += 1;
    } else {
      throw new Error(`unknown argument: ${flag}`);
    }
  }
  if (!Number.isInteger(options.runs) || options.runs < 1) throw new Error('--runs must be >= 1');
  return options;
}

function percentile(values, fraction) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1);
  return sorted[index];
}

function median(values) {
  return percentile(values, 0.5);
}

async function ask(config, prompt) {
  const body = buildChatCompletionBody(
    { messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: prompt }], maxTokens: config.llmMaxTokens },
    { model: config.llmModel, disableThinking: config.llmDisableThinking },
  );
  const startedAt = performance.now();
  const response = await fetch(new URL('/v1/chat/completions', config.llmBaseUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(config.llmTimeoutMs),
  });
  const elapsedMs = performance.now() - startedAt;
  if (!response.ok) throw new Error(`HTTP ${response.status} for prompt: ${prompt}`);
  const payload = await response.json();
  const choice = payload.choices?.[0];
  if (choice === undefined) throw new Error(`no completion for prompt: ${prompt}`);
  const text = stripThinking(choice.message?.content ?? '');
  const timings = payload.timings ?? {};
  return {
    prompt,
    text,
    elapsedMs,
    promptTokens: payload.usage?.prompt_tokens ?? 0,
    completionTokens: payload.usage?.completion_tokens ?? 0,
    generationTokensPerSecond: timings.predicted_per_second ?? 0,
    finishReason: choice.finish_reason ?? 'unknown',
  };
}

function renderReport({ label, config, suite, results }) {
  const generation = results.map((result) => result.generationTokensPerSecond).filter((value) => value > 0);
  const elapsed = results.map((result) => result.elapsedMs);
  const lines = [
    `# Model evaluation — ${label}`,
    '',
    `- Server: \`${config.llmBaseUrl}\``,
    `- Model id: \`${config.llmModel}\``,
    `- Suite: ${suite.name} (\`evals/prompts.json\`)`,
    `- Runs per prompt: ${results.length / suite.prompts.length}`,
    `- max_tokens: ${config.llmMaxTokens}`,
    '',
    '## Summary',
    '',
    '| Metric | p50 | p95 |',
    '| --- | --- | --- |',
    `| End-to-end latency (ms) | ${Math.round(median(elapsed))} | ${Math.round(percentile(elapsed, 0.95))} |`,
    `| Generation speed (tok/s) | ${median(generation).toFixed(1)} | ${percentile(generation, 0.95).toFixed(1)} |`,
    '',
    '## Per prompt',
    '',
    '| Prompt | Runs | p50 latency (ms) | p50 tok/s | tokens out | finishes |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const entry of suite.prompts) {
    const rows = results.filter((result) => result.prompt === entry.prompt);
    const finishes = [...new Set(rows.map((row) => row.finishReason))].join(', ');
    lines.push(
      `| ${entry.id} | ${rows.length} | ${Math.round(median(rows.map((row) => row.elapsedMs)))} | ${median(rows.map((row) => row.generationTokensPerSecond)).toFixed(1)} | ${median(rows.map((row) => row.completionTokens))} | ${finishes} |`,
    );
  }
  lines.push('', '## Replies (first run per prompt)', '');
  for (const entry of suite.prompts) {
    const first = results.find((result) => result.prompt === entry.prompt);
    lines.push(`### ${entry.id}`, '', '> ' + entry.prompt, '', first?.text ?? '(no reply)', '');
  }
  return lines.join('\n');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const config = loadConfig();
  const suite = JSON.parse(await readFile('evals/prompts.json', 'utf8'));
  const results = [];

  for (const entry of suite.prompts) {
    for (let run = 1; run <= options.runs; run += 1) {
      process.stdout.write(`[${entry.id} ${run}/${options.runs}] `);
      const result = await ask(config, entry.prompt);
      results.push(result);
      process.stdout.write(`${Math.round(result.elapsedMs)} ms, ${result.generationTokensPerSecond.toFixed(1)} tok/s\n`);
    }
  }

  const report = renderReport({ label: options.label, config, suite, results });
  const out = resolve(options.out ?? `evals/reports/${options.label.replaceAll(/\W+/g, '-').toLowerCase()}.md`);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, report, 'utf8');
  process.stdout.write(`\nreport: ${out}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
