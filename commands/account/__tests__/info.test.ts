import yargs, { Argv, ArgumentsCamelCase } from 'yargs';
import {
  getConfigAccountById,
  getConfigDefaultAccount,
  getConfigFilePath,
} from '@hubspot/local-dev-lib/config';
import { getDefaultAccountOverrideFilePath } from '@hubspot/local-dev-lib/config/defaultAccountOverride';
import {
  getHsSettingsFileIfExists,
  getHsSettingsFilePath,
} from '@hubspot/local-dev-lib/config/hsSettings';
import { getAccessToken } from '@hubspot/local-dev-lib/personalAccessKey';
import { HubSpotConfigAccount } from '@hubspot/local-dev-lib/types/Accounts';
import { addConfigOptions } from '../../../lib/commonOpts.js';
import { isDirectoryLinked } from '../../../lib/link/linkUtils.js';
import { uiLogger } from '../../../lib/ui/logger.js';
import { commands } from '../../../lang/en.js';
import accountInfoCommand, { AccountInfoArgs } from '../info.js';

vi.mock('../../../lib/commonOpts');
vi.mock('@hubspot/local-dev-lib/config');
vi.mock('@hubspot/local-dev-lib/config/defaultAccountOverride');
vi.mock('@hubspot/local-dev-lib/config/hsSettings');
vi.mock('@hubspot/local-dev-lib/personalAccessKey');
vi.mock('../../../lib/link/linkUtils.js');
vi.mock('../../../ui/render.js');

const mockedGetConfigAccountById = vi.mocked(getConfigAccountById);
const mockedGetConfigDefaultAccount = vi.mocked(getConfigDefaultAccount);
const mockedGetConfigFilePath = vi.mocked(getConfigFilePath);
const mockedGetDefaultAccountOverrideFilePath = vi.mocked(
  getDefaultAccountOverrideFilePath
);
const mockedGetHsSettingsFileIfExists = vi.mocked(getHsSettingsFileIfExists);
const mockedGetHsSettingsFilePath = vi.mocked(getHsSettingsFilePath);
const mockedGetAccessToken = vi.mocked(getAccessToken);
const mockedIsDirectoryLinked = vi.mocked(isDirectoryLinked);

const ACCOUNT_ID = 123456;

const mockAccount = {
  accountId: ACCOUNT_ID,
  name: 'test-account',
  authType: 'personalaccesskey',
  personalAccessKey: 'test-key',
  env: 'qa',
} as HubSpotConfigAccount;

const exampleSpy = vi
  .spyOn(yargs as Argv, 'example')
  .mockReturnValue(yargs as Argv);

describe('commands/account/info', () => {
  const yargsMock = yargs as Argv;

  describe('command', () => {
    it('should have the correct command structure', () => {
      expect(accountInfoCommand.command).toEqual('info [account]');
    });
  });

  describe('describe', () => {
    it('should provide a description', () => {
      expect(accountInfoCommand.describe).toBeDefined();
    });
  });

  describe('builder', () => {
    it('should support the correct options', () => {
      accountInfoCommand.builder(yargsMock);

      expect(exampleSpy).toHaveBeenCalledTimes(1);

      expect(addConfigOptions).toHaveBeenCalledTimes(1);
      expect(addConfigOptions).toHaveBeenCalledWith(yargsMock);
    });
  });

  describe('handler', () => {
    let args: ArgumentsCamelCase<AccountInfoArgs>;

    beforeEach(() => {
      mockedGetConfigAccountById.mockReturnValue(mockAccount);
      mockedGetAccessToken.mockResolvedValue({
        scopeGroups: ['content'],
      } as Awaited<ReturnType<typeof getAccessToken>>);
      mockedGetHsSettingsFilePath.mockReturnValue(null);
      mockedGetHsSettingsFileIfExists.mockReturnValue(null);
      mockedIsDirectoryLinked.mockReturnValue(false);
      mockedGetConfigFilePath.mockReturnValue('/path/to/config.yml');
      mockedGetConfigDefaultAccount.mockReturnValue(mockAccount);
      mockedGetDefaultAccountOverrideFilePath.mockReturnValue(null);
      args = {
        derivedAccountId: ACCOUNT_ID,
      } as ArgumentsCamelCase<AccountInfoArgs>;
    });

    it('should show that the account is sensitive when it is flagged', async () => {
      mockedGetConfigAccountById.mockReturnValue({
        ...mockAccount,
        sensitive: true,
      } as HubSpotConfigAccount);

      await accountInfoCommand.handler(args);

      expect(uiLogger.log).toHaveBeenCalledWith(
        commands.account.subcommands.info.sensitive
      );
    });

    it('should not mention sensitivity when the account is not flagged', async () => {
      await accountInfoCommand.handler(args);

      expect(uiLogger.log).toHaveBeenCalledWith(
        commands.account.subcommands.info.name('test-account')
      );
      expect(uiLogger.log).not.toHaveBeenCalledWith(
        commands.account.subcommands.info.sensitive
      );
    });
  });
});
