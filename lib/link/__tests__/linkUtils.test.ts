import { describe, it, expect, vi, Mock } from 'vitest';
import { ArgumentsCamelCase } from 'yargs';
import { localConfigFileExists } from '@hubspot/local-dev-lib/config';
import {
  getHsSettingsFileIfExists,
  getHsSettingsFilePath,
  writeHsSettingsFile,
} from '@hubspot/local-dev-lib/config/hsSettings';
import { DEFAULT_HS_SETTINGS_PATH } from '@hubspot/local-dev-lib/constants/config';
import { checkAndAddHsFolderToGitignore } from '@hubspot/local-dev-lib/gitignore';
import { uiLogger } from '../../ui/logger.js';
import { commands } from '../../../lang/en.js';
import { CommonArgs } from '../../../types/Yargs.js';
import { debugError } from '../../errorHandlers/index.js';
import { isOutputSuppressed } from '../../hints/hints.js';
import { getIsInProject } from '../../projects/config.js';
import {
  addAccountToLinkedSettings,
  hasDeprecatedConfigConflict,
  isDirectoryLinked,
  LINK_HINTS,
  linkAccountOrLogHint,
  logLinkHintBeforeProjectCommand,
  logLinkHintForNewProject,
  persistLinkedSettings,
  writeLinkedSettings,
} from '../linkUtils.js';

vi.mock('@hubspot/local-dev-lib/config');
vi.mock('@hubspot/local-dev-lib/config/hsSettings');
vi.mock('@hubspot/local-dev-lib/gitignore');
vi.mock('../../errorHandlers/index.js');
vi.mock('../../hints/hints.js');
vi.mock('../../projects/config.js');

const mockedLocalConfigFileExists = localConfigFileExists as Mock;
const mockedGetHsSettingsFileIfExists = getHsSettingsFileIfExists as Mock;
const mockedWriteHsSettingsFile = writeHsSettingsFile as Mock;
const mockedGetHsSettingsFilePath = getHsSettingsFilePath as Mock;
const mockedCheckAndAddHsFolderToGitignore =
  checkAndAddHsFolderToGitignore as Mock;
const mockedIsOutputSuppressed = isOutputSuppressed as Mock;
const mockedGetIsInProject = getIsInProject as Mock;
const originalInitCwd = process.env.INIT_CWD;

function restoreInitCwd(): void {
  if (originalInitCwd === undefined) {
    Reflect.deleteProperty(process.env, 'INIT_CWD');
    return;
  }
  process.env.INIT_CWD = originalInitCwd;
}

describe('lib/link/linkUtils', () => {
  describe('isDirectoryLinked()', () => {
    it('should return false when settings is null', () => {
      expect(isDirectoryLinked(null)).toBe(false);
    });

    it('should return false when accounts array is empty', () => {
      expect(
        isDirectoryLinked({ accounts: [], localDefaultAccount: undefined })
      ).toBe(false);
    });

    it('should return true when accounts exist', () => {
      expect(
        isDirectoryLinked({ accounts: [111], localDefaultAccount: 111 })
      ).toBe(true);
    });
  });

  describe('hasDeprecatedConfigConflict()', () => {
    it('should return true and log error when deprecated config exists', () => {
      mockedLocalConfigFileExists.mockReturnValue(true);

      expect(hasDeprecatedConfigConflict(['account', 'link'])).toBe(true);
      expect(uiLogger.error).toHaveBeenCalledTimes(1);
    });

    it('should return false when no deprecated config exists', () => {
      mockedLocalConfigFileExists.mockReturnValue(false);

      expect(hasDeprecatedConfigConflict(['account', 'link'])).toBe(false);
      expect(uiLogger.error).not.toHaveBeenCalled();
    });
  });

  describe('writeLinkedSettings()', () => {
    it('should return true on successful write', () => {
      mockedWriteHsSettingsFile.mockImplementation(() => {});

      const settings = { accounts: [111], localDefaultAccount: 111 };
      expect(writeLinkedSettings(settings, '.hs/settings.json')).toBe(true);
      expect(mockedWriteHsSettingsFile).toHaveBeenCalledWith(settings);
    });

    it('should return false and log error when write throws', () => {
      mockedWriteHsSettingsFile.mockImplementation(() => {
        throw new Error('disk full');
      });

      const settings = { accounts: [111], localDefaultAccount: 111 };
      expect(writeLinkedSettings(settings, '.hs/settings.json')).toBe(false);
      expect(uiLogger.error).toHaveBeenCalledTimes(1);
    });
  });

  describe('persistLinkedSettings()', () => {
    const settings = { accounts: [111], localDefaultAccount: 111 };
    const settingsPath = '/project/.hs/settings.json';

    beforeEach(() => {
      mockedGetHsSettingsFilePath.mockReturnValue(settingsPath);
      mockedWriteHsSettingsFile.mockImplementation(() => {});
      mockedCheckAndAddHsFolderToGitignore.mockImplementation(() => {});
    });

    it('should write the settings and add the .hs folder to the gitignore', () => {
      expect(persistLinkedSettings(settings, false)).toBe(true);
      expect(mockedWriteHsSettingsFile).toHaveBeenCalledWith(settings);
      expect(mockedCheckAndAddHsFolderToGitignore).toHaveBeenCalledWith(
        settingsPath
      );
    });

    it('should log the created message when the settings file is new', () => {
      persistLinkedSettings(settings, true);

      expect(uiLogger.success).toHaveBeenCalledWith(
        commands.account.subcommands.link.success.created(settingsPath)
      );
    });

    it('should log the saved message when the settings file already exists', () => {
      persistLinkedSettings(settings, false);

      expect(uiLogger.success).toHaveBeenCalledWith(
        commands.account.subcommands.link.shared.savedToSettings(settingsPath)
      );
    });

    it('should fall back to the default settings path when no settings file exists yet', () => {
      mockedGetHsSettingsFilePath.mockReturnValue(null);

      persistLinkedSettings(settings, true);

      expect(mockedCheckAndAddHsFolderToGitignore).toHaveBeenCalledWith(
        DEFAULT_HS_SETTINGS_PATH
      );
    });

    it('should return false and skip the gitignore update when the write fails', () => {
      mockedWriteHsSettingsFile.mockImplementation(() => {
        throw new Error('disk full');
      });

      expect(persistLinkedSettings(settings, false)).toBe(false);
      expect(mockedCheckAndAddHsFolderToGitignore).not.toHaveBeenCalled();
      expect(uiLogger.success).not.toHaveBeenCalled();
    });

    it('should still succeed when updating the gitignore fails', () => {
      mockedCheckAndAddHsFolderToGitignore.mockImplementation(() => {
        throw new Error('no gitignore');
      });

      expect(persistLinkedSettings(settings, false)).toBe(true);
      expect(uiLogger.success).toHaveBeenCalled();
    });
  });

  describe('addAccountToLinkedSettings()', () => {
    beforeEach(() => {
      mockedLocalConfigFileExists.mockReturnValue(false);
      mockedWriteHsSettingsFile.mockImplementation(() => {});
    });

    it('should do nothing when no settings file exists', () => {
      mockedGetHsSettingsFileIfExists.mockReturnValue(null);

      addAccountToLinkedSettings(222);

      expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
    });

    it('should do nothing when settings has no accounts', () => {
      mockedGetHsSettingsFileIfExists.mockReturnValue({
        accounts: [],
        localDefaultAccount: undefined,
      });

      addAccountToLinkedSettings(222);

      expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
    });

    it('should do nothing when account is already linked', () => {
      mockedGetHsSettingsFileIfExists.mockReturnValue({
        accounts: [111, 222],
        localDefaultAccount: 111,
      });

      addAccountToLinkedSettings(222);

      expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
    });

    it('should write updated settings with the new account', () => {
      mockedGetHsSettingsFileIfExists.mockReturnValue({
        accounts: [111],
        localDefaultAccount: 111,
      });

      addAccountToLinkedSettings(222);

      expect(mockedWriteHsSettingsFile).toHaveBeenCalledWith({
        accounts: [111, 222],
        localDefaultAccount: 111,
      });
      expect(uiLogger.info).toHaveBeenCalledTimes(1);
    });

    it('should do nothing when local config exists', () => {
      mockedLocalConfigFileExists.mockReturnValue(true);
      mockedGetHsSettingsFileIfExists.mockReturnValue({
        accounts: [111],
        localDefaultAccount: 111,
      });

      addAccountToLinkedSettings(222);

      expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
    });

    it('should log failure and debug error when write throws', () => {
      mockedGetHsSettingsFileIfExists.mockReturnValue({
        accounts: [111],
        localDefaultAccount: 111,
      });
      mockedWriteHsSettingsFile.mockImplementation(() => {
        throw new Error('disk full');
      });

      addAccountToLinkedSettings(222);

      expect(uiLogger.warn).toHaveBeenCalledTimes(1);
    });
  });

  describe('linkAccountOrLogHint()', () => {
    const NEW_ACCOUNT_ID = 222;
    const LINKED_SETTINGS = { accounts: [111], localDefaultAccount: 111 };

    beforeEach(() => {
      mockedLocalConfigFileExists.mockReturnValue(false);
      mockedGetHsSettingsFileIfExists.mockReturnValue(null);
      mockedGetHsSettingsFilePath.mockReturnValue(null);
      mockedWriteHsSettingsFile.mockImplementation(() => {});
      mockedCheckAndAddHsFolderToGitignore.mockImplementation(() => {});
      mockedIsOutputSuppressed.mockReturnValue(false);
      mockedGetIsInProject.mockReturnValue(true);
    });

    describe('with the after auth hint', () => {
      const hint = LINK_HINTS.AFTER_AUTH;

      it('should log the link hint in an unlinked project directory', () => {
        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, hint });

        expect(uiLogger.hint).toHaveBeenCalledWith(
          commands.account.subcommands.link.promotion.afterAuth
        );
        expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
      });

      it('should not log the hint when the directory is already linked', () => {
        mockedGetHsSettingsFileIfExists.mockReturnValue(LINKED_SETTINGS);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, hint });

        expect(uiLogger.hint).not.toHaveBeenCalled();
      });

      it('should not log the hint outside of a project directory', () => {
        mockedGetIsInProject.mockReturnValue(false);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, hint });

        expect(uiLogger.hint).not.toHaveBeenCalled();
      });

      it('should not log the hint when output is suppressed', () => {
        mockedIsOutputSuppressed.mockReturnValue(true);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, hint });

        expect(uiLogger.hint).not.toHaveBeenCalled();
      });

      it('should not log the hint when a deprecated local config exists', () => {
        mockedLocalConfigFileExists.mockReturnValue(true);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, hint });

        expect(uiLogger.hint).not.toHaveBeenCalled();
      });

      it('should not log the hint when the settings file cannot be read', () => {
        mockedGetHsSettingsFileIfExists.mockImplementation(() => {
          throw new Error('invalid json');
        });

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, hint });

        expect(uiLogger.hint).not.toHaveBeenCalled();
      });

      it('should still log the link hint when link is false', () => {
        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, link: false, hint });

        expect(uiLogger.hint).toHaveBeenCalledWith(
          commands.account.subcommands.link.promotion.afterAuth
        );
        expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
      });

      it('should link an unlinked directory with the account as its default when link is true', () => {
        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, link: true, hint });

        expect(mockedWriteHsSettingsFile).toHaveBeenCalledWith({
          accounts: [NEW_ACCOUNT_ID],
          localDefaultAccount: NEW_ACCOUNT_ID,
        });
        expect(mockedCheckAndAddHsFolderToGitignore).toHaveBeenCalledWith(
          DEFAULT_HS_SETTINGS_PATH
        );
        expect(uiLogger.success).toHaveBeenCalledWith(
          commands.account.subcommands.link.success.created(
            DEFAULT_HS_SETTINGS_PATH
          )
        );
        expect(uiLogger.hint).not.toHaveBeenCalled();
      });

      it('should not report a new settings file when one already exists with no accounts', () => {
        mockedGetHsSettingsFileIfExists.mockReturnValue({
          accounts: [],
          localDefaultAccount: undefined,
        });
        mockedGetHsSettingsFilePath.mockReturnValue(
          '/project/.hs/settings.json'
        );

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, link: true, hint });

        expect(uiLogger.success).toHaveBeenCalledWith(
          commands.account.subcommands.link.shared.savedToSettings(
            '/project/.hs/settings.json'
          )
        );
      });

      it('should add the account to an already linked directory without changing the default when link is true', () => {
        mockedGetHsSettingsFileIfExists.mockReturnValue(LINKED_SETTINGS);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, link: true, hint });

        expect(mockedWriteHsSettingsFile).toHaveBeenCalledWith({
          accounts: [111, NEW_ACCOUNT_ID],
          localDefaultAccount: 111,
        });
        expect(uiLogger.hint).not.toHaveBeenCalled();
      });

      it('should link without a TTY and outside of a project directory when link is true', () => {
        mockedIsOutputSuppressed.mockReturnValue(true);
        mockedGetIsInProject.mockReturnValue(false);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, link: true, hint });

        expect(mockedWriteHsSettingsFile).toHaveBeenCalled();
      });

      it('should warn and not link when a deprecated local config exists and link is true', () => {
        mockedLocalConfigFileExists.mockReturnValue(true);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, link: true, hint });

        expect(uiLogger.warn).toHaveBeenCalledWith(
          commands.account.subcommands.link.promotion.deprecatedConfigNotLinked
        );
        expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
      });

      it('should warn and not link when the settings file cannot be read and link is true', () => {
        mockedGetHsSettingsFileIfExists.mockImplementation(() => {
          throw new Error('invalid json');
        });

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, link: true, hint });

        expect(uiLogger.warn).toHaveBeenCalledWith(
          commands.account.subcommands.link.promotion.couldNotLink
        );
        expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
      });
    });

    describe('with the after create hint', () => {
      const hint = LINK_HINTS.AFTER_CREATE;

      beforeEach(() => {
        mockedGetHsSettingsFileIfExists.mockReturnValue(LINKED_SETTINGS);
      });

      it('should log the link hint in a linked directory, even outside of a project directory', () => {
        mockedGetIsInProject.mockReturnValue(false);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, hint });

        expect(uiLogger.hint).toHaveBeenCalledWith(
          commands.account.subcommands.link.promotion.afterCreate
        );
        expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
      });

      it('should not log the hint when the directory has no linked accounts', () => {
        mockedGetHsSettingsFileIfExists.mockReturnValue(null);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, hint });

        expect(uiLogger.hint).not.toHaveBeenCalled();
      });

      it('should not log the hint when output is suppressed', () => {
        mockedIsOutputSuppressed.mockReturnValue(true);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, hint });

        expect(uiLogger.hint).not.toHaveBeenCalled();
      });

      it('should not log the hint when a deprecated local config exists', () => {
        mockedLocalConfigFileExists.mockReturnValue(true);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, hint });

        expect(uiLogger.hint).not.toHaveBeenCalled();
      });

      it('should still log the link hint when link is false', () => {
        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, link: false, hint });

        expect(uiLogger.hint).toHaveBeenCalledWith(
          commands.account.subcommands.link.promotion.afterCreate
        );
        expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
      });

      it('should add the new account to the linked directory when link is true', () => {
        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, link: true, hint });

        expect(mockedWriteHsSettingsFile).toHaveBeenCalledWith({
          accounts: [111, NEW_ACCOUNT_ID],
          localDefaultAccount: 111,
        });
        expect(uiLogger.hint).not.toHaveBeenCalled();
      });

      it('should link an unlinked directory with the new account as its default when link is true', () => {
        mockedGetHsSettingsFileIfExists.mockReturnValue(null);

        linkAccountOrLogHint({ accountId: NEW_ACCOUNT_ID, link: true, hint });

        expect(mockedWriteHsSettingsFile).toHaveBeenCalledWith({
          accounts: [NEW_ACCOUNT_ID],
          localDefaultAccount: NEW_ACCOUNT_ID,
        });
      });
    });
  });

  describe('logLinkHintBeforeProjectCommand()', () => {
    let args: ArgumentsCamelCase<CommonArgs>;

    beforeEach(() => {
      args = {
        derivedAccountId: 123,
        _: ['project', 'upload'],
        $0: 'hs',
      } as unknown as ArgumentsCamelCase<CommonArgs>;
      mockedLocalConfigFileExists.mockReturnValue(false);
      mockedGetHsSettingsFileIfExists.mockReturnValue(null);
      mockedGetHsSettingsFilePath.mockReturnValue(null);
      mockedWriteHsSettingsFile.mockImplementation(() => {});
      mockedIsOutputSuppressed.mockReturnValue(false);
      mockedGetIsInProject.mockReturnValue(true);
    });

    it('should log the link hint in an unlinked project directory', () => {
      logLinkHintBeforeProjectCommand(args);

      expect(uiLogger.hint).toHaveBeenCalledWith(
        commands.account.subcommands.link.promotion.beforeProjectCommand
      );
    });

    it('should not log the hint when the directory is already linked', () => {
      mockedGetHsSettingsFileIfExists.mockReturnValue({
        accounts: [111],
        localDefaultAccount: 111,
      });

      logLinkHintBeforeProjectCommand(args);

      expect(uiLogger.hint).not.toHaveBeenCalled();
    });

    it('should not log the hint when an account was provided with --account', () => {
      args.userProvidedAccount = '456';

      logLinkHintBeforeProjectCommand(args);

      expect(uiLogger.hint).not.toHaveBeenCalled();
    });

    it('should not log the hint when environment config is used', () => {
      args.useEnv = true;

      logLinkHintBeforeProjectCommand(args);

      expect(uiLogger.hint).not.toHaveBeenCalled();
    });

    it('should not log the hint when a profile was provided', () => {
      args.profile = 'dev';

      logLinkHintBeforeProjectCommand(args);

      expect(uiLogger.hint).not.toHaveBeenCalled();
    });

    it('should not log the hint outside of a project directory', () => {
      mockedGetIsInProject.mockReturnValue(false);

      logLinkHintBeforeProjectCommand(args);

      expect(uiLogger.hint).not.toHaveBeenCalled();
    });

    it('should not log the hint when output is suppressed', () => {
      mockedIsOutputSuppressed.mockReturnValue(true);

      logLinkHintBeforeProjectCommand(args);

      expect(uiLogger.hint).not.toHaveBeenCalled();
    });

    it('should not log the hint when a deprecated local config exists', () => {
      mockedLocalConfigFileExists.mockReturnValue(true);

      logLinkHintBeforeProjectCommand(args);

      expect(uiLogger.hint).not.toHaveBeenCalled();
    });

    it('should never link anything', () => {
      logLinkHintBeforeProjectCommand(args);

      expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
    });
  });

  describe('logLinkHintForNewProject()', () => {
    const PROJECT_DIRECTORY = '/workspace/my-project';
    const ORIGINAL_DIRECTORY = '/workspace';
    let chdirSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      vi.spyOn(process, 'cwd').mockReturnValue(ORIGINAL_DIRECTORY);
      chdirSpy = vi.spyOn(process, 'chdir').mockImplementation(() => {});
      mockedLocalConfigFileExists.mockReturnValue(false);
      mockedGetHsSettingsFileIfExists.mockReturnValue(null);
      mockedGetHsSettingsFilePath.mockReturnValue(null);
      mockedWriteHsSettingsFile.mockImplementation(() => {});
      mockedIsOutputSuppressed.mockReturnValue(false);
    });

    afterEach(() => {
      vi.restoreAllMocks();
      restoreInitCwd();
    });

    it('should log the link hint when the new project directory is unlinked', () => {
      logLinkHintForNewProject(PROJECT_DIRECTORY);

      expect(uiLogger.hint).toHaveBeenCalledWith(
        commands.account.subcommands.link.promotion.afterGetStarted
      );
    });

    it('should check the link state from inside the new project directory and restore the original directory', () => {
      logLinkHintForNewProject(PROJECT_DIRECTORY);

      expect(chdirSpy).toHaveBeenNthCalledWith(1, PROJECT_DIRECTORY);
      expect(chdirSpy).toHaveBeenNthCalledWith(2, ORIGINAL_DIRECTORY);
      expect(chdirSpy).toHaveBeenCalledTimes(2);
    });

    it('should point INIT_CWD at the project directory during the check and restore it afterwards', () => {
      process.env.INIT_CWD = ORIGINAL_DIRECTORY;
      let initCwdDuringCheck: string | undefined;
      mockedGetHsSettingsFileIfExists.mockImplementation(() => {
        initCwdDuringCheck = process.env.INIT_CWD;
        return null;
      });

      logLinkHintForNewProject(PROJECT_DIRECTORY);

      expect(initCwdDuringCheck).toBe(PROJECT_DIRECTORY);
      expect(process.env.INIT_CWD).toBe(ORIGINAL_DIRECTORY);
    });

    it('should leave INIT_CWD unset when it was not set before', () => {
      Reflect.deleteProperty(process.env, 'INIT_CWD');

      logLinkHintForNewProject(PROJECT_DIRECTORY);

      expect(process.env.INIT_CWD).toBeUndefined();
    });

    it('should not log the hint when the new project directory is already linked', () => {
      mockedGetHsSettingsFileIfExists.mockReturnValue({
        accounts: [111],
        localDefaultAccount: 111,
      });

      logLinkHintForNewProject(PROJECT_DIRECTORY);

      expect(uiLogger.hint).not.toHaveBeenCalled();
    });

    it('should not log the hint or change directory when output is suppressed', () => {
      mockedIsOutputSuppressed.mockReturnValue(true);

      logLinkHintForNewProject(PROJECT_DIRECTORY);

      expect(uiLogger.hint).not.toHaveBeenCalled();
      expect(chdirSpy).not.toHaveBeenCalled();
    });

    it('should not log the hint when a deprecated local config exists', () => {
      mockedLocalConfigFileExists.mockReturnValue(true);

      logLinkHintForNewProject(PROJECT_DIRECTORY);

      expect(uiLogger.hint).not.toHaveBeenCalled();
    });

    it('should not throw or log the hint when changing into the project directory fails', () => {
      const error = new Error('ENOENT: no such file or directory');
      chdirSpy.mockImplementation(() => {
        throw error;
      });

      expect(() => logLinkHintForNewProject(PROJECT_DIRECTORY)).not.toThrow();

      expect(debugError).toHaveBeenCalledWith(error);
      expect(uiLogger.hint).not.toHaveBeenCalled();
    });

    it('should never link anything', () => {
      logLinkHintForNewProject(PROJECT_DIRECTORY);

      expect(mockedWriteHsSettingsFile).not.toHaveBeenCalled();
    });
  });
});
