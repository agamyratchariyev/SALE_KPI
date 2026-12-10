import { apiFetch } from '../lib/api-client';
import type {
  SocialAccount,
  SocialAccountInput,
  SocialAccountListResponse,
  SocialPlatform,
} from '../types/api';

export const SOCIAL_ACCOUNTS_PAGE_SIZE = 20;

export type SocialAccountSortField = 'displayName' | 'platform' | 'username' | 'createdAt';

export interface SocialAccountListQuery {
  page: number;
  search?: string;
  platform?: SocialPlatform;
  isActive?: boolean;
  sort?: SocialAccountSortField;
  order?: 'asc' | 'desc';
}

export function listSocialAccounts(query: SocialAccountListQuery): Promise<SocialAccountListResponse> {
  const params = new URLSearchParams({
    page: String(query.page),
    limit: String(SOCIAL_ACCOUNTS_PAGE_SIZE),
  });

  if (query.search) params.set('search', query.search);
  if (query.platform) params.set('platform', query.platform);
  if (query.isActive !== undefined) params.set('isActive', String(query.isActive));
  if (query.sort) params.set('sort', query.sort);
  if (query.order) params.set('order', query.order);

  return apiFetch<SocialAccountListResponse>(`/social-accounts?${params.toString()}`);
}

export function getSocialAccount(id: string): Promise<SocialAccount> {
  return apiFetch<SocialAccount>(`/social-accounts/${id}`);
}

export function createSocialAccount(input: SocialAccountInput): Promise<SocialAccount> {
  return apiFetch<SocialAccount>('/social-accounts', { method: 'POST', body: input });
}

export function updateSocialAccount(id: string, input: SocialAccountInput): Promise<SocialAccount> {
  return apiFetch<SocialAccount>(`/social-accounts/${id}`, { method: 'PATCH', body: input });
}

/** Deactivates the account; the API keeps its history (no body). */
export function deactivateSocialAccount(id: string): Promise<void> {
  return apiFetch<void>(`/social-accounts/${id}`, { method: 'DELETE' });
}
