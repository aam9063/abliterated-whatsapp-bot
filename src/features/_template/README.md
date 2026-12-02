# `_template` — the canonical feature

Copy this directory when you create a feature. Do not invent another layout.

```
src/features/_template/
  domain/          pure code: no I/O, no fetch, no node:fs, no WhatsApp client
    ports.ts       interfaces other modules must implement (dependency inversion)
    greet.ts       the feature behaviour, unit-tested with fakes
    greet.test.ts
  adapters/        implementations of the ports; only these touch the outside world
    fake-clock.ts  test double used by tests and by the simulator
  index.ts         the public API: the only file another module may import
```

Rules the gates enforce:

- `pnpm arch` rejects an import of anything but `index.ts` from outside the feature, and
  rejects `node:fs`/`node:net`/HTTP clients inside `domain/`.
- `pnpm lint` rejects `any`, `console.*`, `eval`, `child_process` and magic numbers in
  feature code, and rejects `process.env` everywhere except `src/config/`.
- Wire real adapters in `src/main.ts` only. The composition root picks fake or real; features
  never choose their own adapter.
