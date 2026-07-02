/**
 * Full permission list. Mirrors the Laravel PermissionSeeder plus the
 * previously-missing `voucherlog.export` permission (referenced in the
 * Filament VoucherLogResource export action but never seeded).
 */
export const ALL_PERMISSIONS = [
  'user.view',
  'user.create',
  'user.edit',
  'user.delete',
  'voucher.view',
  'voucher.create',
  'voucher.edit',
  'voucher.delete',
  'asset.view',
  'asset.create',
  'asset.edit',
  'asset.delete',
  'prize.view',
  'prize.create',
  'prize.edit',
  'prize.delete',
  'contact.view',
  'contact.export',
  'voucherlog.view',
  'voucherlog.export',
  'telegramuser.view',
] as const;

export type PermissionName = (typeof ALL_PERMISSIONS)[number];

/** Role name for developers (hidden from normal user management). */
export const DEV_ROLE = 'dev';

/** Permission that unlocks the Dev menu. Never shown in the user form. */
export const DEV_PERMISSION = 'dev.access';

/** Permissions that must never be exposed/assignable via normal user management. */
export const DEV_PERMISSIONS = [DEV_PERMISSION];

/** True for any permission that belongs to the dev-only namespace. */
export function isDevPermission(name: string): boolean {
  return name.startsWith('dev.');
}

/** Group permissions by the prefix before the dot, capitalized (e.g. "User"). */
export function groupPermissions(
  permissions: { id: number; name: string }[],
): { group: string; permissions: { id: number; name: string }[] }[] {
  const groups = new Map<string, { id: number; name: string }[]>();
  for (const perm of permissions) {
    const prefix = perm.name.split('.')[0];
    const label = prefix.charAt(0).toUpperCase() + prefix.slice(1);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(perm);
  }
  return Array.from(groups.entries()).map(([group, perms]) => ({ group, permissions: perms }));
}
