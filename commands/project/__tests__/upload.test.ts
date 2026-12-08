import yargs, { Argv, ArgumentsCamelCase } from 'yargs';
import {
  addAccountOptions,
  addConfigOptions,
  addUseEnvironmentOptions,
  addJSONOutputOptions,
} from '../../../lib/commonOpts.js';
import * as configUtils from '@hubspot/local-dev-lib/config';
import * as errorsLib from '@hubspot/local-dev-lib/errors/index';
import { uiLogger } from '../../../lib/ui/logger.js';
import * as platformVersionLib from '@hubspot/project-parsing-lib/projects';
import { PLATFORM_VERSIONS } from '@hubspot/project-parsing-lib/constants';
import * as usageTrackingLib from '../../../lib/usageTracking.js';
import * as projectConfigLib from '../../../lib/projects/config.js';
import * as projectProfilesLib from '../../../lib/projects/projectProfiles.js';
import * as projectProfilePromptLib from '../../../lib/prompts/projectProfilePrompt.js';
import * as pollProjectLib from '../../../lib/projects/pollProjectBuildAndDeploy.js';
import * as uploadLib from '../../../lib/projects/upload.js';
import * as previewLib from '../../../lib/projects/preview.js';
import * as uiLib from '../../../lib/projects/ui.js';
import * as errorHandlers from '../../../lib/errorHandlers/index.js';
import { showMcpPromotionNudge } from '../../../lib/mcp/promotion.js';
import { logLinkHintBeforeProjectCommand } from '../../../lib/link/linkUtils.js';
import { EXIT_CODES } from '../../../lib/enums/exitCodes.js';
import { PROJECT_ERROR_TYPES } from '../../../lib/constants.js';
import { commands, lib } from '../../../lang/en.js';
import ProjectValidationError from '../../../lib/errors/ProjectValidationError.js';
import { PromptExitError } from '../../../lib/errors/PromptExitError.js';
import { confirmSensitiveAccountOperation } from '../../../lib/sensitiveAccount.js';
import projectUploadCommand, { ProjectUploadArgs } from '../upload.js';

vi.mock('../../../lib/commonOpts');
vi.mock('@hubspot/local-dev-lib/config');
vi.mock('@hubspot/local-dev-lib/errors/index');
vi.mock('@hubspot/project-parsing-lib/projects');
vi.mock('../../../lib/projects/config.js');
vi.mock('../../../lib/projects/projectProfiles.js');
vi.mock('../../../lib/prompts/projectProfilePrompt.js');
vi.mock('../../../lib/projects/pollProjectBuildAndDeploy.js');
vi.mock('../../../lib/projects/upload.js');
vi.mock('../../../lib/projects/preview.js');
vi.mock('../../../lib/projects/ui.js');
vi.mock('../../../lib/errorHandlers/index.js');
vi.mock('../../../lib/mcp/promotion.js');
vi.mock('../../../lib/sensitiveAccount.js');
vi.mock('../../../lib/link/linkUtils.js', async importOriginal => {
  const actual =
    await importOriginal<typeof import('../../../lib/link/linkUtils.js')>();
  return { ...actual, logLinkHintBeforeProjectCommand: vi.fn() };
});

const mockedLogLinkHintBeforeProjectCommand = vi.mocked(
  logLinkHintBeforeProjectCommand
);

const optionsSpy = vi.spyOn(yargs as Argv, 'options');
const exampleSpy = vi.spyOn(yargs as Argv, 'example');
const conflictsSpy = vi.spyOn(yargs as Argv, 'conflicts');
const triggerAndPollPreviewSpy = vi.spyOn(previewLib, 'triggerAndPollPreview');
const getProjectConfigSpy = vi.spyOn(projectConfigLib, 'getProjectConfig');
const isLegacyProjectSpy = vi.spyOn(platformVersionLib, 'isLegacyProject');
const meetsMinimumPlatformVersionSpy = vi.spyOn(
  platformVersionLib,
  'meetsMinimumPlatformVersion'
);
const loadAndValidateProfileSpy = vi.spyOn(
  projectProfilesLib,
  'loadAndValidateProfile'
);
const projectProfilePromptSpy = vi.spyOn(
  projectProfilePromptLib,
  'projectProfilePrompt'
);
const getConfigAccountByIdSpy = vi.spyOn(configUtils, 'getConfigAccountById');
const trackCommandUsageSpy = vi.spyOn(usageTrackingLib, 'trackCommandUsage');
const handleProjectUploadSpy = vi.spyOn(uploadLib, 'handleProjectUpload');
const pollProjectBuildAndDeploySpy = vi.spyOn(
  pollProjectLib,
  'pollProjectBuildAndDeploy'
);
const displayWarnLogsSpy = vi.spyOn(pollProjectLib, 'displayWarnLogs');
const logFeedbackMessageSpy = vi.spyOn(uiLib, 'logFeedbackMessage');
const isSpecifiedErrorSpy = vi.spyOn(errorsLib, 'isSpecifiedError');
const processExitSpy = vi.spyOn(process, 'exit');
const logErrorSpy = vi.spyOn(errorHandlers, 'logError');
const mockedShowMcpPromotionNudge = vi.mocked(showMcpPromotionNudge);
const mockedConfirmSensitiveAccountOperation = vi.mocked(
  confirmSensitiveAccountOperation
);

describe('commands/project/upload', () => {
  beforeEach(() => {
    // @ts-expect-error Mock implementation
    processExitSpy.mockImplementation(() => {});
    getProjectConfigSpy.mockReturnValue({
      projectConfig: {
        name: 'test-project',
        srcDir: 'src',
        platformVersion: '2024.1',
      },
      projectDir: '/test/project',
    });
    isLegacyProjectSpy.mockReturnValue(true);
    // @ts-expect-error Mock config account doesn't need full type implementation
    getConfigAccountByIdSpy.mockReturnValue({
      accountId: 123456,
      accountType: 'STANDARD',
    });
    handleProjectUploadSpy.mockResolvedValue({
      result: {
        succeeded: true,
        buildId: 123,
        buildResult: { isAutoDeployEnabled: true },
      },
      uploadError: null,
      projectId: 999,
    });
    mockedShowMcpPromotionNudge.mockResolvedValue(undefined);
    mockedConfirmSensitiveAccountOperation.mockResolvedValue(undefined);
  });

  describe('command', () => {
    it('should have the correct command structure', () => {
      expect(projectUploadCommand.command).toEqual('upload');
    });
  });

  describe('describe', () => {
    it('should provide a description', () => {
      expect(projectUploadCommand.describe).toBeDefined();
    });
  });

  describe('builder', () => {
    it('should support the correct options', () => {
      projectUploadCommand.builder(yargs as Argv);

      expect(conflictsSpy).toHaveBeenCalledTimes(1);
      expect(conflictsSpy).toHaveBeenCalledWith('profile', 'account');

      expect(addAccountOptions).toHaveBeenCalledTimes(1);
      expect(addAccountOptions).toHaveBeenCalledWith(yargs);

      expect(addConfigOptions).toHaveBeenCalledTimes(1);
      expect(addConfigOptions).toHaveBeenCalledWith(yargs);

      expect(addUseEnvironmentOptions).toHaveBeenCalledTimes(1);
      expect(addUseEnvironmentOptions).toHaveBeenCalledWith(yargs);

      expect(addJSONOutputOptions).toHaveBeenCalledTimes(1);
      expect(addJSONOutputOptions).toHaveBeenCalledWith(yargs);
    });

    it('should define force-create, message, skip-validation, preview, and target options', () => {
      projectUploadCommand.builder(yargs as Argv);

      expect(optionsSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          'force-create': expect.any(Object),
          message: expect.any(Object),
          'skip-validation': expect.any(Object),
          preview: expect.objectContaining({ default: false }),
          target: expect.any(Object),
        })
      );

      expect(exampleSpy).toHaveBeenCalled();
    });
  });

  describe('handler', () => {
    let args: ArgumentsCamelCase<ProjectUploadArgs>;

    beforeEach(() => {
      args = {
        _: ['project', 'upload'],
        forceCreate: false,
        message: 'Test upload',
        derivedAccountId: 123456,
        skipValidation: false,
        skipNpmAudit: false,
        formatOutputAsJson: false,
      } as ArgumentsCamelCase<ProjectUploadArgs>;
    });

    describe('link hint', () => {
      it('should log the link hint with the command args', async () => {
        await projectUploadCommand.handler(args);

        expect(mockedLogLinkHintBeforeProjectCommand).toHaveBeenCalledWith(
          args
        );
      });

      it('should log the link hint before reading the project config', async () => {
        await projectUploadCommand.handler(args);

        expect(
          mockedLogLinkHintBeforeProjectCommand.mock.invocationCallOrder[0]
        ).toBeLessThan(getProjectConfigSpy.mock.invocationCallOrder[0]);
      });
    });

    it('should log a deprecation notice when --force-create is used', async () => {
      await projectUploadCommand.handler({ ...args, forceCreate: true });

      expect(uiLogger.log).toHaveBeenCalledWith(
        expect.stringContaining(
          commands.project.upload.logs.forceCreateDeprecated
        )
      );
    });

    it('should not log the --force-create deprecation notice by default', async () => {
      await projectUploadCommand.handler(args);

      expect(uiLogger.log).not.toHaveBeenCalledWith(
        expect.stringContaining(
          commands.project.upload.logs.forceCreateDeprecated
        )
      );
    });

    it('should confirm the sensitive account operation even when --force is passed', async () => {
      await projectUploadCommand.handler({ ...args, force: true });

      expect(mockedConfirmSensitiveAccountOperation).toHaveBeenCalledWith({
        accountId: 123456,
        operation: lib.sensitiveAccount.operations.projectUploadAndDeploy,
        formatOutputAsJson: false,
      });
    });

    it('should say that the build may deploy when auto-deploy can run', async () => {
      await projectUploadCommand.handler({ ...args, skipAutoDeploy: false });

      expect(mockedConfirmSensitiveAccountOperation).toHaveBeenCalledWith(
        expect.objectContaining({
          operation: lib.sensitiveAccount.operations.projectUploadAndDeploy,
        })
      );
    });

    it('should only mention the upload when --skip-auto-deploy is passed', async () => {
      await projectUploadCommand.handler({ ...args, skipAutoDeploy: true });

      expect(mockedConfirmSensitiveAccountOperation).toHaveBeenCalledWith(
        expect.objectContaining({
          operation: lib.sensitiveAccount.operations.projectUpload,
        })
      );
    });

    it('should say that the build may deploy when --preview is passed, because a preview deploys it', async () => {
      await projectUploadCommand.handler({ ...args, preview: true });

      expect(mockedConfirmSensitiveAccountOperation).toHaveBeenCalledWith(
        expect.objectContaining({
          operation: lib.sensitiveAccount.operations.projectUploadAndDeploy,
        })
      );
    });

    it('should not upload when the sensitive account confirmation is declined', async () => {
      mockedConfirmSensitiveAccountOperation.mockRejectedValue(
        new PromptExitError(lib.sensitiveAccount.cancelled, EXIT_CODES.SUCCESS)
      );

      await projectUploadCommand.handler({ ...args, force: true });

      expect(handleProjectUploadSpy).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
    });

    it('should not upload when the sensitive account confirmation cannot be prompted', async () => {
      mockedConfirmSensitiveAccountOperation.mockRejectedValue(
        new PromptExitError(
          lib.sensitiveAccount.errors.confirmationRequired(123456),
          EXIT_CODES.ERROR
        )
      );

      await projectUploadCommand.handler({ ...args, force: true });

      expect(handleProjectUploadSpy).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should get project config', async () => {
      await projectUploadCommand.handler(args);

      expect(getProjectConfigSpy).toHaveBeenCalled();
    });

    it('should exit if project config is not found', async () => {
      const error = new Error('No project config');
      getProjectConfigSpy.mockImplementation(() => {
        throw error;
      });

      await projectUploadCommand.handler(args);

      expect(logErrorSpy).toHaveBeenCalledWith(error);
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should load and validate profile for v2 projects', async () => {
      isLegacyProjectSpy.mockReturnValue(false);
      args.profile = 'test-profile';
      projectProfilePromptSpy.mockResolvedValue('test-profile');
      loadAndValidateProfileSpy.mockResolvedValue({ accountId: 12345 });

      await projectUploadCommand.handler(args);

      expect(isLegacyProjectSpy).toHaveBeenCalled();
      expect(loadAndValidateProfileSpy).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'test-project' }),
        '/test/project',
        'test-profile'
      );
    });

    it('should exit if profile validation fails', async () => {
      isLegacyProjectSpy.mockReturnValue(false);
      const error = new Error('Invalid profile');
      projectProfilePromptSpy.mockResolvedValue('test');
      loadAndValidateProfileSpy.mockRejectedValue(error);

      await projectUploadCommand.handler({ ...args, profile: 'test' });

      expect(logErrorSpy).toHaveBeenCalledWith(error);
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should track command usage', async () => {
      await projectUploadCommand.handler(args);

      expect(trackCommandUsageSpy).toHaveBeenCalledWith(
        'project-upload',
        expect.objectContaining({
          type: 'STANDARD',
          assetType: '2024.1',
          successful: true,
        }),
        123456
      );
    });

    it('should handle project upload', async () => {
      await projectUploadCommand.handler(args);

      expect(handleProjectUploadSpy).toHaveBeenCalledWith({
        accountId: 123456,
        projectConfig: expect.objectContaining({ name: 'test-project' }),
        projectDir: '/test/project',
        callbackFunc: pollProjectBuildAndDeploySpy,
        uploadMessage: 'Test upload',
        force: false,
        forceCreate: false,
        isUploadCommand: true,
        sendIR: false,
        skipValidation: false,
        skipNpmAudit: false,
        profile: undefined,
        formatOutputAsJson: false,
      });
    });

    it('should handle project locked error', async () => {
      const error = new Error('Project locked');
      isSpecifiedErrorSpy.mockReturnValue(true);
      handleProjectUploadSpy.mockResolvedValue({
        result: null,
        uploadError: error,
      });

      await projectUploadCommand.handler(args);

      expect(isSpecifiedErrorSpy).toHaveBeenCalledWith(error, {
        subCategory: PROJECT_ERROR_TYPES.PROJECT_LOCKED,
      });
      expect(uiLogger.error).toHaveBeenCalledWith(
        expect.stringContaining('locked')
      );
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should handle upload errors', async () => {
      const error = new Error('Upload failed');
      isSpecifiedErrorSpy.mockReturnValue(false);
      handleProjectUploadSpy.mockResolvedValue({
        result: null,
        uploadError: error,
      });

      await projectUploadCommand.handler(args);

      expect(logErrorSpy).toHaveBeenCalledWith(
        error,
        expect.any(errorHandlers.ApiErrorContext)
      );
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should handle successful build with auto-deploy disabled', async () => {
      meetsMinimumPlatformVersionSpy.mockReturnValue(false);
      handleProjectUploadSpy.mockResolvedValue({
        result: {
          succeeded: true,
          buildId: 456,
          buildResult: {
            isAutoDeployEnabled: false,
            platformVersion: '2026.03',
          },
        },
        uploadError: null,
      });

      await projectUploadCommand.handler(args);

      expect(uiLogger.log).toHaveBeenCalledWith(expect.stringContaining('456'));
      expect(uiLogger.log).toHaveBeenCalledWith(
        expect.stringContaining('deploy')
      );
      expect(logFeedbackMessageSpy).toHaveBeenCalledWith(456);
      expect(displayWarnLogsSpy).toHaveBeenCalledWith(
        123456,
        'test-project',
        456
      );
    });

    it('should show release management message for builds with modern platform version', async () => {
      meetsMinimumPlatformVersionSpy.mockReturnValue(true);
      handleProjectUploadSpy.mockResolvedValue({
        result: {
          succeeded: true,
          buildId: 456,
          buildResult: {
            isAutoDeployEnabled: false,
            platformVersion: '2027.03',
          },
        },
        uploadError: null,
      });

      await projectUploadCommand.handler(args);

      expect(meetsMinimumPlatformVersionSpy).toHaveBeenCalledWith(
        '2027.03',
        PLATFORM_VERSIONS.v2027_03
      );
      expect(uiLogger.log).toHaveBeenCalledWith(
        expect.stringContaining('release create')
      );
      expect(uiLogger.log).not.toHaveBeenCalledWith(
        expect.stringContaining('hs project deploy')
      );
    });

    it('should output JSON when formatOutputAsJson is true', async () => {
      args.formatOutputAsJson = true;
      handleProjectUploadSpy.mockResolvedValue({
        result: {
          succeeded: true,
          buildId: 789,
          buildResult: { isAutoDeployEnabled: true },
          deployResult: { deployId: 101112 },
        },
        uploadError: null,
      });

      await projectUploadCommand.handler(args);

      expect(uiLogger.json).toHaveBeenCalledWith({
        targetAccount: { accountId: 123456, accountType: 'STANDARD' },
        buildId: 789,
        deployId: 101112,
      });
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
    });

    it('should include skippedHsMetaFiles in JSON output when files were skipped', async () => {
      args.formatOutputAsJson = true;
      handleProjectUploadSpy.mockResolvedValue({
        result: {
          succeeded: true,
          buildId: 789,
          buildResult: { isAutoDeployEnabled: true },
        },
        skippedHsMetaFiles: ['app/extensions/card-hsmeta.json'],
      });

      await projectUploadCommand.handler(args);

      expect(uiLogger.json).toHaveBeenCalledWith(
        expect.objectContaining({
          skippedHsMetaFiles: ['app/extensions/card-hsmeta.json'],
        })
      );
    });

    it('should not include skippedHsMetaFiles in JSON output when none were reported', async () => {
      args.formatOutputAsJson = true;

      await projectUploadCommand.handler(args);

      expect(uiLogger.json).toHaveBeenCalledWith(
        expect.not.objectContaining({
          skippedHsMetaFiles: expect.anything(),
        })
      );
    });

    it('should not output skippedHsMetaFiles in JSON when the user declines to continue', async () => {
      args.formatOutputAsJson = true;
      handleProjectUploadSpy.mockResolvedValue({
        userDeclined: true,
      });

      await projectUploadCommand.handler(args);

      expect(uiLogger.json).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
    });

    it('should pass formatOutputAsJson to handleProjectUpload', async () => {
      args.formatOutputAsJson = true;

      await projectUploadCommand.handler(args);

      expect(handleProjectUploadSpy).toHaveBeenCalledWith(
        expect.objectContaining({ formatOutputAsJson: true })
      );
    });

    it('should exit with ERROR and output no JSON when skipped files require --force with --json', async () => {
      args.formatOutputAsJson = true;
      isSpecifiedErrorSpy.mockReturnValue(false);
      const error = new ProjectValidationError(
        lib.projects.skippedHsMetaFiles.jsonRequiresForce([
          'app/extensions/card-hsmeta.json',
        ])
      );
      handleProjectUploadSpy.mockResolvedValue({ uploadError: error });

      await projectUploadCommand.handler(args);

      expect(logErrorSpy).toHaveBeenCalledWith(
        error,
        expect.any(errorHandlers.ApiErrorContext)
      );
      expect(uiLogger.json).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should log the target account before upload', async () => {
      await projectUploadCommand.handler(args);

      expect(uiLogger.log).toHaveBeenCalledWith(
        commands.project.upload.logs.uploadingToAccount(123456)
      );
    });

    it('should log the target account after a successful upload', async () => {
      await projectUploadCommand.handler(args);

      expect(uiLogger.log).toHaveBeenCalledWith(
        commands.project.upload.logs.uploadedToAccount(123456)
      );
    });

    it('should log the profile target before upload when a profile is used', async () => {
      isLegacyProjectSpy.mockReturnValue(false);
      projectProfilePromptSpy.mockResolvedValue('test-profile');
      loadAndValidateProfileSpy.mockResolvedValue({ accountId: 998877 });

      await projectUploadCommand.handler({ ...args, profile: 'test-profile' });

      expect(uiLogger.log).toHaveBeenCalledWith(
        commands.project.upload.logs.uploadingWithProfile(
          'test-profile',
          998877
        )
      );
    });

    it('should include targetAccount in JSON output', async () => {
      args.formatOutputAsJson = true;

      await projectUploadCommand.handler(args);

      expect(uiLogger.json).toHaveBeenCalledWith(
        expect.objectContaining({
          targetAccount: { accountId: 123456, accountType: 'STANDARD' },
        })
      );
    });

    it('should exit with SUCCESS code when complete', async () => {
      await projectUploadCommand.handler(args);

      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
    });

    it('should show MCP promotion nudge after successful upload', async () => {
      await projectUploadCommand.handler(args);

      expect(mockedShowMcpPromotionNudge).toHaveBeenCalledWith(
        'project upload'
      );
    });

    it('should not show MCP promotion nudge for JSON output', async () => {
      args.formatOutputAsJson = true;

      await projectUploadCommand.handler(args);

      expect(mockedShowMcpPromotionNudge).not.toHaveBeenCalled();
    });

    it('should exit with ERROR code when build fails', async () => {
      handleProjectUploadSpy.mockResolvedValue({
        result: {
          succeeded: false,
          buildId: 123,
          buildResult: { isAutoDeployEnabled: true },
        },
        uploadError: null,
        projectId: 999,
      });

      await projectUploadCommand.handler(args);

      expect(mockedShowMcpPromotionNudge).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should output buildId in JSON and exit with ERROR when build fails with --json', async () => {
      args.formatOutputAsJson = true;
      handleProjectUploadSpy.mockResolvedValue({
        result: {
          succeeded: false,
          buildId: 123,
          buildResult: { isAutoDeployEnabled: true },
        },
        uploadError: null,
        projectId: 999,
      });

      await projectUploadCommand.handler(args);

      expect(uiLogger.json).toHaveBeenCalledWith({
        targetAccount: { accountId: 123456, accountType: 'STANDARD' },
        buildId: 123,
      });
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should output buildId and deployId in JSON and exit with ERROR when deploy fails with --json', async () => {
      args.formatOutputAsJson = true;
      handleProjectUploadSpy.mockResolvedValue({
        result: {
          succeeded: false,
          buildId: 456,
          buildResult: { isAutoDeployEnabled: true },
          deployResult: { deployId: 789 },
        },
        uploadError: null,
        projectId: 999,
      });

      await projectUploadCommand.handler(args);

      expect(uiLogger.json).toHaveBeenCalledWith({
        targetAccount: { accountId: 123456, accountType: 'STANDARD' },
        buildId: 456,
        deployId: 789,
      });
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should handle exceptions during upload', async () => {
      const error = new Error('Unexpected error');
      handleProjectUploadSpy.mockRejectedValue(error);

      await projectUploadCommand.handler(args);

      expect(logErrorSpy).toHaveBeenCalledWith(
        error,
        expect.any(errorHandlers.ApiErrorContext)
      );
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should exit with ERROR when project is not found (user declined creation)', async () => {
      handleProjectUploadSpy.mockResolvedValue({ projectNotFound: true });

      await projectUploadCommand.handler(args);

      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    describe('with --preview flag', () => {
      beforeEach(() => {
        handleProjectUploadSpy.mockResolvedValue({
          result: {
            succeeded: true,
            buildId: 123,
            buildResult: { isAutoDeployEnabled: false },
          },
          uploadError: null,
          projectId: 999,
        });
        triggerAndPollPreviewSpy.mockResolvedValue({
          succeeded: true,
          releaseTag: 'v1.0.0',
          appId: 42,
        });
      });

      it('should trigger preview after successful build', async () => {
        await projectUploadCommand.handler({
          ...args,
          preview: true,
          target: 55555,
        });

        expect(triggerAndPollPreviewSpy).toHaveBeenCalledWith(
          123456,
          999,
          123,
          55555
        );
      });

      it('should not trigger preview when flag is not set', async () => {
        await projectUploadCommand.handler({
          ...args,
          preview: false,
        });

        expect(triggerAndPollPreviewSpy).not.toHaveBeenCalled();
      });

      it('should warn but still succeed when preview fails', async () => {
        triggerAndPollPreviewSpy.mockResolvedValue({
          succeeded: false,
        });

        await projectUploadCommand.handler({
          ...args,
          preview: true,
          target: 55555,
        });

        expect(uiLogger.warn).toHaveBeenCalledWith(
          expect.stringContaining('preview failed')
        );
        expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
      });

      it('should warn when projectId is missing', async () => {
        handleProjectUploadSpy.mockResolvedValue({
          result: {
            succeeded: true,
            buildId: 123,
            buildResult: { isAutoDeployEnabled: false },
          },
          uploadError: null,
          projectId: undefined,
        });

        await projectUploadCommand.handler({
          ...args,
          preview: true,
          target: 55555,
        });

        expect(uiLogger.warn).toHaveBeenCalledWith(
          expect.stringContaining('project ID')
        );
        expect(triggerAndPollPreviewSpy).not.toHaveBeenCalled();
      });

      it('should not trigger preview when build fails and should exit with ERROR', async () => {
        handleProjectUploadSpy.mockResolvedValue({
          result: {
            succeeded: false,
            buildId: 123,
            buildResult: { isAutoDeployEnabled: false },
          },
          uploadError: null,
          projectId: 999,
        });

        await projectUploadCommand.handler({
          ...args,
          preview: true,
          target: 55555,
        });

        expect(triggerAndPollPreviewSpy).not.toHaveBeenCalled();
        expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
      });

      it('should include preview result in JSON output', async () => {
        await projectUploadCommand.handler({
          ...args,
          preview: true,
          target: 55555,
          formatOutputAsJson: true,
        });

        expect(uiLogger.json).toHaveBeenCalledWith(
          expect.objectContaining({
            targetAccount: { accountId: 123456, accountType: 'STANDARD' },
            buildId: 123,
            preview: {
              releaseTag: 'v1.0.0',
              succeeded: true,
            },
          })
        );

        const emitted = vi.mocked(uiLogger.json).mock.calls.at(-1)?.[0];
        expect(Object.keys(emitted!)).toEqual([
          'targetAccount',
          'buildId',
          'preview',
        ]);
      });

      it('should skip deploy and show build success when auto-deploy is enabled', async () => {
        handleProjectUploadSpy.mockResolvedValue({
          result: {
            succeeded: true,
            buildId: 789,
            buildResult: { isAutoDeployEnabled: true },
          },
          uploadError: null,
          projectId: 999,
        });

        await projectUploadCommand.handler({
          ...args,
          preview: true,
          target: 55555,
        });

        expect(uiLogger.log).toHaveBeenCalledWith(
          expect.stringContaining('789')
        );
        expect(logFeedbackMessageSpy).not.toHaveBeenCalled();
        expect(displayWarnLogsSpy).toHaveBeenCalledWith(
          123456,
          'test-project',
          789
        );
        expect(triggerAndPollPreviewSpy).toHaveBeenCalledWith(
          123456,
          999,
          789,
          55555
        );
      });

      it('should pass skipDeploy to pollProjectBuildAndDeploy', async () => {
        await projectUploadCommand.handler({
          ...args,
          preview: true,
          target: 55555,
        });

        const { callbackFunc } = handleProjectUploadSpy.mock.calls[0][0];
        expect(callbackFunc).not.toBe(pollProjectBuildAndDeploySpy);
      });

      it('should not show deploy instructions when auto-deploy is disabled', async () => {
        await projectUploadCommand.handler({
          ...args,
          preview: true,
          target: 55555,
        });

        const logCalls = vi
          .mocked(uiLogger.log)
          .mock.calls.map(call => call[0]);
        const hasDeployInstruction = logCalls.some(
          msg =>
            typeof msg === 'string' &&
            msg.includes('Automatic deploys are disabled')
        );
        expect(hasDeployInstruction).toBe(false);
      });
    });

    describe('with useEnv flag', () => {
      beforeEach(() => {
        args.useEnv = 'qa';
        isLegacyProjectSpy.mockReturnValue(false);
      });

      it('should call projectProfilePrompt with exitIfMissing=true when useEnv is set', async () => {
        const testProjectDir = '/test/project';
        const testConfig = {
          name: 'test-project',
          srcDir: 'src',
          platformVersion: '2025.2',
        };
        getProjectConfigSpy.mockReturnValue({
          projectConfig: testConfig,
          projectDir: testProjectDir,
        });
        projectProfilePromptSpy.mockResolvedValue(null);

        await projectUploadCommand.handler(args);

        expect(projectProfilePromptSpy).toHaveBeenCalledWith(
          testProjectDir,
          testConfig,
          undefined,
          true
        );
      });

      it('should exit if projectProfilePrompt throws when exitIfMissing=true', async () => {
        projectProfilePromptSpy.mockRejectedValue(
          new Error('Profile required but not specified')
        );

        await projectUploadCommand.handler(args);

        expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
      });

      it('should load and validate profile when returned from prompt', async () => {
        const testProjectDir = '/test/project';
        const testConfig = {
          name: 'test-project',
          srcDir: 'src',
          platformVersion: '2025.2',
        };
        const mockProfile = {
          accountId: 999888777,
        };
        getProjectConfigSpy.mockReturnValue({
          projectConfig: testConfig,
          projectDir: testProjectDir,
        });
        projectProfilePromptSpy.mockResolvedValue('test-profile');
        loadAndValidateProfileSpy.mockResolvedValue(mockProfile);

        await projectUploadCommand.handler(args);

        expect(loadAndValidateProfileSpy).toHaveBeenCalledWith(
          testConfig,
          testProjectDir,
          'test-profile'
        );
        expect(handleProjectUploadSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            accountId: mockProfile.accountId,
          })
        );
      });
    });
  });
});
