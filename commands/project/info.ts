import { ArgumentsCamelCase, Argv } from 'yargs';
import {
  AccountArgs,
  CommonArgs,
  ConfigArgs,
  EnvironmentArgs,
  JSONOutputArgs,
  YargsCommandModule,
} from '../../types/Yargs.js';
import { makeWrappedYargsHandler } from '../../lib/yargs/makeWrappedYargsHandler.js';
import { makeYargsBuilder } from '../../lib/yargsUtils.js';
import { fetchProject } from '@hubspot/local-dev-lib/api/projects';
import { Build } from '@hubspot/local-dev-lib/types/Build';
import { Project } from '@hubspot/local-dev-lib/types/Project';
import { debugError, logError } from '../../lib/errorHandlers/index.js';
import { EXIT_CODES } from '../../lib/enums/exitCodes.js';
import { uiLogger } from '../../lib/ui/logger.js';
import { commands } from '../../lang/en.js';
import { getProjectConfig } from '../../lib/projects/config.js';
import { isLegacyProject } from '@hubspot/project-parsing-lib/projects';
import {
  getProjectInfo,
  logProjectInfo,
} from '../../lib/projects/projectInfo.js';
import {
  getLastSuccessfulReleaseManagedBuild,
  projectUsesReleaseManagement,
} from '../../lib/projects/builds.js';
import {
  ProjectInfoJsonOutput,
  ProjectInfoSchema,
} from '../../lib/jsonOutput/projectInfo.js';

const command = 'info';
const describe = commands.project.info.describe;
const verboseDescribe = commands.project.info.verboseDescribe;

export type ProjectInfoArgs = CommonArgs &
  ConfigArgs &
  AccountArgs &
  EnvironmentArgs &
  JSONOutputArgs<ProjectInfoJsonOutput>;

async function handler(
  args: ArgumentsCamelCase<ProjectInfoArgs>
): Promise<void> {
  const { derivedAccountId, formatOutputAsJson, exit, addJsonOutput } = args;

  let projectConfig;

  try {
    ({ projectConfig } = getProjectConfig());
  } catch (error) {
    logError(error);
    return exit(EXIT_CODES.ERROR);
  }

  if (isLegacyProject(projectConfig.platformVersion)) {
    uiLogger.error(
      commands.project.info.errors.unsupportedPlatformVersion(
        projectConfig.platformVersion
      )
    );
    return exit(EXIT_CODES.ERROR);
  }

  const projectName = projectConfig.name;

  let project: Project;
  try {
    const response = await fetchProject(derivedAccountId, projectName);
    project = response.data;
  } catch (error) {
    debugError(error);
    uiLogger.error(
      commands.project.info.errors.projectNotFound(
        projectName,
        derivedAccountId
      )
    );
    return exit(EXIT_CODES.ERROR);
  }

  let releaseManagedBuild: Build | undefined;
  if (projectUsesReleaseManagement(project, projectConfig.platformVersion)) {
    try {
      releaseManagedBuild = await getLastSuccessfulReleaseManagedBuild(
        derivedAccountId,
        project
      );
    } catch (error) {
      logError(error);
      return exit(EXIT_CODES.ERROR);
    }

    if (!releaseManagedBuild) {
      uiLogger.error(
        commands.project.info.errors.noSuccessfulBuild(
          project.latestBuild?.platformVersion ?? projectConfig.platformVersion
        )
      );
      return exit(EXIT_CODES.ERROR);
    }
  } else if (!project.deployedBuild) {
    uiLogger.error(commands.project.info.errors.noDeployedBuild);
    return exit(EXIT_CODES.ERROR);
  }

  const projectInfo = await getProjectInfo(
    project,
    projectConfig.platformVersion,
    derivedAccountId,
    releaseManagedBuild
  );

  addJsonOutput(projectInfo);

  if (!formatOutputAsJson) {
    logProjectInfo(projectInfo);
  }
}

function projectInfoBuilder(yargs: Argv): Argv<ProjectInfoArgs> {
  yargs.example([
    ['$0 project info', commands.project.info.examples.default],
    ['$0 project info --json', commands.project.info.examples.json],
  ]);

  return yargs as Argv<ProjectInfoArgs>;
}

const builder = makeYargsBuilder<ProjectInfoArgs>(
  projectInfoBuilder,
  command,
  verboseDescribe,
  {
    useGlobalOptions: true,
    useConfigOptions: true,
    useAccountOptions: true,
    useEnvironmentOptions: true,
    useJSONOutputOptions: true,
  }
);

const projectInfoCommand: YargsCommandModule<unknown, ProjectInfoArgs> = {
  command,
  describe,
  handler: makeWrappedYargsHandler('project-info', handler, {
    jsonOutputSchema: ProjectInfoSchema,
  }),
  builder,
};

export default projectInfoCommand;
