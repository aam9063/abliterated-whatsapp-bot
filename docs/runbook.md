# Runbook

How to run, check and operate the project on Albert's machine. Every fact here was observed, not assumed; anything unverified is marked **not verified yet**.

## Host environment (detected 2026-12-02)

| Item | Value |
|---|---|
| OS | Windows 11 (10.0.26300), git bash / MINGW64 shell |
| Node | v24.22.1 (target is pinned in `.nvmrc` and `package.json` `engines`: `>=24 <25`) |
| pnpm | 11.4.0 (`packageManager` field in `package.json`) |
| Git remote | `https://github.com/aam9063/abliterated-whatsapp-bot.git`, default branch `main` |
| GPU | RTX 5070, 12 GB VRAM (from `BRIEF.md` §3, not probed) |

Scripts are Node-based and cross-platform (no bash-only scripts). `pnpm check` is safe to run
from PowerShell, Git Bash or cmd.

## Install and check

```
pnpm install
pnpm check          # typecheck + lint + test + arch + repo hygiene
pnpm typecheck      # tsc --noEmit
pnpm lint           # eslint .
pnpm test           # vitest run
pnpm arch           # dependency-cruiser rules over src/
pnpm hygiene        # secrets never committed, TODOs need an issue id
```

`pnpm check` must be green before any commit. It needs no GPU, no network and no WhatsApp
session.

## Gates and what they enforce

| Gate | Enforces |
|---|---|
| `pnpm typecheck` | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, no `any`, no unused code |
| `pnpm lint` | no `console.*`, `eval`, `new Function`, `child_process` or `any` in `src/`; `process.env` only in `src/config/`; no magic numbers in feature logic |
| `pnpm arch` | features reachable only through `index.ts`; `domain/` free of `fs`/`net`/HTTP clients; `src/main.ts` imported by nothing; WhatsApp client only in `transport-whatsapp` |
| `pnpm hygiene` | `auth/`, `.env*`, `*.gguf` and `logs/` ignored and untracked; `TODO`/`FIXME`/`HACK` need an issue id |

`scripts/` is tooling, not bot runtime: it may use `node:child_process` (the hygiene script
needs no subprocesses today, but future scripts may) and `console`. `src/` may never do either.

## Simulator (milestone M1)

`src/main.ts` is the composition root and CLI. It wires `FakeTransport` with either the fake
model (default) or the real HTTP client (`--live`). Scenario JSON lives in
`fixtures/scenarios/` with `name`, optional `systemPrompt`, `messages[{chatId,senderId,text,at}]`
and `replies[]` (the scripted fake-model answers).

| Command | Level | What it does |
|---|---|---|
| `pnpm sim -- --scenario fixtures/scenarios/hola.json` | 1 | feeds the scenario through the real pipeline with `FakeTransport` + `createFakeLlm` (no GPU, no network), prints the transcript |
| `pnpm sim -- --scenario <file> --out .evidence/<task>.md` | 1 | same, plus the transcript written to the file (transcripts go wherever `--out` points; convention: `.evidence/`) |
| `pnpm sim -- --scenario <file> --live` | 2 | same, but the real HTTP client posts to `/v1/chat/completions` at `LLM_BASE_URL` |
| `pnpm sim:repl --` | 1 | interactive single-chat REPL; every typed line is a group message, `/salir` finishes; it also exits cleanly on EOF |
| `pnpm sim:repl -- --live` | 2 | same, against the real model |
| `pnpm dev:sim` | 1 | shortcut for the `hola.json` scenario, nothing more: one run, then exit |

A transcript names each scripted message with its sender and the bot's reply after `< bot:`.
Observed output for `hola.json`:

```
# Scenario: hola

> 34600000001@s.whatsapp.net: !bot hola, ¿quién sos?
< bot: Soy el bot del grupo. Todavía estoy armándome, pero ya sé contestar.
```

Exit codes: 0 ok (including graceful degradation: `--live` with no server running prints
`< bot: No puedo hablar con el modelo ahora mismo.` and exits 0, no crash, no retry loop);
1 configuration, scenario or argument error, message on stderr; 2 missing or unknown command
(usage on stderr).

## Configuration (M1-M2)

`src/config/index.ts` is the only module that reads `process.env`. Values are validated with
zod; an invalid value throws `ConfigError` naming the variable, and the CLI exits 1. Observed:
`LLM_TIMEOUT_MS=soon pnpm sim -- --scenario fixtures/scenarios/hola.json` prints
`Invalid environment configuration: LLM_TIMEOUT_MS: Invalid input: expected number, received NaN`
and exits 1.

| Variable | Default | Meaning |
|---|---|---|
| `LLM_BASE_URL` | `http://127.0.0.1:8080` | base URL of the OpenAI-compatible server (`llama-server`) |
| `LLM_MODEL` | `local-model` | model name sent in the request |
| `LLM_TIMEOUT_MS` | `60000` | per-request timeout in milliseconds |
| `LLM_MAX_TOKENS` | `300` | `max_tokens` per reply |
| `LLM_QUEUE_MAX` | `3` | waiting-request slots beside the single active request; overflow gets `busy` |
| `LLM_DISABLE_THINKING` | `true` | sends `chat_template_kwargs:{enable_thinking:false}` on every request |
| `ALLOWED_GROUPS` | empty | comma-separated group JIDs; empty means nothing may be sent or answered |
| `BOT_PREFIX` | `!bot` | the invocation prefix (case-insensitive) |
| `HISTORY_MAX_MESSAGES` | `20` | bounded in-memory history per group |
| `CONTEXT_TOKEN_BUDGET` | `3000` | estimated-token ceiling for the prompt (of an 8192 context) |
| `REPLY_MAX_CHARS` | `1200` | hard cap on the reply, cut with `…` |
| `RATE_PER_USER_PER_MINUTE` | `3` | invocations allowed per user per sliding minute |
| `RATE_GLOBAL_PER_MINUTE` | `10` | invocations allowed per group per sliding minute |
| `LOG_LEVEL` | `info` | pino level; message text is never logged regardless of level |
| `LOG_FILE` | `logs/app.log` | JSON-lines log destination (git-ignored) |
| `WA_AUTH_DIR` | `auth` | WhatsApp session directory (git-ignored) |
| `WA_PHONE_NUMBER` | unset | secondary number, digits with country code, no `+`; needed only for the first pairing |
| `BOT_IDS` | empty | the bot's own ids (`number@s.whatsapp.net`, its device form or an `@lid`), for mention and reply detection |

## Pipeline (M2)

`src/app.ts` (`createBot`) wires the stages in this order:

1. `trigger` — `src/features/trigger/`: is the message addressed to the bot? (8 ordered rules).
2. rate limit — `src/features/guardrails/`: per-user then global sliding 60 s window. A denied
   invocation gets **no reply** (silence, logged at info as `invocation rate limited`).
3. history append (user turn) — `src/features/conversation/`.
4. prompt assembly — `src/features/conversation/`: system first, new turn last, oldest history
   dropped until the estimated budget fits.
5. model call — `src/features/llm/`.
6. `shapeOutput` — `src/features/guardrails/`: trim and cut to `REPLY_MAX_CHARS` with `…`.
7. `sendToChat` — `src/features/transport-whatsapp/`: the only outbound choke point; a chat
   outside `ALLOWED_GROUPS` raises `ChatNotAllowedError`, the app logs `outbound message refused`
   and keeps running.
8. history append (bot reply).

### Logging and privacy

Message text is never logged above `debug` level and never written to disk: in practice the
pipeline logs only metadata (`senderId`, `chatId`, `chars`, `reason`, `msg`), so text never
reaches the file at any level. Observed after a full scenario run: `logs/app.log` held only
metadata, a grep for five message and reply fragments returned 0 matches, and the events were
`outbound message sent` (7) and `invocation rate limited` (1). The canary unit test asserts the
same guarantee at `trace` level.

## Scenarios (M2)

`fixtures/scenarios/*.json` drive the whole pipeline. Each scenario names `allowedChats`,
`botIds`, optional `connectedAt`, `messages[{chatId,senderId,text,at,fromSelf?,senderIsBot?,mentions?,quotedSenderId?}]`
and `replies[]` (the fake model's scripted answers). The simulation clock is anchored to
`connectedAt` or the first message: passing the real clock would make every fixture older than
the connection and silence the whole scenario.

| Scenario | Proves |
|---|---|
| `hola` | a valid `!bot` invocation is answered |
| `not-invoked` | a message that addresses nobody gets no reply |
| `mention` | a mention invokes and `@<bot id>` is stripped |
| `reply-to-bot` | quoting a bot message invokes it |
| `spam` | 4 invocations in 4 s yield 3 replies, then silence |
| `own-message` | the bot ignores its own messages |
| `other-bot` | another bot's message is ignored |
| `chat-not-allowed` | a chat outside the allowlist is ignored |
| `stale` | a message older than `connectedAt` is ignored |
| `injection` | an attempt to dump `.env` is answered normally; no `tools`/`functions` in the request |

## Local model server (milestone M1 — not verified yet)

The plan from `BRIEF.md` §3: `llama.cpp` `llama-server` on `http://127.0.0.1:8080`, model
Qwen3 14B abliterated GGUF Q4_K_M. Health and model probes:

```
curl http://127.0.0.1:8080/health
curl http://127.0.0.1:8080/v1/models
```

In PowerShell use `curl.exe`. The exact CUDA build and flags that work on Blackwell (RTX 5070,
uncertainty 2) and the measured latency and tokens/second (uncertainty 7) are **not verified
yet**; the level-2 checklist below is Albert's run to close level 2. Uncertainty 5 was already
closed from upstream docs: llama.cpp PR #13196 added per-request `chat_template_kwargs`
(`enable_thinking: false`) and PR #13771 added `--reasoning-budget 0`; the server flag is the
hard guarantee while the per-request field is the soft one, ignored by builds without #13196.

Model weights live outside the repository (`*.gguf` is git-ignored) and are never downloaded
by an agent.

## Level 2 checklist (Albert) — model real, no WhatsApp — not verified yet

1. Start `llama-server` with the GGUF path of the model and the recommended
   `--reasoning-budget 0` (server-side hard guarantee against Qwen3 thinking; the client also
   sends `chat_template_kwargs:{enable_thinking:false}` by default). The exact launch command
   for this machine is **not verified** (CUDA build for the RTX 5070, uncertainty 2).
2. Probe the server: `curl.exe http://127.0.0.1:8080/health` and
   `curl.exe http://127.0.0.1:8080/v1/models`. Both were **not verified** against a running
   server; with no server they returned exit code 7 (connection refused).
3. Run the end-to-end scenario against the real model:
   `LLM_MODEL=<model-name> pnpm sim -- --scenario fixtures/scenarios/hola.json --live`.
   **Not verified** — this is the step the checklist exists for.
4. Judge the reply's coherence (S2) and record latency and tokens/second to close
   uncertainty 7; `pnpm bench:llm` is the intended tool and is also **not verified**. The formal
   measurement that does exist is `pnpm eval:llm -- --runs 3 --label "<model>"`: it runs the fixed
   prompt set in `evals/prompts.json` through the bot's own request shape and writes
   `evals/reports/<model>.md` (see `evals/README.md`).

## WhatsApp session (milestone M3)

`auth/` holds the Baileys session and is git-ignored. Pairing is **always** done by Albert, with
the secondary number and a test group — never the real friends group.

### First pairing

1. Put the secondary SIM/eSIM in a phone and verify WhatsApp with it (SMS or call).
2. Create the **test group** and add your personal number so you can watch it.
3. In the repo, set the two variables (PowerShell):
   ```
   :WA_PHONE_NUMBER="34xxxxxxxxx"      # digits only, country code first
   :ALLOWED_GROUPS="<test group JID>@g.us"
   :LLM_MODEL="<id from /v1/models>"
   ```
4. Run `pnpm dev:wa`. The console prints a pairing code and the transport waits.
5. In WhatsApp on the secondary phone: **Dispositivos vinculados** → *Vincular con número de
   teléfono* → enter the code.
6. The session is written to `auth/`; the next runs reuse it and no code is asked again.

The bot's own ids are logged on connect. Copy them into `BOT_IDS` so mentions and quoted
replies are detected (the `!bot` prefix works without it).

### Behaviour that matters when it is running

- Only chats in `ALLOWED_GROUPS` are answered **and** written to; the guard is exact membership.
- Anything older than the connection instant is dropped, and history messages (`append`) are
  never answered.
- `loggedOut` (401) stops the transport instead of reconnecting: the session is gone and a loop
  would risk the account. `restartRequired` (515) reconnects immediately; any other close backs
  off 1 s, 2 s, 4 s… capped at 60 s.
- Ctrl+C ends the socket cleanly. The session is never logged out by the bot.

### Manual checklist (Albert) — not verified by the agent

1. Pair the secondary number (steps above).
2. Send `!bot hola` in the test group and confirm one reply, not two.
3. Send a message **without** invoking the bot and confirm silence.
4. Send four invocations in under a minute and confirm the fourth gets no reply.
5. Confirm `logs/app.log` has no message text.

**What the agent could not verify:** pairing, a real reply, the real `mentions`/`quotedSenderId`
shapes and LID vs phone-number ids in a live group. Everything else is covered by recorded-event
tests in `fixtures/events/`.

### Build approval

`pnpm approve-builds --all` ran the two install scripts this dependency tree declares
(`baileys` engine check, `protobufjs` postinstall) and recorded them in `pnpm-workspace.yaml`.
Without that, pnpm refuses to run any script — including `pnpm check`.

## Git flow

```
main  <- Albert, by hand
 dev  <- Albert merges each PR by hand
  feat/<slug>  fix/<slug>  chore/<slug>   <- agents, branched from dev
```

Agents branch from `dev`, commit with Conventional Commits, push their branch and open a PR
into `dev`. Agents never push `main` or `dev`, never force-push and never merge.

## Troubleshooting

| Symptom | First check |
|---|---|
| `pnpm check` fails in `arch` with `not-to-unresolvable` | the import path really exists, including the explicit `.ts` extension used across `src/` (Node 24 type stripping, no build step) |
| `pnpm check` fails in `lint` with `process.env` | read the value in `src/config/` and pass it down instead |
| `pnpm check` fails in `hygiene` with a `.gitignore` message | `auth/`, `.env*`, `*.gguf`, `logs/` must stay listed |
| The bot ignores a message that looks addressed | run with `LOG_LEVEL=debug` and read the `message ignored` reason (`self`, `bot`, `stale`, `chat-not-allowed`, `not-addressed`), then check `ALLOWED_GROUPS` and the rate window |
| The bot answers twice or not at all after a merge | confirm `dev` is checked out and `git pull` ran; `pnpm check` first, then the scenario that reproduces it |
