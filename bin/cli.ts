#!/usr/bin/env node

import yargs, { Argv } from 'yargs';
import { logError, debugError } from '../lib/errorHandlers/index.js';
import { setCLILogLevel, getCommandName } from '../lib/commonOpts.js';
import {
  trackHelpUsage,
  trackConvertFieldsUsage,
} from '../lib/usageTracking.js';
import { EXIT_CODES } from '../lib/enums/exitCodes.js';
import {
  validateConfigMiddleware,
  injectAccountIdMiddleware,
  validateAccountOptions,
  handleCustomConfigLocationMiddleware,
} from '../lib/middleware/configMiddleware.js';
import { autoUpdateCLI } from '../lib/middleware/autoUpdateMiddleware.js';
import { checkAndWarnGitInclusionMiddleware } from '../lib/middleware/gitMiddleware.js';
import { performChecks } from '../lib/middleware/yargsChecksMiddleware.js';
import { setRequestHeaders } from '../lib/middleware/requestMiddleware.js';
import { checkFireAlarms } from '../lib/middleware/fireAlarmMiddleware.js';
import { checkDeprecationWarning } from '../lib/middleware/deprecationWarningMiddleware.js';
import { checkHsAccountDeprecationWarning } from '../lib/middleware/hsAccountDeprecationMiddleware.js';
import { handleDisableUsageTracking } from '../lib/middleware/usageTrackingMiddleware.js';

import initCommand from '../commands/init.js';
import hubdbCommand from '../commands/hubdb.js';
import authCommand from '../commands/auth.js';
import filemanagerCommand from '../commands/filemanager.js';
import secretCommands from '../commands/secret.js';
import customObjectCommand from '../commands/customObject.js';
import openCommand from '../commands/open.js';
import projectCommands from '../commands/project.js';
import configCommand from '../commands/config.js';
import accountCommands from '../commands/account.js';
import sandboxesCommand from '../commands/sandbox.js';
import cmsCommand from '../commands/cms.js';
import feedbackCommand from '../commands/feedback.js';
import doctorCommand from '../commands/doctor.js';
import completionCommand from '../commands/completion.js';
import appCommand from '../commands/app.js';
import testAccountCommands from '../commands/testAccount.js';
import getStartedCommand from '../commands/getStarted.js';
import mcpCommand from '../commands/mcp.js';
import upgradeCommand from '../commands/upgrade.js';
import apiCommand from '../commands/api.js';
import { uiLogger } from '../lib/ui/logger.js';
import { lib } from '../lang/en.js';
import { initializeSpinniesManager } from '../lib/middleware/spinniesMiddleware.js';
import { addCommandSuggestions } from '../lib/commandSuggestion.js';
import { pkg } from '../lib/jsonLoader.js';
import { parseYargsOrExit } from '../lib/yargs/parseYargsOrExit.js';
import { getRootAgentHelp, recordCommands } from '../lib/agentHelp.js';
import { hasFlag } from '../lib/utils/hasFlag.js';

function getTerminalWidth(): number {
  const width = yargs().terminalWidth();

  if (width >= 100) return width * 0.9;

  return width;
}

function handleFailure(msg: string | null, err: unknown, yargs: Argv): never {
  if (msg) {
    uiLogger.error(msg);
  } else if (err) {
    logError(err);
  }

  if (msg === null && !err) {
    // Required so running `hs` without a command shows the help
    yargs.showHelp('log');
    process.exit(EXIT_CODES.SUCCESS);
  } else {
    process.exit(EXIT_CODES.ERROR);
  }
}

const isAgentHelp = hasFlag('agent-help');
const isRootAgentHelp =
  isAgentHelp && process.argv.slice(2).every(arg => arg.startsWith('-'));

// --agent-help shows the normal help, so the command never runs. Some
// builders read process.argv directly, so --help goes there too.
if (isAgentHelp) {
  process.argv.splice(process.argv.indexOf('--agent-help') + 1, 0, '--help');
}

const rootYargs = yargs(process.argv.slice(2));
const rootCommands = isRootAgentHelp ? recordCommands(rootYargs) : [];

const argv = rootYargs
  .usage('The command line interface to interact with HubSpot.')
  .middleware([
    setCLILogLevel,
    setRequestHeaders,
    handleCustomConfigLocationMiddleware,
    handleDisableUsageTracking,
    injectAccountIdMiddleware,
    validateConfigMiddleware,
    autoUpdateCLI,
    checkDeprecationWarning,
    checkHsAccountDeprecationWarning,
    checkAndWarnGitInclusionMiddleware,
    validateAccountOptions,
    checkFireAlarms,
    initializeSpinniesManager,
  ])
  .exitProcess(false)
  .option('noHyperlinks', {
    default: false,
    describe: 'prevent hyperlinks from displaying in the ui',
    hidden: true,
    type: 'boolean',
  })
  .option('color', {
    default: true,
    describe: lib.commonOpts.options.color,
    type: 'boolean',
  })
  .option('noColor', {
    default: false,
    hidden: true,
    type: 'boolean',
  })
  .option('disable-usage-tracking', {
    default: false,
    hidden: true,
    type: 'boolean',
  })
  .option('agent-help', {
    describe: lib.commonOpts.options.agentHelp,
    type: 'boolean',
  })
  .check(performChecks)
  // Getting started / important
  .command(getStartedCommand)
  .command(feedbackCommand)

  // Config/Account management
  .command(authCommand)
  .command(initCommand)
  .command(configCommand)
  .command(accountCommands)
  .command(testAccountCommands)
  .command(sandboxesCommand)
  .command(secretCommands)
  .command(openCommand)

  // Project commands
  .command(projectCommands)
  .command(appCommand)

  // CMS Commands
  .command(cmsCommand)
  .command(hubdbCommand)
  .command(filemanagerCommand)

  // Misc commands
  .command(apiCommand)
  .command(customObjectCommand)
  .command(completionCommand)
  .command(doctorCommand)
  .command(mcpCommand)
  .command(upgradeCommand);

if (isRootAgentHelp) {
  argv.epilogue(await getRootAgentHelp(rootCommands));
}

const parser = addCommandSuggestions(argv)
  .help()
  .alias('h', 'help')
  .version(pkg.version)
  .alias('v', 'version')
  .recommendCommands()
  .demandCommand(1, '')
  .wrap(getTerminalWidth())
  .strict();

const argvWithSuggestions = await parseYargsOrExit(parser, handleFailure);

if ('help' in argvWithSuggestions && argvWithSuggestions.help !== undefined) {
  (async () => {
    await trackHelpUsage(getCommandName(argvWithSuggestions));
  })().catch(debugError);
}

if (
  'convertFields' in argvWithSuggestions &&
  argvWithSuggestions.convertFields !== undefined
) {
  (async () => {
    await trackConvertFieldsUsage(getCommandName(argvWithSuggestions));
  })().catch(debugError);
}
