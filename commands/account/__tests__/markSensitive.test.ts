import yargs, { Argv, ArgumentsCamelCase } from 'yargs';
import { HubSpotConfigAccount } from '@hubspot/local-dev-lib/types/Accounts';
import { addConfigOptions } from '../../../lib/commonOpts.js';
import { logError } from '../../../lib/errorHandlers/index.js';
import { warnIfLinkedDirectory } from '../../../lib/link/warnIfLinkedDirectory.js';
import {
  resolveAccountToUpdate,
  setAccountSensitive,
} from '../../../lib/sensitiveAccount.js';
import { PromptExitError } from '../../../lib/errors/PromptExitError.js';
import { EXIT_CODES } from '../../../lib/enums/exitCodes.js';
import { uiLogger } from '../../../lib/ui/logger.js';
import * as usageTracking from '../../../lib/usageTracking.js';
import { commands, lib } from '../../../lang/en.js';
import accountMarkSensitiveCommand, {
  AccountMarkSensitiveArgs,
} from '../markSensitive.js';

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

describe('commands/account/markSensitive', () => {
  const yargsMock = yargs as Argv;

  describe('command', () => {
    it('should have the correct command structure', () => {
      expect(accountMarkSensitiveCommand.command).toEqual(
        'mark-sensitive [account]'
      );
    });
  });

  describe('describe', () => {
    it('should provide a description so the command shows in help', () => {
      expect(accountMarkSensitiveCommand.describe).toBe(
        commands.account.subcommands.markSensitive.describe
      );
    });
  });

  describe('builder', () => {
    it('should support the correct options', () => {
      accountMarkSensitiveCommand.builder(yargsMock);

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
    let args: ArgumentsCamelCase<AccountMarkSensitiveArgs>;

    beforeEach(() => {
      // @ts-expect-error Mock implementation
      processExitSpy.mockImplementation(() => {});
      mockedResolveAccountToUpdate.mockResolvedValue(mockAccount);
      args = {
        _: ['account', 'mark-sensitive'],
        account: 'test-account',
      } as ArgumentsCamelCase<AccountMarkSensitiveArgs>;
    });

    it('should warn when the directory has linked accounts', async () => {
      await accountMarkSensitiveCommand.handler(args);

      expect(mockedWarnIfLinkedDirectory).toHaveBeenCalledWith(args._);
    });

    it('should resolve the account from the argument', async () => {
      await accountMarkSensitiveCommand.handler(args);

      expect(mockedResolveAccountToUpdate).toHaveBeenCalledWith({
        accountArg: 'test-account',
        selectPrompt:
          commands.account.subcommands.markSensitive.prompts.selectAccount,
        commandName: 'mark-sensitive',
      });
    });

    it('should flag the account as sensitive', async () => {
      await accountMarkSensitiveCommand.handler(args);

      expect(mockedSetAccountSensitive).toHaveBeenCalledWith(mockAccount, true);
      expect(uiLogger.success).toHaveBeenCalledWith(
        commands.account.subcommands.markSensitive.success.marked(ACCOUNT_ID)
      );
    });

    it('should track the command as successful', async () => {
      await accountMarkSensitiveCommand.handler(args);

      expect(trackCommandUsageSpy).toHaveBeenCalledWith(
        'account-mark-sensitive',
        expect.objectContaining({ successful: true }),
        undefined
      );
    });

    it('should not write the config when the account is already sensitive', async () => {
      mockedResolveAccountToUpdate.mockResolvedValue(mockSensitiveAccount);

      await accountMarkSensitiveCommand.handler(args);

      expect(mockedSetAccountSensitive).not.toHaveBeenCalled();
      expect(uiLogger.success).not.toHaveBeenCalled();
      expect(uiLogger.log).toHaveBeenCalledWith(
        commands.account.subcommands.markSensitive.logs.alreadySensitive(
          ACCOUNT_ID
        )
      );
    });

    it('should exit with an error when saving the config fails', async () => {
      const error = new Error('Failed to write config');
      mockedSetAccountSensitive.mockImplementation(() => {
        throw error;
      });

      await accountMarkSensitiveCommand.handler(args);

      expect(mockedLogError).toHaveBeenCalledWith(error);
      expect(uiLogger.success).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should exit with an error without writing when the account cannot be resolved', async () => {
      mockedResolveAccountToUpdate.mockRejectedValue(
        new PromptExitError(
          lib.sensitiveAccount.errors.accountRequired('mark-sensitive'),
          EXIT_CODES.ERROR
        )
      );

      await accountMarkSensitiveCommand.handler(args);

      expect(mockedSetAccountSensitive).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });
  });
});
