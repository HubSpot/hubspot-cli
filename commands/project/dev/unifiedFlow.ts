import path from 'path';
import util from 'util';
import { ArgumentsCamelCase } from 'yargs';
import { HUBSPOT_ACCOUNT_TYPES } from '@hubspot/local-dev-lib/constants/config';
import {
  startPortManagerServer,
  stopPortManagerServer,
} from '@hubspot/local-dev-lib/portManager';
import {
  isTranslationError,
  translateForLocalDev,
} from '@hubspot/project-parsing-lib/translate';
import type {
  HsProfileFile,
  HSProfileVariables,
} from '@hubspot/project-parsing-lib/profiles';
import {
  getConfigAccountEnvironment,
  getLinkedOrAllConfigAccounts,
  getConfigAccountById,
  getConfigAccountIfExists,
} from '@hubspot/local-dev-lib/config';
import { ProjectDevArgs } from '../../../types/Yargs.js';
import { ProjectConfig } from '../../../types/Projects.js';
import { logError } from '../../../lib/errorHandlers/index.js';
import { EXIT_CODES } from '../../../lib/enums/exitCodes.js';
import { warnAboutSkippedHsMetaFiles } from '../../../lib/projects/ui.js';
import { ensureProjectExists } from '../../../lib/projects/ensureProjectExists.js';
import {
  createInitialBuildForNewProject,
  createNewProjectForLocalDev,
  compareLocalProjectToDeployed,
  checkAndInstallDependencies,
  getBuildToCompare,
} from '../../../lib/projects/localDev/helpers/project.js';
import {
  useExistingDevTestAccount,
  createDeveloperTestAccountForLocalDev,
  selectAccountTypePrompt,
  createSandboxForLocalDev,
} from '../../../lib/projects/localDev/helpers/account.js';
import {
  selectDeveloperTestTargetAccountPrompt,
  selectSandboxTargetAccountPrompt,
  confirmLinkExistingDeveloperTestAccountPrompt,
} from '../../../lib/prompts/projectDevTargetAccountPrompt.js';
import LocalDevProcess from '../../../lib/projects/localDev/LocalDevProcess.js';
import LocalDevWatcher from '../../../lib/projects/localDev/LocalDevWatcher.js';
import { handleExit, handleKeypress } from '../../../lib/process.js';
import {
  isTestAccountOrSandbox,
  isUnifiedAccount,
} from '../../../lib/accountTypes.js';
import { uiLogger } from '../../../lib/ui/logger.js';
import { commands, lib } from '../../../lang/en.js';
import { confirmSensitiveAccountOperation } from '../../../lib/sensitiveAccount.js';
import LocalDevWebsocketServer from '../../../lib/projects/localDev/LocalDevWebsocketServer.js';
import { isLocalDevRunning } from '../../../lib/projects/localDev/helpers/process.js';
import {
  getHsSettingsFileIfExists,
  getHsSettingsFilePath,
} from '@hubspot/local-dev-lib/config/hsSettings';
import {
  isDirectoryLinked,
  addAccountToLinkedSettings,
} from '../../../lib/link/linkUtils.js';

type UnifiedProjectDevFlowArgs = {
  args: ArgumentsCamelCase<ProjectDevArgs>;
  targetProjectAccountId: number;
  providedTargetTestingAccountId?: number;
  projectConfig: ProjectConfig;
  projectDir: string;
  profileConfig?: HsProfileFile;
};

export async function unifiedProjectDevFlow({
  args,
  targetProjectAccountId,
  providedTargetTestingAccountId,
  projectConfig,
  projectDir,
}: UnifiedProjectDevFlowArgs): Promise<void> {
  const { exit } = args;

  if (await isLocalDevRunning()) {
    uiLogger.error(commands.project.dev.errors.localDevAlreadyRunning);
    return exit(EXIT_CODES.ERROR);
  }

  const env = getConfigAccountEnvironment(targetProjectAccountId);

  let projectNodes;
  let projectProfileData: HSProfileVariables | undefined;

  // Get IR
  try {
    const { intermediateRepresentation, skippedHsMetaFiles } =
      await translateForLocalDev(
        {
          projectSourceDir: path.join(projectDir, projectConfig.srcDir),
          platformVersion: projectConfig.platformVersion,
          accountId: targetProjectAccountId,
        },
        { profile: args.profile }
      );

    projectNodes = intermediateRepresentation.intermediateNodesIndexedByUid;
    projectProfileData = intermediateRepresentation.profileData;

    uiLogger.debug(util.inspect(projectNodes, false, null, true));

    await warnAboutSkippedHsMetaFiles(skippedHsMetaFiles, true, false);
  } catch (e) {
    if (isTranslationError(e)) {
      uiLogger.error(e.toString());
    } else {
      logError(e);
    }
    return exit(EXIT_CODES.ERROR);
  }

  if (!Object.keys(projectNodes).length) {
    uiLogger.error(commands.project.dev.errors.noRunnableComponents);
    return exit(EXIT_CODES.SUCCESS);
  }

  const targetProjectAccountConfig = getConfigAccountById(
    targetProjectAccountId
  );
  if (!targetProjectAccountConfig) {
    uiLogger.error(
      commands.project.dev.errors.noAccount(targetProjectAccountId)
    );
    return exit(EXIT_CODES.ERROR);
  }

  const hsSettings = getHsSettingsFileIfExists();
  const directoryIsLinked = isDirectoryLinked(hsSettings);
  const accounts = getLinkedOrAllConfigAccounts();
  const accountIsCombined = await isUnifiedAccount(targetProjectAccountConfig);
  const targetProjectAccountIsTestAccountOrSandbox = isTestAccountOrSandbox(
    targetProjectAccountConfig
  );

  if (!accountIsCombined) {
    uiLogger.error(commands.project.dev.errors.accountNotCombined);
    return exit(EXIT_CODES.ERROR);
  }

  if (directoryIsLinked && !providedTargetTestingAccountId) {
    uiLogger.log('');
    uiLogger.info(
      commands.account.subcommands.link.shared.usingLinkedAccounts(
        getHsSettingsFilePath()!
      )
    );
  }

  let sensitiveDevConfirmed = false;
  const confirmSensitiveDev = async (): Promise<void> => {
    if (sensitiveDevConfirmed) {
      return;
    }
    await confirmSensitiveAccountOperation({
      accountId: targetProjectAccountId,
      operation: lib.sensitiveAccount.operations.projectDev,
    });
    sensitiveDevConfirmed = true;
  };

  let targetTestingAccountId = providedTargetTestingAccountId;

  // Temporarily removing logic to use profile account as testing account
  // if (profileConfig) {
  //   // Bypass the prompt for the testing account if the user has a profile configured
  //   targetTestingAccountId = profileConfig.accountId;
  // } else

  if (
    // Bypass the prompt for the testing account if default account is already a test account
    !targetTestingAccountId &&
    targetProjectAccountIsTestAccountOrSandbox
  ) {
    targetTestingAccountId = targetProjectAccountId;
    uiLogger.log(
      commands.project.dev.logs.defaultSandboxOrDevTestTestingAccountExplanation(
        targetProjectAccountId
      )
    );
  } else if (!targetTestingAccountId) {
    uiLogger.log('');

    const accountType = await selectAccountTypePrompt(
      targetProjectAccountConfig
    );

    if (accountType === HUBSPOT_ACCOUNT_TYPES.DEVELOPER_TEST) {
      const devAccountPromptResponse =
        await selectDeveloperTestTargetAccountPrompt(
          accounts!,
          targetProjectAccountConfig
        );

      const { notInConfigAccount } = devAccountPromptResponse;
      targetTestingAccountId =
        devAccountPromptResponse.targetAccountId || undefined;

      if (notInConfigAccount) {
        const existingGlobalConfig = getConfigAccountIfExists(
          notInConfigAccount.id
        );

        if (directoryIsLinked && existingGlobalConfig) {
          const shouldLink =
            await confirmLinkExistingDeveloperTestAccountPrompt(
              notInConfigAccount.accountName
            );
          if (!shouldLink) {
            return exit(EXIT_CODES.SUCCESS);
          }
          addAccountToLinkedSettings(notInConfigAccount.id);
        } else {
          const accountAdded = await useExistingDevTestAccount(
            env,
            notInConfigAccount
          );
          if (!accountAdded) {
            return exit(EXIT_CODES.SUCCESS);
          }
          if (directoryIsLinked) {
            addAccountToLinkedSettings(notInConfigAccount.id);
          }
        }
      } else if (devAccountPromptResponse.createNestedAccount) {
        // Create a new developer test account and automatically add it to the CLI config
        await confirmSensitiveDev();
        try {
          targetTestingAccountId = await createDeveloperTestAccountForLocalDev(
            targetProjectAccountId,
            targetProjectAccountConfig,
            env,
            true
          );
        } catch {
          return exit(EXIT_CODES.ERROR);
        }
        if (directoryIsLinked) {
          addAccountToLinkedSettings(targetTestingAccountId!);
        }
      }
    } else if (accountType === HUBSPOT_ACCOUNT_TYPES.DEVELOPMENT_SANDBOX) {
      const sandboxAccountPromptResponse =
        await selectSandboxTargetAccountPrompt(
          accounts!,
          targetProjectAccountConfig
        );

      targetTestingAccountId =
        sandboxAccountPromptResponse.targetAccountId || undefined;

      if (sandboxAccountPromptResponse.createNestedAccount) {
        await confirmSensitiveDev();
        try {
          targetTestingAccountId = await createSandboxForLocalDev(
            targetProjectAccountId,
            targetProjectAccountConfig,
            env
          );
        } catch {
          return exit(EXIT_CODES.ERROR);
        }
        if (directoryIsLinked) {
          addAccountToLinkedSettings(targetTestingAccountId!);
        }
      }
    } else {
      targetTestingAccountId = targetProjectAccountId;
    }
  } else {
    uiLogger.log(
      commands.project.dev.logs.testingAccountFlagExplanation(
        targetTestingAccountId
      )
    );
  }

  await confirmSensitiveDev();

  // Check if project exists in HubSpot
  const { projectExists, project: uploadedProject } = await ensureProjectExists(
    targetProjectAccountId,
    projectConfig.name,
    {
      allowCreate: false,
      noLogs: true,
    }
  );

  let project = uploadedProject;

  // Fail fast before the slower project checks below.
  const autoDeployEnabled =
    (project?.deployedBuild ?? project?.latestBuild)?.isAutoDeployEnabled ??
    true;

  if (args.autoUpload && !autoDeployEnabled) {
    uiLogger.error(commands.project.dev.errors.autoUploadRequiresAutoDeploy);
    return exit(EXIT_CODES.ERROR);
  }

  if (projectExists && project) {
    let buildToCompare;
    try {
      buildToCompare = await getBuildToCompare(
        targetProjectAccountId,
        project,
        projectConfig.platformVersion
      );
    } catch (error) {
      logError(error);
      return exit(EXIT_CODES.ERROR);
    }

    await compareLocalProjectToDeployed(
      projectConfig,
      targetProjectAccountId,
      buildToCompare,
      projectNodes,
      exit,
      args.profile
    );
  } else {
    project = await createNewProjectForLocalDev(
      projectConfig,
      targetProjectAccountId,
      false,
      false,
      exit
    );

    await createInitialBuildForNewProject(
      projectConfig,
      projectDir,
      targetProjectAccountId,
      exit,
      true,
      args.profile
    );
  }

  // Check for missing/outdated dependencies
  try {
    await checkAndInstallDependencies();
  } catch {
    return exit(EXIT_CODES.ERROR);
  }

  // End setup, start local dev process
  try {
    await startPortManagerServer(args.port);
  } catch (e) {
    logError(e);
    return exit(EXIT_CODES.ERROR);
  }

  const localDevProcess = new LocalDevProcess({
    initialProjectNodes: projectNodes,
    initialProjectProfileData: projectProfileData,
    debug: args.debug,
    profile: args.profile,
    targetProjectAccountId,
    targetTestingAccountId: targetTestingAccountId!,
    projectConfig,
    projectDir,
    projectData: project,
    env,
    actions: { exit },
    autoUploadEnabled: Boolean(args.autoUpload) && autoDeployEnabled,
  });

  const websocketServer = new LocalDevWebsocketServer(
    localDevProcess,
    args.debug
  );
  const watcher = new LocalDevWatcher(localDevProcess);

  await websocketServer.start();
  await localDevProcess.start();
  watcher.start();

  handleKeypress(async key => {
    if ((key.ctrl && key.name === 'c') || key.name === 'q') {
      await Promise.all([
        localDevProcess.stop(),
        watcher.stop(),
        websocketServer.shutdown(),
      ]);
    }
  });

  handleExit(({ isSIGHUP }) => {
    localDevProcess.stop(!isSIGHUP);
    watcher.stop();
    websocketServer.shutdown();
    stopPortManagerServer();
  });
}
