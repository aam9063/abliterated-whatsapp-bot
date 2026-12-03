import { describe, expect, it } from 'vitest';
import { adminReply } from './reply.ts';

const ACTIVE = { paused: false, answered: 3, ignored: 2, rateLimited: 1 };
const PAUSED = { paused: true, answered: 3, ignored: 2, rateLimited: 1 };

const VOSEO_FORMS = ['Sos ', 'Hablás', 'Respondés', 'probá', 'querés', 'reanudá'];

describe('adminReply', () => {
  it('confirms the pause and names the word that brings the bot back', () => {
    const reply = adminReply('pause', PAUSED);

    expect(reply).toContain('pausa');
    expect(reply).toContain('reanuda');
    expect(reply).not.toMatch(VOSEO_FORMS.join('|'));
  });

  it('confirms the resume', () => {
    const reply = adminReply('resume', ACTIVE);

    expect(reply).toContain('vuelto');
    expect(reply).not.toMatch(VOSEO_FORMS.join('|'));
  });

  it('reports the active state with all three counters', () => {
    const reply = adminReply('status', ACTIVE);

    expect(reply).toContain('activo');
    expect(reply).toContain('3');
    expect(reply).toContain('2');
    expect(reply).toContain('1');
    expect(reply).not.toMatch(VOSEO_FORMS.join('|'));
  });

  it('uses the singular when exactly one message was answered', () => {
    const reply = adminReply('status', { paused: false, answered: 1, ignored: 0, rateLimited: 0 });

    expect(reply).toContain('1 mensaje,');
    expect(reply).not.toContain('1 mensajes');
  });

  it('reports the paused state with all three counters', () => {
    const reply = adminReply('status', PAUSED);

    expect(reply).toContain('pausado');
    expect(reply).toContain('3');
    expect(reply).toContain('2');
    expect(reply).toContain('1');
    expect(reply).not.toMatch(VOSEO_FORMS.join('|'));
  });
});
