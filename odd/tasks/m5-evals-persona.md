# M5 — Model evaluation and persona

Feature document for milestone M5 of `BRIEF.md`. Branch `feat/m5-eval-harness`, PR into `dev`.

## Specs

S1 — Scope (BRIEF §10, M5):
> Script de evaluación en `evals/`: prompts fijos, tokens por segundo, latencia p50 y p95, comparación 14B frente a 30B-A3B.

> Ajuste de la persona (system prompt en español) con una rúbrica de calidad.

S2 — Acceptance (BRIEF §10, M5):
> **Aceptación:** informe en `evals/` con cifras reales; objetivo de partida: respuesta visible en menos de 20 s en p95 con `max_tokens` 300 (a confirmar con la medición, no se da por garantizado). Se resuelve la incertidumbre 6.

S3 — Persona voice (user decision 2026-12-03, recorded in `BRIEF.md` §1):
> castellano de España con tuteo. Nada de voseo ni de español rioplatense

S4 — Measurement must reflect production (AGENTS.md §2):
> Verification is done against the **real running pipeline**, not by reading code and assuming.

## Tasks

| ID | Spec | Route | Commit |
|---|---|---|---|
| T1 | S1, S4 | inline: `evals/prompts.json`, `scripts/eval-llm.mjs`, `pnpm eval:llm`, `evals/README.md` | `feat(evals): measure the model the bot actually talks to` |
| T2 | S1, S3 | inline: `evals/persona-rubric.md` and the first 14B report | `feat(evals): add the persona rubric and the 14b baseline` |
| T3 | S2 | blocked on Albert: the 30B-A3B GGUF and `-ncmoe` tuning for 12 GB | — |

## Log

L1 — User decision (verbatim, 2026-12-03):
> Quiero que el bot hable sin voseo, sino en castellano de españa, nada de rioplatense por favor

L2 — Consequence: the persona changed before this milestone measured anything, so the baseline is taken with the Castilian persona already in place. The 30B-A3B comparison will use the same persona and the same fixed prompt set, otherwise the numbers would not be comparable.
