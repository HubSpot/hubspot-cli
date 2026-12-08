import {
  getConfigAccountById,
  getConfigAccountIfExists,
  getConfigFilePath,
  updateConfigAccount,
} from '@hubspot/local-dev-lib/config';
import { ENVIRONMENT_VARIABLES } from '@hubspot/local-dev-lib/constants/config';
import { HubSpotConfigAccount } from '@hubspot/local-dev-lib/types/Accounts';
import { lib } from '../lang/en.js';
import { EXIT_CODES } from './enums/exitCodes.js';
import { PromptExitError } from './errors/PromptExitError.js';
import { selectAccountFromConfig } from './prompts/accountsPrompt.js';
import { confirmPrompt } from './prompts/promptUtils.js';
import { uiLogger } from './ui/logger.js';

type ConfirmSensitiveAccountOperationOptions = {
  accountId: number;
  operation: string;
  formatOutputAsJson?: boolean;
  warning?: string;
  confirmationRequired?: string;
};

type GetConfirmationRequiredMessageOptions = {
  accountId: number;
  formatOutputAsJson: boolean;
  customMessage?: string;
};

type ResolveAccountToUpdateOptions = {
  accountArg?: string;
  selectPrompt: string;
  commandName: string;
};

function failWithError(message: string): never {
  uiLogger.error(message);
  throw new PromptExitError(message, EXIT_CODES.ERROR);
}

function canPromptUser(formatOutputAsJson: boolean): boolean {
  return Boolean(process.stdin.isTTY) && !formatOutputAsJson;
}

function getConfirmationRequiredMessage({
  accountId,
  formatOutputAsJson,
  customMessage,
}: GetConfirmationRequiredMessageOptions): string {
  if (customMessage) {
    return customMessage;
  }
  if (formatOutputAsJson) {
    return lib.sensitiveAccount.errors.confirmationRequiredJson(accountId);
  }
  return lib.sensitiveAccount.errors.confirmationRequired(accountId);
}

function isUsingEnvironmentConfig(): boolean {
  return Boolean(
    process.env[ENVIRONMENT_VARIABLES.USE_ENVIRONMENT_HUBSPOT_CONFIG]
  );
}

export function isSensitiveAccount(accountId: number): boolean {
  const account = getConfigAccountIfExists(accountId);
  return account?.sensitive === true;
}

export function setAccountSensitive(
  account: HubSpotConfigAccount,
  sensitive: boolean
): HubSpotConfigAccount {
  const updatedAccount = { ...account, sensitive: sensitive || undefined };
  updateConfigAccount(updatedAccount);
  return updatedAccount;
}

export async function resolveAccountToUpdate({
  accountArg,
  selectPrompt,
  commandName,
}: ResolveAccountToUpdateOptions): Promise<HubSpotConfigAccount> {
  if (isUsingEnvironmentConfig()) {
    return failWithError(lib.sensitiveAccount.errors.environmentConfig);
  }

  if (accountArg) {
    const account = getConfigAccountIfExists(accountArg);
    if (!account) {
      return failWithError(
        lib.sensitiveAccount.errors.accountNotFound(
          accountArg,
          getConfigFilePath()
        )
      );
    }
    return account;
  }

  if (!canPromptUser(false)) {
    return failWithError(
      lib.sensitiveAccount.errors.accountRequired(commandName)
    );
  }

  const accountId = await selectAccountFromConfig(selectPrompt);
  return getConfigAccountById(accountId);
}

export async function confirmSensitiveAccountOperation({
  accountId,
  operation,
  formatOutputAsJson = false,
  warning,
  confirmationRequired,
}: ConfirmSensitiveAccountOperationOptions): Promise<void> {
  if (!isSensitiveAccount(accountId)) {
    return;
  }

  if (!canPromptUser(formatOutputAsJson)) {
    return failWithError(
      getConfirmationRequiredMessage({
        accountId,
        formatOutputAsJson,
        customMessage: confirmationRequired,
      })
    );
  }

  uiLogger.warn(warning ?? lib.sensitiveAccount.warning(accountId));

  const confirmed = await confirmPrompt(
    lib.sensitiveAccount.prompt(operation, accountId),
    { defaultAnswer: false }
  );

  if (!confirmed) {
    uiLogger.log(lib.sensitiveAccount.cancelled);
    throw new PromptExitError(
      lib.sensitiveAccount.cancelled,
      EXIT_CODES.SUCCESS
    );
  }
}
