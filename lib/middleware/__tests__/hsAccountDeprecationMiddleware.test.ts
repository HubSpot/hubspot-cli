import { Arguments } from 'yargs';
import {
  getConfigFilePath,
  getGlobalConfigFilePath,
  globalConfigFileExists,
} from '@hubspot/local-dev-lib/config';
import { getDefaultAccountOverrideFilePath } from '@hubspot/local-dev-lib/config/defaultAccountOverride';
import { getHsSettingsFileIfExists } from '@hubspot/local-dev-lib/config/hsSettings';
import { ENVIRONMENT_VARIABLES } from '@hubspot/local-dev-lib/constants/config';
import { lib } from '../../../lang/en.js';
import { uiLogger } from '../../ui/logger.js';
import { isOutputSuppressed } from '../../hints/hints.js';
import { checkHsAccountDeprecationWarning } from '../hsAccountDeprecationMiddleware.js';

vi.mock('@hubspot/local-dev-lib/config');
vi.mock('@hubspot/local-dev-lib/config/defaultAccountOverride');
vi.mock('@hubspot/local-dev-lib/config/hsSettings');
vi.mock('../../hints/hints.js');

const mockedGetConfigFilePath = vi.mocked(getConfigFilePath);
const mockedGetGlobalConfigFilePath = vi.mocked(getGlobalConfigFilePath);
const mockedGlobalConfigFileExists = vi.mocked(globalConfigFileExists);
const mockedGetDefaultAccountOverrideFilePath = vi.mocked(
  getDefaultAccountOverrideFilePath
);
const mockedGetHsSettingsFileIfExists = vi.mocked(getHsSettingsFileIfExists);
const mockedIsOutputSuppressed = vi.mocked(isOutputSuppressed);

const GLOBAL_CONFIG_PATH = '/home/user/.hscli/config.yml';
const OVERRIDE_FILE_PATH = '/projects/my-project/.hsaccount';

type MiddlewareArgs = Arguments<{ account?: string; help?: boolean }>;

function buildArgv(
  commandParts: (string | number)[],
  overrides: Partial<MiddlewareArgs> = {}
): MiddlewareArgs {
  return { _: commandParts, $0: 'hs', ...overrides };
}

describe('lib/middleware/hsAccountDeprecationMiddleware', () => {
  describe('checkHsAccountDeprecationWarning()', () => {
    beforeEach(() => {
      mockedIsOutputSuppressed.mockReturnValue(false);
      mockedGlobalConfigFileExists.mockReturnValue(true);
      mockedGetConfigFilePath.mockReturnValue(GLOBAL_CONFIG_PATH);
      mockedGetGlobalConfigFilePath.mockReturnValue(GLOBAL_CONFIG_PATH);
      mockedGetDefaultAccountOverrideFilePath.mockReturnValue(
        OVERRIDE_FILE_PATH
      );
      mockedGetHsSettingsFileIfExists.mockReturnValue(null);
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('should warn when .hsaccount is resolving the default account', () => {
      checkHsAccountDeprecationWarning(buildArgv(['project', 'upload']));

      expect(uiLogger.warn).toHaveBeenCalledWith(
        lib.middleware.hsAccountDeprecation.warning
      );
    });

    it('should point to hs account link in the warning', () => {
      expect(lib.middleware.hsAccountDeprecation.warning).toContain(
        'hs account link'
      );
      expect(lib.middleware.hsAccountDeprecation.warning).toContain(
        '.hsaccount is deprecated'
      );
    });

    it('should warn for account subcommands that have no deprecation messaging of their own', () => {
      checkHsAccountDeprecationWarning(buildArgv(['account', 'list']));

      expect(uiLogger.warn).toHaveBeenCalledWith(
        lib.middleware.hsAccountDeprecation.warning
      );
    });

    it('should not warn when output is suppressed', () => {
      mockedIsOutputSuppressed.mockReturnValue(true);

      checkHsAccountDeprecationWarning(buildArgv(['project', 'upload']));

      expect(uiLogger.warn).not.toHaveBeenCalled();
      expect(mockedGetDefaultAccountOverrideFilePath).not.toHaveBeenCalled();
    });

    it('should not warn when there is no .hsaccount file', () => {
      mockedGetDefaultAccountOverrideFilePath.mockReturnValue(null);

      checkHsAccountDeprecationWarning(buildArgv(['project', 'upload']));

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn when .hs/settings.json sets a local default account', () => {
      mockedGetHsSettingsFileIfExists.mockReturnValue({
        accounts: [123456],
        localDefaultAccount: 123456,
      });

      checkHsAccountDeprecationWarning(buildArgv(['project', 'upload']));

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should warn when .hs/settings.json exists without a local default account', () => {
      mockedGetHsSettingsFileIfExists.mockReturnValue({
        accounts: [123456],
        localDefaultAccount: undefined,
      });

      checkHsAccountDeprecationWarning(buildArgv(['project', 'upload']));

      expect(uiLogger.warn).toHaveBeenCalledWith(
        lib.middleware.hsAccountDeprecation.warning
      );
    });

    it('should not warn when the global config file does not exist', () => {
      mockedGlobalConfigFileExists.mockReturnValue(false);

      checkHsAccountDeprecationWarning(buildArgv(['project', 'upload']));

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn when a local config file is in use instead of the global config', () => {
      mockedGetConfigFilePath.mockReturnValue(
        '/projects/my-project/hubspot.config.yml'
      );

      checkHsAccountDeprecationWarning(buildArgv(['project', 'upload']));

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn when the account is passed with --account', () => {
      checkHsAccountDeprecationWarning(
        buildArgv(['project', 'upload'], { account: '123456' })
      );

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn when using the environment config with an account ID from the environment', () => {
      vi.stubEnv(ENVIRONMENT_VARIABLES.USE_ENVIRONMENT_HUBSPOT_CONFIG, 'true');
      vi.stubEnv(ENVIRONMENT_VARIABLES.HUBSPOT_ACCOUNT_ID, '123456');

      checkHsAccountDeprecationWarning(buildArgv(['project', 'upload']));

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn when using the environment config without an account ID from the environment', () => {
      vi.stubEnv(ENVIRONMENT_VARIABLES.USE_ENVIRONMENT_HUBSPOT_CONFIG, 'true');

      checkHsAccountDeprecationWarning(buildArgv(['project', 'upload']));

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should warn when the environment config variable is not set to true', () => {
      vi.stubEnv(ENVIRONMENT_VARIABLES.USE_ENVIRONMENT_HUBSPOT_CONFIG, 'false');

      checkHsAccountDeprecationWarning(buildArgv(['project', 'upload']));

      expect(uiLogger.warn).toHaveBeenCalledWith(
        lib.middleware.hsAccountDeprecation.warning
      );
    });

    it('should not warn when no command is provided', () => {
      checkHsAccountDeprecationWarning(buildArgv([]));

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn when help is requested', () => {
      checkHsAccountDeprecationWarning(
        buildArgv(['project', 'upload'], { help: true })
      );

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn for commands that do not load the config', () => {
      checkHsAccountDeprecationWarning(buildArgv(['init']));

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn for hs account create-override', () => {
      checkHsAccountDeprecationWarning(
        buildArgv(['account', 'create-override'])
      );

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn for hs account remove-override', () => {
      checkHsAccountDeprecationWarning(
        buildArgv(['account', 'remove-override'])
      );

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn for hs account use', () => {
      checkHsAccountDeprecationWarning(buildArgv(['account', 'use']));

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn for hs account link', () => {
      checkHsAccountDeprecationWarning(buildArgv(['account', 'link']));

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not warn for the accounts alias of commands with their own messaging', () => {
      checkHsAccountDeprecationWarning(buildArgv(['accounts', 'use']));

      expect(uiLogger.warn).not.toHaveBeenCalled();
    });

    it('should not throw or warn when resolving the config path fails', () => {
      mockedGetConfigFilePath.mockImplementation(() => {
        throw new Error('Config path does not exist');
      });

      expect(() =>
        checkHsAccountDeprecationWarning(buildArgv(['project', 'upload']))
      ).not.toThrow();
      expect(uiLogger.warn).not.toHaveBeenCalled();
    });
  });
});
