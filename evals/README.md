# Evals

Two things live here: the model comparison (M5) and the persona rubric.

## Model comparison

`pnpm eval:llm` measures the model the bot actually talks to, using the bot's own request shape
(persona system prompt, `max_tokens`, thinking disabled) — not a generic benchmark harness. It
sends every prompt in `evals/prompts.json` N times, records end-to-end latency and the server's
own generation speed, and writes a markdown report.

```
pnpm eval:llm -- --runs 3 --label "qwen3-14b-q4km"
pnpm eval:llm -- --runs 3 --label "qwen3-30b-a3b"
```

The report lands in `evals/reports/<label>.md` with p50/p95 latency, p50/p95 generation speed, a
per-prompt table and the raw replies (first run per prompt) so the persona can be scored against
`persona-rubric.md`.

It talks to `${LLM_BASE_URL}` (default `http://127.0.0.1:8080`) and needs `llama-server` running
with the model loaded; see `docs/runbook.md` for the launch command.

Constraints: the prompt set is fixed and versioned in `evals/prompts.json`, so runs stay
comparable. Adding a prompt is fine; changing the bot's persona invalidates comparison with older
reports, so record the persona version in the report label.
