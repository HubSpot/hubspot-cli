import yargs, { Argv, ArgumentsCamelCase } from 'yargs';
import { HubSpotConfigAccount } from '@hubspot/local-dev-lib/types/Accounts';
import { addConfigOptions } from '../../../lib/commonOpts.js';
import { logError } from '../../../lib/errorHandlers/index.js';
import { warnIfLinkedDirectory } from '../../../lib/link/warnIfLinkedDirectory.js';
import {
  confirmSensitiveAccountOperation,
  resolveAccountToUpdate,
  setAccountSensitive,
} from '../../../lib/sensitiveAccount.js';
import { PromptExitError } from '../../../lib/errors/PromptExitError.js';
import { EXIT_CODES } from '../../../lib/enums/exitCodes.js';
import { uiLogger } from '../../../lib/ui/logger.js';
import * as usageTracking from '../../../lib/usageTracking.js';
import { commands, lib } from '../../../lang/en.js';
import accountUnmarkSensitiveCommand, {
  AccountUnmarkSensitiveArgs,
} from '../unmarkSensitive.js';

vi.mock('../../../lib/commonOpts');
vi.mock('@hubspot/local-dev-lib/config');
vi.mock('../../../lib/errorHandlers/index.js');
vi.mock('../../../lib/link/warnIfLinkedDirectory.js');
vi.mock('../../../lib/sensitiveAccount.js');

const positionalSpy = vi
  .spyOn(yargs as Argv, 'positional')
  .mockReturnValue(yargs as Argv);
const exampleSpy = vi
  .spyOn(yargs as Argv, 'example')
  .mockReturnValue(yargs as Argv);
const processExitSpy = vi.spyOn(process, 'exit');
const trackCommandUsageSpy = vi.spyOn(usageTracking, 'trackCommandUsage');

const mockedResolveAccountToUpdate = vi.mocked(resolveAccountToUpdate);
const mockedSetAccountSensitive = vi.mocked(setAccountSensitive);
const mockedConfirmSensitiveAccountOperation = vi.mocked(
  confirmSensitiveAccountOperation
);
const mockedWarnIfLinkedDirectory = vi.mocked(warnIfLinkedDirectory);
const mockedLogError = vi.mocked(logError);

const ACCOUNT_ID = 123456;

const mockAccount = {
  accountId: ACCOUNT_ID,
  name: 'test-account',
} as HubSpotConfigAccount;
const mockSensitiveAccount = {
  ...mockAccount,
  sensitive: true,
} as HubSpotConfigAccount;

describe('commands/account/unmarkSensitive', () => {
  const yargsMock = yargs as Argv;

  describe('command', () => {
    it('should have the correct command structure', () => {
      expect(accountUnmarkSensitiveCommand.command).toEqual(
        'unmark-sensitive [account]'
      );
    });
  });

  describe('describe', () => {
    it('should provide a description so the command shows in help', () => {
      expect(accountUnmarkSensitiveCommand.describe).toBe(
        commands.account.subcommands.unmarkSensitive.describe
      );
    });
  });

  describe('builder', () => {
    it('should support the correct options', () => {
      accountUnmarkSensitiveCommand.builder(yargsMock);

      expect(exampleSpy).toHaveBeenCalledTimes(1);
      expect(positionalSpy).toHaveBeenCalledTimes(1);
      expect(positionalSpy).toHaveBeenCalledWith('account', {
        describe: expect.any(String),
        type: 'string',
      });

      expect(addConfigOptions).toHaveBeenCalledTimes(1);
      expect(addConfigOptions).toHaveBeenCalledWith(yargsMock);
    });
  });

  describe('handler', () => {
    let args: ArgumentsCamelCase<AccountUnmarkSensitiveArgs>;

    beforeEach(() => {
      // @ts-expect-error Mock implementation
      processExitSpy.mockImplementation(() => {});
      mockedResolveAccountToUpdate.mockResolvedValue(mockSensitiveAccount);
      mockedConfirmSensitiveAccountOperation.mockResolvedValue(undefined);
      args = {
        _: ['account', 'unmark-sensitive'],
        account: 'test-account',
      } as ArgumentsCamelCase<AccountUnmarkSensitiveArgs>;
    });

    it('should warn when the directory has linked accounts', async () => {
      await accountUnmarkSensitiveCommand.handler(args);

      expect(mockedWarnIfLinkedDirectory).toHaveBeenCalledWith(args._);
    });

    it('should resolve the account from the argument', async () => {
      await accountUnmarkSensitiveCommand.handler(args);

      expect(mockedResolveAccountToUpdate).toHaveBeenCalledWith({
        accountArg: 'test-account',
        selectPrompt:
          commands.account.subcommands.unmarkSensitive.prompts.selectAccount,
        commandName: 'unmark-sensitive',
      });
    });

    it('should confirm before removing the flag', async () => {
      await accountUnmarkSensitiveCommand.handler(args);

      expect(mockedConfirmSensitiveAccountOperation).toHaveBeenCalledWith({
        accountId: ACCOUNT_ID,
        operation: lib.sensitiveAccount.operations.unmarkSensitive,
        warning:
          commands.account.subcommands.unmarkSensitive.warnings.removesProtection(
            ACCOUNT_ID
          ),
        confirmationRequired:
          commands.account.subcommands.unmarkSensitive.errors.confirmationRequired(
            ACCOUNT_ID
          ),
      });
    });

    it('should remove the sensitive flag after the user confirms', async () => {
      await accountUnmarkSensitiveCommand.handler(args);

      expect(mockedSetAccountSensitive).toHaveBeenCalledWith(
        mockSensitiveAccount,
        false
      );
      expect(uiLogger.success).toHaveBeenCalledWith(
        commands.account.subcommands.unmarkSensitive.success.unmarked(
          ACCOUNT_ID
        )
      );
    });

    it('should track the command as successful', async () => {
      await accountUnmarkSensitiveCommand.handler(args);

      expect(trackCommandUsageSpy).toHaveBeenCalledWith(
        'account-unmark-sensitive',
        expect.objectContaining({ successful: true }),
        undefined
      );
    });

    it('should not remove the flag when the user declines the confirmation', async () => {
      mockedConfirmSensitiveAccountOperation.mockRejectedValue(
        new PromptExitError(lib.sensitiveAccount.cancelled, EXIT_CODES.SUCCESS)
      );

      await accountUnmarkSensitiveCommand.handler(args);

      expect(mockedSetAccountSensitive).not.toHaveBeenCalled();
      expect(uiLogger.success).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
    });

    it('should exit with an error without removing the flag when the confirmation cannot be prompted', async () => {
      mockedConfirmSensitiveAccountOperation.mockRejectedValue(
        new PromptExitError(
          commands.account.subcommands.unmarkSensitive.errors.confirmationRequired(
            ACCOUNT_ID
          ),
          EXIT_CODES.ERROR
        )
      );

      await accountUnmarkSensitiveCommand.handler(args);

      expect(mockedSetAccountSensitive).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should neither confirm nor write when the account is not sensitive', async () => {
      mockedResolveAccountToUpdate.mockResolvedValue(mockAccount);

      await accountUnmarkSensitiveCommand.handler(args);

      expect(mockedConfirmSensitiveAccountOperation).not.toHaveBeenCalled();
      expect(mockedSetAccountSensitive).not.toHaveBeenCalled();
      expect(uiLogger.log).toHaveBeenCalledWith(
        commands.account.subcommands.unmarkSensitive.logs.notSensitive(
          ACCOUNT_ID
        )
      );
    });

    it('should exit with an error when saving the config fails', async () => {
      const error = new Error('Failed to write config');
      mockedSetAccountSensitive.mockImplementation(() => {
        throw error;
      });

      await accountUnmarkSensitiveCommand.handler(args);

      expect(mockedLogError).toHaveBeenCalledWith(error);
      expect(uiLogger.success).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should exit with an error without confirming when the account cannot be resolved', async () => {
      mockedResolveAccountToUpdate.mockRejectedValue(
        new PromptExitError(
          lib.sensitiveAccount.errors.accountRequired('unmark-sensitive'),
          EXIT_CODES.ERROR
        )
      );

      await accountUnmarkSensitiveCommand.handler(args);

      expect(mockedConfirmSensitiveAccountOperation).not.toHaveBeenCalled();
      expect(mockedSetAccountSensitive).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });
  });
});
