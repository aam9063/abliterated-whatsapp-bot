# colega-bot

A WhatsApp group bot powered by a local, abliterated language model. Every message is answered on
the machine it runs on: the model is reached over `localhost`, there is no third-party API, no
message text is stored, and the bot only speaks when someone addresses it and only in chats listed
in an allowlist.

It is built for one group of friends, one GPU and one operator. That constraint is the design:
local first, small surface, hard limits enforced by CI rather than by good intentions.

**State:** M0–M4 are merged and verified; M5's measurements and persona rubric are done for the 14B
model, with the 30B-A3B comparison still pending. The real-WhatsApp acceptance test is pending too,
because it needs a secondary phone number. Everything else below was run, not described.

## Quick start

```bash
pnpm install
pnpm check                                                     # typecheck, lint, tests, arch, hygiene
pnpm sim -- --scenario fixtures/scenarios/hola.json            # no GPU, no phone, deterministic model
```

Expected output of the last command:

```
# Scenario: hola

> 34600000001@s.whatsapp.net: !bot hola, ¿quién sos?
< bot: Soy el bot del grupo. Todavía estoy armándome, pero ya sé contestar.
```

To talk to a real model instead of the fake one, start `llama-server` first and add `--live`:

```bash
pnpm sim -- --scenario fixtures/scenarios/hola.json --live
```

The exact launch command, the CUDA build that works on Blackwell and the measured numbers are in
[`docs/runbook.md`](docs/runbook.md). To connect real WhatsApp, `pnpm dev:wa` needs `ALLOWED_GROUPS`
and a one-time pairing code — the pairing steps are in the same runbook.

## How it works

```
WhatsApp group ──► transport ──► trigger ──► rate limit ──► history ──► prompt
                                                                         │
                    sendToChat ◄── output shaping ◄── model ◄────────────┘
```

| Stage | What it decides | Code |
|---|---|---|
| transport | turns WhatsApp events into `IncomingMessage`, reconnects, drops history | `src/features/transport-whatsapp/` |
| trigger | is this message addressed to the bot? eight ordered rules | `src/features/trigger/` |
| rate limit | per-user and global sliding window; a denied invocation gets silence | `src/features/guardrails/` |
| history | bounded per-chat ring buffer | `src/features/conversation/` |
| prompt | system persona first, new turn last, oldest history dropped to fit a token budget | `src/features/conversation/` |
| model | OpenAI-compatible client, single in-flight request, queue of 3, timeout | `src/features/llm/` |
| output shaping | trims and caps the reply | `src/features/guardrails/` |
| sendToChat | the only outbound path; refuses any chat outside the allowlist | `src/features/transport-whatsapp/` |

`src/main.ts` is the composition root: it picks fakes or real adapters and starts the bot. No
feature chooses its own adapter.

## Guardrails by design

These are the promises the bot makes. Each one is enforced by something that fails loudly, not by a
line in a rule file.

| Promise | Enforced by |
|---|---|
| It only writes to chats in `ALLOWED_GROUPS` | `sendToChat` + contract test; exact membership, so a lookalike chat id is refused |
| It only answers when addressed (prefix, mention, or reply to its own message) | trigger unit tests + simulator scenarios |
| It never answers its own messages, another bot, or anything older than the connection | trigger tests + the `own-message`, `other-bot`, `stale` scenarios |
| The model has no tools, no file access, no web access | the request builder cannot emit `tools`/`functions`; a test asserts the serialized body |
| Message text is never logged or persisted | the pipeline logs metadata only; a canary test asserts text never reaches the log, and the real log file was checked after a full run |
| Sessions and model weights are never committed | `pnpm hygiene` inspects tracked files and fails on `auth/`, `.env*`, `*.gguf`, `logs/` |
| One active model request, bounded queue, no retry loops | queue tests; a full queue answers "busy" instead of piling up |
| Only administrators can pause the bot | `ADMIN_IDS`; a command from anyone else gets silence, not a refusal |

## Configuration

Everything is read once, in `src/config/`, validated with zod; a bad value fails with the variable
name instead of a stack trace. The full table lives in [`docs/runbook.md`](docs/runbook.md). The
ones that matter first:

| Variable | Default | Why you would set it |
|---|---|---|
| `LLM_BASE_URL` | `http://127.0.0.1:8080` | point at `llama-server` |
| `LLM_MODEL` | `local-model` | the id returned by `/v1/models` |
| `ALLOWED_GROUPS` | empty | the test group's JID; empty means the bot may not write anywhere |
| `BOT_PREFIX` | `!bot` | the invocation prefix |
| `ADMIN_IDS` | empty | who may `pausa`, `reanuda`, `estado` |
| `WA_PHONE_NUMBER` | unset | the secondary number, only needed for the first pairing |

## Commands

| Command | What it does |
|---|---|
| `pnpm check` | the gate: typecheck, lint, tests, architecture, repo hygiene |
| `pnpm test` | Vitest, 164 tests |
| `pnpm sim -- --scenario <file> [--out <file>] [--live]` | run a scripted group through the real pipeline |
| `pnpm sim:repl -- [--live]` | interactive chat against the model |
| `pnpm dev:wa` | real WhatsApp, test group only |
| `pnpm eval:llm -- --runs 3 --label "<model>"` | measure the model the bot actually talks to |
| `pnpm arch` | dependency-cruiser: feature isolation, domain purity, single outbound path |

## Repository layout

```
src/
  main.ts                 composition root and CLI
  app.ts                  the pipeline (trigger → limits → history → model → send)
  config/                 the only place that reads process.env
  features/
    _template/            the canonical feature pattern; copy this
    transport-whatsapp/   Baileys adapter, fake transport, the outbound allowlist
    trigger/              invocation rules
    conversation/         bounded history and prompt assembly
    llm/                  model client, queue, HTTP adapter, fake
    guardrails/           rate limits and output shaping
    admin/                pause, resume, status
  infra/                  clock and logger
  sim/                    scenario loader, runner, REPL
fixtures/scenarios/       scripted groups (hola, spam, injection, admin-*)
fixtures/events/          recorded WhatsApp events for the normalizer
evals/                    prompt set, rubric, measured reports
docs/                     runbook, feature map, glossary
odd/tasks/                one feature document per milestone, with its evidence
```

## Verified state

Measured on an RTX 5070 (12 GB) with Qwen3-14B abliterated Q4_K_M, 3 runs over 6 prompts:

| Metric | p50 | p95 |
|---|---|---|
| End-to-end latency | 495 ms | 752 ms |
| Generation speed | 63.2 tok/s | 66.2 tok/s |

Those numbers are from the run *after* the persona tightening, so they include the two extra prompt
lines; the first run measured 442 ms / 868 ms and 63.3 tok/s, i.e. the rules cost nothing measurable.

VRAM 10.5 GB of 12.2. Reports in [`evals/reports/`](evals/reports/), persona scores in
[`evals/persona-scores-qwen3-14b-q4km.md`](evals/persona-scores-qwen3-14b-q4km.md).

Not verified, and said plainly: pairing a real phone and answering in a real group (needs a
secondary number), and the 30B-A3B comparison (needs its weights). Nothing here claims otherwise.

## Working on it

Branches come from `dev` as `feat/<slug>`, `fix/<slug>` or `chore/<slug>`, and every change lands as
a pull request **into `dev`** with Conventional Commits. `main` receives promotions by hand. Nobody
merges their own pull request.

Before a PR opens, `pnpm check` must be green. That gate is executable on purpose: a deep import
between features, I/O inside a domain directory, or a magic number in feature logic fails the build
rather than the review.

`AGENTS.md` holds the operating rules for AI agents working here; `BRIEF.md` holds the product brief
and the milestone plan. Both are worth reading before the first change.

## Documentation

| Document | Read it when |
|---|---|
| [`BRIEF.md`](BRIEF.md) | you want the why, the scope and the milestone plan |
| [`AGENTS.md`](AGENTS.md) | you are changing code: gates, conventions, Git flow |
| [`docs/runbook.md`](docs/runbook.md) | you need to start the model, pair WhatsApp or read every env var |
| [`docs/feature-map.md`](docs/feature-map.md) | you need to find where a behaviour lives |
| [`docs/glossary.md`](docs/glossary.md) | a term (JID, LID, abliterated, MoE) is unfamiliar |
| [`evals/README.md`](evals/README.md) | you are measuring the model or scoring the persona |
| [`odd/tasks/`](odd/tasks/) | you want the evidence behind a milestone |

## License and use

No license has been chosen yet. The project is built for private use in one group of friends, and
the unofficial WhatsApp client it depends on is used at the operator's own risk: the bot answers
only when invoked, writes only to allowlisted chats, and never contacts people who did not ask.
