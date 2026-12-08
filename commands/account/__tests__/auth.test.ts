import yargs, { Argv, ArgumentsCamelCase } from 'yargs';
import * as configLib from '@hubspot/local-dev-lib/config';
import * as personalAccessKeyLib from '@hubspot/local-dev-lib/personalAccessKey';
import { ENVIRONMENTS } from '@hubspot/local-dev-lib/constants/environments';
import {
  addGlobalOptions,
  addTestingOptions,
} from '../../../lib/commonOpts.js';
import * as configMigrate from '../../../lib/configMigrate.js';
import * as processLib from '../../../lib/process.js';
import * as usageTrackingLib from '../../../lib/usageTracking.js';
import * as personalAccessKeyPromptLib from '../../../lib/prompts/personalAccessKeyPrompt.js';
import * as accountNamePromptLib from '../../../lib/prompts/accountNamePrompt.js';
import * as setAsDefaultPromptLib from '../../../lib/prompts/setAsDefaultAccountPrompt.js';
import * as awaitPersonalAccessKeyOverWebsocketLib from '../../../lib/auth/awaitPersonalAccessKeyOverWebsocket.js';
import * as parsingLib from '../../../lib/parsing.js';
import { uiLogger } from '../../../lib/ui/logger.js';
import { EXIT_CODES } from '../../../lib/enums/exitCodes.js';
import { commands } from '../../../lang/en.js';
import type { UsageTrackingArgs } from '../../../types/Yargs.js';
import accountAuthCommand from '../auth.js';
import { showMcpPromotionNudge } from '../../../lib/mcp/promotion.js';
import {
  LINK_HINTS,
  linkAccountOrLogHint,
} from '../../../lib/link/linkUtils.js';

vi.mock('../../../lib/commonOpts');
vi.mock('@hubspot/local-dev-lib/config');
vi.mock('@hubspot/local-dev-lib/personalAccessKey');
vi.mock('../../../lib/configMigrate.js');
vi.mock('../../../lib/process.js');
vi.mock('../../../lib/prompts/personalAccessKeyPrompt.js');
vi.mock('../../../lib/prompts/accountNamePrompt.js');
vi.mock('../../../lib/prompts/setAsDefaultAccountPrompt.js');
vi.mock('../../../lib/auth/awaitPersonalAccessKeyOverWebsocket.js');
vi.mock('../../../lib/parsing.js');
vi.mock('../../../lib/ui/index.js');
vi.mock('../../../lib/errorHandlers/index.js');
vi.mock('../../../lib/mcp/promotion.js');
vi.mock('../../../lib/link/linkUtils.js', async importOriginal => {
  const actual =
    await importOriginal<typeof import('../../../lib/link/linkUtils.js')>();
  return { ...actual, linkAccountOrLogHint: vi.fn() };
});

const localConfigFileExistsSpy = vi.spyOn(configLib, 'localConfigFileExists');
const globalConfigFileExistsSpy = vi.spyOn(configLib, 'globalConfigFileExists');
const createEmptyConfigFileSpy = vi.spyOn(configLib, 'createEmptyConfigFile');
const updateConfigAccountSpy = vi.spyOn(configLib, 'updateConfigAccount');
const setConfigAccountAsDefaultSpy = vi.spyOn(
  configLib,
  'setConfigAccountAsDefault'
);
const getConfigDefaultAccountIfExistsSpy = vi.spyOn(
  configLib,
  'getConfigDefaultAccountIfExists'
);
const getAccessTokenSpy = vi.spyOn(personalAccessKeyLib, 'getAccessToken');
const updateConfigWithAccessTokenSpy = vi.spyOn(
  personalAccessKeyLib,
  'updateConfigWithAccessToken'
);
const handleMergeSpy = vi.spyOn(configMigrate, 'handleMerge');
const handleMigrationSpy = vi.spyOn(configMigrate, 'handleMigration');
const handleExitSpy = vi.spyOn(processLib, 'handleExit');
const trackCommandUsageSpy = vi.spyOn(usageTrackingLib, 'trackCommandUsage');
const trackAuthActionSpy = vi.spyOn(usageTrackingLib, 'trackAuthAction');
const personalAccessKeyPromptSpy = vi.spyOn(
  personalAccessKeyPromptLib,
  'legacyPersonalAccessKeyPrompt'
);
const awaitPersonalAccessKeyOverWebsocketSpy = vi.spyOn(
  awaitPersonalAccessKeyOverWebsocketLib,
  'awaitPersonalAccessKeyOverWebsocket'
);
const cliAccountNamePromptSpy = vi.spyOn(
  accountNamePromptLib,
  'cliAccountNamePrompt'
);
const setAsDefaultAccountPromptSpy = vi.spyOn(
  setAsDefaultPromptLib,
  'setAsDefaultAccountPrompt'
);
const parseStringToNumberSpy = vi.spyOn(parsingLib, 'parseStringToNumber');
const mockedShowMcpPromotionNudge = vi.mocked(showMcpPromotionNudge);
const mockedLinkAccountOrLogHint = vi.mocked(linkAccountOrLogHint);
const processExitSpy = vi.spyOn(process, 'exit');

describe('commands/account/auth', () => {
  const yargsMock = yargs as Argv;

  beforeEach(() => {
    // @ts-expect-error Mock implementation
    processExitSpy.mockImplementation(() => {});
    localConfigFileExistsSpy.mockReturnValue(false);
    globalConfigFileExistsSpy.mockReturnValue(true);
    createEmptyConfigFileSpy.mockImplementation(() => {});
    handleExitSpy.mockImplementation(() => () => {});
    trackCommandUsageSpy.mockImplementation(async () => {});
    trackAuthActionSpy.mockResolvedValue(undefined);
    personalAccessKeyPromptSpy.mockResolvedValue({
      personalAccessKey: 'test-key',
      env: 'prod',
    });
    awaitPersonalAccessKeyOverWebsocketSpy.mockResolvedValue('test-key');
    getAccessTokenSpy.mockResolvedValue({
      portalId: 456789,
      accessToken: 'test-access-token',
      expiresAt: '2025-01-01T00:00:00.000Z',
      scopeGroups: ['content'],
      encodedOAuthRefreshToken: 'encoded-token',
      hubName: 'Test Hub',
      accountType: 'STANDARD',
    });
    cliAccountNamePromptSpy.mockResolvedValue({ name: 'test-account' });
    updateConfigWithAccessTokenSpy.mockResolvedValue({
      accountId: 456789,
      name: 'test-account',
      authType: 'personalaccesskey',
      env: 'prod',
      auth: { tokenInfo: { accessToken: 'test-token' } },
      personalAccessKey: 'test-key',
    });
    setAsDefaultAccountPromptSpy.mockResolvedValue(true);
    mockedShowMcpPromotionNudge.mockResolvedValue(undefined);
  });

  describe('command', () => {
    it('should have the correct command structure', () => {
      expect(accountAuthCommand.command).toEqual('auth');
    });
  });

  describe('describe', () => {
    it('should provide a description', () => {
      expect(accountAuthCommand.describe).toBeDefined();
    });
  });

  describe('builder', () => {
    it('should support the correct options', () => {
      accountAuthCommand.builder(yargsMock);

      expect(addTestingOptions).toHaveBeenCalledTimes(1);
      expect(addTestingOptions).toHaveBeenCalledWith(yargsMock);

      expect(yargsMock.options).toHaveBeenCalledWith(
        expect.objectContaining({
          link: {
            describe: commands.account.subcommands.auth.options.link,
            type: 'boolean',
          },
        })
      );

      expect(addGlobalOptions).toHaveBeenCalledTimes(1);
      expect(addGlobalOptions).toHaveBeenCalledWith(yargsMock);
    });

    it('should define a boolean sensitive option', () => {
      accountAuthCommand.builder(yargsMock);

      expect(yargsMock.options).toHaveBeenCalledWith(
        expect.objectContaining({
          sensitive: {
            describe: expect.any(String),
            type: 'boolean',
          },
        })
      );
    });
  });

  describe('handler', () => {
    let args: ArgumentsCamelCase<
      {
        derivedAccountId: number;
        userProvidedAccount?: string;
        d: boolean;
        debug: boolean;
        disableTracking?: boolean;
        personalAccessKey?: string;
        default?: boolean;
        name?: string;
        useDefaultName?: boolean;
        sensitive?: boolean;
        qa?: boolean;
        formatOutputAsJson?: boolean;
        addJsonOutput: (data: unknown) => void;
      } & UsageTrackingArgs
    >;

    beforeEach(() => {
      args = {
        derivedAccountId: undefined as unknown as number,
        d: false,
        debug: false,
        _: ['account', 'auth'],
        $0: '',
        addUsageMetadata: vi.fn(),
        addJsonOutput: vi.fn(),
        exit: vi.fn(),
      } as ArgumentsCamelCase<
        {
          derivedAccountId: number;
          userProvidedAccount?: string;
          d: boolean;
          debug: boolean;
          disableTracking?: boolean;
          personalAccessKey?: string;
          qa?: boolean;
          addJsonOutput: (data: unknown) => void;
        } & UsageTrackingArgs
      >;
    });

    it('should track command usage', async () => {
      await accountAuthCommand.handler(args);

      expect(trackCommandUsageSpy).toHaveBeenCalledWith(
        'account-auth',
        expect.objectContaining({ successful: true }),
        undefined
      );
      expect(trackAuthActionSpy).toHaveBeenCalledWith(
        'account-auth',
        'personalaccesskey',
        'started'
      );
    });

    it('should not track when tracking is disabled', async () => {
      args.disableTracking = true;

      await accountAuthCommand.handler(args);

      expect(trackAuthActionSpy).not.toHaveBeenCalled();
      expect(updateConfigWithAccessTokenSpy).toHaveBeenCalled();
    });

    it('should parse user provided account ID', async () => {
      args.userProvidedAccount = '123456';
      parseStringToNumberSpy.mockReturnValue(123456);

      await accountAuthCommand.handler(args);

      expect(parseStringToNumberSpy).toHaveBeenCalledWith('123456');
      expect(trackCommandUsageSpy).toHaveBeenCalledWith(
        'account-auth',
        expect.objectContaining({ successful: true }),
        undefined
      );
    });

    it('should error on invalid account ID', async () => {
      args.userProvidedAccount = 'invalid';
      parseStringToNumberSpy.mockImplementation(() => {
        throw new Error('Invalid');
      });

      await accountAuthCommand.handler(args);

      expect(uiLogger.error).toHaveBeenCalledWith(
        '--account must be a number.'
      );
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should handle merge when both configs exist', async () => {
      localConfigFileExistsSpy.mockReturnValue(true);
      globalConfigFileExistsSpy.mockReturnValue(true);
      handleMergeSpy.mockResolvedValue(true);

      await accountAuthCommand.handler(args);

      expect(handleMergeSpy).toHaveBeenCalled();
    });

    it('should exit if merge is not confirmed', async () => {
      localConfigFileExistsSpy.mockReturnValue(true);
      globalConfigFileExistsSpy.mockReturnValue(true);
      handleMergeSpy.mockResolvedValue(false);

      await accountAuthCommand.handler(args);

      expect(uiLogger.log).toHaveBeenCalled();
      expect(trackAuthActionSpy).toHaveBeenCalledWith(
        'account-auth',
        'personalaccesskey',
        'error'
      );
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should handle migration when only local config exists', async () => {
      localConfigFileExistsSpy.mockReturnValue(true);
      globalConfigFileExistsSpy.mockReturnValue(false);
      handleMigrationSpy.mockResolvedValue(true);

      await accountAuthCommand.handler(args);

      expect(handleMigrationSpy).toHaveBeenCalled();
    });

    it('should create config file if it does not exist', async () => {
      globalConfigFileExistsSpy.mockReturnValue(false);

      await accountAuthCommand.handler(args);

      expect(createEmptyConfigFileSpy).toHaveBeenCalledWith(true);
    });

    it('should request personal access key over websocket by default', async () => {
      await accountAuthCommand.handler(args);

      expect(awaitPersonalAccessKeyOverWebsocketSpy).toHaveBeenCalledWith({
        env: ENVIRONMENTS.PROD,
        account: undefined,
      });
      expect(personalAccessKeyPromptSpy).not.toHaveBeenCalled();
    });

    it('should fall back to the paste prompt when the websocket flow fails', async () => {
      awaitPersonalAccessKeyOverWebsocketSpy.mockRejectedValue(
        new Error('timeout')
      );

      await accountAuthCommand.handler(args);

      expect(personalAccessKeyPromptSpy).toHaveBeenCalledWith({
        env: ENVIRONMENTS.PROD,
        account: undefined,
      });
    });

    it('should use provided personal access key', async () => {
      args.personalAccessKey = 'provided-key';

      await accountAuthCommand.handler(args);

      expect(personalAccessKeyPromptSpy).not.toHaveBeenCalled();
      expect(awaitPersonalAccessKeyOverWebsocketSpy).not.toHaveBeenCalled();
      expect(getAccessTokenSpy).toHaveBeenCalledWith(
        'provided-key',
        ENVIRONMENTS.PROD
      );
    });

    it('should set account as default when --default flag is passed', async () => {
      args.default = true;
      globalConfigFileExistsSpy.mockReturnValue(true);
      getConfigDefaultAccountIfExistsSpy.mockReturnValue(undefined);

      await accountAuthCommand.handler(args);

      expect(setConfigAccountAsDefaultSpy).toHaveBeenCalledWith('test-account');
      expect(setAsDefaultAccountPromptSpy).not.toHaveBeenCalled();
    });

    it('should skip the default prompt when --no-default flag is passed', async () => {
      args.default = false;
      globalConfigFileExistsSpy.mockReturnValue(true);

      await accountAuthCommand.handler(args);

      expect(setConfigAccountAsDefaultSpy).not.toHaveBeenCalled();
      expect(setAsDefaultAccountPromptSpy).not.toHaveBeenCalled();
    });

    it('should use provided name when --name flag is passed', async () => {
      args.name = 'my-portal';
      globalConfigFileExistsSpy.mockReturnValue(false);

      await accountAuthCommand.handler(args);

      expect(cliAccountNamePromptSpy).not.toHaveBeenCalled();
      expect(updateConfigWithAccessTokenSpy).toHaveBeenCalledWith(
        expect.anything(),
        'test-key',
        ENVIRONMENTS.PROD,
        'my-portal',
        true
      );
    });

    it('should use the default name when --use-default-name flag is passed', async () => {
      args.useDefaultName = true;
      globalConfigFileExistsSpy.mockReturnValue(false);

      await accountAuthCommand.handler(args);

      expect(cliAccountNamePromptSpy).not.toHaveBeenCalled();
      expect(updateConfigWithAccessTokenSpy).toHaveBeenCalledWith(
        expect.anything(),
        'test-key',
        ENVIRONMENTS.PROD,
        'test-hub',
        true
      );
    });

    it('should flag the account as sensitive when --sensitive flag is passed', async () => {
      args.sensitive = true;

      await accountAuthCommand.handler(args);

      expect(updateConfigAccountSpy).toHaveBeenCalledWith(
        expect.objectContaining({ accountId: 456789, sensitive: true })
      );
    });

    it('should not flag the account as sensitive when --sensitive flag is not passed', async () => {
      await accountAuthCommand.handler(args);

      expect(updateConfigAccountSpy).not.toHaveBeenCalled();
    });

    it('should use QA environment when qa flag is set', async () => {
      args.qa = true;

      await accountAuthCommand.handler(args);

      expect(getAccessTokenSpy).toHaveBeenCalledWith(
        'test-key',
        ENVIRONMENTS.QA
      );
    });

    it('should prompt for account name for new config', async () => {
      globalConfigFileExistsSpy.mockReturnValue(false);

      await accountAuthCommand.handler(args);

      expect(cliAccountNamePromptSpy).toHaveBeenCalledWith('test-hub');
    });

    it('should not prompt for account name for existing config', async () => {
      globalConfigFileExistsSpy.mockReturnValue(true);

      await accountAuthCommand.handler(args);

      expect(setAsDefaultAccountPromptSpy).toHaveBeenCalledWith('test-account');
    });

    it('should exit with error if config update fails', async () => {
      getAccessTokenSpy.mockRejectedValue(new Error('Invalid key'));

      await accountAuthCommand.handler(args);

      expect(uiLogger.error).toHaveBeenCalledWith(
        expect.stringContaining('Failed')
      );
      expect(trackAuthActionSpy).toHaveBeenCalledWith(
        'account-auth',
        'personalaccesskey',
        'error'
      );
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should log success for new config', async () => {
      globalConfigFileExistsSpy.mockReturnValue(false);

      await accountAuthCommand.handler(args);

      expect(uiLogger.success).toHaveBeenCalled();
      expect(trackAuthActionSpy).toHaveBeenCalledWith(
        'account-auth',
        'personalaccesskey',
        'complete',
        456789
      );
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
    });

    it('should show MCP promotion nudge after successful auth', async () => {
      await accountAuthCommand.handler(args);

      expect(mockedShowMcpPromotionNudge).toHaveBeenCalledWith('account auth');
    });

    it('should not show MCP promotion nudge when auth fails', async () => {
      getAccessTokenSpy.mockRejectedValue(new Error('Invalid key'));

      await accountAuthCommand.handler(args);

      expect(mockedShowMcpPromotionNudge).not.toHaveBeenCalled();
    });

    it('should output JSON when formatOutputAsJson is true', async () => {
      args.formatOutputAsJson = true;

      await accountAuthCommand.handler(args);

      expect(uiLogger.json).toHaveBeenCalledWith({
        accountId: 456789,
        accountName: 'test-account',
        authType: 'personalaccesskey',
      });
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
    });

    it('should not show the MCP promotion nudge in JSON mode', async () => {
      args.formatOutputAsJson = true;

      await accountAuthCommand.handler(args);

      expect(mockedShowMcpPromotionNudge).not.toHaveBeenCalled();
    });

    it('should pass the authenticated account id to the link handler', async () => {
      await accountAuthCommand.handler(args);

      expect(mockedLinkAccountOrLogHint).toHaveBeenCalledWith({
        accountId: 456789,
        link: undefined,
        hint: LINK_HINTS.AFTER_AUTH,
      });
    });

    it('should pass link true to the link handler when the link option is set', async () => {
      args.link = true;

      await accountAuthCommand.handler(args);

      expect(mockedLinkAccountOrLogHint).toHaveBeenCalledWith({
        accountId: 456789,
        link: true,
        hint: LINK_HINTS.AFTER_AUTH,
      });
    });

    it('should call the link handler in JSON mode so an explicit link option is honored', async () => {
      args.formatOutputAsJson = true;
      args.link = true;

      await accountAuthCommand.handler(args);

      expect(mockedLinkAccountOrLogHint).toHaveBeenCalledWith({
        accountId: 456789,
        link: true,
        hint: LINK_HINTS.AFTER_AUTH,
      });
    });

    it('should not call the link handler when auth fails', async () => {
      getAccessTokenSpy.mockRejectedValue(new Error('Invalid key'));

      await accountAuthCommand.handler(args);

      expect(mockedLinkAccountOrLogHint).not.toHaveBeenCalled();
    });
  });
});
