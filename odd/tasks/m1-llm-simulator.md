# M1 — LLM client and end-to-end simulator

Feature document for milestone M1 of `BRIEF.md`. Branch `feat/m1-llm-simulator`, PR into `dev`.

## Specs

S1 — Scope (BRIEF §10, M1):
> Cliente `llm` contra `llama-server` con timeout, cola y limpieza de `<think>`.

> `FakeTransport` y `pnpm sim` (escenarios JSON y modo interactivo).

> Servidor LLM simulado para tests sin GPU.

S2 — Acceptance (BRIEF §10, M1):
> **Aceptación:** con el modelo real, `pnpm sim` produce una respuesta coherente a un escenario; con el simulado, los tests pasan sin red. Se resuelven las incertidumbres 2, 5 y 7.

S3 — Model concurrency (BRIEF §5, restricción 6):
> **Concurrencia del modelo:** una sola petición activa al LLM, cola máxima de 3; si se llena, se descarta con respuesta corta de "ocupado".

S4 — Defaults (BRIEF §5):
> Valores por defecto (configurables): historial 20 mensajes, presupuesto de contexto 3000 tokens de 8192, `max_tokens` 300, tope de 1200 caracteres por respuesta, 3 invocaciones por minuto por usuario y 10 por minuto globales, timeout del LLM 60 s.

S5 — No tools (BRIEF §5, restricción 3):
> **Sin herramientas para el modelo:** las peticiones al LLM nunca incluyen `tools` ni `functions`. Test de contrato.

S6 — Config access (BRIEF §5.1):
> `process.env` is read only in `src/config/` (validated with zod)

S7 — Verification levels (BRIEF §11):
> 1. **Nivel 1, sin GPU ni WhatsApp:** tests unitarios y de integración con `FakeLlm` y `FakeTransport`. Lo ejecuta el agente siempre.
> 2. **Nivel 2, modelo real sin WhatsApp:** `pnpm sim` y `pnpm bench:llm` contra `llama-server`. Lo ejecuta el agente si Albert ha dejado la ruta del modelo (`LLM_MODEL_PATH`); el agente **nunca descarga pesos** por su cuenta.

S8 — Model access (BRIEF §12, riesgo):
> posibilidad de cambiar de modelo sin tocar el código (variable `LLM_BASE_URL` y nombre del modelo)

## Resolved uncertainty

U5 (`BRIEF.md` §7.1, disable Qwen3 reasoning per request), evidence from current upstream sources:

1. `llama-server` gained per-request jinja template kwargs (`chat_template_kwargs`, so `{"enable_thinking": false}`) in ggml-org/llama.cpp PR #13196, merged 2025-06-29.
2. `llama-server` gained `--reasoning-budget 0`, which disables thinking for every supported thinking model including Qwen3 with `enable_thinking: false`, in ggml-org/llama.cpp PR #13771, merged 2025-05-25.

Decision: the client sends `chat_template_kwargs: {"enable_thinking": false}` on every request when `LLM_DISABLE_THINKING` is true (default), and strips any `<think>` block from the reply defensively (including an unterminated block cut by `max_tokens`). The server-side `--reasoning-budget 0` flag remains the hard guarantee and belongs to the launch checklist, because a build without #13196 ignores the request field.

Not verified: which of these the installed build and the chosen GGUF chat template actually honour. That needs the real binary and weights (U2, U7) and is listed for Albert.

## Tasks

| ID | Spec | Route | Commit |
|---|---|---|---|
| T1 | S6, S8 | inline: `src/config/` with zod, defaults from S4, injectable env source | `feat(config): validate environment with zod` |
| T2 | S1, S3, S5 | inline: `llm` domain — ports, bounded single-flight queue, `<think>` stripping, request builder | `feat(llm): add client domain with queue and think stripping` |
| T3 | S1, S5 | inline: HTTP adapter against `/v1/chat/completions`, fake client, and a local stub server for tests | `feat(llm): add http adapter and fake client` |
| T4 | S1 | inline: `transport-whatsapp` port and `FakeTransport` | `feat(transport): add transport port and fake transport` |
| T5 | S1 | inline: `src/main.ts` composition root, scenario runner, REPL, fixtures | `feat(sim): add scenario runner and repl` |
| T6 | S2, S7 | inline: `pnpm check`, level-1 sim run, level-2 checklist for Albert | `docs(runbook): document simulator and model checklist` |

## Log

L1 — User request (verbatim, previous turn):
> sí, arrancá M0 completo

and this turn:
> sigue

L2 — Evidence (start of M1): PR #2 merged into `dev` as `bf45fc3`; local `dev` at the same commit. `curl http://127.0.0.1:8080/health` fails with exit code 7 (connection refused), so no `llama-server` is running and level-2 verification is not available to the agent.

L3 — Evidence (runtime): Node 24 runs `.ts` files directly through native type stripping (`ERR_INVALID_TYPESCRIPT_SYNTAX` proves the TS parser is engaged), so the simulator needs no build step. TypeScript stays erasable-syntax only (no enums, no namespaces, no parameter properties).

L4 — Evidence (U5, docs): see "Resolved uncertainty" above; sources are the merged upstream pull requests #13196 and #13771.

L5 — Evidence (checks): `pnpm check` green: typecheck, lint, 12 test files / 48 tests, dependency-cruiser clean (27 modules), repo hygiene ok.

L6 — Evidence (level-1 simulator): `pnpm sim -- --scenario fixtures/scenarios/hola.json --out .evidence/m1-sim.md` prints:

```
# Scenario: hola

> 34600000001@s.whatsapp.net: !bot hola, ¿quién sos?
< bot: Soy el bot del grupo. Todavía estoy armándome, pero ya sé contestar.
```

`pnpm sim -- --scenario fixtures/scenarios/hola.json --live` with no server prints `< bot: No puedo hablar con el modelo ahora mismo.` and exits 0 (graceful degradation, no crash, no loop). `LLM_TIMEOUT_MS=soon pnpm sim -- --scenario fixtures/scenarios/hola.json` prints `Invalid environment configuration: LLM_TIMEOUT_MS: Invalid input: expected number, received NaN` and exits 1. `printf 'hola\n/salir\n' | node src/main.ts sim --repl` answers and exits cleanly on `/salir` and on EOF.

L7 — Evidence (defects found by testing, each fixed and pinned by a test): the queue freed its slot only after resolving the caller's promise (so `LLM_QUEUE_MAX=0` rejected while idle); the REPL hung when stdin closed.

L8 — Decision (imports): module specifiers use explicit `.ts` extensions (`from './x.ts'`) because Node 24 strips types natively and does not rewrite `./x.js`; `tsconfig.json` sets `allowImportingTsExtensions: true` with `noEmit`. No build step.

Not verified: the real model. `curl http://127.0.0.1:8080/health` returns exit code 7 (connection refused), so `--live` against a real `llama-server` was NOT verified; uncertainties 2 (llama.cpp/CUDA build for the RTX 5070) and 7 (latency p50/p95, tokens per second) stay open. The level-2 checklist for Albert is in `docs/runbook.md`.

L9 — Level 2 verified (2026-12-03), which closes S2 and uncertainty 7 with measurements instead of estimates. Two infrastructure defects had to be fixed first, both found by running the server, not by reading documentation:

1. **Wrong CUDA build.** The first install used the Windows CUDA 12.4 binary; its `CUDA : ARCHS = 500,610,700,750,800,860,890,900` has no `120`, and the RTX 5070 is sm_120. Tensors were loaded into VRAM (11 GB used, so it *looked* right) while compute fell back to CPU: **2.84 tok/s** prompt and 2.94 tok/s generation, 340 ms per token. The CUDA 13.5 build (`ARCHS = 750,800,860,890,900,1030,1200,1210`) fixed it: **1369 tok/s** prompt on a cold cache and **62-66 tok/s** generation.
2. **The GGUF carries a generic chat template.** `/props` reported a 208-character fallback template, and the model answered by continuing the system prompt. Passing Qwen3's real template (`--chat-template-file`, 4116 chars) produced coherent answers.
3. A third, smaller one: the model emits a stray closing `</think>` even with reasoning off, which `stripThinking` now removes (test-first, RED observed).

Measured with the verified command (`-c 4096 --parallel 1`, VRAM 10513/12199 MiB), six real requests of ~70 output tokens: generation p50 ≈ 62.7 tok/s and p95 ≈ 65.9 tok/s; total per reply p50 ≈ 1096 ms and p95 ≈ 1330 ms; the simulator end to end ~1124 ms. The brief's target was p95 < 20 s, so the measured p95 is about 15x better. The exact command, probes and pitfalls are in `docs/runbook.md`.
