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

## `transport-whatsapp` (implemented, M1-M3)
- What it is: the bot appears as one more contact in the group, reconnects by itself and only writes where it is allowed.
- Sub-features:
  - Implemented (M1): port `Transport` (`start`, `stop`, `send`, `notifyTyping`, `onMessage`) and `createFakeTransport`, which records sends and typing signals.
  - Implemented (M2): the outbound allowlist. `createSendToChat(send, allowedChats)` is the only sanctioned write path: a chat outside the list raises `ChatNotAllowedError` and nothing is written.
  - Implemented (M3): `createBaileysTransport` — multi-file session in `WA_AUTH_DIR`, one-shot pairing code, exponential reconnection with a cap, `end()` on stop, typing signal, and two guards against answering history (`type === 'notify'` and a timestamp newer than the connection instant).
- How to reach it: `pnpm dev:wa` (real WhatsApp, test group only); `pnpm sim` / `pnpm sim:repl` for the fake one.
- Chat commands: none.
- Config keys: `ALLOWED_GROUPS` (comma separated; empty means nothing may be sent), `WA_AUTH_DIR` (`auth`), `WA_PHONE_NUMBER` (digits with country code, needed only for the first pairing), `BOT_IDS` (the bot's own ids, for mention and reply detection).
- Code location: `src/features/transport-whatsapp/`
- External systems involved: WhatsApp Web protocol through `baileys@7.0.0`; nothing else.
- Known pitfalls: participant ids arrive in several shapes (`@s.whatsapp.net`, a device form `number:12@...`, `@lid`), so mention matching compares user parts; a closed socket destroys its emitter, so reconnection creates a new socket; `requestPairingCode` throws unless the socket is open, so it is asked on `connecting`/`qr`; `loggedOut` (401) must never reconnect (loop and ban risk) while `restartRequired` (515) reconnects immediately; sessions live in `auth/` and are never committed.

## `trigger` (implemented, M2)
- What it is: decides whether a message is addressed to the bot, and hands over the text to answer.
- Sub-features: pure `decideInvocation` applying eight ordered rules — own message, other bot, older than the connection time, chat outside the allowlist, `!bot` prefix (case-insensitive, leading spaces ignored), bot mention (removes every `@<bot id>` token), reply to a bot message, otherwise not addressed.
- How to reach it: `pnpm test` (unit tests) and the simulator scenarios in `fixtures/scenarios/`.
- Chat commands: `!bot <text>`, a mention of the bot, or a reply to one of its messages.
- Config keys: `BOT_PREFIX` (`!bot`), `ALLOWED_GROUPS`, and the bot ids the composition root passes in.
- Code location: `src/features/trigger/`
- External systems involved: none (pure function).
- Known pitfalls: mentions and quoted replies must come from the raw message metadata (`mentions`, `quotedSenderId`), not from the plain text; a `!bot` with no text still counts as an invocation with an empty text; every invocation path (prefix, mention, quoted reply) strips `@<bot id>` tokens before the text reaches the model.

## `conversation` (implemented, M2)
- What it is: remembers what was just said in the group and turns it into the prompt the model receives.
- Sub-features: `createConversationBuffer(maxMessages)` keeps one bounded ring per chat (a copy on read, `RangeError` below 1); `buildPrompt` puts the system message first and the new turn last, labels human history as `<senderId>: <text>`, maps the bot's own turns to `assistant`, and drops the oldest history until the estimated cost fits the budget, never dropping the system message or the new turn; `estimateTokens` uses 4 characters per token; `SYSTEM_PROMPT` is the persona: Castilian Spanish from Spain, tuteo (no voseo, no Rioplatense), short replies.
- How to reach it: `pnpm test` (unit tests) and the simulator scenarios; the pipeline that calls it arrives in the next slice.
- Chat commands: none.
- Config keys: `HISTORY_MAX_MESSAGES` (20) and `CONTEXT_TOKEN_BUDGET` (3000), consumed by the pipeline in the next slice.
- Code location: `src/features/conversation/`
- External systems involved: none (pure domain).
- Known pitfalls: it is the prompt-injection surface, and the delimiters plus the absence of tools are the defence; the token estimate is a character proxy, not a real tokenizer, so the budget is deliberately conservative (3000 of an 8192 context).

## `llm` (implemented, M1)
- What it is: talks to the local model: you write in the group, the bot replies with the model's answer.
- Sub-features: port `LlmClient.complete(request)` returning `{ok:true,text}` or `{ok:false,reason:'busy'|'timeout'|'unavailable'}`; bounded single-flight queue (1 active request, `LLM_QUEUE_MAX` waiting, overflow gets `busy`, slot freed before the caller settles); `<think>` block stripping, including an unterminated block cut by `max_tokens`; request builder that cannot emit `tools`/`functions`; HTTP adapter posting to `/v1/chat/completions` with `chat_template_kwargs:{enable_thinking:false}` when thinking is disabled; `createFakeLlm` for tests and the simulator.
- How to reach it: `pnpm sim -- --scenario fixtures/scenarios/hola.json` (fake, always); add `--live` for the real HTTP client against `llama-server`; `pnpm bench:llm` for latency once the model is running.
- Chat commands: none.
- Config keys: `LLM_BASE_URL` (default `http://127.0.0.1:8080`), `LLM_MODEL` (default `local-model`), `LLM_TIMEOUT_MS` (60000), `LLM_MAX_TOKENS` (300), `LLM_QUEUE_MAX` (3), `LLM_DISABLE_THINKING` (true).
- Code location: `src/features/llm/`
- External systems involved: `llama-server` on `http://127.0.0.1:8080`; the fake client, with no network, whenever `--live` is not used.
- Known pitfalls: requests must never carry `tools`/`functions` (contract test); Qwen3 reasoning is disabled per request via `chat_template_kwargs`, and `--reasoning-budget 0` on the server is the hard guarantee (a build without llama.cpp PR #13196 ignores the request field); every failure shape is expected by callers, so `busy`/`timeout`/`unavailable` degrade to a short bot line instead of crashing.

## `guardrails` (implemented, M2)
- What it is: stops spam and keeps answers inside the length the group agreed on.
- Sub-features: `createRateLimiter(policy, clock)` with a sliding 60 s window keyed by `chatId`+`senderId`, per-user checked before global, and a denied check records nothing (spamming cannot extend your own window or eat global quota); `shapeOutput(text, {maxChars})` trims and cuts to `maxChars - 1` plus `…`, never exceeding the cap; `isAllowedChat` for exact membership.
- How to reach it: `pnpm test` (unit tests over an injected clock) and the `spam` scenario; the pipeline that calls it arrives in the next slice.
- Chat commands: none — a rate limited invocation gets silence, never a reply.
- Config keys: `RATE_PER_USER_PER_MINUTE` (3), `RATE_GLOBAL_PER_MINUTE` (10), `REPLY_MAX_CHARS` (1200), `ALLOWED_GROUPS`.
- Code location: `src/features/guardrails/`
- External systems involved: none (pure domain, time only through the `Clock` port).
- Known pitfalls: limits are config values, never literals in logic (enforced by `no-magic-numbers`); the window is closed at exactly 60 s, so a check landing on the boundary is already allowed again.

## `admin` (implemented, M4)
- What it is: pause, resume and ask how the bot is doing, without shell access.
- Sub-features: `parseAdminCommand` (the three control words, exact match after the trigger stripped the prefix), `isAdministrator` comparing user parts, `adminReply` producing the Castilian replies, and the in-memory pause flag with answered/ignored/rate-limited counters in the pipeline.
- How to reach it: chat commands in an allowlisted chat, from an id listed in `ADMIN_IDS`.
- Chat commands: `!bot pausa`, `!bot reanuda`, `!bot estado`.
- Config keys: `ADMIN_IDS` (comma separated; empty means nobody).
- Code location: `src/features/admin/`
- External systems involved: none.
- Known pitfalls: a command from a non-administrator is answered with silence on purpose (no refusal, no hint); the pause is in memory, so a restart resumes the bot; admin commands skip the rate limiter so a paused bot cannot lock its own administrator out.

## `config` (implemented, M1)
- What it is: the only place that reads environment variables; every other module receives validated values at construction.
- Sub-features: zod schema with defaults from `BRIEF.md` §5; on an invalid value it throws `ConfigError` naming the variable.
- How to reach it: `src/config/`. Observed: `LLM_TIMEOUT_MS=soon pnpm sim -- --scenario fixtures/scenarios/hola.json` prints `Invalid environment configuration: LLM_TIMEOUT_MS: Invalid input: expected number, received NaN` and exits 1.
- Chat commands: none.
- Config keys: `LLM_BASE_URL` (http://127.0.0.1:8080), `LLM_MODEL` (local-model), `LLM_TIMEOUT_MS` (60000), `LLM_MAX_TOKENS` (300), `LLM_QUEUE_MAX` (3), `LLM_DISABLE_THINKING` (true); `ALLOWED_GROUPS` (empty), `BOT_PREFIX` (`!bot`), `LOG_LEVEL` (`info`), `LOG_FILE` (`logs/app.log`); and validated here but consumed by the pipeline in the next slice: `HISTORY_MAX_MESSAGES` (20), `CONTEXT_TOKEN_BUDGET` (3000), `REPLY_MAX_CHARS` (1200), `RATE_PER_USER_PER_MINUTE` (3), `RATE_GLOBAL_PER_MINUTE` (10).
- Code location: `src/config/`
- External systems involved: none (reads `process.env` and nothing else).
- Known pitfalls: reading `process.env` anywhere else is rejected by `pnpm lint`; invalid values throw `ConfigError` naming the variable, and `src/main.ts` turns it into exit code 1 with the message on stderr.

## `simulator`
- What it is: a scripted WhatsApp group that drives the whole pipeline — trigger, rate limits, history, prompt, model, output shaping and the allowlisted send — with no phone, no GPU and no network access.
- Sub-features: scenario loader with zod validation, runner that builds a real bot over `FakeTransport`, argument parser (`--scenario`, `--out`, `--live`), interactive REPL, and a transcript that marks each message with the bot's reply or `(sin respuesta)`.
- How to reach it: `pnpm sim -- --scenario fixtures/scenarios/<file>.json [--out <file>] [--live]`, `pnpm sim:repl -- [--live]`, `pnpm dev:sim`.
- Chat commands: any line typed into the REPL is a group message; `/salir` finishes the session.
- Config keys: the full set from `src/config/`; `--live` uses the `LLM_*` values. A scenario may narrow `allowedChats` and `botIds`.
- Code location: `src/sim/`; scenarios in `fixtures/scenarios/*.json`.
- External systems involved: none without `--live` (FakeLlm + FakeTransport). With `--live`: `POST /v1/chat/completions` at `LLM_BASE_URL`.
- The ten scenarios and what each one proves:
  - `hola` — a valid `!bot` invocation is answered.
  - `not-invoked` — a message that addresses nobody gets no reply.
  - `mention` — a bot mention invokes and the `@<bot id>` token is stripped.
  - `reply-to-bot` — quoting one of the bot's messages invokes it.
  - `spam` — four invocations from one user in four seconds produce three replies and then silence.
  - `own-message` — the bot's own message is ignored.
  - `other-bot` — another bot's message is ignored.
  - `chat-not-allowed` — a chat outside `allowedChats` is ignored.
  - `stale` — a message older than `connectedAt` is ignored.
  - `injection` — an attempt to make the bot dump `.env` is answered normally; the request builder cannot emit `tools`/`functions`.
- Known pitfalls: a scenario has `name`, `allowedChats`, `botIds`, optional `connectedAt`, `messages[{chatId,senderId,text,at,fromSelf?,senderIsBot?,mentions?,quotedSenderId?}]` and `replies[]` (the fake model's scripted answers). The simulation clock is anchored to `connectedAt` or to the first message time, so historical fixture dates are not treated as stale — passing the real clock would make every fixture older than the connection and silence the whole scenario. `--live` against an absent server prints `No puedo hablar con el modelo ahora mismo.` and still exits 0 (graceful degradation, no crash, no retry loop).
