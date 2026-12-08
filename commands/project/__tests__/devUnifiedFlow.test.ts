import path from 'path';
import { ArgumentsCamelCase } from 'yargs';
import { HUBSPOT_ACCOUNT_TYPES } from '@hubspot/local-dev-lib/constants/config';
import { translateForLocalDev } from '@hubspot/project-parsing-lib/translate';
import {
  getAllConfigAccounts,
  getConfigAccountById,
  getConfigAccountEnvironment,
  getConfigAccountIfExists,
} from '@hubspot/local-dev-lib/config';
import { getValidEnv } from '@hubspot/local-dev-lib/environment';
import {
  getServerPortByInstanceId,
  startPortManagerServer,
} from '@hubspot/local-dev-lib/portManager';
import { ProjectDevArgs } from '../../../types/Yargs.js';
import { LOCAL_DEV_DEFAULT_PORT } from '../../../lib/constants.js';
import { ProjectConfig } from '../../../types/Projects.js';
import { logError } from '../../../lib/errorHandlers/index.js';
import { ensureProjectExists } from '../../../lib/projects/ensureProjectExists.js';
import {
  createInitialBuildForNewProject,
  createNewProjectForLocalDev,
} from '../../../lib/projects/localDev/helpers/project.js';
import {
  useExistingDevTestAccount,
  createDeveloperTestAccountForLocalDev,
  createSandboxForLocalDev,
  selectAccountTypePrompt,
} from '../../../lib/projects/localDev/helpers/account.js';
import {
  selectDeveloperTestTargetAccountPrompt,
  selectSandboxTargetAccountPrompt,
  confirmLinkExistingDeveloperTestAccountPrompt,
} from '../../../lib/prompts/projectDevTargetAccountPrompt.js';
import {
  addAccountToLinkedSettings,
  isDirectoryLinked,
} from '../../../lib/link/linkUtils.js';
import SpinniesManager from '../../../lib/ui/SpinniesManager.js';
import LocalDevProcess from '../../../lib/projects/localDev/LocalDevProcess.js';
import LocalDevWatcher from '../../../lib/projects/localDev/LocalDevWatcher.js';
import LocalDevWebsocketServer from '../../../lib/projects/localDev/LocalDevWebsocketServer.js';
import { handleExit, handleKeypress } from '../../../lib/process.js';
import {
  isTestAccountOrSandbox,
  isUnifiedAccount,
} from '../../../lib/accountTypes.js';
import { logUiLine } from '../../../lib/ui/index.js';
import { uiLogger } from '../../../lib/ui/logger.js';
import { commands, lib } from '../../../lang/en.js';
import { PromptExitError } from '../../../lib/errors/PromptExitError.js';
import { EXIT_CODES } from '../../../lib/enums/exitCodes.js';
import { confirmSensitiveAccountOperation } from '../../../lib/sensitiveAccount.js';
import { unifiedProjectDevFlow } from '../dev/unifiedFlow.js';
import { ENVIRONMENTS } from '@hubspot/local-dev-lib/constants/environments';
import { Mock, vi, Mocked } from 'vitest';

// Mock @hubspot/ui-extensions-dev-server
vi.mock('@hubspot/ui-extensions-dev-server', () => ({
  DevModeInterface: {
    setup: vi.fn().mockResolvedValue(undefined),
    start: vi.fn().mockResolvedValue(undefined),
    fileChange: vi.fn().mockResolvedValue(undefined),
    cleanup: vi.fn().mockResolvedValue(undefined),
  },
}));

// Mock all dependencies
vi.mock('@hubspot/project-parsing-lib/translate');
vi.mock('@hubspot/local-dev-lib/config');
vi.mock('@hubspot/local-dev-lib/environment');
vi.mock('@hubspot/local-dev-lib/portManager');
vi.mock('../../../lib/errorHandlers');
vi.mock('../../../lib/projects/ensureProjectExists');
vi.mock('../../../lib/projects/localDev/helpers/project');
vi.mock('../../../lib/projects/localDev/helpers/account');
vi.mock('../../../lib/prompts/projectDevTargetAccountPrompt');
vi.mock('../../../lib/ui/SpinniesManager');
vi.mock('../../../lib/projects/localDev/LocalDevProcess');
vi.mock('../../../lib/projects/localDev/LocalDevWatcher');
vi.mock('../../../lib/projects/localDev/LocalDevWebsocketServer');
vi.mock('../../../lib/process');
vi.mock('../../../lib/sensitiveAccount.js');
vi.mock('../../../lib/accountTypes');
vi.mock('../../../lib/ui');
vi.mock('@hubspot/local-dev-lib/config/hsSettings');
vi.mock('../../../lib/link/linkUtils');

describe('unifiedProjectDevFlow', () => {
  const mockArgs: ArgumentsCamelCase<ProjectDevArgs> = {
    profile: 'test-profile',
    d: false,
    debug: false,
    derivedAccountId: 123,
    userProvidedAccount: undefined,
    testingAccount: undefined,
    projectAccount: undefined,
    addUsageMetadata: vi.fn(),
    exit: vi.fn(),
    _: [],
    $0: 'hs',
  };

  const mockProjectConfig: ProjectConfig = {
    name: 'test-project',
    srcDir: 'src',
    platformVersion: '1.0.0',
  };

  const mockProjectDir = '/test/project.js';
  const mockTargetProjectAccountId = 123;
  const mockProvidedTargetTestingAccountId = 456;

  // const mockProfileConfig: HsProfileFile = {
  //   accountId: 789,
  // };

  const mockAccountConfig = {
    accountId: 123,
    name: 'test-account',
    accountType: HUBSPOT_ACCOUNT_TYPES.STANDARD,
    env: ENVIRONMENTS.PROD,
  };

  const mockProject = {
    id: 1,
    name: 'test-project',
    deployedBuild: {
      buildId: 123,
      status: 'SUCCESS',
    },
    sourceIntegration: null,
  };

  const mockProjectNodes = {
    component1: {
      uid: 'component1',
      componentType: 'APP',
      localDev: {
        componentRoot: '/test/path',
        componentConfigPath: '/test/path/config.json',
        configUpdatedSinceLastUpload: false,
      },
    },
  };

  const mockLocalDevProcess: Mocked<Partial<LocalDevProcess>> = {
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
  };

  const mockLocalDevWatcher: Mocked<Partial<LocalDevWatcher>> = {
    start: vi.fn(),
    stop: vi.fn().mockResolvedValue(undefined),
  };

  const mockWebsocketServer: Mocked<Partial<LocalDevWebsocketServer>> = {
    start: vi.fn().mockResolvedValue(undefined),
    shutdown: vi.fn().mockResolvedValue(undefined),
  };

  beforeEach(() => {
    // Reset exit mock
    (mockArgs.exit as ReturnType<typeof vi.fn>).mockReset();
    (mockArgs.exit as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    // Setup default mocks
    (getValidEnv as Mock).mockReturnValue(ENVIRONMENTS.PROD);
    (translateForLocalDev as Mock).mockResolvedValue({
      intermediateRepresentation: {
        intermediateNodesIndexedByUid: mockProjectNodes,
        profileData: undefined,
      },
      skippedHsMetaFiles: [],
    });
    (getConfigAccountById as Mock).mockReturnValue(mockAccountConfig);
    (getConfigAccountEnvironment as Mock).mockReturnValue(ENVIRONMENTS.PROD);
    (getAllConfigAccounts as Mock).mockReturnValue([mockAccountConfig]);
    (isUnifiedAccount as Mock).mockResolvedValue(true);
    (isTestAccountOrSandbox as Mock).mockReturnValue(false);
    (ensureProjectExists as Mock).mockResolvedValue({
      projectExists: true,
      project: mockProject,
    });
    (SpinniesManager.init as Mock).mockImplementation(() => {});
    (confirmSensitiveAccountOperation as Mock).mockResolvedValue(undefined);
    (LocalDevProcess as Mock).mockImplementation(function () {
      return mockLocalDevProcess;
    });
    (LocalDevWatcher as Mock).mockImplementation(function () {
      return mockLocalDevWatcher;
    });
    (LocalDevWebsocketServer as Mock).mockImplementation(function () {
      return mockWebsocketServer;
    });
    (handleKeypress as Mock).mockImplementation(() => {});
    (handleExit as Mock).mockImplementation(() => {});
    (uiLogger.debug as Mock).mockImplementation(() => {});
    (uiLogger.error as Mock).mockImplementation(() => {});
    (uiLogger.log as Mock).mockImplementation(() => {});
    (logUiLine as Mock).mockImplementation(() => {});
    (getServerPortByInstanceId as Mock).mockRejectedValue(
      new Error('No server running')
    );
  });

  describe('sensitive account', () => {
    const flowArgs = {
      args: mockArgs,
      targetProjectAccountId: mockTargetProjectAccountId,
      providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
      projectConfig: mockProjectConfig,
      projectDir: mockProjectDir,
    };

    it('should confirm on the project account before checking whether the project exists', async () => {
      await unifiedProjectDevFlow(flowArgs);

      expect(confirmSensitiveAccountOperation).toHaveBeenCalledWith({
        accountId: mockTargetProjectAccountId,
        operation: lib.sensitiveAccount.operations.projectDev,
      });
      expect(
        (confirmSensitiveAccountOperation as Mock).mock.invocationCallOrder[0]
      ).toBeLessThan((ensureProjectExists as Mock).mock.invocationCallOrder[0]);
    });

    it('should only confirm on the project account when the testing account is a different account', async () => {
      await unifiedProjectDevFlow(flowArgs);

      expect(confirmSensitiveAccountOperation).toHaveBeenCalledTimes(1);
      expect(confirmSensitiveAccountOperation).toHaveBeenCalledWith({
        accountId: mockTargetProjectAccountId,
        operation: lib.sensitiveAccount.operations.projectDev,
      });
    });

    it('should confirm after the testing account is selected', async () => {
      (selectAccountTypePrompt as Mock).mockResolvedValue(
        HUBSPOT_ACCOUNT_TYPES.DEVELOPMENT_SANDBOX
      );
      (selectSandboxTargetAccountPrompt as Mock).mockResolvedValue({
        targetAccountId: mockProvidedTargetTestingAccountId,
        createNestedAccount: false,
      });

      await unifiedProjectDevFlow({
        ...flowArgs,
        providedTargetTestingAccountId: undefined,
      });

      expect(
        (selectSandboxTargetAccountPrompt as Mock).mock.invocationCallOrder[0]
      ).toBeLessThan(
        (confirmSensitiveAccountOperation as Mock).mock.invocationCallOrder[0]
      );
      expect(confirmSensitiveAccountOperation).toHaveBeenCalledTimes(1);
    });

    it('should confirm once before creating a developer test account under the project account', async () => {
      (selectAccountTypePrompt as Mock).mockResolvedValue(
        HUBSPOT_ACCOUNT_TYPES.DEVELOPER_TEST
      );
      (selectDeveloperTestTargetAccountPrompt as Mock).mockResolvedValue({
        createNestedAccount: true,
      });
      (createDeveloperTestAccountForLocalDev as Mock).mockResolvedValue(999);

      await unifiedProjectDevFlow({
        ...flowArgs,
        providedTargetTestingAccountId: undefined,
      });

      expect(confirmSensitiveAccountOperation).toHaveBeenCalledTimes(1);
      expect(
        (confirmSensitiveAccountOperation as Mock).mock.invocationCallOrder[0]
      ).toBeLessThan(
        (createDeveloperTestAccountForLocalDev as Mock).mock
          .invocationCallOrder[0]
      );
    });

    it('should confirm once before creating a sandbox under the project account', async () => {
      (selectAccountTypePrompt as Mock).mockResolvedValue(
        HUBSPOT_ACCOUNT_TYPES.DEVELOPMENT_SANDBOX
      );
      (selectSandboxTargetAccountPrompt as Mock).mockResolvedValue({
        createNestedAccount: true,
      });
      (createSandboxForLocalDev as Mock).mockResolvedValue(888);

      await unifiedProjectDevFlow({
        ...flowArgs,
        providedTargetTestingAccountId: undefined,
      });

      expect(confirmSensitiveAccountOperation).toHaveBeenCalledTimes(1);
      expect(
        (confirmSensitiveAccountOperation as Mock).mock.invocationCallOrder[0]
      ).toBeLessThan(
        (createSandboxForLocalDev as Mock).mock.invocationCallOrder[0]
      );
    });

    it('should not create a developer test account when the confirmation is declined', async () => {
      (selectAccountTypePrompt as Mock).mockResolvedValue(
        HUBSPOT_ACCOUNT_TYPES.DEVELOPER_TEST
      );
      (selectDeveloperTestTargetAccountPrompt as Mock).mockResolvedValue({
        createNestedAccount: true,
      });
      (confirmSensitiveAccountOperation as Mock).mockRejectedValue(
        new PromptExitError(lib.sensitiveAccount.cancelled, EXIT_CODES.SUCCESS)
      );

      await expect(
        unifiedProjectDevFlow({
          ...flowArgs,
          providedTargetTestingAccountId: undefined,
        })
      ).rejects.toBeInstanceOf(PromptExitError);
      expect(createDeveloperTestAccountForLocalDev).not.toHaveBeenCalled();
    });

    it('should not create a sandbox when the confirmation is declined', async () => {
      (selectAccountTypePrompt as Mock).mockResolvedValue(
        HUBSPOT_ACCOUNT_TYPES.DEVELOPMENT_SANDBOX
      );
      (selectSandboxTargetAccountPrompt as Mock).mockResolvedValue({
        createNestedAccount: true,
      });
      (confirmSensitiveAccountOperation as Mock).mockRejectedValue(
        new PromptExitError(lib.sensitiveAccount.cancelled, EXIT_CODES.SUCCESS)
      );

      await expect(
        unifiedProjectDevFlow({
          ...flowArgs,
          providedTargetTestingAccountId: undefined,
        })
      ).rejects.toBeInstanceOf(PromptExitError);
      expect(createSandboxForLocalDev).not.toHaveBeenCalled();
    });

    it('should not check the project or start local development when the confirmation is declined', async () => {
      (confirmSensitiveAccountOperation as Mock).mockRejectedValue(
        new PromptExitError(lib.sensitiveAccount.cancelled, EXIT_CODES.SUCCESS)
      );

      await expect(unifiedProjectDevFlow(flowArgs)).rejects.toBeInstanceOf(
        PromptExitError
      );
      expect(ensureProjectExists).not.toHaveBeenCalled();
      expect(LocalDevProcess).not.toHaveBeenCalled();
    });
  });

  describe('successful flow', () => {
    it('should complete successfully with existing project and provided testing account', async () => {
      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(translateForLocalDev).toHaveBeenCalledWith(
        {
          projectSourceDir: path.join(mockProjectDir, mockProjectConfig.srcDir),
          platformVersion: mockProjectConfig.platformVersion,
          accountId: mockTargetProjectAccountId,
        },
        { profile: mockArgs.profile }
      );

      expect(mockLocalDevProcess.start).toHaveBeenCalled();
      expect(mockLocalDevWatcher.start).toHaveBeenCalled();
      expect(mockWebsocketServer.start).toHaveBeenCalled();
    });

    // TODO: Restore test once we've switched back to using profile account for testing
    // it('should complete successfully with profile config', async () => {
    //   await unifiedProjectDevFlow({
    //     args: mockArgs,
    //     targetProjectAccountId: mockTargetProjectAccountId,
    //     projectConfig: mockProjectConfig,
    //     projectDir: mockProjectDir,
    //     profileConfig: mockProfileConfig,
    //   });

    //   expect(LocalDevProcess).toHaveBeenCalledWith(
    //     expect.objectContaining({

    //       targetTestingAccountId: mockProfileConfig.accountId,
    //     })
    //   );
    // });

    it('should use target project account as testing account when it is a test account', async () => {
      (isTestAccountOrSandbox as Mock).mockReturnValue(true);

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(LocalDevProcess).toHaveBeenCalledWith(
        expect.objectContaining({
          targetTestingAccountId: mockTargetProjectAccountId,
        })
      );
    });
  });

  describe('error handling', () => {
    it('should exit with error code when translation fails', async () => {
      const translationError = new Error('Translation failed');
      (translateForLocalDev as Mock).mockRejectedValue(translationError);

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(logError).toHaveBeenCalledWith(translationError);
      expect(mockArgs.exit).toHaveBeenCalledWith(1);
    });

    it('should exit with success when no runnable components found', async () => {
      (translateForLocalDev as Mock).mockResolvedValue({
        intermediateRepresentation: {
          intermediateNodesIndexedByUid: {},
          profileData: undefined,
        },
        skippedHsMetaFiles: [],
      });

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(uiLogger.error).toHaveBeenCalledWith(
        commands.project.dev.errors.noRunnableComponents
      );
      expect(mockArgs.exit).toHaveBeenCalledWith(0);
    });

    it('should exit with error when account config not found', async () => {
      (getConfigAccountById as Mock).mockReturnValue(null);

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(uiLogger.error).toHaveBeenCalledWith(
        commands.project.dev.errors.noAccount(mockTargetProjectAccountId)
      );
      expect(mockArgs.exit).toHaveBeenCalledWith(1);
    });

    it('should exit with error when account is not combined and no profile', async () => {
      (isUnifiedAccount as Mock).mockResolvedValue(false);

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(uiLogger.error).toHaveBeenCalledWith(
        commands.project.dev.errors.accountNotCombined
      );
      expect(mockArgs.exit).toHaveBeenCalledWith(1);
    });
  });

  describe('account type selection and prompting', () => {
    beforeEach(() => {
      // Reset to require prompting
      (isTestAccountOrSandbox as Mock).mockReturnValue(false);
    });

    it('should prompt for account type when no testing account provided', async () => {
      (selectAccountTypePrompt as Mock).mockResolvedValue(
        HUBSPOT_ACCOUNT_TYPES.DEVELOPER_TEST
      );
      (selectDeveloperTestTargetAccountPrompt as Mock).mockResolvedValue({
        targetAccountId: 456,
      });

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(selectAccountTypePrompt).toHaveBeenCalledWith(mockAccountConfig);
      expect(selectDeveloperTestTargetAccountPrompt).toHaveBeenCalled();
    });

    it('should handle developer test account creation', async () => {
      (selectAccountTypePrompt as Mock).mockResolvedValue(
        HUBSPOT_ACCOUNT_TYPES.DEVELOPER_TEST
      );
      (selectDeveloperTestTargetAccountPrompt as Mock).mockResolvedValue({
        createNestedAccount: true,
      });
      (createDeveloperTestAccountForLocalDev as Mock).mockResolvedValue(999);

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(createDeveloperTestAccountForLocalDev).toHaveBeenCalledWith(
        mockTargetProjectAccountId,
        mockAccountConfig,
        ENVIRONMENTS.PROD,
        true
      );
      expect(LocalDevProcess).toHaveBeenCalledWith(
        expect.objectContaining({
          targetTestingAccountId: 999,
        })
      );
    });

    it('should handle existing developer test account not in config', async () => {
      const notInConfigAccount = { accountId: 777, name: 'external-account' };
      (selectAccountTypePrompt as Mock).mockResolvedValue(
        HUBSPOT_ACCOUNT_TYPES.DEVELOPER_TEST
      );
      (selectDeveloperTestTargetAccountPrompt as Mock).mockResolvedValue({
        notInConfigAccount,
      });

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(useExistingDevTestAccount).toHaveBeenCalledWith(
        ENVIRONMENTS.PROD,
        notInConfigAccount
      );
    });

    it('should prompt to link instead of re-authenticating when account is globally authed but not linked', async () => {
      const notInConfigAccount = {
        id: 777,
        accountName: 'my-test-account',
        testPortalId: 777,
        parentPortalId: 123,
        createdAt: '',
        updatedAt: '',
        status: 'ACTIVE',
      };

      vi.mocked(isDirectoryLinked).mockReturnValue(true);
      (getConfigAccountIfExists as Mock).mockReturnValue({
        accountId: 777,
        name: 'my-test-account',
      });
      (selectAccountTypePrompt as Mock).mockResolvedValue(
        HUBSPOT_ACCOUNT_TYPES.DEVELOPER_TEST
      );
      (selectDeveloperTestTargetAccountPrompt as Mock).mockResolvedValue({
        targetAccountId: 777,
        notInConfigAccount,
      });
      (confirmLinkExistingDeveloperTestAccountPrompt as Mock).mockResolvedValue(
        true
      );

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(
        confirmLinkExistingDeveloperTestAccountPrompt
      ).toHaveBeenCalledWith('my-test-account');
      expect(addAccountToLinkedSettings).toHaveBeenCalledWith(777);
      expect(useExistingDevTestAccount).not.toHaveBeenCalled();
    });

    it('should exit when user declines to link a globally authed account', async () => {
      const notInConfigAccount = {
        id: 777,
        accountName: 'my-test-account',
        testPortalId: 777,
        parentPortalId: 123,
        createdAt: '',
        updatedAt: '',
        status: 'ACTIVE',
      };

      vi.mocked(isDirectoryLinked).mockReturnValue(true);
      (getConfigAccountIfExists as Mock).mockReturnValue({
        accountId: 777,
        name: 'my-test-account',
      });
      (selectAccountTypePrompt as Mock).mockResolvedValue(
        HUBSPOT_ACCOUNT_TYPES.DEVELOPER_TEST
      );
      (selectDeveloperTestTargetAccountPrompt as Mock).mockResolvedValue({
        targetAccountId: 777,
        notInConfigAccount,
      });
      (confirmLinkExistingDeveloperTestAccountPrompt as Mock).mockResolvedValue(
        false
      );

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(mockArgs.exit).toHaveBeenCalledWith(0);
      expect(addAccountToLinkedSettings).not.toHaveBeenCalled();
      expect(useExistingDevTestAccount).not.toHaveBeenCalled();
    });

    it('should handle sandbox account selection', async () => {
      (selectAccountTypePrompt as Mock).mockResolvedValue(
        HUBSPOT_ACCOUNT_TYPES.DEVELOPMENT_SANDBOX
      );
      (selectSandboxTargetAccountPrompt as Mock).mockResolvedValue({
        targetAccountId: 888,
      });

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(selectSandboxTargetAccountPrompt).toHaveBeenCalled();
      expect(LocalDevProcess).toHaveBeenCalledWith(
        expect.objectContaining({
          targetTestingAccountId: 888,
        })
      );
    });
  });

  describe('project creation', () => {
    it('should create new project when project does not exist', async () => {
      (ensureProjectExists as Mock).mockResolvedValue({
        projectExists: false,
        project: null,
      });
      (createNewProjectForLocalDev as Mock).mockResolvedValue(mockProject);
      (createInitialBuildForNewProject as Mock).mockResolvedValue({
        buildId: 456,
      });

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(createNewProjectForLocalDev).toHaveBeenCalledWith(
        mockProjectConfig,
        mockTargetProjectAccountId,
        false,
        false,
        mockArgs.exit
      );
      expect(createInitialBuildForNewProject).toHaveBeenCalledWith(
        mockProjectConfig,
        mockProjectDir,
        mockTargetProjectAccountId,
        mockArgs.exit,
        true,
        mockArgs.profile
      );
    });

    it('should use existing project and build when project exists', async () => {
      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(createNewProjectForLocalDev).not.toHaveBeenCalled();
      expect(LocalDevProcess).toHaveBeenCalledWith(
        expect.objectContaining({
          projectData: mockProject,
        })
      );
    });
  });

  describe('local dev process setup', () => {
    it('should initialize LocalDevProcess with correct parameters', async () => {
      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(LocalDevProcess).toHaveBeenCalledWith({
        initialProjectNodes: mockProjectNodes,
        initialProjectProfileData: undefined,
        debug: mockArgs.debug,
        profile: mockArgs.profile,
        targetProjectAccountId: mockTargetProjectAccountId,
        targetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
        projectData: mockProject,
        env: ENVIRONMENTS.PROD,
        actions: { exit: mockArgs.exit },
        autoUploadEnabled: false,
      });
    });

    it('should pass the autoUpload flag to LocalDevProcess', async () => {
      await unifiedProjectDevFlow({
        args: { ...mockArgs, autoUpload: true },
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(LocalDevProcess).toHaveBeenCalledWith(
        expect.objectContaining({ autoUploadEnabled: true })
      );
    });

    it('should error if --auto-upload is used when auto-deploy is disabled', async () => {
      (ensureProjectExists as Mock).mockResolvedValue({
        projectExists: true,
        project: {
          ...mockProject,
          deployedBuild: {
            ...mockProject.deployedBuild,
            isAutoDeployEnabled: false,
          },
        },
      });

      await unifiedProjectDevFlow({
        args: { ...mockArgs, autoUpload: true },
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(uiLogger.error).toHaveBeenCalledWith(
        commands.project.dev.errors.autoUploadRequiresAutoDeploy
      );
      expect(mockArgs.exit).toHaveBeenCalledWith(1);
      expect(LocalDevProcess).not.toHaveBeenCalled();
    });

    it('should set up keypress and exit handlers', async () => {
      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(handleKeypress).toHaveBeenCalledWith(expect.any(Function));
      expect(handleExit).toHaveBeenCalledWith(expect.any(Function));
    });

    it('should start all required services', async () => {
      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(mockLocalDevProcess.start).toHaveBeenCalled();
      expect(mockLocalDevWatcher.start).toHaveBeenCalled();
      expect(mockWebsocketServer.start).toHaveBeenCalled();
    });
  });

  describe('UI messaging', () => {
    beforeEach(() => {
      (isTestAccountOrSandbox as Mock).mockReturnValue(false);
    });

    it('should log info message when default account is a sandbox or test account', async () => {
      (isTestAccountOrSandbox as Mock).mockReturnValue(true);

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(uiLogger.log).toHaveBeenCalledWith(
        commands.project.dev.logs.defaultSandboxOrDevTestTestingAccountExplanation(
          mockTargetProjectAccountId
        )
      );
    });

    it('should log info message when testingAccount flag is provided', async () => {
      const providedTestingAccountId = 999;

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: providedTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(uiLogger.log).toHaveBeenCalledWith(
        commands.project.dev.logs.testingAccountFlagExplanation(
          providedTestingAccountId
        )
      );
    });
  });

  describe('port manager', () => {
    it('should pass custom port to startPortManagerServer', async () => {
      await unifiedProjectDevFlow({
        args: { ...mockArgs, port: 9090 },
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(startPortManagerServer).toHaveBeenCalledWith(9090);
    });

    it('should pass the default port to startPortManagerServer when --port is not specified', async () => {
      await unifiedProjectDevFlow({
        args: { ...mockArgs, port: LOCAL_DEV_DEFAULT_PORT },
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(startPortManagerServer).toHaveBeenCalledWith(
        LOCAL_DEV_DEFAULT_PORT
      );
    });
  });

  describe('isLocalDevRunning', () => {
    it('should exit with error when local dev is already running', async () => {
      (getServerPortByInstanceId as Mock).mockResolvedValue(3000);

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(uiLogger.error).toHaveBeenCalledWith(
        commands.project.dev.errors.localDevAlreadyRunning
      );
      expect(mockArgs.exit).toHaveBeenCalledWith(1);
    });

    it('should continue when local dev is not running', async () => {
      (getServerPortByInstanceId as Mock).mockRejectedValue(
        new Error('No server running')
      );

      await unifiedProjectDevFlow({
        args: mockArgs,
        targetProjectAccountId: mockTargetProjectAccountId,
        providedTargetTestingAccountId: mockProvidedTargetTestingAccountId,
        projectConfig: mockProjectConfig,
        projectDir: mockProjectDir,
      });

      expect(mockLocalDevProcess.start).toHaveBeenCalled();
    });
  });
});
