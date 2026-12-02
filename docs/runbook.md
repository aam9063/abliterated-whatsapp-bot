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

## Local model server (milestone M1 — not verified yet)

The plan from `BRIEF.md` §3: `llama.cpp` `llama-server` on `http://127.0.0.1:8080`, model
Qwen3 14B abliterated GGUF Q4_K_M. Health and model probes:

```
curl http://127.0.0.1:8080/health
curl http://127.0.0.1:8080/v1/models
```

In PowerShell use `curl.exe`. The exact `llama-server` flags, the CUDA build that works on
Blackwell (RTX 5070) and the measured tokens/second are **not verified yet**; they are
resolved in M1 and recorded here with the command and its output.

Model weights live outside the repository (`*.gguf` is git-ignored) and are never downloaded
by an agent.

## WhatsApp session (milestone M3 — not verified yet)

`auth/` holds the Baileys session and is git-ignored. Pairing (QR or pairing code) is always
done by Albert with the secondary number. An agent may run the real-WhatsApp entry point only
when `auth/` exists and `ALLOWED_GROUPS` contains the test group alone. The real friends group
is never used by an agent.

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
| `pnpm check` fails in `arch` with `not-to-unresolvable` | the import path really exists, including the `.js` extension required by NodeNext |
| `pnpm check` fails in `lint` with `process.env` | read the value in `src/config/` and pass it down instead |
| `pnpm check` fails in `hygiene` with a `.gitignore` message | `auth/`, `.env*`, `*.gguf`, `logs/` must stay listed |
