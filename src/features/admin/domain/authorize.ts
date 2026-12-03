/**
 * WhatsApp identifies the same account in several shapes (`34600000001@s.whatsapp.net`,
 * `34600000001:12@s.whatsapp.net`), so authorization compares user parts exactly like the
 * trigger does: strip the `@server` suffix, then strip a `:<device>` suffix before the server.
 */
function userPart(jid: string): string {
  const withoutServer = jid.split('@')[0] ?? jid;

  return withoutServer.split(':')[0] ?? withoutServer;
}

export function isAdministrator(senderId: string, adminIds: readonly string[]): boolean {
  if (senderId.length === 0) {
    return false;
  }

  const sender = userPart(senderId);

  return adminIds.some((adminId) => userPart(adminId) === sender);
}
