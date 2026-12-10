import { type ModulePermission, hasPermission } from '../employee-accesses/employee-access-rules.js';

export const SOCIAL_PLATFORMS = ['instagram', 'tiktok'] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export const SOCIAL_ACCOUNT_SORT_FIELDS = ['displayName', 'platform', 'username', 'createdAt'] as const;
export type SocialAccountSortField = (typeof SOCIAL_ACCOUNT_SORT_FIELDS)[number];

export interface SocialAccountViewer {
  id: string;
  fullAccess: boolean;
}

/**
 * Whether the viewer sees every account. Holders of `social_accounts` read and `full_access`
 * employees do; everyone else sees only the accounts they are responsible for (docs/SOCIAL_KPI.md).
 */
export function canSeeAllSocialAccounts(
  viewer: SocialAccountViewer,
  permissions: readonly ModulePermission[],
): boolean {
  return viewer.fullAccess || hasPermission(permissions, 'social_accounts', 'read');
}

/** SQL Server returns uniqueidentifiers in upper case; compare both sides lower-cased (AGENTS.md). */
export function sameEmployee(left: string | null, right: string): boolean {
  return left !== null && left.toLowerCase() === right.toLowerCase();
}

/** A leading "@" and surrounding spaces are not part of a username; an empty value means none. */
export function normalizeUsername(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  const trimmed = value.trim().replace(/^@+/, '').trim();

  return trimmed === '' ? null : trimmed;
}
