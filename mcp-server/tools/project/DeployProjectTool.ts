import { McpToolResponse } from '../../types.js';
import { Tool, ToolExtra } from '../../Tool.js';
import {
  McpServer,
  RegisteredTool,
} from '@modelcontextprotocol/sdk/server/mcp.js';
import { McpLogger } from '../../utils/logger.js';
import { z } from 'zod';
import { HubSpotCommand } from '../../utils/command.js';

import {
  absoluteProjectPath,
  accountToChange,
  confirmProductionAccount,
} from './constants.js';
import {
  formatErrorTextContents,
  formatTextContents,
} from '../../utils/content.js';
import { setupHubSpotConfig } from '../../utils/config.js';
import { parseCommandJsonOutput } from '../../utils/json.js';
import { ProjectDeploySchema } from '../../../lib/jsonOutput/projectDeploy.js';
import { getProjectConfig } from '../../../lib/projects/config.js';
import { ACCOUNT_TARGET_SELECTION_SOURCES } from '../../../types/AccountTargets.js';
import { discoverAccountTargets } from '../../../lib/accountTargetDiscovery.js';
import {
  confirmProductionTargets,
  setTargetAccount,
} from './productionConfirmation.js';
import {
  chooseAccountWhenDefaultIsSensitive,
  refuseSensitiveTargets,
  rejectAccountForProfileProject,
} from './sensitiveAccountGuard.js';

const inputSchema = {
  absoluteProjectPath,
  buildNumber: z
    .optional(z.number())
    .describe(
      'The build number to deploy. This can be found in the project details page using `hs project open`. If omitted, the tool deploys nothing and returns the recent builds, so you can ask the user which one to deploy.'
    ),
  account: accountToChange,
  confirmProductionAccount,
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const inputSchemaZodObject = z.object({
  ...inputSchema,
});

type InputSchemaType = z.infer<typeof inputSchemaZodObject>;

const toolName: string = 'deploy-project';

export class DeployProjectTool extends Tool<InputSchemaType> {
  constructor(mcpServer: McpServer, logger: McpLogger) {
    super(mcpServer, logger, toolName);
  }
  async handler(
    {
      absoluteProjectPath,
      buildNumber,
      account,
      confirmProductionAccount,
    }: InputSchemaType,
    extra?: ToolExtra
  ): Promise<McpToolResponse> {
    setupHubSpotConfig(absoluteProjectPath);

    const { projectDir, projectConfig } = getProjectConfig(absoluteProjectPath);
    const discoveredTargets = await discoverAccountTargets({
      projectDir,
      projectConfig,
      explicitAccount: account,
      skipSensitiveRecommendation: true,
    });

    const usesProfiles = discoveredTargets.candidates.some(
      candidate => candidate.source === ACCOUNT_TARGET_SELECTION_SOURCES.PROFILE
    );

    if (account && usesProfiles) {
      return rejectAccountForProfileProject(this.logger, {
        toolName,
        canSelectProfile: false,
      });
    }

    const action = buildNumber
      ? `Deploy build #${buildNumber}`
      : `Deploy ${projectConfig.name}`;

    const choice = await chooseAccountWhenDefaultIsSensitive(
      this.mcpServer,
      this.logger,
      { targets: discoveredTargets, action, toolName }
    );

    if ('response' in choice) {
      return choice.response;
    }

    const { targets } = choice;

    const sensitiveResponse = await refuseSensitiveTargets(this.logger, {
      targets,
      action,
      toolName,
    });

    if (sensitiveResponse) {
      return sensitiveResponse;
    }

    if (!buildNumber) {
      const listBuildsCommand = new HubSpotCommand('project list-builds', [
        { name: 'limit', value: 100 },
      ]);
      setTargetAccount(listBuildsCommand, targets);

      const { stdout } = await this.runCommand(
        absoluteProjectPath,
        listBuildsCommand,
        extra
      );
      return formatErrorTextContents(
        `Ask the user which build number they would like to deploy?  Build information: ${stdout}`
      );
    }

    const blockedResponse = await confirmProductionTargets(
      this.mcpServer,
      this.logger,
      {
        targets,
        action: `Deploy build #${buildNumber}`,
        toolName,
        confirmedInConversation: confirmProductionAccount,
      }
    );

    if (blockedResponse) {
      return blockedResponse;
    }

    const command = new HubSpotCommand('project deploy', [
      { name: 'build', value: buildNumber },
      { name: 'json', value: true },
    ]);
    setTargetAccount(command, targets);

    const { stdout, stderr } = await this.runCommand(
      absoluteProjectPath,
      command,
      extra
    );

    const response = await formatTextContents(stdout, stderr);

    response.structuredContent =
      parseCommandJsonOutput(
        stdout,
        ProjectDeploySchema,
        this.logger,
        toolName
      ) ?? {};

    return response;
  }

  register(): RegisteredTool {
    return this.mcpServer.registerTool(
      toolName,
      {
        title: 'Deploy a build of HubSpot Project',
        description:
          'Takes a build number and a project name and deploys that build of the project. DO NOT run this tool unless the user specifies they would like to deploy the project. Deploys to production accounts require confirmation from the user. Accounts marked sensitive are never changed by this tool. If the default account is marked sensitive, the tool asks the user to choose a different account. If the chosen account is marked sensitive, the tool refuses and the user must run the hs command in their own terminal. If you do not know the project path, use the find-projects tool first to locate HubSpot projects in the workspace.',
        inputSchema,
        outputSchema: ProjectDeploySchema.shape,
        annotations: {
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      (input, extra) => this.wrappedHandler(input, extra)
    );
  }
}
