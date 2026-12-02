import { readFile } from 'node:fs/promises';
import { z } from 'zod';

const scenarioSchema = z.object({
  name: z.string().min(1),
  systemPrompt: z.string().min(1).optional(),
  messages: z
    .array(
      z.object({
        chatId: z.string().min(1),
        senderId: z.string().min(1),
        text: z.string(),
        at: z.iso.datetime(),
      }),
    )
    .min(1),
  replies: z.array(z.string()),
});

export type Scenario = z.infer<typeof scenarioSchema>;

export class ScenarioError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScenarioError';
  }
}

export function parseScenario(raw: unknown): Scenario {
  const parsed = scenarioSchema.safeParse(raw);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new ScenarioError(`Invalid scenario: ${details}`);
  }

  return parsed.data;
}

export async function loadScenario(path: string): Promise<Scenario> {
  let raw: string;

  try {
    raw = await readFile(path, 'utf8');
  } catch {
    throw new ScenarioError(`Cannot read scenario file: ${path}`);
  }

  let json: unknown;

  try {
    json = JSON.parse(raw);
  } catch {
    throw new ScenarioError(`Scenario file is not valid JSON: ${path}`);
  }

  return parseScenario(json);
}
