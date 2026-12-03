# Glossary

Project vocabulary. Terms are defined once here and linked from other documents.

| Term | Meaning |
|---|---|
| **JID** | WhatsApp address of a chat or user, shaped like `1234567890@s.whatsapp.net` (user) or `1234567890-123456@g.us` (group). The bot's outbound allowlist is a set of group JIDs. |
| **LID** | "Linked ID". WhatsApp is migrating participants to opaque LIDs, so a participant may arrive as a numeric JID or as an LID. Never assume a participant ID is a phone number. |
| **Allowlist** | The closed set of group JIDs the bot may write to (`ALLOWED_GROUPS`). Everything else is refused at `sendToChat()`. |
| **Invocation** | A message explicitly addressed to the bot: `!bot` prefix, a mention of the bot, or a reply to one of its messages. Only invocations get a reply. |
| **History window** | The bounded in-memory ring buffer of recent group messages used as prompt context. Default 20 messages; never persisted. |
| **Guardrails** | Rate limits, output length cap and output filters applied around the model call. |
| **Abliterated** | A model whose refusal behaviour was reduced by an additional fine-tuning pass. It is still a normal instruction-tuned model, not a freedom from safety responsibilities: the bot's own limits live in the prompt, the guardrails and the allowlist. |
| **GGUF** | The single-file quantized model format used by `llama.cpp`. Weights are never committed to the repository. |
| **Quantization** | Compressing model weights (for example Q4_K_M) to fit VRAM, at some quality cost. |
| **MoE** | Mixture of Experts: only a subset of expert layers activates per token, so a large model can be fast. `-ncmoe` keeps some experts in system RAM instead of VRAM. |
| **`llama-server`** | The HTTP server shipped with `llama.cpp`, exposing an OpenAI-compatible `/v1/chat/completions` endpoint. Runs locally on `127.0.0.1:8080`. |
| **Port / adapter** | A port is an interface the domain declares (`Clock`, `Transport`, `LlmClient`). An adapter implements it (`transport-whatsapp`, `FakeTransport`, ...). |
| **Composition root** | `src/main.ts`. The only place that picks concrete adapters and wires features together. |
| **ODD** | Organic Driven Development: the seven-step workflow (authorize, explore, resolve uncertainty, classify, track, implement, close) used for every implementation request in this project. |
| **RDD** | Receipt-Driven Development: the optional native review of gentle-shell. It freezes the exact change of a work unit, assesses its risk and reviews it with the appropriate lenses. Owned by Albert; agents never enable or disable it. |
| **Feature document** | A file under `odd/` holding the specs, tasks and log of one substantial milestone, so work can resume across sessions. |
| **Verification level 1 / 2 / 3** | 1: fakes only, no GPU and no WhatsApp. 2: real `llama-server`, no WhatsApp. 3: real WhatsApp, test group only, human-assisted. |
