import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import pino from 'pino';
import type { DestinationStream } from 'pino';

export type LogContext = Readonly<Record<string, unknown>>;

export interface Logger {
  debug(context: LogContext, message: string): void;
  info(context: LogContext, message: string): void;
  warn(context: LogContext, message: string): void;
  error(context: LogContext, message: string): void;
}

export interface CreateLoggerOptions {
  readonly level: string;
  readonly destination?: DestinationStream;
}

export function createLogger(options: CreateLoggerOptions): Logger {
  const base =
    options.destination === undefined
      ? pino({ level: options.level })
      : pino({ level: options.level }, options.destination);

  return {
    debug: (context, message) => {
      base.debug(context, message);
    },
    info: (context, message) => {
      base.info(context, message);
    },
    warn: (context, message) => {
      base.warn(context, message);
    },
    error: (context, message) => {
      base.error(context, message);
    },
  };
}

export function silentLogger(): Logger {
  const noop = (): void => undefined;

  return { debug: noop, info: noop, warn: noop, error: noop };
}

export function createFileLogger(options: { level: string; file: string }): Logger {
  mkdirSync(dirname(options.file), { recursive: true });

  return createLogger({
    level: options.level,
    destination: pino.destination({ dest: options.file, sync: false }),
  });
}
