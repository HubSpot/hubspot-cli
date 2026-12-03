import yargs, { ArgumentsCamelCase, Argv } from 'yargs';
import projectInfoCommand, { type ProjectInfoArgs } from '../info.js';
import { getProjectConfig } from '../../../lib/projects/config.js';
import { isLegacyProject } from '@hubspot/project-parsing-lib/projects';
import {
  fetchProject,
  fetchProjectBuilds,
} from '@hubspot/local-dev-lib/api/projects';
import { BUILD_STATUS } from '@hubspot/local-dev-lib/enums/build';
import { commands } from '../../../lang/en.js';
import {
  getProjectInfo,
  logProjectInfo,
} from '../../../lib/projects/projectInfo.js';
import { logError } from '../../../lib/errorHandlers/index.js';
import { uiLogger } from '../../../lib/ui/logger.js';
import { EXIT_CODES } from '../../../lib/enums/exitCodes.js';

vi.mock('../../../lib/commonOpts');
vi.mock('../../../lib/errorHandlers/index.js');
vi.mock('../../../lib/projects/config');
vi.mock('@hubspot/project-parsing-lib/projects');
vi.mock('../../../lib/projects/projectInfo');
vi.mock('../../../lib/yargs/makeWrappedYargsHandler', () => ({
  makeWrappedYargsHandler: (
    _name: string,
    handler: (...args: unknown[]) => unknown
  ) => handler,
}));
vi.mock('@hubspot/local-dev-lib/api/projects');
vi.mock('@hubspot/local-dev-lib/config', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@hubspot/local-dev-lib/config')>();
  return {
    ...actual,
    getConfigAccountIfExists: vi.fn().mockReturnValue(undefined),
  };
});

const mockedGetProjectConfig = vi.mocked(getProjectConfig);
const mockedIsLegacyProject = vi.mocked(isLegacyProject);
const mockedFetchProject = vi.mocked(fetchProject);
const mockedFetchProjectBuilds = vi.mocked(fetchProjectBuilds);
const mockedGetProjectInfo = vi.mocked(getProjectInfo);
const mockedLogProjectInfo = vi.mocked(logProjectInfo);
const mockedUiLogger = vi.mocked(uiLogger);

const mockProjectConfig = {
  name: 'my-project',
  srcDir: 'src',
  platformVersion: '2025.2',
};

const mockProject = {
  id: 42,
  name: 'my-project',
  deployedBuild: {
    buildId: 7,
    isAutoDeployEnabled: true,
    subbuildStatuses: [],
  },
};

const mockProjectInfo = {
  projectName: 'my-project',
  platformVersion: '2025.2',
  projectId: 42,
  deployedBuildId: 7,
  autoDeployEnabled: true,
  projectUrl: 'https://app.hubspot.com/project/my-project',
  app: {
    name: 'My App',
    id: 99,
    uid: 'my-app',
    authType: 'OAUTH',
    distributionType: 'PRIVATE',
  },
  components: [
    { uid: 'card-one-uid', type: 'APP_CARD' },
    { uid: 'func-one', type: 'SERVERLESS_FUNCTION' },
  ],
};

describe('commands/project/info', () => {
  const yargsMock = yargs as Argv;

  describe('command', () => {
    it('should have the correct command structure', () => {
      expect(projectInfoCommand.command).toEqual('info');
    });
  });

  describe('describe', () => {
    it('should provide a description', () => {
      expect(projectInfoCommand.describe).toBeDefined();
    });
  });

  describe('builder', () => {
    it('should define examples', () => {
      const exampleSpy = vi.spyOn(yargsMock, 'example');

      projectInfoCommand.builder(yargsMock);

      expect(exampleSpy).toHaveBeenCalled();
    });
  });

  describe('handler', () => {
    const mockExit = vi.fn();
    const mockArgs = {
      derivedAccountId: 100,
      formatOutputAsJson: false,
      exit: mockExit,
      addUsageMetadata: vi.fn(),
      addJsonOutput: vi.fn(),
    } as unknown as ArgumentsCamelCase<ProjectInfoArgs>;

    beforeEach(() => {
      mockedGetProjectConfig.mockReturnValue({
        projectConfig: mockProjectConfig,
        projectDir: '/path/to/project',
      });
      mockedIsLegacyProject.mockReturnValue(false);
      mockedFetchProject.mockResolvedValue({
        data: mockProject,
      } as unknown as Awaited<ReturnType<typeof fetchProject>>);
      mockedGetProjectInfo.mockResolvedValue(mockProjectInfo);
      mockedLogProjectInfo.mockReturnValue(undefined);
    });

    it('should exit with error when no project config is found', async () => {
      const error = new Error('No project config found');
      mockedGetProjectConfig.mockImplementation(() => {
        throw error;
      });

      await projectInfoCommand.handler(mockArgs);

      expect(logError).toHaveBeenCalledWith(error);
      expect(mockExit).toHaveBeenCalledWith(EXIT_CODES.ERROR);
      expect(mockedFetchProject).not.toHaveBeenCalled();
    });

    it('should exit with error for unsupported platform version', async () => {
      mockedIsLegacyProject.mockReturnValue(true);

      await projectInfoCommand.handler(mockArgs);

      expect(mockedUiLogger.error).toHaveBeenCalled();
      expect(mockExit).toHaveBeenCalledWith(EXIT_CODES.ERROR);
      expect(mockedFetchProject).not.toHaveBeenCalled();
    });

    it('should exit with error when project fetch fails', async () => {
      mockedFetchProject.mockRejectedValue(new Error('Not found'));

      await projectInfoCommand.handler(mockArgs);

      expect(mockedUiLogger.error).toHaveBeenCalled();
      expect(mockExit).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should exit with error when project has no deployed build', async () => {
      mockedFetchProject.mockResolvedValue({
        data: { ...mockProject, deployedBuild: undefined },
      } as unknown as Awaited<ReturnType<typeof fetchProject>>);

      await projectInfoCommand.handler(mockArgs);

      expect(mockedUiLogger.error).toHaveBeenCalled();
      expect(mockExit).toHaveBeenCalledWith(EXIT_CODES.ERROR);
    });

    it('should call getProjectInfo with correct arguments', async () => {
      const jsonArgs = {
        ...mockArgs,
        formatOutputAsJson: true,
      } as ArgumentsCamelCase<ProjectInfoArgs>;

      await projectInfoCommand.handler(jsonArgs);

      expect(mockedGetProjectInfo).toHaveBeenCalledWith(
        mockProject,
        '2025.2',
        100,
        undefined
      );
    });

    describe('when the project uses release management', () => {
      const releaseManagedBuild = {
        buildId: 9,
        status: BUILD_STATUS.SUCCESS,
        platformVersion: 'unstable',
        subbuildStatuses: [],
      };

      beforeEach(() => {
        mockedGetProjectConfig.mockReturnValue({
          projectConfig: { ...mockProjectConfig, platformVersion: 'unstable' },
          projectDir: '/path/to/project',
        });
      });

      it('should read the latest successful build when the project has no deployed build', async () => {
        const project = {
          ...mockProject,
          deployedBuild: undefined,
          latestBuild: releaseManagedBuild,
        };
        mockedFetchProject.mockResolvedValue({
          data: project,
        } as unknown as Awaited<ReturnType<typeof fetchProject>>);

        await projectInfoCommand.handler(mockArgs);

        expect(mockedGetProjectInfo).toHaveBeenCalledWith(
          project,
          'unstable',
          100,
          releaseManagedBuild
        );
        expect(mockExit).not.toHaveBeenCalled();
      });

      it('should tell the developer to upload when the project has no successful build', async () => {
        const failedBuild = {
          ...releaseManagedBuild,
          status: BUILD_STATUS.FAILURE,
        };
        mockedFetchProject.mockResolvedValue({
          data: {
            ...mockProject,
            deployedBuild: undefined,
            latestBuild: failedBuild,
          },
        } as unknown as Awaited<ReturnType<typeof fetchProject>>);
        mockedFetchProjectBuilds.mockResolvedValue({
          data: { results: [failedBuild], paging: {} },
        } as unknown as Awaited<ReturnType<typeof fetchProjectBuilds>>);

        await projectInfoCommand.handler(mockArgs);

        expect(mockedUiLogger.error).toHaveBeenCalledWith(
          commands.project.info.errors.noSuccessfulBuild('unstable')
        );
        expect(mockExit).toHaveBeenCalledWith(EXIT_CODES.ERROR);
        expect(mockedGetProjectInfo).not.toHaveBeenCalled();
      });
    });

    it('should output JSON when formatOutputAsJson is true', async () => {
      const jsonArgs = {
        ...mockArgs,
        formatOutputAsJson: true,
      } as ArgumentsCamelCase<ProjectInfoArgs>;

      await projectInfoCommand.handler(jsonArgs);

      expect(mockArgs.addJsonOutput).toHaveBeenCalledWith(mockProjectInfo);
      expect(mockedLogProjectInfo).not.toHaveBeenCalled();
    });

    it('should render output when not in JSON mode', async () => {
      await projectInfoCommand.handler(mockArgs);

      expect(mockedLogProjectInfo).toHaveBeenCalledWith(mockProjectInfo);
      expect(mockedUiLogger.json).not.toHaveBeenCalled();
    });
  });
});
