import { AuthUser } from '../../auth/auth.types';
import { DEV_ROLE } from '../permissions.constants';

/** Usernames containing this keyword (testerdev, testerdev1, …) are hidden from non-dev roles. */
export const TESTERDEV_KEYWORD = 'testerdev';

export function isDevRole(user: AuthUser | null | undefined): boolean {
  return !!user?.roles?.includes(DEV_ROLE);
}

/**
 * Prisma `where` fragment that excludes usernames containing "testerdev"
 * (case-insensitive). Null usernames are kept. Empty object when viewer is `dev`.
 */
export function testerdevUsernameWhere(user: AuthUser | null | undefined): Record<string, unknown> {
  if (isDevRole(user)) return {};
  return {
    OR: [
      { username: null },
      {
        NOT: {
          username: { contains: TESTERDEV_KEYWORD, mode: 'insensitive' },
        },
      },
    ],
  };
}

/**
 * For required (non-null) username columns such as vouchers.
 */
export function testerdevRequiredUsernameWhere(
  user: AuthUser | null | undefined,
): Record<string, unknown> {
  if (isDevRole(user)) return {};
  return {
    NOT: {
      username: { contains: TESTERDEV_KEYWORD, mode: 'insensitive' },
    },
  };
}
