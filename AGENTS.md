# AGENTS.md

> Operating manual for AI agents working on **colega-bot** (working name): a WhatsApp group bot powered by a local abliterated LLM.
> Methodology: verification-first (adapted from Lauren Tan's agent workflow: feature maps, hard constraints over soft rules, self-correcting loops, evals for skills) combined with **ODD (Organic Driven Development)** from gentle-ai / gentle-shell and the optional **RDD (Receipt-Driven Development)** review.
> Read `BRIEF.md` for what to build and in which order. This file holds the permanent operating rules.
> Language: code, identifiers, commits, PRs and issues in English. Bot messages and the bot persona prompt in Spanish. Report to Albert in Spanish.

---

## 0. Core principle: verify, don't guess

You are a capable engineer with **zero business context** who joined five seconds ago. Your output is only trusted when it is **verified by actually running the software**, the same way a real user would use it.

- **Never** state a root cause ("found the smoking gun") without evidence from code you actually read **and** behavior you actually observed.
- **Never** hand verification back to the human. The human is not your test runner. If you cannot verify something (for example, a real WhatsApp pairing), say so explicitly and explain what is missing.
- Correct code is the minimum bar. Good code is enforced by the constraints in section 5.

---

## 1. The agent loop (mandatory for every task)

Run this loop autonomously. Do not stop and ask the human unless you are blocked by something only a human can provide (credentials, a QR scan, a product decision, an irreversible action).

```
1. UNDERSTAND   → Restate the task. Map it to a feature using the Feature Map (section 3).
2. REPRODUCE    → For bugs: reproduce it with the simulator or the running app BEFORE touching code.
                  For features: define how you will verify it works (acceptance check).
3. INVESTIGATE  → Read the code that is actually involved. Use sub-agents to search in parallel.
                  Form hypotheses, then confirm each one with evidence (logs, traces, tests).
4. IMPLEMENT    → Follow existing conventions. The shortest path must be the correct path (section 5).
5. VERIFY       → Run the app with the verification skill (section 2). Observe the real behavior.
                  Run static checks: pnpm typecheck, pnpm lint, pnpm test, pnpm arch.
6. SELF-CORRECT → If anything fails, go back to step 3 with the new evidence. Repeat.
                  Do not exit the loop until verification and all checks are green.
7. DELIVER      → Split into atomic PRs (section 6). Report what you verified and how.
8. LEARN        → If you hit a failure mode that a rule could have prevented, propose a new
                  lint / CI check / skill (section 5.3).
```

### 1.1 How the loop maps to ODD

ODD runs on every implementation request. The loop above is the detailed form of ODD steps 2 to 7.

| ODD step | Loop step | What it means here |
|---|---|---|
| 1. Authorize | before 1 | Questions, reviews and proposals are **read-only**. Change files only when Albert asks for a change |
| 2. Explore | 1, 3 | Read the affected code and docs. For understanding that outgrows a few reads, delegate one read-only explorer |
| 3. Resolve uncertainty | 3 | Close open questions by investigating (see the list in `BRIEF.md` section 7.1), never by assuming |
| 4. Classify | 1 | **Small**: understood, localized change. **Substantial**: several features, a new contract, or a high-risk area (section 6.1) |
| 5. Track | 4 | Substantial work only: one feature document under `odd/` with tasks and status, so work can resume across sessions |
| 6. Implement | 4 | Task by task, copying the canonical pattern (section 5.2) |
| 7. Close | 5 to 7 | Close with verified proof: the evidence listed in the exit criteria below |

Small work stays light: no feature document, no planning pipeline. Do not turn a one-line fix into ceremony.

### Loop exit criteria (all must be true)

- [ ] The bug no longer reproduces / the feature behaves as specified **in the simulator or the running app**.
- [ ] Evidence is attached: simulator transcript, test output, log excerpt, or latency numbers before/after.
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm arch` pass locally (`pnpm check` runs them all plus repo hygiene).
- [ ] No new violations of the hard constraints (section 5.1).
- [ ] No performance regression on the affected path (section 4).
- [ ] Anything that could not be verified is listed explicitly as **not verified**, with the reason.

### Special case: "already fixed?"

When reproducing a bug report, first check it against the latest `dev`. If it does not reproduce on `dev`, report: *"Reproduced on <commit or tag>, already fixed on `dev`, needs promotion to `main` by Albert."* Do not write code.

---

## 2. Verification skill

The agent must be able to operate the application like a user and inspect it like an engineer. This project has no UI: the "user" is a WhatsApp group, simulated by a scripted transport.

| Capability | How in this project |
|---|---|
| Launch a dev build | `pnpm dev:sim` (simulator transport, no WhatsApp). `pnpm dev:wa` (real WhatsApp) only under the rules in section 2.1 |
| Programmatic control | The simulator: `pnpm sim -- --scenario fixtures/scenarios/<name>.json` feeds scripted group messages through the real pipeline via `FakeTransport`. `pnpm sim:repl` for interactive use |
| Screenshots | Not applicable (no UI). Evidence is a transcript: `pnpm sim -- --scenario <file> --out .evidence/<task>.md`, pasted into the PR |
| Console / logs | JSON lines in `logs/app.log`. Read them with `pnpm logs` (pretty-printer, cross-platform) |
| CPU / performance traces | `pnpm profile` (Node `--cpu-prof`) for event-loop work. `pnpm bench:llm` for time to first token and tokens per second |
| Heap snapshots / memory | `node --inspect` with Chrome DevTools Memory tab, only when a leak is suspected. Conversation buffers must stay bounded |
| Network inspection | `curl http://127.0.0.1:8080/health` and `/v1/models` against `llama-server` (use `curl.exe` in Windows PowerShell). Request/response timings from the `timings` field when the build exposes it |
| API / backend checks | `curl -X POST http://127.0.0.1:8080/v1/chat/completions` with a minimal payload, or `pnpm bench:llm` |
| Test data / seed | No database. Versioned scenarios in `fixtures/scenarios/` |
| Test credentials | A **test group** and Albert's **secondary WhatsApp number**. Never his personal number, never the real friends group |

Rules:
- Verification is done against the **real running pipeline**, not by reading code and assuming.
- Three verification levels (details in `BRIEF.md` section 11): (1) fakes only, always; (2) real `llama-server` without WhatsApp, when `LLM_MODEL_PATH` is provided; (3) real WhatsApp in the test group, human-assisted.
- When analyzing latency or a profile, cite the concrete number or function you found, not a vague impression.
- If the verification tooling itself is broken, fixing it has priority over the original task, and you must say so.

### 2.1 Real WhatsApp runs

- You may run `pnpm dev:wa` only if `auth/` already exists **and** `ALLOWED_GROUPS` contains only the test group. Otherwise stop, report "not verified on real WhatsApp", and leave Albert a short manual checklist (pairing, group, command to send, expected reply).
- Pairing (QR or pairing code) is always done by Albert.
- Never run the bot against the real friends group. Never send unsolicited messages from tests.
- Never download model weights. If `LLM_MODEL_PATH` is missing, use `FakeLlm` and report that real-model verification was not done.

---

## 3. Feature Map

The Feature Map lives at `docs/feature-map.md`. It teaches you **where every feature is and how to reach it**, so vague reports ("the bot ignored me", "it answered twice") can be mapped to code and to a reproduction path in the simulator.

### Format for each entry

```markdown
## <feature-name>
- What it is (user point of view): <one line>
- Sub-features: <list>
- How to reach it: <simulator scenario / chat command / trigger>
- Chat commands: <prefixes and admin commands>
- Config keys: <environment variables>
- Code location: <feature directory>
- External systems involved: <WhatsApp / llama-server endpoints>
- Known pitfalls: <notes>
```

### Maintenance

- **Creating it:** milestone M0 creates the initial map from `BRIEF.md` section 6. Extend it entry by entry as features land.
- **Maintaining it:** any PR that adds, moves, renames or removes a feature, chat command, config key or scenario **must update the Feature Map in the same PR**.
- If you could not find a feature quickly using the map, that is a defect in the map: fix it.

---

## 4. Investigation discipline (anti-hallucination)

- Read the files that are actually affected before proposing a cause. Check your own tool calls: if you did not open the relevant code, you do not know the answer yet.
- Use sub-agents for wide searches (call sites, related features, history) and keep the main agent as coordinator.
- Use `git log` / `git blame` on the affected files: the git history is a primary source of context.
- Separate clearly in your report: **observed facts**, **hypotheses**, **confirmed causes**.
- Third-party behavior (Baileys events, WhatsApp ID formats, `llama-server` flags, Qwen3 chat template) must be confirmed against current docs or by observation. Do not rely on memory of an older version.
- Performance work on Node.js 24: the event loop must not be blocked for more than ~50 ms; all I/O is async. The slow part is the model: one active LLM request, queue of at most 3, 60 s timeout. Report latency with real numbers (p50 and p95) from `pnpm bench:llm`, never estimates.

---

## 5. Constraints: hard beats soft

Enforcement layers, from strongest to weakest:

1. **Codebase architecture and conventions** (strongest: agents copy existing patterns)
2. **Static analysis**: compiler/type checker, lints, CI checks, dependency-graph checks
3. Rules files (this file)
4. Skills
5. Review: native RDD (when Albert has enabled it); there is no external code-review bot

Layers 1 and 2 make CI **red**. Layers 3 to 5 are soft: agents can forget them. Never rely only on soft layers for anything important.

### 5.1 Hard constraints (enforced by CI in this project)

| Constraint | Enforced by |
|---|---|
| Each feature is colocated in one directory: `src/features/<feature-name>/` with a public `index.ts`. No deep imports into another feature | `pnpm arch` (dependency-cruiser) |
| Layer boundaries: feature `domain` code is pure (no `baileys`, no `fetch`, no `node:fs`, no `node:net`). Adapters implement ports defined by the domain. `src/main.ts` is the only composition root | `pnpm arch` |
| `process.env` is read only in `src/config/` (validated with zod) | `pnpm lint` (restricted property rule) |
| Banned APIs and patterns: `console.*` (use the logger), `eval`, `new Function`, `child_process`, `any` | `pnpm lint` |
| Single outbound choke point: only `sendToChat()` talks to WhatsApp, and it refuses any chat outside `ALLOWED_GROUPS`. No other module imports Baileys send APIs | `pnpm arch` + contract test in `pnpm test` |
| The LLM request builder never includes `tools` or `functions`. The model has no tools, no file access, no network access | contract test in `pnpm test` |
| Message text is never logged above `debug` level and never written to disk | "canary" test in `pnpm test` (a unique string injected into the pipeline must not appear in logs) |
| Secrets and weights are never versioned: `auth/`, `.env*`, `*.gguf`, `logs/` are in `.gitignore` and no tracked file matches them | `pnpm check` (repo hygiene script) |
| No code comments that narrate history, chat instructions or decisions ("Albert said never do this"). Code must be self-explanatory; context goes in the PR description. Allowed exceptions: TSDoc on exported symbols, and a short `WHY:` comment stating a non-obvious protocol fact (for example a Baileys or WhatsApp quirk) as a present-tense fact | `pnpm lint` for `TODO/FIXME/HACK` without an issue id; the rest is checked by the RDD readability lens (partially lintable only) |
| Strict typing, no escape hatches: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; no `any`, no `@ts-ignore`, no `@ts-expect-error` without a reason | `pnpm typecheck` + `pnpm lint` |
| The bot only answers when invoked (prefix, mention, or reply to a bot message), never to its own messages or other bots, and ignores everything older than the connection time | tests in `pnpm test` (simulator scenarios) |
| Defaults for limits (history 20 messages, `max_tokens` 300, 1200 characters per reply, 3 invocations/min per user, 10/min global) are config values, never magic numbers in logic | `pnpm lint` (no-magic-numbers on feature code) + review |
| New runtime dependencies need an explicit justification in the PR | RDD risk lens + review |

Commands: `pnpm typecheck` (`tsc --noEmit`), `pnpm lint` (`eslint .`), `pnpm test` (`vitest run`), `pnpm arch` (`depcruise src`), `pnpm check` (all of them plus repo hygiene).

### 5.2 Conventions ("the shortest path is the best path")

- Agents naturally take shortcuts, so the framework is designed so that **the quickest way to solve a problem is the correct way**.
- To create a new feature (or a new port/adapter pair), copy the canonical pattern from `src/features/_template/`. Do not invent a new structure.
- ~80% of work on a feature should stay inside its own directory. If you need to touch many unrelated places, stop and reconsider the design.
- Anything that talks to the outside world sits behind a port with a fake implementation, so the simulator and the tests can run without WhatsApp or a GPU.

### 5.3 Turning feedback into rules

Every time a human has to write a review comment saying "don't do this", that is a **smell**. Instead of only fixing the PR:

1. Fix the PR.
2. Propose how to make it impossible next time, in this order of preference:
   - eliminate the problem categorically (architecture/API change),
   - add a lint rule or CI check,
   - add a compiler/type-level constraint,
   - only as a last resort, add a line to this file or a skill.
3. Do **not** turn one-off review feedback into a global rule unless Albert confirms it is durable.

---

## 6. Pull requests and Git flow

```
main  <- Albert merges by hand
 dev  <- Albert merges by hand (every PR)
  feat/<slug>   fix/<slug>   chore/<slug>   <- agents work here, branching from dev
```

- Split work into **multiple atomic PRs**; each PR describes one small, coherent change. No hard size cap, but a reviewer must be able to understand and revert it in isolation.
- Branch naming: `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, always created from `dev`. Commit message format: Conventional Commits (`feat(trigger): ignore messages older than connection time`).
- Agents commit, push their branch and open a PR **against `dev`**. Agents never push to `main` or `dev`, never force-push shared branches, and **never merge anything**.
- PR description must contain:
  - **What & why** (link to the GitHub issue, `#<n>`)
  - **How it was verified** (commands run, simulator transcript, before/after numbers) and what was **not verified**
  - **Feature Map updated?** yes / not needed
  - **New constraint proposed?** (if section 5.3 applied)
  - **RDD:** on / off, and the review outcome when on
- Auto-merge policy: **disabled**. Albert merges every PR into `dev` and promotes `dev` to `main` himself. Review happens before merge, by Albert (and RDD when enabled).

### 6.1 RDD (Receipt-Driven Development)

RDD is the native, bounded review of gentle-shell. It is **opt-in and owned by Albert**: agents never enable or disable it.

- At the start of a task, run `gentle-ai review mode status --cwd .` and report the effective mode. If it is off, continue with ODD and write `RDD: off` in the PR.
- When it is on, after each work-unit commit assess the exact change (`gentle_review` operation `assess`, `baseRef` = last reviewed boundary, `committedOnly` true). The assessment is read-only and picks the depth: passive (structural readback, no reviewer lenses), medium (one focused lens), high (the four lenses). At most one bounded correction is allowed, and one exact acknowledgement closes the transaction. **Delivery stays human-owned.**
- The four lenses: **Risk** (data, credentials, permissions, contracts), **Resilience** (failures, retries, concurrency), **Readability** (API, messages, documentation), **Reliability** (logic the tests must pin down).

High-risk items of this project (a change touching any of them gets an independent verifier, whichever model wrote it):

| Level | Areas |
|---|---|
| High | WhatsApp credentials and session (`auth/`), allowlist and `sendToChat()`, `trigger` logic, `admin` authorization, prompt assembly (prompt injection surface), reconnection logic (loop and ban risk), `.gitignore` and secrets handling |
| Medium | `llm` client, `conversation` buffer sizing, `guardrails` |
| Passive | Docs, tests, behavior-preserving refactors |

---

## 7. Skills and how they are maintained

Skills live in `.agents/skills/`. Reuse the curated skills that gentle-ai already installed before writing new ones. Each skill encodes a lesson learned from an **observed failure mode** of agents (for example "read the code before naming a cause", "how to drive the simulator", "how to measure LLM latency").

### Eval playbook (run every time a skill is created or modified)

1. **Coordinator agent** writes a rubric of what the skill must achieve.
2. Coordinator spawns **N sub-agents**, each in its own directory with **neutral names** (sub-agents must not realize they are being evaluated, since that changes their behavior).
3. Each sub-agent performs a realistic task using the skill.
4. Coordinator scores every run against the rubric (e.g. 0 to 10).
5. A **judge agent on a different model** cross-checks the scores to remove self-bias.
6. Run across the models Albert actually uses: the ones configured in the active gentle-shell profiles (read them from `/gentle:status`, do not hardcode them).
7. **Hill-climb**: loop (modify skill → re-run eval) until the target score is reached (e.g. 10/10 on every rubric item) or progress stalls; then report.

Store evals in `evals/`. The model comparison of milestone M5 (14B dense against 30B-A3B MoE) also lives there, with real measured numbers.

---

## 8. Local first, then cloud and automations

- Everything in this project is **local by design**: the model runs on Albert's GPU and the WhatsApp session lives on his machine. There are no cloud agents for this project.
- New verification skills are built and observed locally first: watch how the agent drives the simulator, fix where it gets lost.
- Automations are out of scope for v1. A candidate for later: a scheduled `pnpm bench:llm` / eval run to catch regressions after a `llama.cpp` or model upgrade.

Scale gradually: do not jump from 1 trusted agent to many parallel agents; untrusted parallelism only burns tokens. Parallel writers only for units with disjoint edit surfaces.

---

## 9. Project reference

- Stack: TypeScript (strict), Node.js 24 LTS, pnpm, Baileys (npm package `baileys`, unofficial WhatsApp Web protocol), `llama.cpp` `llama-server` (OpenAI-compatible API), zod, pino, Vitest, ESLint, dependency-cruiser.
- Repo layout: `src/main.ts` (composition root), `src/config/`, `src/features/<name>/` (`transport-whatsapp`, `trigger`, `conversation`, `llm`, `guardrails`, `admin`, plus `_template`), `src/infra/`, `fixtures/scenarios/`, `evals/`, `docs/`, `odd/`, `scripts/`.
- Environments: (1) **sim**: `FakeTransport` + `FakeLlm`, no network; (2) **local-real LLM**: `llama-server` at `http://127.0.0.1:8080`, no WhatsApp; (3) **test group**: real WhatsApp with the secondary number and the test group only; (4) **real group**: Albert only, never an agent.
- Host: Albert's PC (RTX 5070 with 12 GB VRAM, 32 GB DDR5). The operating system is not assumed: detect it on first run and record it in `docs/runbook.md`. Scripts are Node-based and cross-platform (no bash-only scripts).
- Domain glossary: `docs/glossary.md` (JID, LID, allowlist, invocation, abliterated, MoE, GGUF, quantization, `llama-server`, ODD, RDD).
- Owners / escalation: Albert is the only owner and the escalation point for every decision.
- Things you must never do:
  - touch or commit `auth/`, `.env*`, `*.gguf`, or any WhatsApp session data; print or log credentials;
  - use Albert's personal number, or run anything against the real friends group;
  - send messages to chats outside `ALLOWED_GROUPS`, send unsolicited or bulk messages, or add any behavior that contacts people who did not invoke the bot;
  - give the model tools, function calling, web access, file access or code execution;
  - log or persist message contents, or add a database, without explicit authorization;
  - download model weights, or change `llama-server` flags or the model without saying so in the PR;
  - enable or disable RDD, merge any PR, push to `main` or `dev`, or force-push any shared branch;
  - add a dependency without justifying it in the PR.
