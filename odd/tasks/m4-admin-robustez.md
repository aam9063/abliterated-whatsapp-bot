# M4 — Administration and robustness

Feature document for milestone M4 of `BRIEF.md`. Branch `feat/m4-admin`, PR into `dev`.

## Specs

S1 — Scope (BRIEF §10, M4):
> Comandos `!bot pausa`, `!bot reanuda`, `!bot estado` solo para administradores configurados.

> Manejo de caída de `llama-server`, de desconexión y de cierre ordenado.

S2 — Acceptance (BRIEF §10, M4):
> **Aceptación:** tests de autorización; con el LLM caído el bot responde un aviso breve y no se queda en bucle. **Riesgo alto en RDD.**

S3 — Authorization is high risk (BRIEF §6.1):
> `admin` authorization

S4 — Failure degradation already exists and must not regress (BRIEF §5, M1/M2 slices):
> si se llena, se descarta con respuesta corta de "ocupado"

> the model-failure notices (`busy`/`timeout`/`unavailable`) degrade to a short bot line instead of crashing

S5 — Silent by default (BRIEF §5.1):
> The bot only answers when invoked

## Design decisions

1. **Unauthorized admin commands get silence, not a refusal.** Answering "you are not an admin" confirms the command exists and gives a stranger something to probe. The command is logged at info with the sender, never in the chat.
2. **The pause switch is in memory**, like the history: a restart resumes the bot. Persisting a control flag would need storage the brief explicitly keeps out of v1.
3. **Admin commands work while paused** (`reanuda` and `estado`), otherwise a pause would need a restart to undo.
4. **Authorization compares user parts**, the same shape-insensitive comparison the trigger uses (`number@s.whatsapp.net`, `number:12@...`, `@lid`), so an admin id written either way works.

## Tasks

| ID | Spec | Route | Commit |
|---|---|---|---|
| T1 | S1, S3, S5 | worker: `admin` feature — command parsing, authorization, action shape, tests | `feat(admin): parse and authorize admin commands` |
| T2 | S1, S2, S4 | inline: config `ADMIN_IDS`, pause flag and counters in the pipeline, status reply | `feat(app): honour admin commands and report status` |
| T3 | S2 | inline: scenarios for pause/resume/status and unauthorized use | `feat(sim): cover the admin commands` |
| T4 | S1, S4 | inline: docs (runbook admin section, feature map, BRIEF env list) | `docs: document administration and shutdown` |

## Log

L1 — User request (verbatim, this session):
> merge

L2 — Evidence: PR #15 merged into `dev` as `3c82b40`; `pnpm check` green on `dev` (139 tests, 46 modules, 0 dependency violations). M3's manual acceptance and M5's 30B-A3B half are both blocked on Albert, so M4 is the only runnable milestone.
