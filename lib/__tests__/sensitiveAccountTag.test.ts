import { getConfigAccountIfExists } from '@hubspot/local-dev-lib/config';
import { HubSpotConfigAccount } from '@hubspot/local-dev-lib/types/Accounts';
import { lib } from '../../lang/en.js';
import {
  formatSensitiveAccountTag,
  formatSensitiveAccountTagForId,
} from '../sensitiveAccountTag.js';

vi.mock('@hubspot/local-dev-lib/config');

const mockedGetConfigAccountIfExists = vi.mocked(getConfigAccountIfExists);

const ACCOUNT_ID = 123456;

const mockAccount = {
  accountId: ACCOUNT_ID,
  name: 'test-account',
} as HubSpotConfigAccount;
const mockSensitiveAccount = {
  ...mockAccount,
  sensitive: true,
} as HubSpotConfigAccount;

describe('lib/sensitiveAccountTag', () => {
  beforeEach(() => {
    mockedGetConfigAccountIfExists.mockReturnValue(mockSensitiveAccount);
  });

  describe('formatSensitiveAccountTag()', () => {
    it('should return the sensitive tag when the account is flagged as sensitive', () => {
      expect(formatSensitiveAccountTag(mockSensitiveAccount)).toBe(
        ` [${lib.sensitiveAccount.tag}]`
      );
    });

    it('should return an empty string when the account is not flagged as sensitive', () => {
      expect(formatSensitiveAccountTag(mockAccount)).toBe('');
    });
  });

  describe('formatSensitiveAccountTagForId()', () => {
    it('should return the sensitive tag when the account is flagged as sensitive', () => {
      expect(formatSensitiveAccountTagForId(ACCOUNT_ID)).toBe(
        ` [${lib.sensitiveAccount.tag}]`
      );
    });

    it('should return an empty string when the account is not flagged as sensitive', () => {
      mockedGetConfigAccountIfExists.mockReturnValue(mockAccount);

      expect(formatSensitiveAccountTagForId(ACCOUNT_ID)).toBe('');
    });

    it('should return an empty string when the account is not in the config', () => {
      mockedGetConfigAccountIfExists.mockReturnValue(undefined);

      expect(formatSensitiveAccountTagForId(ACCOUNT_ID)).toBe('');
    });

    it('should return an empty string without reading the config when there is no account id', () => {
      expect(formatSensitiveAccountTagForId(null)).toBe('');
      expect(mockedGetConfigAccountIfExists).not.toHaveBeenCalled();
    });
  });
});
