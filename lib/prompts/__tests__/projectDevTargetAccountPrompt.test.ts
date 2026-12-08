import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  selectDeveloperTestTargetAccountPrompt,
  selectSandboxTargetAccountPrompt,
} from '../projectDevTargetAccountPrompt.js';
import * as developerTestAccountsApi from '@hubspot/local-dev-lib/api/developerTestAccounts';
import { getConfigAccountIfExists } from '@hubspot/local-dev-lib/config';
import { HUBSPOT_ACCOUNT_TYPES } from '@hubspot/local-dev-lib/constants/config';
import { HubSpotConfigAccount } from '@hubspot/local-dev-lib/types/Accounts';
import * as promptUtils from '../promptUtils.js';
import { lib } from '../../../lang/en.js';
import { PromptExitError } from '../../errors/PromptExitError.js';

vi.mock('@hubspot/local-dev-lib/api/developerTestAccounts');
vi.mock('@hubspot/local-dev-lib/api/sandboxHubs');
vi.mock('@hubspot/local-dev-lib/config');
vi.mock('../promptUtils.js');

const mockFetchDeveloperTestAccounts = vi.mocked(
  developerTestAccountsApi.fetchDeveloperTestAccounts
);
const mockPromptUser = vi.mocked(promptUtils.promptUser);
const mockGetConfigAccountIfExists = vi.mocked(getConfigAccountIfExists);

const defaultAccountConfig = {
  accountId: 123,
  name: 'Test Account',
  authType: 'personalaccesskey',
} as HubSpotConfigAccount;

const makeResponse = (resultCount: number, maxTestPortals: number) =>
  ({
    data: {
      results: Array.from({ length: resultCount }, (_, i) => ({
        id: i + 1,
        accountName: `Dev Test ${i + 1}`,
      })),
      maxTestPortals,
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  }) as any;

describe('selectDeveloperTestTargetAccountPrompt', () => {
  beforeEach(() => {
    mockPromptUser.mockResolvedValue({
      targetAccountInfo: {
        targetAccountId: 1,
        createNestedAccount: false,
      },
    });
    mockGetConfigAccountIfExists.mockReturnValue(undefined);
  });

  describe('when accountId is missing', () => {
    it('should throw a PromptExitError and log the error', async () => {
      const noIdConfig = {
        ...defaultAccountConfig,
        accountId: undefined,
      } as unknown as HubSpotConfigAccount;

      await expect(
        selectDeveloperTestTargetAccountPrompt([], noIdConfig)
      ).rejects.toThrow(PromptExitError);

      expect(mockUiLogger.error).toHaveBeenCalledWith(
        lib.prompts.projectDevTargetAccountPrompt.noAccountId
      );
    });
  });

  describe('when fetchDeveloperTestAccounts throws', () => {
    it('should throw a PromptExitError and log the error', async () => {
      mockFetchDeveloperTestAccounts.mockRejectedValue(
        new Error('network error')
      );

      await expect(
        selectDeveloperTestTargetAccountPrompt([], defaultAccountConfig)
      ).rejects.toThrow(PromptExitError);

      expect(mockUiLogger.error).toHaveBeenCalledWith(
        lib.prompts.projectDevTargetAccountPrompt
          .fetchDeveloperTestAccountsError
      );
    });

    it('should not call promptUser when the fetch fails', async () => {
      mockFetchDeveloperTestAccounts.mockRejectedValue(
        new Error('network error')
      );

      await expect(
        selectDeveloperTestTargetAccountPrompt([], defaultAccountConfig)
      ).rejects.toThrow();

      expect(mockPromptUser).not.toHaveBeenCalled();
    });
  });

  describe('when fetchDeveloperTestAccounts succeeds', () => {
    it('should enable the create option when under the limit', async () => {
      mockFetchDeveloperTestAccounts.mockResolvedValue(makeResponse(1, 3));

      await selectDeveloperTestTargetAccountPrompt([], defaultAccountConfig);

      const questions = mockPromptUser.mock.calls[0][0] as Array<{
        name: string;
        choices: Array<{ name: string; disabled: string | boolean }>;
      }>;
      const createOption = questions[0].choices.find(
        c =>
          c.name ===
          lib.prompts.projectDevTargetAccountPrompt
            .createNewDeveloperTestAccountOption
      );

      expect(createOption?.disabled).toBe(false);
    });

    it('should disable the create option when at the limit', async () => {
      mockFetchDeveloperTestAccounts.mockResolvedValue(makeResponse(3, 3));

      await selectDeveloperTestTargetAccountPrompt([], defaultAccountConfig);

      const questions = mockPromptUser.mock.calls[0][0] as Array<{
        name: string;
        choices: Array<{ name: string; disabled: string | boolean }>;
      }>;
      const createOption = questions[0].choices.find(
        c =>
          c.name ===
          lib.prompts.projectDevTargetAccountPrompt
            .createNewDeveloperTestAccountOption
      );

      expect(createOption?.disabled).toBe(
        lib.prompts.projectDevTargetAccountPrompt.developerTestAccountLimit(3)
      );
    });
  });
  describe('sensitive accounts', () => {
    const sensitiveSandbox = {
      accountId: 777,
      name: 'Sensitive Sandbox',
      accountType: HUBSPOT_ACCOUNT_TYPES.DEVELOPMENT_SANDBOX,
      parentAccountId: defaultAccountConfig.accountId,
      sensitive: true,
    } as HubSpotConfigAccount;
    const plainSandbox = {
      accountId: 888,
      name: 'Plain Sandbox',
      accountType: HUBSPOT_ACCOUNT_TYPES.DEVELOPMENT_SANDBOX,
      parentAccountId: defaultAccountConfig.accountId,
    } as HubSpotConfigAccount;
    const sensitiveTag = ` [${lib.sensitiveAccount.tag}]`;

    function getPromptQuestion(): {
      message: string;
      choices: Array<{ name: string }>;
    } {
      const questions = mockPromptUser.mock.calls[0][0] as Array<{
        message: string;
        choices: Array<{ name: string }>;
      }>;
      return questions[0];
    }

    it('should tag only the sensitive sandboxes in the sandbox choices', async () => {
      mockGetConfigAccountIfExists.mockImplementation(accountId =>
        [sensitiveSandbox, plainSandbox].find(
          account => account.accountId === accountId
        )
      );

      await selectSandboxTargetAccountPrompt(
        [sensitiveSandbox, plainSandbox],
        defaultAccountConfig
      );

      const sandboxNames = getPromptQuestion()
        .choices.map(choice => choice.name)
        .filter(name => name.includes('Sandbox'));

      expect(sandboxNames).toHaveLength(2);
      expect(sandboxNames.filter(name => name.endsWith(sensitiveTag))).toEqual([
        expect.stringContaining('Sensitive Sandbox'),
      ]);
    });

    it('should tag the project account in the sandbox prompt message when it is sensitive', async () => {
      mockGetConfigAccountIfExists.mockImplementation(accountId =>
        accountId === defaultAccountConfig.accountId
          ? ({
              ...defaultAccountConfig,
              sensitive: true,
            } as HubSpotConfigAccount)
          : undefined
      );

      await selectSandboxTargetAccountPrompt([], defaultAccountConfig);

      expect(getPromptQuestion().message).toContain(sensitiveTag);
    });

    it('should not tag the project account in the prompt message when it is not sensitive', async () => {
      await selectSandboxTargetAccountPrompt([], defaultAccountConfig);

      expect(getPromptQuestion().message).not.toContain(sensitiveTag);
    });

    it('should tag developer test accounts that are sensitive in the config', async () => {
      mockFetchDeveloperTestAccounts.mockResolvedValue(makeResponse(2, 5));
      mockGetConfigAccountIfExists.mockImplementation(accountId =>
        accountId === 1
          ? ({ accountId: 1, sensitive: true } as HubSpotConfigAccount)
          : undefined
      );

      await selectDeveloperTestTargetAccountPrompt([], defaultAccountConfig);

      const testAccountNames = getPromptQuestion()
        .choices.map(choice => choice.name)
        .filter(name => name.startsWith('Dev Test'));

      expect(testAccountNames).toEqual([
        expect.stringMatching(/^Dev Test 1 .*\(1\) \[sensitive\]$/),
        expect.stringMatching(/^Dev Test 2 .*\(2\)$/),
      ]);
    });
  });
});
