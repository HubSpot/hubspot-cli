import { Arguments } from 'yargs';
import {
  getConfigFilePath,
  getGlobalConfigFilePath,
  globalConfigFileExists,
} from '@hubspot/local-dev-lib/config';
import { getDefaultAccountOverrideFilePath } from '@hubspot/local-dev-lib/config/defaultAccountOverride';
import { getHsSettingsFileIfExists } from '@hubspot/local-dev-lib/config/hsSettings';
import { ENVIRONMENT_VARIABLES } from '@hubspot/local-dev-lib/constants/config';
import { lib } from '../../lang/en.js';
import { debugError } from '../errorHandlers/index.js';
import { isOutputSuppressed } from '../hints/hints.js';
import { uiLogger } from '../ui/logger.js';
import {
  isTargetedCommand,
  shouldLoadConfigForCommand,
} from './commandTargetingUtils.js';

const ACCOUNT_SUBCOMMANDS_WITH_OWN_HSACCOUNT_MESSAGING = {
  'create-override': true,
  'remove-override': true,
  link: true,
  use: true,
};

const COMMANDS_WITH_OWN_HSACCOUNT_MESSAGING = {
  account: ACCOUNT_SUBCOMMANDS_WITH_OWN_HSACCOUNT_MESSAGING,
  accounts: ACCOUNT_SUBCOMMANDS_WITH_OWN_HSACCOUNT_MESSAGING,
};

function isUsingEnvironmentConfig(): boolean {
  return (
    process.env[ENVIRONMENT_VARIABLES.USE_ENVIRONMENT_HUBSPOT_CONFIG] === 'true'
  );
}

function shouldCheckCommand(
  argv: Arguments<{ account?: string; help?: boolean }>
): boolean {
  if (
    !argv._.length ||
    argv.help ||
    argv.account ||
    isUsingEnvironmentConfig()
  ) {
    return false;
  }

  if (!shouldLoadConfigForCommand(argv._)) {
    return false;
  }

  return !isTargetedCommand(argv._, COMMANDS_WITH_OWN_HSACCOUNT_MESSAGING);
}

function isHsAccountFileResolvingDefaultAccount(): boolean {
  if (getHsSettingsFileIfExists()?.localDefaultAccount) {
    return false;
  }

  if (
    !globalConfigFileExists() ||
    getConfigFilePath() !== getGlobalConfigFilePath()
  ) {
    return false;
  }

  return getDefaultAccountOverrideFilePath() !== null;
}

export function checkHsAccountDeprecationWarning(
  argv: Arguments<{ account?: string; help?: boolean }>
): void {
  if (isOutputSuppressed() || !shouldCheckCommand(argv)) {
    return;
  }

  try {
    if (!isHsAccountFileResolvingDefaultAccount()) {
      return;
    }

    uiLogger.warn(lib.middleware.hsAccountDeprecation.warning);
  } catch (error) {
    debugError(error);
  }
}
