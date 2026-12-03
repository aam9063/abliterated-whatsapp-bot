export type AdminAction = 'pause' | 'resume' | 'status';

export type AdminCommand =
  | { readonly kind: 'admin'; readonly action: AdminAction }
  | { readonly kind: 'not-admin-command' };

const ACTIONS: Readonly<Record<string, AdminAction>> = {
  pausa: 'pause',
  pausar: 'pause',
  para: 'pause',
  reanuda: 'resume',
  reanudar: 'resume',
  'segu\u00ed': 'resume',
  sigue: 'resume',
  estado: 'status',
  status: 'status',
};

/**
 * Parses the text that remains after the trigger has stripped the `!bot` prefix and the bot
 * mentions. Only a single control word counts: a phrase after the prefix is a normal user turn,
 * not an administration command.
 */
export function parseAdminCommand(text: string): AdminCommand {
  const word = text.trim().toLowerCase();
  const action = ACTIONS[word];

  return action === undefined ? { kind: 'not-admin-command' } : { kind: 'admin', action };
}
