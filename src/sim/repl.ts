import { createInterface } from 'node:readline/promises';
import type { Readable, Writable } from 'node:stream';
import type { LlmClient, LlmFailureReason } from '../features/llm/index.ts';
import { SYSTEM_PROMPT } from '../features/conversation/index.ts';

const EXIT_COMMANDS = new Set(['/salir', '/exit', '/quit']);

const FAILURE_REPLIES: Readonly<Record<LlmFailureReason, string>> = {
  busy: 'Estoy ocupado con otra respuesta, prueba en un rato.',
  timeout: 'Me he quedado pensando y no he llegado a responder.',
  unavailable: 'No puedo hablar con el modelo ahora mismo.',
};

export interface ReplOptions {
  readonly llm: LlmClient;
  readonly maxTokens: number;
  readonly write: (line: string) => void;
  readonly input?: Readable;
  readonly output?: Writable;
}

export async function runRepl(options: ReplOptions): Promise<void> {
  const terminal = createInterface({
    input: options.input ?? process.stdin,
    output: options.output ?? process.stdout,
  });

  let closed = false;
  terminal.once('close', () => {
    closed = true;
  });

  const prompt = (): void => {
    if (!closed) {
      terminal.prompt();
    }
  };

  options.write('Simulador interactivo. Escribí /salir para cortar.');

  try {
    terminal.setPrompt('tú> ');
    prompt();

    for await (const raw of terminal) {
      const text = raw.trim();

      if (text.length === 0) {
        prompt();
        continue;
      }

      if (EXIT_COMMANDS.has(text)) {
        return;
      }

      const result = await options.llm.complete({
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: text },
        ],
        maxTokens: options.maxTokens,
      });

      options.write(result.ok ? `bot> ${result.text}` : `bot> ${FAILURE_REPLIES[result.reason]}`);
      prompt();
    }
  } finally {
    terminal.close();
  }
}
