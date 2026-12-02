# Feature Map

Where every feature lives and how to reach it, so a vague report ("the bot ignored me",
"it answered twice") maps to code and to a reproduction path. Format and maintenance rules:
`AGENTS.md` §3.

Any PR that adds, moves, renames or removes a feature, chat command, config key or scenario
updates this file in the same PR.

## `_template`
- What it is (user point of view): nothing yet — it is the canonical feature skeleton every new feature is copied from.
- Sub-features: a pure domain function, a port (`Clock`), a fake adapter, a unit test, a README.
- How to reach it: `pnpm test` runs its test; `src/features/_template/README.md` documents the layout.
- Chat commands: none.
- Config keys: none.
- Code location: `src/features/_template/`
- External systems involved: none (fakes only).
- Known pitfalls: it is not dead code to be deleted; it is the reference pattern. Imports of its internals from outside the directory are rejected by `pnpm arch`.

## `transport-whatsapp` (planned, M3)
- What it is: the bot appears as one more contact in the group and reconnects by itself.
- Sub-features: pairing, session persistence in `auth/`, reconnection with backoff, message normalization, typing indicator, ignore history older than connection time.
- How to reach it: `pnpm dev:wa` (real WhatsApp, test group only).
- Chat commands: none.
- Config keys: `ALLOWED_GROUPS`, session/auth path.
- Code location: `src/features/transport-whatsapp/`
- External systems involved: WhatsApp Web protocol through the `baileys` package.
- Known pitfalls: participant IDs may arrive as LID; `messages.upsert` delivers both new and historical messages.

## `trigger` (planned, M2)
- What it is: decides whether a message is addressed to the bot.
- Sub-features: `!bot` prefix, bot mention, reply to a bot message, self and other-bot message rejection, connection-time cutoff.
- How to reach it: simulator scenarios in `fixtures/scenarios/`.
- Chat commands: `!bot <text>`.
- Config keys: none beyond the prefix default.
- Code location: `src/features/trigger/`
- External systems involved: none.
- Known pitfalls: quoted replies and mentions must be read from the raw Baileys message, not only from the plain text.

## `conversation` (planned, M2)
- What it is: remembers what was just said and assembles the prompt.
- Sub-features: bounded in-memory ring buffer per group, context budget, prompt assembly with clear delimiters.
- How to reach it: simulator scenarios.
- Chat commands: none.
- Config keys: history size (default 20), context token budget (default 3000 of 8192).
- Code location: `src/features/conversation/`
- External systems involved: none.
- Known pitfalls: it is the prompt-injection surface; delimiters and the absence of tools are the defence.

## `llm` (planned, M1)
- What it is: talks to the local model.
- Sub-features: OpenAI-compatible client, 60 s timeout, single in-flight request with a queue of 3, `<think>` block removal.
- How to reach it: `pnpm sim`, `pnpm bench:llm`.
- Chat commands: none.
- Config keys: `LLM_BASE_URL`, `LLM_MODEL`, `LLM_MODEL_PATH` (for benchmarks only), `max_tokens` (default 300).
- Code location: `src/features/llm/`
- External systems involved: `llama-server` on `http://127.0.0.1:8080`.
- Known pitfalls: requests must never carry `tools`/`functions`; Qwen3 reasoning mode must be disabled per request.

## `guardrails` (planned, M2)
- What it is: stops spam and trims long answers.
- Sub-features: per-user rate limit (3/min), global rate limit (10/min), 1200-character output cap, blocked output patterns.
- How to reach it: simulator scenarios.
- Chat commands: none.
- Config keys: the limits above.
- Code location: `src/features/guardrails/`
- External systems involved: none.
- Known pitfalls: limits are config values, never literals in logic (enforced by `no-magic-numbers`).

## `admin` (planned, M4)
- What it is: pause, resume and report the bot state.
- Sub-features: authorization of configured administrators, pause/resume, status report.
- How to reach it: chat commands in the allowlisted group.
- Chat commands: `!bot pausa`, `!bot reanuda`, `!bot estado`.
- Config keys: administrator list.
- Code location: `src/features/admin/`
- External systems involved: none.
- Known pitfalls: authorization is a high-risk area; a non-administrator must get no privileged effect and no information leak.

## `config` (planned, M1)
- What it is: the only place that reads environment variables.
- Sub-features: zod schema for every variable with defaults from `BRIEF.md` §5.
- How to reach it: `src/config/`
- Chat commands: none.
- Config keys: all of them.
- Code location: `src/config/`
- External systems involved: none.
- Known pitfalls: reading `process.env` anywhere else is rejected by `pnpm lint`.
