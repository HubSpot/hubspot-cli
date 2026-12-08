import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  AccountTargetCandidate,
  DiscoverAccountTargetsResult,
} from '../../../types/AccountTargets.js';
import { isSensitiveAccount } from '../../../lib/sensitiveAccount.js';
import { uiAccountDescription } from '../../../lib/ui/index.js';
import { McpToolResponse } from '../../types.js';
import { formatErrorTextContents } from '../../utils/content.js';
import {
  canElicit,
  enumField,
  requestElicitation,
} from '../../utils/elicitation.js';
import { McpLogger } from '../../utils/logger.js';

type SensitiveGuardOptions = {
  targets: DiscoverAccountTargetsResult;
  action: string;
  toolName: string;
};

export type ChooseAccountResult =
  { targets: DiscoverAccountTargetsResult } | { response: McpToolResponse };

function formatAccountChoice({ accountId }: AccountTargetCandidate): string {
  return uiAccountDescription(accountId, false);
}

function failWithMessage(
  logger: McpLogger,
  toolName: string,
  message: string
): Promise<McpToolResponse> {
  logger.error(toolName, message);
  return formatErrorTextContents(message);
}

function refuseAccount(
  logger: McpLogger,
  {
    accountId,
    action,
    toolName,
  }: { accountId: number; action: string; toolName: string }
): Promise<McpToolResponse> {
  const account = uiAccountDescription(accountId, false);
  return failWithMessage(
    logger,
    toolName,
    `${action} targets sensitive account ${account}, so ${toolName} did not run. Sensitive accounts can only be changed from an interactive terminal, where the user confirms each change. Tell the user to run the matching hs command in their terminal. Do not call ${toolName} again, do not try another way to make this change, and do not unmark the account.`
  );
}

// On a project with profiles the profile decides the account, so discovery
// ignores the account argument. Fail instead of quietly using another account.
export function rejectAccountForProfileProject(
  logger: McpLogger,
  {
    toolName,
    canSelectProfile,
  }: { toolName: string; canSelectProfile: boolean }
): Promise<McpToolResponse> {
  const nextStep = canSelectProfile
    ? 'Call it again without the account argument and with the profile argument set to the profile for that account.'
    : 'Call it again without the account argument. This tool cannot choose a profile, so for a specific account the user has to run the hs command in a terminal with --profile.';
  return failWithMessage(
    logger,
    toolName,
    `${toolName} did not run. This project uses profiles, so the profile decides the account and the account argument cannot be used. ${nextStep}`
  );
}

// Sensitive accounts always need a confirmation that --force cannot skip, and
// an MCP tool cannot show one that the model cannot answer for itself. So the
// tool refuses outright and offers no flag or confirmation to get around that.
// Only the account the user chose (the recommended one) counts. When there is
// none, hs picks the account itself and its own check still applies.
export async function refuseSensitiveTargets(
  logger: McpLogger,
  { targets: { recommended }, action, toolName }: SensitiveGuardOptions
): Promise<McpToolResponse | undefined> {
  if (!recommended || !isSensitiveAccount(recommended.accountId)) {
    return undefined;
  }
  return refuseAccount(logger, {
    accountId: recommended.accountId,
    action,
    toolName,
  });
}

// Discovery does not recommend a sensitive account the user did not name, so
// when the default is one, the user picks another account here instead. The
// user always picks, even when only one other account exists. A sensitive
// account never appears in the list, so the only way to land on one is to
// name it, and refuseSensitiveTargets then refuses it.
export async function chooseAccountWhenDefaultIsSensitive(
  mcpServer: McpServer,
  logger: McpLogger,
  { targets, action, toolName }: SensitiveGuardOptions
): Promise<ChooseAccountResult> {
  const { skippedSensitive, candidates } = targets;
  if (!skippedSensitive) {
    return { targets };
  }

  const options = candidates.filter(
    ({ accountId }) => !isSensitiveAccount(accountId)
  );
  if (options.length === 0) {
    return {
      response: await refuseAccount(logger, {
        accountId: skippedSensitive.accountId,
        action,
        toolName,
      }),
    };
  }

  const sensitiveAccount = formatAccountChoice(skippedSensitive);
  const elicitation = await requestElicitation(
    mcpServer,
    {
      message: `${action} would use sensitive account ${sensitiveAccount}, which can only be changed from an interactive terminal. Select another account to use.`,
      fields: {
        account: enumField(
          'HubSpot account',
          'The account to use instead.',
          options.map(({ accountId }) => String(accountId)),
          options.map(formatAccountChoice)
        ),
      },
      required: ['account'],
    },
    logger
  );

  const chosen = options.find(
    ({ accountId }) =>
      elicitation?.action === 'accept' &&
      String(accountId) === elicitation.content?.account
  );
  if (chosen) {
    return { targets: { candidates, recommended: chosen } };
  }

  if (canElicit(mcpServer)) {
    return {
      response: await failWithMessage(
        logger,
        toolName,
        `The user did not choose another account instead of sensitive account ${sensitiveAccount}, so ${toolName} did not run. Tell the user that the action was canceled. Do not ask the user to choose again, and do not call ${toolName} again unless the user asks.`
      ),
    };
  }

  const choices = options
    .map(
      candidate =>
        `${formatAccountChoice(candidate)} (account: ${candidate.accountId})`
    )
    .join(', ');
  return {
    response: await failWithMessage(
      logger,
      toolName,
      `${action} would use sensitive account ${sensitiveAccount}, which can only be changed from an interactive terminal, so ${toolName} did not run. Ask the user which account to use instead, then call ${toolName} again with the account argument set to the ID of one of these: ${choices}.`
    ),
  };
}
