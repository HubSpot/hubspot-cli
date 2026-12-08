import { MockedFunction } from 'vitest';
import getStartedCommand from '../getStarted.js';
import { trackCommandUsage } from '../../lib/usageTracking.js';
import { promptUser } from '../../lib/prompts/promptUtils.js';
import { getConfigAccountById } from '@hubspot/local-dev-lib/config';
import { projectNameAndDestPrompt } from '../../lib/prompts/projectNameAndDestPrompt.js';
import { cloneGithubRepo } from '@hubspot/local-dev-lib/github';
import { HubSpotConfigAccount } from '@hubspot/local-dev-lib/types/Accounts';
import {
  getProjectConfig,
  writeProjectConfig,
} from '../../lib/projects/config.js';
import {
  getProjectPackageJsonLocations,
  installPackages,
} from '../../lib/dependencyManagement.js';
import { GET_STARTED_OPTIONS } from '../../lib/constants.js';
import { EXIT_CODES } from '../../lib/enums/exitCodes.js';
import open from 'open';
import { renderInteractive } from '../../ui/render.js';
import { getGetStartedFlow } from '../../ui/components/getStarted/GetStartedFlow.js';
import { showMcpPromotionNudge } from '../../lib/mcp/promotion.js';
import { logLinkHintForNewProject } from '../../lib/link/linkUtils.js';
import { handleProjectUpload } from '../../lib/projects/upload.js';
import { fetchPublicAppsForPortal } from '@hubspot/local-dev-lib/api/appsDev';
import { confirmSensitiveAccountOperation } from '../../lib/sensitiveAccount.js';
import { PromptExitError } from '../../lib/errors/PromptExitError.js';
import { lib } from '../../lang/en.js';

vi.mock('../../lib/prompts/promptUtils');
vi.mock('../../lib/prompts/projectNameAndDestPrompt');
vi.mock('../../lib/projects/config');
vi.mock('../../lib/errorHandlers');
vi.mock('@hubspot/local-dev-lib/github');
vi.mock('../../lib/mcp/promotion.js');
vi.mock('../../lib/link/linkUtils.js', async importOriginal => {
  const actual =
    await importOriginal<typeof import('../../lib/link/linkUtils.js')>();
  return { ...actual, logLinkHintForNewProject: vi.fn() };
});
vi.mock('../../lib/dependencyManagement');
vi.mock('../../lib/projects/upload.js');
vi.mock('../../lib/sensitiveAccount.js');
vi.mock('../../lib/projects/pollProjectBuildAndDeploy.js');
vi.mock('@hubspot/local-dev-lib/api/appsDev');
vi.mock('@hubspot/local-dev-lib/config');
vi.mock('@hubspot/local-dev-lib/urls', () => ({
  getHubSpotWebsiteOriginByAccountId: () => 'https://app.hubspot.com',
}));
vi.mock('../../ui/render');
vi.mock('../../ui/components/getStarted/GetStartedFlow');

vi.mock('open');
vi.mock('fs-extra', () => ({
  default: {
    readFileSync: vi.fn().mockReturnValue('{"name": "test-project"}'),
    existsSync: vi.fn().mockReturnValue(false),
    readdirSync: vi.fn().mockReturnValue(['file1.js', 'file2.js']),
  },
}));

describe('commands/get-started', () => {
  beforeEach(() => {
    // @TODO Revisit config mocking in tests
    (
      getConfigAccountById as MockedFunction<typeof getConfigAccountById>
    ).mockReturnValue({
      accountId: 12345,
      name: 'Test Account',
      authType: 'personalaccesskey',
      personalAccessKey: 'test-key',
      env: 'prod',
    } as HubSpotConfigAccount);
  });

  describe('command', () => {
    it('should have the correct command structure', () => {
      expect(getStartedCommand.command).toEqual('get-started');
    });
  });

  describe('describe', () => {
    it('should have a defined describe property', () => {
      expect(getStartedCommand.describe).toBeDefined();
    });
  });

  describe('command structure', () => {
    it('should have handler function', () => {
      expect(getStartedCommand.handler).toBeDefined();
      expect(typeof getStartedCommand.handler).toBe('function');
    });

    it('should have builder function', () => {
      expect(getStartedCommand.builder).toBeDefined();
      expect(typeof getStartedCommand.builder).toBe('function');
    });
  });

  describe('handler', () => {
    const mockArgs = {
      derivedAccountId: 12345,
      templateSource: undefined,
      name: 'test-project',
      dest: 'test-destination',
      d: false,
      debug: false,
      c: undefined,
      config: undefined,
      a: undefined,
      account: undefined,
      'use-env': undefined,
      useEnv: undefined,
      _: ['get-started'],
      $0: 'hs',
      addUsageMetadata: vi.fn(),
      exit: vi.fn(),
    };

    beforeEach(() => {
      (
        trackCommandUsage as MockedFunction<typeof trackCommandUsage>
      ).mockResolvedValue(undefined);
      (
        projectNameAndDestPrompt as MockedFunction<
          typeof projectNameAndDestPrompt
        >
      ).mockResolvedValue({
        dest: 'test-destination',
        name: 'test-project',
      });
      (
        cloneGithubRepo as MockedFunction<typeof cloneGithubRepo>
      ).mockResolvedValue(true);
      (getProjectConfig as MockedFunction<typeof getProjectConfig>)
        .mockImplementationOnce(() => {
          throw new Error('Not in a project');
        })
        .mockReturnValue({
          projectConfig: {
            name: 'test-project',
            srcDir: 'src',
            platformVersion: '2026.03',
          },
          projectDir: '/path/to/project',
        });
      (
        writeProjectConfig as MockedFunction<typeof writeProjectConfig>
      ).mockResolvedValue(true);
      (
        getProjectPackageJsonLocations as MockedFunction<
          typeof getProjectPackageJsonLocations
        >
      ).mockResolvedValue(['/path/to/package/dir']);
      (
        installPackages as MockedFunction<typeof installPackages>
      ).mockResolvedValue(undefined);

      process.exit = vi.fn() as unknown as MockedFunction<typeof process.exit>;
    });

    describe('CMS flow', () => {
      it('should handle CMS option selection', async () => {
        (promptUser as MockedFunction<typeof promptUser>).mockResolvedValue({
          default: GET_STARTED_OPTIONS.CMS,
        });

        await getStartedCommand.handler(mockArgs);

        expect(process.exit).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
      });

      it('should open Design Manager when user confirms and browser is available', async () => {
        (promptUser as MockedFunction<typeof promptUser>)
          .mockResolvedValueOnce({ default: GET_STARTED_OPTIONS.CMS })
          .mockResolvedValueOnce({ shouldOpen: true });

        await getStartedCommand.handler(mockArgs);

        expect(open).toHaveBeenCalledWith(
          expect.stringContaining('design-manager'),
          { url: true }
        );
      });

      it('should use Ink flow when v2 flag is enabled', async () => {
        (
          getGetStartedFlow as MockedFunction<typeof getGetStartedFlow>
        ).mockImplementation(() => null);
        (
          renderInteractive as MockedFunction<typeof renderInteractive>
        ).mockResolvedValue(undefined);

        await getStartedCommand.handler({ ...mockArgs, v2: true });

        expect(renderInteractive).toHaveBeenCalled();
        expect(promptUser).not.toHaveBeenCalled();
        expect(process.exit).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
      });
    });

    describe('App flow', () => {
      beforeEach(() => {
        (promptUser as MockedFunction<typeof promptUser>)
          .mockResolvedValueOnce({
            default: GET_STARTED_OPTIONS.APP,
          })
          .mockResolvedValueOnce({
            shouldUpload: true,
          });
      });

      it('should handle App option selection', async () => {
        await getStartedCommand.handler(mockArgs);

        expect(projectNameAndDestPrompt).toHaveBeenCalledWith(mockArgs);
        expect(cloneGithubRepo).toHaveBeenCalled();
      });

      it('should handle upload flow when user confirms', async () => {
        (promptUser as MockedFunction<typeof promptUser>)
          .mockResolvedValueOnce({ default: GET_STARTED_OPTIONS.APP })
          .mockResolvedValueOnce({ shouldUpload: true });

        await getStartedCommand.handler(mockArgs);

        expect(promptUser).toHaveBeenCalledWith([
          expect.objectContaining({
            type: 'confirm',
            name: 'shouldUpload',
            message: expect.any(String),
            default: true,
          }),
        ]);
      });
    });

    describe('tracking', () => {
      it('should track command usage', async () => {
        (promptUser as MockedFunction<typeof promptUser>).mockResolvedValue({
          default: GET_STARTED_OPTIONS.APP,
        });

        await getStartedCommand.handler(mockArgs);

        expect(trackCommandUsage).toHaveBeenCalledWith(
          'get-started',
          expect.objectContaining({ successful: false }),
          mockArgs.derivedAccountId
        );
      });
    });

    describe('MCP promotion nudge', () => {
      const mockedShowMcpPromotionNudge = vi.mocked(showMcpPromotionNudge);
      const mockedHandleProjectUpload = vi.mocked(handleProjectUpload);
      const mockedFetchPublicAppsForPortal = vi.mocked(
        fetchPublicAppsForPortal
      );

      it('should show MCP promotion nudge after successful app upload', async () => {
        const savedBrowser = process.env.BROWSER;
        process.env.BROWSER = 'none';

        (promptUser as MockedFunction<typeof promptUser>)
          .mockResolvedValueOnce({ default: GET_STARTED_OPTIONS.APP })
          .mockResolvedValueOnce({ shouldUpload: true });

        mockedHandleProjectUpload.mockResolvedValueOnce({
          result: { isAutoDeployEnabled: false },
          uploadError: null,
        });
        mockedFetchPublicAppsForPortal.mockResolvedValueOnce({
          data: { results: [{ id: 1, createdAt: Date.now() }] },
        } as Awaited<ReturnType<typeof fetchPublicAppsForPortal>>);

        await getStartedCommand.handler(mockArgs);

        expect(mockedShowMcpPromotionNudge).toHaveBeenCalledWith('get-started');

        process.env.BROWSER = savedBrowser;
      });

      it('should not show MCP promotion nudge for CMS flow', async () => {
        (promptUser as MockedFunction<typeof promptUser>).mockResolvedValue({
          default: GET_STARTED_OPTIONS.CMS,
        });

        await getStartedCommand.handler(mockArgs);

        expect(mockedShowMcpPromotionNudge).not.toHaveBeenCalled();
      });
    });

    describe('sensitive account', () => {
      const mockedConfirmSensitiveAccountOperation = vi.mocked(
        confirmSensitiveAccountOperation
      );
      const mockedHandleProjectUpload = vi.mocked(handleProjectUpload);
      const mockedFetchPublicAppsForPortal = vi.mocked(
        fetchPublicAppsForPortal
      );
      const declined = new PromptExitError(
        lib.sensitiveAccount.cancelled,
        EXIT_CODES.SUCCESS
      );
      let originalBrowser: string | undefined;

      beforeEach(() => {
        originalBrowser = process.env.BROWSER;
        process.env.BROWSER = 'none';
        (promptUser as MockedFunction<typeof promptUser>).mockReset();
        (getProjectConfig as MockedFunction<typeof getProjectConfig>)
          .mockReset()
          .mockImplementationOnce(() => {
            throw new Error('Not in a project');
          })
          .mockReturnValue({
            projectConfig: {
              name: 'test-project',
              srcDir: 'src',
              platformVersion: '2026.03',
            },
            projectDir: '/path/to/project',
          });
        mockedConfirmSensitiveAccountOperation.mockResolvedValue(undefined);
        mockedHandleProjectUpload.mockResolvedValue({
          result: { isAutoDeployEnabled: false },
          uploadError: null,
        });
        mockedFetchPublicAppsForPortal.mockResolvedValue({
          data: { results: [{ id: 1, createdAt: Date.now() }] },
        } as Awaited<ReturnType<typeof fetchPublicAppsForPortal>>);
        (
          getGetStartedFlow as MockedFunction<typeof getGetStartedFlow>
        ).mockImplementation(() => null);
        (
          renderInteractive as MockedFunction<typeof renderInteractive>
        ).mockResolvedValue(undefined);
      });

      afterEach(() => {
        if (originalBrowser === undefined) {
          Reflect.deleteProperty(process.env, 'BROWSER');
        } else {
          process.env.BROWSER = originalBrowser;
        }
        (promptUser as MockedFunction<typeof promptUser>).mockReset();
        (
          getProjectConfig as MockedFunction<typeof getProjectConfig>
        ).mockReset();
        mockedConfirmSensitiveAccountOperation.mockReset();
      });

      it('should confirm before uploading the new project', async () => {
        (promptUser as MockedFunction<typeof promptUser>)
          .mockResolvedValueOnce({ default: GET_STARTED_OPTIONS.APP })
          .mockResolvedValueOnce({ shouldUpload: true });

        await getStartedCommand.handler(mockArgs);

        expect(mockedConfirmSensitiveAccountOperation).toHaveBeenCalledWith({
          accountId: mockArgs.derivedAccountId,
          operation: lib.sensitiveAccount.operations.projectUploadAndDeploy,
        });
        expect(
          mockedConfirmSensitiveAccountOperation.mock.invocationCallOrder[0]
        ).toBeLessThan(mockedHandleProjectUpload.mock.invocationCallOrder[0]);
      });

      it('should not upload when the confirmation is declined', async () => {
        (promptUser as MockedFunction<typeof promptUser>)
          .mockResolvedValueOnce({ default: GET_STARTED_OPTIONS.APP })
          .mockResolvedValueOnce({ shouldUpload: true });
        mockedConfirmSensitiveAccountOperation.mockRejectedValue(declined);

        await getStartedCommand.handler(mockArgs);

        expect(mockedHandleProjectUpload).not.toHaveBeenCalled();
        expect(process.exit).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
      });

      it('should not ask when the user chooses not to upload', async () => {
        (promptUser as MockedFunction<typeof promptUser>)
          .mockResolvedValueOnce({ default: GET_STARTED_OPTIONS.APP })
          .mockResolvedValueOnce({ shouldUpload: false });

        await getStartedCommand.handler(mockArgs);

        expect(mockedConfirmSensitiveAccountOperation).not.toHaveBeenCalled();
        expect(mockedHandleProjectUpload).not.toHaveBeenCalled();
      });

      it('should confirm before the v2 flow starts', async () => {
        await getStartedCommand.handler({ ...mockArgs, v2: true });

        expect(mockedConfirmSensitiveAccountOperation).toHaveBeenCalledWith({
          accountId: mockArgs.derivedAccountId,
          operation: lib.sensitiveAccount.operations.projectUploadAndDeploy,
        });
        expect(
          mockedConfirmSensitiveAccountOperation.mock.invocationCallOrder[0]
        ).toBeLessThan(
          (renderInteractive as MockedFunction<typeof renderInteractive>).mock
            .invocationCallOrder[0]
        );
      });

      it('should not start the v2 flow when the confirmation is declined', async () => {
        mockedConfirmSensitiveAccountOperation.mockRejectedValue(declined);

        await getStartedCommand.handler({ ...mockArgs, v2: true });

        expect(renderInteractive).not.toHaveBeenCalled();
        expect(process.exit).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
      });
    });

    describe('link promotion', () => {
      const mockedLogLinkHintForNewProject = vi.mocked(
        logLinkHintForNewProject
      );
      const mockedHandleProjectUpload = vi.mocked(handleProjectUpload);
      const mockedFetchPublicAppsForPortal = vi.mocked(
        fetchPublicAppsForPortal
      );

      let originalBrowser: string | undefined;

      beforeEach(() => {
        originalBrowser = process.env.BROWSER;
        vi.mocked(promptUser).mockReset();
        mockedHandleProjectUpload.mockReset();
        mockedFetchPublicAppsForPortal.mockReset();
        vi.mocked(getProjectConfig)
          .mockReset()
          .mockImplementationOnce(() => {
            throw new Error('Not in a project');
          })
          .mockReturnValue({
            projectConfig: {
              name: 'test-project',
              srcDir: 'src',
              platformVersion: '2026.03',
            },
            projectDir: '/path/to/project',
          });
      });

      afterEach(() => {
        if (originalBrowser === undefined) {
          Reflect.deleteProperty(process.env, 'BROWSER');
          return;
        }
        process.env.BROWSER = originalBrowser;
      });

      it('should log the link hint for the new project directory when the user skips the upload', async () => {
        (promptUser as MockedFunction<typeof promptUser>)
          .mockResolvedValueOnce({ default: GET_STARTED_OPTIONS.APP })
          .mockResolvedValueOnce({ shouldUpload: false });

        await getStartedCommand.handler(mockArgs);

        expect(mockedLogLinkHintForNewProject).toHaveBeenCalledWith(
          expect.stringContaining('test-destination')
        );
      });

      it('should log the link hint for the new project directory after a successful upload', async () => {
        process.env.BROWSER = 'none';

        (promptUser as MockedFunction<typeof promptUser>)
          .mockResolvedValueOnce({ default: GET_STARTED_OPTIONS.APP })
          .mockResolvedValueOnce({ shouldUpload: true });
        mockedHandleProjectUpload.mockResolvedValueOnce({
          result: { isAutoDeployEnabled: false },
          uploadError: null,
        });
        mockedFetchPublicAppsForPortal.mockResolvedValueOnce({
          data: { results: [{ id: 1, createdAt: Date.now() }] },
        } as Awaited<ReturnType<typeof fetchPublicAppsForPortal>>);

        await getStartedCommand.handler(mockArgs);

        expect(mockedLogLinkHintForNewProject).toHaveBeenCalledTimes(1);
        expect(mockedLogLinkHintForNewProject).toHaveBeenCalledWith(
          expect.stringContaining('test-destination')
        );
      });

      it('should not log the link hint for the CMS flow', async () => {
        (promptUser as MockedFunction<typeof promptUser>).mockResolvedValueOnce(
          {
            default: GET_STARTED_OPTIONS.CMS,
          }
        );

        await getStartedCommand.handler(mockArgs);

        expect(mockedLogLinkHintForNewProject).not.toHaveBeenCalled();
      });
    });
  });
});
