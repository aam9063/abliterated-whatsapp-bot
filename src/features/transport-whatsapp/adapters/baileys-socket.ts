import makeWASocket, { useMultiFileAuthState } from 'baileys';
import pino from 'pino';
import type { SocketFactory, WhatsAppSocket } from './baileys-transport.ts';

export interface BaileysSocketOptions {
  readonly authDir: string;
}

const QUIET_LEVEL = 'silent';

/**
 * Builds the real socket factory. `syncFullHistory: false` keeps the session from pulling the
 * group history on connect; the transport drops anything older than the connection instant
 * anyway.
 */
export function createBaileysSocketFactory(options: BaileysSocketOptions): SocketFactory {
  return async () => {
    const { state, saveCreds } = await useMultiFileAuthState(options.authDir);

    const socket = makeWASocket({
      auth: state,
      logger: pino({ level: QUIET_LEVEL }),
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });

    return { socket: socket as unknown as WhatsAppSocket, saveCreds };
  };
}
