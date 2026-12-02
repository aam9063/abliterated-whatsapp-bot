import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FORBIDDEN_PATH_PATTERNS = [
  { pattern: /(^|\/)auth\//, reason: 'WhatsApp session data' },
  { pattern: /(^|\/)logs\//, reason: 'local log files' },
  { pattern: /(^|\/)\.env($|\.)/, reason: 'environment values' },
  { pattern: /\.gguf$/, reason: 'model weights' },
];

const TODO_PATTERN = /\b(TODO|FIXME|HACK)\b/u;
const ISSUE_REFERENCE_PATTERN = /#\d+/u;
const SOURCE_EXTENSIONS = ['.ts', '.mts', '.cts', '.js', '.mjs', '.cjs'];
const GITIGNORE_REQUIRED = ['auth/', '.env*', '*.gguf', 'logs/'];

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

/** Only tracked files matter here: an ignored local file is exactly what we want on disk. */
function trackedFiles() {
  const raw = execFileSync('git', ['ls-files', '-z'], {
    cwd: repoRoot,
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
  });

  return raw
    .toString('utf8')
    .split('\0')
    .filter((path) => path.length > 0);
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

function checkNothingForbiddenIsTracked(problems, files) {
  for (const path of files) {
    for (const { pattern, reason } of FORBIDDEN_PATH_PATTERNS) {
      if (pattern.test(path)) {
        problems.push(`${path} must never be committed (${reason})`);
      }
    }
  }
}

function checkNoHistoryComments(problems, files) {
  for (const path of files) {
    if (!SOURCE_EXTENSIONS.some((extension) => path.endsWith(extension))) {
      continue;
    }

    if (!existsSync(join(repoRoot, path))) {
      continue;
    }

    const lines = readFileSync(join(repoRoot, path), 'utf8').split(/\r?\n/u);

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
const files = trackedFiles();

checkRequiredIgnores(problems);
checkNothingForbiddenIsTracked(problems, files);
checkNoHistoryComments(problems, files);

if (problems.length > 0) {
  process.stderr.write(`${problems.join('\n')}\n`);
  process.exit(1);
}

process.stdout.write(`repo hygiene: ok (${String(files.length)} tracked files)\n`);
