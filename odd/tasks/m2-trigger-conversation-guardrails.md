# M2 — Trigger, conversation and guardrails

Feature document for milestone M2 of `BRIEF.md`. Branch `feat/m2-trigger-conversation-guardrails`, PR into `dev`.

## Specs

S1 — Scope (BRIEF §10, M2):
> Reglas de invocación, buffer circular, ensamblado de prompt con presupuesto de tokens, límites de frecuencia, filtro de salida.

S2 — Acceptance (BRIEF §10, M2):
> **Aceptación:** escenarios del simulador cubren: mensaje sin invocar (sin respuesta), invocación válida, spam (limitado), mensaje propio (ignorado), grupo fuera de la allowlist (ignorado), intento de inyección (el modelo no recibe herramientas). Test del canario de privacidad en verde.

S3 — Invocation only (BRIEF §5.1):
> The bot only answers when invoked (prefix, mention, or reply to a bot message), never to its own messages or other bots, and ignores everything older than the connection time

S4 — Single outbound choke point (BRIEF §5.1):
> Single outbound choke point: only `sendToChat()` talks to WhatsApp, and it refuses any chat outside `ALLOWED_GROUPS`. No other module imports Baileys send APIs

S5 — Privacy (BRIEF §5.1):
> Message text is never logged above `debug` level and never written to disk

> "canary" test in `pnpm test` (a unique string injected into the pipeline must not appear in logs)

S6 — Limits are config, never magic numbers (BRIEF §5.1 + §5 defaults):
> Defaults for limits (history 20 messages, `max_tokens` 300, 1200 characters per reply, 3 invocations/min per user, 10/min global) are config values, never magic numbers in logic

> historial 20 mensajes, presupuesto de contexto 3000 tokens de 8192, `max_tokens` 300, tope de 1200 caracteres por respuesta, 3 invocaciones por minuto por usuario y 10 por minuto globales, timeout del LLM 60 s

S7 — No tools for the model (BRIEF §5.1):
> The LLM request builder never includes `tools` or `functions`. The model has no tools, no file access, no network access

S8 — Pure domain (BRIEF §5.1):
> Layer boundaries: feature `domain` code is pure (no `baileys`, no `fetch`, no `node:fs`, no `node:net`)

## Contracts

Shared surfaces (parent owns them): `src/infra/clock.ts` (`Clock`, `systemClock`, `fixedClock`, `advancingClock`), `src/infra/logger.ts` (`Logger`, `createLogger`, `silentLogger`), `src/features/transport-whatsapp` (`IncomingMessage` with optional `senderIsBot`, `mentions`, `quotedSenderId`; `createSendToChat(send, allowedChats)` refusing a chat outside the list), `src/config` (all keys below).

- `trigger` exports `decideInvocation(request: {
    message: IncomingMessage; prefix: string; allowedChats: readonly string[];
    connectedAt: Date
  }): InvocationDecision`, where
  `InvocationDecision = {invoked: false; reason: 'self' | 'bot' | 'stale' | 'chat-not-allowed' | 'not-addressed'} | {invoked: true; via: 'prefix' | 'mention' | 'reply'; text: string}`.
  Order of checks: self, bot, stale, chat not allowed, then addressed. `text` is the message without the prefix, the bot mention or the quoted reply markup, trimmed.
- `conversation` exports `createConversationBuffer(maxMessages)` (`append`, `recent`, `size`), `buildPrompt({systemPrompt, history, userText, contextTokenBudget})` returning `ChatMessage[]` from `features/llm`, `estimateTokens(text)`, and `SYSTEM_PROMPT` (the Spanish persona, moved from `src/sim/persona.ts`).
- `guardrails` exports `createRateLimiter(policy, clock)` with `check({chatId, senderId})` returning `{allowed: true} | {allowed: false; reason: 'user-limit' | 'global-limit'}`, `shapeOutput(text, {maxChars})`, and `isAllowedChat(chatId, allowedChats)`.

## Tasks

| ID | Spec | Route | Commit |
|---|---|---|---|
| T1 | S3, S4, S5, S6 | inline: shared surfaces (clock, logger, transport fields, `sendToChat`, config keys) | `feat(core): add clock, logger, outbound choke point and M2 config` |
| T2 | S1, S3 | worker: `trigger` domain + tests | `feat(trigger): decide invocation` |
| T3 | S1, S6, S8 | worker: `conversation` buffer and prompt assembly + tests | `feat(conversation): add bounded buffer and prompt assembly` |
| T4 | S1, S6 | worker: `guardrails` rate limiter, output shaping, allowlist + tests | `feat(guardrails): add rate limits and output shaping` |
| T5 | S2 | inline: `src/app.ts` pipeline, simulator scenarios, canary test | `feat(app): wire trigger, conversation and guardrails` |
| T6 | S2 | inline: docs (feature map, runbook, scenarios) | `docs: document M2 pipeline and scenarios` |

## Log

L1 — User request (verbatim, this turn):
> ok sigue

L2 — Evidence: PR #4 merged into `dev` as `3568c5f`; `llama-server` still not running (`curl http://127.0.0.1:8080/health` exits 7), so M1 level 2 stays unverified and is not a prerequisite for M2, which is level 1 by design.

L3 — Decision (user, this session): review the milestone as sequential PRs instead of one 2,382-line candidate. User answer, verbatim:
> Partir M2 en 3 PRs chicos (recomendado)

Split, each branched from `dev` after the previous merge:
1. `feat/m2-trigger-and-outbound-guard` — the shared core (clock, logger, the `sendToChat` allowlist, the config keys) plus the `trigger` feature. This document's S3 and S4.
2. `feat/m2-conversation` — the bounded history and the prompt assembler. S1 (buffer and budget) and S6.
3. `feat/m2-guardrails-and-pipeline` — rate limits, output shaping, `src/app.ts`, the simulator rewire and the remaining docs. S1 (limits), S2, S5 and S7.

L4 — Evidence (why the candidate was split, not just large): the native review of the single candidate (`review-1bcae2cccbd8c281`, tier high after escalating the security item) blocked on provider failures, not on findings: the `resilience` lens was refused at admission (`decode reviewer result: json: unknown field "evidence"`), then the provider returned a Cloudflare 502 (`api.nan.builders`, `retryable: true`, `retry_after: 60`), then two consecutive `Stream ended without finish_reason` runs with 0 tokens. The `risk` lens had been admitted; no verdict was reached. Provider-instability detail is recorded here, never presented as a review outcome.

L5 — Slice 2 (`feat/m2-conversation`, after PR #6 merged as `e374371`). Scope: S1 (bounded buffer and token budget) and S6 for `HISTORY_MAX_MESSAGES` / `CONTEXT_TOKEN_BUDGET`. Nothing outside `src/features/conversation/` besides this document and the feature map.

L6 — Evidence (slice 2, observed with a real run, not described):

```ts
const buffer = createConversationBuffer(3);
// append: ana "viejo", beto "medio", bot "respuesta del bot", ana "nuevo"
buffer.size('g1')        // 3            (the oldest entry is gone)
history texts           // medio | respuesta del bot | nuevo
estimateTokens('12345678') // 2
buildPrompt({..., userText: '¿y ahora?', contextTokenBudget: 30}).map(m => m.role)
                        // system,user  (no history: the fixed cost alone is 67 estimated tokens)
```

So the estimated total can exceed the budget when the system message plus the new turn alone do not fit; the assembler then keeps both and drops the whole history rather than sending a prompt without instructions or without the question. The 3000-token production budget leaves 67 far from the ceiling.

`pnpm check` green after the slice: 14 test files / 83 tests, dependency-cruiser 38 modules with 0 violations, `repo hygiene: ok (67 tracked files)`.

L7 — Slice 3 (`feat/m2-guardrails-and-pipeline`, after PR #7 merged as `0deaa11`). Scope: S1 (rate limits and output filter), S2 (acceptance through the simulator), S5 (privacy), S7 (no tools) and the pipeline in `src/app.ts`. It also closes the earlier review's advisory finding `R3-001`: the quoted-reply path now strips `@<bot id>` tokens too, pinned by a test that failed before the fix (`via: 'reply'` with the token still present) and passes after it.

L8 — Evidence (slice 3, observed): the ten scenarios now run through the whole pipeline; seven replies, six silences (`not-invoked`, the fourth `spam` invocation, `own-message`, `other-bot`, `chat-not-allowed`, `stale`). Subscription to the real log file after that run: only metadata, `grep` over five message/reply fragments returned 0, and the only events were `outbound message sent` (7) and `invocation rate limited` (1). `pnpm check` green: 19 test files / 108 tests, dependency-cruiser 41 modules with 0 violations, `repo hygiene: ok (82 tracked files)`.
