import { getConfigAccountIfExists } from '@hubspot/local-dev-lib/config';
import { HubSpotConfigAccount } from '@hubspot/local-dev-lib/types/Accounts';
import { lib } from '../lang/en.js';

export function formatSensitiveAccountTag(
  account: HubSpotConfigAccount
): string {
  if (!account.sensitive) {
    return '';
  }
  return ` [${lib.sensitiveAccount.tag}]`;
}

export function formatSensitiveAccountTagForId(
  accountId?: number | null
): string {
  const account = accountId ? getConfigAccountIfExists(accountId) : undefined;
  if (!account) {
    return '';
  }
  return formatSensitiveAccountTag(account);
}
