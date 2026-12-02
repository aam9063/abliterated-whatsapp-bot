# M0 — Scaffolding and hard constraints

Feature document for milestone M0 of `BRIEF.md` (scaffolding + gates). Branch `chore/m0-scaffolding`, PR into `dev`.

## Specs

S1 — Toolchain (BRIEF §10, M0):
> Repo con pnpm, TypeScript estricto, ESLint, Vitest, dependency-cruiser, `.gitignore` con `auth/`, `.env*`, `*.gguf`, `logs/`.

S2 — Scripts (BRIEF §10, M0):
> Scripts: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm arch`, `pnpm check` (todo junto más higiene del repo).

S3 — Canonical pattern and docs (BRIEF §10, M0):
> `src/features/_template/` como feature canónica, `docs/feature-map.md`, `docs/runbook.md`, `docs/glossary.md`.

S4 — Acceptance (BRIEF §10, M0):
> **Aceptación:** `pnpm check` en verde en una rama limpia; una importación prohibida de prueba hace fallar `pnpm arch`.

S5 — Layer boundaries (BRIEF §5.1):
> Each feature is colocated in one directory: `src/features/<feature-name>/` with a public `index.ts`. No deep imports into another feature

> Layer boundaries: feature `domain` code is pure (no `baileys`, no `fetch`, no `node:fs`, no `node:net`). Adapters implement ports defined by the domain. `src/main.ts` is the only composition root

S6 — Config and banned APIs (BRIEF §5.1):
> `process.env` is read only in `src/config/` (validated with zod)

> Banned APIs and patterns: `console.*` (use the logger), `eval`, `new Function`, `child_process`, `any`

S7 — Single outbound choke point (BRIEF §5.1):
> Single outbound choke point: only `sendToChat()` talks to WhatsApp, and it refuses any chat outside `ALLOWED_GROUPS`. No other module imports Baileys send APIs

S8 — Secrets never versioned (BRIEF §5.1):
> Secrets and weights are never versioned: `auth/`, `.env*`, `*.gguf`, `logs/` are in `.gitignore` and no tracked file matches them

S9 — Comment policy (BRIEF §5.1):
> No code comments that narrate history, chat instructions or decisions ("Albert said never do this"). Code must be self-explanatory; context goes in the PR description. Allowed exceptions: TSDoc on exported symbols, and a short `WHY:` comment stating a non-obvious protocol fact

S10 — Strict typing (BRIEF §5.1):
> Strict typing, no escape hatches: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; no `any`, no `@ts-ignore`, no `@ts-expect-error` without a reason

S11 — Limits as config, not magic numbers (BRIEF §5.1):
> Defaults for limits (history 20 messages, `max_tokens` 300, 1200 characters per reply, 3 invocations/min per user, 10/min global) are config values, never magic numbers in logic

S12 — Feature Map maintenance (BRIEF §6):
> cualquier PR que añada, mueva, renombre o elimine una feature, comando o variable de entorno actualiza este mapa en el mismo PR

S13 — Git flow (BRIEF §9):
> Los agentes ramifican **desde `dev`**, hacen commits atómicos con Conventional Commits (`feat(trigger): ...`), hacen push y abren un PR hacia `dev`.

S14 — Runtime target (user decision, 2026-12-02):
> Node 24 (tu versión actual)

S15 — Bootstrapping done before M0 (user request):
> Lo primero de todo crea las ramas remotas main dev y que esten ya en github

## Tasks

| ID | Spec | Route | Commit |
|---|---|---|---|
| T1 | S14 | inline: set Node 24 in `package.json` `engines`, `.nvmrc`; update the Node 22 mentions in `BRIEF.md` / `AGENTS.md` | `chore(repo): target node 24` |
| T2 | S1, S2, S10 | inline: `package.json` scripts, `tsconfig.json` strict flags, `vitest.config.ts`, `.gitattributes` (LF) | `chore(repo): scaffold pnpm toolchain` |
| T3 | S5, S6, S9, S11 | inline: `eslint.config.js` restricted syntax and dependency-cruiser rules | `chore(repo): add lint and architecture gates` |
| T4 | S8, S9 | inline: `scripts/repo-hygiene.mjs` wired into `pnpm check` | `chore(repo): add repo hygiene gate` |
| T5 | S3 | inline: `src/features/_template/` canonical feature with its test | `feat(_template): add canonical feature pattern` |
| T6 | S3, S12 | inline: `docs/feature-map.md`, `docs/runbook.md`, `docs/glossary.md` | `docs: add feature map, runbook and glossary` |
| T7 | S4 | inline: prove `pnpm arch` fails on a forbidden import (scratch file, never committed), then `pnpm check` green | `chore(repo): verify M0 gates` |

## Log

L1 — User request (verbatim):
> Vamos a empezar el proyecto, dentro tiene el brief y el agents.md. Cualquier duda me vas preguntando. Los pasos que haya de hacer yo no me digas has de hacer esto; dame todos los pasos bien explicados. Lo primero de todo crea las ramas remotas main dev y que esten ya en github

L2 — Decision (user, 2026-12-02): start M0 now, complete. Node target changes from 22 LTS to 24 (S14). Requirement change therefore touches `BRIEF.md` §3/§9 and `AGENTS.md` §9, which are rewritten to say Node 24; nothing else in those specs changes.

L3 — Evidence: `origin` = `https://github.com/aam9063/abliterated-whatsapp-bot.git`, repo public and previously empty. Root commit `d0cab29` on `main` (`AGENTS.md`, `BRIEF.md`, `.gitignore`), pushed; `dev` created from `main` and pushed. `git ls-remote --heads origin` lists both at `d0cab29`. Default branch `main`.

L4 — Evidence (environment, uncertainty 1 of BRIEF §7.1): MINGW64_NT-10.0-26300 (Windows 11), Node v24.22.1, pnpm 11.4.0, gh authenticated as `aam9063`. Recorded in `docs/runbook.md`.

L5 — Decision: RDD is on (global), read with `gentle-ai review mode status --cwd .`; the agent neither enables nor disables it.

L6 — Evidence (S4, gates proven in both directions). Toolchain: TypeScript 5.9.3 (TypeScript 7.0.2 rejected: `typescript-eslint@8.74` declares peer `>=4.8.4 <6.1.0`), ESLint 10.16.0, vitest 5.1.2, dependency-cruiser 18.9.0, pnpm 11.4.0, `pnpm peers check` clean.

RED, with throwaway files (deleted before the first commit):

```
$ pnpm arch     # scratch files: outside deep import, cross-feature deep import, node:fs in domain/
  error no-cross-feature-deep-import: src/features/_template/domain/temp-violation.ts → src/features/temp-other/domain/thing.ts
  error features-public-api: src/temp-arch-violation.ts → src/features/_template/domain/greet.ts
  error domain-is-pure: src/features/_template/domain/temp-violation.ts → fs
x 3 dependency violations (3 errors, 0 warnings)

$ pnpm lint     # scratch file: console.log(process.env), `as any`, `* 42`
  error  Unexpected console statement                        no-console
  error  Read process.env only in src/config/               no-restricted-syntax
  error  Unexpected any. Specify a different type            @typescript-eslint/no-explicit-any
  error  No magic number: 42                                 no-magic-numbers
✖ 7 problems (7 errors, 0 warnings)
```

Positive control in the same run: importing `src/features/temp-other/index.ts` from outside the feature produced no violation, so the rules are not blanket bans.

GREEN after deleting the scratch files:

```
$ pnpm check
$ tsc --noEmit
$ eslint .
$ vitest run          Test Files 1 passed (1)  Tests 2 passed (2)
$ depcruise src       ✔ no dependency violations found (4 modules, 6 dependencies cruised)
$ node scripts/repo-hygiene.mjs   repo hygiene: ok
exit 0
```
