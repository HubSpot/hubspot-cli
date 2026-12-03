import { ArgumentsCamelCase } from 'yargs';
import { localConfigFileExists } from '@hubspot/local-dev-lib/config';
import {
  getHsSettingsFileIfExists,
  getHsSettingsFilePath,
  writeHsSettingsFile,
} from '@hubspot/local-dev-lib/config/hsSettings';
import { DEFAULT_HS_SETTINGS_PATH } from '@hubspot/local-dev-lib/constants/config';
import { checkAndAddHsFolderToGitignore } from '@hubspot/local-dev-lib/gitignore';
import { HsSettingsFile } from '@hubspot/local-dev-lib/types/HsSettings';
import { uiLogger } from '../ui/logger.js';
import { debugError } from '../errorHandlers/index.js';
import { isOutputSuppressed } from '../hints/hints.js';
import { getIsInProject } from '../projects/config.js';
import { commands } from '../../lang/en.js';
import { CommonArgs } from '../../types/Yargs.js';

const DIRECTORY_LINK_STATE = {
  LINKED: 'linked',
  UNLINKED: 'unlinked',
  UNKNOWN: 'unknown',
} as const;

type DirectoryLinkState =
  (typeof DIRECTORY_LINK_STATE)[keyof typeof DIRECTORY_LINK_STATE];

type LinkHint = {
  message: string;
  directoryState: DirectoryLinkState;
  requiresProject?: boolean;
  directory?: string;
};

type LinkAccountOrLogHintOptions = {
  accountId: number;
  link?: boolean;
  hint: LinkHint;
};

export const LINK_HINTS: Record<
  | 'AFTER_AUTH'
  | 'AFTER_CREATE'
  | 'BEFORE_PROJECT_COMMAND'
  | 'AFTER_GET_STARTED',
  LinkHint
> = {
  AFTER_AUTH: {
    message: commands.account.subcommands.link.promotion.afterAuth,
    directoryState: DIRECTORY_LINK_STATE.UNLINKED,
    requiresProject: true,
  },
  AFTER_CREATE: {
    message: commands.account.subcommands.link.promotion.afterCreate,
    directoryState: DIRECTORY_LINK_STATE.LINKED,
  },
  BEFORE_PROJECT_COMMAND: {
    message: commands.account.subcommands.link.promotion.beforeProjectCommand,
    directoryState: DIRECTORY_LINK_STATE.UNLINKED,
    requiresProject: true,
  },
  AFTER_GET_STARTED: {
    message: commands.account.subcommands.link.promotion.afterGetStarted,
    directoryState: DIRECTORY_LINK_STATE.UNLINKED,
  },
};

export function isDirectoryLinked(
  settings: HsSettingsFile | null
): settings is HsSettingsFile {
  return settings !== null && settings.accounts.length > 0;
}

export function hasDeprecatedConfigConflict(
  commandArgs: (string | number)[]
): boolean {
  if (localConfigFileExists()) {
    uiLogger.error(
      commands.account.subcommands.link.shared.deprecatedConfigNotSupported(
        `hs ${commandArgs.join(' ')}`
      )
    );
    return true;
  }
  return false;
}

export function addAccountToLinkedSettings(accountId: number): void {
  if (localConfigFileExists()) {
    return;
  }

  const settings = getHsSettingsFileIfExists();

  if (!settings || settings.accounts.length === 0) {
    return;
  }

  if (settings.accounts.includes(accountId)) {
    return;
  }

  const updated: HsSettingsFile = {
    ...settings,
    accounts: [...settings.accounts, accountId],
  };

  try {
    writeHsSettingsFile(updated);
    uiLogger.info(
      commands.account.subcommands.link.shared.accountAutoLinked(accountId)
    );
  } catch (err) {
    uiLogger.warn(
      commands.account.subcommands.link.shared.accountAutoLinkFailed(accountId)
    );
    debugError(err);
  }
}

export function writeLinkedSettings(
  settings: HsSettingsFile,
  settingsPath: string
): boolean {
  try {
    writeHsSettingsFile(settings);
    return true;
  } catch (err) {
    uiLogger.error(
      commands.account.subcommands.link.shared.writeSettingsFailed(
        settingsPath,
        err
      )
    );
    return false;
  }
}

export function persistLinkedSettings(
  settings: HsSettingsFile,
  isNewFile: boolean
): boolean {
  const settingsPath = getHsSettingsFilePath() || DEFAULT_HS_SETTINGS_PATH;

  if (!writeLinkedSettings(settings, settingsPath)) {
    return false;
  }

  try {
    checkAndAddHsFolderToGitignore(settingsPath);
  } catch (e) {
    debugError(e);
  }

  if (isNewFile) {
    uiLogger.success(
      commands.account.subcommands.link.success.created(settingsPath)
    );
    return true;
  }

  uiLogger.success(
    commands.account.subcommands.link.shared.savedToSettings(settingsPath)
  );
  return true;
}

function canShowLinkHint(): boolean {
  return !isOutputSuppressed() && !localConfigFileExists();
}

function readHsSettings(): HsSettingsFile | null | undefined {
  try {
    return getHsSettingsFileIfExists();
  } catch (e) {
    debugError(e);
    return undefined;
  }
}

function runInDirectory<Result>(
  directory: string,
  callback: () => Result
): Result {
  const originalDirectory = process.cwd();
  const originalInitCwd = process.env.INIT_CWD;

  process.chdir(directory);
  if (originalInitCwd !== undefined) {
    process.env.INIT_CWD = directory;
  }

  try {
    return callback();
  } finally {
    process.chdir(originalDirectory);
    if (originalInitCwd !== undefined) {
      process.env.INIT_CWD = originalInitCwd;
    }
  }
}

function readDirectoryLinkState(): DirectoryLinkState {
  const settings = readHsSettings();

  if (settings === undefined) {
    return DIRECTORY_LINK_STATE.UNKNOWN;
  }

  return isDirectoryLinked(settings)
    ? DIRECTORY_LINK_STATE.LINKED
    : DIRECTORY_LINK_STATE.UNLINKED;
}

function getDirectoryLinkState(directory?: string): DirectoryLinkState {
  if (directory === undefined) {
    return readDirectoryLinkState();
  }

  try {
    return runInDirectory(directory, readDirectoryLinkState);
  } catch (e) {
    debugError(e);
    return DIRECTORY_LINK_STATE.UNKNOWN;
  }
}

function linkAccount(accountId: number): void {
  if (localConfigFileExists()) {
    uiLogger.warn(
      commands.account.subcommands.link.promotion.deprecatedConfigNotLinked
    );
    return;
  }

  const settings = readHsSettings();

  if (settings === undefined) {
    uiLogger.warn(commands.account.subcommands.link.promotion.couldNotLink);
    return;
  }

  if (isDirectoryLinked(settings)) {
    addAccountToLinkedSettings(accountId);
    return;
  }

  persistLinkedSettings(
    { accounts: [accountId], localDefaultAccount: accountId },
    getHsSettingsFilePath() === null
  );
}

export function logLinkHint({
  message,
  directoryState,
  requiresProject = false,
  directory,
}: LinkHint): void {
  if (requiresProject && !getIsInProject()) {
    return;
  }

  if (!canShowLinkHint()) {
    return;
  }

  if (getDirectoryLinkState(directory) !== directoryState) {
    return;
  }

  uiLogger.hint(message);
}

export function linkAccountOrLogHint({
  accountId,
  link,
  hint,
}: LinkAccountOrLogHintOptions): void {
  if (link) {
    linkAccount(accountId);
    return;
  }

  logLinkHint(hint);
}

export function logLinkHintBeforeProjectCommand(
  args: ArgumentsCamelCase<CommonArgs>
): void {
  const isAccountChosen = Boolean(
    args.userProvidedAccount || args.useEnv || args.profile
  );

  if (isAccountChosen) {
    return;
  }

  logLinkHint(LINK_HINTS.BEFORE_PROJECT_COMMAND);
}

export function logLinkHintForNewProject(directory: string): void {
  logLinkHint({ ...LINK_HINTS.AFTER_GET_STARTED, directory });
}
