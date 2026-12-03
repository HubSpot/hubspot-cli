import yargs, { Argv } from 'yargs';
import * as configLib from '@hubspot/local-dev-lib/config';
import {
  addAccountOptions,
  addConfigOptions,
  addUseEnvironmentOptions,
  addTestingOptions,
  addJSONOutputOptions,
} from '../../../lib/commonOpts.js';
import testAccountCreateCommand from '../create.js';
import {
  ACCOUNT_LEVEL_CHOICES,
  ACCOUNT_LEVELS,
} from '../../../lib/constants.js';
import * as buildAccountLib from '../../../lib/buildAccount.js';
import * as createConfigPromptLib from '../../../lib/prompts/createDeveloperTestAccountConfigPrompt.js';
import {
  LINK_HINTS,
  linkAccountOrLogHint,
} from '../../../lib/link/linkUtils.js';
import { EXIT_CODES } from '../../../lib/enums/exitCodes.js';

vi.mock('@hubspot/local-dev-lib/config');
vi.mock('../../../lib/commonOpts');
vi.mock('../../../lib/buildAccount.js');
vi.mock('../../../lib/prompts/createDeveloperTestAccountConfigPrompt.js');
vi.mock('../../../lib/errorHandlers/index.js');
vi.mock('../../../lib/ui/SpinniesManager.js');
vi.mock('../../../lib/link/linkUtils.js', async importOriginal => {
  const actual =
    await importOriginal<typeof import('../../../lib/link/linkUtils.js')>();
  return { ...actual, linkAccountOrLogHint: vi.fn() };
});

const mockedLinkAccountOrLogHint = vi.mocked(linkAccountOrLogHint);
const getConfigAccountEnvironmentSpy = vi.spyOn(
  configLib,
  'getConfigAccountEnvironment'
);
const createDeveloperTestAccountV2Spy = vi.spyOn(
  buildAccountLib,
  'createDeveloperTestAccountV2'
);
const saveAccountToConfigSpy = vi.spyOn(buildAccountLib, 'saveAccountToConfig');
const createDeveloperTestAccountConfigPromptSpy = vi.spyOn(
  createConfigPromptLib,
  'createDeveloperTestAccountConfigPrompt'
);
const processExitSpy = vi.spyOn(process, 'exit');

describe('commands/testAccount/create', () => {
  const yargsMock = yargs as Argv;

  describe('command', () => {
    it('should have the correct command structure', () => {
      expect(testAccountCreateCommand.command).toEqual('create');
    });
  });

  describe('describe', () => {
    it('should provide a description', () => {
      expect(testAccountCreateCommand.describe).toBeDefined();
    });
  });

  describe('builder', () => {
    it('should support the correct options', () => {
      testAccountCreateCommand.builder(yargsMock);

      expect(yargsMock.example).toHaveBeenCalledTimes(1);

      expect(addTestingOptions).toHaveBeenCalledTimes(1);
      expect(addTestingOptions).toHaveBeenCalledWith(yargsMock);

      expect(yargsMock.option).toHaveBeenCalledWith('link', {
        type: 'boolean',
        description: 'Link the new test account to the current directory',
      });

      expect(addAccountOptions).toHaveBeenCalledTimes(1);
      expect(addAccountOptions).toHaveBeenCalledWith(yargsMock);

      expect(addConfigOptions).toHaveBeenCalledTimes(1);
      expect(addConfigOptions).toHaveBeenCalledWith(yargsMock);

      expect(addUseEnvironmentOptions).toHaveBeenCalledTimes(1);
      expect(addUseEnvironmentOptions).toHaveBeenCalledWith(yargsMock);

      expect(addJSONOutputOptions).toHaveBeenCalledTimes(1);
      expect(addJSONOutputOptions).toHaveBeenCalledWith(yargsMock);
    });

    it('should add account-name option', () => {
      testAccountCreateCommand.builder(yargsMock);

      expect(yargsMock.option).toHaveBeenCalledWith('name', {
        type: 'string',
        description: 'Name for the test account',
      });
    });

    it('should add description option', () => {
      testAccountCreateCommand.builder(yargsMock);

      expect(yargsMock.option).toHaveBeenCalledWith('description', {
        type: 'string',
        description: 'Description for the test account',
      });
    });

    it('should add hub level options', () => {
      testAccountCreateCommand.builder(yargsMock);

      expect(yargsMock.option).toHaveBeenCalledWith('marketing-level', {
        type: 'string',
        description:
          'Marketing Hub tier. Options: FREE, STARTER, PROFESSIONAL, ENTERPRISE',
        choices: ACCOUNT_LEVEL_CHOICES,
      });

      expect(yargsMock.option).toHaveBeenCalledWith('ops-level', {
        type: 'string',
        description:
          'Operations Hub tier. Options: FREE, STARTER, PROFESSIONAL, ENTERPRISE',
        choices: ACCOUNT_LEVEL_CHOICES,
      });

      expect(yargsMock.option).toHaveBeenCalledWith('service-level', {
        type: 'string',
        description:
          'Service Hub tier. Options: FREE, STARTER, PROFESSIONAL, ENTERPRISE',
        choices: ACCOUNT_LEVEL_CHOICES,
      });

      expect(yargsMock.option).toHaveBeenCalledWith('sales-level', {
        type: 'string',
        description:
          'Sales Hub tier. Options: FREE, STARTER, PROFESSIONAL, ENTERPRISE',
        choices: ACCOUNT_LEVEL_CHOICES,
      });

      expect(yargsMock.option).toHaveBeenCalledWith('content-level', {
        type: 'string',
        description:
          'Content Hub tier. Options: FREE, STARTER, PROFESSIONAL, ENTERPRISE',
        choices: ACCOUNT_LEVEL_CHOICES,
      });

      expect(yargsMock.option).toHaveBeenCalledWith('commerce-level', {
        type: 'string',
        description:
          'Revenue Hub tier. Options: FREE, PROFESSIONAL, ENTERPRISE',
        choices: ACCOUNT_LEVEL_CHOICES.filter(
          level => level !== ACCOUNT_LEVELS.STARTER
        ),
      });
    });

    it('should add examples for all usage scenarios', () => {
      testAccountCreateCommand.builder(yargsMock);

      expect(yargsMock.example).toHaveBeenCalledWith([
        [
          '$0 test-account create',
          'Interactive mode - prompts for all options',
        ],
        [
          '$0 test-account create --name "MyTestAccount"',
          'Provide name via flag, prompt for description and tier selection',
        ],
        [
          '$0 test-account create --name "MyTestAccount" --description "Test account"',
          'Provide name and description, prompt for tier selection',
        ],
        [
          '$0 test-account create --name "MyTestAccount" --marketing-level PROFESSIONAL',
          'Specify marketing tier, other tiers default to ENTERPRISE',
        ],
        [
          '$0 test-account create --config-path ./test-account-config.json',
          'Create from config file (mutually exclusive with other flags)',
        ],
      ]);
    });
  });

  describe('handler', () => {
    const NEW_ACCOUNT_ID = 987654;
    const TEST_ACCOUNT_NAME = 'MyTestAccount';

    type HandlerArgs = Parameters<typeof testAccountCreateCommand.handler>[0];

    const mockArgs = {
      derivedAccountId: 123456,
      name: TEST_ACCOUNT_NAME,
      _: ['test-account', 'create'],
      $0: 'hs',
    } as unknown as HandlerArgs;

    beforeEach(() => {
      // @ts-expect-error Mock implementation doesn't match the real signature
      processExitSpy.mockImplementation(() => {});
      getConfigAccountEnvironmentSpy.mockReturnValue('prod');
      createDeveloperTestAccountConfigPromptSpy.mockResolvedValue({
        accountName: TEST_ACCOUNT_NAME,
        description: 'A test account',
        marketingLevel: ACCOUNT_LEVELS.ENTERPRISE,
        opsLevel: ACCOUNT_LEVELS.ENTERPRISE,
        serviceLevel: ACCOUNT_LEVELS.ENTERPRISE,
        salesLevel: ACCOUNT_LEVELS.ENTERPRISE,
        contentLevel: ACCOUNT_LEVELS.ENTERPRISE,
        commerceLevel: ACCOUNT_LEVELS.ENTERPRISE,
      });
      createDeveloperTestAccountV2Spy.mockResolvedValue({
        accountName: TEST_ACCOUNT_NAME,
        accountId: NEW_ACCOUNT_ID,
        personalAccessKey: 'test-key',
      } as Awaited<
        ReturnType<typeof buildAccountLib.createDeveloperTestAccountV2>
      >);
      saveAccountToConfigSpy.mockResolvedValue(TEST_ACCOUNT_NAME);
    });

    it('should pass the new test account id to the link handler after saving it to the config', async () => {
      await testAccountCreateCommand.handler(mockArgs);

      expect(saveAccountToConfigSpy).toHaveBeenCalled();
      expect(mockedLinkAccountOrLogHint).toHaveBeenCalledWith({
        accountId: NEW_ACCOUNT_ID,
        link: undefined,
        hint: LINK_HINTS.AFTER_CREATE,
      });
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
    });

    it('should pass the link option to the link handler', async () => {
      await testAccountCreateCommand.handler({
        ...mockArgs,
        link: true,
      } as unknown as HandlerArgs);

      expect(mockedLinkAccountOrLogHint).toHaveBeenCalledWith({
        accountId: NEW_ACCOUNT_ID,
        link: true,
        hint: LINK_HINTS.AFTER_CREATE,
      });
    });

    it('should not call the link handler when output is formatted as JSON', async () => {
      await testAccountCreateCommand.handler({
        ...mockArgs,
        formatOutputAsJson: true,
      } as unknown as HandlerArgs);

      expect(saveAccountToConfigSpy).not.toHaveBeenCalled();
      expect(mockedLinkAccountOrLogHint).not.toHaveBeenCalled();
    });

    it('should not call the link handler when creating the test account fails', async () => {
      createDeveloperTestAccountV2Spy.mockRejectedValue(new Error('failed'));

      await testAccountCreateCommand.handler(mockArgs);

      expect(mockedLinkAccountOrLogHint).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should not call the link handler when saving the account to the config fails', async () => {
      saveAccountToConfigSpy.mockRejectedValue(new Error('failed'));

      await testAccountCreateCommand.handler(mockArgs);

      expect(mockedLinkAccountOrLogHint).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });
  });
});
