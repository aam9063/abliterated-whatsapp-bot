import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it } from 'vitest';
import type { LlmClient } from '../domain/ports.ts';
import { createHttpLlmClient } from './http-client.ts';

interface Stub {
  readonly baseUrl: string;
  readonly bodies: string[];
  close(): Promise<void>;
}

type StubHandler = (request: IncomingMessage, response: ServerResponse, body: string) => void;

async function startStub(handler: StubHandler): Promise<Stub> {
  const bodies: string[] = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => {
      body += chunk.toString('utf8');
    });
    request.on('end', () => {
      bodies.push(body);
      handler(request, response, body);
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;

  return {
    baseUrl: `http://127.0.0.1:${String(port)}`,
    bodies,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };
}

function answer(response: ServerResponse, content: string): void {
  response.writeHead(200, { 'content-type': 'application/json' });
  response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] }));
}

const REQUEST = {
  messages: [{ role: 'user' as const, content: 'hola' }],
  maxTokens: 120,
};

function clientFor(stub: Stub, overrides?: { timeoutMs?: number; queueMax?: number }): LlmClient {
  return createHttpLlmClient({
    baseUrl: stub.baseUrl,
    model: 'stub-model',
    timeoutMs: overrides?.timeoutMs ?? 2_000,
    queueMax: overrides?.queueMax ?? 3,
    disableThinking: true,
  });
}

describe('createHttpLlmClient', () => {
  it('posts to /v1/chat/completions and strips the thinking block', async () => {
    const stub = await startStub((_request, response) => {
      answer(response, '<think>pensando</think>Hola colega');
    });

    try {
      await expect(clientFor(stub).complete(REQUEST)).resolves.toEqual({
        ok: true,
        text: 'Hola colega',
      });

      const body = JSON.parse(stub.bodies[0] ?? '{}') as Record<string, unknown>;
      expect(body['model']).toBe('stub-model');
      expect(body['max_tokens']).toBe(120);
      expect(body['chat_template_kwargs']).toEqual({ enable_thinking: false });
      expect(body).not.toHaveProperty('tools');
      expect(body).not.toHaveProperty('functions');
    } finally {
      await stub.close();
    }
  });

  it('reports unavailable when the server answers with an error status', async () => {
    const stub = await startStub((_request, response) => {
      response.writeHead(503);
      response.end('busy');
    });

    try {
      await expect(clientFor(stub).complete(REQUEST)).resolves.toEqual({
        ok: false,
        reason: 'unavailable',
      });
    } finally {
      await stub.close();
    }
  });

  it('reports unavailable when the answer is not a completion payload', async () => {
    const stub = await startStub((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('{"unexpected":true}');
    });

    try {
      await expect(clientFor(stub).complete(REQUEST)).resolves.toEqual({
        ok: false,
        reason: 'unavailable',
      });
    } finally {
      await stub.close();
    }
  });

  it('reports timeout when the server never answers', async () => {
    const stub = await startStub((_request, _response) => undefined);

    try {
      await expect(
        clientFor(stub, { timeoutMs: 50 }).complete(REQUEST),
      ).resolves.toEqual({ ok: false, reason: 'timeout' });
    } finally {
      await stub.close();
    }
  });

  it('reports busy instead of queueing beyond the limit', async () => {
    const stub = await startStub((_request, response) => {
      setTimeout(() => {
        answer(response, 'tarde');
      }, 100);
    });
    const client = clientFor(stub, { queueMax: 0 });

    try {
      const first = client.complete(REQUEST);
      await expect(client.complete(REQUEST)).resolves.toEqual({ ok: false, reason: 'busy' });
      await expect(first).resolves.toEqual({ ok: true, text: 'tarde' });
    } finally {
      await stub.close();
    }
  });
});
