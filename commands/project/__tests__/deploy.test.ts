import { HttpStatusCode } from 'axios';
import yargs, { Argv, ArgumentsCamelCase } from 'yargs';
import * as configUtils from '@hubspot/local-dev-lib/config';
import { Project } from '@hubspot/local-dev-lib/types/Project';
import * as projectApiUtils from '@hubspot/local-dev-lib/api/projects';
import { HubSpotConfigAccount } from '@hubspot/local-dev-lib/types/Accounts';
import * as ui from '../../../lib/ui/index.js';
import {
  addAccountOptions,
  addConfigOptions,
  addJSONOutputOptions,
  addUseEnvironmentOptions,
} from '../../../lib/commonOpts.js';
import * as projectUtils from '../../../lib/projects/config.js';
import * as projectUrlUtils from '../../../lib/projects/urls.js';
import { pollDeployStatus } from '../../../lib/projects/pollProjectBuildAndDeploy.js';
import * as projectNamePrompt from '../../../lib/prompts/projectNamePrompt.js';
import * as promptUtils from '../../../lib/prompts/promptUtils.js';
import * as projectProfilePrompt from '../../../lib/prompts/projectProfilePrompt.js';
import * as projectProfiles from '../../../lib/projects/projectProfiles.js';
import * as platformVersionLib from '@hubspot/project-parsing-lib/projects';
import { PLATFORM_VERSIONS } from '@hubspot/project-parsing-lib/constants';
import { trackCommandUsage } from '../../../lib/usageTracking.js';
import { EXIT_CODES } from '../../../lib/enums/exitCodes.js';
import { ProjectConfig } from '../../../types/Projects.js';
import { loadJson } from '../../../lib/jsonLoader.js';
import {
  mockHubSpotHttpResponse,
  mockHubSpotHttpError,
} from '../../../lib/testUtils.js';

const exampleProject = loadJson<Project>(
  import.meta.url,
  './fixtures/exampleProject.json'
);
import projectDeployCommand, { ProjectDeployArgs } from '../deploy.js';
import { uiLogger } from '../../../lib/ui/logger.js';
import { lib } from '../../../lang/en.js';
import { PromptExitError } from '../../../lib/errors/PromptExitError.js';
import { confirmSensitiveAccountOperation } from '../../../lib/sensitiveAccount.js';
import chalk from 'chalk';
import { logLinkHintBeforeProjectCommand } from '../../../lib/link/linkUtils.js';

vi.mock('../../../lib/sensitiveAccount');
vi.mock('@hubspot/local-dev-lib/api/projects');
vi.mock('@hubspot/local-dev-lib/config');
vi.mock('../../../lib/commonOpts');
vi.mock('../../../lib/validation');
vi.mock('../../../lib/projects/config');
vi.mock('../../../lib/projects/urls');
vi.mock('../../../lib/projects/pollProjectBuildAndDeploy');
vi.mock('@hubspot/project-parsing-lib/projects');
vi.mock('../../../lib/prompts/projectNamePrompt');
vi.mock('../../../lib/prompts/promptUtils');
vi.mock('../../../lib/prompts/projectProfilePrompt');
vi.mock('../../../lib/projects/projectProfiles');
vi.mock('../../../lib/link/linkUtils.js', async importOriginal => {
  const actual =
    await importOriginal<typeof import('../../../lib/link/linkUtils.js')>();
  return { ...actual, logLinkHintBeforeProjectCommand: vi.fn() };
});

const mockedLogLinkHintBeforeProjectCommand = vi.mocked(
  logLinkHintBeforeProjectCommand
);

vi.spyOn(ui, 'logUiLine');

const uiCommandReferenceSpy = vi.spyOn(ui, 'uiCommandReference');
const uiAccountDescriptionSpy = vi.spyOn(ui, 'uiAccountDescription');
const getProjectConfigSpy = vi.spyOn(projectUtils, 'getProjectConfig');
const projectNamePromptSpy = vi.spyOn(projectNamePrompt, 'projectNamePrompt');
const getProjectDetailUrlSpy = vi.spyOn(projectUrlUtils, 'getProjectDetailUrl');
const fetchProjectSpy = vi.spyOn(projectApiUtils, 'fetchProject');
const fetchProjectBuildsSpy = vi.spyOn(projectApiUtils, 'fetchProjectBuilds');
const deployProjectV1Spy = vi.spyOn(projectApiUtils, 'deployProjectV1');
const getConfigAccountByIdSpy = vi.spyOn(configUtils, 'getConfigAccountById');
const promptUserSpy = vi.spyOn(promptUtils, 'promptUser');
const processExitSpy = vi.spyOn(process, 'exit');
const projectProfilePromptSpy = vi.spyOn(
  projectProfilePrompt,
  'projectProfilePrompt'
);
const loadProfileSpy = vi.spyOn(projectProfiles, 'loadProfile');
const isLegacyProjectSpy = vi.spyOn(platformVersionLib, 'isLegacyProject');
const meetsMinimumPlatformVersionSpy = vi.spyOn(
  platformVersionLib,
  'meetsMinimumPlatformVersion'
);
const getBuildStatusSpy = vi.spyOn(projectApiUtils, 'getBuildStatus');
const mockedConfirmSensitiveAccountOperation = vi.mocked(
  confirmSensitiveAccountOperation
);

const optionsSpy = vi
  .spyOn(yargs as Argv, 'options')
  .mockReturnValue(yargs as Argv);

const exampleSpy = vi
  .spyOn(yargs as Argv, 'example')
  .mockReturnValue(yargs as Argv);

const conflictsSpy = vi
  .spyOn(yargs as Argv, 'conflicts')
  .mockReturnValue(yargs as Argv);

describe('commands/project/deploy', () => {
  const projectFlag = 'project';
  const buildFlag = 'build';
  const deployLatestBuildFlag = 'deployLatestBuild';
  const profileFlag = 'profile';
  const forceFlag = 'force';

  describe('command', () => {
    it('should have the correct command structure', () => {
      expect(projectDeployCommand.command).toEqual('deploy');
    });
  });

  describe('describe', () => {
    it('should provide a description', () => {
      expect(projectDeployCommand.describe).toBeDefined();
    });
  });

  describe('builder', () => {
    it('should support the correct options', () => {
      projectDeployCommand.builder(yargs as Argv);

      expect(conflictsSpy).toHaveBeenCalledTimes(2);
      expect(conflictsSpy).toHaveBeenNthCalledWith(1, profileFlag, projectFlag);
      expect(conflictsSpy).toHaveBeenNthCalledWith(2, profileFlag, 'account');

      expect(optionsSpy).toHaveBeenCalledTimes(1);
      expect(optionsSpy).toHaveBeenCalledWith({
        [projectFlag]: expect.objectContaining({ type: 'string' }),
        [buildFlag]: expect.objectContaining({
          alias: ['build-id'],
          type: 'number',
        }),
        [deployLatestBuildFlag]: expect.objectContaining({
          type: 'boolean',
          alias: ['deploy-latest-build'],
          default: false,
        }),
        [profileFlag]: expect.objectContaining({
          type: 'string',
          alias: ['p'],
        }),
        [forceFlag]: expect.objectContaining({
          type: 'boolean',
          alias: ['f'],
        }),
      });

      expect(addConfigOptions).toHaveBeenCalledTimes(1);
      expect(addConfigOptions).toHaveBeenCalledWith(yargs);

      expect(addAccountOptions).toHaveBeenCalledTimes(1);
      expect(addAccountOptions).toHaveBeenCalledWith(yargs);

      expect(addUseEnvironmentOptions).toHaveBeenCalledTimes(1);
      expect(addUseEnvironmentOptions).toHaveBeenCalledWith(yargs);

      expect(addJSONOutputOptions).toHaveBeenCalledTimes(1);
      expect(addJSONOutputOptions).toHaveBeenCalledWith(yargs);
    });

    it('should provide examples', () => {
      projectDeployCommand.builder(yargs as Argv);
      expect(exampleSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('handler', () => {
    let projectConfig: ProjectConfig;
    const accountType = 'STANDARD';
    let args: ArgumentsCamelCase<ProjectDeployArgs>;
    const projectNameFromPrompt = 'project name from prompt';
    const deployDetails = {
      id: 123,
      buildResultType: 'DEPLOY_QUEUED',
    };
    const projectDetailUrl = 'http://project-details-page-url.com';

    beforeEach(() => {
      args = {
        project: 'project name from options',
        buildId: 2,
        derivedAccountId: 1234567890,
      } as ArgumentsCamelCase<ProjectDeployArgs>;
      projectConfig = {
        name: 'project name from config',
        srcDir: 'src',
        platformVersion: '2025',
      };
      getProjectConfigSpy.mockReturnValue({
        projectConfig,
        projectDir: 'projectDir',
      });
      projectNamePromptSpy.mockResolvedValue({
        projectName: projectNameFromPrompt,
      });
      getProjectDetailUrlSpy.mockReturnValue(projectDetailUrl);
      getConfigAccountByIdSpy.mockReturnValue({
        accountId: 123,
        name: 'SuperCoolTestAccount',
        accountType,
        env: 'qa',
      } as HubSpotConfigAccount);
      fetchProjectSpy.mockReturnValue(
        mockHubSpotHttpResponse<Project>(exampleProject)
      );
      deployProjectV1Spy.mockReturnValue(
        mockHubSpotHttpResponse(deployDetails)
      );
      isLegacyProjectSpy.mockReturnValue(true);
      meetsMinimumPlatformVersionSpy.mockReturnValue(false);
      getBuildStatusSpy.mockReturnValue(
        mockHubSpotHttpResponse({
          buildId: args.buildId,
          platformVersion: PLATFORM_VERSIONS.v2026_03,
        })
      );

      mockedConfirmSensitiveAccountOperation.mockResolvedValue(undefined);

      // Spy on process.exit so our tests don't close when it's called
      // @ts-expect-error Doesn't match the actual signature because then the linter complains about unused variables
      processExitSpy.mockImplementation(() => {});
    });

    describe('link hint', () => {
      it('should log the link hint with the command args', async () => {
        await projectDeployCommand.handler(args);

        expect(mockedLogLinkHintBeforeProjectCommand).toHaveBeenCalledWith(
          args
        );
      });

      it('should log the link hint before reading the project config', async () => {
        await projectDeployCommand.handler(args);

        expect(
          mockedLogLinkHintBeforeProjectCommand.mock.invocationCallOrder[0]
        ).toBeLessThan(getProjectConfigSpy.mock.invocationCallOrder[0]);
      });
    });

    it('should load the account config for the correct account id', async () => {
      await projectDeployCommand.handler(args);
      expect(getConfigAccountByIdSpy).toHaveBeenCalledTimes(1);
      expect(getConfigAccountByIdSpy).toHaveBeenCalledWith(
        args.derivedAccountId
      );
    });

    it('should track the command usage', async () => {
      await projectDeployCommand.handler(args);
      expect(trackCommandUsage).toHaveBeenCalledTimes(1);
      expect(trackCommandUsage).toHaveBeenCalledWith(
        'project-deploy',
        expect.objectContaining({ type: accountType, successful: false }),
        args.derivedAccountId
      );
    });

    it('should load the project config', async () => {
      await projectDeployCommand.handler(args);
      expect(getProjectConfigSpy).toHaveBeenCalledTimes(1);
      expect(getProjectConfigSpy).toHaveBeenCalled();
    });

    it('should prompt for the project name', async () => {
      await projectDeployCommand.handler(args);
      expect(projectNamePromptSpy).toHaveBeenCalledTimes(1);
      expect(projectNamePromptSpy).toHaveBeenCalledWith(args.derivedAccountId, {
        project: args.project,
      });
    });

    it('should use the project name from the config is a project args is not provided', async () => {
      delete args.project;
      await projectDeployCommand.handler(args);
      expect(projectNamePromptSpy).toHaveBeenCalledTimes(1);
      expect(projectNamePromptSpy).toHaveBeenCalledWith(args.derivedAccountId, {
        project: projectConfig.name,
      });
    });

    it('should fetch the project details', async () => {
      await projectDeployCommand.handler(args);
      expect(fetchProjectSpy).toHaveBeenCalledTimes(1);
      expect(fetchProjectSpy).toHaveBeenCalledWith(
        args.derivedAccountId,
        projectNameFromPrompt
      );
    });

    it('should use the name from the prompt if no others are defined', async () => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { project: __project, ...argsWithoutProject } = args;

      const promptProjectName = 'project name from the prompt';
      projectNamePromptSpy.mockResolvedValue({
        projectName: promptProjectName,
      });
      getProjectConfigSpy.mockImplementation(() => {
        throw new Error('Not in a project directory');
      });

      await projectDeployCommand.handler(argsWithoutProject);

      expect(projectNamePromptSpy).toHaveBeenCalledTimes(1);
      expect(projectNamePromptSpy).toHaveBeenCalledWith(args.derivedAccountId, {
        project: undefined,
      });
      expect(fetchProjectSpy).toHaveBeenCalledTimes(1);
      expect(fetchProjectSpy).toHaveBeenCalledWith(
        args.derivedAccountId,
        promptProjectName
      );
    });

    it('should log an error and exit when latest build is not defined', async () => {
      fetchProjectSpy.mockReturnValue(mockHubSpotHttpResponse({}));
      await projectDeployCommand.handler(args);
      expect(uiLogger.error).toHaveBeenCalledTimes(1);
      expect(uiLogger.error).toHaveBeenCalledWith(
        'Deploy error: no builds for this project were found.'
      );
      expect(processExitSpy).toHaveBeenCalledTimes(1);
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should log an error and exit when there are no successful builds', async () => {
      delete args.buildId;
      fetchProjectSpy.mockReturnValue(
        mockHubSpotHttpResponse<Project>({
          ...exampleProject,
          latestBuild: { ...exampleProject.latestBuild!, status: 'FAILURE' },
        })
      );
      fetchProjectBuildsSpy.mockReturnValue(
        mockHubSpotHttpResponse({ results: [], paging: null })
      );

      await projectDeployCommand.handler(args);

      expect(uiLogger.error).toHaveBeenCalledTimes(1);
      expect(uiLogger.error).toHaveBeenCalledWith(
        'Deploy error: no successful builds for this project were found.'
      );
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should use the last successful build when the latest build failed', async () => {
      delete args.buildId;
      const successfulBuild = {
        ...exampleProject.latestBuild!,
        buildId: 5,
        status: 'SUCCESS',
      };
      fetchProjectSpy.mockReturnValue(
        mockHubSpotHttpResponse<Project>({
          ...exampleProject,
          latestBuild: { ...exampleProject.latestBuild!, status: 'FAILURE' },
        })
      );
      fetchProjectBuildsSpy.mockReturnValue(
        mockHubSpotHttpResponse({
          results: [successfulBuild],
          paging: null,
        })
      );
      promptUserSpy.mockResolvedValue({ buildId: successfulBuild.buildId });

      await projectDeployCommand.handler(args);

      expect(promptUserSpy).toHaveBeenCalledWith(
        expect.objectContaining({ default: successfulBuild.buildId })
      );
    });

    it('should log an error and exit when buildId option is not a valid build', async () => {
      args.buildId = (exampleProject.latestBuild?.buildId ?? 0) + 1;
      await projectDeployCommand.handler(args);
      expect(uiLogger.error).toHaveBeenCalledTimes(1);
      expect(uiLogger.error).toHaveBeenCalledWith(
        expect.stringMatching(
          `Build ${args.buildId} does not exist for project`
        )
      );
      expect(processExitSpy).toHaveBeenCalledTimes(1);
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should log an error and exit when buildId option is already deployed', async () => {
      args.buildId = exampleProject.deployedBuildId;
      await projectDeployCommand.handler(args);
      expect(uiLogger.error).toHaveBeenCalledTimes(1);
      expect(uiLogger.error).toHaveBeenCalledWith(
        expect.stringMatching(
          `Build ${args.buildId} is already deployed. View project builds in HubSpot.`
        )
      );
      expect(processExitSpy).toHaveBeenCalledTimes(1);
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should prompt for build id if no option is provided', async () => {
      delete args.buildId;
      promptUserSpy.mockResolvedValue({
        buildId: exampleProject.latestBuild?.buildId ?? 0,
      });
      await projectDeployCommand.handler(args);
      expect(promptUserSpy).toHaveBeenCalledTimes(1);
    });

    it('should log an error and exit if the prompted value is invalid', async () => {
      delete args.buildId;
      promptUserSpy.mockResolvedValue({});
      await projectDeployCommand.handler(args);

      expect(promptUserSpy).toHaveBeenCalledTimes(1);
      expect(uiLogger.error).toHaveBeenCalledTimes(1);
      expect(uiLogger.error).toHaveBeenCalledWith(
        'You must specify a build to deploy'
      );
      expect(processExitSpy).toHaveBeenCalledTimes(1);
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should log an error and exit when build platform version does not support deploy', async () => {
      meetsMinimumPlatformVersionSpy.mockReturnValue(true);
      getBuildStatusSpy.mockReturnValue(
        mockHubSpotHttpResponse({
          buildId: args.buildId,
          platformVersion: PLATFORM_VERSIONS.UNSTABLE,
        })
      );
      await projectDeployCommand.handler(args);
      expect(uiLogger.error).toHaveBeenCalledTimes(1);
      expect(uiLogger.error).toHaveBeenCalledWith(
        expect.stringContaining('release create')
      );
      expect(deployProjectV1Spy).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should deploy the project', async () => {
      await projectDeployCommand.handler(args);
      expect(deployProjectV1Spy).toHaveBeenCalledTimes(1);
      expect(deployProjectV1Spy).toHaveBeenCalledWith(
        args.derivedAccountId,
        projectNameFromPrompt,
        args.buildId,
        undefined
      );
    });

    it('should confirm the sensitive account operation even when --force is passed', async () => {
      await projectDeployCommand.handler({
        ...args,
        force: true,
        formatOutputAsJson: false,
      });

      expect(mockedConfirmSensitiveAccountOperation).toHaveBeenCalledWith({
        accountId: args.derivedAccountId,
        operation: lib.sensitiveAccount.operations.projectDeploy,
        formatOutputAsJson: false,
      });
    });

    it('should still pass --force to the deploy API after the sensitive account confirmation', async () => {
      await projectDeployCommand.handler({ ...args, force: true });

      expect(deployProjectV1Spy).toHaveBeenCalledWith(
        args.derivedAccountId,
        projectNameFromPrompt,
        args.buildId,
        true
      );
    });

    it('should not fetch the project when the sensitive account confirmation is declined', async () => {
      mockedConfirmSensitiveAccountOperation.mockRejectedValue(
        new PromptExitError(lib.sensitiveAccount.cancelled, EXIT_CODES.SUCCESS)
      );

      await projectDeployCommand.handler({ ...args, force: true });

      expect(fetchProjectSpy).not.toHaveBeenCalled();
      expect(deployProjectV1Spy).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
    });

    it('should not deploy when the sensitive account confirmation cannot be prompted', async () => {
      mockedConfirmSensitiveAccountOperation.mockRejectedValue(
        new PromptExitError(
          lib.sensitiveAccount.errors.confirmationRequired(
            args.derivedAccountId
          ),
          EXIT_CODES.ERROR
        )
      );

      await projectDeployCommand.handler({ ...args, force: true });

      expect(deployProjectV1Spy).not.toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should log an error and exit when the deploy fails', async () => {
      // @ts-expect-error Testing an edge case where the response is empty
      deployProjectV1Spy.mockResolvedValue({});

      await projectDeployCommand.handler(args);
      expect(uiLogger.error).toHaveBeenCalledTimes(1);
      expect(uiLogger.error).toHaveBeenCalledWith(
        `Deploy error: an unknown error occurred.`
      );
      expect(processExitSpy).toHaveBeenCalledTimes(1);
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should poll the deploy status', async () => {
      await projectDeployCommand.handler(args);
      expect(pollDeployStatus).toHaveBeenCalledTimes(1);
      expect(pollDeployStatus).toHaveBeenCalledWith(
        args.derivedAccountId,
        projectNameFromPrompt,
        deployDetails.id,
        args.buildId
      );
    });

    it('log an error and exit if a 404 status is returned', async () => {
      const commandReference = 'hs project upload';
      const accountDescription = 'SuperCoolTestAccount';
      uiCommandReferenceSpy.mockReturnValueOnce(commandReference);
      uiAccountDescriptionSpy.mockReturnValueOnce(accountDescription);
      fetchProjectSpy.mockImplementation(() => {
        throw mockHubSpotHttpError('OH NO', {
          status: HttpStatusCode.NotFound,
          data: {},
        });
      });
      await projectDeployCommand.handler(args);

      expect(uiLogger.error).toHaveBeenCalledTimes(1);
      expect(uiLogger.error).toHaveBeenCalledWith(
        `The project ${chalk.bold(
          projectNameFromPrompt
        )} does not exist in account ${accountDescription}. Run ${commandReference} to upload your project files to HubSpot.`
      );
      expect(processExitSpy).toHaveBeenCalledTimes(1);
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('log an error and exit if a 400 status is returned', async () => {
      const errorMessage = 'Something bad happened';
      fetchProjectSpy.mockImplementation(() => {
        throw mockHubSpotHttpError(errorMessage, {
          status: HttpStatusCode.BadRequest,
          data: {},
        });
      });
      await projectDeployCommand.handler(args);

      expect(uiLogger.error).toHaveBeenCalledTimes(1);
      expect(uiLogger.error).toHaveBeenCalledWith('The request was bad.');
      expect(processExitSpy).toHaveBeenCalledTimes(1);
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('log an error another unexpected status code is returned', async () => {
      const errorMessage = 'Something bad happened';
      fetchProjectSpy.mockImplementation(() => {
        throw mockHubSpotHttpError(errorMessage, {
          status: HttpStatusCode.MethodNotAllowed,
          data: {},
        });
      });
      await projectDeployCommand.handler(args);

      expect(uiLogger.error).toHaveBeenCalledTimes(1);
      expect(uiLogger.error).toHaveBeenCalledWith(
        expect.stringContaining(
          `The request for 'project deploy' in account ${args.derivedAccountId} failed due to a client error.`
        )
      );
      expect(processExitSpy).toHaveBeenCalledTimes(1);
      expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    describe('with useEnv flag', () => {
      beforeEach(() => {
        args.useEnv = 'qa';
        projectConfig.platformVersion = '2025.2';
        isLegacyProjectSpy.mockReturnValue(false);
      });

      it('should call projectProfilePrompt with exitIfMissing=true when useEnv is set', async () => {
        projectProfilePromptSpy.mockResolvedValue(null);

        await projectDeployCommand.handler(args);

        expect(projectProfilePromptSpy).toHaveBeenCalledWith(
          'projectDir',
          projectConfig,
          undefined,
          true
        );
      });

      it('should exit if projectProfilePrompt throws when exitIfMissing=true', async () => {
        projectProfilePromptSpy.mockRejectedValue(
          new Error('Profile required but not specified')
        );

        await projectDeployCommand.handler(args);

        expect(processExitSpy).toHaveBeenCalledWith(EXIT_CODES.ERROR);
      });

      it('should load profile and use its accountId when profile is returned', async () => {
        const mockProfile = {
          accountId: 999888777,
          variables: {},
        };
        projectProfilePromptSpy.mockResolvedValue('test-profile');
        loadProfileSpy.mockReturnValue(mockProfile);

        await projectDeployCommand.handler(args);

        expect(loadProfileSpy).toHaveBeenCalledWith(
          projectConfig,
          'projectDir',
          'test-profile'
        );
        expect(fetchProjectSpy).toHaveBeenCalledWith(
          mockProfile.accountId,
          expect.any(String)
        );
      });
    });

    describe('with profile flag', () => {
      beforeEach(() => {
        args.profile = 'test-profile';
        projectConfig.platformVersion = '2025.2';
        isLegacyProjectSpy.mockReturnValue(false);
      });

      it('should call projectProfilePrompt with the provided profile', async () => {
        const mockProfile = {
          accountId: 999888777,
          variables: {},
        };
        projectProfilePromptSpy.mockResolvedValue('test-profile');
        loadProfileSpy.mockReturnValue(mockProfile);

        await projectDeployCommand.handler(args);

        expect(projectProfilePromptSpy).toHaveBeenCalledWith(
          'projectDir',
          projectConfig,
          'test-profile',
          false
        );
      });
    });
  });
});
