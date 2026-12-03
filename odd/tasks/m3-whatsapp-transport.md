# M3 — WhatsApp transport (Baileys)

Feature document for milestone M3 of `BRIEF.md`. Branch `feat/m3-whatsapp-transport`, PR into `dev`.

## Specs

S1 — Scope (BRIEF §10, M3):
> Emparejamiento, persistencia de sesión en `auth/`, reconexión con backoff, normalización de mensajes, indicador "escribiendo", ignorar histórico al arrancar.

S2 — Acceptance (BRIEF §10, M3):
> **Aceptación automática:** tests del adaptador con eventos grabados. **Aceptación manual (solo Albert):** emparejar el número secundario y comprobar en un grupo de pruebas que `!bot hola` responde. El agente deja una lista de pasos y declara qué no pudo verificar.

> Se resuelven las incertidumbres 3 y 4. **Riesgo alto en RDD.**

S3 — Old messages (BRIEF §5, restricción 7):
> **Mensajes antiguos:** al arrancar se ignora todo lo anterior al instante de conexión (no responder al histórico).

S4 — Single outbound choke point (BRIEF §5.1):
> Single outbound choke point: only `sendToChat()` talks to WhatsApp, and it refuses any chat outside `ALLOWED_GROUPS`. No other module imports Baileys send APIs

S5 — Session data never versioned (BRIEF §5.1):
> `auth/`, `.env*`, `*.gguf`, `logs/` are in `.gitignore` and no tracked file matches them

S6 — Real WhatsApp runs (AGENTS.md §2.1):
> You may run `pnpm dev:wa` only if `auth/` already exists **and** `ALLOWED_GROUPS` contains only the test group. Otherwise stop, report "not verified on real WhatsApp", and leave Albert a short manual checklist (pairing, group, command to send, expected reply).

> Pairing (QR or pairing code) is always done by Albert.

S7 — Reconnection is high risk (BRIEF §6.1):
> reconnection logic (loop and ban risk)

S8 — Layer boundary (BRIEF §5.1):
> Layer boundaries: feature `domain` code is pure (no `baileys`, no `fetch`, no `node:fs`, no `node:net`). Adapters implement ports defined by the domain.

## Resolved uncertainty (facts from the installed package)

Package pinned: `baileys@7.0.0` (`node_modules/baileys/package.json`). Evidence cited as `path:line`.

- `DisconnectReason` values (`node_modules/baileys/lib/Types/index.d.ts`): `loggedOut 401`, `badSession 500`, `restartRequired 515`, `multideviceMismatch 411`, `forbidden 403`, `connectionClosed 428`, `connectionLost 408`, `timedOut 408`, `connectionReplaced 440`, `unavailableService 503`.
- `requestPairingCode(phoneNumber: string, customPairingCode?: string): Promise<string>` (`lib/Socket/index.d.ts:245`).
- `sendPresenceUpdate(type: WAPresence, toJid?: string): Promise<void>` (`lib/Socket/index.d.ts:173`).
- `messages.upsert` payload is `{ messages: WAMessage[]; type: MessageUpsertType; requestId? }`, and its doc comment states the type is `"notify"` when the message arrived while the connection was online (`lib/Types/Events.d.ts:78-84`).
- `WAMessageKey` carries the LID/PN alternates: `remoteJidAlt`, `remoteJidUsername`, `participantAlt`, `participantUsername` (`lib/Types/Message.d.ts`, `WAMessageKey`).

Design decisions that follow:

1. Filter on `type === 'notify'` **and** on `messageTimestamp >= connectedAt` — two independent guards against answering history (S3).
2. Never reconnect on `loggedOut` (the session is gone: reconnecting loops and risks the ban); reconnect immediately on `restartRequired`; back off exponentially (with a cap and a stop flag) on everything else.
3. Pairing is a one-shot human step: the adapter asks for a pairing code when no credentials exist yet and prints the code; it never deletes `auth/` on its own.
4. All sends go through `createSendToChat`; the adapter's raw `send` stays private to the feature and `pnpm arch` keeps `baileys` importable only from `transport-whatsapp`.

## Tasks

| ID | Spec | Route | Commit |
|---|---|---|---|
| T1 | S3, S8 | inline: pure normalization (`normalizeIncoming`) + tests from recorded events | `feat(transport): normalize whatsapp events` |
| T2 | S1, S3, S7 | worker: Baileys adapter (auth, pairing code, lifecycle, backoff) + fake-socket tests | `feat(transport): add baileys adapter` |
| T3 | S1, S4 | inline: config (`WA_AUTH_DIR`, `WA_PHONE_NUMBER`), `main.ts wa` command, `pnpm dev:wa` | `feat(app): add the real whatsapp entry point` |
| T4 | S2, S6 | inline: runbook pairing steps, manual checklist, feature map | `docs: document pairing and the m3 transport` |

## Log

L1 — User decision (verbatim, this session):
> M3 sin el número (recomendado)

and, on the secondary number:
> Pero lo del numero secundario, no tengo numero, como lo consigo?

L2 — Consequence: M3 is built and tested against recorded events without a phone. The only unverifiable parts are pairing and a real group reply, which stay as Albert's manual step (S2, S6). No agent-side improvisation of a number, no test against the real friends group.

L3 — Evidence: `baileys@7.0.0` installed; `import('baileys')` succeeds under Node 24 (the only error was `makeWASocket()` called with no options, i.e. the module loaded and validated its input). `pnpm` reported `ERR_PNPM_IGNORED_BUILDS` for `baileys` and `protobufjs`; the import works without those postinstall scripts.

L4 — Evidence (API, from the installed package only): see "Resolved uncertainty" above, plus the facts that changed the design — `requestPairingCode` throws `Boom('Connection Closed', 428)` when the socket is not open (`lib/Socket/socket.js:596` → `:74-79`), so it is requested on the first `connecting`/`qr` update and only once; after a `close` the emitter is destroyed (`lib/Socket/socket.js:506-507`), so reconnection builds a new socket instead of reusing `ev`; `messageTimestamp` is in **seconds** (`lib/Socket/messages-recv.js:1264`), so the normalizer multiplies by 1000.

L5 — Evidence (the recorded events paid for themselves immediately). Two defects in already-shipped M2 code surfaced from realistic fixtures:
1. WhatsApp renders a mention in the text as `@<number>` while `mentionedJid` carries the full JID; `stripBotMentions` only removed the full-JID form, so in a real group the `@number` token would have reached the model. Fixed by stripping every form (`@<jid>`, `@<device jid>`, `@<number>`), pinned by a new test.
2. `sock.user.id` may arrive with a device suffix (`number:12@s.whatsapp.net`) while mentions arrive plain; comparing ids literally would have missed real mentions. Fixed by comparing user parts (`userPart`) and by `mentionTokens` stripping longest-first.

Both are covered in `src/features/trigger/domain/decide-invocation.test.ts`.

L6 — Evidence (checks): `pnpm check` green with 135 tests over 21 files, dependency-cruiser 46 modules and 0 violations, repo hygiene ok. The simulator still answers the `hola` scenario unchanged after the wiring changes. The transport suite runs 28 tests against an injected fake socket: pairing asked once and never when registered or unnumbered, `notify` only, nothing before the connection instant, credentials persisted on `creds.update`, send before connect refused, typing failure swallowed, `401` stopping, `515` reconnecting with zero delay, other closes backing off, and `stop()` ending the socket once and cancelling reconnection.

Not verified: pairing, a live reply, live mention/quoted shapes, LID↔PN mapping, and reconnection against the real server. All of it needs the secondary number and is listed for Albert in `docs/runbook.md`.
