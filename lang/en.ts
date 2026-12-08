import chalk from 'chalk';
import { mapToUserFriendlyName } from '@hubspot/project-parsing-lib/transform';
import { PLATFORM_VERSIONS } from '@hubspot/project-parsing-lib/constants';
import { PERSONAL_ACCESS_KEY_AUTH_METHOD } from '@hubspot/local-dev-lib/constants/auth';
import {
  APP_AUTH_TYPES,
  APP_DISTRIBUTION_TYPES,
  CLI_SUPPORT_GUIDELINES_URL,
  FEEDBACK_SOURCE_ENV_VAR,
  LEGACY_PUBLIC_APP_FILE,
  LOCAL_DEV_DEFAULT_PORT,
  MAX_FEEDBACK_LENGTH,
  PROJECT_CONFIG_FILE,
  PROJECT_WITH_APP,
  SERVERLESS_SUNSET_CHANGELOG_URL,
} from '../lib/constants.js';
import {
  ARCHIVED_HUBSPOT_CONFIG_YAML_FILE_NAME,
  DEFAULT_HUBSPOT_CONFIG_YAML_FILE_NAME,
  GLOBAL_CONFIG_PATH,
} from '@hubspot/local-dev-lib/constants/config';
import {
  indent,
  UI_COLORS,
  uiAccountDescription,
  uiAuthCommandReference,
  uiBetaTag,
  uiCommandReference,
  uiDeprecatedTag,
  uiLink,
} from '../lib/ui/index.js';
import {
  getLocalDevUiUrl,
  getProjectDetailUrl,
  getProjectSettingsUrl,
} from '../lib/projects/urls.js';
import { getProductUpdatesUrl } from '../lib/links.js';
import { HubSpotConfigAccount } from '@hubspot/local-dev-lib/types/Accounts';
import { LocallyChangedComponents } from '../types/Projects.js';

const AGENT_HELP_EXIT_CODES =
  '0 means success. 1 means an error. 2 means a warning, for example a validation issue or JSON output that does not match its schema.';

const MIGRATION_SUPPORT_CUTOFF_NOTICE =
  'Automated platform version migrations beyond 2026.09 will not be supported.';

const HSACCOUNT_DEPRECATION_NOTICE = `.hsaccount is deprecated. Run ${uiCommandReference('hs account link')} to switch to the new linking model.`;

const SERVERLESS_SUNSET_NOTICE =
  'CMS serverless functions are being sunset. Creating them has ended, editing ends on November 17, 2026, and existing functions stop running on February 1, 2027.';
const SERVERLESS_CREATION_BLOCKED_NOTICE =
  'Serverless functions can no longer be created in the Design Manager. Build new serverless functions in Developer Projects instead.';
const SERVERLESS_CREATION_ENDED_NOTICE =
  'Creating serverless functions has ended.';
const SERVERLESS_CHANGELOG_LINK_TEXT =
  'Read more on the announcement and how to migrate your serverless functions to Developer Projects in the Developer Changelog.';

const LEGACY_CONFIG_REPLACEMENTS: [string, string][] = [
  ['hs account auth', 'Create the global config file and add accounts'],
  ['hs account link', 'Link accounts to a project directory'],
  ['hs config migrate', 'Migrate your existing config'],
];

function getLegacyConfigDeprecationMessage(command: string): string {
  const columnWidth =
    Math.max(...LEGACY_CONFIG_REPLACEMENTS.map(([name]) => name.length)) + 3;
  const replacements = LEGACY_CONFIG_REPLACEMENTS.map(
    ([name, description]) =>
      `${indent(1)}${uiCommandReference(name, false)}${' '.repeat(columnWidth - name.length)}${description}`
  );

  return `${uiCommandReference(command)} is being replaced as we move to global config.\n\n${replacements.join('\n')}`;
}

export const commands = {
  generalErrors: {
    srcIsProject: (src: string, command: string) =>
      `"${src}" is in a project folder. Did you mean "hs project ${command}"?`,
    validateConfigMiddleware: {
      missingConfigFile: `A HubSpot config file is required to run this command, but none was found. To create a new config file and authenticate a HubSpot account, run ${uiCommandReference('hs account auth')}`,
      configValidationFailed: (errors: string[]) =>
        `Your HubSpot config file is invalid. Please fix the following errors:\n - ${errors.join('\n- ')}`,
    },
  },
  getStarted: {
    describe:
      'A step-by-step command to get you started with a HubSpot project.',
    options: {
      dest: {
        describe: 'Directory where the project should be created',
      },
      name: {
        describe: 'Project name (cannot be changed)',
      },
      v2: {
        describe: 'Use the new v2 get-started experience',
      },
      templateSource: {
        describe:
          'Path to custom GitHub repository from which to create project template',
      },
    },
    v2: {
      unknownError: 'An unknown error occurred',
      startTitle: 'Welcome to the HubSpot Developer Platform!',
      guideOverview: (accountName: string) =>
        `This guide will walk you through deploying your first project to ${chalk.bold(accountName)}. To target a different account, exit this guide ${chalk.bold('(ctrl + c)')} and run ${uiCommandReference('hs account use')} before trying again.`,
      projects: 'Projects are used to build a variety of components.',
      runningProjectCreate: `Running \`${uiCommandReference('hs project create', false)}\` ...`,
      templateSourceFlag: '--template-source=',
      runningInstallDeps: `Running \`${uiCommandReference(
        'hs project install-deps',
        false
      )}\` to initialize dependencies ...`,
      installingDependenciesIn: (installPath: string) =>
        `Installing dependencies in ${installPath}`,
      createdProjectSuccess: (projectName: string, projectDest: string) =>
        `[SUCCESS] Project ${chalk.bold(projectName)} was successfully created in ${projectDest}`,
      pressEnterToContinueDeploy: (accountName: string) =>
        `Press ${chalk.bold('<enter>')} to deploy this project to ${chalk.bold(accountName)} ...`,
      uploadingProject: `Running \`${uiCommandReference('hs project upload', false)}\` to upload and deploy your project...`,
      uploadSuccess: '✓ Upload and deploy complete!',
      appDeployedReady:
        '🚀 Your new app is now deployed on HubSpot and ready to install!',
      appConfigDetails: 'App configuration details:',
      distribution: 'distribution',
      authType: 'auth type',
      checkOutConfig: (configPath: string) =>
        `Check out ${chalk.cyan(configPath)} for the full configuration.`,
      pressEnterToInstall: (accountName: string) =>
        `? Press ${chalk.bold('<enter>')} to continue installing and previewing this app in ${chalk.bold(accountName)}`,
      pressKeyToExit: `Press any key to exit...`,
      installingApp: (appName: string, accountName: string) =>
        `Installing ${chalk.bold(appName)} in ${chalk.bold(accountName)}...`,
      installInstructions: `We'll take you to your HubSpot account and walk you through installing your app.`,
      browserFailedToOpen: (url: string) =>
        `⚠️  Failed to open browser automatically. Please open this URL manually:\n${chalk.cyan(url)}`,
      pollingTimeout: (minutes: number) =>
        `⚠️  Installation polling timed out after ${minutes} minutes. The app may still be installing in the background.`,
      pressEnterToContinueSetup: `Press ${chalk.bold('<enter>')} to continue with card setup...`,
      prompts: {
        selectOptionV2: 'Choose a component type to get started',
        options: {
          app: 'App',
          cms: 'CMS assets',
          cmsTheme: 'CMS theme (coming soon)',
          cmsReactModule: 'CMS React module (coming soon)',
        },
      },
    },
    startTitle: 'Welcome to HubSpot Development!',
    verboseDescribe:
      'A step-by-step command to get you started with a HubSpot project.',
    startDescription:
      'You can use the HubSpot CLI to build apps, CMS themes, and more.\n',
    guideOverview: (accountName: string) =>
      `This guide will walk you through deploying your first project to ${chalk.bold(accountName)}.\nTo target a different account, exit this guide ${chalk.bold('(ctrl + c)')} and run ${uiCommandReference('hs account use')} before trying again.`,
    designManager:
      'To onboard with CMS, please visit the HubSpot Design Manager in your account and follow the checklist items.',
    openDesignManager: 'Click here to go to the HubSpot Design Manager',
    openDesignManagerPrompt: 'Open Design Manager in your browser?',
    openedDesignManager: 'Redirected to Design Manager!',
    developerOverviewBrowserOpenPrep:
      "We'll take you to your HubSpot account and walk you through installing and previewing your new app.",
    openInstallUrl: 'Open HubSpot to install your app in your account?',
    openedDeveloperOverview: 'HubSpot opened!',
    prompts: {
      selectOption: 'Are you looking to build apps or CMS assets?',
      selectOptionV2: 'Choose a component type to get started',
      options: {
        app: 'App',
        cms: 'CMS assets',
        cmsTheme: 'CMS theme (coming soon)',
        cmsReactModule: 'CMS React module (coming soon)',
      },
      uploadProject: (accountName: string) =>
        `Would you like to upload this project to account "${accountName}" now?`,
      projectCreated: {
        title: chalk.bold('Next steps:'),
        description: `Let's prepare and upload your project to HubSpot.\nYou can use ${uiCommandReference('hs project upload')} to ${chalk.bold('upload')} your project.`,
      },
    },
    logs: {
      appSelected: `We'll create a new project with a sample app for you.\nProjects are what you can use to create apps with HubSpot.\nUsually you'll use the ${uiCommandReference('hs project create')} command, but we'll go ahead and make one now.`,
      uploadingProject: 'Uploading your project to HubSpot...',
      uploadSuccess: 'Project uploaded successfully!',
      developerOverviewLink:
        'Open this link to navigate to your HubSpot developer portal',
      initialUploadMessage: 'Initial upload from get-started command',
    },
    errors: {
      uploadFailed: 'Failed to upload project to HubSpot.',
      configFileNotFound: 'Could not find project configuration for upload.',
      noAppsFound: 'No apps found after deployment.',
      uploadActionFailed: 'Upload failed',
      buildOrDeployFailed: 'Build or deploy failed',
      failedToUploadAndDeploy: 'Failed to upload and deploy project',
    },
  },
  completion: {
    describe:
      'Enable bash completion shortcuts for commands. Concat the generated script to your .bashrc, .bash_profile, or .zshrc file.',
    examples: {
      default: 'Generate shell completion scripts for the zsh shell',
    },
  },
  account: {
    describe: 'Commands for managing configured accounts.',
    subcommands: {
      auth: {
        describe: 'Configure authentication for your HubSpot account.',
        verboseDescribe: `Configure authentication for a HubSpot account. This will create or update the global config file at ${GLOBAL_CONFIG_PATH} that stores your account information.\n\nThe authentication method is ${chalk.bold(PERSONAL_ACCESS_KEY_AUTH_METHOD.value)}, which is an access token tied to a specific user account.\n\nGlobal configuration replaces ${DEFAULT_HUBSPOT_CONFIG_YAML_FILE_NAME}, and you will be prompted to migrate your existing config if one exists.`,
        options: {
          account: 'HubSpot account to authenticate',
          personalAccessKey: 'Enter existing personal access key',
          default: 'Set the authenticated account as the default account',
          name: 'Set a name for the account in the CLI config (cannot contain spaces)',
          useDefaultName:
            'Use the account name derived from the HubSpot portal name',
          sensitive: `Flag the account as sensitive. Commands that change a project always ask for confirmation on sensitive accounts, even when ${uiCommandReference('--force')} is passed, and the upload and deploy MCP tools will not run against them.`,
          link: 'Link the authenticated account to the current directory',
        },
        warnings: {
          sensitiveFlagKept: (accountId: number) =>
            `${uiAccountDescription(accountId)} is flagged as sensitive, so authenticating it did not remove the flag. Run ${uiCommandReference('hs account unmark-sensitive')} to remove it. That command asks you to confirm.`,
        },
        errors: {
          invalidAccountIdProvided: `--account must be a number.`,
          accountNameContainsSpaces: (
            accountName: string,
            suggestedName?: string
          ) =>
            suggestedName
              ? `The account name "${accountName}" cannot contain spaces. Try ${uiCommandReference(`--name ${suggestedName}`)}.`
              : `The account name "${accountName}" cannot contain spaces. Provide a name without spaces.`,
          failedToUpdateConfig:
            'Failed to update the configuration file. Please try again.',
          migrationNotConfirmed: `Did not migrate your configuration file. Run ${uiAuthCommandReference()} to update your existing config, or use ${uiCommandReference('hs config migrate')} to switch to the new global configuration.`,
          mergeNotConfirmed: `Did not merge configuration files. When you are ready to merge the deprecated config file with the global config file, run ${uiCommandReference('hs config migrate')}.`,
        },
        success: {
          configFileCreated: (configPath: string) =>
            `Created config file "${configPath}"`,
          configFileUpdated: (accountId: number) =>
            `Connected account ${uiAccountDescription(accountId)} and set it as the default account`,
        },
      },
      list: {
        accounts: `${chalk.bold('Accounts')}:`,
        allAccounts: `${chalk.bold('All Accounts')}:`,
        linkedAccounts: `${chalk.bold('Linked Accounts')}:`,
        defaultAccountTitle: `${chalk.bold('Default Account')}`,
        linkedDefaultTitle: `${chalk.bold('Linked Default Account')}`,
        currentResolvedDefaultAccount: (accountId: number) =>
          `Account: ${uiAccountDescription(accountId)}`,
        directory: (dir: string) => `Directory: ${dir}`,
        describe: 'List names of accounts defined in config.',
        configPath: (configPath: string) => `Source: ${configPath}`,
        overrideFilePathTitle: `${chalk.bold('Default Account Override')}`,
        overrideFilePath: (overrideFilePath: string) =>
          `Source: ${overrideFilePath}`,
        labels: {
          accountId: 'Account ID',
          authType: 'Auth Type',
          name: 'Name',
        },
      },
      rename: {
        describe: 'Rename an account in the config.',
        positionals: {
          accountName: {
            describe: 'Name of account to be renamed.',
          },
          newName: {
            describe: 'New name for account.',
          },
        },
        success: {
          renamed: (name: string, newName: string, nameWasSanitized: boolean) =>
            `Account "${chalk.bold(name)}" successfully renamed to "${chalk.bold(newName)}"${nameWasSanitized ? ' (Sanitized to remove invalid characters)' : ''}.`,
        },
      },
      markSensitive: {
        describe:
          'Flag an account as sensitive to require confirmation for project changes.',
        verboseDescribe: `Flag an account as sensitive. On a sensitive account, commands that change a project, such as ${uiCommandReference('hs project upload')}, ${uiCommandReference('hs project deploy')} and ${uiCommandReference('hs project delete')}, always ask for confirmation, even when ${uiCommandReference('--force')} is passed. They fail instead of asking when there is no terminal or when ${uiCommandReference('--json')} is used. The MCP tools that upload and deploy projects refuse to run against a sensitive account, so run those commands yourself in a terminal.\n\nThe flag is saved to your config file. Use ${uiCommandReference('hs account unmark-sensitive')} to remove it.`,
        options: {
          account: {
            describe: 'Account name or id to flag as sensitive',
          },
        },
        prompts: {
          selectAccount: 'Select an account to flag as sensitive',
        },
        examples: {
          default: 'Select a HubSpot account to flag as sensitive',
          byName: 'Flag the account "MyAccount" as sensitive',
        },
        logs: {
          alreadySensitive: (accountId: number) =>
            `${uiAccountDescription(accountId)} is already flagged as sensitive.`,
        },
        success: {
          marked: (accountId: number) =>
            `Flagged ${uiAccountDescription(accountId)} as sensitive. Commands that change a project will always ask for confirmation, even when ${uiCommandReference('--force')} is passed. The upload and deploy MCP tools will not run against it.`,
        },
      },
      unmarkSensitive: {
        describe: 'Remove the sensitive flag from an account.',
        verboseDescribe: `Remove the sensitive flag from an account. Commands that change a project then treat it like any other account.\n\nBecause this lowers protection, the command always asks you to confirm. It has no ${uiCommandReference('--force')} option, and it exits with an error when it can't prompt, such as in a script.`,
        options: {
          account: {
            describe: 'Account name or id to remove the sensitive flag from',
          },
        },
        prompts: {
          selectAccount: 'Select an account to remove the sensitive flag from',
        },
        examples: {
          default: 'Select a HubSpot account to remove the sensitive flag from',
          byName: 'Remove the sensitive flag from the account "MyAccount"',
        },
        logs: {
          notSensitive: (accountId: number) =>
            `${uiAccountDescription(accountId)} is not flagged as sensitive.`,
        },
        warnings: {
          removesProtection: (accountId: number) =>
            `Removing the sensitive flag means commands that change a project will no longer always ask for confirmation on ${uiAccountDescription(accountId)}.`,
        },
        errors: {
          confirmationRequired: (accountId: number) =>
            `Removing the sensitive flag needs your confirmation on ${uiAccountDescription(accountId)}. Run ${uiCommandReference('hs account unmark-sensitive')} in an interactive terminal to confirm.`,
        },
        success: {
          unmarked: (accountId: number) =>
            `Removed the sensitive flag from ${uiAccountDescription(accountId)}.`,
        },
      },
      use: {
        describe:
          'Set the Hubspot account to use as the default account. The default account can be overridden with the "--account" option.',
        errors: {
          accountNotFound: (specifiedAccount: string, configPath: string) =>
            `The account "${specifiedAccount}" could not be found in ${configPath}`,
        },
        accountOverride: (accountOverride: string) =>
          `This project currently has an account override set: "${accountOverride}". Account "${accountOverride}" will continue to act as the default account for this project.`,
        accountOverrideCommands: HSACCOUNT_DEPRECATION_NOTICE,
        examples: {
          default: 'Select a HubSpot account to use as the default account',
          idBased:
            'Set the default account to the account in the config with accountId equal to "1234567"',
          nameBased:
            'Set the default account to the account in the config with name equal to "MyAccount"',
        },
        options: {
          account: {
            describe: 'Account name or id to use as the default',
          },
        },
        promptMessage: 'Select an account to use as the default',
        authenticateNewAccount: '<Authenticate a new account>',
        success: {
          defaultAccountUpdated: (accountName: string) =>
            `Default account updated to "${accountName}"`,
        },
        sensitiveAccountWarning: (accountName: string) =>
          `"${accountName}" is flagged as a sensitive account. Commands that change a project will always ask for confirmation, even when ${uiCommandReference('--force')} is passed.`,
        linked: {
          editingLinkedDefault: (dir: string) =>
            `Editing the default linked account for this directory (not the global default):\n${indent(1)}${dir}`,
          alreadyDefault: (accountId: number) =>
            `${uiAccountDescription(accountId)} is the only linked account and is already the default.`,
          setLinkedDefault: (account: string) =>
            `Linked default set to ${chalk.cyan(account)}`,
          accountNotLinked: (account: string) =>
            `${account} is not linked to this directory.`,
          promptToLink: (account: string) =>
            `Would you like to link ${account} to this directory?`,
          settingGlobalDefault: 'Setting global default instead.',
          nonInteractiveNotLinked: (account: string) =>
            `${account} is not linked to this directory. Setting global default instead.`,
        },
      },
      link: {
        describe:
          'Link authenticated HubSpot accounts to the current directory',
        verboseDescribe: `Link one or more authenticated HubSpot accounts to the current directory. Linked accounts are saved in a local ${chalk.bold('.hs/settings.json')} file (added to .gitignore automatically).\n\nThis lets the CLI know which account to use when you run commands from this directory, without changing the global default. Run ${uiCommandReference('hs account current')} to see the active configuration.`,
        shared: {
          noLinkedAccounts: 'No HubSpot accounts are linked in this directory.',
          globalAccountsAvailable: (count: number) =>
            `You have ${chalk.cyan(count.toString())} ${count === 1 ? 'account' : 'accounts'} in your global config.`,
          configurePrompt: `To configure this directory, run:\n${indent(1)}${uiCommandReference('hs account link')}`,
          deprecatedConfigNotSupported: (command: string) =>
            `${uiCommandReference(command)} does not support deprecated config. Run ${uiCommandReference('hs config migrate')} to migrate to global config. Then re-run ${uiCommandReference(command)}`,
          writeSettingsFailed: (path: string, err: unknown) =>
            `Failed to write to ${path}: ${err}`,
          savedToSettings: (path: string) => `Saved to ${path}`,
          usingLinkedAccounts: (settingsPath: string) =>
            `This directory has linked accounts via ${settingsPath}. Only linked accounts will be available for this command. To manage linked accounts, run ${uiCommandReference('hs account link')}.`,
          accountAutoLinked: (accountId: number) =>
            `Automatically linked ${uiAccountDescription(accountId)} to this directory.`,
          accountAutoLinkFailed: (accountId: number) =>
            `Could not automatically link ${uiAccountDescription(accountId)} to this directory. Run ${uiCommandReference('hs account link')} to link it manually.`,
        },
        linkingDirectory: (dir: string) =>
          `Linking HubSpot account(s) for directory:\n${indent(1)}${dir}`,
        managingLinkedAccounts: (dir: string) =>
          `Managing linked accounts for:\n${indent(1)}${dir}`,
        settingsInfo: (path: string) =>
          `\u2139 Accounts linked here are saved in ${path}`,
        success: {
          created: (path: string) =>
            `Linked to ${path} (created .hs and added to .gitignore).\n${indent(1)}Now when you work within this directory, the CLI will use the linked account(s).`,
        },
        errors: {
          authFailed: `Authentication failed to complete`,
        },
        events: {
          accountsLinked: (count: number) =>
            `Linked ${count} account${count !== 1 ? 's' : ''}`,
          accountsUnlinked: (count: number) =>
            `Unlinked ${count} account${count !== 1 ? 's' : ''}`,
          overrideAccountDetected: (accountId: number) =>
            `\nCurrent default account (from .hsaccount):\n${indent(1)}${uiAccountDescription(accountId)}`,
          defaultAccountSet: (accountId: number) =>
            `Linked default account set to ${chalk.cyan(uiAccountDescription(accountId))}`,
          defaultAccountRemoved: (isSelectionRequired: boolean) =>
            `The linked default account was removed. ${isSelectionRequired ? 'A linked default account is required.\n' : ''}`,
          defaultAccountRemains: (accountId: number) =>
            `Linked default account remains ${chalk.cyan(uiAccountDescription(accountId))}`,
          updatedLinkedAccounts: 'Updated linked accounts',
          noAccountsLinked: `All accounts have been unlinked. Your global config accounts will be used.\n${indent(1)}The ${chalk.bold('.hs')} directory is no longer needed and can be safely deleted.`,
          overrideFileRemoved: '.hsaccount file removed',
          invalidDefaultAccount: (accountId: number) =>
            `Default account ${uiAccountDescription(accountId)} is not in the linked accounts list and has been reset. Please select a new default.`,
        },
        prompts: {
          howToProceed: 'How would you like to link an account?',
          whatToDo: 'Which action would you like to perform?',
          linkExisting: 'Link existing authenticated account(s)',
          authenticateNew: 'Authenticate and link a new account',
          cancel: 'Cancel',
          selectDefault: 'Select a linked default account',
          selectToLink: 'Select authenticated account(s) to link:',
          selectToUnlink: 'Select account(s) to unlink',
          alreadyLinked: '- Already linked',
          fromHsAccount: '(from .hsaccount)',
          newlyAuthenticated: '(just authenticated)',
          mustSelectOne: 'You must select at least one account to link',
          keepAsDefault: 'Keep this as the default?',
        },
        promotion: {
          afterAuth: `${chalk.bold('Tip:')} Run ${uiCommandReference('hs account link')} to link this account to the current directory, or pass ${uiCommandReference('--link')} next time.`,
          afterCreate: `${chalk.bold('Tip:')} Run ${uiCommandReference('hs account link')} to link the new account to the current directory, or pass ${uiCommandReference('--link')} next time.`,
          beforeProjectCommand: `${chalk.bold('Tip:')} No accounts are linked to this project directory. Run ${uiCommandReference('hs account link')} to link one.`,
          afterGetStarted: `${chalk.bold('Tip:')} Run ${uiCommandReference('hs account link')} from the new project directory to use this account there.`,
          deprecatedConfigNotLinked: `Skipped linking because linked accounts need the global config. Run ${uiCommandReference('hs config migrate')} to migrate, then ${uiCommandReference('hs account link')} to link this directory.`,
          couldNotLink: `Could not link this directory. Run ${uiCommandReference('hs account link')} to link it manually.`,
        },
      },
      unlink: {
        describe: 'Unlink HubSpot account(s) from the current directory',
        verboseDescribe: `Remove one or more linked accounts from this directory's ${chalk.bold('.hs/settings.json')}. If the default account is removed, you will be prompted to select a new one.\n\nThis does not delete the account from the global config - it only removes the local association.`,
      },
      remove: {
        describe: 'Remove an account from the config.',
        logs: {
          replaceDefaultAccount: 'The removed account was the default account.',
        },
        prompts: {
          deleteOverrideFile: (overrideFilePath: string, accountName: string) =>
            `Delete the override file (${overrideFilePath}) associated with ${accountName}?`,
          selectAccountToRemove: 'Select an account to remove from the config',
        },
        errors: {
          accountNotFound: (specifiedAccount: string, configPath: string) =>
            `The account "${specifiedAccount}" could not be found in ${configPath}`,
        },
        examples: {
          default: 'Select a HubSpot account to remove from the config',
          byName: 'Remove the account "MyAccount" from the config',
        },
        options: {
          account: {
            describe: 'Account name or id to remove',
          },
        },
        promptMessage: 'Select an account to remove',
        success: {
          accountRemoved: (accountName: string) =>
            `Account "${accountName}" removed from the config`,
        },
      },
      removeOverride: {
        describe: (overrideFile: string) =>
          uiDeprecatedTag(
            `Remove the default account override file (${overrideFile}) from the current working directory. Replaced by ${uiCommandReference('hs account unlink')}.`
          ),
        logs: {
          deprecated: `${uiCommandReference('hs account remove-override')} is being replaced by ${uiCommandReference('hs account unlink')}.\nUse ${uiCommandReference('hs account unlink')} to unlink accounts from a project directory.`,
        },
        accountOverride: (overrideFilePath: string, accountOverride: string) =>
          `There is an account override file at ${overrideFilePath} associated with account "${accountOverride}".`,
        prompts: {
          deleteOverrideFile: 'Delete account override file?',
        },
        success: 'Removed the default account override file.',
        noOverrideFile:
          'No default account override file found in the current working directory. No action required.',
        errors: {
          globalConfigNotFound: `This command is only compatible with our new global config. Run ${uiCommandReference('hs account auth')} to get started.`,
        },
        options: {
          force: {
            describe:
              'Skip confirmation prompt when removing the override file',
          },
        },
      },
      info: {
        accountId: (accountId: number) =>
          `${chalk.bold('Account ID')}: ${accountId}`,
        defaultAccountTitle: `${chalk.bold('Default Account')}`,
        configPath: (configPath: string) => `Source: ${configPath}`,
        defaultAccount: (accountName: string) => `Account: ${accountName}`,
        overrideFilePathTitle: `${chalk.bold('Default Account Override')}`,
        overrideFilePath: (overrideFilePath: string) =>
          `Source: ${overrideFilePath}`,
        overrideAccount: (accountName: string) => `Account: ${accountName}`,
        describe:
          'Print information about the default account, or about the account specified with the "account" option.',
        errors: {
          notUsingPersonalAccessKey:
            'This command currently only supports fetching scopes for the personal access key auth type.',
        },
        options: {
          account: {
            describe: 'Account name or id to show info for',
          },
        },
        examples: {
          default: 'Print information for the default account',
          idBased:
            'Print information for the account with accountId equal to "1234567"',
          nameBased:
            'Print information for the account in the config with name equal to "MyAccount"',
        },
        name: (name: string) => `${chalk.bold('Account name')}: ${name}`,
        sensitive: `${chalk.bold('Sensitive')}: Yes (${uiCommandReference('--force')} cannot skip confirmation)`,
        scopeGroups: `${chalk.bold('Scopes available')}:`,
        linkedDefaultTitle: `${chalk.bold('Linked Default Account')}`,
        settingsPath: (path: string) => `Source: ${path}`,
        linkedDefault: (account: string) => `Account: ${account}`,
      },
      clean: {
        describe:
          'Check for inactive accounts and removes them from the CLI config.',
        noResults: 'No inactive accounts found to remove.',
        loading: {
          add: 'Looking for inactive accounts…',
        },
        inactiveAccountsFound: {
          one: '1 inactive account found:',
          other: (count: number) => `${count} inactive accounts found:`,
        },
        confirm: {
          one: 'Remove 1 inactive account from the CLI config?',
          other: (count: number) =>
            `Remove ${count} inactive accounts from the CLI config?`,
        },
        removeSuccess: (accountName: string) =>
          `Removed ${accountName} from the CLI config.`,
        replaceDefaultAccount: 'The default account was removed.',
        defaultAccountOverride: (overrideFilePath: string) =>
          `\n(This will also delete the default account override file at ${overrideFilePath})`,
      },
      createOverride: {
        describe: (hsAccountFileName: string) =>
          uiDeprecatedTag(
            `Create a new default account override file (${hsAccountFileName}) in the current working directory. Replaced by ${uiCommandReference('hs account link')}.`
          ),
        logs: {
          deprecated: `${uiCommandReference('hs account create-override')} is being replaced by ${uiCommandReference('hs account link')}.\nUse ${uiCommandReference('hs account link')} to link accounts to a project directory.`,
        },
        success: (overrideFilePath: string) =>
          `Default account override file created at ${overrideFilePath}`,
        accountOverride: (overrideFilePath: string, accountOverride: string) =>
          `An account override file already exists at ${overrideFilePath} associated with account "${accountOverride}".`,
        prompts: {
          replaceOverrideFile: 'Replace existing account override file?',
        },
        errors: {
          globalConfigNotFound: `This command is only compatible with our new global config. Run ${uiCommandReference('hs account auth')} to get started.`,
          accountNotFound: (configPath: string) =>
            `The specified account could not be found in the config file ${configPath}`,
        },
        options: {
          account: {
            describe:
              'Name or ID of the account to create an override file for.',
          },
        },
        examples: {
          default: (hsAccountFileName: string) =>
            `Create a new default account override file (${hsAccountFileName}) in the current working directory`,
          idBased: (hsAccountFileName: string) =>
            `Create a new default account override file (${hsAccountFileName}) in the current working directory, using the account with accountId "1234567"`,
          nameBased: (hsAccountFileName: string) =>
            `Create a new default account override file (${hsAccountFileName}) in the current working directory, using the account with name "MyAccount"`,
        },
      },
    },
  },
  auth: {
    describe: uiDeprecatedTag(
      `Configure authentication for your HubSpot account. Replaced by ${uiCommandReference('hs account auth')}.`
    ),
    verboseDescribe: (configName: string, authMethod: string) =>
      uiDeprecatedTag(
        `Configure authentication for a HubSpot account. This will update the ${configName} file that stores your account information.\n\nThe recommended authentication method is ${chalk.bold(authMethod)}, which uses an access token tied to a specific user account.\n\nThis command is deprecated because we are moving to global config, and the legacy config format will be replaced. Use ${uiCommandReference('hs account auth')} to create the global config file and add accounts to it, and ${uiCommandReference('hs account link')} to link accounts to a project directory. Run ${uiCommandReference('hs config migrate')} to migrate your existing config.`
      ),
    logs: {
      deprecated: getLegacyConfigDeprecationMessage('hs auth'),
    },
    errors: {
      invalidAccountIdProvided: `--account must be a number.`,
      globalConfigFileExists: (accountAuthCommand: string) =>
        `You are using our new global configuration for account management, which is not compatible with this command. Please use ${uiCommandReference(accountAuthCommand)} instead.`,
      noConfigFileFound:
        'No config file was found. To create a new config file, use the "hs init" command.',
      unsupportedAuthType: (type: string, supportedProtocols: string) =>
        `Unsupported auth type: ${type}. The only supported authentication protocols are ${supportedProtocols}.`,
    },
    options: {
      authType: {
        describe: 'Authentication mechanism',
        defaultDescription: (authMethod: string) =>
          `"${authMethod}": An access token tied to a specific user account. This is the recommended way of authenticating with local development tools.`,
      },
      account: {
        describe: 'HubSpot account to authenticate',
      },
      personalAccessKey: {
        describe: 'Enter existing personal access key',
      },
    },
    success: {
      configFileUpdated: (
        accountName: string,
        configFilename: string,
        authType: string
      ) =>
        `Account "${accountName}" updated in ${configFilename} using "${authType}"`,
    },
  },
  config: {
    describe: 'Commands for managing the CLI config file.',
    subcommands: {
      migrate: {
        describe: `Migrate from the deprecated ${DEFAULT_HUBSPOT_CONFIG_YAML_FILE_NAME} file to the new global config file at ${GLOBAL_CONFIG_PATH}.`,
        verboseDescribe: `This command will create or update the global configuration file in your root directory. It will archive the current config as ${ARCHIVED_HUBSPOT_CONFIG_YAML_FILE_NAME}.`,
        errors: {
          noConfigToMigrate: `No ${DEFAULT_HUBSPOT_CONFIG_YAML_FILE_NAME} was found. There is nothing to migrate.`,
          configNotFound: (configPath: string) =>
            `A configuration file at ${configPath} could not be found. Please try again with a valid file path.`,
        },
        options: {
          force:
            'Bypass prompts and overwrite any conflicting values in the global config with the deprecated config values.',
        },
        examples: {
          default: `Migrate from the deprecated ${DEFAULT_HUBSPOT_CONFIG_YAML_FILE_NAME} file to the new global config file at ${GLOBAL_CONFIG_PATH}`,
          configFlag: `Migrate a specific config file (specified with the config flag) to the new global config file at ${GLOBAL_CONFIG_PATH}`,
        },
      },
      set: {
        describe:
          'Set various configuration options within the hubspot CLI config file.',
        promptMessage: 'Select a config option to update',
        examples: {
          default: 'Opens a prompt to select a config item to modify',
        },
        options: {
          defaultMode: {
            describe: 'Set the default CMS publish mode',
          },
          allowUsageTracking: {
            describe: 'Enable or disable usage tracking',
          },
          httpTimeout: {
            describe: 'Set the http timeout duration',
          },
          allowAutoUpdates: {
            describe: 'Enable or disable auto updates',
          },
          autoOpenBrowser: {
            describe: 'Enable or disable automatic opening of the browser',
          },
        },
        errors: {
          invalidBoolean: (commandName: string, value: string) =>
            `Invalid boolean value "${value}" for --${commandName}. Valid values are: true, false`,
          invalidHTTPTimeout: `Invalid HTTP timeout value. Must be a number greater than 3000.`,
        },
      },
    },
  },
  cms: {
    describe: 'Commands for managing CMS assets.',
    subcommands: {
      template: {
        describe: 'Commands for managing templates.',
        subcommands: {
          create: {
            describe: 'Create a new CMS template.',
            errors: {
              unusablePath: (path: string) =>
                `The "${path}" is not a usable path to a directory.`,
            },
            positionals: {
              name: 'Name of the new template.',
              dest: 'Destination folder for the new template.',
            },
            options: {
              templateType: 'Template type for template creation.',
            },
          },
        },
      },
      webpack: {
        describe: uiDeprecatedTag('Commands for managing webpack.'),
        subcommands: {
          create: {
            describe: uiDeprecatedTag(
              `Create a new webpack bundle. ${SERVERLESS_CREATION_ENDED_NOTICE}`
            ),
            errors: {
              unusablePath: (path: string) =>
                `The "${path}" is not a usable path to a directory.`,
            },
            positionals: {
              dest: uiDeprecatedTag(
                'Destination folder for the new webpack bundle.'
              ),
            },
          },
        },
      },
      theme: {
        describe: 'Commands for managing themes.',
        subcommands: {
          create: {
            describe: 'Create a new theme.',
            errors: {
              unusablePath: (path: string) =>
                `The "${path}" is not a usable path to a directory.`,
            },
            positionals: {
              dest: 'Destination folder for the new theme.',
            },
          },
          generateSelectors: {
            describe:
              'Automatically generates an editor-preview.json file for the given theme. The selectors this command generates are not perfect, so please edit editor-preview.json after running.',
            errors: {
              invalidPath: (themePath: string) =>
                `Could not find directory "${themePath}"`,
              fieldsNotFound: "Unable to find theme's fields.json.",
              noSelectorsFound: 'No selectors found.',
            },
            success: (themePath: string, selectorsPath: string) =>
              `Selectors generated for ${themePath}, please double check the selectors generated at ${selectorsPath} before uploading the theme.`,
            positionals: {
              path: "The path of the theme you'd like to generate an editor-preview.json for.",
            },
          },
          marketplaceValidate: {
            describe: 'Validate a theme for the marketplace.',
            errors: {
              invalidPath: (path: string) =>
                `The path "${path}" is not a path to a folder in the Design Manager`,
            },
            logs: {
              validatingTheme: (path: string) =>
                `Validating theme "${path}" \n`,
            },
            results: {
              required: 'Required validation results:',
              recommended: 'Recommended validation results:',
              warnings: {
                file: (file: string) => `File: ${file}`,
                lineNumber: (line: string) => `Line number: ${line}`,
              },
              noErrors: 'No errors',
            },
            positionals: {
              path: {
                describe: 'Path to the theme within the Design Manager.',
              },
            },
          },
          preview: {
            describe:
              'Upload and watch a theme directory on your computer for changes and start a local development server to preview theme changes on a site.',
            errors: {
              invalidPath: (path: string) =>
                `The path "${path}" is not a path to a directory`,
              noThemeComponents:
                'Your project has no theme components available to preview.',
              uploadFailed: (src: string, dest: string) =>
                `Uploading file "${src}" to "${dest}" failed`,
            },
            positionals: {
              src: 'Path to the local directory your theme is in, relative to your current working directory',
              dest: 'Path in HubSpot Design Tools. Can be a net new path. If you wish to preview a site page using your theme changes it must match the path of the theme used by the site.',
            },
            options: {
              noSsl: 'Disable HTTPS',
              port: 'The port on which to start the local server',
            },
            initialUploadProgressBar: {
              start: 'Starting...',
              uploading: 'Uploading...',
              finish: 'Complete!',
            },
            logs: {
              processExited: 'Stopping dev server...',
            },
          },
        },
      },
      app: {
        describe: 'Commands for managing CMS apps.',
        subcommands: {
          create: {
            describe: 'Create a new CMS app.',
            errors: {
              unsupportedAssetType: (
                assetType: string,
                supportedAssetTypes: string
              ) =>
                `The asset type ${assetType} is not supported. Supported asset types are ${supportedAssetTypes}.`,
              unusablePath: (path: string) =>
                `The "${path}" is not a usable path to a directory.`,
            },
            positionals: {
              type: 'Type of the new app.',
              name: 'Name of the new app.',
              dest: 'Destination folder for the new app.',
            },
          },
        },
      },
      list: {
        describe: 'List remote contents of a directory in the HubSpot CMS.',
        gettingPathContents: (path: string) => `Getting contents of ${path}.`,
        noFilesFoundAtPath: (path: string) => `No files found in ${path}.`,
        positionals: {
          path: {
            describe: 'Remote directory to list contents',
          },
        },
      },
      module: {
        describe:
          'Commands for working with modules, including marketplace validation with the marketplace-validate subcommand.',
        subcommands: {
          create: {
            describe: 'Create a new CMS module.',
            errors: {
              unusablePath: (path: string) =>
                `The "${path}" is not a usable path to a directory.`,
            },
            positionals: {
              name: 'Name of the new module.',
              dest: 'Destination folder for the new module.',
            },
            options: {
              moduleLabel: 'Label for the new module.',
              reactType: 'Whether to create a React module.',
              contentTypes: (contentTypes: readonly string[]) =>
                `Content types where the module can be used (${contentTypes.join(', ')}).`,
              global: 'Whether to create a global module.',
              availableForNewContent:
                'Whether to create a module available for new content.',
            },
          },
          marketplaceValidate: {
            describe:
              'Validate a module for the marketplace. Make sure to include the suffix .module in the path to the module within the Design Manager.',
            errors: {
              invalidPath: (path: string) =>
                `The path "${path}" is not a path to a module within the Design Manager.`,
            },
            logs: {
              validatingModule: (path: string) =>
                `Validating module "${path}" \n`,
            },
            results: {
              required: 'Required validation results:',
              recommended: 'Recommended validation results:',
              warnings: {
                file: (file: string) => `File: ${file}`,
                lineNumber: (line: string) => `Line number: ${line}`,
              },
              noErrors: 'No errors',
            },
            positionals: {
              src: 'Path to the module within the Design Manager.',
            },
          },
        },
      },
      upload: {
        describe:
          'Upload a folder or file from your computer to the HubSpot CMS.',
        errors: {
          destinationRequired: 'A destination path needs to be passed',
          fileIgnored: (path: string) =>
            `The file "${path}" is being ignored via an .hsignore rule`,
          invalidPath: (path: string) =>
            `The path "${path}" is not a path to a file or folder`,
          uploadFailed: (src: string, dest: string) =>
            `Uploading file "${src}" to "${dest}" failed`,
          someFilesFailed: (dest: string) =>
            `One or more files failed to upload to "${dest}" in the Design Manager`,
          deleteFailed: (path: string, accountId: number) =>
            `Deleting "${path}" from account ${uiAccountDescription(accountId)} failed`,
        },
        options: {
          options: 'Options to pass to javascript fields files',
          saveOutput:
            "If true, saves all output from javascript fields files as 'fields.output.json'.",
          convertFields:
            'If true, converts any javascript fields files contained in module folder or project root.',
          clean:
            'Will delete the destination directory and its contents before uploading. This will also clear the global content associated with any global partial templates and modules.',
          force: 'Skips confirmation prompts when doing a clean upload.',
        },
        previewUrl: (previewUrl: string) =>
          `To preview this theme, visit: ${previewUrl}`,
        positionals: {
          src: 'Path to the local file, relative to your current working directory.',
          dest: 'Path in HubSpot Design Tools, can be a net new path.',
        },
        success: {
          fileUploaded: (src: string, dest: string, accountId: number) =>
            `Uploaded file from "${src}" to "${dest}" in the Design Manager of account ${uiAccountDescription(accountId)}`,
          uploadComplete: (dest: string) =>
            `Uploading files to "${dest}" in the Design Manager is complete`,
        },
        uploading: (src: string, dest: string, accountId: number) =>
          `Uploading files from "${src}" to "${dest}" in the Design Manager of account ${uiAccountDescription(accountId)}`,
        notUploaded: (src: string) =>
          `There was an error processing "${src}". The file has not been uploaded.`,
        cleaning: (filePath: string, accountId: number) =>
          `Removing "${filePath}" from account ${uiAccountDescription(accountId)} and uploading local...`,
        confirmCleanUpload: (filePath: string, accountId: number) =>
          `You are about to delete the directory "${filePath}" and its contents on HubSpot account ${uiAccountDescription(accountId)} before uploading. This will also clear the global content associated with any global partial templates and modules. Are you sure you want to do this?`,
      },
      delete: {
        describe: 'Delete a file or folder from the HubSpot CMS.',
        deleted: (path: string, accountId: number) =>
          `Deleted "${path}" from account ${uiAccountDescription(accountId)}`,
        errors: {
          deleteFailed: (path: string, accountId: number) =>
            `Deleting "${path}" from account ${uiAccountDescription(accountId)} failed`,
        },
        positionals: {
          path: 'Remote hubspot path',
        },
      },
      watch: {
        describe:
          'Watch a directory on your computer for changes and upload the changed files to the HubSpot CMS.',
        errors: {
          folderFailed: (src: string, dest: string, accountId: number) =>
            `Initial uploading of folder "${src}" to "${dest}" in account ${uiAccountDescription(accountId)} had failures`,
          fileFailed: (file: string, dest: string, accountId: number) =>
            `Upload of file "${file}" to "${dest}" in account ${uiAccountDescription(accountId)} failed`,
          destinationRequired: 'A destination directory needs to be passed',
          invalidPath: (path: string) =>
            `The "${path}" is not a path to a directory`,
        },
        options: {
          disableInitial:
            'Disable the initial upload when watching a directory (default)',
          initialUpload: 'Upload directory before watching for updates',
          notify:
            'Log to specified file when a watch task is triggered and after workers have gone idle. Ex. --notify path/to/file',
          remove:
            'Will cause watch to delete files in your HubSpot account that are not found locally.',
          convertFields:
            'If true, converts any javascript fields files contained in module folder or project root.',
          saveOutput:
            "If true, saves all output from javascript fields files as 'fields.output.json'.",
          options: 'Options to pass to javascript fields files',
        },
        positionals: {
          src: 'Path to the local directory your files are in, relative to your current working directory',
          dest: 'Path in HubSpot Design Tools. Can be a net new path',
        },
      },
      fetch: {
        describe:
          'Fetch a file, directory or module from HubSpot and write to a path on your computer.',
        errors: {
          sourceRequired: 'A source to fetch is required.',
        },
        options: {
          staging: {
            describe: 'Retrieve staged changes for project',
          },
          assetVersion: {
            describe: 'Specify what version of a default asset to fetch',
          },
        },
        positionals: {
          dest: {
            describe:
              'Local directory you would like the files to be placed in, relative to your current working directory',
          },
          src: {
            describe: 'Path in HubSpot Design Tools',
          },
        },
      },
      lint: {
        issuesFound: (count: number) => `${count} issues found.`,
        groupName: (path: string) => `Linting ${path}`,
        positionals: {
          path: {
            describe: 'Local folder to lint',
          },
        },
      },
      mv: {
        describe:
          'Move a remote file or folder in HubSpot. This feature is currently in beta and the CLI contract is subject to change.',
        errors: {
          sourcePathExists: (srcPath: string, destPath: string) =>
            `The folder "${srcPath}" already exists in "${destPath}".`,
          moveFailed: (srcPath: string, destPath: string, accountId: number) =>
            `Moving "${srcPath}" to "${destPath}" in account ${accountId} failed`,
        },
        move: (srcPath: string, destPath: string, accountId: number) =>
          `Moved "${srcPath}" to "${destPath}" in account ${accountId}`,
        positionals: {
          srcPath: {
            describe: 'Remote hubspot path',
          },
          destPath: {
            describe: 'Remote hubspot path',
          },
        },
      },
      lighthouseScore: {
        describe: 'Score a theme using Google lighthouse.',
        examples: {
          default: 'Get the lighthouse score for the my-theme theme',
        },
        info: {
          promptMessage: 'Select a theme to score',
          fetchingThemes: 'Fetching available themes',
          generatingScore: (theme: string) =>
            `Generating Google Lighthouse score for ${theme}`,
          targetDeviceNote: (target: string) =>
            `Scores are being shown for ${target} only.`,
          verboseOptionNote:
            'Theme scores are averages of all theme templates. Use the [--verbose] option to include individual template scores.',
          pageTemplateScoreTitle: 'Page template scores',
          lighthouseLinksTitle: 'Lighthouse links',
          failedTemplatePathsTitle:
            'The following templates could not be scored',
          themeToCheckTitle: (themeToCheck: string, target: string) =>
            `${themeToCheck} ${target} scores`,
          themeTitle: (themeToCheck: string) => `Theme: ${themeToCheck}`,
          poweredByLink: `Powered by ${uiLink(
            'Google Lighthouse',
            'https://developer.chrome.com/docs/lighthouse/overview/'
          )}`,
        },
        errors: {
          targetOptionRequired: '[--target] is required for detailed view',
          invalidTargetOption: '[--target] can only be used for detailed view',
          themeNotFound: (theme: string) =>
            `Theme "${theme}" not found. Please rerun using a valid theme path.`,
          failedToFetchThemes:
            'Failed to fetch available themes. Try running again with the [--theme] option',
          failedToGetLighthouseScore:
            'Failed to generate a Google Lighthouse score',
        },
        options: {
          theme: {
            describe: 'Path to the theme in the Design Manager',
          },
          target: {
            describe: 'Medium to test against',
          },
          verbose: {
            describe: 'View a detailed output of the lighthouse scores',
          },
        },
      },
      getReactModule: {
        describe: 'Get a specified default React module.',
        selectModulePrompt: 'Select a React module to download',
        positionals: {
          name: {
            describe: 'Name of the react modules to be fetched',
          },
          dest: {
            describe: 'Destination to download the react module to',
          },
        },
        success: {
          moduleDownloaded: (moduleName: string, path: string) =>
            `"${moduleName}" successfully downloaded to "${path}"`,
        },
        errors: {
          pathExists: (path: string) => `Folder already exists at "${path}"`,
          invalidName:
            'Module not found with that name, please check the spelling of the module you are trying to download.',
        },
      },
      function: {
        describe: uiDeprecatedTag(
          `Commands for managing CMS serverless functions. ${SERVERLESS_SUNSET_NOTICE}`
        ),
        subcommands: {
          create: {
            describe: uiDeprecatedTag(
              `Create a new CMS serverless function. ${SERVERLESS_CREATION_ENDED_NOTICE}`
            ),
            errors: {
              unusablePath: (path: string) =>
                `The "${path}" is not a usable path to a directory.`,
            },
            positionals: {
              name: uiDeprecatedTag('Name of the function'),
              dest: uiDeprecatedTag('Destination folder for the function'),
            },
            options: {
              functionsFolder: uiDeprecatedTag('Folder to create functions in'),
              filename: uiDeprecatedTag('Filename for the function'),
              endpointMethod: uiDeprecatedTag(
                'HTTP method for the function endpoint'
              ),
              endpointPath: uiDeprecatedTag(
                'API endpoint path for the function'
              ),
            },
          },
          logs: {
            describe: uiDeprecatedTag(
              'View logs for a CMS serverless function.'
            ),
            errors: {
              noLogsFound: (functionPath: string, accountId: number) =>
                `No logs were found for the function path "${functionPath}" in account "${accountId}".`,
            },
            examples: {
              default:
                'Get 5 most recent logs for function residing at /_hcms/api/my-endpoint',
              follow:
                'Poll for and output logs for function residing at /_hcms/api/my-endpoint immediately upon new execution',
              limit:
                'Get 10 most recent logs for function residing at /_hcms/api/my-endpoint',
            },
            endpointPrompt: 'Enter a serverless function endpoint:',
            gettingLogs: (latest: boolean | undefined, functionPath: string) =>
              `Getting ${latest ? 'latest ' : ''}logs for function with path: ${functionPath}.`,
            options: {
              compact: {
                describe: uiDeprecatedTag('output compact logs'),
              },
              follow: {
                describe: uiDeprecatedTag('follow logs'),
              },
              latest: {
                describe: uiDeprecatedTag('retrieve most recent log only'),
              },
              limit: {
                describe: uiDeprecatedTag('limit the number of logs to output'),
              },
            },
            positionals: {
              endpoint: {
                describe: uiDeprecatedTag('Serverless function endpoint'),
              },
            },
            tailLogs: (functionPath: string, accountId: string) =>
              `Waiting for log entries for "${functionPath}" on account "${accountId}".\n`,
          },
          deploy: {
            debug: {
              startingBuildAndDeploy: (functionPath: string) =>
                `Starting build and deploy for .functions folder with path: ${functionPath}`,
            },
            errors: {
              buildError: (details: string) => `Build error: ${details}`,
              noPackageJson: (functionPath: string) =>
                `Unable to find package.json for function ${functionPath}.`,
              notFunctionsFolder: (functionPath: string) =>
                `Specified path ${functionPath} is not a .functions folder.`,
            },
            examples: {
              default:
                'Build and deploy a new bundle for all functions within the myFunctionFolder.functions folder',
            },
            loading: (functionPath: string, account: string) =>
              `Building and deploying bundle for "${functionPath}" on ${account}`,
            loadingFailed: (functionPath: string, account: string) =>
              `Failed to build and deploy bundle for "${functionPath}" on ${account}`,
            positionals: {
              path: {
                describe: uiDeprecatedTag('Path to the ".functions" folder'),
              },
            },
            success: {
              deployed: (
                functionPath: string,
                accountId: number,
                buildTimeSeconds: string | 0
              ) =>
                `Built and deployed bundle from package.json for ${functionPath} on account ${accountId} in ${buildTimeSeconds}s.`,
            },
          },
          list: {
            debug: {
              gettingFunctions: 'Getting currently deployed functions',
            },
            describe: uiDeprecatedTag(
              'List the currently deployed CMS serverless functions.'
            ),
            info: {
              noFunctions: 'No functions found',
            },
            options: {
              json: {
                describe: uiDeprecatedTag('output raw json data'),
              },
            },
          },
          server: {
            debug: {
              startingServer: (functionPath: string) =>
                `Starting local test server for .functions folder with path: ${functionPath}`,
            },
            examples: {
              default: 'Run a local function test server.',
            },
            options: {
              contact: {
                describe: uiDeprecatedTag(
                  'Pass contact data to the test function'
                ),
              },
              logOutput: {
                describe: uiDeprecatedTag(
                  'Output the response body from the serverless function execution (It is suggested not to use this in production environments as it can reveal any secure data returned by the function in logs)'
                ),
              },
              port: {
                describe: uiDeprecatedTag('Port to run the test server on'),
              },
              watch: {
                describe: uiDeprecatedTag(
                  'Watch the specified .functions folder for changes and restart the server'
                ),
              },
            },
            positionals: {
              path: {
                describe: uiDeprecatedTag('Path to local .functions folder'),
              },
            },
          },
        },
      },
    },
  },
  create: {
    describe: (supportedAssetTypes: string) =>
      `Create HubSpot sample apps and CMS assets. Supported assets are ${supportedAssetTypes}.`,
    errors: {
      deprecatedAssetType: (
        assetType: string,
        newCommand: string,
        type: string
      ) =>
        `The CLI command for asset type ${assetType} has been deprecated in an effort to make it easier to know what asset types can be created. Run the ${uiCommandReference(newCommand)}" command instead. Then when prompted select "${type}".`,
      unsupportedAssetType: (assetType: string, supportedAssetTypes: string) =>
        `The asset type ${assetType} is not supported. Supported asset types are ${supportedAssetTypes}.`,
      unusablePath: (path: string) =>
        `The "${path}" is not a usable path to a directory.`,
    },
    positionals: {
      dest: {
        describe:
          'Destination folder for the new asset, relative to your current working directory. If omitted, this argument will default to your current working directory',
      },
      name: {
        describe: 'Name of new asset',
      },
      type: {
        describe: 'Type of asset',
      },
    },
    flags: {
      templateType: {
        describe:
          'Template type for template creation - only used when type is template',
      },
      moduleLabel: {
        describe: 'Label for module creation - only used when type is module',
      },
      reactType: {
        describe:
          'Whether to create a React module - only used when type is module',
      },
      contentTypes: {
        describe: (contentTypes: readonly string[]) =>
          `Content types where the module can be used (comma-separated list: ${contentTypes.join(', ')}) - only used when type is module`,
      },
      global: {
        describe:
          'Whether to create a global module - only used when type is module',
      },
      availableForNewContent: {
        describe:
          'Whether the template is available for new content - only used when type is template',
      },
      functionsFolder: {
        describe:
          'Folder to create functions in - only used when type is function',
      },
      filename: {
        describe: 'Filename for the function - only used when type is function',
      },
      endpointMethod: {
        describe:
          'HTTP method for the function endpoint - only used when type is function',
      },
      endpointPath: {
        describe:
          'API endpoint path for the function - only used when type is function',
      },
    },
    subcommands: {
      apiSample: {
        folderOverwritePrompt: (folderName: string) =>
          `The folder with name "${folderName}" already exists. Overwrite?`,
        errors: {
          nameRequired:
            'The "name" argument is required when creating an API Sample.',
          noSamples:
            'Currently there are no samples available. Please try again later.',
        },
        info: {
          sampleChosen: (sampleType: string, sampleLanguage: string) =>
            `You've chosen ${sampleType} sample written on ${sampleLanguage} language`,
        },
        success: {
          sampleCreated: (filePath: string) =>
            `Please follow ${filePath}/README.md to find out how to run the sample`,
        },
      },
      module: {
        errors: {
          nameRequired:
            'The "name" argument is required when creating a Custom Module.',
        },
      },
      template: {
        errors: {
          nameRequired:
            'The "name" argument is required when creating a Template.',
        },
      },
    },
  },
  customObject: {
    betaMessage: `The Custom Object CLI is currently in beta and is subject to change.`,
    describe: 'Commands for managing custom objects.',
    seeMoreLink: `${uiLink('View our docs to find out more', 'https://developers.hubspot.com/docs/api-reference/crm-custom-objects-v3/guide#custom-objects-api-guide')}`,
    subcommands: {
      schema: {
        describe: 'Commands for managing custom object schemas.',
      },
      create: {
        describe: 'Create custom object instances.',
        errors: {
          invalidObjectDefinition:
            'The object definition is invalid. Please check the schema and try again.',
          creationFailed: (definition: string) =>
            `Object creation from ${definition} failed`,
        },
        options: {
          path: {
            describe:
              'Local path to the JSON file containing an array of object definitions',
          },
        },
        positionals: {
          name: {
            describe: 'Schema name to add the object instance to',
          },
        },
        success: {
          objectsCreated: 'Objects created',
        },
        inputName:
          "[--name] Enter the name of the schema for the custom object(s) you'd like to create:",
        inputPath:
          '[--path] Enter the path to the JSON file containing the object definitions:',
      },
      createSchema: {
        describe: 'Create a custom object schema.',
        errors: {
          invalidSchema:
            'The schema definition is invalid. Please check the schema and try again.',
          creationFailed: (definition: string) =>
            `Schema creation from ${definition} failed`,
        },
        options: {
          definition: {
            describe:
              'Local path to the JSON file containing the schema definition',
          },
        },
        success: {
          schemaCreated: (accountId: string) =>
            `Your schema has been created in account "${accountId}"`,
          schemaViewable: (url: string) => `Schema can be viewed at ${url}`,
        },
      },
      deleteSchema: {
        describe: 'Delete a custom object schema.',
        errors: {
          delete: (name: string) => `Unable to delete ${name}`,
        },
        examples: {
          default: 'Delete "schemaName" schema',
        },
        positionals: {
          name: {
            describe: 'Name of the target schema',
          },
        },
        options: {
          force: {
            describe: 'Force the deletion of the schema.',
          },
        },
        success: {
          delete: (name: string) =>
            `Successfully initiated deletion of ${name}`,
        },
        confirmDelete: (name: string) =>
          `Are you sure you want to delete the schema "${name}"?`,
        deleteCancelled: (name: string) =>
          `Deletion of schema "${name}" cancelled.`,
        selectSchema: 'Which schema would you like to delete?',
      },
      fetchAllSchemas: {
        describe: 'Fetch all custom object schemas for an account.',
        errors: {
          fetch: 'Unable to fetch schemas',
        },
        examples: {
          default:
            'Fetch all schemas for an account and put them in the current working directory',
          specifyPath:
            'Fetch all schemas for an account and put them in a directory named my/folder',
        },
        positionals: {
          dest: {
            describe: 'Local folder where schemas will be written',
          },
        },
        success: {
          fetch: (path: string) => `Saved schemas to ${path}`,
        },
        inputDest: 'Where would you like to save the schemas?',
      },
      fetchSchema: {
        describe: 'Fetch a custom object schema.',
        errors: {
          fetch: (name: string) => `Unable to fetch ${name}`,
        },
        examples: {
          default:
            'Fetch "schemaId" schema and put it in the current working directory',
          specifyPath:
            'Fetch "schemaId" schema and put it in a directory named my/folder',
        },
        positionals: {
          dest: {
            describe: 'Local folder where schema will be written',
          },
          name: {
            describe: 'Name of the target schema',
          },
        },
        selectSchema: 'Which schema would you like to fetch?',
        inputDest: 'What would you like to name the destination file?',
        success: {
          save: (name: string, path: string) =>
            `The schema "${name}" has been saved to "${path}"`,
          savedToPath: (path: string) => `Saved schema to ${path}`,
        },
      },
      listSchemas: {
        describe: 'List custom object schemas.',
        errors: {
          list: 'Unable to list schemas',
        },
      },
      updateSchema: {
        describe: 'Update an existing custom object schema.',
        errors: {
          invalidSchema:
            'The schema definition is invalid. Please check the schema and try again.',
          update: (definition: string) =>
            `Schema update from ${definition} failed`,
        },
        options: {
          path: {
            describe:
              'Local path to the JSON file containing the schema definition',
          },
        },
        positionals: {
          name: {
            describe: 'Name of the target schema',
          },
        },
        success: {
          update: (accountId: string) =>
            `Your schema has been updated in account "${accountId}"`,
          viewAtUrl: (url: string) => `Schema can be viewed at ${url}`,
        },
        selectSchema: 'Which schema would you like to update?',
      },
    },
  },
  doctor: {
    describe:
      'Retrieve diagnostic information about your local HubSpot configurations.',
    options: {
      outputDir: 'Directory to save a detailed diagnosis JSON file in',
    },
    errors: {
      generatingDiagnosis: 'Error generating diagnosis',
      unableToWriteOutputFile: (file: string, errorMessage: string) =>
        `Unable to write output to ${chalk.bold(file)}, ${errorMessage}`,
    },
    outputWritten: (filename: string) =>
      `Output written to ${chalk.bold(filename)}`,
  },
  upgrade: {
    describe:
      'Install the latest version of the HubSpot CLI, or a specific version.',
    options: {
      version: 'Specific version to install (defaults to latest)',
      force: 'Skip confirmation prompt and install immediately',
      beta: 'Install the next version of the HubSpot CLI (beta)',
    },
    alreadyLatest: (version: string, beta?: boolean) =>
      `You are already running the latest ${beta ? 'beta ' : ''}version (${chalk.bold(version)}).`,
    alreadyOnVersion: (current: string) =>
      `You are already running version ${chalk.bold(current)}`,
    autoUpgradeNotAvailable: (version: string) =>
      `Unable to auto-upgrade the HubSpot CLI. You can manually install ${chalk.bold(`@hubspot/cli@${version}`)}`,
    confirmPrompt: (current: string, version: string) =>
      `Upgrade from ${current} to version ${version}?`,
    cancelled: 'Upgrade cancelled.',
    installing: (version: string) => `Installing @hubspot/cli@${version}...`,
    success: (version: string) =>
      `Successfully installed @hubspot/cli@${version}`,
    autoUpgradeMessage: `The HubSpot CLI supports automatic updates as an optional feature.\n\nWhen enabled, the CLI will automatically install non-breaking updates within the current major version. Major releases will always require manual upgrades.\n\nRun ${uiCommandReference('hs config set --allow-auto-updates=true')}\n\nYou can change this later at any time with ${uiCommandReference('hs config set')}`,
    errors: {
      unableToDetermineLatestVersion:
        'Unable to determine the latest version of the HubSpot CLI. Please try again later.',
      installFailed:
        'Failed to install the CLI. Verify that the target version is available and try again.',
      generic: 'An error occurred while upgrading the CLI.',
    },
  },
  filemanager: {
    describe: 'Commands for managing files in the File Manager.',
    subcommands: {
      fetch: {
        describe: 'Fetch a folder or file from the File Manager.',
        errors: {
          sourceRequired: 'A source to fetch is required.',
        },
        options: {
          includeArchived: {
            describe: 'Include files that have been marked as "archived"',
          },
        },
        positionals: {
          dest: {
            describe: 'Path in HubSpot Design Tools',
          },
          src: {
            describe:
              'Path to the local directory you would like the files to be placed, relative to your current working directory. If omitted, this argument will default to your current working directory',
          },
        },
      },
      upload: {
        describe: 'Upload a folder or file to the File Manager.',
        errors: {
          destinationRequired: 'A destination path needs to be passed',
          fileIgnored: (path: string) =>
            `The file "${path}" is being ignored via an .hsignore rule`,
          invalidPath: (path: string) =>
            `The path "${path}" is not a path to a file or folder`,
          upload: (src: string, dest: string) =>
            `Uploading file "${src}" to "${dest}" failed`,
          uploadingFailed: 'Uploading failed',
        },
        logs: {
          uploading: (src: string, dest: string, accountId: number) =>
            `Uploading files from "${src}" to "${dest}" in the File Manager of account ${accountId}`,
        },
        positionals: {
          dest: {
            describe: 'Path in HubSpot Design Tools, can be a net new path',
          },
          src: {
            describe:
              'Path to the local file, relative to your current working directory',
          },
        },
        success: {
          upload: (src: string, dest: string, accountId: number) =>
            `Uploaded file from "${src}" to "${dest}" in the File Manager of account ${accountId}`,
          uploadComplete: (dest: string) =>
            `Uploading files to "${dest}" in the File Manager is complete`,
        },
      },
    },
  },
  hubdb: {
    describe: 'Commands for managing HubDB tables.',
    subcommands: {
      clear: {
        describe: 'Clear all rows in a HubDB table.',
        logs: {
          removedRows: (deletedRowCount: number, tableId: number) =>
            `Removed ${deletedRowCount} rows from HubDB table ${tableId}`,
          rowCount: (tableId: number, rowCount: number) =>
            `HubDB table ${tableId} now contains ${rowCount} rows`,
          tableEmpty: (tableId: number) =>
            `HubDB table ${tableId} is already empty`,
        },
        positionals: {
          tableId: {
            describe: 'HubDB Table ID',
          },
        },
      },
      create: {
        describe: 'Create a HubDB table.',
        enterPath: '[--path] Enter the local path to the file used for import:',
        errors: {
          create: (filePath: string) =>
            `Creating the table at "${filePath}" failed`,
          pathRequired:
            'A path to a local file with a HubDB schema is required to create a HubDB table',
          invalidCharacters:
            'The selected file path contains invalid characters. Please provide a new path and try again.',
        },
        options: {
          path: {
            describe: 'Local path to file used for import',
          },
        },
        success: {
          create: (tableId: string, accountId: number, rowCount: number) =>
            `The table ${tableId} was created in ${accountId} with ${rowCount} rows`,
        },
      },
      delete: {
        describe: 'Delete a HubDB table.',
        shouldDeleteTable: (tableId: number) =>
          `Proceed with deleting HubDB table ${tableId}?`,
        errors: {
          delete: (tableId: number | '') =>
            `Deleting the table ${tableId} failed`,
        },
        positionals: {
          tableId: {
            describe: 'HubDB Table ID',
          },
        },
        options: {
          force: {
            describe: 'Skips confirmation prompt when deleting a HubDB table',
          },
        },
        success: {
          delete: (tableId: string, accountId: number) =>
            `The table ${tableId} was deleted from ${accountId}`,
        },
      },
      fetch: {
        describe: 'Fetch the schema for a HubDB table.',
        positionals: {
          dest: {
            describe: 'Local destination folder to fetch table to',
          },
          tableId: {
            describe: 'HubDB Table ID',
          },
        },
        success: {
          fetch: (tableId: number, path: string) =>
            `Downloaded HubDB table ${tableId} to ${path}`,
        },
      },
      list: {
        tables: `${chalk.bold('Tables')}:`,
        describe: 'List HubDB tables.',
        labels: {
          label: 'Label',
          id: 'ID',
          name: 'Name',
          columns: 'Columns',
          rows: 'Rows',
        },
        success: (accountId: number) =>
          `Showing tables for account ${accountId}:`,
        noTables: (accountId: number) =>
          `No tables found for account ${accountId}.`,
        tablesDisplayed: (
          displayed: number,
          total: number,
          truncated?: number
        ) =>
          `Displaying ${displayed} of ${total} tables${
            truncated
              ? `, the remaining ${truncated} tables were not displayed.`
              : '.'
          }`,
        viewTablesLink: (baseUrl: string, accountId: number) =>
          uiLink('Manage tables in HubSpot', `${baseUrl}/hubdb/${accountId}`),
      },
    },
  },
  init: {
    describe: uiDeprecatedTag(
      `Create a CLI config file and configure authentication for your HubSpot account. Replaced by ${uiCommandReference('hs account auth')}.`
    ),
    verboseDescribe: (
      configName: string,
      command: string,
      authMethod: string
    ) =>
      uiDeprecatedTag(
        `Configure authentication for a HubSpot account. This will create a ${configName} file to store your account information. To configure authentication for additional accounts, run ${command}.\n\nThe recommended authentication method is ${chalk.bold(authMethod)}, which uses an access token tied to a specific user account.\n\nThis command is deprecated because we are moving to global config, and the legacy config format will be replaced. Use ${uiCommandReference('hs account auth')} to create the global config file and add accounts to it, and ${uiCommandReference('hs account link')} to link accounts to a project directory. Run ${uiCommandReference('hs config migrate')} to migrate your existing config.`
      ),
    options: {
      authType: {
        describe: 'Authentication mechanism',
        defaultDescription: (authMethod: string) =>
          `"${authMethod}": An access token tied to a specific user account. This is the recommended way of authenticating with local development tools.`,
      },
      account: {
        describe: 'HubSpot account to authenticate',
      },
      useHiddenConfig: {
        describe:
          "Use the new HubSpot configuration file located in a hidden file in the user's home directory",
      },
    },
    success: {
      configFileCreated: (configPath: string) =>
        `Created config file "${configPath}"`,
      configFileUpdated: (authType: string, account: string | number) =>
        `Connected account "${account}" using "${authType}" and set it as the default account`,
    },
    logs: {
      deprecated: getLegacyConfigDeprecationMessage('hs init'),
      updateConfig: `To update an existing config file, use the ${uiAuthCommandReference()} command.`,
    },
    errors: {
      invalidAccountIdProvided: `--account must be a number.`,
      configFileExists: (configPath: string) =>
        `The config file ${configPath} already exists.`,
      bothConfigFilesNotAllowed: (path: string) =>
        `Unable to create config file, because there is an existing one at "${path}". To create a new config file, delete the existing one and try again.`,
      globalConfigFileExists: `You are using our new global configuration for account management, which is not compatible with this command. Please use ${uiCommandReference('hs account auth')} instead.`,
    },
  },
  mcp: {
    describe: 'Commands for managing HubSpot MCP servers.',
    promotion: {
      activeNudge: `${chalk.bold('Tip:')} Work faster with AI coding tools. Run ${uiCommandReference('hs mcp setup')} to connect HubSpot developer context to supported clients.`,
    },
    setup: {
      describe: `Run ${uiCommandReference('hs mcp setup')} to connect the HubSpot Dev MCP and work faster with your AI coding tools.`,
      installingDocSearch: 'Adding the docs-search mcp server',
      codex: 'Codex CLI',
      claudeCode: 'Claude Code',
      cursor: 'Cursor',
      devin: 'Devin',
      opencode: 'OpenCode',
      vsCode: 'VSCode',
      other: 'Other (manual setup)',
      args: {
        client: 'Target apps to configure',
        standalone:
          'Use npx for all of the hs commands run by the MCP server. This allows you to use the MCP server without having the CLI globally installed.',
        cliVersion: 'Pin a specific CLI version for standalone mode',
        skills:
          'HubSpot skills to install for the selected tools. Pass --skills with no names to skip skills.',
        docsSearch: 'Should the docs search mcp server be installed',
      },
      examples: {
        nonInteractive: 'Configure Claude Code without prompts',
        standalone:
          'Configure Cursor in standalone mode with a pinned CLI version',
      },
      success: (derivedTargets: string[]) =>
        `You can now use the HubSpot CLI MCP Server in ${derivedTargets.join(', ')}.  ${chalk.bold('You may need to restart these tools to apply the changes')}.`,
      errors: {
        errorParsingJsonFIle: (filename: string, errorMessage: string) =>
          `Unable to update ${chalk.bold(filename)} due to invalid JSON: ${errorMessage}`,
        cliVersionRequiresStandalone:
          '`--cli-version` requires `--standalone`. Pass `--standalone` to use a specific CLI version.',
      },
      warnings: {
        openCodeVersionUnknown: `Could not detect your OpenCode version. On OpenCode 2 or later, the HubSpot MCP server may have been added to ${chalk.bold('opencode.json')} in the current directory instead of your global OpenCode config. If it is missing in other directories, update OpenCode and re-run ${uiCommandReference('hs mcp setup')}.`,
      },
      spinners: {
        failedToConfigure: 'Failed to configure the HubSpot mcp server.',
        // Claude
        configuringClaudeCode: 'Configuring Claude Code...',
        configuredClaudeCode: 'Configured Claude Code',
        claudeCodeNotFound:
          "Claude Code is not installed (missing 'claude' command). Install it and re-run hs mcp setup.",
        claudeCodeInstallFailed:
          'Claude Code CLI not working - skipping configuration',
        // Codex
        configuringCodex: 'Configuring Codex...',
        configuredCodex: 'Configured Codex',
        codexNotFound:
          "Codex CLI is not installed (missing 'codex' command). Install it and re-run hs mcp setup.",
        codexInstallFailed: 'Failed to configure Codex',
        // Cursor
        configuringCursor: 'Configuring Cursor...',
        cursorNotFound:
          'Cursor is not installed. Install it and re-run hs mcp setup.',
        failedToConfigureCursor: 'Failed to configure Cursor',
        configuredCursor: 'Configured Cursor',
        alreadyInstalled:
          'HubSpot CLI mcp server already installed, reinstalling',
        // Devin
        configuringDevin: 'Configuring Devin...',
        devinNotFound:
          'Devin is not installed. Install it and re-run hs mcp setup.',
        failedToConfigureDevin: 'Failed to configure Devin',
        configuredDevin: 'Configured Devin',
        // OpenCode
        configuringOpenCode: 'Configuring OpenCode...',
        openCodeNotFound:
          "OpenCode is not installed (missing 'opencode' command). Install it and re-run hs mcp setup.",
        openCodeInstallFailed: 'Failed to configure OpenCode',
        configuredOpenCode: 'Configured OpenCode',
        // VS Code
        configuringVsCode: 'Configuring VSCode...',
        failedToConfigureVsCode: 'Failed to configure VSCode',
        configuredVsCode: 'Configured VSCode',
        vsCodeNotFound:
          "VSCode CLI is not installed (missing 'code' command). Install it and re-run hs mcp setup.",
        vsCodeVersionUnsupported:
          'VSCode 1.99 or later is required for MCP server support. Please update VSCode and try again.',
        // Skills
        installingSkills: 'Installing HubSpot skills...',
        installedSkills: (skillNames: string[], targetDirs: string[]) =>
          `Installed ${skillNames.join(', ')} in ${targetDirs.join(', ')}`,
        failedToInstallSkills: 'Failed to install HubSpot skills',
      },
      otherInstructions: {
        header:
          'To connect the HubSpot MCP server to another tool, add the following MCP server configuration.',
        docsNote:
          "Each tool handles MCP setup differently. Check your tool's documentation for how to add an MCP server using a command or JSON config.",
        commandLabel: 'Command:',
        jsonLabel: 'JSON configuration (for tools that use a config file):',
        skillsNote: (skillsDir: string) =>
          `To add HubSpot skills, copy the folders in ${skillsDir} to your tool's skills folder.`,
      },
      prompts: {
        targets:
          '[--client] Which tools would you like to add the HubSpot CLI MCP server to?',
        targetsRequired: 'Must choose at least one app to configure.',
        standaloneMode:
          'Do you want to run in standalone mode? (This will use npx @hubspot/cli instead of the installed hs command)',
        cliVersion: 'Specify a CLI version to pin (leave blank for latest):',
        selectSkills:
          '[--skills] Which HubSpot skills do you want to install? (optional)',
      },
      skillDescriptions: {
        newApp: 'Plan and create a HubSpot app project',
        fixBuild: 'Find and fix a failed project build',
      },
    },
    start: {
      errors: {
        serverFileNotFound: (serverPath: string) =>
          `MCP server file not found at ${serverPath}`,
        failedToStart: 'Failed to start MCP server',
      },
      startingServer: 'Starting HubSpot CLI MCP server...',
      stopInstructions: 'Press Ctrl+C to stop the server',
      stoppedSuccessfully: 'Stopped successfully.',
      shuttingDown: 'Shutting down MCP server...',
    },
  },
  api: {
    describe:
      'Make an authenticated HTTP request to any HubSpot API endpoint that supports PAKs.',
    verboseDescribe: `Make an authenticated HTTP request to any HubSpot API that supports PAKs using your CLI authentication.\n\nThis command is intended for testing and exploration of HubSpot APIs. It uses the authentication credentials configured in the CLI to make requests on your behalf.\n\nThe endpoint should be the API path, e.g. ${chalk.bold('/crm/v3/objects/contacts')}. The request will be authenticated using the account specified by ${uiCommandReference('--account')} or the default account.\n\nNote: The available endpoints depend on the scopes granted to your personal access key. If you receive a 403 error, check that your key includes the required scopes for the endpoint you are trying to reach. ${uiLink('Learn more about the HubSpot API', 'https://developers.hubspot.com/docs/api-reference/latest/overview')}`,
    positionals: {
      endpoint: {
        describe: 'API endpoint path (e.g. /crm/v3/objects/contacts)',
      },
    },
    options: {
      method: {
        describe:
          'HTTP method to use. Defaults to GET, or POST if --data is provided',
      },
      data: {
        describe:
          'JSON-formatted request body for POST, PUT, and PATCH requests',
      },
    },
    requestLog: (method: string, url: string) => `${chalk.bold(method)} ${url}`,
    requestBodyLog: (body: string) => `Request body: ${body}`,
    responseLog: 'Response:',
    errors: {
      invalidJson:
        'The value passed to --data is not valid JSON. Please provide a valid JSON string.',
      statusLine: (status: number, statusText: string) =>
        `${chalk.red(`${status} ${statusText}`)}`,
    },
  },
  open: {
    describe: 'Open a HubSpot page in your browser.',
    options: {
      list: {
        describe: 'List all supported shortcuts',
      },
    },
    positionals: {
      shortcut: {
        describe: "Shortcut of the link you'd like to open",
      },
    },
    selectLink: 'Select a link to open',
  },
  project: {
    describe: `Commands for managing projects. For more information visit our documentation https://developers.hubspot.com/docs/getting-started/quickstart`,
    profile: {
      describe: 'Commands for managing project profiles',
      verboseDescribe: `Commands for managing project profiles\n\nProfiles are stored at the root of your project's source directory and they make configuration dynamic. Use them to couple specialized configurations of your project to specific HubSpot accounts.\n\nRun ${uiCommandReference('hs project profile add')} to get started!`,
      add: {
        describe: 'Add a new project profile',
        verboseDescribe: `Add a new project profile\n\nProfiles enable you to reference variables in your component configuration files. Use the syntax ${chalk.bold('\${VARIABLE_NAME}')} to reference profile variables in your component configuration files. Then target the profile using the ${uiCommandReference('--profile')} flag when you upload your project.`,
        example: 'Add a new project profile named hsprofile.qa.json',
        exampleCopyFrom:
          'Add a profile and copy variables from the staging profile',
        logs: {
          copyExistingProfile: (profileName: string) =>
            `Found an existing profile. We can copy the variables from ${chalk.bold(
              profileName
            )} into your new profile.`,
          copyExistingProfiles:
            'We can copy the variables from one of your existing profiles into your new profile.',
          profileAdded: (profileName: string) =>
            `Project profile ${chalk.bold(profileName)} was successfully added`,
        },
        prompts: {
          namePrompt: 'Enter a name for the new project profile: ',
          emptyName: 'Profile name cannot be empty',
          targetAccountPrompt:
            '[target-account] Select a target account for this profile',
          copyExistingProfilePrompt: 'Select a profile to copy variables from',
          copyExistingProfilePromptEmpty: "Skip (don't copy any variables)",
          invalidProfileName:
            'Profile name cannot contain special characters or spaces',
        },
        warnings: {
          duplicateTargetAccount: (targetAccountId: number) =>
            `The account ${uiAccountDescription(targetAccountId)} is being used in an existing profile. Make sure to edit your project's name between uploads if you do not want to overwrite the existing project in this account.`,
        },
        errors: {
          unsupportedPlatformVersion:
            'This command is only available for projects 2025.2 and later.',
          profileExists: (profileName: string) =>
            `Profile ${chalk.bold(profileName)} already exists. Please choose a different name.`,
          invalidTargetAccount: 'Target account is not configured in the CLI',
          noAccountsConfigured: 'No accounts configured in the CLI',
          failedToLoadProfile: (profileName: string) =>
            `Unable to copy variables. Failed to load profile ${chalk.bold(profileName)}`,
          copyFromProfileNotFound: (profileName: string) =>
            `Profile ${chalk.bold(profileName)} does not exist. Available profiles can be found in your project source directory.`,
          failedToCreateProfile: 'Failed to create profile',
        },
        positionals: {
          name: 'The name of the project profile',
        },
        options: {
          targetAccount: 'The target account ID for this profile',
          copyFrom: 'Copy variables from an existing profile',
        },
      },
      delete: {
        describe: 'Delete an existing project profile',
        example: 'Delete a project profile named hsprofile.qa.json',
        logs: {
          profileDeleted: (profileName: string) =>
            `Project profile ${chalk.bold(profileName)} was successfully deleted`,
          deletedProject: (accountId: number) =>
            `Successfully deleted the project from ${uiAccountDescription(
              accountId
            )}`,
          didNotDeleteProject: (accountId: number) =>
            `Did not delete the project from ${uiAccountDescription(
              accountId
            )}`,
        },
        debug: {
          failedToLoadProfile: (profileName: string) =>
            `Failed to load profile ${chalk.bold(profileName)}`,
        },
        prompts: {
          deleteProfilePrompt: 'Select a profile to delete from your project',
          deleteProjectPrompt: (accountId: number) =>
            `Would you like to delete this project from ${uiAccountDescription(
              accountId
            )}?`,
        },
        errors: {
          unsupportedPlatformVersion:
            'This command is only available for projects 2025.2 and later.',
          noProfileFound: (profileName: string) =>
            `No profile with filename ${chalk.bold(profileName)} found in your project.`,
          noProfilesFound: 'No profiles found in your project.',
          failedToDeleteProfile: (profileName: string) =>
            `Unable to delete profile ${chalk.bold(profileName)}. Please try again.`,
          failedToDeleteProject: (accountId: number) =>
            `Failed to delete the project from ${uiAccountDescription(
              accountId
            )}`,
        },
        positionals: {
          name: 'The name of the project profile',
        },
      },
    },
    dev: {
      describe: 'Start local dev for the current project.',
      logs: {
        header: 'HubSpot projects local development',
        learnMoreMessageV2: `Learn more about ${uiLink(
          'HubSpot projects local dev',
          'https://developers.hubspot.com/docs/developer-tooling/local-development/hubspot-cli/project-commands#start-a-local-development-server'
        )} | ${uiLink('HubSpot account types', 'https://developers.hubspot.com/docs/getting-started/account-types')}`,
        profileProjectAccountExplanation: (
          accountId: number,
          profileName: string
        ) =>
          `Using account ${uiAccountDescription(accountId)} from profile ${chalk.bold(profileName)} for project upload`,
        defaultProjectAccountExplanation: (accountId: number) =>
          `Using default account ${uiAccountDescription(accountId)} for project upload`,
        projectAccountFlagExplanation: (accountId: number) =>
          `Using account ${uiAccountDescription(accountId)} provided by the --project-account flag for project upload`,
        defaultSandboxOrDevTestTestingAccountExplanation: (accountId: number) =>
          `Using default account ${uiAccountDescription(accountId)} for testing`,
        testingAccountFlagExplanation: (accountId: number) =>
          `Using account ${uiAccountDescription(accountId)} provided by the --testing-account flag for testing`,
      },
      errors: {
        noAccount: (accountId: number) =>
          `An error occurred while reading account ${uiAccountDescription(accountId)} from your config. Run ${uiAuthCommandReference()} to re-auth this account.`,
        unsupportedPlatformVersion: (platformVersion: string) =>
          `Local development is not supported for platform version ${chalk.bold(platformVersion)}. Please upgrade to 2025.2 or later.`,
        noRunnableComponents: `No supported components were found in this project. Run ${uiCommandReference('hs project add')} to see a list of available components and add one to your project.`,
        accountNotCombined: `\nLocal development of unified apps is currently only compatible with accounts that are opted into the unified apps beta. Make sure that this account is opted in or switch accounts using ${uiCommandReference('hs account use')}.`,
        localDevAlreadyRunning: `Another ${uiCommandReference('hs project dev')} process is already running. To proceed with local development of this project, stop the existing process and re-run ${uiCommandReference('hs project dev')}.`,
        autoUploadRequiresAutoDeploy: `${uiCommandReference('hs project dev --auto-upload')} requires auto-deploy to be enabled for this project, since auto-upload deploys every change. Enable auto-deploy in your project settings, or run ${uiCommandReference('hs project dev')} without it.`,
      },
      examples: {
        default: 'Start local dev for the current project',
      },
      prompts: {
        selectProfile:
          '[--profile] Select a profile to use for local development',
      },
      options: {
        profile: 'The profile to target during local dev',
        projectAccount:
          'The id of the account to upload your project to. Must be used with --testing-account.',
        testingAccount:
          'The id of the account to install apps and test on. Must be used with --project-account.',
        port: `The port for the local dev server. Defaults to ${LOCAL_DEV_DEFAULT_PORT}.`,
        autoUpload:
          'Automatically upload local changes to HubSpot as you edit files, instead of uploading manually from the Local Dev Panel.',
      },
    },
    create: {
      describe: 'Create a new project.',
      errors: {
        failedToDownloadProject:
          'Failed to download project. Please try again later.',
        invalidTemplateSource:
          'Invalid template source provided. Use the format <Owner>/<Repo> and try again.',
        failedToFetchProjectList:
          'Failed to fetch the list of available project templates. Please try again later.',
        cannotNestProjects: (projectDir: string) =>
          `A project already exists at ${projectDir}. Projects cannot be nested within other projects. Please choose a different destination and try again.`,
      },
      warnings: {
        betaPlatformVersion: (platformVersion: string) =>
          `Your portal must be enrolled in the beta to use platform version ${platformVersion}. If you are not enrolled in the beta, your upload will fail. ${uiLink('Enroll in the beta', getProductUpdatesUrl('286886'))}`,
      },
      logs: {
        success: (projectName: string, projectDest: string) =>
          `Project ${chalk.bold(projectName)} was successfully created in ${projectDest}`,
      },
      creatingComponent: (isProjectEmpty: boolean, projectName: string) =>
        `${isProjectEmpty ? `Creating empty project [${chalk.bold(projectName)}]` : `Adding feature(s) to app [${chalk.bold(projectName)}]`}\n`,
      success: (isProjectEmpty: boolean, projectName: string) =>
        `${isProjectEmpty ? `Created empty project [${chalk.bold(projectName)}]` : `Added feature(s) to app [${chalk.bold(projectName)}]`}\n`,
      failure: (isProjectEmpty: boolean, projectName: string) =>
        `${isProjectEmpty ? `Failed to create project [${chalk.bold(projectName)}]` : `Failed to add feature(s) to app [${chalk.bold(projectName)}]`}\n`,
      prompts: {
        parentComponents:
          '[--project-base] Choose what to include in your project:',
        emptyProject: 'Empty Project',
        app: 'App',
      },
      examples: {
        default: 'Create a new project',
        templateSource:
          'Create a new project from a custom GitHub repository. The repository must contain a valid project template and a config.json file defining the available templates',
      },
      options: {
        dest: {
          describe: 'Directory where the project should be created',
        },
        name: {
          describe: 'Project name (cannot be changed)',
        },
        template: {
          describe:
            'The starting template.  Only applies when platform version is less than 2025.2.',
        },
        templateSource: {
          describe:
            'Path to custom GitHub repository from which to create project template. Only applies when platform version is less than 2025.2.',
        },
        platformVersion: {
          describe: 'The target platform version for the new project.',
        },
        projectBase: {
          describe: 'The top level component to include in the project.',
        },
        distribution: {
          describe: 'How the app will be distributed.',
        },
        auth: {
          describe: 'Authentication model for the app.',
        },
        features: {
          describe: `Features to include in the project. Only valid if project-base is ${PROJECT_WITH_APP}`,
        },
      },
    },
    migrateApp: {
      describe: uiDeprecatedTag(
        `Migrate a public app to the projects framework. ${MIGRATION_SUPPORT_CUTOFF_NOTICE}`
      ),
      verboseDescribe: uiDeprecatedTag(
        `Migrate a public app to the projects framework. This command walks you through the fields required to complete the migration and downloads the project source code into a directory of your choosing.\n\n${chalk.bold.yellow(MIGRATION_SUPPORT_CUTOFF_NOTICE)}`
      ),
      examples: {
        default: 'Migrate a public app to the projects framework',
      },
      options: {
        appId: {
          describe:
            'The ID for the public app being migrated to the projects framework',
        },
        dest: {
          describe: 'Directory where the project should be created',
        },
        name: {
          describe: 'Project name (cannot be changed)',
        },
      },
      header: `This command will migrate an app to the projects framework. It will walk you through the fields required to complete the migration and download the project source code into a directory of your choosing.\n${uiLink('Learn more about migrating apps to the projects framework', 'https://developers.hubspot.com/docs/platform/migrate-a-public-app-to-projects')}`,
      migrationStatus: {
        inProgress: () =>
          `Converting app configuration to ${chalk.bold(LEGACY_PUBLIC_APP_FILE)} component definition ...`,
        success: () =>
          `${chalk.bold('Your app was converted and build #1 is deployed')}`,
        done: () =>
          `Converting app configuration to ${LEGACY_PUBLIC_APP_FILE} component definition ... DONE`,
        failure: () =>
          `Converting app configuration to ${LEGACY_PUBLIC_APP_FILE} component definition ... FAILED`,
      },
      warning: {
        title: `${chalk.bold('You are about to migrate an app to the projects framework')}\n`,
        projectConversion: `${chalk.bold('The selected app will be converted to a project component.')}\n`,
        appConfig: `All supported app configuration will be moved to the ${chalk.bold(LEGACY_PUBLIC_APP_FILE)} component definition file. Future updates to those features must be made through the project build and deploy pipeline, not the developer account UI.\n`,
        buildAndDeploy:
          'This will create a new project with a single app component and immediately build and deploy it to your developer account (build #1).\n',
        existingApps: `${chalk.bold('This will not affect existing app users or installs.')}`,
        copyApp:
          'We strongly recommend making a copy of your app to test this process in a development app before replacing production.',
      },
      migrationInterrupted:
        '\nThe command is terminated, but app migration is still in progress. Please check your account to ensure that the project and associated app have been created successfully.',
      createAppPrompt:
        "Proceed with migrating this app to a project component (this process can't be aborted)?",
      projectDetailsLink: 'View project details in your developer account',
      errors: {
        noAppsForProject: (projectName: string) =>
          `No apps associated with project ${projectName}`,
        noAccountConfig:
          'No account configuration found. Please check your account settings.',
        projectAlreadyExists: (projectName: string) =>
          `A project with name ${projectName} already exists. Please choose another name.`,
        invalidApp: (appId: number) =>
          `Could not migrate appId ${appId}. This app cannot be migrated at this time. Please choose another public app.`,
        migrationFailed: 'Migration Failed',
        notAllowedWithinProject: `This command cannot be run from within a project directory. Run the command again from outside a project directory. If you are trying to migrate a project, run ${uiCommandReference('hs project migrate')}`,
      },
    },
    migrate: {
      preamble: (platformVersion: string) =>
        `This command will migrate an existing project to platformVersion ${platformVersion}.  It will walk you through the fields required to complete the migration and download the new project source code into the project source directory.  It will also copy all of your existing files to a new directory (archive) in case you need access to your old files later.`,
      describe: uiDeprecatedTag(
        `Migrate an existing project to the new version of the projects framework. ${MIGRATION_SUPPORT_CUTOFF_NOTICE}`
      ),
      verboseDescribe: uiDeprecatedTag(
        `Migrate an existing project to a newer platform version. This command walks you through the fields required to complete the migration and downloads the new project source code into the project source directory. Your existing files are copied to a new directory (archive) in case you need access to them later.\n\n${chalk.bold.yellow(MIGRATION_SUPPORT_CUTOFF_NOTICE)}`
      ),
      errors: {
        noProjectConfig: (command: string) =>
          `No project detected. Please run this command again from a project directory.  If you are trying to migrate an app, run ${command}`,
      },
      examples: {
        default:
          'Migrate an existing project to the new version of the projects framework.',
      },
    },
    cloneApp: {
      describe: 'Clone a public app using the projects framework.',
      examples: {
        default: 'Clone a public app using the projects framework',
      },
      options: {
        appId: {
          describe: 'The ID for the public app being cloned',
        },
        dest: {
          describe: 'Directory where the project should be created',
        },
      },
      cloneStatus: {
        inProgress: `Cloning app configuration to ${chalk.bold(LEGACY_PUBLIC_APP_FILE)} component definition ...`,
        done: `Cloning app configuration to ${LEGACY_PUBLIC_APP_FILE} component definition ... DONE`,
        success: (dest: string) => `Your cloned project was created in ${dest}`,
        failure: `Cloning app configuration to ${LEGACY_PUBLIC_APP_FILE} component definition ... FAILED`,
      },
      errors: {
        invalidAccountTypeTitle: () =>
          `${chalk.bold('Developer account not targeted')}`,
        invalidAccountTypeDescription: (
          useCommand: string,
          authCommand: string
        ) =>
          `Only public apps created in a developer account can be converted to a project component. Select a connected developer account with ${useCommand} or ${authCommand} and try again.`,
        couldNotWriteConfigPath: (configPath: string) =>
          `Failed to write project config at ${configPath}`,
        noAccountConfig: (accountId: number) =>
          `No account config found for ${uiAccountDescription(accountId)}`,
      },
    },
    add: {
      describe: 'Create a new component within a project.',
      options: {
        name: {
          describe: 'The name for your newly created component',
        },
        type: {
          describe:
            "The path to the component type's location within the hubspot-project-components Github repo: https://github.com/HubSpot/hubspot-project-components",
        },
        distribution: {
          describe: 'The distribution method for the app.',
        },
        auth: {
          describe: 'The authentication type for the app.',
        },
        features: {
          describe: 'Which features to include with the app.',
        },
      },
      creatingComponent: (projectName: string) =>
        `Adding feature(s) to app [${chalk.bold(projectName)}]\n`,
      success: (projectName: string) =>
        `Added feature(s) to app [${chalk.bold(projectName)}]\n`,
      failure: (projectName: string) =>
        `Failed to add feature(s) to app [${chalk.bold(projectName)}]\n`,
      error: {
        failedToDownloadComponent:
          'Failed to download project. Please try again later.',
        invalidComponentType: (componentType: string) =>
          `'${componentType}' is not a valid project component type.`,
        maxExceeded: (maxCount: number) =>
          `This project has the maximum allowed(${maxCount})`,
        authTypeNotAllowed: (authType: string) =>
          `Requires auth type '${authType}'.`,
        distributionNotAllowed: (dist: string) =>
          `Requires distribution '${dist}'.`,
        portalDoesNotHaveAccessToThisFeature: () =>
          "This account doesn't have access to this feature.",
        locationInProject:
          'This command must be run from within a project directory.',
        failedToFetchComponentList:
          'Failed to fetch the list of available features. Please try again later.',
        projectContainsPublicApp:
          'This project contains a public app. This command is currently only compatible with projects that contain private apps.',
      },
      examples: {
        default: 'Create an app feature within your project',
        withFlags: 'Use --name and --type flags to bypass the prompt.',
      },
    },
    deploy: {
      describe: 'Deploy a project build.',
      deployBuildIdPrompt: '[--build] Deploy which build?',
      profileMessage: (profileName: string, accountId: number) =>
        `Deploying with ${chalk.bold(profileName)} profile: ${uiAccountDescription(accountId)}`,
      debug: {
        deploying: (path: string) => `Deploying project at path: ${path}`,
      },
      errors: {
        deploy: 'Deploy error: an unknown error occurred.',
        noBuilds: 'Deploy error: no builds for this project were found.',
        noSuccessfulBuilds:
          'Deploy error: no successful builds for this project were found.',
        noBuildId: 'You must specify a build to deploy',
        notSupportedForBuildVersion: `This build's platform version does not support deploy. Run ${uiCommandReference('hs project release create')} to create a release instead.`,
        projectNotFound: (accountId: number, projectName: string) =>
          `The project ${chalk.bold(projectName)} does not exist in account ${uiAccountDescription(accountId)}. Run ${uiCommandReference('hs project upload')} to upload your project files to HubSpot.`,
        buildIdDoesNotExist: (
          accountId: number,
          buildId: number,
          projectName: string
        ) =>
          `Build ${buildId} does not exist for project ${chalk.bold(projectName)}. Run ${uiCommandReference('hs project list-builds')} to view existing builds for this project.`,
        buildAlreadyDeployed: (
          accountId: number,
          buildId: number,
          projectName: string
        ) =>
          `Build ${buildId} is already deployed. ${uiLink(
            'View project builds in HubSpot',
            getProjectDetailUrl(projectName, accountId)!
          )}`,
        deployContainsRemovals: (componentName: string) =>
          `- This deploy would remove the ${chalk.bold(componentName)} component. To proceed, run the deploy command with the ${uiCommandReference('--force')} flag`,
        deployBlockedHeader:
          "This build couldn't be deployed because it will be too disruptive for existing users. Fix the following issues and try again:",
        deployWarningsHeader: `Deploying this build might have unintended consequences for users. Review the following issues and run ${uiCommandReference('hs project deploy --force')} to try again:`,
        deployIssueComponentGeneric: (uid: string, componentTypeName: string) =>
          `- [${mapToUserFriendlyName(componentTypeName)}] ${chalk.bold('(' + uid + ')')}  reported issues with the deploy`,
        deployIssueComponentWarning: (
          uid: string,
          componentTypeName: string,
          message: string
        ) =>
          `- [${mapToUserFriendlyName(componentTypeName)}] ${chalk.bold('(' + uid + ')')} ${message}`,
      },
      examples: {
        default: 'Deploy the last successful build of the current project',
        withOptions: 'Deploy build 5 of the project my-project',
        withProfile: 'Deploy using the provided profile',
      },
      options: {
        build: 'Project build ID to be deployed',
        project: 'Project name',
        profile: 'The profile to target with this deploy',
        force:
          'Skip warnings and force deploy. Use this carefully as it will bypass warnings for destructive actions.',
        deployLatestBuild:
          'Deploy the last successful build of the current project',
      },
    },
    release: {
      describe: 'Manage project releases.',
      create: {
        describe: 'Create a release for a project build.',
        verboseDescribe: `Create a release for a project build\n\nReleases mark an uploaded build with an auto-generated semantic version tag (e.g. v1.0.0).\n\nBy default, the latest build is used. Use ${uiCommandReference('--build')} to specify a different build ID.`,
        confirmPrompt: (projectName: string, buildId: number) =>
          `Create a release for project ${chalk.bold(projectName)} using build ${chalk.bold(String(buildId))}?`,
        success: (releaseTag: string, buildId: number) =>
          `Release ${chalk.bold(releaseTag)} created for build ${chalk.bold(String(buildId))}.`,
        successNoTag: (buildId: number) =>
          `Released build ${chalk.bold(String(buildId))}. Your project is now live.`,
        cancelled: 'Release creation cancelled.',
        buildIdPrompt: '[--build] Select a successful build to release:',
        noUploadMessage: 'No upload message',
        buildStatus: {
          BUILDING: 'Build in progress',
          FAILURE: 'Build failed',
          PENDING: 'Pending',
          PREPARING: 'Preparing',
        },
        uploadPrompt: (projectName: string) =>
          `No successful builds for project ${chalk.bold(projectName)}. Would you like to upload it?`,
        errors: {
          projectNotFound: (accountId: number, projectName: string) =>
            `The project ${chalk.bold(projectName)} does not exist in account ${uiAccountDescription(accountId)}. Run ${uiCommandReference('hs project upload')} to upload your project files to HubSpot.`,
          buildNotFound: (buildId: number, projectName: string) =>
            `Build ${chalk.bold(String(buildId))} was not found for project ${chalk.bold(projectName)}. Run ${uiCommandReference('hs project list-builds')} to view existing builds or ${uiCommandReference('hs project upload')} to upload a build first.`,
          noSuccessfulBuilds: (projectName: string) =>
            `No successful builds found for project ${chalk.bold(projectName)}. Run ${uiCommandReference('hs project upload')} to create a new build.`,
          incompatibleBuildVersion: `This build's platform version does not support releases. Upgrade your project to a newer platform version to use releases.`,
        },
        options: {
          build: 'Build ID to release. Defaults to the latest build.',
          force:
            'Skip all confirmation prompts, including automatic upload when no build exists.',
        },
        examples: {
          default: 'Create a release for the latest build',
          withBuild: 'Create a release for a specific build',
        },
      },
      list: {
        describe: 'List releases for the current project.',
        verboseDescribe: `List releases for the current project\n\nDisplays all releases in sorted order, newest first. Includes the version tag, build ID, and creation date. Use ${uiCommandReference('--limit')} to control how many results are shown.`,
        noReleases: 'No releases found for this project.',
        showingReleases: (count: number, projectName: string) =>
          `Showing ${count} release${count === 1 ? '' : 's'} for ${chalk.bold(projectName)}:`,
        continueOrExitPrompt: 'Press <enter> to load more, or ctrl+c to exit',
        errors: {
          projectNotFound: (accountId: number, projectName: string) =>
            `The project ${chalk.bold(projectName)} does not exist in account ${uiAccountDescription(accountId)}. Run ${uiCommandReference('hs project upload')} to upload your project files to HubSpot.`,
        },
        options: {
          limit: 'Number of releases to show',
        },
        examples: {
          default: 'List releases for the current project',
          withLimit: 'Show only the 5 most recent releases',
        },
      },
      info: {
        describe: 'Show details about a specific release.',
        verboseDescribe: `Show details about a specific release\n\nDisplays the release tag, build ID, creation date, and list of components included in the release. Use ${uiCommandReference('--json')} for machine-readable output.`,
        releaseDetails: (releaseTag: string, projectName: string) =>
          `Release ${chalk.bold(releaseTag)} for ${chalk.bold(projectName)}:`,
        components: 'Components:',
        noComponents: 'No components found for this release.',
        moreReleasesHint: `Not all releases are shown. Use ${uiCommandReference('--tag')} to look up an older release directly.`,
        selectRelease: (projectName: string) =>
          `Select a release for ${chalk.bold(projectName)}`,
        errors: {
          releaseNotFound: (releaseTag: string, projectName: string) =>
            `Release ${chalk.bold(releaseTag)} was not found for project ${chalk.bold(projectName)}. Verify the project has been uploaded and the release tag exists. Run ${uiCommandReference('hs project release list')} to view existing releases.`,
          noReleases: 'No releases found for this project.',
        },
        options: {
          tag: 'Release tag to look up (e.g. v1.0.0)',
        },
        examples: {
          default: 'Show details about a specific release',
          json: 'Output release details as JSON',
        },
      },
      preview: {
        describe: 'Build and preview a project on a target portal.',
        verboseDescribe: `Build and preview a project on a target portal\n\nUploads the current project (unless ${uiCommandReference('--build')} is passed), then deploys that build to the target portal so you can try it before releasing it. Use ${uiCommandReference('--target')} to choose the portal.`,
        uploadPrompt: (projectName: string) =>
          `No successful builds for project ${chalk.bold(projectName)}. Would you like to upload it?`,
        errors: {
          targetRequired: `${uiCommandReference('--target=<portalId>')} is required to specify the portal to preview on.`,
          previewFailed: 'The preview failed.',
        },
        options: {
          build: 'Build ID to preview. Defaults to the latest build.',
          target: 'Portal ID to preview the build on.',
          force:
            'Skip all confirmation prompts, including automatic upload when no build exists.',
        },
        examples: {
          default: 'Build and preview the current project on a target portal',
          withBuild: 'Preview a specific build on a target portal',
        },
      },
    },
    listBuilds: {
      describe: "List the project's builds.",
      continueOrExitPrompt: 'Press <enter> to load more, or ctrl+c to exit',
      viewAllBuildsLink: 'View all builds',
      showingNextBuilds: (count: number, projectName: string) =>
        `Showing the next ${count} builds for ${projectName}`,
      showingRecentBuilds: (
        count: number,
        projectName: string,
        viewAllBuildsLink: string
      ) =>
        `Showing the most ${count} recent builds for ${projectName}. ${viewAllBuildsLink}.`,
      errors: {
        noBuilds: 'No builds for this project were found.',
        projectNotFound: (projectName: string) =>
          `Project ${projectName} not found.`,
      },
      options: {
        project: {
          describe: 'Project name',
        },
        limit: {
          describe: 'Limit the number of builds to output',
        },
      },
      examples: {
        default: 'List the builds for the current project',
        withLimit: 'List the five most recent builds for the current project',
        json: 'Output the builds for the current project as JSON',
      },
    },
    logs: {
      describe:
        'Get execution logs for a serverless function within a project.',
      errors: {
        noProjectConfig:
          'No project detected. Run this command again from a project directory.',
        failedToFetchProjectDetails:
          'There was an error fetching project details',
        noFunctionsLinkText: 'Visit developer docs',
        noFunctionsInProject: `There aren't any functions in this project\n\t- Run ${uiCommandReference('hs project logs --help')} to learn more about logs\n\t- ${uiLink(
          'Visit developer docs',
          'https://developers.hubspot.com/docs/platform/serverless-functions'
        )} to learn more about serverless functions`,
        noFunctionWithName: (name: string) => `No function with name "${name}"`,
        functionNameRequired: `A function name is required. Pass ${uiCommandReference('--function=<name>')} or run without it to select one interactively.`,
        functionNotDeployed: (name: string) =>
          `The function with name "${name}" is not deployed`,
        projectLogsManagerNotInitialized:
          'Function called on ProjectLogsManager before initialization',
        noDeployedBuild:
          'This project has not been deployed yet. Deploy the project first, then try again.',
        noSuccessfulBuild: (platformVersion: string) =>
          `This project has no successful build on platform version ${chalk.bold(platformVersion)} yet. Run ${uiCommandReference('hs project upload')} to build the project, then try again.`,
        generic: 'Error fetching logs',
      },
      logs: {
        showingLogs: 'Showing logs for:',
        hubspotLogsDirectLink: (url: string) =>
          `${uiLink('View function logs in HubSpot', url)}`,
        noLogsFound: (name: string) => `No logs were found for "${name}"`,
      },
      table: {
        accountHeader: 'Account',
        functionHeader: 'Function',
        endpointHeader: 'Endpoint',
      },
      examples: {
        default:
          'Open the project logs prompt to get logs for a serverless function',
        withOptions:
          'Get logs for function named "my-function" within the app named "app" within the project named "my-project"',
      },
      options: {
        app: {
          describe: 'App name',
        },
        compact: {
          describe: 'Output compact logs',
        },
        tail: {
          describe: 'Tail logs',
        },
        latest: {
          describe: 'Retrieve most recent log only',
        },
        limit: {
          describe: 'Limit the number of logs to output',
        },
        function: {
          describe: 'App function name',
        },
      },
    },
    upload: {
      describe: 'Upload your project files and create a new build.',
      examples: {
        default: 'Upload a project into your HubSpot account',
        withProfile:
          'Upload a project into your HubSpot account when using profiles',
        withPreview: 'Upload and preview the build on a target portal',
      },
      logs: {
        forceCreateDeprecated: `The ${uiCommandReference('--force-create')} flag is deprecated. Use ${uiCommandReference('--force')} instead.`,
        buildSucceeded: (buildId: number) => `Build #${buildId} succeeded\n`,
        readyToGoLive: '🚀 Ready to take your project live?',
        runCommand: (command: string) =>
          `Run \`${uiCommandReference(command)}\``,
        autoDeployDisabled: (deployCommand: string) =>
          `Automatic deploys are disabled for this project. Run ${uiCommandReference(deployCommand)} to deploy this build.`,
        autoDeploySkipped: (deployCommand: string) =>
          `Auto-deploy was skipped for this build. Run ${uiCommandReference(deployCommand)} to deploy this build.`,
        releaseManagementRequired: (releaseCommand: string) =>
          `This build is not live yet. Run ${uiCommandReference(releaseCommand)} to release it. Apps then go live when you roll the release out in the projects UI.`,
        uploadingWithProfile: (profileName: string, accountId: number) =>
          `Initializing project upload with ${chalk.bold(profileName)} profile: ${uiAccountDescription(accountId)}`,
        uploadingToAccount: (accountId: number) =>
          `Initializing project upload to account ${uiAccountDescription(accountId)}`,
        uploadedToAccount: (accountId: number) =>
          `Project uploaded to ${uiAccountDescription(accountId)}`,
      },
      errors: {
        projectLockedError: `Your project is locked. This may mean that another user is running the ${uiCommandReference('hs project dev')} command for this project. If this is you, unlock the project in Projects UI.`,
        previewRequiresTarget: `${uiCommandReference('--preview')} requires ${uiCommandReference('--target=<portalId>')} to specify the portal to preview on.`,
        targetRequiresPreview: `${uiCommandReference('--target')} can only be used with ${uiCommandReference('--preview')}.`,
      },
      options: {
        force: {
          describe: 'Skip confirmation prompts and force the upload.',
        },
        forceCreate: {
          describe: uiDeprecatedTag(
            `Automatically create project if it does not exist. Use ${uiCommandReference('--force')} instead.`
          ),
        },
        message: {
          describe:
            'Add a message when you upload your project and create a build',
        },
        profile: {
          describe: 'Profile to target for this upload',
        },
        skipNpmAudit: {
          describe: 'Skip the npm audit security check before uploading',
        },
        skipAutoDeploy: {
          describe: 'Skip automatic deployment after a successful build',
        },
        preview: {
          describe:
            'Preview the build on a target portal after a successful upload',
        },
        target: {
          describe: 'Portal ID to preview the build on',
        },
      },
    },
    watch: {
      describe:
        'Watch your local project for changes and automatically upload changed files to a new build in HubSpot.',
      examples: {
        default: 'Start watching the current project',
      },
      logs: {
        processExited: 'Stopping watcher...',
        watchCancelledFromUi: `The watch process has been cancelled from the UI. Any changes made since cancelling have not been uploaded. To resume watching, rerun ${uiCommandReference('hs project watch')}.`,
        resuming: 'Resuming watcher...',
        uploadSucceeded: (remotePath: string, filePath: string) =>
          `Uploaded file "${filePath}" to "${remotePath}"`,
        deleteFileSucceeded: (remotePath: string) =>
          `Deleted file "${remotePath}"`,
        deleteFolderSucceeded: (remotePath: string) =>
          `Deleted folder "${remotePath}"`,
        watching: (projectDir: string) =>
          `Watcher is ready and watching "${projectDir}". Any changes detected will be automatically uploaded.`,
        previousStagingBuildCancelled:
          'Killed the previous watch process. Please try running `hs project watch` again',
      },
      options: {
        initialUpload: {
          describe: 'Upload directory before watching for updates',
        },
      },
      debug: {
        pause: 'Pausing watcher, attempting to queue build',
        buildStarted: 'Build queued.',
        extensionNotAllowed: (filePath: string) =>
          `Skipping "${filePath}" due to unsupported extension`,
        ignored: (filePath: string) =>
          `Skipping "${filePath}" due to an ignore rule`,
        uploading: (filePath: string, remotePath: string) =>
          `Attempting to upload file "${filePath}" to "${remotePath}"`,
        attemptNewBuild: 'Attempting to create a new build',
        fileAlreadyQueued: (filePath: string) =>
          `File "${filePath}" is already queued for upload`,
      },
      errors: {
        projectLockedError: `Your project is locked. This may mean that another user is running the ${chalk.bold(`hs project dev`)} command for this project. If this is you, unlock the project in Projects UI.`,
        uploadFailed: (remotePath: string, filePath: string) =>
          `Failed to upload file "${filePath}" to "${remotePath}"`,
        deleteFileFailed: (remotePath: string) =>
          `Failed to delete file "${remotePath}"`,
        deleteFolderFailed: (remotePath: string) =>
          `Failed to delete folder "${remotePath}"`,
        v2ApiError: (platformVersion: string) =>
          `${uiCommandReference('hs project watch')} is not supported for platform version '${platformVersion}' use ${uiCommandReference('hs project dev')} instead to develop locally. ${uiLink('How to develop locally', 'https://developers.hubspot.com/docs/guides/crm/ui-extensions/local-development')}`,
      },
    },
    download: {
      describe: 'Download your project files from HubSpot.',
      examples: {
        default: 'Download the project myProject into myProjectFolder folder',
        currentProject:
          'Download build 3 of the current project into the current project directory',
        json: 'Output the download result as JSON for scripting',
      },
      logs: {
        downloadCancelled: 'Cancelling project download',
        downloadSucceeded: (buildId: number, projectName: string) =>
          `Downloaded build "${buildId}" from project "${projectName}"`,
        filesOnlyInArchive: (
          files: string[],
          hiddenCount: number,
          diffFilePath?: string
        ) =>
          [
            'These files existed locally but are not in the downloaded build. They are available in the archive directory:',
            ...files.map(file => `${indent(2)}- ${file}`),
            ...(hiddenCount > 0
              ? [`${indent(2)}...and ${hiddenCount} more`]
              : []),
            ...(hiddenCount > 0 && diffFilePath
              ? [`\nThe full list can be viewed in ${chalk.bold(diffFilePath)}`]
              : []),
          ].join('\n'),
        filesCopiedBack: (copiedCount: number, srcPath: string) =>
          `Copied ${copiedCount} ${copiedCount === 1 ? 'file' : 'files'} back to ${chalk.bold(srcPath)}`,
        sourceContentsArchived: (archiveLocation: string) =>
          `The previous contents of your project have been moved to ${archiveLocation}. Once you have reviewed them, you can safely delete that directory.`,
      },
      errors: {
        downloadFailed: 'Something went wrong downloading the project',
        projectNotFound: (projectName: string, accountId: string) =>
          `Your project ${chalk.bold(projectName)} could not be found in ${accountId}`,
        noBuildIdToDownload: 'No build ID available for download',
        restoreFailed: (archiveDest: string) =>
          `Extracting the downloaded build failed, and your original project files could not be restored automatically. They are in ${chalk.bold(archiveDest)}.`,
        archiveAlreadyExists: (archiveDest: string) =>
          `Cannot download into the current project because ${chalk.bold(archiveDest)} already exists. Delete or rename it and run the command again.`,
      },
      warnings: {
        filesNotCopiedBack: (failedCount: number) =>
          `${failedCount} ${failedCount === 1 ? 'file' : 'files'} could not be copied back. ${failedCount === 1 ? 'It is' : 'They are'} still available in the archive directory.`,
        sourceWillBeArchived: (archiveLocation: string) =>
          `Your current project source files will be moved to ${archiveLocation}.\nBack up any local changes in this project before you continue.`,
        sourceRestored:
          'Extracting the downloaded build failed. Your original project files have been restored. The archive directory was left in place and can be deleted.',
      },
      archiveLocation: (archivePath: string) =>
        `the archive directory in your project root (${chalk.bold(archivePath)})`,
      prompts: {
        confirmCopyFilesBack: (fileCount: number) =>
          `[--keep-local-files] Copy ${fileCount === 1 ? 'this file' : `these ${fileCount} files`} back into your project source directory?`,
        confirmDownload: (buildId: number, projectName: string) =>
          `[--force] Download build "${buildId}" of project "${projectName}"?`,
      },
      options: {
        build: {
          describe: 'The build to download (defaults to the latest build)',
        },
        force: {
          describe: 'Skip the confirmation prompt before archiving your source',
        },
        keepLocalFiles: {
          describe:
            'Copy local files missing from the build back into the source directory without prompting (--no-keep-local-files skips)',
        },
        project: {
          describe:
            'The name of the project to download (defaults to the current project)',
        },
        dest: {
          describe: 'Destination folder for the project',
        },
      },
    },
    open: {
      describe: "Open the project's details page in the browser.",
      options: {
        project: {
          describe: 'Name of project to open',
        },
      },
      examples: {
        default: 'Opens the projects page for the specified account',
      },
      success: (projectName: string) => `Successfully opened "${projectName}"`,
    },
    feedback: {
      describe: 'Leave feedback or file a bug report.',
      verboseDescribe: `Leave feedback or file a bug report.\n\nPass ${uiCommandReference('--message')} to send feedback from the terminal. Run ${uiCommandReference('hs feedback')} without it to open the feedback form in your browser instead.\n\nThe feedback includes your account ID, your user ID, and the CLI version.`,
      options: {
        message: {
          describe:
            'Feedback to send. If omitted, opens the feedback form in your browser.',
        },
        source: {
          describe: `Who is sending the feedback. Required with ${uiCommandReference('--message')} unless the ${FEEDBACK_SOURCE_ENV_VAR} environment variable is set.`,
        },
      },
      examples: {
        openForm: 'Open the feedback form in your browser',
        submit: 'Send feedback from the terminal',
        submitAsAgent: 'Send feedback on behalf of an AI agent',
      },
      openPrompt: 'Open the feedback form in your browser?',
      success: (url: string) =>
        `We opened ${uiLink('the developer feedback form', url)} in your browser.`,
      error: (url: string) =>
        `Navigate to ${uiLink('the developer feedback form', url)} to leave feedback.`,
      nonInteractive: (url: string) =>
        `To send feedback from the terminal, run ${uiCommandReference('hs feedback --message "<message>" --source <user|agent>')}. To use the browser instead, navigate to ${uiLink('the developer feedback form', url)}.`,
      submitSuccess:
        'Your feedback has been successfully submitted. Thank you.',
      errors: {
        blankMessage: `Feedback cannot be blank. Pass your feedback with ${uiCommandReference('hs feedback --message "<message>" --source <user|agent>')}.`,
        messageTooLong: (length: number) =>
          `Feedback must be ${MAX_FEEDBACK_LENGTH} characters or fewer. Your message has ${length} characters.`,
        containsCredentials:
          'Feedback cannot contain an access key, token, or secret from your HubSpot config. Remove it, then try again.',
        sourceRequired: `${uiCommandReference('--message')} requires ${uiCommandReference('--source')}. Pass ${uiCommandReference('--source user')} if you are a person, or ${uiCommandReference('--source agent')} if you are an AI agent.`,
        noAccount: `To send feedback from the terminal, authenticate an account with ${uiCommandReference('hs account auth')}. To use the feedback form instead, run ${uiCommandReference('hs feedback')} without ${uiCommandReference('--message')}.`,
        submitFailed: `Could not send your feedback. To use the feedback form instead, run ${uiCommandReference('hs feedback')} without ${uiCommandReference('--message')}.`,
      },
    },
    installDeps: {
      help: {
        describe:
          'Install the dependencies for your project, or add a dependency to a subcomponent of a project.',
        installAppDepsExample: 'Install the dependencies for the project',
        addDepToSubComponentExample:
          'Install the dependencies to one or more project subcomponents',
      },
      installLocationPrompt:
        'Choose the project components to install the dependencies:',
      installLocationPromptRequired:
        'You must choose at least one subcomponent',
      installingDependencies: (directory: string) =>
        `Installing dependencies in ${directory}`,
      installationSuccessful: (directory: string) =>
        `Installed dependencies in ${directory}`,
      addingDependenciesToLocation: (dependencies: string, directory: string) =>
        `Installing ${dependencies} in ${directory}`,
      installingDependenciesFailed: (directory: string) =>
        `Installing dependencies for ${directory} failed`,
      noPackageJsonInProject: (projectName: string) =>
        `No dependencies to install. The project ${projectName} folder might be missing component or subcomponent files. ${uiLink('Learn how to create a project from scratch', 'https://developers.hubspot.com/docs/apps/developer-platform/build-apps/create-an-app#customize-a-new-project-using-the-cli')}`,
      packageManagerNotInstalled: (packageManager: string) =>
        `This command depends on ${packageManager}, install ${uiLink(packageManager, 'https://docs.npmjs.com/downloading-and-installing-node-js-and-npm')}`,
    },
    lint: {
      help: {
        describe: 'Lint the UI Extensions components in your project.',
        lintProjectExample:
          'Lint the UI Extensions components in your project.',
        lintProjectWithInstallExample:
          'Lint the UI Extensions components in the project and automatically install missing dependencies.',
        lintProjectWithoutInstallExample:
          'Lint the UI Extensions components in the project without installing missing dependencies.',
        installMissingDeps:
          'Automatically install missing linting dependencies for the UI Extensions components in the project without prompting.',
      },
      loading: {
        checking: 'Checking lint packages and configuration…',
        creatingConfig: 'Creating ESLint configuration files…',
        addingLintScripts: 'Adding lint scripts to package.json files…',
        linting: 'Linting…',
      },
      failedToReadPackageJson: (packageJsonPath: string) =>
        `Failed to read package.json at ${packageJsonPath}`,
      installLintPackagesPrompt: (
        directories: string[],
        missingPackages: string[]
      ) => {
        const uniquePackages = Array.from(new Set(missingPackages)).sort();
        return `The dependencies required for linting are missing or outdated.\n\nDependencies:\n${uniquePackages.map(p => `  - ${p}`).join('\n')}\n\n${directories.length === 1 ? 'Directory' : 'Directories'}:\n${directories.map(d => `  - ${d}`).join('\n')}\n\nWould you like to install the required dependencies?`;
      },
      skippingDirectoriesWarning: (directories: string[]) =>
        `Skipping linting for the following ${directories.length === 1 ? 'directory' : 'directories'}:\n${directories.map(d => `  - ${d}`).join('\n')}`,
      skippedDirectoriesError: (directoryCount: number) =>
        `Linting could not run for ${directoryCount === 1 ? 'the directory' : 'the directories'} above because the required dependencies are missing. Run ${uiCommandReference('hs project lint --install-missing-deps')} to install them.`,
      deprecatedEslintConfigWarning: (
        details: { path: string; files: string[] }[]
      ) => {
        const dirCount = details.length;
        const header = `Deprecated ESLint configuration file${dirCount === 1 ? '' : 's'} detected in the following ${dirCount === 1 ? 'directory' : 'directories'}:`;
        const dirList = details
          .map(d => `  - ${d.path}: ${d.files.join(', ')}`)
          .join('\n');
        return `${header}\n${dirList}\n`;
      },
      createEslintConfigPrompt: (directories: string[]) =>
        `ESLint configuration file not found in the following ${directories.length === 1 ? 'directory' : 'directories'}:\n${directories.map(d => `  - ${d}`).join('\n')}\n\nWould you like to set up the required ESLint configuration?`,
      eslintConfigCreated: (configPath: string) =>
        `ESLint configuration created at ${configPath}`,
      createEslintConfigRequiresV2Platform: (
        platformVersion?: string | null
      ) => {
        if (!platformVersion) {
          return 'Automatic ESLint configuration requires a Developer Platform project (2025.2 or later) with platformVersion set in hsproject.json. Add an eslint.config.js file manually, or set platformVersion and try again.';
        }
        return `Automatic ESLint configuration is not available for platform version ${platformVersion}. Use Developer Platform 2025.2 or later, or add eslint.config.js manually.`;
      },
      failedToFetchRemoteEslintConfig: (platformVersion: string) =>
        `Could not download the ESLint config from HubSpot project components for platform version ${platformVersion}. Check your network connection and try again, or add eslint.config.js manually.`,
      failedToCreateEslintConfig: (configPath: string) =>
        `Failed to create ESLint configuration at ${configPath}`,
      eslintConfigRequired:
        'ESLint configuration is required to run the lint command. Run the command again to create the configuration.',
      lintScriptsAdded: (scriptNames: string[], packageJsonPath: string) =>
        `Added ${scriptNames.map(s => `"${s}"`).join(' and ')} to ${packageJsonPath}`,
      failedToAddLintScripts: (packageJsonPath: string) =>
        `Failed to add lint scripts to ${packageJsonPath}`,
    },
    updateDeps: {
      help: {
        describe:
          'Update the npm dependencies for your project, or update specific dependencies in a subcomponent of a project.',
        updateAppDepsExample: 'Update the dependencies for the project',
        updateDepToSubComponentExample:
          'Update the npm dependencies in one or more project subcomponents',
      },
      installLocationPrompt:
        'Choose which project components you would like to update the dependencies for:',
      installLocationPromptRequired:
        'You must choose at least one subcomponent',
      updatingDependencies: (directory: string) =>
        `Updating dependencies in ${directory}`,
      updateSuccessful: (directory: string) =>
        `Updated dependencies in ${directory}`,
      updatingDependenciesToLocation: (
        dependencies: string,
        directory: string
      ) => `Updating ${dependencies} in ${directory}`,
      updatingDependenciesFailed: (directory: string) =>
        `Updating dependencies for ${directory} failed`,
      noPackageJsonInProject: (projectName: string) =>
        `No dependencies to update. The project ${projectName} folder might be missing component or subcomponent files. ${uiLink('Learn how to create a project from scratch', 'https://developers.hubspot.com/docs/apps/developer-platform/build-apps/create-an-app#customize-a-new-project-using-the-cli')}`,
      packageManagerNotInstalled: (packageManager: string) =>
        `This command depends on ${packageManager}, install ${uiLink(packageManager, 'https://docs.npmjs.com/downloading-and-installing-node-js-and-npm')}`,
    },
    validate: {
      describe: 'Validate the project before uploading',
      mustBeRanWithinAProject:
        'This command must be run from within a project directory.',
      badVersion:
        'This command is only available for projects 2025.2 and later.',
      examples: {
        default: 'Validate the project before uploading',
        withProfile: 'Validate the project with a profile before uploading.',
        json: 'Output validation results as JSON for scripting',
      },
      success: (projectName: string) =>
        `Project ${projectName} is valid and ready to upload`,
      failure: (projectName: string, profileName?: string) =>
        `Project ${projectName} is invalid${profileName ? ` with profile "${profileName}" applied` : ''}`,
      failureWithProfile: (profileName: string) =>
        chalk.bold(`With profile "${profileName}":`),
      spinners: {
        validatingProfile: (profileName: string) =>
          `Validating project with profile "${profileName}"`,
        profileValidationFailed: (profileName: string) =>
          `Profile "${profileName}" failed validation`,
        profileValidationSucceeded: (profileName: string) =>
          `Project valid with profile "${profileName}" applied`,
        invalidWithProfile: (profileName: string) =>
          `Project is invalid with profile "${profileName}" applied`,
        validatingAllProfiles: 'Validating the project with all profiles',
        allProfilesValidationSucceeded: 'Project profile validation succeeded',
        allProfilesValidationFailed: 'Project profile validation failed',
      },
      options: {
        profile: {
          describe:
            'The profile to target for this validation.  If no profile is provided, all profiles will be validated.',
        },
      },
    },
    list: {
      describe:
        'List uploaded projects that exist in the current target account',
      projects: `${chalk.bold('Projects')}:`,
      labels: {
        name: 'Name',
        platformVersion: 'Platform Version',
      },
      examples: {
        default: 'List projects in the target account',
        json: 'Output as JSON for scripting',
      },
      errors: {
        noProjectsFound: (accountId: number) =>
          `No projects found for account ${uiAccountDescription(accountId)}`,
      },
    },
    info: {
      describe:
        'Display information about a project, its app, and its components',
      verboseDescribe: `Display information about a project, its app, and its components\n\nShows the project's platform version, its deployed build ID and auto-deploy status (or its latest successful build on platform versions that use releases), app metadata, and a list of components.\n\nRun ${uiCommandReference('hs project info --json')} to output the result as JSON for scripting.`,
      project: {
        title: (name: string) => `Project: ${name}`,
        platformVersion: (version: string) => `Platform Version: ${version}`,
        id: (id: number) => `Project ID: ${id}`,
        deployedBuild: (buildId: number) => `Deployed Build: #${buildId}`,
        autoDeploy: (enabled: boolean) =>
          `Auto-deploy: ${enabled ? 'Enabled' : 'Disabled'}`,
        latestSuccessfulBuild: (buildId: number) =>
          `Latest Successful Build: #${buildId}`,
      },
      app: {
        title: 'App',
        name: (name: string) => `Name: ${name}`,
        id: (id: number) => `App ID: ${id}`,
        uid: (uid: string) => `UID: ${uid}`,
        authType: (authType: string) => `Auth Type: ${authType}`,
        distributionType: (distributionType: string) =>
          `Distribution: ${distributionType}`,
      },
      examples: {
        default: 'Display project information',
        json: 'Output as JSON for scripting',
      },
      viewProjectLink: 'View project in HubSpot',
      componentsHeader: 'Components',
      labels: {
        type: 'Type',
        uid: 'UID',
      },
      errors: {
        projectNotFound: (projectName: string, accountId: number) =>
          `Project "${projectName}" was not found in account ${uiAccountDescription(accountId)}. Make sure the project has been uploaded at least once.`,
        noDeployedBuild: `This project has not been deployed yet.\n\nRun ${uiCommandReference('hs project deploy')} to deploy your project.`,
        noSuccessfulBuild: (platformVersion: string) =>
          `This project has no successful build on platform version ${chalk.bold(platformVersion)} yet.\n\nRun ${uiCommandReference('hs project upload')} to build your project.`,
        unsupportedPlatformVersion: (platformVersion: string) =>
          `This command is not supported for platform version ${chalk.bold(platformVersion)}. Please upgrade to 2025.2 or later.`,
      },
    },
    delete: {
      describe: 'Delete a project from the current target account',
      verboseDescribe: `Delete a project from the current target account\n\nThis will permanently delete the project, all deployed components, and any app installations associated with it. Your local project files will not be affected.`,
      warnings: {
        irreversibleTitle: 'Warning: This will permanently delete your project',
        irreversible:
          'Deleting this project will also delete all deployed components and app installations. This action cannot be undone. Your local project files will not be affected.',
      },
      prompts: {
        selectProject: (accountId: number) =>
          `Select a project to delete in ${uiAccountDescription(accountId)}`,
        confirmDelete: (projectName: string, accountId: number) =>
          `[--force] Delete ${chalk.bold(projectName)} from ${uiAccountDescription(accountId)}? This cannot be undone.`,
        validation: {
          projectRequired: 'Please select a project to delete',
        },
      },
      logs: {
        deleting: (projectName: string) =>
          `Deleting project ${chalk.bold(projectName)}...`,
        deleted: (projectName: string, accountId: number) =>
          `Deleted project ${chalk.bold(projectName)} from ${uiAccountDescription(accountId)}`,
        cancelled: 'Deletion cancelled',
        componentsToDeleteUnified: (
          components: { componentType: string; componentId: string }[]
        ) =>
          `The following deployed components will be deleted:\n${components.map(c => `  - ${chalk.bold(c.componentId)} (${mapToUserFriendlyName(c.componentType)})`).join('\n')}`,
        componentsToDeleteLegacy: (components: string[]) =>
          `The following deployed components will be deleted:\n${components.map(c => `  - ${chalk.bold(c)}`).join('\n')}`,
        deletingComponents: (projectName: string) =>
          `Deleting deployed components from ${chalk.bold(projectName)}...`,
        componentsDeleted: (projectName: string) =>
          `Deleted deployed components from ${chalk.bold(projectName)}`,
        unableToDetermineIfComponentsWereDeleted: (projectName: string) =>
          `Unable to determine if components were successfully deleted from ${chalk.bold(projectName)}.  Please try again.`,
        installWarning: (installCount: number) =>
          `This project has ${chalk.bold(String(installCount))} active app ${installCount === 1 ? 'installation' : 'installations'} that will be deleted.`,
        installCountUnknown:
          'Unable to determine the number of active app installations for this project.',
      },
      errors: {
        noProjectsFound: (accountId: number) =>
          `No projects found for account ${uiAccountDescription(accountId)}`,
        projectNotFound: (projectName: string, accountId: number) =>
          `Project ${chalk.bold(projectName)} not found in ${uiAccountDescription(accountId)}`,
        deleteFailed: (projectName: string) =>
          `Failed to delete project ${chalk.bold(projectName)}. Run with --debug for details or try again.`,
        cannotDelete: (projectName: string, reason: string) =>
          `Cannot delete project ${chalk.bold(projectName)}: ${reason}`,
        noPlatformVersion: 'Unable to determine platform version for project',
        componentDeletionFailed: (projectName: string) =>
          `Failed to delete deployed components from ${chalk.bold(projectName)}. The project was not deleted.`,
      },
      options: {
        project: 'name of the project to delete',
        force: 'skip confirmation prompt',
      },
    },
    installApp: {
      describe:
        'Install a static auth app from the current project into the target account',
      verboseDescribe: `Install a static auth app from the current project into the target account.\n\nRun this command from within the project directory. The project must contain a privately distributed static auth app and must already be uploaded to the target account.`,
      examples: {
        default: 'Install the static auth app from the current project',
        withAccount: 'Install the app into a specific account',
        withProfile: 'Install the app into the account targeted by a profile',
        json: 'Output install result as JSON',
      },
      options: {
        force: 'Skip confirmation prompts',
        profile: 'The profile to target with this install',
      },
      errors: {
        unsupportedPlatformVersion: (platformVersion: string) =>
          `This command is only supported for projects on platform version 2025.2 or later (detected: ${platformVersion}).`,
        failedToParseProject:
          'Failed to parse the project. Check your project configuration is valid and try again.',
        noAppInProject:
          'No app was found in the local project. This command requires a project that contains an app.',
        unsupportedAuthType: (authType: string) =>
          `This command only supports static auth apps. Detected auth type: ${authType}.`,
        unsupportedDistribution: (distribution: string) =>
          `This command only supports privately distributed apps. Detected distribution: ${distribution}.`,
        invalidAppDeveloperAccount: (accountId: number) =>
          `Static auth apps can't be installed into the app developer account ${uiAccountDescription(accountId)}. Switch to a standard, sandbox, or developer test account with ${uiCommandReference('hs account use')}, or pass ${uiCommandReference('--account')}.`,
        projectNotFound: (accountId: number, projectName: string) =>
          `The project ${chalk.bold(projectName)} does not exist in ${uiAccountDescription(accountId)}. Run ${uiCommandReference('hs project upload')} to upload your project files to HubSpot.`,
        appNotDeployed: (appName: string, accountId: number) =>
          `The app ${chalk.bold(appName)} has not been deployed to ${uiAccountDescription(accountId)}. Upload the project with ${uiCommandReference('hs project upload')} and ensure the build succeeds, then try again.`,
        automaticInstallUnavailable: (appName: string, accountId: number) =>
          `${chalk.bold(appName)} could not be installed automatically in ${uiAccountDescription(accountId)}.`,
        installFailed: (appName: string, accountId: number) =>
          `Failed to install ${chalk.bold(appName)} in ${uiAccountDescription(accountId)}.`,
      },
      jsonErrors: {
        automaticInstallUnavailable:
          'Automatic install is unavailable for this account.',
        installFailed: (appName: string, accountId: number) =>
          `Failed to install ${appName} in account ${accountId}.`,
      },
      profileMessage: (profileName: string, accountId: number) =>
        `Installing with ${chalk.bold(profileName)} profile: ${uiAccountDescription(accountId)}`,
      appDeveloperAccountNotice: (accountId: number) =>
        `${uiAccountDescription(accountId)} is an app developer account, which can't have apps installed into it.`,
      selectInstallAccountPrompt: 'Select an account to install the app into',
      uploadAndDeployPrompt: (accountId: number) =>
        `The app isn't deployed to ${uiAccountDescription(accountId)} yet. Upload and deploy the project now?`,
      alreadyInstalled: (appName: string, accountId: number) =>
        `${chalk.bold(appName)} is already installed in ${uiAccountDescription(accountId)}.`,
      outdatedScopes: (appName: string, accountId: number) =>
        `${chalk.bold(appName)} is installed in ${uiAccountDescription(accountId)} with outdated scopes.`,
      reinstallPrompt: 'Reinstall the app to grant the latest scopes?',
      installPrompt: (appName: string, accountId: number) =>
        `Install ${chalk.bold(appName)} in ${uiAccountDescription(accountId)}?`,
      installFromBrowser: (installUrl: string) =>
        `Install the app in HubSpot: ${uiLink('Open install page', installUrl)}`,
      success: (appName: string, accountId: number) =>
        `${chalk.bold(appName)} installed in ${uiAccountDescription(accountId)}.`,
    },
    installStatus: {
      describe:
        'Check whether a static auth app in the current project is installed in the target account. This command must be run from within a HubSpot project directory.',
      examples: {
        default:
          'Check install status for the static auth app in the current project',
        json: 'Output install status as JSON',
      },
      errors: {
        unsupportedPlatformVersion: (platformVersion: string) =>
          `This command is only supported for projects on platform version 2025.2 or later (detected: ${platformVersion}).`,
        failedToParseProject:
          'Failed to parse the project. Check your project configuration is valid and try again.',
        noAppInProject:
          'No app was found in the local project. Install status is only available for projects that contain an app.',
        unsupportedAuthType: (authType: string) =>
          `This command only supports static auth apps. Detected auth type: ${authType}.`,
      },
      success: {
        installed: (appName: string, accountId: number) =>
          `${chalk.bold(appName)} is installed in ${uiAccountDescription(accountId)}.`,
        installedWithOutdatedScopes: (appName: string, accountId: number) =>
          `${chalk.bold(appName)} is installed in ${uiAccountDescription(accountId)} with outdated scopes. Reinstall the app to grant the latest scopes.`,
      },
      notInstalled: (appName: string, accountId: number) =>
        `${chalk.bold(appName)} is not installed in ${uiAccountDescription(accountId)}.`,
    },
  },
  sandbox: {
    describe: 'Commands for managing sandboxes.',
    subcommands: {
      create: {
        describe: 'Create a sandbox account.',
        failure: {
          noAccountConfig: (accountId: number) =>
            `No account config found for ${uiAccountDescription(accountId)}. Run ${uiAuthCommandReference()} to add it.`,
          invalidAccountType: (accountType: string, accountName: string) =>
            `Sandboxes must be created from a production account. Your current default account ${chalk.bold(accountName)} is a ${chalk.bold(accountType)}. \n- Run ${uiCommandReference('hs account use')} to switch to your default account to your production account. \n- Run ${uiAuthCommandReference()} to connect a production account to the HubSpot CLI.\n`,
          noSandboxAccountConfig: (accountId: number) =>
            `No account config found for ${uiAccountDescription(accountId)}. Run ${uiAuthCommandReference()} to add the sandbox account.`,
          optionMissing: {
            type: 'Type is required when using --force. Use --type=developer or --type=standard.',
            name: 'Name is required when using --force. Use --name=YourSandboxName.',
          },
        },
        options: {
          force: {
            describe: 'Skips all prompts and uses provided options.',
          },
          name: {
            describe: 'Name of the sandbox account to create',
          },
          type: {
            describe: 'Type of sandbox to create (developer or standard)',
          },
          link: {
            describe: 'Link the new sandbox account to the current directory',
          },
        },
        examples: {
          default: 'Creates a standard sandbox named MySandboxAccount.',
        },
        developer: {
          loading: {
            add: (accountName: string) =>
              `Creating developer sandbox ${chalk.bold(accountName)}`,
            fail: (accountName: string) =>
              `Failed to create a developer sandbox ${chalk.bold(accountName)}.`,
            succeed: (accountName: string, accountId: string) =>
              `Successfully created a developer sandbox ${chalk.bold(accountName)} with portalId ${chalk.bold(accountId)}.`,
          },
          success: {
            configFileUpdated: (accountName: string, authType: string) =>
              `Account "${accountName}" updated using "${authType}"`,
          },
          failure: {
            invalidUser: (accountName: string, parentAccountName: string) =>
              `Couldn't create ${chalk.bold(accountName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to create the sandbox. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
            limit: (accountName: string, limit: string) =>
              `${chalk.bold(accountName)} reached the limit of ${limit} developer sandboxes. \n- To connect a developer sandbox to your HubSpot CLI, run ${uiAuthCommandReference()} and follow the prompts.`,
            alreadyInConfig: (accountName: string, limit: string) =>
              `${chalk.bold(accountName)} reached the limit of ${limit} developer sandboxes. \n- To use an existing developer sandbox, run ${chalk.bold('hs account use')}.`,
            scopes: {
              message:
                "The personal access key you provided doesn't include developer sandbox permissions.",
              instructions: (accountName: string, url: string) =>
                `To update CLI permissions for "${accountName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes developer sandbox permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
            },
          },
        },
        standard: {
          loading: {
            add: (accountName: string) =>
              `Creating standard sandbox ${chalk.bold(accountName)}`,
            fail: (accountName: string) =>
              `Failed to create a standard sandbox ${chalk.bold(accountName)}.`,
            succeed: (accountName: string, accountId: string) =>
              `Successfully created a standard sandbox ${chalk.bold(accountName)} with portalId ${chalk.bold(accountId)}.`,
          },
          success: {
            configFileUpdated: (accountName: string, authType: string) =>
              `Account "${accountName}" updated using "${authType}"`,
          },
          failure: {
            invalidUser: (accountName: string, parentAccountName: string) =>
              `Couldn't create ${chalk.bold(accountName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to create the sandbox. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
            limit: (accountName: string, limit: string) =>
              `${chalk.bold(accountName)} reached the limit of ${limit} standard sandboxes. \n- To connect a standard sandbox to your HubSpot CLI, run ${uiAuthCommandReference()} and follow the prompts.`,
            alreadyInConfig: (accountName: string, limit: string) =>
              `${chalk.bold(accountName)} reached the limit of ${limit} standard sandboxes. \n- To use an existing standard sandbox, run ${chalk.bold('hs account use')}.`,
            scopes: {
              message:
                "The personal access key you provided doesn't include standard sandbox permissions.",
              instructions: (accountName: string, url: string) =>
                `To update CLI permissions for "${accountName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes standard sandbox permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
            },
          },
        },
      },
      delete: {
        describe: 'Delete a sandbox account.',
        debug: {
          deleting: (account: number) =>
            `Deleting sandbox account "${uiAccountDescription(account)}"`,
          error: 'Error deleting sandbox account:',
        },
        examples: {
          default: 'Deletes the sandbox account named MySandboxAccount.',
        },
        confirm: (account: number) =>
          `Delete sandbox ${uiAccountDescription(account)}? All data for this sandbox will be permanently deleted.`,
        defaultAccountWarning: (account: number) =>
          `The sandbox ${uiAccountDescription(account)} is currently set as the default account.`,
        success: {
          delete: (account: string, sandboxHubId: number) =>
            `Sandbox "${account}" with portalId "${sandboxHubId}" was deleted successfully.`,
          deleteDefault: (account: string, sandboxHubId: number) =>
            `Sandbox "${account}" with portalId "${sandboxHubId}" was deleted successfully and removed as the default account.`,
          configFileUpdated: (account: string, configFilename: string) =>
            `Removed account ${account} from ${configFilename}.`,
        },
        failure: {
          invalidUser: (account: number, parentAccount: number) =>
            `Couldn't delete ${uiAccountDescription(account)} because your account has been removed from ${uiAccountDescription(parentAccount)} or your permission set doesn't allow you to delete the sandbox. To update your permissions, contact a super admin in ${uiAccountDescription(parentAccount)}.`,
          noAccount:
            'No account specified. Specify an account by using the --account flag.',
          noSandboxAccounts: `There are no sandboxes connected to the CLI. To add a sandbox, run ${uiAuthCommandReference()}.`,
          noSandboxAccountId:
            "This sandbox can't be deleted from the CLI because we could not find the associated sandbox account.",
          noParentAccount: `This sandbox can't be deleted from the CLI because you haven't given the CLI access to its parent account. To do this, run ${uiAuthCommandReference()} and add the parent account.`,
          objectNotFound: (account: number) =>
            `Sandbox ${uiAccountDescription(account)} may have been deleted through the UI. The account has been removed from the config.`,
          noParentPortalAvailable: (command: string, url: string) =>
            `This sandbox can't be deleted from the CLI because you haven't given the CLI access to its parent account. To do this, run ${uiCommandReference(command)}. You can also delete the sandbox from the HubSpot management tool: ${chalk.bold(url)}.`,
          invalidKey: (account: number | null | undefined) =>
            `Your personal access key for account ${uiAccountDescription(account)} is inactive. To re-authenticate, please run ${uiAuthCommandReference()}.`,
        },
        options: {
          force: {
            describe:
              'Skips all confirmation prompts when deleting a sandbox account.',
          },
          account: {
            describe: 'Account name or id to delete',
          },
        },
      },
    },
    sync: {
      loading: {
        add: (accountName: string) =>
          `Syncing sandbox ${chalk.bold(accountName)}`,
        fail: (accountName: string) =>
          `Failed to sync sandbox ${chalk.bold(accountName)}.`,
        succeed: (accountName: string) =>
          `Successfully synced sandbox ${chalk.bold(accountName)}.`,
      },
      success: {
        configFileUpdated: (accountName: string, authType: string) =>
          `Account "${accountName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (accountName: string, parentAccountName: string) =>
          `Couldn't sync ${chalk.bold(accountName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to sync the sandbox. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include sandbox sync permissions.",
          instructions: (accountName: string, url: string) =>
            `To update CLI permissions for "${accountName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes sandbox sync permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
      confirm: {
        syncContactRecords: {
          standard:
            'Copy up to 5000 most recently updated contacts? This includes up to 100 of each of the following: associated deals, tickets, and companies.',
          developer:
            'Include up to 100 most recently updated contacts? This includes up to 100 of each of the following: associated deals, tickets, and companies. This can be done once per sandbox.',
        },
      },
    },
  },
  app: {
    describe: 'Commands for managing apps.',
    subcommands: {
      secret: {
        describe: 'Commands for managing secrets.',
        subcommands: {
          add: {
            describe: 'Create a new app secret.',
            positionals: {
              name: 'Name of the secret',
            },
            errors: {
              noApps: `Please create a new app to add an app secret. Use ${uiCommandReference('hs project create')} to create a new project and begin the app creation process.`,
            },
            options: {
              app: 'The app id to set the secret for',
            },
            example:
              'Add a secret named "my-secret" to the app with ID 1234567890',
            success: (appName: string, secretName: string) =>
              `App secret "${secretName}" was added to "${appName}"`,
          },
          delete: {
            describe: 'Delete an app secret.',
            confirmDelete: (appName: string, secretName: string) =>
              `Are you sure you want to delete the secret "${secretName}" from "${appName}"?`,
            deleteCanceled: 'Delete canceled',
            selectSecret: 'Select the secret you want to delete',
            errors: {
              noSecrets: 'No secrets found for the given app',
            },
            positionals: {
              name: 'Name of the secret',
            },
            options: {
              app: 'The app id to delete the secret for',
              force: 'Force the deletion without confirmation',
            },
            example:
              'Delete a secret named "my-secret" from the app with ID 1234567890',
            success: (appName: string, secretName: string) =>
              `App secret "${secretName}" was removed from "${appName}"`,
          },
          list: {
            describe: 'List all app secrets.',
            example: 'List all secrets for the app with ID 1234567890',
            options: {
              app: 'The app id to list the secrets for',
            },
            errors: {
              noSecrets: 'No secrets found for the given app',
            },
            success: (appName: string) => `Showing secrets for "${appName}":`,
          },
          update: {
            describe: 'Update an app secret.',
            selectSecret: 'Select the secret you want to update',
            errors: {
              noSecrets: 'No secrets found for the given app',
            },
            positionals: {
              name: 'Name of the secret',
            },
            options: {
              app: 'The app id to update the secret for',
            },
            example:
              'Update a secret named "my-secret" for the app with ID 1234567890',
            success: (appName: string, secretName: string) =>
              `App secret "${secretName}" was updated in "${appName}"`,
          },
        },
      },
      logs: {
        describe: 'View recent application logs.',
        verboseDescribe: `View recent application logs for a specific log type.\n\nFilter by time range with ${uiCommandReference('--since')} (e.g. 1h, 30m, 2d, or an ISO timestamp). Use ${uiCommandReference('--tail')} to follow logs in real-time, ${uiCommandReference('--compact')} for one-line-per-log output, or ${uiCommandReference('--json')} for machine-readable output.\n\nRun ${uiCommandReference('hs app log-details <logId>')} to inspect a specific log entry.`,
        options: {
          appId: 'App ID',
          type: 'Log type',
          json: 'Output logs as JSON',
          limit: 'Maximum number of logs to return',
          since: 'Filter logs by time ago (1h, 30m, 2d, or ISO timestamp)',
          tail: 'Follow logs in real-time',
          errorsOnly: 'Only show error logs',
          compact: 'Display logs in compact format (one line per log)',
        },
        errors: {
          noLogs:
            'No logs found. Try a wider time range (--since) or remove --errors-only to see all logs.',
          noApps: `No apps found. Create an app with ${uiCommandReference('hs project create')}.`,
        },
        prompts: {
          selectType: '[--type] Select the type of logs to view:',
        },
        examples: {
          basic: 'Fetch webhook logs for app 123456',
          since: 'Fetch logs from the last hour',
          tail: 'Follow logs in real-time',
          json: 'Output logs as JSON',
          compact: 'Display logs in compact format',
        },
        outputMessages: {
          viewInHubSpot: (url: string) => uiLink('View in HubSpot', url),
          tableHeaders: {
            appId: 'App ID',
            type: 'Type',
            logsFound: 'Logs Found',
          },
          logDetails: {
            id: 'ID',
            duration: 'Duration',
            portal: 'Portal',
            trace: 'Trace',
            error: 'Error',
            viewDetails: (logId: string, appId: number, systemType: string) =>
              `To view more details, run: ${uiCommandReference(`hs app log-details ${logId} --app=${appId} --type=${systemType}`)}`,
            viewInUI: (url: string) => uiLink('View details in UI', url),
          },
          tailMessages: {
            following: (appId: number) => `Following logs for app ${appId}`,
            stop: `> Press ${chalk.bold('q')} to stop following`,
          },
        },
      },
      logDetails: {
        describe: 'View details for a specific log entry.',
        verboseDescribe: `View full details for a specific app log entry, including request/response bodies, context information, and error details.\n\nUse ${uiCommandReference('--json')} for machine-readable output.`,
        positionals: {
          logId: 'The log ID to fetch details for',
        },
        options: {
          appId: 'App ID',
          type: 'Log type',
          json: 'Output details as JSON',
        },
        errors: {
          noApps: `No apps found. Create an app with ${uiCommandReference('hs project create')}.`,
        },
        prompts: {
          selectType: '[--type] Select the log type:',
        },
        examples: {
          basic: 'Fetch details for log abc-123',
          json: 'Output log details as JSON',
        },
        outputMessages: {
          viewInHubSpot: (url: string) => uiLink('View in HubSpot', url),
          logDetailsHeader: 'Log Details',
          basicInfo: {
            id: 'Log ID',
            timestamp: 'Timestamp',
            status: 'Status',
            duration: 'Duration',
            systemType: 'Type',
          },
          contextInfo: {
            header: 'Context',
            portalId: 'Portal ID',
            traceId: 'Trace ID',
            function: 'Function',
            location: 'Location',
            card: 'Card',
            userId: 'User ID',
          },
          requestResponse: {
            header: 'Request/Response',
            requestBody: 'Request Body',
            responseBody: 'Response Body',
          },
          errorInfo: {
            header: 'Error Details',
            errorType: 'Type',
            errorMessage: 'Message',
            stackTrace: 'Stack Trace',
          },
          additionalInfo: {
            header: 'Additional Information',
          },
        },
      },
    },
  },
  secret: {
    describe: 'Commands for managing secrets.',
    subcommands: {
      add: {
        describe: 'Create a new secret.',
        errors: {
          add: (secretName: string) =>
            `The secret "${secretName}" was not added`,
          alreadyExists: (secretName: string) =>
            `The secret "${secretName}" already exists, it's value can be modified with ${uiCommandReference('hs secret update')}`,
        },
        positionals: {
          name: {
            describe: 'Name of the secret',
          },
        },
        success: {
          add: (secretName: string, accountId: number) =>
            `The secret "${secretName}" was added to the HubSpot account: ${uiAccountDescription(accountId)}`,
        },
      },
      delete: {
        describe: 'Delete a secret.',
        selectSecret: 'Select the secret you want to delete',
        deleteCanceled: 'Delete canceled',
        confirmDelete: (secretName: string) =>
          `Are you sure you want to delete the secret "${secretName}"?`,
        errors: {
          delete: (secretName: string) =>
            `The secret "${secretName}" was not deleted`,
          noSecret: (secretName: string) =>
            `Unable to delete secret with name "${secretName}", it does not exist`,
        },
        positionals: {
          name: {
            describe: 'Name of the secret',
          },
        },
        success: {
          delete: (secretName: string, accountId: number) =>
            `The secret "${secretName}" was deleted from the HubSpot account: ${uiAccountDescription(accountId)}`,
        },
      },
      list: {
        describe: 'List all secrets.',
        errors: {
          list: 'The secrets could not be listed',
        },
        groupLabel: (accountIdentifier: string) =>
          `Secrets for account ${accountIdentifier}:`,
      },
      update: {
        describe: 'Update an existing secret.',
        selectSecret: 'Select the secret you want to update',
        errors: {
          update: (secretName: string) =>
            `The secret "${secretName}" was not updated`,
          noSecret: (secretName: string) =>
            `Unable to update secret with name "${secretName}", it does not exist`,
        },
        positionals: {
          name: {
            describe: 'Name of the secret to be updated',
          },
        },
        success: {
          update: (secretName: string, accountId: number) =>
            `The secret "${secretName}" was updated in the HubSpot account: ${accountId}`,
          updateExplanation:
            'Existing serverless functions will start using this new value within 10 seconds.',
        },
      },
    },
  },
  convertFields: {
    describe:
      'Converts a specific JavaScript fields file of a module or theme to JSON.',
    positionals: {
      src: {
        describe:
          'Path to JS Fields file or directory containing javascript fields files.',
      },
    },
    options: {
      options: {
        describe: 'Options to pass to javascript fields files',
      },
    },
    errors: {
      invalidPath: (path: string) =>
        `The path "${path}" specified in the "--src" flag is not a path to a file or directory`,
      missingSrc:
        'Please specify the path to your javascript fields file or directory with the --src flag.',
    },
  },
  testAccount: {
    describe: 'Commands for working with test accounts.',
    subcommands: {
      importData: {
        describe: 'Import data into the CRM',
        options: {
          skipConfirm: {
            describe: 'Skip the confirmation prompt',
          },
          filePath: {
            describe: 'The path to the JSON file containing the import schema',
          },
        },
      },
    },
    create: {
      describe: `Create a test account from scratch or from a config file. Use ${uiCommandReference('hs test-account create-config')} to generate a config file. \n${uiLink('Learn more', 'https://developers.hubspot.com/docs/developer-tooling/local-development/configurable-test-accounts')}`,
      configPathPrompt:
        '[--config-path] Enter the path to the test account config: ',
      createTestAccountFromConfigPrompt:
        'How would you like to create your test account?',
      createFromConfigOption: 'Create test account from config file',
      createFromScratchOption: 'Select hub tiers manually',
      errors: {
        configFileNotFound: (configPath: string) =>
          `No test account config file exists at ${configPath}. Create a test account config file with the ${uiCommandReference('hs test-account create-config')} command.`,
        configFileParseFailed: (configPath: string) =>
          `Failed to parse test account config file at ${configPath}`,
        saveAccountToConfigFailure: (accountName: string) =>
          `Failed to save test account config file to config at ${accountName}`,
      },
      polling: {
        start: (testAccountName: string) =>
          `Creating test account "${chalk.bold(testAccountName)}"...`,
        syncing:
          'Test account created! Syncing account data... (may take a few minutes - you can exit and the sync will continue)',
        success: (
          testAccountName: string,
          testAccountId: number,
          parentAccountId: number
        ) =>
          `Test account "${chalk.bold(testAccountName)}" successfully created with id ${chalk.bold(testAccountId)} under parent account ${uiAccountDescription(parentAccountId)}`,
        createFailure: 'Failed to create test account.',
      },
      options: {
        configPath: 'Path to config file (mutually exclusive with other flags)',
        accountName: 'Name for the test account',
        description: 'Description for the test account',
        marketingLevel:
          'Marketing Hub tier. Options: FREE, STARTER, PROFESSIONAL, ENTERPRISE',
        opsLevel:
          'Operations Hub tier. Options: FREE, STARTER, PROFESSIONAL, ENTERPRISE',
        serviceLevel:
          'Service Hub tier. Options: FREE, STARTER, PROFESSIONAL, ENTERPRISE',
        salesLevel:
          'Sales Hub tier. Options: FREE, STARTER, PROFESSIONAL, ENTERPRISE',
        contentLevel:
          'Content Hub tier. Options: FREE, STARTER, PROFESSIONAL, ENTERPRISE',
        commerceLevel:
          'Revenue Hub tier. Options: FREE, PROFESSIONAL, ENTERPRISE',
        link: 'Link the new test account to the current directory',
      },
      example: (configPath: string) =>
        `Create a test account from the config file at ${configPath}`,
      examples: {
        withAllHubsEnterprise:
          'Create a test account with all hubs at ENTERPRISE level',
        withSpecificHubLevels: 'Create a test account with specific hub levels',
      },
      savedAccountNameDiffers: (originalName: string, savedName: string) =>
        `Account name "${chalk.bold(originalName)}" was saved as "${chalk.bold(savedName)}" in config.`,
    },
    createConfig: {
      describe: 'Create a test account config file.',
      pathPrompt: '[--path] Enter the name of the test account config file: ',
      errors: {
        pathError: 'Path is required',
        pathFormatError: 'Path must end with .json',
        failedToCreate: 'Failed to create test account config',
        pathExistsError:
          'A file already exists at this path. Please try again with a different path.',
      },
      success: {
        configFileCreated: (path: string) =>
          `Test account config successfully created at ${path}`,
      },
      options: {
        name: 'The name of the test account',
        description: 'The description of the test account',
        path: 'The path to the test account config',
      },
      example: (name: string) =>
        `Create a test account config file with the name "${name}"`,
    },
    delete: {
      describe:
        'Delete a test account from your HubSpot account and CLI config',
      pathPrompt: '[--path] What is the path to the test account config?',
      info: {
        deletionCanceled: 'Deletion canceled by user',
        accountNotFoundWithId: (id: number) =>
          `No account was found with ID ${id}`,
        replaceDefaultAccount: (
          testAccountId: number,
          parentAccountName: string
        ) =>
          `The removed test account ${chalk.bold(testAccountId)} was the default account. Replaced default account to parent account: ${chalk.bold(parentAccountName)}`,
      },
      prompts: {
        selectTestAccounts: 'Select test account(s) to delete',
        confirmDeletion:
          'All data for the account will be permanently deleted. Any connected apps will have their access tokens revoked. Do you wish to proceed?',
      },
      errors: {
        failedToDelete: (testAccountToDelete: number) =>
          `Failed to delete test account with ID ${testAccountToDelete}`,
        failedToSelectAccount: 'Failed to select a test account to delete',
        noAccountsToDelete: (accountId: number) =>
          `There are no test accounts associated with ${uiAccountDescription(accountId)} to delete. Try running ${uiCommandReference('hs account use')} to change your default account`,
        failedToDeleteFromConfig: (testAccountToDelete: number) =>
          `Failed to delete test account with ID ${testAccountToDelete} from the CLI config`,
        failedToFetchTestAccounts: 'Failed to fetch developer test accounts',
        testAccountNotFound: (nameOrId: string | number | null) =>
          `Test account${nameOrId ? ` ${chalk.bold(nameOrId)}` : ''} not found in config. \nTry running ${uiCommandReference('hs account auth')} to add the account to config or visit ${uiLink('developer test accounts', 'https://app.hubspot.com/l/developer-test-accounts/')} to delete the test account.`,
        parentAccountNotFound: (testAccountId: number) =>
          `Parent account of test account ${chalk.bold(testAccountId)} not found in config. \nTry running ${uiCommandReference('hs account auth')} to add the parent account to config or visit ${uiLink('developer test accounts', 'https://app.hubspot.com/l/developer-test-accounts/')} to delete the test account.`,
      },
      success: {
        testAccountDeletedFromHubSpot: (testAccountToDelete: number) =>
          `Successfully deleted test account with ID ${testAccountToDelete}`,
        testAccountDeletedFromConfig: (accountId: number) =>
          `Successfully deleted test account with ID ${accountId} from the CLI config`,
      },
      options: {
        name: 'The name of the test account (in your CLI config) to delete',
        id: 'The id of the test account',
        force: 'Skips all confirmation prompts when deleting a test account.',
      },
      examples: {
        withPositionalID: (testAccountToDelete: number) =>
          `Delete a test account with id "${testAccountToDelete}" using positional argument`,
        withPositionalName: (testAccountToDelete: string) =>
          `Delete a test account with name "${testAccountToDelete}" using positional argument`,
        withID: (testAccountToDelete: number) =>
          `Delete a test account with the id "${testAccountToDelete}"`,
        withName: (testAccountToDelete: string) =>
          `Delete a test account with the name "${testAccountToDelete}"`,
        withoutId: 'Delete a test account via a prompt',
      },
    },
  },
  secrets: {
    add: {
      loading: {
        add: (secretName: string) => `Adding secret ${chalk.bold(secretName)}`,
        fail: (secretName: string) =>
          `Failed to add secret ${chalk.bold(secretName)}.`,
        succeed: (secretName: string) =>
          `Successfully added secret ${chalk.bold(secretName)}.`,
      },
      success: {
        configFileUpdated: (secretName: string, authType: string) =>
          `Secret "${secretName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (secretName: string, parentAccountName: string) =>
          `Couldn't add ${chalk.bold(secretName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to add secrets. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include secrets permissions.",
          instructions: (secretName: string, url: string) =>
            `To update CLI permissions for "${secretName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes secrets permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    delete: {
      loading: {
        add: (secretName: string) =>
          `Deleting secret ${chalk.bold(secretName)}`,
        fail: (secretName: string) =>
          `Failed to delete secret ${chalk.bold(secretName)}.`,
        succeed: (secretName: string) =>
          `Successfully deleted secret ${chalk.bold(secretName)}.`,
      },
      success: {
        configFileUpdated: (secretName: string, authType: string) =>
          `Secret "${secretName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (secretName: string, parentAccountName: string) =>
          `Couldn't delete ${chalk.bold(secretName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to delete secrets. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include secrets permissions.",
          instructions: (secretName: string, url: string) =>
            `To update CLI permissions for "${secretName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes secrets permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    list: {
      loading: {
        add: () => `Listing secrets`,
        fail: () => `Failed to list secrets.`,
        succeed: () => `Successfully listed secrets.`,
      },
      success: {
        configFileUpdated: (authType: string) =>
          `Secrets updated using "${authType}"`,
      },
      failure: {
        invalidUser: (parentAccountName: string) =>
          `Couldn't list secrets because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to list secrets. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include secrets permissions.",
          instructions: (url: string) =>
            `To update CLI permissions: \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes secrets permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  serverless: {
    add: {
      loading: {
        add: (functionName: string) =>
          `Adding serverless function ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to add serverless function ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully added serverless function ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't add ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to add serverless functions. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    delete: {
      loading: {
        add: (functionName: string) =>
          `Deleting serverless function ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to delete serverless function ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully deleted serverless function ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't delete ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to delete serverless functions. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    list: {
      loading: {
        add: () => `Listing serverless functions`,
        fail: () => `Failed to list serverless functions.`,
        succeed: () => `Successfully listed serverless functions.`,
      },
      success: {
        configFileUpdated: (authType: string) =>
          `Serverless functions updated using "${authType}"`,
      },
      failure: {
        invalidUser: (parentAccountName: string) =>
          `Couldn't list serverless functions because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to list serverless functions. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function permissions.",
          instructions: (url: string) =>
            `To update CLI permissions: \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  serverlessFunctionLogs: {
    add: {
      loading: {
        add: (functionName: string) =>
          `Adding serverless function logs ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to add serverless function logs ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully added serverless function logs ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function logs "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't add ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to add serverless function logs. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function log permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function log permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    delete: {
      loading: {
        add: (functionName: string) =>
          `Deleting serverless function logs ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to delete serverless function logs ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully deleted serverless function logs ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function logs "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't delete ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to delete serverless function logs. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function log permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function log permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    list: {
      loading: {
        add: () => `Listing serverless function logs`,
        fail: () => `Failed to list serverless function logs.`,
        succeed: () => `Successfully listed serverless function logs.`,
      },
      success: {
        configFileUpdated: (authType: string) =>
          `Serverless function logs updated using "${authType}"`,
      },
      failure: {
        invalidUser: (parentAccountName: string) =>
          `Couldn't list serverless function logs because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to list serverless function logs. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function log permissions.",
          instructions: (url: string) =>
            `To update CLI permissions: \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function log permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  serverlessFunctionMetrics: {
    add: {
      loading: {
        add: (functionName: string) =>
          `Adding serverless function metrics ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to add serverless function metrics ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully added serverless function metrics ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function metrics "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't add ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to add serverless function metrics. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function metric permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function metric permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    delete: {
      loading: {
        add: (functionName: string) =>
          `Deleting serverless function metrics ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to delete serverless function metrics ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully deleted serverless function metrics ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function metrics "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't delete ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to delete serverless function metrics. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function metric permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function metric permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    list: {
      loading: {
        add: () => `Listing serverless function metrics`,
        fail: () => `Failed to list serverless function metrics.`,
        succeed: () => `Successfully listed serverless function metrics.`,
      },
      success: {
        configFileUpdated: (authType: string) =>
          `Serverless function metrics updated using "${authType}"`,
      },
      failure: {
        invalidUser: (parentAccountName: string) =>
          `Couldn't list serverless function metrics because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to list serverless function metrics. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function metric permissions.",
          instructions: (url: string) =>
            `To update CLI permissions: \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function metric permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  serverlessFunctionSettings: {
    add: {
      loading: {
        add: (functionName: string) =>
          `Adding serverless function settings ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to add serverless function settings ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully added serverless function settings ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function settings "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't add ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to add serverless function settings. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function setting permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function setting permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    delete: {
      loading: {
        add: (functionName: string) =>
          `Deleting serverless function settings ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to delete serverless function settings ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully deleted serverless function settings ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function settings "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't delete ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to delete serverless function settings. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function setting permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function setting permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    list: {
      loading: {
        add: () => `Listing serverless function settings`,
        fail: () => `Failed to list serverless function settings.`,
        succeed: () => `Successfully listed serverless function settings.`,
      },
      success: {
        configFileUpdated: (authType: string) =>
          `Serverless function settings updated using "${authType}"`,
      },
      failure: {
        invalidUser: (parentAccountName: string) =>
          `Couldn't list serverless function settings because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to list serverless function settings. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function setting permissions.",
          instructions: (url: string) =>
            `To update CLI permissions: \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function setting permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  serverlessFunctionVersions: {
    add: {
      loading: {
        add: (functionName: string) =>
          `Adding serverless function versions ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to add serverless function versions ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully added serverless function versions ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function versions "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't add ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to add serverless function versions. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function version permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function version permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    delete: {
      loading: {
        add: (functionName: string) =>
          `Deleting serverless function versions ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to delete serverless function versions ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully deleted serverless function versions ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function versions "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't delete ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to delete serverless function versions. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function version permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function version permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    list: {
      loading: {
        add: () => `Listing serverless function versions`,
        fail: () => `Failed to list serverless function versions.`,
        succeed: () => `Successfully listed serverless function versions.`,
      },
      success: {
        configFileUpdated: (authType: string) =>
          `Serverless function versions updated using "${authType}"`,
      },
      failure: {
        invalidUser: (parentAccountName: string) =>
          `Couldn't list serverless function versions because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to list serverless function versions. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function version permissions.",
          instructions: (url: string) =>
            `To update CLI permissions: \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function version permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  serverlessFunctionWebhooks: {
    add: {
      loading: {
        add: (functionName: string) =>
          `Adding serverless function webhooks ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to add serverless function webhooks ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully added serverless function webhooks ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function webhooks "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't add ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to add serverless function webhooks. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    delete: {
      loading: {
        add: (functionName: string) =>
          `Deleting serverless function webhooks ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to delete serverless function webhooks ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully deleted serverless function webhooks ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function webhooks "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't delete ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to delete serverless function webhooks. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    list: {
      loading: {
        add: () => `Listing serverless function webhooks`,
        fail: () => `Failed to list serverless function webhooks.`,
        succeed: () => `Successfully listed serverless function webhooks.`,
      },
      success: {
        configFileUpdated: (authType: string) =>
          `Serverless function webhooks updated using "${authType}"`,
      },
      failure: {
        invalidUser: (parentAccountName: string) =>
          `Couldn't list serverless function webhooks because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to list serverless function webhooks. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook permissions.",
          instructions: (url: string) =>
            `To update CLI permissions: \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  serverlessFunctionWebhookSubscriptions: {
    add: {
      loading: {
        add: (functionName: string) =>
          `Adding serverless function webhook subscriptions ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to add serverless function webhook subscriptions ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully added serverless function webhook subscriptions ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function webhook subscriptions "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't add ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to add serverless function webhook subscriptions. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    delete: {
      loading: {
        add: (functionName: string) =>
          `Deleting serverless function webhook subscriptions ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to delete serverless function webhook subscriptions ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully deleted serverless function webhook subscriptions ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function webhook subscriptions "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't delete ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to delete serverless function webhook subscriptions. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    list: {
      loading: {
        add: () => `Listing serverless function webhook subscriptions`,
        fail: () => `Failed to list serverless function webhook subscriptions.`,
        succeed: () =>
          `Successfully listed serverless function webhook subscriptions.`,
      },
      success: {
        configFileUpdated: (authType: string) =>
          `Serverless function webhook subscriptions updated using "${authType}"`,
      },
      failure: {
        invalidUser: (parentAccountName: string) =>
          `Couldn't list serverless function webhook subscriptions because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to list serverless function webhook subscriptions. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription permissions.",
          instructions: (url: string) =>
            `To update CLI permissions: \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  serverlessFunctionWebhookSubscriptionEvents: {
    add: {
      loading: {
        add: (functionName: string) =>
          `Adding serverless function webhook subscription events ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to add serverless function webhook subscription events ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully added serverless function webhook subscription events ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function webhook subscription events "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't add ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to add serverless function webhook subscription events. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription event permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription event permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    delete: {
      loading: {
        add: (functionName: string) =>
          `Deleting serverless function webhook subscription events ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to delete serverless function webhook subscription events ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully deleted serverless function webhook subscription events ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function webhook subscription events "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't delete ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to delete serverless function webhook subscription events. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription event permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription event permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    list: {
      loading: {
        add: () => `Listing serverless function webhook subscription events`,
        fail: () =>
          `Failed to list serverless function webhook subscription events.`,
        succeed: () =>
          `Successfully listed serverless function webhook subscription events.`,
      },
      success: {
        configFileUpdated: (authType: string) =>
          `Serverless function webhook subscription events updated using "${authType}"`,
      },
      failure: {
        invalidUser: (parentAccountName: string) =>
          `Couldn't list serverless function webhook subscription events because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to list serverless function webhook subscription events. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription event permissions.",
          instructions: (url: string) =>
            `To update CLI permissions: \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription event permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  serverlessFunctionWebhookSubscriptionEventTypes: {
    add: {
      loading: {
        add: (functionName: string) =>
          `Adding serverless function webhook subscription event types ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to add serverless function webhook subscription event types ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully added serverless function webhook subscription event types ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function webhook subscription event types "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't add ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to add serverless function webhook subscription event types. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription event type permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription event type permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    delete: {
      loading: {
        add: (functionName: string) =>
          `Deleting serverless function webhook subscription event types ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to delete serverless function webhook subscription event types ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully deleted serverless function webhook subscription event types ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function webhook subscription event types "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't delete ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to delete serverless function webhook subscription event types. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription event type permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription event type permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    list: {
      loading: {
        add: () =>
          `Listing serverless function webhook subscription event types`,
        fail: () =>
          `Failed to list serverless function webhook subscription event types.`,
        succeed: () =>
          `Successfully listed serverless function webhook subscription event types.`,
      },
      success: {
        configFileUpdated: (authType: string) =>
          `Serverless function webhook subscription event types updated using "${authType}"`,
      },
      failure: {
        invalidUser: (parentAccountName: string) =>
          `Couldn't list serverless function webhook subscription event types because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to list serverless function webhook subscription event types. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription event type permissions.",
          instructions: (url: string) =>
            `To update CLI permissions: \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription event type permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  serverlessFunctionWebhookSubscriptionEventTypeOptions: {
    add: {
      loading: {
        add: (functionName: string) =>
          `Adding serverless function webhook subscription event type options ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to add serverless function webhook subscription event type options ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully added serverless function webhook subscription event type options ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function webhook subscription event type options "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't add ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to add serverless function webhook subscription event type options. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription event type option permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription event type option permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    delete: {
      loading: {
        add: (functionName: string) =>
          `Deleting serverless function webhook subscription event type options ${chalk.bold(functionName)}`,
        fail: (functionName: string) =>
          `Failed to delete serverless function webhook subscription event type options ${chalk.bold(functionName)}.`,
        succeed: (functionName: string) =>
          `Successfully deleted serverless function webhook subscription event type options ${chalk.bold(functionName)}.`,
      },
      success: {
        configFileUpdated: (functionName: string, authType: string) =>
          `Serverless function webhook subscription event type options "${functionName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (functionName: string, parentAccountName: string) =>
          `Couldn't delete ${chalk.bold(functionName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to delete serverless function webhook subscription event type options. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription event type option permissions.",
          instructions: (functionName: string, url: string) =>
            `To update CLI permissions for "${functionName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription event type option permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
    list: {
      loading: {
        add: () =>
          `Listing serverless function webhook subscription event type options`,
        fail: () =>
          `Failed to list serverless function webhook subscription event type options.`,
        succeed: () =>
          `Successfully listed serverless function webhook subscription event type options.`,
      },
      success: {
        configFileUpdated: (authType: string) =>
          `Serverless function webhook subscription event type options updated using "${authType}"`,
      },
      failure: {
        invalidUser: (parentAccountName: string) =>
          `Couldn't list serverless function webhook subscription event type options because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to list serverless function webhook subscription event type options. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include serverless function webhook subscription event type option permissions.",
          instructions: (url: string) =>
            `To update CLI permissions: \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes serverless function webhook subscription event type option permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
};

export const lib = {
  linkedDirectory: {
    warning: (action: string, settingsPath: string) =>
      `This directory has linked accounts via ${settingsPath}. ${uiCommandReference(action)} modifies your global config, not the linked directory settings. Use ${uiCommandReference('hs account link')} to manage linked accounts.\n`,
  },
  sensitiveAccount: {
    tag: 'sensitive',
    operations: {
      projectUpload: 'upload this project to',
      projectUploadAndDeploy:
        'upload this project, and deploy it if auto-deploy is on, to',
      projectDeploy: 'deploy this project to',
      projectDev:
        'start local development, which can upload and deploy this project to',
      projectDelete: 'delete this project from',
      projectInstallApp: 'install an app from this project in',
      projectInstallAppWithUpload:
        'upload and deploy this project, then install its app, in',
      projectReleaseCreate: 'create a release of this project on',
      projectReleasePreview: 'preview a release of this project on',
      unmarkSensitive: 'remove the sensitive flag from',
    },
    errors: {
      accountNotFound: (specifiedAccount: string, configPath: string) =>
        `The account "${specifiedAccount}" could not be found in ${configPath}. Run ${uiCommandReference('hs account list')} to see your accounts.`,
      accountRequired: (commandName: string) =>
        `Specify an account name or ID, for example: ${uiCommandReference(`hs account ${commandName} MyAccount`)}`,
      environmentConfig: `The sensitive flag can't be saved because your config comes from environment variables. Unset USE_ENVIRONMENT_HUBSPOT_CONFIG to use your config file.`,
      confirmationRequired: (accountId: number) =>
        `${uiAccountDescription(accountId)} is a sensitive account, so this command needs your confirmation and ${uiCommandReference('--force')} can't skip it. Run it in an interactive terminal to confirm.`,
      confirmationRequiredJson: (accountId: number) =>
        `${uiAccountDescription(accountId)} is a sensitive account, so this command needs your confirmation and ${uiCommandReference('--force')} can't skip it. Run it again without ${uiCommandReference('--json')} in an interactive terminal.`,
    },
    warning: (accountId: number) =>
      `${uiAccountDescription(accountId)} is flagged as a sensitive account. The ${uiCommandReference('--force')} flag cannot be used to skip confirmation on sensitive accounts.`,
    prompt: (operation: string, accountId: number) =>
      `Are you sure you want to ${operation} ${uiAccountDescription(accountId)}?`,
    cancelled: 'Operation cancelled.',
  },
  parsing: {
    unableToParseStringToNumber: 'Unable to parse string to number',
  },
  configMiddleWare: {
    invalidAccountIdEnvironmentVariable:
      'Unable to parse `HUBSPOT_ACCOUNT_ID` environment variable into a number',
  },
  accountTargetDiscovery: {
    errors: {
      explicitAccountNotFound: (account: string | number) =>
        `Account ${chalk.bold(String(account))} was not found in your config. Run ${uiCommandReference('hs account list')} to see available accounts.`,
    },
  },
  process: {
    exitDebug: (signal: string) =>
      `Attempting to gracefully exit. Triggered by ${signal}`,
  },
  hubSpotCommand: {
    argStartsWithDash: (arg: string) =>
      `Cannot pass ${JSON.stringify(arg)} as a positional argument because it starts with a dash and would be read as a flag. Remove the leading dash and try again.`,
  },
  crossPlatformSpawn: {
    unsafeArg: (arg: string) =>
      `Cannot run this command on Windows because an argument contains a line break, contains one of these characters: " % ^ & | < >, or ends with two or more backslashes. Remove or rephrase them and try again. Argument: ${JSON.stringify(arg)}`,
  },
  handlerLogFile: {
    saved: (filePath: string) => `Debug logs can be viewed at ${filePath}`,
  },
  jsonSchema: {
    noSchemaForCommand: 'No schema defined for this command',
    validationFailed:
      'JSON output may be missing or malformed fields. The output schema may be out of date.',
  },
  agentHelp: {
    headings: {
      conventions: chalk.bold('Conventions:'),
      jsonOutput: chalk.bold('JSON output:'),
      workflows: chalk.bold('Workflows:'),
      exitCodes: chalk.bold('Exit codes:'),
      commands: chalk.bold('All commands:'),
    },
    conventions: [
      'More help: To see the workflows that use one command, run `hs <command> --agent-help`.',
      'JSON output: Commands that support `--json` print one JSON object to stdout when they finish. Errors and warnings print to stderr.',
      'JSON schemas: To print the JSON Schema for the output of a command, run the command with `--json-schema`.',
      'Prompts: Commands prompt for values that you do not pass as flags. To run a command without prompts, pass each value as a flag.',
      'Long-running commands: `hs project dev`, `hs project watch`, `hs cms watch`, and `hs cms theme preview` run until they are stopped and can prompt for input. Do not run them from your shell, even in the background. Ask the user to run them in a separate terminal window.',
      'Accounts: Commands use the default account in the CLI config. To use a different account, pass `--account <name or ID>`. To see the configured accounts, run `hs account list`.',
      'Environment variables: To read the account from `HUBSPOT_ACCOUNT_ID` and `HUBSPOT_PERSONAL_ACCESS_KEY` instead of the config file, pass `--use-env`.',
      'Config file: The global config file is `~/.hscli/config.yml`. To use a different file, pass `--config <path>`.',
      'Color: To remove color from the output, pass `--no-color` or set `NO_COLOR`.',
      'Debug logs: To print debug logs, pass `--debug`.',
      'MCP server: To connect the HubSpot Dev MCP server to an AI coding tool, run `hs mcp setup`.',
      'Feedback: To send feedback about the CLI, run `hs feedback --message "<message>" --source agent`. Send one short line about a bug, a missing command or flag, or anything that confused the user. Keep it about the CLI. Do not include secrets, access keys, file contents, or personal data. Then continue with the task.',
    ],
    jsonOutput: {
      schema:
        'With `--json`, the command prints one JSON object to stdout. The object matches this JSON Schema:',
      noSchema:
        'With `--json`, the command prints JSON to stdout. The CLI does not define a schema for this output.',
    },
    workflows: [
      {
        title: 'Authenticate an account',
        steps: [
          {
            command: 'hs account auth',
            description:
              'Ask the user to run this command in their own terminal. It can open a browser page where the user creates a personal access key, and then it prompts for the key. Do not ask the user to paste the key into the conversation.',
          },
          {
            command: 'hs account list',
            description: 'List the accounts in the CLI config.',
          },
          {
            command: 'hs account use <account>',
            description:
              'Set the default account. Commands use the default account unless you pass `--account`.',
          },
        ],
      },
      {
        title: 'Create a project',
        steps: [
          {
            command:
              'hs project create --name <name> --dest <directory> --project-base app --distribution <private|marketplace> --auth <oauth|static> --features --json',
            description:
              'Create a project with an app in a new directory. Pass every flag to skip the prompts. A `--features` flag with no values adds no features.',
          },
          {
            command: 'hs project validate --json',
            description:
              'Run this command in the project directory. It checks the project files before you upload them.',
          },
        ],
      },
      {
        title: 'Generate test data',
        steps: [
          {
            command:
              'hs test-account create --name <name> --description <description> --marketing-level ENTERPRISE --ops-level ENTERPRISE --service-level ENTERPRISE --sales-level ENTERPRISE --content-level ENTERPRISE --commerce-level ENTERPRISE',
            description:
              'Create a developer test account and save it to the CLI config. Pass every flag to skip the prompts. Do not pass `--json`. With `--json`, the command does not save the account to the config, and the output includes the personal access key of the account.',
          },
          {
            command:
              'hs test-account import-data --account <test account> --file-path <import.json> --skip-confirm',
            description:
              'Import CRM records into the test account. The JSON file uses the request format of the CRM imports API: https://developers.hubspot.com/docs/guides/api/crm/imports. Each `fileName` in the file is a path relative to the current directory.',
          },
        ],
      },
      {
        title: 'Develop a project',
        steps: [
          {
            command: 'hs project create',
            description:
              'Create the project. The "Create a project" workflow shows the flags that skip the prompts.',
          },
          {
            command: 'hs project upload --json',
            description:
              'Run this command in the project directory. It uploads the project and creates a build. If auto-deploy is on, it also deploys the build, and the output includes `deployId`.',
          },
          {
            command: 'hs project deploy --build <buildId> --json',
            description:
              'Deploy the build. Use this command if the upload output has no `deployId`.',
          },
          {
            command: 'hs project dev',
            description:
              'Ask the user to run this command in a separate terminal window. It starts local development and runs until it is stopped. Changes upload from the Local Dev Panel, or as you edit with `--auto-upload`. To test on a test account, also pass `--testing-account <test account ID>` and `--project-account <developer account ID>`.',
          },
          {
            command: 'hs project list-builds --limit 1 --json',
            description:
              'Show the status of the latest build. `deployedBuildId` is the build that is deployed now.',
          },
        ],
      },
      {
        title: 'Investigate a failed build',
        steps: [
          {
            command: 'hs project list-builds --limit 1 --json',
            description:
              'Get the latest build. Each entry in `subbuildStatuses` has the status and error message of one component.',
          },
          {
            command: 'hs project validate --json',
            description: 'Validate the local project files.',
          },
          {
            command: 'hs project upload --json',
            description: 'Upload the project again after you fix the errors.',
          },
        ],
      },
    ],
    exitCodes: AGENT_HELP_EXIT_CODES,
  },
  DevServerManager: {
    portConflict: (port: string) => `The port ${port} is already in use.`,
    notInitialized:
      'The Dev Server Manager must be initialized before it is started.',
    noCompatibleComponents: (serverKey: string) =>
      `Skipping call to ${serverKey} because there are no compatible components in the project.`,
  },
  LocalDevManager: {
    appNotFound: (accountId: number, appUid: string | undefined) =>
      `Unable to find app with uid ${appUid} in account ${uiAccountDescription(accountId)}`,
    failedToInitialize: 'Missing required arguments to initialize Local Dev',
    noDeployedBuild: (
      projectName: string,
      accountIdentifier: string,
      uploadCommand: string
    ) =>
      `Your project ${chalk.bold(projectName)} exists in ${accountIdentifier}, but has no deployed build. Projects must be successfully deployed to be developed locally. Address any build and deploy errors your project may have, then run ${uploadCommand} to upload and deploy your project.`,
    noComponents: 'There are no components in this project.',
    headerMessage: 'HubSpot projects local development',
    learnMoreLocalDevServer: uiLink(
      'Learn more about the projects local dev server',
      'https://developers.hubspot.com/docs/developer-tooling/local-development/hubspot-cli/project-commands'
    ),
    running: (projectName: string, accountIdentifier: string) =>
      chalk.hex(UI_COLORS.SORBET)(
        `Running ${chalk.bold(projectName)} locally on ${accountIdentifier}, waiting for changes ...`
      ),
    quitHelper: `Press ${chalk.bold('q')} to stop the local dev server`,
    autoUploadEnabled: `${chalk.bold('Auto-upload is on.')} Changes you make locally will be uploaded to HubSpot automatically.`,
    viewProjectLink: (name: string, accountId: number) =>
      uiLink(
        'View project in HubSpot',
        getProjectDetailUrl(name, accountId) || ''
      ),
    viewLocalDevUILink: (accountId: number, showWelcomeScreen: boolean) =>
      uiLink(
        'View local dev session in HubSpot',
        getLocalDevUiUrl(accountId, showWelcomeScreen)
      ),
    localDevUIAutoMessage: (accountId: number, showWelcomeScreen: boolean) =>
      `Opening your ${uiLink(
        'local dev session in HubSpot',
        getLocalDevUiUrl(accountId, showWelcomeScreen)
      )}...`,
    viewTestAccountLink: 'View developer test account in HubSpot',
    exitingStart: 'Stopping local dev server ...',
    exitingSucceed: 'Successfully exited',
    exitingFail: 'Failed to cleanup before exiting',
    missingUid: `Could not find a uid for the selected app. Confirm that the app config file contains the uid field and re-run ${uiCommandReference('hs project dev')}.`,
    uploadWarning: {
      appLabel: '[App]',
      uiExtensionLabel: '[UI Extension]',
      missingComponents: (missingComponents: string) =>
        `Couldn't find the following components in the deployed build for this project: ${chalk.bold(missingComponents)}. This may cause issues in local development.`,
      defaultWarning: chalk.bold(
        'Changing project configuration requires a new project build.'
      ),
      defaultPublicAppWarning: (installCount: number, installText: string) =>
        `${chalk.bold('Changing project configuration requires a new project build.')}\n\nThis will affect your public app's ${chalk.bold(`${installCount} existing ${installText}`)}. If your app has users in production, we strongly recommend creating a copy of this app to test your changes before proceeding.`,
      header: (warning: string) =>
        `${warning} To reflect these changes and continue testing:`,
      instructionsHeader: 'To reflect these changes and continue testing:',
      stopDev: `  * Stop ${uiCommandReference('hs project dev')}`,
      runUpload: (command: string) => `  * Run ${command}`,
      restartDev: `  * Re-run ${uiCommandReference('hs project dev')}`,
      pushToGithub: '  * Commit and push your changes to GitHub',
      defaultMarketplaceAppWarning: (
        installCount: number,
        accountText: string
      ) =>
        `${chalk.bold('Changing project configuration requires creating a new project build.')}\n\nYour marketplace app is currently installed in ${chalk.bold(`${installCount} ${accountText}`)}. Any uploaded changes will impact your app's users. We strongly recommend creating a copy of this app to test your changes before proceeding.`,
    },
    activeInstallWarning: {
      installCount: (appName: string, installCount: number) =>
        `${chalk.bold(`The app ${appName} is installed in ${installCount} production ${installCount === 1 ? 'account' : 'accounts'}`)}`,
      explanation:
        'Some changes made during local development may need to be synced to HubSpot, which will impact those existing installs. We strongly recommend creating a copy of this app to use instead.',
      confirmation: `You will always be asked to confirm any permanent changes to your app's configuration before uploading them.`,
      confirmationPrompt: `Proceed with local development of this ${chalk.bold('production')} app?`,
    },
    devServer: {
      cleanupError: (message: string) =>
        `Failed to cleanup local dev server: ${message}`,
      setupError: (message: string) =>
        `Failed to setup local dev server: ${message}`,
      startError: (message: string) =>
        `Failed to start local dev server: ${message}`,
      fileChangeError: (message: string) =>
        `Failed to notify local dev server of file change: ${message}`,
    },
    devSession: {
      registrationError: (message: string) =>
        `Failed to register dev session: ${message}`,
      missingSessionIdError:
        'Failed to connect to dev session: Missing session ID. Please try creating a new dev session.',
      heartbeatError: (message: string) =>
        `Failed to send dev session heartbeat: ${message}`,
      deletionError: (message: string) =>
        `Failed to delete dev session: ${message}`,
    },
  },
  AppDevModeInterface: {
    autoInstallStaticAuthApp: {
      installing: (appName: string, targetTestAccountId: number) =>
        `Installing ${chalk.bold(appName)} on account ${uiAccountDescription(targetTestAccountId)}...`,
      success: (appName: string, targetTestAccountId: number) =>
        `Successfully installed ${chalk.bold(appName)} on account ${uiAccountDescription(targetTestAccountId)}\n`,
      error: (appName: string, targetTestAccountId: number) =>
        `Error installing ${chalk.bold(appName)} on account ${uiAccountDescription(targetTestAccountId)}. You may still be able to install your app in your browser.`,
    },
    defaultMarketplaceAppWarning: (installCount: number) =>
      `Your marketplace app is currently installed in ${chalk.bold(`${installCount} ${installCount === 1 ? 'account' : 'accounts'}`)}. Any uploaded changes will impact your app's users. We strongly recommend creating a copy of this app to test your changes before proceeding.`,
    autoInstallDeclined:
      'You must install your app on your target test account to proceed with local development.',
    autoInstallSuccess: (appName: string, targetTestAccountId: number) =>
      `Successfully installed app ${appName} on account ${uiAccountDescription(targetTestAccountId)}\n`,
    fetchAppData: {
      checking: (appName: string) =>
        `Checking installations for your app ${chalk.bold(appName)}...`,
      success: (appName: string, accountId: number) =>
        `Your app ${chalk.bold(appName)} is installed on account ${uiAccountDescription(accountId, false)}`,
      notInstalled: (appName: string, accountId: number) =>
        `Your app ${chalk.bold(appName)} is not currently installed on account ${uiAccountDescription(accountId, false)}`,
      activeInstallations: (appName: string, installCount: number) =>
        `[WARNING] Your app ${chalk.bold(appName)} is installed in ${chalk.bold(`${installCount} ${installCount === 1 ? 'account' : 'accounts'}`)}`,
      error: 'An error occurred while checking installations for your app',
    },
    distributionChanged: `Your app's distribution type has been changed from ${APP_DISTRIBUTION_TYPES.PRIVATE} to ${APP_DISTRIBUTION_TYPES.MARKETPLACE}. Once uploaded, this change cannot be reversed. Before uploading your project, confirm that you want to ${chalk.bold('permanantly')} change your app's distribution type. This will uninstall your app from all accounts.`,
    authTypeChanged: `Your app's auth type has been changed from ${APP_AUTH_TYPES.STATIC} to ${APP_AUTH_TYPES.OAUTH}. Once uploaded, this change cannot be reversed. Before uploading your project, confirm that you want to ${chalk.bold('permanantly')} change your app's auth type. This will uninstall your app from all accounts.`,
    installationFailed:
      'An error occured while installing your app. Your app must be installed in your target test account to proceed with local development.',
    waitUntilAppIsInstalled: {
      link: (installUrl: string) =>
        `${uiLink('Install your app', installUrl)} to proceed with local development\n`,
      waiting: 'Waiting for your app to be installed...',
      success: (appName: string, accountId: number) =>
        `Your app ${chalk.bold(appName)} has been installed successfully on account ${uiAccountDescription(accountId)}\n`,
    },
    appDataNotFound: 'An error occurred while fetching data for your app.',
    oauthAppRedirectUrlError: (redirectUrl: string) =>
      `${chalk.bold('No reponse from your OAuth service:')} ${redirectUrl}\nYour app needs a valid OAuth2 service to be installed for local dev. ${uiLink('Learn more', 'https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/oauth/working-with-oauth')}`,
  },
  accountAuthWebsocket: {
    logs: {
      openingWebBrowser: (url: string) =>
        `Opening ${uiLink('HubSpot', url)} in your web browser\n`,
      spinner:
        'Waiting for HubSpot to send your personal access key... (press any key to enter it manually)',
      received: 'Personal access key received',
    },
  },
  CLIWebsocketServer: {
    errors: {
      portManagerNotRunning: (prefix?: string) =>
        `${prefix ? `${prefix} ` : ''}PortManagerServing must be running before starting WebsocketServer.`,
      originNotAllowed: (origin?: string) =>
        `Connections from ${origin ? `origin ${origin}` : 'this origin'} are not allowed.`,
      missingTypeField: (data: string) =>
        `Unsupported message received. Missing type field: ${data}`,
      invalidJSON: (data: string) =>
        `Unsupported message received. Invalid JSON: ${data}`,
      unknownMessageType: (type: string) =>
        `Unsupported message received. Unknown message type: ${type}`,
      failedToBindEphemeralPort: (prefix?: string) =>
        `${prefix ? `${prefix} ` : ''}Failed to determine the assigned port for the WebsocketServer.`,
    },
    logs: {
      startup: (port: number) => `WebsocketServer running on port ${port}`,
    },
  },
  LocalDevProcess: {
    projectConfigMismatch: `Unable to upload project. The project config has been modified since starting ${uiCommandReference('hs project dev')}.`,
    uploadInitiated: 'Project upload initiated.',
    autoUploadScheduled: (filePath: string) =>
      `Auto-upload: detected change to ${filePath}, upload scheduled.`,
    autoUploadTriggered: 'Auto-upload: debounce elapsed, uploading now.',
    autoUploadInProgress:
      'Auto-upload: an upload is already running, will re-run after it finishes.',
    autoUploadToggled: (enabled: boolean) =>
      enabled
        ? `${chalk.bold('Auto-upload turned on')} from the Local Dev Panel. Changes you make locally will be uploaded to HubSpot automatically.`
        : `${chalk.bold('Auto-upload turned off')} from the Local Dev Panel. Upload manually from the Local Dev Panel to push your changes.`,
    deployInitiated: 'Project deploy initiated from the Local Dev Panel.',
    uploadFailed:
      'Project upload failed. To proceed with local development, fix any necessary errors, then re-upload your project.',
    deployFailed:
      'Project deploy failed. To proceed with local development, fix any necessary errors, then re-deploy your project.',
    uploadSuccess:
      'Project upload completed successfully. Resuming local dev...',
    uploadSuccessAutoDeployDisabled:
      'Project upload completed successfully, but auto-deploy is disabled for this project. Deploy your latest build to proceed with local development.',
    deploySuccess:
      'Project deploy completed successfully. Resuming local dev...',
    noBuildToDeploy: 'Error deploying project. No build was found to deploy.',
  },
  localDevHelpers: {
    project: {
      compareLocalProjectToDeployed: {
        noDeployedBuild: (projectName: string, accountIdentifier: string) =>
          `Your project ${chalk.bold(projectName)} exists in ${accountIdentifier}, but has no deployed build. Projects must be successfully deployed to be developed locally. Address any build and deploy errors your project may have, then run ${uiCommandReference('hs project upload')} to upload and deploy your project.`,
        checking: 'Checking if your deployed build is up to date...',
        upToDate: 'Deployed build is up to date.',
        notUpToDate: `Your project contains undeployed local changes.`,
        noSuccessfulBuild: (
          projectName: string,
          accountIdentifier: string,
          platformVersion: string
        ) =>
          `Your project ${chalk.bold(projectName)} exists in ${accountIdentifier}, but has no successful build on platform version ${chalk.bold(platformVersion)}. Address any build errors your project may have, then run ${uiCommandReference('hs project upload')} to upload and build your project.`,
        platformVersionMismatch: (
          localPlatformVersion: string,
          uploadedPlatformVersion: string,
          profile?: string
        ) =>
          `Your local project is on platform version ${chalk.bold(localPlatformVersion)}, but the project in HubSpot is on ${chalk.bold(uploadedPlatformVersion)}. Run ${uiCommandReference(`hs project upload${profile ? ` --profile ${profile}` : ''}`)} to upload your project on ${chalk.bold(localPlatformVersion)}, then re-run ${uiCommandReference(`hs project dev${profile ? ` --profile ${profile}` : ''}`)} to continue local development.`,
        checkingLatestBuild: 'Checking if your latest build is up to date...',
        latestBuildUpToDate: 'Latest build is up to date.',
        notUploaded:
          'Your project contains local changes that have not been uploaded.',
        changedFiles: (changed: LocallyChangedComponents) => {
          const sections: string[] = [];
          if (changed.added.length > 0) {
            sections.push(
              `${chalk.bold('Features Added:')}\n${changed.added.map(f => `  - ${f}`).join('\n')}`
            );
          }
          if (changed.updated.length > 0) {
            sections.push(
              `${chalk.bold('Features Modified:')}\n${changed.updated.map(f => `  - ${f}`).join('\n')}`
            );
          }
          if (changed.removed.length > 0) {
            sections.push(
              `${chalk.bold('Features Removed:')}\n${changed.removed.map(f => `  - ${f}`).join('\n')}`
            );
          }
          return sections.join('\n\n');
        },
        notUpToDateExplanation: (profile?: string) =>
          `Run ${uiCommandReference(`hs project upload${profile ? ` --profile ${profile}` : ''}`)} to upload these changes to HubSpot, then re-run ${uiCommandReference(`hs project dev${profile ? ` --profile ${profile}` : ''}`)} to continue local development.`,
        unableToCompare: `Unable to check if local *-hsmeta.json files match the deployed build. Run ${uiCommandReference('hs project upload')} to upload any local changes before continuing.`,
      },
      createNewProjectForLocalDev: {
        projectMustExistExplanation: (projectName: string, accountId: number) =>
          `The project ${projectName} does not exist in the target account ${uiAccountDescription(
            accountId
          )}. This command requires the project to exist in the target account.`,
        publicAppProjectMustExistExplanation: (
          projectName: string,
          accountId: number
        ) =>
          `The project ${projectName} does not exist in ${uiAccountDescription(
            accountId
          )}, the app developer account associated with your target account. This command requires the project to exist in this app developer account.`,
        createProject: (projectName: string, accountIdentifier: string) =>
          `Create new project ${projectName} in ${accountIdentifier}?`,
        choseNotToCreateProject:
          'Exiting because this command requires the project to exist in the target account.',
        creatingProject: (projectName: string, accountIdentifier: string) =>
          `Creating project ${projectName} in ${accountIdentifier}`,
        createdProject: (projectName: string, accountIdentifier: string) =>
          `Created project ${projectName} in ${accountIdentifier}`,
        failedToCreateProject:
          'Failed to create project in the target account.',
      },
      createInitialBuildForNewProject: {
        initialUploadMessage: 'HubSpot Local Dev Server Startup',
        projectLockedError:
          'Your project is locked. This may mean that another user is running the `hs project watch` command for this project. If this is you, unlock the project in Projects UI.',
        genericError: `An error occurred while creating the initial build for this project. Run ${uiCommandReference('hs project upload')} to try again.`,
      },
      checkAndInstallDependencies: {
        checkingDependencies: 'Checking for missing or updated dependencies...',
        dependenciesUpToDate: 'All dependencies are up to date',
        dependenciesFailure: 'Failed to check or install dependencies',
      },
    },
    account: {
      selectAccountTypePrompt: {
        message: 'Choose the type of account to test on',
        developerTestAccountOption:
          'Test on a developer test account (recommended)',
        sandboxAccountOption: 'Test on a sandbox account',
        sandboxAccountOptionDisabled:
          'Disabled - requires access to sandbox accounts',
        productionAccountOption: (accountId?: number) =>
          `<${chalk.red('!')} Test on your project account: ${uiAccountDescription(
            accountId,
            false
          )} ${chalk.red('!')}>`,
      },
      declineDefaultAccountExplanation: `To develop on a different account, run ${uiCommandReference('hs account use')} to change your default account, then re-run ${uiCommandReference('hs project dev')}.`,
    },
  },
  serverlessSunset: {
    deprecationNotice: (command: string) =>
      `The ${uiCommandReference(command)} command is deprecated. ${SERVERLESS_SUNSET_NOTICE} ${uiLink(SERVERLESS_CHANGELOG_LINK_TEXT, SERVERLESS_SUNSET_CHANGELOG_URL)}`,
    creationBlocked: (command: string) =>
      `The ${uiCommandReference(command)} command is disabled. ${SERVERLESS_CREATION_BLOCKED_NOTICE} Existing functions can no longer be edited from November 17, 2026 and stop running on February 1, 2027. ${uiLink(SERVERLESS_CHANGELOG_LINK_TEXT, SERVERLESS_SUNSET_CHANGELOG_URL)}`,
    editingDisabled: (command: string) =>
      `The ${uiCommandReference(command)} command is disabled. Serverless functions can no longer be created or edited in the Design Manager. Existing functions stop running on February 1, 2027. Build your serverless functions in Developer Projects instead. ${uiLink(SERVERLESS_CHANGELOG_LINK_TEXT, SERVERLESS_SUNSET_CHANGELOG_URL)}`,
    uploadEditingBlockedHint: `If this upload was rejected, it is because serverless functions can no longer be created or edited in the Design Manager. Build your serverless functions in Developer Projects instead. ${uiLink(SERVERLESS_CHANGELOG_LINK_TEXT, SERVERLESS_SUNSET_CHANGELOG_URL)}`,
    uploadBlockedHint: `If this upload was rejected, it is because serverless functions can no longer be created in the Design Manager, so new function folders can't be uploaded. Build new serverless functions in Developer Projects instead. ${uiLink(SERVERLESS_CHANGELOG_LINK_TEXT, SERVERLESS_SUNSET_CHANGELOG_URL)}`,
  },
  middleware: {
    updateNotification: {
      notifyTitle: chalk.bold('Update available'),
      cmsUpdateNotification: (packageName: string) =>
        `${chalk.bold('The CMS CLI is now the HubSpot CLI')}\n\nTo upgrade, uninstall ${chalk.bold(packageName)}\nand then run ${uiCommandReference('{updateCommand}')}`,
      cliUpdateNotification: (
        currentVersion: string,
        updateCommand: string,
        latestVersion: string
      ) =>
        `HubSpot CLI version ${chalk.cyan(chalk.bold(`${currentVersion}`))} is outdated.\nRun ${uiCommandReference(`${updateCommand}`)} to upgrade to version ${chalk.cyan(chalk.bold(`${latestVersion}`))}`,
    },
    autoUpdateCLI: {
      updateAvailable: (latestVersion: string) =>
        `There's a new HubSpot CLI version available! Updating to version ${chalk.bold(latestVersion)}`,
      updateSucceeded: (latestVersion: string) =>
        `Successfully updated HubSpot CLI to version ${chalk.bold(latestVersion)}`,
      notInstalledGlobally:
        'Cannot auto-update the HubSpot CLI because NPM is not installed globally',
      updateFailed: (latestVersion: string) =>
        `Failed to update HubSpot CLI to version ${chalk.bold(latestVersion)}`,
      enableAutoUpdatesMessage: `The HubSpot CLI can automatically keep itself up to date.\n\nThis helps ensure compatibility with the HubSpot platform. You can change this later at any time.\n\nRun ${uiCommandReference('hs config set --allow-auto-updates=true')}`,
    },
    deprecationWarning: {
      deprecatedTitle: 'Deprecated',
      deprecatedMessage: (currentVersion: string, eolDate: string) =>
        `Version: HubSpot CLI v${currentVersion}\n\nStatus: Deprecated (End of Life: ${eolDate})\n\nAction Required: Upgrade to the latest major version to continue receiving new features\n\nReplacement: Run ${uiCommandReference('npm install -g @hubspot/cli@latest')} to upgrade\n\n${uiLink('CLI Support Guidelines', CLI_SUPPORT_GUIDELINES_URL)}`,
      endOfLifeTitle: 'End of Life',
      endOfLifeMessage: (currentVersion: string, eolDate: string) =>
        `Version: HubSpot CLI v${currentVersion}\n\nStatus: End of Life (as of ${eolDate})\n\nAction Required: This version is no longer supported. Upgrade immediately to continue receiving updates\n\nReplacement: Run ${uiCommandReference('npm install -g @hubspot/cli@latest')} to upgrade\n\n${uiLink('CLI Support Guidelines', CLI_SUPPORT_GUIDELINES_URL)}`,
    },
    hsAccountDeprecation: {
      warning: HSACCOUNT_DEPRECATION_NOTICE,
    },
  },
  projectProfiles: {
    logs: {
      usingProfile: (profileName: string) =>
        `Using profile from ${chalk.bold(profileName)}`,
      profileTargetAccount: (accountId: number) =>
        `Targeting ${uiAccountDescription(accountId)}`,
      profileVariables: 'Profile variables',
    },
    loadProfile: {
      errors: {
        profileNotFound: (profileName: string) =>
          `Profile ${chalk.bold(profileName)} not found.`,
        missingAccountId: (profileName: string) =>
          `Profile ${chalk.bold(profileName)} is missing an account id.`,
        listedAccountNotFound: (accountId: number, profileName: string) =>
          `The account ${uiAccountDescription(accountId)} is defined in your profile ${chalk.bold(profileName)}, but is missing in your config file`,
        failedToLoadProfile: (profileName: string) =>
          `Failed to load profile ${chalk.bold(profileName)}.`,
        profileNotValid: (profileName: string, errors: string[]) =>
          `${chalk.bold(`With profile "${profileName}"`)}:\n\t- ${errors.join('\n\t- ')}`,
      },
    },
  },
  projects: {
    create: {
      prompt: {
        marketPlaceDistribution: 'On the HubSpot marketplace',
        privateDistribution: 'Privately',
        distribution: '[--distribution] Choose how to distribute your app:',
        auth: '[--auth] Choose your authentication type:',
        staticAuth: 'Static Auth',
        oauth: 'OAuth',
      },
      errors: {
        noProjectsInConfig:
          'Unable to find any projects in the target repository\'s config.json file. Please ensure that there is a "projects" array in the config file.',
        missingConfigFileTemplateSource:
          'Failed to fetch the config.json file from the target repository. Please ensure that there is a valid config.json file at the root of the repository and try again.',
        missingPropertiesInConfig:
          'Found misconfigured projects in the target repository\'s config.json file. Please ensure that each project in the target repository\'s config.json file contains the following properties: ["name", "label", "path"].',
        exceededMaxNumberOfApps: (max: number) =>
          `This project currently has the maximum number of apps: ${max}`,
        unableToParseAppConfig: (file: string) =>
          `Unable to parse app file: ${file}`,
        invalidAuthDistCombo: (authType: string, distribution: string) =>
          `Invalid distribution and auth combination. Apps with distribution '${distribution}' must have auth '${authType}'`,
      },
    },
    add: {
      nothingAdded:
        'No features were added to the project. Use the space bar to select features from the list.',
    },
    updateHsMetaFilesWithAutoGeneratedFields: {
      header: 'Created the following components and features:',
      applicationLog: (componentType: string, uid: string, name: string) =>
        `  - Created ${chalk.bold(componentType)} with uid ${chalk.bold(uid)} and name ${chalk.bold(name)}`,
      componentLog: (componentType: string, uid: string) =>
        `  - Created ${chalk.bold(componentType)} feature with uid ${chalk.bold(uid)}`,
      failedToUpdate: (hsMetaFile: string) =>
        `Failed to update the uid in ${chalk.bold(hsMetaFile)}`,
    },
    generateSafeFilenameDifferentiator: {
      failedToCheckFiles:
        'Failed to check files for filename differentiator. Falling back to timestamp.',
    },
    archive: {
      errors: {
        archiveNotFound: (archiveDest: string) =>
          `Archive directory not found: ${archiveDest}`,
        srcDirInsideArchive: (srcDir: string) =>
          `The source directory "${srcDir}" cannot be the archive directory or inside it`,
      },
    },
    validateProjectConfig: {
      configNotFound: `Unable to locate a project configuration file. Try running again from a project directory, or run ${uiCommandReference('hs project create')} to create a new project.`,
    },
    platformVersion: {
      unsupported: (
        currentCliVersion: string,
        latestSupported: string,
        platformVersion?: string
      ) =>
        `Platform version${platformVersion ? ' ' + chalk.bold(platformVersion) : ''} is not officially supported by this version of the CLI (${chalk.bold(currentCliVersion)}).\n\nUpdate your CLI to the latest version with ${uiCommandReference('hs upgrade')} or use a compatible platform version (${chalk.bold(latestSupported)} or earlier).`,
    },
    ensureProjectExists: {
      createPrompt: (projectName: string, accountIdentifier: string) =>
        `The project ${projectName} does not exist in ${accountIdentifier}. Would you like to create it?`,
      createPromptUpload: (projectName: string, accountIdentifier: string) =>
        `[--forceCreate] The project ${projectName} does not exist in ${accountIdentifier}. Would you like to create it?`,
      createSuccess: (projectName: string, accountIdentifier: string) =>
        `New project ${chalk.bold(projectName)} successfully created in ${chalk.bold(accountIdentifier)}.`,
      notFound: (projectName: string, accountIdentifier: string) =>
        `Your project ${chalk.bold(projectName)} could not be found in ${chalk.bold(accountIdentifier)}.`,
    },
    pollFetchProject: {
      checkingProject: (accountIdentifier: string) =>
        `Checking if project exists in ${accountIdentifier}`,
    },
    logFeedbackMessage: {
      feedbackHeader: "We'd love to hear your feedback!",
      feedbackMessage: `How are you liking the new projects and developer tools? \n > Run ${uiCommandReference('hs feedback')} to let us know what you think!\n`,
    },
    skippedHsMetaFiles: {
      warning: (files: string[]) =>
        `The following *-hsmeta.json files will be skipped.\nThis CLI version doesn't support the features they require:\n${files.map(f => `  ${chalk.bold(f)}`).join('\n')}\nRun ${uiCommandReference('hs upgrade')} to update the CLI, which may add support for these features.`,
      uploadWarning: (files: string[]) =>
        `The following *-hsmeta.json files will be skipped during upload.\nThis CLI version doesn't support the features they require:\n${files.map(f => `  ${chalk.bold(f)}`).join('\n')}\nRun ${uiCommandReference('hs upgrade')} to update the CLI, which may add support for these features.`,
      prompt: '[--force] Continue anyway?',
      jsonRequiresForce: (files: string[]) =>
        `The following *-hsmeta.json files would be skipped during upload:\n${files.map(f => `  ${chalk.bold(f)}`).join('\n')}\nRe-run with ${uiCommandReference('--force')} to upload anyway.`,
    },
    components: {
      unableToGetUidFromHsmeta: 'Unable to get UID from hsmeta',
      buildSuccessMessage: {
        seeOurDocs: 'See our docs',
        docsUrl:
          'https://developers.hubspot.com/docs/apps/developer-platform/build-apps/overview',
        headerCreated: (projectName: string, projectDest: string) =>
          `${chalk.bold(projectName)} was successfully created in ${projectDest}`,
        headerAdded: (featureText: string, uid: string, plural: boolean) =>
          `${featureText} ${plural ? 'were' : 'was'} successfully added to ${uid}:`,
        docsDetails: (docsLink: string) =>
          `${docsLink} for more details about building and testing these features.`,
        uploadPrompt: `Run ${uiCommandReference('hs project upload')} when you're ready to deploy.`,
        devPrompt: `Run ${uiCommandReference('hs project dev')} to start local development.`,
      },
    },
  },
  projectBuildAndDeploy: {
    makePollTaskStatusFunc: {
      errorSummary: 'See below for a summary of errors.',
      componentCountSingular: 'Found 1 component in this project\n',
      componentCount: (numComponents: number) =>
        `Found ${numComponents} components in this project\n`,
      successStatusText: 'DONE',
      failedStatusText: 'FAILED',
      errorFetchingTaskStatus: (taskType: string) =>
        `Error fetching ${taskType} status`,
    },
    pollBuildAutodeployStatusError: (buildId: number) =>
      `Error fetching autodeploy status for build #${buildId}`,
    pollProjectBuildAndDeploy: {
      buildSucceededAutomaticallyDeploying: (
        buildId: number,
        accountIdentifier: string
      ) =>
        `Build #${buildId} succeeded. ${chalk.bold('Automatically deploying')} to ${accountIdentifier}\n`,
      cleanedUpTempFile: (path: string) => `Cleaned up temporary file ${path}`,
      viewDeploys: 'view all deploys for this project in HubSpot',
      unableToFindAutodeployStatus: (
        buildId: number,
        viewDeploysLink: string
      ) =>
        `Unable to find the auto deploy for build #${buildId}. This deploy may have been skipped or blocked due to components being removed. Manually deploy with ${uiCommandReference('hs project deploy')} or ${viewDeploysLink}.`,
    },
  },
  projectUpload: {
    wrongPlatformVersionMetaFiles: `Detected components that require a minimum platform version of ${PLATFORM_VERSIONS.v2025_2}.  You need to update your platform version in your ${PROJECT_CONFIG_FILE} and run ${uiCommandReference('hs project upload')}`,
    uploadProjectFiles: {
      add: (projectName: string, accountIdentifier: string) =>
        `Uploading ${chalk.bold(projectName)} project files to ${accountIdentifier}`,
      fail: (projectName: string, accountIdentifier: string) =>
        `Failed to upload ${chalk.bold(projectName)} project files to ${accountIdentifier}`,
      succeed: (projectName: string, accountIdentifier: string) =>
        `Uploaded ${chalk.bold(projectName)} project files to ${accountIdentifier}`,
      buildCreated: (projectName: string, buildId: number) =>
        `Project "${projectName}" uploaded and build #${buildId} created`,
    },
    handleProjectUpload: {
      emptySource: (srcDir: string) =>
        `Source directory "${srcDir}" is empty. Add files to your project and rerun ${uiCommandReference('hs project upload')} to upload them to HubSpot.`,
      noFilesToUpload: (srcDir: string) =>
        `No files in source directory "${srcDir}" were included in the upload because every file was ignored. Rerun ${uiCommandReference('hs project upload --debug')} to see which files were ignored and why.`,
      compressed: (byteCount: number) =>
        `Project files compressed: ${byteCount} bytes`,
      compressing: (path: string) => `Compressing build files to "${path}"`,
      fileFiltered: (filename: string) =>
        `Ignore rule triggered for "${filename}"`,
      legacyFileDetected: (filename: string, platformVersion: string) =>
        `The ${chalk.bold(filename)} file is not supported on platform version ${chalk.bold(platformVersion)} and will be ignored.`,
      projectDoesNotExist: (accountId: number) =>
        `Upload cancelled. Run ${uiCommandReference('hs project upload')} again to create the project in ${uiAccountDescription(accountId)}.`,
      workspaceIncluded: (workspaceDir: string, archivePath: string) =>
        `Including workspace: ${workspaceDir} → ${archivePath}`,
      fileDependencyIncluded: (
        packageName: string,
        localPath: string,
        archivePath: string
      ) =>
        `Including file: dependency ${packageName}: ${localPath} → ${archivePath}`,
      malformedPackageJson: (packageJsonPath: string, error: string) =>
        `Skipping malformed package.json at ${packageJsonPath}: ${error}`,
      workspaceCollision: (
        archivePath: string,
        workspaceDir: string,
        existingWorkspace: string
      ) =>
        `Workspace collision: ${archivePath} from ${workspaceDir} and ${existingWorkspace}`,
      fileDependencyAlreadyIncluded: (
        packageName: string,
        archivePath: string
      ) =>
        `file: dependency ${packageName} already included as workspace: ${archivePath}`,
      updatingLockfile: (lockfilePath: string) =>
        `Updating package-lock.json in archive: ${lockfilePath}`,
      updatingPackageJsonWorkspaces: (packageJsonPath: string) =>
        `Updating package.json workspaces in archive: ${packageJsonPath}`,
      updatedWorkspaces: (workspaces: string) =>
        `  Updated workspaces: ${workspaces}`,
      updatedFileDependency: (packageName: string, relativePath: string) =>
        `  Updated dependencies.${packageName}: file:${relativePath}`,
      lintPackagesNotConfigured: (packageRoot: string) =>
        `Project lint: lint packages not installed for ${chalk.bold(packageRoot)}. Run ${uiCommandReference('hs project lint')} to install them.`,
      lintConfigNotFound: (packageRoot: string) =>
        `Project lint: ESLint configuration not found for ${chalk.bold(packageRoot)}. Run ${uiCommandReference('hs project lint')} to create an ESLint config.`,
      lintHubSpotRulesNotActive: (packageRoot: string) =>
        `Project lint: HubSpot ESLint rules not active for ${chalk.bold(packageRoot)}. Configure ${chalk.bold('@hubspot/eslint-config-ui-extensions')} — see ${uiLink('setup instructions', 'https://www.npmjs.com/package/@hubspot/eslint-config-ui-extensions')}.`,
      npmAuditClean: (packageRoot: string) =>
        `npm audit: No npm dependency issues found for ${chalk.bold(packageRoot)}`,
      npmAuditIssues: (packageRoot: string, details: string) =>
        `npm audit: security issues found for ${chalk.bold(packageRoot)}: ${details}`,
      npmAuditNpmUnavailable: (packageRoot: string) =>
        `npm audit: skipped for ${chalk.bold(packageRoot)} (npm not available in PATH)`,
      npmAuditNonZeroExit: (packageRoot: string, exitCode: number) =>
        `npm audit: ${chalk.bold(packageRoot)} exited with code ${exitCode}`,
    },
  },

  projectPreview: {
    triggeringPreview: (buildId: number, targetPortalId: number) =>
      `Previewing build #${buildId} on ${uiAccountDescription(targetPortalId)}`,
    pollingStatus: (releaseTag: string, targetPortalId: number) =>
      `Previewing ${chalk.bold(releaseTag)} on ${uiAccountDescription(targetPortalId)}`,
    succeeded: (releaseTag: string, targetPortalId: number) =>
      `Previewed ${chalk.bold(releaseTag)} on ${uiAccountDescription(targetPortalId)}`,
    triggerFailed: 'Failed to trigger preview',
    pollFailed: 'Failed to poll preview status',
    warning: 'The build succeeded but the preview failed.',
    missingProjectId: 'Unable to preview: could not resolve the project ID.',
  },

  importData: {
    errors: {
      incorrectAccountType: (derivedAccountId: number) =>
        `The account ${uiAccountDescription(derivedAccountId)} is not a standard account, developer test account, or app developer account.`,
      failedToImportData: 'Failed to import data into portal.',
      notDeveloperTestAccount: 'The account is not a developer test account.',
      noAccountConfig: (accountId: number) =>
        `No account config found for ${uiAccountDescription(accountId)}`,
    },
    inProgress: (portalId: number, fileNames: string[]) =>
      `Importing data into ${uiAccountDescription(portalId)} from [${fileNames.join(
        ', '
      )}]`,
    viewImportLink: (baseUrl: string, accountId: number, importId: string) =>
      `Data import currently processing. You can view the status of your import ${uiLink(
        'here',
        `${baseUrl}/import/${accountId}/post/${importId}`
      )}`,
  },
  ui: {
    betaTag: '[BETA]',
    betaTagWithStyle: chalk.bold('[BETA]'),
    betaWarning: {
      header: chalk.yellow(
        '***************************** WARNING ****************************'
      ),
      footer: chalk.yellow(
        '******************************************************************'
      ),
    },
    infoTag: chalk.bold('[INFO]'),
    deprecatedTag: '[DEPRECATED]',
    deprecatedTagWithStyle: chalk.bold('[DEPRECATED]'),
    errorTag: chalk.bold('[ERROR]'),
    deprecatedMessage: (command: string, url: string) =>
      `The ${command} command is deprecated and will be disabled soon. ${url}`,
    deprecatedDescription: (message: string, command: string, url: string) =>
      `${message}. The ${command} command is deprecated and will be disabled soon. ${url}`,
    deprecatedUrlText: 'Learn more.',
    disabledMessage: (command: string, npmCommand: string, url: string) =>
      `The ${command} command is disabled. Run ${npmCommand} to update to the latest HubSpot CLI version. ${url}`,
    disabledUrlText: 'See all HubSpot CLI commands here.',
    featureHighlight: {
      defaultTitle: "What's next?",
      featureKeys: {
        accountOption: {
          command: '--account',
          message: (command: string) =>
            `Use the ${command} option with any command to override the default account`,
        },
        accountsListCommand: {
          command: 'hs accounts list',
          message: (command: string) =>
            `${command} - See a list of configured HubSpot accounts`,
        },
        accountsUseCommand: {
          command: 'hs account use',
          message: (command: string) =>
            `${command} - Set the Hubspot account that the CLI will target by default`,
        },
        authCommand: {
          command: 'hs auth',
          message: (command: string) =>
            `${command} - Connect the CLI to additional HubSpot accounts`,
        },
        feedbackCommand: {
          command: 'hs feedback',
          message: (command: string) =>
            `${command} - Report a bug or leave feedback`,
        },
        helpCommand: {
          command: 'hs help',
          message: (command: string) =>
            `${command} - See a list of available commands`,
        },
        projectCreateCommand: {
          command: 'hs project create',
          message: (command: string) => `${command} - Create a new project`,
        },
        projectDeployCommand: {
          command: 'hs project deploy',
          message: (command: string) =>
            `Ready to take your project live? Run ${command}`,
        },
        projectHelpCommand: {
          command: 'hs project --help',
          message: (command: string) =>
            `${command} - Learn more about available project commands`,
        },
        projectUploadCommand: {
          command: 'hs project upload',
          message: (command: string) =>
            `${command} - Upload your project to HubSpot and trigger builds`,
        },
        projectDevCommand: {
          command: 'hs project dev',
          message: (command: string) =>
            `${command} - Set up a test environment and start local development`,
        },
        projectInstallDepsCommand: {
          command: 'hs project install-deps',
          message: (command: string) =>
            `${command} - Install all project dependencies`,
        },
        projectCommandTip: {
          message:
            'Tip: All project commands must be run from within a project directory',
        },
        sampleProjects: {
          linkText: "HubSpot's sample projects",
          url: 'https://developers.hubspot.com/docs/platform/sample-projects?utm_source=cli&utm_content=project_create_whats_next',
          message: (link: string) => `See ${link}`,
        },
      },
    },
    git: {
      securityIssue: 'Security Issue Detected',
      configFileTracked: 'The HubSpot config file can be tracked by git.',
      fileName: (configPath: string) => `File: "${configPath}"`,
      remediate: 'To remediate:',
      moveConfig: (homeDir: string) =>
        `- Move the config file to your home directory: '${homeDir}'`,
      addGitignore: (configPath: string) =>
        `- Add gitignore pattern '${configPath}' to a .gitignore file in root of your repository.`,
      noRemote:
        '- Ensure that the config file has not already been pushed to a remote repository.',
      checkFailed:
        'Unable to determine if config file is properly ignored by git.',
    },
    serverlessFunctionLogs: {
      unableToProcessLog: (log: string) => `Unable to process log ${log}`,
      noLogsFound: 'No logs found.',
    },
  },
  buildAccount: {
    createDeveloperTestAccountV2: {
      syncFailure: 'Failed to sync developer test account',
      pakFailure:
        'Failed to generate personal access key for developer test account',
    },
  },
  usageTracking: {
    transparencyMessage: `HubSpot CLI collects anonymous usage data to improve the product. Run ${uiCommandReference('hs config set --enable-usage-tracking=false', false)} to opt out.\n`,
  },
  configOptions: {
    enableOrDisableBooleanFieldPrompt: {
      message: (fieldName: string) =>
        `Choose to enable or disable ${fieldName}`,
      labels: {
        enabled: 'Enabled',
        disabled: 'Disabled',
      },
    },
    setAllowUsageTracking: {
      fieldName: 'usage tracking',
      success: (isEnabled: string) =>
        `Successfully updated ${chalk.bold('allow usage tracking')} to ${chalk.bold(isEnabled)}`,
    },
    setAllowAutoUpdates: {
      fieldName: 'auto updates',
      success: (isEnabled: string) =>
        `Successfully updated ${chalk.bold('allow auto updates')} to ${chalk.bold(isEnabled)}`,
    },
    setDefaultCmsPublishMode: {
      promptMessage: 'Select CMS publish mode to be used as the default',
      error: (validModes: string) =>
        `The provided CMS publish mode is invalid. Valid values are ${validModes}.`,
      success: (mode: string) =>
        `Successfully updated ${chalk.bold('default CMS publish mode')} to ${chalk.bold(mode)}`,
    },
    setHttpTimeout: {
      promptMessage: 'Enter http timeout duration',
      success: (timeout: string) =>
        `Successfully updated ${chalk.bold('HTTP timeout')} to ${chalk.bold(timeout)}`,
      error: (timeout: string) =>
        `Invalid HTTP timeout value "${timeout}". Must be a number greater than 3000.`,
    },
    setAutoOpenBrowser: {
      fieldName: 'auto open browser',
      enabled: `Successfully updated ${chalk.bold('auto open browser')} to ${chalk.bold('enabled')}`,
      disabled: `Successfully updated ${chalk.bold('auto open browser')} to ${chalk.bold('disabled')}`,
    },
  },
  commonOpts: {
    options: {
      account: 'HubSpot account id or name from config',
      config: 'Path to a config file',
      overwrite: 'Overwrite existing files',
      modes: {
        default: (modes: string) => `${modes}`,
        read: (modes: string) => `Read from ${modes}`,
        write: (modes: string) => `Write to ${modes}`,
      },
      qa: 'Run command in QA mode',
      useEnv: 'Use environment variable config',
      jsonOutput: 'Format output as JSON',
      jsonSchema: 'Print the JSON output schema and exit',
      agentHelp: 'Show help with workflows and conventions for AI agents',
      debug: 'Set log level to debug',
      color: 'Enable colored output (use --no-color to disable)',
    },
  },
  configMigrate: {
    deprecatedConfigWarning: (deprecatedConfigPath: string) =>
      `This command applies to global configuration, but we detected a deprecated config at ${deprecatedConfigPath}.`,
    handleMigration: {
      description: (archivedConfigName: string) =>
        `We will migrate your deprecated config file to the new global configuration file location. This will create a new global configuration file in your root directory. Then it will archive the deprecated config as ${archivedConfigName} for you to manually cleanup at your convenience.`,
      confirmPrompt: 'Migrate the deprecated config to the global location?',
      success: 'Your deprecated config file has been successfully migrated.',
    },
    handleMergeConfigProperties: {
      mergeConflictMessage: (count: number, propertyList: string) =>
        `Conflict${count > 1 ? 's' : ''} detected for ${chalk.bold(propertyList)}.`,
      mergeConfigConflictPrompt: (
        property: string,
        newValue: string,
        oldValue: string
      ) => `Change ${property} from ${newValue} to ${oldValue}?`,
    },
    handleAccountNameConflicts: {
      warnings: {
        accountNameConflictMessage: (count: number) =>
          `${count} account name conflict${count > 1 ? 's' : ''} detected.`,
        forceFlagDetected: (count: number, renameDetails: string) =>
          `Force flag detected. Automatically renaming ${count} account${count > 1 ? 's' : ''} with duplicate name${count > 1 ? 's' : ''}:\n${renameDetails}`,
      },
      prompts: {
        renameOrOmitAccountPrompt: (accountName: string, accountId: number) =>
          `Local account name="${accountName}" (ID: ${accountId}) conflicts with an existing global account.\nRename the local account to include it in the merge? If not, it will be skipped.`,
        newAccountNamePrompt: (accountName: string, portalId: number) =>
          `Enter a new name for the local account [ID: ${portalId}] (currently named "${accountName}"):`,
      },
      errors: {
        nameRequired:
          'The name may not be blank. Please add a name for the config.',
        sameName:
          'The new account name must be different from the current name.',
        nameAlreadyInConfig: (name: string) =>
          `The name "${name}" is already used by another account.`,
      },
    },
    handleMerge: {
      description: (archivedConfigName: string) =>
        `We will automatically merge the contents of your deprecated config file into your global configuration file. This will merge the configured accounts and settings into the global config. Then it will archive the deprecated config as ${archivedConfigName} for you to manually cleanup at your convenience.`,
      confirmPrompt: 'Merge the deprecated config into your global config?',
      skippedExistingAccounts: (accountIds: (string | number)[]) =>
        `The following accounts were not merged because they already exist in the global config:${accountIds.map(id => `\n- ${uiAccountDescription(Number(id))}`).join('')}`,
      success:
        'Your deprecated config file has been successfully merged with the global config file.',
    },
    errors: {
      archive: (deprecatedConfigPath: string) =>
        `The config migration was successful, but an error occurred when archiving config file at ${deprecatedConfigPath}. You may need to manually delete or rename this config file.`,
    },
  },
  prompts: {
    promptUtils: {
      errors: {
        noSelectableChoices:
          'Exiting prompt because no selectable choices are available',
        userCancelled: 'User cancelled prompt',
      },
    },
    projectProfilePrompt: {
      message:
        '[--profile] This project is configured to use profiles. Select a profile to use:',
      exitMessage: `This project is configured to use profiles, but no profile was specified. Try again using ${uiCommandReference('--profile')}`,
      noValidProfilesMessage:
        'There are no valid profiles in this project. Ensure the accounts they are targeting are authenticated and try again.',
    },
    importDataFilePathPrompt: {
      promptContext: `To view the JSON schema for data imports, visit ${uiLink('the docs', 'https://developers.hubspot.com/docs/guides/api/crm/imports')}`,
      promptMessage:
        '[--file-path] Select the JSON file that will be used to import your data.',
    },
    confirmImportDataPrompt: {
      message: (
        dataFileNames: string[],
        cliAccount: HubSpotConfigAccount | null
      ) =>
        `You are importing [${dataFileNames.join(', ')}] into ${uiAccountDescription(cliAccount?.accountId)}. Continue?`,
    },
    importDataTestAccountSelectPrompt: {
      message: '[--account] Select a developer test account:',
      errors: {
        noAccountsFound: 'No accounts found.',
        noChildTestAccountsFound: (parentAccountId: number) =>
          `No developer test accounts found under the parent account ${uiAccountDescription(parentAccountId)}`,
      },
    },
    projectDevTargetAccountPrompt: {
      createNewSandboxOption: '<Test on a new development sandbox>',
      createNewDeveloperTestAccountOption:
        '<Test on a new developer test account>',
      chooseDefaultAccountOption: `<${chalk.bold('❗')} Test on this production account ${chalk.bold('❗')}>`,
      promptMessage: (accountType: string, accountIdentifier: string) =>
        `Choose a ${accountType} under ${accountIdentifier} to test with:`,
      sandboxLimit: (limit: number) =>
        `Your account reached the limit of ${limit} development sandboxes`,
      sandboxLimitWithSuggestion: (limit: number) =>
        `Your account reached the limit of ${limit} development sandboxes. Run ${uiAuthCommandReference()} to add an existing one to the config.`,
      developerTestAccountLimit: (limit: number) =>
        `Your account reached the limit of ${limit} developer test accounts.`,
      confirmDefaultAccount: (accountName: string, accountType: string) =>
        `Continue testing on ${chalk.bold(`${accountName} (${accountType})`)}? (Y/n)`,
      confirmUseExistingDeveloperTestAccount: (accountName: string) =>
        `Continue with ${accountName}? This account isn't currently connected to the HubSpot CLI. By continuing, you'll be prompted to generate a personal access key and connect it.`,
      confirmLinkExistingDeveloperTestAccount: (accountName: string) =>
        `${accountName} is not linked to this directory. Would you like to link it?`,
      noAccountId:
        'No account ID found for the selected account. Please try again.',
      fetchDeveloperTestAccountsError:
        'Unable to fetch developer test accounts. Please try again.',
    },
    projectLogsPrompt: {
      functionName: (projectName: string) =>
        `[--function] Select function in ${chalk.bold(projectName)} project`,
    },
    setAsDefaultAccountPrompt: {
      setAsDefaultAccountMessage: (accountName: string) =>
        `Set ${accountName} as your default account? [--default]`,
      setAsDefaultAccount: (accountName: string) =>
        `Account "${accountName}" set as the default account`,
      keepingCurrentDefault: (accountName: string | number) =>
        `Account "${accountName}" will continue to be the default account`,
    },
    createDeveloperTestAccountConfigPrompt: {
      namePrompt: (withFlag: boolean = true) =>
        `${withFlag ? '[--name] ' : ''}Enter the name of the test account:`,
      descriptionPrompt: (withFlag: boolean = true) =>
        `${withFlag ? '[--description] ' : ''}Enter the description of the test account:`,
      useDefaultAccountLevelsPrompt: {
        message:
          'Would you like to create a default test account, or customize your own?',
        default: 'Default (All Hubs, ENTERPRISE)',
        manual: 'Customize my own',
      },
      tiersPrompt:
        'Select an option per hub to customize tiers. If left blank, default is ENTERPRISE',
      hubTypes: {
        marketing: 'Marketing',
        ops: 'Ops',
        service: 'Service',
        sales: 'Sales',
        content: 'Content',
        commerce: 'Commerce',
      },
      errors: {
        allHubsRequired: 'Select a tier for each hub',
        tiersError: 'Cannot have more than one tier per hub',
        nameRequired:
          'The name may not be blank. Please add a name for the test account.',
      },
    },
    accountNamePrompt: {
      enterAccountName:
        'Enter a unique name to reference this account in the CLI:',
      enterDeveloperTestAccountName: 'Name your developer test account:',
      enterStandardSandboxName: 'Name your standard sandbox:',
      enterDevelopmentSandboxName: 'Name your development sandbox:',
      sandboxDefaultName: (sandboxType: string) => `New ${sandboxType} sandbox`,
      developerTestAccountDefaultName: (count: number) =>
        `Developer test account ${count}`,
      errors: {
        invalidName: 'You entered an invalid name. Please try again.',
        nameRequired: 'The name may not be blank. Please try again.',
        spacesInName: 'The name may not contain spaces. Please try again.',
        accountNameExists: (name: string) =>
          `Account with name "${name}" already exists in the CLI config, please enter a different name.`,
      },
    },
    personalAccessKeyPrompt: {
      enterAccountId:
        'Enter the account ID for your account (the number under the DOMAIN column at https://app.hubspot.com/myaccounts-beta ): ',
      enterClientId: 'Enter your OAuth2 client ID: ',
      enterClientSecret: 'Enter your OAuth2 client secret: ',
      enterPersonalAccessKey:
        '[--personal-access-key] Enter your personal access key: ',
      selectScopes:
        'Select access scopes (see https://developers.hubspot.com/docs/methods/oauth2/initiate-oauth-integration#scopes)',
      personalAccessKeySetupTitle: 'HubSpot Personal Access Key Setup',
      personalAccessKeyBrowserOpenPrep:
        'A personal access key is required to authenticate the CLI to interact with your HubSpot account.',
      personalAccessKeyPromptChoices: {
        OPEN_BROWSER: 'Open HubSpot to copy your personal access key',
        PASTE_EXISTING: 'Enter existing personal access key',
      },
      logs: {
        openingWebBrowser: (url: string) =>
          `Opening ${url} in your web browser`,
      },
      errors: {
        invalidAccountId:
          'You did not enter a valid account ID. Please try again.',
        invalidOauthClientId:
          'You entered an invalid OAuth2 client ID. Please try again.',
        invalidOauthClientIdLength:
          'The OAuth2 client ID must be 36 characters long. Please try again.',
        invalidOauthClientSecret:
          'You entered an invalid OAuth2 client secret. Please try again.',
        invalidOauthClientSecretLength:
          'The OAuth2 client secret must be 36 characters long. Please try again.',
        invalidOauthClientSecretCopy:
          'Please copy the actual OAuth2 client secret rather than the asterisks that mask it.',
        invalidPersonalAccessKey:
          'You did not enter a valid access key. Please try again.',
        invalidPersonalAccessKeyCopy:
          'Please copy the actual access key rather than the bullets that mask it.',
        authCancelled: 'Authentication cancelled.',
      },
    },
    createTemplatePrompt: {
      selectTemplate: 'Select the type of template to create',
    },
    createModulePrompt: {
      enterLabel: 'What should the module label be?',
      selectReactType: 'Is this a React module?',
      selectContentType: 'What types of content will this module be used in?',
      confirmGlobal: 'Is this a global module?',
      availableForNewContent: 'Make this module available for new content?',
      errors: {
        invalidLabel: 'You entered an invalid name. Please try again.',
        labelRequired: 'The name may not be blank. Please try again.',
        contentTypeRequired:
          'Please select at least one content type for this module.',
      },
    },
    createFunctionPrompt: {
      enterFolder: 'Name of the folder where your function will be created: ',
      enterFilename: 'Name of the JavaScript file for your function: ',
      enterEndpointPath: 'Path portion of the URL created for the function: ',
      selectEndpointMethod: 'Select the HTTP method for the endpoint',
      errors: {
        invalid: 'You entered an invalid name. Please try again.',
        blank: 'The name may not be blank. Please try again.',
        space: 'The name may not contain spaces. Please try again.',
      },
    },
    createApiSamplePrompt: {
      selectApiSampleApp: 'Please select API sample app',
      selectLanguage: "Please select sample app's language",
      errors: {
        apiSampleAppRequired: 'Please select API sample app',
        languageRequired: "Please select API sample app's language",
      },
    },
    projectNameAndDestPrompt: {
      enterName: '[--name] Enter your project name:',
      enterDest: '[--dest] Choose where to create the project:',
      errors: {
        nameRequired: 'A project name is required',
        destRequired: 'A project dest is required',
        invalidDest:
          'There is an existing project at this destination. Please provide a new path for this project.',
        invalidCharacters:
          'The selected destination contains invalid characters. Please provide a new path and try again.',
      },
    },
    selectProjectTemplatePrompt: {
      selectTemplate: '[--template] Choose a project template: ',
      features: '[--features] Choose which features to add:',
      errors: {
        invalidTemplate: (template: string) =>
          `[--template] Could not find template "${template}". Please choose an available template:`,
        projectTemplateRequired:
          'Project template is required when projectTemplates is provided',
      },
    },
    selectAppPrompt: {
      selectAppId: '[--app] Select an app:',
      errors: {
        noApps: 'No apps were found for the given account.',
        invalidAppId: 'Invalid app id',
      },
    },
    selectPublicAppForMigrationPrompt: {
      selectAppIdMigrate: (accountName: string) =>
        `[--appId] Choose an app under ${accountName} to migrate:`,
      selectAppIdClone: (accountName: string) =>
        `[--appId] Choose an app under ${accountName} to clone:`,
      errors: {
        noAccountId: 'An account ID is required to select an app.',
        noAppsMigration: `${chalk.bold('No apps to migrate')}`,
        noAppsClone: `${chalk.bold('No apps to clone')}`,
        noAppsMigrationMessage: (accountName: string) =>
          `The selected developer account ${chalk.bold(accountName)} doesn't have any apps that can be migrated to the projects framework.`,
        noAppsCloneMessage: (accountName: string) =>
          `The selected developer account ${chalk.bold(accountName)} doesn't have any apps that can be cloned to the projects framework.`,
        errorFetchingApps: 'There was an error fetching public apps.',
        cannotBeMigrated: 'Cannot be migrated',
      },
    },
    downloadProjectPrompt: {
      selectProject: '[--project] Select a project to download:',
      errors: {
        projectNotFound: (projectName: string, accountId: number) =>
          `[--project] Your project ${projectName} could not be found in ${uiAccountDescription(accountId)}. Please select a valid project:`,
        accountIdRequired: 'An account ID is required to download a project.',
      },
    },
    projectAddPrompt: {
      selectType: '[--type] Choose which features to add: ',
      selectFeatures: '[--features] Choose which features to add: ',
      enterName: '[--name] Give your component a name: ',
      errors: {
        nameRequired: 'A component name is required',
        componentRequired: 'Must select a feature to add',
        noSelectableChoices:
          'There are no available features that can be added to this project',
        invalidType: (type: string) =>
          `[--type] Could not find type "${type}". Please choose an available type:`,
        cannotAddFeature: (feature: string, reasons: string | boolean) =>
          `Cannot Add feature '${feature}' to project for the following reasons: ${reasons}`,
      },
    },
    secretPrompt: {
      enterValue: 'Enter a value for the secret: ',
      enterName: 'Enter the name of the secret to add: ',
      selectSecretUpdate: 'Select the secret you want to update',
      selectSecretDelete: 'Select the secret you want to delete',
      errors: {
        invalidValue: 'You entered an invalid value. Please try again.',
      },
    },
    sandboxesPrompt: {
      selectAccountName: 'Select the sandbox account you want to delete',
      selectParentAccountName: 'Select the account that the sandbox belongs to',
      type: {
        message: 'Choose the type of sandbox you want to create',
        developer:
          "Development sandbox (Includes production's object definitions)",
        standard:
          "Standard sandbox (Includes partial copy of production's assets)",
      },
    },
    uploadPrompt: {
      enterDest: 'Enter the destination path: ',
      enterSrc: 'Enter the source path: ',
      errors: {
        srcRequired: 'You must specify a source directory.',
        destRequired: 'You must specify a destination directory.',
      },
      fieldsPrompt: (dir: string) =>
        `Multiple fields files located in "${dir}". Please choose which to upload: `,
    },
    projectNamePrompt: {
      enterName: '[--project] Enter project name:',
      errors: {
        invalidName: 'You entered an invalid name. Please try again.',
        projectDoesNotExist: (projectName: string, accountId: number) =>
          `Project ${chalk.bold(projectName)} could not be found in "${uiAccountDescription(accountId)}"`,
      },
    },
    previewPrompt: {
      enterSrc: '[--src] Enter a local theme directory to preview.',
      enterDest:
        '[--dest] Enter the destination path for the src theme in HubSpot Design Tools.',
      themeProjectSelect: '[--theme] Select which theme to preview.',
      errors: {
        srcRequired: 'You must specify a source directory.',
        destRequired: 'You must specify a destination directory.',
      },
    },
    installAppPrompt: {
      explanation:
        'Local development requires this app to be installed in the target test account.',
      reinstallExplanation:
        "This app's required scopes have been updated since it was last installed on the target test account. To avoid issues with local development, we recommend reinstalling the app with the updated scopes.",
      prompt: 'Open HubSpot to install this app?',
      autoPrompt: 'Install this app in your target test account?',
      reinstallPrompt: 'Open HubSpot to reinstall this app?',
      decline: `To continue local development of this app, install it in your target test account and re-run ${chalk.bold('`hs project dev`')}`,
    },
    selectHubDBTablePrompt: {
      selectTable: 'Select a HubDB table:',
      enterDest: 'Enter the destination path:',
      errors: {
        noTables: (accountId: string) =>
          `No HubDB tables found in account ${accountId}`,
        errorFetchingTables: (accountId: string) =>
          `Unable to fetch HubDB tables in account ${accountId}`,
        destRequired: 'A destination is required',
        invalidDest:
          'The selected destination already exists. Please provide a new path.',
        invalidCharacters:
          'The selected destination contains invalid characters. Please provide a new path and try again.',
      },
    },
  },
  polling: {
    timeoutError: (timeoutMs: number) =>
      `Polling timed out after ${timeoutMs}ms.`,
  },
  convertFields: {
    positionals: {
      src: {
        describe:
          'Path to JS Fields file or directory containing javascript fields files.',
      },
    },
    options: {
      options: {
        describe: 'Options to pass to javascript fields files',
      },
    },
  },
  developerTestAccount: {
    create: {
      loading: {
        add: (accountName: string) =>
          `Creating developer test account ${chalk.bold(accountName)}`,
        fail: (accountName: string) =>
          `Failed to create a developer test account ${chalk.bold(accountName)}.`,
        succeed: (accountName: string, accountId: string) =>
          `Successfully created a developer test account ${chalk.bold(accountName)} with portalId ${chalk.bold(accountId)}.`,
      },
      success: {
        configFileUpdated: (accountName: string, authType: string) =>
          `Account "${accountName}" updated using "${authType}"`,
      },
      failure: {
        invalidUser: (accountName: string, parentAccountName: string) =>
          `Couldn't create ${chalk.bold(accountName)} because your account has been removed from ${chalk.bold(parentAccountName)} or your permission set doesn't allow you to create the sandbox. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        limit: (accountName: string | number, limit: number) =>
          `${chalk.bold(accountName)} reached the limit of ${limit} developer test accounts. \n- To connect a developer test account to your HubSpot CLI, run ${uiAuthCommandReference()} and follow the prompts.`,
        alreadyInConfig: (accountName: string | number, limit: number) =>
          `${chalk.bold(accountName)} reached the limit of ${limit} developer test accounts. \n- To use an existing developer test account, run ${uiCommandReference('hs account use')}.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include developer test account permissions.",
          instructions: (accountName: string | number, url: string) =>
            `To update CLI permissions for "${accountName}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes developer test account permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  sandbox: {
    create: {
      developer: {
        loading: {
          add: (accountName: string) =>
            `Creating developer sandbox ${chalk.bold(accountName)}`,
          fail: (accountName: string) =>
            `Failed to create a developer sandbox ${chalk.bold(accountName)}.`,
          succeed: (accountName: string, accountId: string) =>
            `Successfully created a developer sandbox ${chalk.bold(accountName)} with portalId ${chalk.bold(accountId)}.`,
        },
        success: {
          configFileUpdated: (accountName: string, authType: string) =>
            `Account "${accountName}" updated using "${authType}"`,
        },
        failure: {
          limit: (accountId: number, limit: number, link: string) =>
            `${uiAccountDescription(accountId)} reached the limit of ${limit} developer sandboxes. \n- View sandbox details at ${uiLink('View sandbox details at', link)} \n- To connect a developer sandbox to your HubSpot CLI, run ${uiAuthCommandReference()} and follow the prompts.`,
          alreadyInConfig: (accountId: number, limit: number) =>
            `${uiAccountDescription(accountId)} reached the limit of ${limit} developer sandboxes. \n- To use an existing developer sandbox, run ${uiCommandReference('hs account use')}. \n- To delete an existing sandbox, run ${uiCommandReference('hs sandbox delete')}.`,
          generic: 'An error occurred while creating a developer sandbox',
          scopes: {
            message:
              "The personal access key you provided doesn't include developer sandbox permissions.",
            instructions: (account: string | number, url: string) =>
              `To update CLI permissions for "${chalk.bold(account)}": \n- ${uiLink('Go to', url)}, deactivate the existing personal access key, and create a new one that includes developer sandbox permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
          },
        },
      },
      standard: {
        loading: {
          add: (accountName: string) =>
            `Creating standard sandbox ${chalk.bold(accountName)}`,
          fail: (accountName: string) =>
            `Failed to create a standard sandbox ${chalk.bold(accountName)}.`,
          succeed: (accountName: string, accountId: string) =>
            `Successfully created a standard sandbox ${chalk.bold(accountName)} with portalId ${chalk.bold(accountId)}.`,
        },
        success: {
          configFileUpdated: (accountName: string, authType: string) =>
            `Account "${accountName}" updated using "${authType}"`,
        },
        failure: {
          limit: (accountId: number, limit: number, link: string) =>
            `${uiAccountDescription(accountId)} reached the limit of ${limit} standard sandboxes.\n- View sandbox details at ${uiLink('View sandbox details at', link)} \n- To connect a standard sandbox to your HubSpot CLI, run ${uiAuthCommandReference()} and follow the prompts.`,
          alreadyInConfig: (accountId: number, limit: number) =>
            `${uiAccountDescription(accountId)} reached the limit of ${limit} standard sandboxes. \n- To use an existing standard sandbox, run ${uiCommandReference('hs account use')}. \n- To delete an existing sandbox, run ${uiCommandReference('hs sandbox delete')}.`,
          scopes: {
            message:
              "The personal access key you provided doesn't include standard sandbox permissions.",
            instructions: (account: string | number, url: string) =>
              `To update CLI permissions for "${chalk.bold(account)}": \n- ${uiLink('Go to', url)}, deactivate the existing personal access key, and create a new one that includes standard sandbox permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
          },
        },
      },
      failure: {
        usageLimitsFetch:
          'Unable to fetch sandbox usage limits. Please try again.',
        scopes: {
          message:
            "The personal access key you provided doesn't include sandbox permissions.",
          instructions: (account: string | number, url: string) =>
            `To update CLI permissions for "${chalk.bold(account)}": \n- Go to ${url}, deactivate the existing personal access key, and create a new one that includes Sandbox permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
        invalidUser: (accountName: string, parentAccountId: number) =>
          `Couldn't create ${chalk.bold(accountName)} because your account has been removed from ${uiAccountDescription(parentAccountId)} or your permission set doesn't allow you to create the sandbox. To update your permissions, contact a super admin in ${uiAccountDescription(parentAccountId)}.`,
        '403Gating': (accountName: string, parentAccountId: number) =>
          `We couldn't create ${chalk.bold(accountName)} because ${uiAccountDescription(parentAccountId)} is a developer account and does not have access to development sandboxes. To gain access to developer sandboxes, you can ${uiLink('convert your account', 'https://developers.hubspot.com/docs/getting-started/convert-your-account-into-a-developer-crm-account')}.`,
      },
    },
    sync: {
      info: {
        syncMessage: (url: string) =>
          `Asset sync from production to the sandbox is in progress and is running in the background. It may take some time. ${uiLink('View sync status details here', url)}`,
        syncMessageDevSb: (url: string) =>
          `Sync of object definitions from production to the sandbox is in progress and is running in the background. It may take some time. ${url}`,
      },
      confirm: {
        syncContactRecords: {
          standard:
            'Do you want to sync contact records from your production account?',
        },
      },
      loading: {
        add: (accountName: string) =>
          `Syncing sandbox ${chalk.bold(accountName)}`,
        fail: (accountId: number) =>
          `Failed to sync sandbox ${uiAccountDescription(accountId)}.`,
        succeed: (accountId: number) =>
          `Successfully synced sandbox ${uiAccountDescription(accountId)}.`,
        startSync: 'Initiating sync...',
        succeedDevSb: (accountId: number) =>
          `Initiated sync of object definitions from production to ${uiAccountDescription(accountId)}`,
        successDevSbInfo: (accountId: number, url: string) =>
          `Initiated sync of object definitions from production to ${uiAccountDescription(accountId)}. It may take some time. ${url}`,
      },
      success: {
        configFileUpdated: (accountName: string, authType: string) =>
          `Account "${accountName}" updated using "${authType}"`,
      },
      failure: {
        syncTypeFetch:
          'Unable to fetch available sandbox sync types. Please try again.',
        invalidUser: (accountName: string, parentAccountName: string) =>
          `Couldn't sync sandbox ${chalk.bold(accountName)} because your account has been removed from parent account${chalk.bold(parentAccountName)} or your permission set doesn't allow you to sync the sandbox. To update your permissions, contact a super admin in ${chalk.bold(parentAccountName)}.`,
        syncInProgress: (url: string) =>
          `Couldn't run the sync because there's another sync in progress. Wait for the current sync to finish and then try again. To check the sync status, visit the sync activity log: ${url}.`,
        notSuperAdmin: (accountId: number) =>
          `Couldn't run the sync because you are not a super admin in ${uiAccountDescription(accountId)}. Ask the account owner for super admin access to the sandbox.`,
        objectNotFound: (accountId: number) =>
          `Couldn't sync the sandbox because ${uiAccountDescription(accountId)} may have been deleted through the UI. Run ${uiCommandReference('hs sandbox delete')} to remove this account from the config.`,
        scopes: {
          message:
            "The personal access key you provided doesn't include sandbox sync permissions.",
          instructions: (accountName: string, url: string) =>
            `To update CLI permissions for "${accountName}": \n- ${uiLink('Go to', url)}, deactivate the existing personal access key, and create a new one that includes sandbox sync permissions. \n- Update the CLI config for this account by running ${uiAuthCommandReference()} and entering the new key.\n`,
        },
      },
    },
  },
  errorHandlers: {
    index: {
      errorOccurred: (error: string) => `Error: ${error}`,
      errorContext: (context: string) => `Context: ${context}`,
      errorCause: (cause: string) => `Cause: ${cause}`,
      unknownErrorOccurred: 'An unknown error has occurred.',
      configTimeoutErrorOccurred: (timeout: number, configSetCommand: string) =>
        `This error occurred because a request exceeded the default HTTP timeout of ${timeout}ms. To increase the default HTTP timeout, run ${uiCommandReference(configSetCommand)}.`,
      genericTimeoutErrorOccurred:
        'This error occurred because an HTTP request timed out. Re-running the command may resolve this issue.',
      additionalDebugContext: chalk.bold(
        `For more information, run the command again with the ${uiCommandReference('--debug')} flag.`
      ),
    },
    suppressErrors: {
      platformVersionErrors: {
        header: 'Platform version update required',
        unspecifiedPlatformVersion: (platformVersion: string) =>
          `Projects with an ${chalk.bold(platformVersion)} are no longer supported.`,
        platformVersionRetired: (platformVersion: string) =>
          `Projects with ${chalk.bold(`platformVersion ${platformVersion}`)} are no longer supported.`,
        nonExistentPlatformVersion: (platformVersion: string) =>
          `Projects with ${chalk.bold(`platformVersion ${platformVersion}`)} are not supported.`,
        updateProject:
          'Please update your project to the latest version and try again.',
        docsLink: 'Projects platform versioning (BETA)',
        betaLink: (docsLink: string) => `For more info, see ${docsLink}.`,
      },
      missingScopeError: (request: string, accountName: string) =>
        `Couldn't execute the ${request} because the access key for ${accountName} is missing required scopes. To update scopes, run ${uiAuthCommandReference()}. Then deactivate the existing key and generate a new one that includes the missing scopes.`,
    },
  },
  serverless: {
    verifyAccessKeyAndUserAccess: {
      fetchScopeDataError: (scopeGroup: string) =>
        `Error verifying access of scopeGroup ${scopeGroup}:`,
      portalMissingScope:
        'Your account does not have access to this action. Talk to an account admin to request it.',
      userMissingScope:
        "You don't have access to this action. Ask an account admin to change your permissions in Users & Teams settings.",
      genericMissingScope: `Your access key does not allow this action. Please generate a new access key by running ${uiAuthCommandReference()}.`,
    },
  },
  doctor: {
    runningDiagnostics: 'Running diagnostics...',
    diagnosticsComplete: 'Diagnostics complete',
    accountChecks: {
      active: 'Default account active',
      inactive: "Default account isn't active",
      inactiveSecondary: (command: string) =>
        `Run ${uiCommandReference(command)} to remove inactive accounts from your CLI config`,
      unableToDetermine: 'Unable to determine if the portal is active',
      pak: {
        incomplete:
          'Personal access key is valid, but there are more scopes available to your user that are not included in your key.',
        incompleteSecondary: (link: string) =>
          `To add the available scopes, run ${uiAuthCommandReference()} and re-authenticate your account with a new key that has those scopes. Visit HubSpot to view selected and available scopes for your personal access key. ${link}`,
        invalid: 'Personal access key is invalid',
        invalidSecondary: `To get a new key, run ${uiAuthCommandReference()}, deactivate your access key, and generate a new one. Then use that new key to authenticate your account.`,
        valid: (link: string) => `Personal Access Key is valid. ${link}`,
        viewScopes: 'View selected scopes',
      },
    },
    nodeChecks: {
      unableToDetermine:
        'Unable to determine what version of node is installed',
      minimumNotMet: (nodeVersion: string) =>
        `Minimum Node version is not met. Upgrade to ${nodeVersion} or higher`,
      success: (nodeVersion: string) => `node v${nodeVersion} is installed`,
    },
    npmChecks: {
      notInstalled: 'npm is not installed',
      installed: (npmVersion: string) => `npm v${npmVersion} is installed`,
      unableToDetermine: 'Unable to determine if npm is installed',
    },
    mcpChecks: {
      configured: (clients: string[]) =>
        `HubSpot MCP server configured in ${clients.join(', ')}`,
      notConfigured: (clients: string[]) =>
        `HubSpot MCP server not configured in ${clients.join(', ')}`,
      notConfiguredSecondary: `Run ${uiCommandReference('hs mcp setup')} to connect AI coding tools to HubSpot developer context`,
    },
    hsChecks: {
      notLatest: (hsVersion: string) => `Version ${hsVersion} outdated`,
      notLatestSecondary: (command: string, hsVersion: string) =>
        `Run ${uiCommandReference(command)} to upgrade to the latest version ${hsVersion}`,
      latest: (hsVersion: string) => `HubSpot CLI v${hsVersion} up to date`,
      unableToDetermine: 'Unable to determine if HubSpot CLI is up to date.',
      unableToDetermineSecondary: (link: string) =>
        `Run ${uiCommandReference('hs --version')} to check your installed version; then visit the ${uiLink('npm HubSpot CLI version history', link)} to validate whether you have the latest version`,
    },
    projectDependenciesChecks: {
      missingDependencies: (dir: string) =>
        `missing dependencies in ${chalk.bold(dir)}`,
      missingDependenciesSecondary: (command: string) =>
        `Run ${uiCommandReference(command)} to install all project dependencies locally`,
      unableToDetermine: (dir: string) =>
        `Unable to determine if dependencies are installed ${dir}`,
      success: 'App dependencies are installed and up to date',
    },
    files: {
      invalidJson: (filename: string) =>
        `Invalid JSON in ${chalk.bold(filename)}`,
      validJson: 'JSON files valid',
    },
    port: {
      inUse: (port: number) => `Default port ${port} is in use`,
      inUseSecondary: `Make sure it is available before running ${uiCommandReference('hs project dev')}, or use ${uiCommandReference('--port')} to specify a different port`,
      available: (port: number) =>
        `Default port ${port} available for local development`,
    },
    projectValidation: {
      valid: 'Project configuration and structure is valid',
      configInvalid: 'Project configuration is invalid',
      configMissing: 'Project configuration file not found',
      sourceDirectoryInvalid: 'Project source directory validation failed',
      translationFailed: 'Project validation failed',
      profileValidationFailed: (profileName: string) =>
        `Project validation failed with profile '${profileName}' applied`,
      validationDetails: `Run ${uiCommandReference('hs project validate')} for more details.`,
    },
    diagnosis: {
      cli: {
        header: 'HubSpot CLI install',
      },
      cliConfig: {
        header: 'CLI configuration',
        configFileSubHeader: (filename: string) =>
          `Config File: ${chalk.bold(filename)}`,
        defaultAccountSubHeader: (accountDetails: string) =>
          `Default Account: ${accountDetails}`,
        noConfigFile: 'CLI configuration not found',
        noConfigFileSecondary: (command: string) =>
          `Run ${uiCommandReference(command)} and follow the prompts to create your CLI configuration file and connect it to your HubSpot account`,
        settings: {
          httpUseLocalhost: `The setting ${chalk.bold('httpUseLocalhost')} is enabled`,
          httpUseLocalhostSecondary:
            'This setting causes all CLI requests to route to localhost',
        },
      },
      projectConfig: {
        header: 'Project configuration',
        projectDirSubHeader: (projectDir: string) =>
          `Project dir: ${chalk.bold(projectDir)}`,
        projectNameSubHeader: (projectName: string) =>
          `Project name: ${chalk.bold(projectName)}`,
      },
      defaultAccountOverrideFile: {
        header: 'Default account override file path:',
      },
      counts: {
        errors: (count: number) => `${chalk.bold('Errors:')} ${count}`,
        warnings: (count: number) => `${chalk.bold('Warning:')} ${count}`,
      },
    },
    networkChecks: {
      header: 'Network & API connectivity',
      hubspotApiReachable: 'HubSpot API is reachable',
      hubspotApiUnreachable: 'Unable to connect to HubSpot API',
      hubspotApiUnreachableSecondary:
        'Check your internet connection and firewall settings',
      npmRegistryReachable: 'npm registry is reachable',
      npmRegistryUnreachable: 'Unable to connect to npm registry',
      npmRegistryUnreachableSecondary:
        'Check your internet connection and npm configuration',
    },
    webhookChecks: {
      header: 'Webhook endpoints',
      endpointReachable: (url: string) => `Webhook endpoint reachable: ${url}`,
      endpointUnreachable: (url: string) =>
        `Webhook endpoint unreachable: ${url}`,
      endpointUnreachableSecondary:
        'Verify the URL is correct and the server is running',
      checkType: 'Webhook',
    },
    appRedirectChecks: {
      redirectUrlReachable: (url: string) =>
        `App redirect URL reachable: ${url}`,
      redirectUrlUnreachable: (url: string) =>
        `App redirect URL unreachable: ${url}`,
      redirectUrlUnreachableSecondary:
        'Verify the URL is correct and the server is running',
      checkType: 'App redirect URL',
    },
    defaultAccountOverrideFileChecks: {
      overrideActive: (defaultAccountOverrideFile: string) =>
        `Default account override file is active: ${defaultAccountOverrideFile}`,
      overrideAccountId: (overrideAccountId: number | string) =>
        `Active account ID: ${overrideAccountId}`,
    },
  },
  oauth: {
    missingClientId: 'Error building oauth URL: missing client ID.',
  },
  validation: {
    accountNotFoundInConfig: (userProvidedAccount: string) =>
      `The account "${userProvidedAccount}" could not be found in the config`,
    accountRequired:
      'An account needs to be supplied either via "--account" or through setting a "defaultAccount"',
    userProvidedAccount:
      'Cannot specify an account when environment variables are supplied. Please unset the environment variables or do not use the "--account" flag.',
    accountNotConfigured: (accountId: number) =>
      `The account ${uiAccountDescription(accountId)} has not been configured`,
    invalidAuthType: (
      authType: string,
      accountId: number,
      configPath: string,
      validValues: string
    ) =>
      `Invalid "authType" value "${authType}" for account "${uiAccountDescription(accountId)}" in config file: ${configPath}. Valid values are ${validValues}.`,
    oauth2ConfigMissing: (accountId: number) =>
      `The OAuth2 auth configuration for account ${uiAccountDescription(accountId)} is missing`,
    oauth2ConfigIncorrect: (accountId: number) =>
      `The OAuth2 configuration for account ${uiAccountDescription(accountId)} is incorrect \n Run ${uiCommandReference('hs auth --auth-type=oauth2')} to reauthenticate`,
    oauth2AccessTokenNotFound: (accountId: number) =>
      `The OAuth2 access token could not be found for accountId ${uiAccountDescription(accountId)}`,
    personalAccessKeyMissing: (accountId: number) =>
      `The account "${uiAccountDescription(accountId)}" is configured to use a access key for authentication and is missing a "personalAccessKey" in the configuration file`,
    personalAccessKeyTokenRetrievalFailed: (accountId: number) =>
      `An OAuth2 access token for account "${uiAccountDescription(accountId)} could not be retrieved using the "personalAccessKey" provided`,
    accessTokenMissing: (accountId: number) =>
      `The account "${uiAccountDescription(accountId)}" is configured to use an access token for authentication and is missing an access token`,
    authConfigurationMissing: (accountId: number) =>
      `The accountId ${uiAccountDescription(accountId)} is missing authentication configuration`,
    availableCMSModes: (modes: string) =>
      `Available CMS publish modes are: ${modes}`,
    invalidCmsPublishMode: (cmsPublishMode: string, modesMessage: string) =>
      `The CMS publish mode "${cmsPublishMode}" is invalid. ${modesMessage}`,
    missingCmsPublishMode: (modesMessage: string) =>
      `The CMS publish mode option is missing. ${modesMessage}`,
    pathNotFile: (path: string) => `The path "${path}" is not a path to a file`,
    fileNotJson: (path: string) =>
      `The file "${path}" must be a valid JSON file`,
    fileInvalidJson: (path: string) =>
      `The file "${path}" contains invalid JSON`,
  },
  migrate: {
    componentsToBeMigrated: (components: string) =>
      `${chalk.bold('The following features will be migrated:')} ${components}`,
    componentsThatWillNotBeMigrated: (components: string) =>
      `[NOTE] These features are not yet supported for migration but will be available later: ${components}`,
    legacyCrmCardMigrationDocs: () =>
      `For more information on migrating legacy-crm-card components, follow ${uiLink('these docs', 'https://developers.hubspot.com/docs/apps/developer-platform/build-apps/migrate-an-app/migrate-legacy-crm-cards-to-app-cards')}`,
    unlistedAppOverInstallLimitWarning: (installCount?: number) =>
      `${installCount === undefined ? 'This app has more installs than the limit' : `This app has ${chalk.bold(installCount)} installs, which exceeds the limit`} for unlisted legacy apps migrating to a project (10 accounts for standard developer portals, 100 for solution partner portals).\n\nAfter migration, this app will be subject to HubSpot's standard installation limits:\n - Private distribution (OAuth): 10 allowlisted accounts\n - Marketplace app, before listing: 25 accounts\n - Marketplace app, after listing: unlimited\n\nIf you do not plan to list this app on the HubSpot Marketplace, we recommend that you don't migrate it. Legacy apps have no install limit and can be installed in more accounts until legacy apps are sunset. ${uiLink('Learn more about installation limits', 'https://developers.hubspot.com/docs/apps/developer-platform/build-apps/manage-apps-in-hubspot#installation-limits')}`,
    sharedRefreshTokensWarning:
      'This app uses refresh tokens from more than one user in some accounts. After migrating, every user who authorizes the app in an account will get the same refresh token.',
    sourceContentsMoved: (newLocation: string) =>
      `The contents of your old source directory have been moved to ${newLocation}, move any required files to the new source directory.`,
    projectMigrationWarningTitle: (platformVersion: string) =>
      `Important: Migrating to platformVersion ${platformVersion} is irreversible`,
    projectMigrationWarning: (platformVersion: string) =>
      uiBetaTag(
        `Running the ${uiCommandReference('hs project migrate')} command will permanently upgrade your project to platformVersion ${platformVersion}. This action cannot be undone. To ensure you have access to your original files, they will be copied to a new directory (archive) for safekeeping.\n\nThis command will guide you through the process, prompting you to enter the required fields and will download the new project source code into your project source directory.`
      ),
    exitWithoutMigrating: 'Exiting without migrating',
    success: {
      downloadedProject: (projectName: string, projectDest: string) =>
        `Saved ${projectName} to ${projectDest}`,
      themesMigrationSuccess: (platformVersion: string) =>
        `Successfully migrated project to platformVersion ${chalk.bold(platformVersion)}. Upload your project using ${uiCommandReference('hs project upload')}`,
    },
    errors: {
      project: {
        invalidConfig:
          'The project configuration file is invalid. Please check the config file and try again.',
        doesNotExist: (account: number) =>
          `Project does not exist in ${uiAccountDescription(account)}. Migrations are only supported for existing projects.`,
        themesAlreadyMigrated:
          'This project has already been migrated to the latest platform version.',
        noProjectForThemesMigration:
          'Theme migrations are only supported for projects. Please try again from a project directory.',
        themesAndAppsNotAllowed:
          'Projects containing both themes and apps cannot be migrated together. To migrate, split the project into separate theme-only and app-only projects, then run migrate on each individually.',
        multipleApps:
          'Multiple apps found in project, this is not allowed in 2025.2',
        alreadyExists: (projectName: string) =>
          `A project with name ${projectName} already exists. Please choose another name.`,
        failedToMigrateThemes:
          'Failed to migrate project themes. Please verify that your themes are properly formatted before trying again.',
        failedToUpdateProjectConfig:
          'Failed to update project config file. Please update the platformVersion in the project config file manually.',
      },
      unmigratableReasons: {
        upToDate: 'App is already up to date',
        isPrivateApp: 'Private apps are not currently migratable',
        listedInMarketplace: 'Listed apps are not currently migratable',
        projectConnectedToGitHub: (
          projectName: string | undefined,
          accountId: number
        ) =>
          `The project is linked to a GitHub repository.  ${uiLink('Visit the project settings page to unlink it', getProjectSettingsUrl(projectName!, accountId)!)}`,
        partOfProjectAlready: `This app is part of a project, run ${uiCommandReference('hs project migrate')} from the project directory to migrate it`,
        migrationOnHold: (appId: number) =>
          `Migration is on hold for this app. Contact HubSpot developer support with app ID ${appId}, and we'll unblock it if migrating works for your app`,
        generic: (reasonCode: string) => `Unable to migrate app: ${reasonCode}`,
      },
      noAppsEligible: (accountId: string, reasons: string[]) =>
        `No apps in account ${accountId} are currently migratable${reasons.length ? `\n  - ${reasons.join('\n  - ')}` : ''}`,
      invalidAccountTypeTitle: `${chalk.bold('Developer account not targeted')}`,
      invalidAccountTypeDescription: (useCommand: string) =>
        `Only public apps created in a developer account can be converted to a project component. Select a connected developer account with ${useCommand} or ${uiAuthCommandReference()} and try again.`,
      appWithAppIdNotFound: (appId: number) =>
        `Could not find an app with the id ${appId} `,
      noAppsForProject: (projectName: string) =>
        `No apps associated with project ${projectName}`,
      migrationFailed: 'Migration Failed',
      notUngatedForUnifiedApps: (account: string) =>
        `Your account ${account} isn't enrolled in the required product beta to access this command.`,
    },
    prompt: {
      themesMigration: (count: number) =>
        `Identified ${count} theme${count === 1 ? '' : 's'} to migrate. This will migrate all themes in the project.`,
      chooseApp: 'Which app would you like to migrate?',
      inputName: '[--name] What would you like to name the project?',
      inputDest: '[--dest] Where would you like to save the project?',
      uidForComponent: (componentName: string) =>
        `What UID would you like to use for ${componentName}?`,
      proceed: 'Would you like to proceed?',
      acknowledgeInstallLimits:
        'I understand that after migrating, this app will be limited to the installation limits above unless it is listed on the HubSpot Marketplace. Continue?',
      acknowledgeSharedRefreshTokens:
        'I understand that after migrating, every user who authorizes this app in an account will get the same refresh token. Continue?',
    },
    spinners: {
      checkingForMigratableComponents:
        'Checking project for migratable components...',
      beginningMigration: 'Beginning migration',
      unableToStartMigration: 'Unable to begin migration',
      finishingMigration: 'Wrapping up migration',
      migrationComplete: 'Migration completed',
      migrationFailed: 'Migration failed',
      downloadingProjectContents: 'Downloading migrated project files',
      downloadingProjectContentsComplete: 'Migrated project files downloaded',
      downloadingProjectContentsFailed:
        'Unable to download migrated project files',
      copyingProjectFiles: 'Copying migrated project files',
      copyingProjectFilesComplete: 'Migrated project files copied',
      copyingProjectFilesFailed: 'Unable to copy migrated project files',
    },
  },
  cms: {
    serverlessDevRuntime: {
      installStarted: (targetVersion: string) =>
        `Installing serverless-dev-runtime ${targetVersion}...`,
      installSucceeded: 'serverless-dev-runtime setup complete',
      installFailed: 'Failed to install serverless-dev-runtime',
    },
  },
  theme: {
    cmsDevServerProcess: {
      installStarted: (targetVersion: string) =>
        `Installing cms-dev-server ${targetVersion}...`,
      installSucceeded: 'cms-dev-server setup complete',
      installFailed: 'Failed to install cms-dev-server',
      serverStartError: (error: Error) =>
        `Failed to start dev server: ${error}`,
      serverExit: (code: number) => `Dev server exited with code ${code}`,
      serverKill: (signal: NodeJS.Signals) =>
        `Dev server killed with signal ${signal}`,
    },
  },
};
