import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const FORBIDDEN_PATTERNS = [
  { pattern: /(^|\/)auth\//, reason: 'WhatsApp session data' },
  { pattern: /(^|\/)logs\//, reason: 'local log files' },
  { pattern: /(^|\/)\.env($|\.)/, reason: 'environment secrets' },
  { pattern: /\.gguf$/, reason: 'model weights' },
];

const TODO_PATTERN = /\b(TODO|FIXME|HACK)\b/;
const ISSUE_REFERENCE_PATTERN = /#\d+/;
const SOURCE_EXTENSIONS = ['.ts', '.mts', '.cts', '.js', '.mjs', '.cjs'];
const GITIGNORE_REQUIRED = ['auth/', '.env*', '*.gguf', 'logs/'];

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

function walk(directory) {
  const entries = readdirSync(directory, { withFileTypes: true });
  return entries.flatMap((entry) => {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) {
      return [];
    }
    const absolute = join(directory, entry.name);
    return entry.isDirectory() ? walk(absolute) : [absolute];
  });
}

function checkRequiredIgnores(problems) {
  const gitignore = readFileSync(join(repoRoot, '.gitignore'), 'utf8');
  const lines = gitignore.split(/\r?\n/u).map((line) => line.trim());
  for (const entry of GITIGNORE_REQUIRED) {
    if (!lines.includes(entry)) {
      problems.push(`.gitignore is missing the required entry: ${entry}`);
    }
  }
}

function checkNothingForbiddenIsTracked(problems) {
  for (const absolute of walk(repoRoot)) {
    const path = relative(repoRoot, absolute).split('\\').join('/');
    for (const { pattern, reason } of FORBIDDEN_PATTERNS) {
      if (pattern.test(path)) {
        problems.push(`${path} must never be committed (${reason})`);
      }
    }
  }
}

function checkNoHistoryComments(problems) {
  for (const absolute of walk(repoRoot)) {
    if (!SOURCE_EXTENSIONS.some((extension) => absolute.endsWith(extension))) {
      continue;
    }
    const path = relative(repoRoot, absolute).split('\\').join('/');
    const lines = readFileSync(absolute, 'utf8').split(/\r?\n/u);
    lines.forEach((line, index) => {
      const isComment = /^\s*(\/\/|\/\*|\*)/u.test(line);
      if (!isComment || !TODO_PATTERN.test(line) || ISSUE_REFERENCE_PATTERN.test(line)) {
        return;
      }
      problems.push(`${path}:${index + 1} has a TODO/FIXME/HACK note without an issue id`);
    });
  }
}

const problems = [];
checkRequiredIgnores(problems);
checkNothingForbiddenIsTracked(problems);
checkNoHistoryComments(problems);

if (problems.length > 0) {
  process.stderr.write(`${problems.join('\n')}\n`);
  process.exit(1);
}

process.stdout.write('repo hygiene: ok\n');
