import { uiLogger } from '../ui/logger.js';
import { commands } from '../../lang/en.js';
import { promptUser } from '../prompts/promptUtils.js';
import SpinniesManager from '../ui/SpinniesManager.js';
import { logError, getErrorMessage } from '../errorHandlers/index.js';
import { execAsync } from '../../mcp-server/utils/command.js';
import {
  MCP_CLIENTS,
  MCP_SERVER_NAME,
  McpClientId,
  getMcpClientPathSegments,
} from './clients.js';
import { MCP_SKILLS, SKILLS_SOURCE_DIR, installSkills } from './skills.js';

import path from 'path';
import os from 'os';
import fs from 'fs-extra';
import { existsSync } from 'fs';
import semver from 'semver';

const mcpServerName = MCP_SERVER_NAME;

const claudeCode: McpClientId = 'claude';
const cursor: McpClientId = 'cursor';
const devin: McpClientId = 'devin';
const vscode: McpClientId = 'vscode';
const codex: McpClientId = 'codex';
const opencode: McpClientId = 'opencode';

const OTHER_TOOL = 'other';
const MINIMUM_VSCODE_VERSION = '1.99.0';
const MINIMUM_OPENCODE_GLOBAL_FLAG_VERSION = '2.0.0';
const OPENCODE_VERSION_LINE_PATTERN = /^(?:opencode\s+)?v?(\d+\.\d+\.\d+\S*)$/;

const clientLabels: Record<McpClientId, string> = {
  codex: commands.mcp.setup.codex,
  claude: commands.mcp.setup.claudeCode,
  cursor: commands.mcp.setup.cursor,
  devin: commands.mcp.setup.devin,
  opencode: commands.mcp.setup.opencode,
  vscode: commands.mcp.setup.vsCode,
};

export const supportedTools = [
  ...MCP_CLIENTS.map(client => ({
    name: clientLabels[client.id],
    value: client.id,
  })),
  { name: commands.mcp.setup.other, value: OTHER_TOOL },
];

interface McpCommand {
  command: string;
  args: string[];
  env?: Record<string, string>;
}

const defaultMcpCommand: McpCommand = {
  command: 'hs',
  args: ['mcp', 'start'],
};

interface ConfigureMcpServerOptions {
  targets?: string[];
  standalone?: boolean;
  cliVersion?: string;
  skills?: string[];
}

interface ConfigureMcpServerResult {
  configuredTargets: McpClientId[];
  selectedSkills: string[];
}

export async function configureMcpServer(
  options: ConfigureMcpServerOptions
): Promise<ConfigureMcpServerResult> {
  try {
    const { targets, standalone, cliVersion: cliVersionFlag, skills } = options;

    let derivedTargets: string[] = [];
    if (!targets || targets.length === 0) {
      const { selectedTargets } = await promptUser({
        name: 'selectedTargets',
        type: 'checkbox',
        message: commands.mcp.setup.prompts.targets,
        choices: supportedTools,
        pageSize: supportedTools.length,
        validate: (choices: string[]) => {
          return choices.length === 0
            ? commands.mcp.setup.prompts.targetsRequired
            : true;
        },
      });
      derivedTargets = selectedTargets;
    } else {
      derivedTargets = targets;
    }

    const onlyOther =
      derivedTargets.length === 1 && derivedTargets[0] === OTHER_TOOL;

    let useStandaloneMode = onlyOther ? false : standalone;

    if (useStandaloneMode === undefined) {
      const response = await promptUser<{ useStandaloneMode: boolean }>({
        name: 'useStandaloneMode',
        type: 'confirm',
        message: commands.mcp.setup.prompts.standaloneMode,
        default: false,
      });
      useStandaloneMode = response.useStandaloneMode;
    }

    let cliVersion = '';
    if (useStandaloneMode) {
      if (cliVersionFlag !== undefined) {
        cliVersion = cliVersionFlag;
      } else {
        const response = await promptUser<{ cliVersion: string }>({
          name: 'cliVersion',
          type: 'input',
          message: commands.mcp.setup.prompts.cliVersion,
          validate: (v: string) =>
            !v || /^[\d]+\.[\d]+\.[\d]+([-+][\w.]+)?$/.test(v.trim())
              ? true
              : 'Please enter a valid semver version (e.g. 8.0.1) or leave blank for latest.',
        });
        cliVersion = response.cliVersion;
      }
    }

    const configuredTargets = derivedTargets.filter(
      (target): target is McpClientId => target !== OTHER_TOOL
    );

    let selectedSkills = configuredTargets.length > 0 ? skills : [];

    if (selectedSkills === undefined) {
      const response = await promptUser<{ selectedSkills: string[] }>({
        name: 'selectedSkills',
        type: 'checkbox',
        message: commands.mcp.setup.prompts.selectSkills,
        choices: MCP_SKILLS.map(skill => ({
          name: `${skill.name} - ${skill.description}`,
          value: skill.name,
        })),
      });
      selectedSkills = response.selectedSkills;
    }

    const cliPackage = cliVersion
      ? `@hubspot/cli@${cliVersion}`
      : '@hubspot/cli';

    const standaloneEnv: Record<string, string> = {
      HUBSPOT_MCP_STANDALONE: 'true',
    };
    if (cliVersion) {
      standaloneEnv.HUBSPOT_CLI_VERSION = cliVersion;
    }

    const mcpCommand: McpCommand = useStandaloneMode
      ? {
          command: 'npx',
          args: ['-y', '-p', cliPackage, 'hs', 'mcp', 'start'],
          env: standaloneEnv,
        }
      : defaultMcpCommand;

    if (derivedTargets.includes(claudeCode)) {
      await runSetupFunction(() => setupClaudeCode(mcpCommand));
    }

    if (derivedTargets.includes(cursor)) {
      await runSetupFunction(() => setupCursor(mcpCommand));
    }

    if (derivedTargets.includes(devin)) {
      await runSetupFunction(() => setupDevin(mcpCommand));
    }

    if (derivedTargets.includes(vscode)) {
      await runSetupFunction(() => setupVsCode(mcpCommand));
    }

    if (derivedTargets.includes(codex)) {
      await runSetupFunction(() => setupCodex(mcpCommand));
    }

    if (derivedTargets.includes(opencode)) {
      await runSetupFunction(() => setupOpenCode(mcpCommand));
    }

    if (selectedSkills.length > 0) {
      await runSetupFunction(() =>
        installSkills(configuredTargets, selectedSkills)
      );
    }

    if (derivedTargets.includes(OTHER_TOOL)) {
      logOtherToolInstructions(mcpCommand);
    }

    if (configuredTargets.length > 0) {
      uiLogger.info(commands.mcp.setup.success(configuredTargets));
    }

    return { configuredTargets, selectedSkills };
  } catch (error) {
    SpinniesManager.fail('mcpSetup', {
      text: commands.mcp.setup.spinners.failedToConfigure,
    });
    throw error;
  }
}

async function runSetupFunction(
  func: () => Promise<boolean> | boolean
): Promise<void> {
  const result = await func();
  if (!result) {
    throw new Error();
  }
}

interface SetupConfig {
  configPath: string;
  configuringMessage: string;
  configuredMessage: string;
  failedMessage: string;
  createDirectoryIfMissing?: boolean;
  mcpCommand: McpCommand;
}

function setupMcpConfigFile(config: SetupConfig): boolean {
  try {
    SpinniesManager.add('spinner', {
      text: config.configuringMessage,
    });

    if (!existsSync(config.configPath)) {
      fs.writeFileSync(config.configPath, JSON.stringify({}, null, 2));
    }

    let mcpConfig: { mcpServers?: Record<string, unknown> } = {};

    let configContent;
    try {
      configContent = fs.readFileSync(config.configPath, 'utf8');
    } catch (error) {
      SpinniesManager.fail('spinner', {
        text: config.failedMessage,
      });
      logError(error);
      return false;
    }

    try {
      // In the event the file exists, but is empty, initialize it to and empty object
      if (configContent.trim() === '') {
        mcpConfig = {};
      } else {
        mcpConfig = JSON.parse(configContent);
      }
    } catch (error) {
      SpinniesManager.fail('spinner', {
        text: config.failedMessage,
      });
      uiLogger.error(
        commands.mcp.setup.errors.errorParsingJsonFIle(
          config.configPath,
          getErrorMessage(error)
        )
      );
      return false;
    }

    // Initialize mcpServers if it doesn't exist
    if (!mcpConfig.mcpServers) {
      mcpConfig.mcpServers = {};
    }

    mcpConfig.mcpServers[mcpServerName] = config.mcpCommand;

    // Write the updated config
    fs.writeFileSync(config.configPath, JSON.stringify(mcpConfig, null, 2));

    SpinniesManager.succeed('spinner', {
      text: config.configuredMessage,
    });
    return true;
  } catch (error) {
    SpinniesManager.fail('spinner', {
      text: config.failedMessage,
    });
    logError(error);
    return false;
  }
}

export async function setupVsCode(
  mcpCommand: McpCommand = defaultMcpCommand
): Promise<boolean> {
  const commandWithAgent = buildCommandWithAgentString(mcpCommand, vscode);

  try {
    SpinniesManager.add('vsCode', {
      text: commands.mcp.setup.spinners.configuringVsCode,
    });

    const { stdout } = await execAsync('code --version');
    const version = stdout.trim().split('\n')[0];
    if (!semver.gte(version, MINIMUM_VSCODE_VERSION)) {
      SpinniesManager.fail('vsCode', {
        text: commands.mcp.setup.spinners.vsCodeVersionUnsupported,
      });
      return false;
    }

    const configObject: Record<string, unknown> = {
      name: mcpServerName,
      ...commandWithAgent,
    };

    const mcpConfig = JSON.stringify(configObject);

    await execAsync(`code --add-mcp ${JSON.stringify(mcpConfig)}`);

    SpinniesManager.succeed('vsCode', {
      text: commands.mcp.setup.spinners.configuredVsCode,
    });
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('code: command not found')
    ) {
      SpinniesManager.fail('vsCode', {
        text: commands.mcp.setup.spinners.vsCodeNotFound,
      });
    } else {
      SpinniesManager.fail('vsCode', {
        text: commands.mcp.setup.spinners.failedToConfigureVsCode,
      });
      logError(error);
    }
    return false;
  }
}

export async function setupClaudeCode(
  mcpCommand: McpCommand = defaultMcpCommand
): Promise<boolean> {
  SpinniesManager.add('claudeCode', {
    text: commands.mcp.setup.spinners.configuringClaudeCode,
  });

  try {
    // Check if claude command is available
    await execAsync('claude --version');
  } catch (e) {
    SpinniesManager.fail('claudeCode', {
      text: commands.mcp.setup.spinners.claudeCodeNotFound,
    });
    return false;
  }

  try {
    // Run claude mcp add command
    const commandWithAgent = buildCommandWithAgentString(
      mcpCommand,
      claudeCode
    );

    const configObject: Record<string, unknown> = {
      type: 'stdio',
      ...commandWithAgent,
    };

    const mcpConfig = JSON.stringify(configObject);

    const { stdout } = await execAsync('claude mcp list');

    if (stdout.includes(mcpServerName)) {
      SpinniesManager.update('claudeCode', {
        text: commands.mcp.setup.spinners.alreadyInstalled,
      });
      await execAsync(`claude mcp remove "${mcpServerName}" --scope user`);
    }

    await execAsync(
      `claude mcp add-json "${mcpServerName}" ${JSON.stringify(mcpConfig)} --scope user`
    );

    SpinniesManager.succeed('claudeCode', {
      text: commands.mcp.setup.spinners.configuredClaudeCode,
    });
    return true;
  } catch (error) {
    SpinniesManager.fail('claudeCode', {
      text: commands.mcp.setup.spinners.claudeCodeInstallFailed,
    });
    logError(error);
    return false;
  }
}

export function setupCursor(
  mcpCommand: McpCommand = defaultMcpCommand
): boolean {
  const cursorConfigPath = path.join(
    os.homedir(),
    ...getMcpClientPathSegments(cursor)
  );

  return setupMcpConfigFile({
    configPath: cursorConfigPath,
    configuringMessage: commands.mcp.setup.spinners.configuringCursor,
    configuredMessage: commands.mcp.setup.spinners.configuredCursor,
    failedMessage: commands.mcp.setup.spinners.failedToConfigureCursor,
    mcpCommand: buildCommandWithAgentString(mcpCommand, cursor),
  });
}

export function setupDevin(
  mcpCommand: McpCommand = defaultMcpCommand
): boolean {
  const devinConfigPath = path.join(
    os.homedir(),
    ...getMcpClientPathSegments(devin)
  );

  return setupMcpConfigFile({
    configPath: devinConfigPath,
    configuringMessage: commands.mcp.setup.spinners.configuringDevin,
    configuredMessage: commands.mcp.setup.spinners.configuredDevin,
    failedMessage: commands.mcp.setup.spinners.failedToConfigureDevin,
    mcpCommand: buildCommandWithAgentString(mcpCommand, devin),
  });
}

export async function setupCodex(
  mcpCommand: McpCommand = defaultMcpCommand
): Promise<boolean> {
  try {
    SpinniesManager.add('codexSpinner', {
      text: commands.mcp.setup.spinners.configuringCodex,
    });

    try {
      // Check if codex command is available
      await execAsync('codex --version');
    } catch (error) {
      SpinniesManager.fail('codexSpinner', {
        text: commands.mcp.setup.spinners.codexNotFound,
      });
      return false;
    }

    const mcpCommandWithAgent = buildCommandWithAgentString(mcpCommand, codex);

    await execAsync(
      `codex mcp add "${mcpServerName}"${buildEnvFlagString(mcpCommand)} -- ${mcpCommandWithAgent.command} ${mcpCommandWithAgent.args.join(' ')}`
    );

    SpinniesManager.succeed('codexSpinner', {
      text: commands.mcp.setup.spinners.configuredCodex,
    });
    return true;
  } catch (error) {
    SpinniesManager.fail('codexSpinner', {
      text: commands.mcp.setup.spinners.codexInstallFailed,
    });
    logError(error);
    return false;
  }
}

export async function setupOpenCode(
  mcpCommand: McpCommand = defaultMcpCommand
): Promise<boolean> {
  try {
    SpinniesManager.add('openCodeSpinner', {
      text: commands.mcp.setup.spinners.configuringOpenCode,
    });

    let versionOutput: string;
    try {
      const { stdout } = await execAsync('opencode --version');
      versionOutput = stdout;
    } catch (error) {
      SpinniesManager.fail('openCodeSpinner', {
        text: commands.mcp.setup.spinners.openCodeNotFound,
      });
      return false;
    }

    const openCodeVersion = parseOpenCodeVersion(versionOutput);
    const mcpCommandWithAgent = buildCommandWithAgentString(
      mcpCommand,
      opencode
    );

    await execAsync(
      `opencode mcp add "${mcpServerName}"${getOpenCodeGlobalFlag(openCodeVersion)}${buildEnvFlagString(mcpCommand)} -- ${mcpCommandWithAgent.command} ${mcpCommandWithAgent.args.join(' ')}`
    );

    SpinniesManager.succeed('openCodeSpinner', {
      text: commands.mcp.setup.spinners.configuredOpenCode,
    });
    if (!openCodeVersion) {
      uiLogger.warn(commands.mcp.setup.warnings.openCodeVersionUnknown);
    }
    return true;
  } catch (error) {
    SpinniesManager.fail('openCodeSpinner', {
      text: commands.mcp.setup.spinners.openCodeInstallFailed,
    });
    logError(error);
    return false;
  }
}

function logOtherToolInstructions(mcpCommand: McpCommand): void {
  const { otherInstructions } = commands.mcp.setup;

  uiLogger.log('');
  uiLogger.log(otherInstructions.header);
  uiLogger.log(otherInstructions.docsNote);
  uiLogger.log('');
  uiLogger.log(`  ${otherInstructions.commandLabel}`);
  uiLogger.log(`    ${mcpCommand.command} ${mcpCommand.args.join(' ')}`);
  uiLogger.log('');
  uiLogger.log(`  ${otherInstructions.jsonLabel}`);
  uiLogger.log('');

  const jsonConfig = {
    mcpServers: {
      [mcpServerName]: mcpCommand,
    },
  };
  const indented = JSON.stringify(jsonConfig, null, 2)
    .split('\n')
    .map(line => `    ${line}`)
    .join('\n');
  uiLogger.log(indented);
  uiLogger.log('');
  uiLogger.log(otherInstructions.skillsNote(SKILLS_SOURCE_DIR));
  uiLogger.log('');
}

function buildCommandWithAgentString(
  mcpCommand: McpCommand,
  agent: string
): McpCommand {
  const mcpCommandCopy = structuredClone(mcpCommand);
  mcpCommandCopy.args.push('--ai-agent', agent);
  return mcpCommandCopy;
}

function parseOpenCodeVersion(versionOutput: string): string | null {
  const lines = versionOutput.split('\n').reverse();
  for (const line of lines) {
    const match = line.trim().match(OPENCODE_VERSION_LINE_PATTERN);
    if (match) {
      return semver.valid(match[1]);
    }
  }
  return null;
}

function getOpenCodeGlobalFlag(version: string | null): string {
  if (!version) {
    return '';
  }
  if (semver.lt(version, MINIMUM_OPENCODE_GLOBAL_FLAG_VERSION)) {
    return '';
  }
  return ' --global';
}

function buildEnvFlagString(mcpCommand: McpCommand): string {
  const envFlags: string[] = [];
  if (mcpCommand.env) {
    const env = Object.entries(mcpCommand.env);
    env.forEach(([key, value]) => {
      envFlags.push(`--env ${key}="${value}"`);
    });
  }
  if (envFlags.length === 0) {
    return '';
  }
  return ` ${envFlags.join(' ')}`;
}
