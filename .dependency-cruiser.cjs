/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies make the dependency graph unreadable.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'features-public-api',
      severity: 'error',
      comment: 'Import a feature through its public index.ts, never through its internals.',
      from: { pathNot: '^src/features/[^/]+/' },
      to: { path: '^src/features/[^/]+/(?!index\\.ts$)' },
    },
    {
      name: 'no-cross-feature-deep-import',
      severity: 'error',
      comment: 'A feature may only reach another feature through that feature public index.ts.',
      from: { path: '^src/features/([^/]+)/' },
      to: { path: '^src/features/(?!$1/)[^/]+/(?!index\\.ts$)' },
    },
    {
      name: 'domain-is-pure',
      severity: 'error',
      comment:
        'Domain code has no I/O: no filesystem, no network, no WhatsApp client, no HTTP client.',
      from: { path: '^src/features/[^/]+/domain/' },
      to: {
        path: '^(fs|fs/promises|net|http|https|dns|tls|child_process|worker_threads|baileys|undici|axios|node-fetch|openai|ws)$',
      },
    },
    {
      name: 'whatsapp-only-in-transport',
      severity: 'error',
      comment: 'Only the WhatsApp transport adapter may depend on the WhatsApp client library.',
      from: { pathNot: '^src/features/transport-whatsapp/' },
      to: { path: '^baileys$' },
    },
    {
      name: 'main-is-entry-only',
      severity: 'error',
      comment: 'src/main.ts is the composition root: nothing imports it.',
      from: {},
      to: { path: '^src/main\\.ts$' },
    },
    {
      name: 'no-child-process-in-runtime',
      severity: 'error',
      comment: 'The bot runtime never spawns processes.',
      from: { path: '^src/' },
      to: { path: '^child_process$' },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      comment: 'A dependency that cannot be resolved is a defect, not a warning.',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    exclude: { path: '\\.test\\.ts$' },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
