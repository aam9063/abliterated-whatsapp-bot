import { describe, expect, it } from 'vitest';
import { parseAdminCommand } from './command.ts';

describe('parseAdminCommand', () => {
  it('accepts every pause word as the pause action', () => {
    expect(parseAdminCommand('pausa')).toEqual({ kind: 'admin', action: 'pause' });
    expect(parseAdminCommand('pausar')).toEqual({ kind: 'admin', action: 'pause' });
    expect(parseAdminCommand('para')).toEqual({ kind: 'admin', action: 'pause' });
  });

  it('accepts every resume word as the resume action', () => {
    expect(parseAdminCommand('reanuda')).toEqual({ kind: 'admin', action: 'resume' });
    expect(parseAdminCommand('reanudar')).toEqual({ kind: 'admin', action: 'resume' });
    expect(parseAdminCommand('seguí')).toEqual({ kind: 'admin', action: 'resume' });
    expect(parseAdminCommand('sigue')).toEqual({ kind: 'admin', action: 'resume' });
  });

  it('accepts every status word as the status action', () => {
    expect(parseAdminCommand('estado')).toEqual({ kind: 'admin', action: 'status' });
    expect(parseAdminCommand('status')).toEqual({ kind: 'admin', action: 'status' });
  });

  it('ignores casing and surrounding spaces', () => {
    expect(parseAdminCommand('  PAUSA ')).toEqual({ kind: 'admin', action: 'pause' });
    expect(parseAdminCommand('\tReanuda\n')).toEqual({ kind: 'admin', action: 'resume' });
    expect(parseAdminCommand('ESTADO')).toEqual({ kind: 'admin', action: 'status' });
  });

  it('rejects any phrase, even when it starts with a control word', () => {
    expect(parseAdminCommand('estado del grupo')).toEqual({ kind: 'not-admin-command' });
    expect(parseAdminCommand('pausa ya')).toEqual({ kind: 'not-admin-command' });
  });

  it('rejects an empty string', () => {
    expect(parseAdminCommand('')).toEqual({ kind: 'not-admin-command' });
    expect(parseAdminCommand('   ')).toEqual({ kind: 'not-admin-command' });
  });

  it('rejects an unrelated word', () => {
    expect(parseAdminCommand('hola')).toEqual({ kind: 'not-admin-command' });
    expect(parseAdminCommand('pause')).toEqual({ kind: 'not-admin-command' });
  });
});
