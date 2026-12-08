import {
  getConfigAccountById,
  getConfigAccountIfExists,
  getConfigFilePath,
  updateConfigAccount,
} from '@hubspot/local-dev-lib/config';
import { ENVIRONMENT_VARIABLES } from '@hubspot/local-dev-lib/constants/config';
import { HubSpotConfigAccount } from '@hubspot/local-dev-lib/types/Accounts';
import { selectAccountFromConfig } from '../prompts/accountsPrompt.js';
import { confirmPrompt } from '../prompts/promptUtils.js';
import { uiLogger } from '../ui/logger.js';
import { EXIT_CODES } from '../enums/exitCodes.js';
import { lib } from '../../lang/en.js';
import {
  confirmSensitiveAccountOperation,
  isSensitiveAccount,
  resolveAccountToUpdate,
  setAccountSensitive,
} from '../sensitiveAccount.js';

vi.mock('@hubspot/local-dev-lib/config');
vi.mock('../prompts/promptUtils.js');
vi.mock('../prompts/accountsPrompt.js');

const mockedGetConfigAccountIfExists = vi.mocked(getConfigAccountIfExists);
const mockedGetConfigAccountById = vi.mocked(getConfigAccountById);
const mockedGetConfigFilePath = vi.mocked(getConfigFilePath);
const mockedUpdateConfigAccount = vi.mocked(updateConfigAccount);
const mockedSelectAccountFromConfig = vi.mocked(selectAccountFromConfig);
const mockedConfirmPrompt = vi.mocked(confirmPrompt);

const ACCOUNT_ID = 123456;
const OPERATION = lib.sensitiveAccount.operations.unmarkSensitive;
const CONFIG_PATH = '/path/to/config.yml';
const SELECT_PROMPT = 'Select an account';
const COMMAND_NAME = 'mark-sensitive';
const CUSTOM_WARNING = 'Custom warning';
const CUSTOM_CONFIRMATION_REQUIRED = 'Custom confirmation required';

const mockAccount = {
  accountId: ACCOUNT_ID,
  name: 'test-account',
} as HubSpotConfigAccount;
const mockSensitiveAccount = {
  ...mockAccount,
  sensitive: true,
} as HubSpotConfigAccount;

describe('lib/sensitiveAccount', () => {
  const originalIsTTY = process.stdin.isTTY;

  beforeEach(() => {
    process.stdin.isTTY = true;
    mockedGetConfigAccountIfExists.mockReturnValue(mockSensitiveAccount);
    mockedConfirmPrompt.mockResolvedValue(true);
    mockedGetConfigFilePath.mockReturnValue(CONFIG_PATH);
    mockedSelectAccountFromConfig.mockResolvedValue(ACCOUNT_ID);
    mockedGetConfigAccountById.mockReturnValue(mockAccount);
  });

  afterEach(() => {
    process.stdin.isTTY = originalIsTTY;
    delete process.env[ENVIRONMENT_VARIABLES.USE_ENVIRONMENT_HUBSPOT_CONFIG];
  });

  describe('isSensitiveAccount()', () => {
    it('should return true when the account is flagged as sensitive', () => {
      expect(isSensitiveAccount(ACCOUNT_ID)).toBe(true);
    });

    it('should return false when the account is not flagged as sensitive', () => {
      mockedGetConfigAccountIfExists.mockReturnValue(mockAccount);

      expect(isSensitiveAccount(ACCOUNT_ID)).toBe(false);
    });

    it('should return false when the account is not in the config', () => {
      mockedGetConfigAccountIfExists.mockReturnValue(undefined);

      expect(isSensitiveAccount(ACCOUNT_ID)).toBe(false);
    });
  });

  describe('setAccountSensitive()', () => {
    it('should write the account with the sensitive flag set', () => {
      setAccountSensitive(mockAccount, true);

      expect(mockedUpdateConfigAccount).toHaveBeenCalledWith({
        ...mockAccount,
        sensitive: true,
      });
    });

    it('should remove the sensitive flag from the written account when set to false', () => {
      setAccountSensitive(mockSensitiveAccount, false);

      expect(mockedUpdateConfigAccount).toHaveBeenCalledWith({
        ...mockAccount,
        sensitive: undefined,
      });
    });

    it('should return the updated account', () => {
      expect(setAccountSensitive(mockAccount, true)).toEqual({
        ...mockAccount,
        sensitive: true,
      });
    });
  });

  describe('resolveAccountToUpdate()', () => {
    it('should return the account matching the argument', async () => {
      mockedGetConfigAccountIfExists.mockReturnValue(mockAccount);

      await expect(
        resolveAccountToUpdate({
          accountArg: 'test-account',
          selectPrompt: SELECT_PROMPT,
          commandName: COMMAND_NAME,
        })
      ).resolves.toEqual(mockAccount);
      expect(mockedGetConfigAccountIfExists).toHaveBeenCalledWith(
        'test-account'
      );
      expect(mockedSelectAccountFromConfig).not.toHaveBeenCalled();
    });

    it('should exit with an error when the argument matches no account', async () => {
      mockedGetConfigAccountIfExists.mockReturnValue(undefined);

      await expect(
        resolveAccountToUpdate({
          accountArg: 'missing-account',
          selectPrompt: SELECT_PROMPT,
          commandName: COMMAND_NAME,
        })
      ).rejects.toMatchObject({
        name: 'PromptExitError',
        exitCode: EXIT_CODES.ERROR,
      });
      expect(uiLogger.error).toHaveBeenCalledWith(
        lib.sensitiveAccount.errors.accountNotFound(
          'missing-account',
          CONFIG_PATH
        )
      );
    });

    it('should prompt for an account when no argument is given in a terminal', async () => {
      await expect(
        resolveAccountToUpdate({
          selectPrompt: SELECT_PROMPT,
          commandName: COMMAND_NAME,
        })
      ).resolves.toEqual(mockAccount);
      expect(mockedSelectAccountFromConfig).toHaveBeenCalledWith(SELECT_PROMPT);
      expect(mockedGetConfigAccountById).toHaveBeenCalledWith(ACCOUNT_ID);
    });

    it('should exit with an error without prompting when no argument is given and stdin is not a TTY', async () => {
      process.stdin.isTTY = false;

      await expect(
        resolveAccountToUpdate({
          selectPrompt: SELECT_PROMPT,
          commandName: COMMAND_NAME,
        })
      ).rejects.toMatchObject({
        name: 'PromptExitError',
        exitCode: EXIT_CODES.ERROR,
      });
      expect(uiLogger.error).toHaveBeenCalledWith(
        lib.sensitiveAccount.errors.accountRequired(COMMAND_NAME)
      );
      expect(mockedSelectAccountFromConfig).not.toHaveBeenCalled();
    });

    it('should exit with an error before looking up the account when the config comes from environment variables', async () => {
      process.env[ENVIRONMENT_VARIABLES.USE_ENVIRONMENT_HUBSPOT_CONFIG] =
        'true';

      await expect(
        resolveAccountToUpdate({
          accountArg: 'test-account',
          selectPrompt: SELECT_PROMPT,
          commandName: COMMAND_NAME,
        })
      ).rejects.toMatchObject({
        name: 'PromptExitError',
        exitCode: EXIT_CODES.ERROR,
      });
      expect(uiLogger.error).toHaveBeenCalledWith(
        lib.sensitiveAccount.errors.environmentConfig
      );
      expect(mockedGetConfigAccountIfExists).not.toHaveBeenCalled();
    });
  });

  describe('confirmSensitiveAccountOperation()', () => {
    it('should not warn or prompt when the account is not sensitive', async () => {
      mockedGetConfigAccountIfExists.mockReturnValue(mockAccount);

      await confirmSensitiveAccountOperation({
        accountId: ACCOUNT_ID,
        operation: OPERATION,
      });

      expect(uiLogger.warn).not.toHaveBeenCalled();
      expect(mockedConfirmPrompt).not.toHaveBeenCalled();
    });

    it('should warn that the operation cannot be forced when the account is sensitive', async () => {
      await confirmSensitiveAccountOperation({
        accountId: ACCOUNT_ID,
        operation: OPERATION,
      });

      expect(uiLogger.warn).toHaveBeenCalledWith(
        lib.sensitiveAccount.warning(ACCOUNT_ID)
      );
    });

    it('should prompt with a default answer of false when the account is sensitive', async () => {
      await confirmSensitiveAccountOperation({
        accountId: ACCOUNT_ID,
        operation: OPERATION,
      });

      expect(mockedConfirmPrompt).toHaveBeenCalledWith(
        lib.sensitiveAccount.prompt(OPERATION, ACCOUNT_ID),
        { defaultAnswer: false }
      );
    });

    it('should resolve when the user confirms', async () => {
      await expect(
        confirmSensitiveAccountOperation({
          accountId: ACCOUNT_ID,
          operation: OPERATION,
        })
      ).resolves.toBeUndefined();
    });

    it('should exit successfully when the user declines', async () => {
      mockedConfirmPrompt.mockResolvedValue(false);

      await expect(
        confirmSensitiveAccountOperation({
          accountId: ACCOUNT_ID,
          operation: OPERATION,
        })
      ).rejects.toMatchObject({
        name: 'PromptExitError',
        exitCode: EXIT_CODES.SUCCESS,
      });
      expect(uiLogger.log).toHaveBeenCalledWith(lib.sensitiveAccount.cancelled);
    });

    it('should exit with an error without prompting when stdin is not a TTY', async () => {
      process.stdin.isTTY = false;

      await expect(
        confirmSensitiveAccountOperation({
          accountId: ACCOUNT_ID,
          operation: OPERATION,
        })
      ).rejects.toMatchObject({
        name: 'PromptExitError',
        exitCode: EXIT_CODES.ERROR,
      });
      expect(uiLogger.error).toHaveBeenCalledWith(
        lib.sensitiveAccount.errors.confirmationRequired(ACCOUNT_ID)
      );
      expect(uiLogger.warn).not.toHaveBeenCalled();
      expect(mockedConfirmPrompt).not.toHaveBeenCalled();
    });

    it('should exit with an error without prompting when JSON output is requested', async () => {
      await expect(
        confirmSensitiveAccountOperation({
          accountId: ACCOUNT_ID,
          operation: OPERATION,
          formatOutputAsJson: true,
        })
      ).rejects.toMatchObject({
        name: 'PromptExitError',
        exitCode: EXIT_CODES.ERROR,
      });
      expect(uiLogger.error).toHaveBeenCalledWith(
        lib.sensitiveAccount.errors.confirmationRequiredJson(ACCOUNT_ID)
      );
      expect(uiLogger.warn).not.toHaveBeenCalled();
      expect(mockedConfirmPrompt).not.toHaveBeenCalled();
    });

    it('should print the provided warning instead of the shared one before prompting', async () => {
      await confirmSensitiveAccountOperation({
        accountId: ACCOUNT_ID,
        operation: OPERATION,
        warning: CUSTOM_WARNING,
      });

      expect(uiLogger.warn).toHaveBeenCalledWith(CUSTOM_WARNING);
      expect(uiLogger.warn).not.toHaveBeenCalledWith(
        lib.sensitiveAccount.warning(ACCOUNT_ID)
      );
    });

    it('should use the provided message instead of the shared one when it cannot prompt', async () => {
      process.stdin.isTTY = false;

      await expect(
        confirmSensitiveAccountOperation({
          accountId: ACCOUNT_ID,
          operation: OPERATION,
          confirmationRequired: CUSTOM_CONFIRMATION_REQUIRED,
        })
      ).rejects.toMatchObject({
        name: 'PromptExitError',
        exitCode: EXIT_CODES.ERROR,
        message: CUSTOM_CONFIRMATION_REQUIRED,
      });
      expect(uiLogger.error).toHaveBeenCalledWith(CUSTOM_CONFIRMATION_REQUIRED);
    });
  });
});
