import type { AdminAction } from './command.ts';

export type { AdminAction } from './command.ts';

export interface AdminStatus {
  readonly paused: boolean;
  readonly answered: number;
  readonly ignored: number;
  readonly rateLimited: number;
}

function messageWord(count: number): string {
  return count === 1 ? 'mensaje' : 'mensajes';
}

function counters(status: AdminStatus): string {
  return `he respondido ${String(status.answered)} ${messageWord(status.answered)}, ignorado ${String(status.ignored)} y frenado ${String(status.rateLimited)} por ir demasiado rápido`;
}

/**
 * Builds the administrator-facing reply for an executed admin action, in the bot's plain
 * Castilian register: short, with tuteo, no emoji and no exclamation marks.
 */
export function adminReply(action: AdminAction, status: AdminStatus): string {
  switch (action) {
    case 'pause':
      return `De acuerdo, me quedo en pausa y dejo de responder. Cuando quieras que vuelva, escribe reanuda.`;
    case 'resume':
      return `Ya he vuelto y sigo respondiendo al grupo con normalidad.`;
    case 'status':
      return status.paused
        ? `Ahora mismo estoy pausado: ${counters(status)}.`
        : `Ahora mismo estoy activo: ${counters(status)}.`;
  }
}
