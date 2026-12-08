import yargs, { Argv } from 'yargs';
import * as configLib from '@hubspot/local-dev-lib/config';
import { addConfigOptions, addTestingOptions } from '../../lib/commonOpts.js';
import { commands } from '../../lang/en.js';
import { promptUser } from '../../lib/prompts/promptUtils.js';
import { setAsDefaultAccountPrompt } from '../../lib/prompts/setAsDefaultAccountPrompt.js';
import { authenticateWithOauth } from '../../lib/oauth.js';
import authCommand from '../auth.js';

vi.mock('../../lib/commonOpts');
vi.mock('@hubspot/local-dev-lib/config');
vi.mock('../../lib/usageTracking.js');
vi.mock('../../lib/prompts/promptUtils.js');
vi.mock('../../lib/prompts/setAsDefaultAccountPrompt.js');
vi.mock('../../lib/oauth.js');
vi.mock('../../lib/errorHandlers/index.js');

const optionsSpy = vi
  .spyOn(mockYargs, 'options')
  .mockReturnValue(yargs as Argv);
const mockedGlobalConfigFileExists = vi.mocked(
  configLib.globalConfigFileExists
);
const mockedGetConfigAccountIfExists = vi.mocked(
  configLib.getConfigAccountIfExists
);
const mockedPromptUser = vi.mocked(promptUser);
const mockedSetAsDefaultAccountPrompt = vi.mocked(setAsDefaultAccountPrompt);
const mockedAuthenticateWithOauth = vi.mocked(authenticateWithOauth);
const processExitSpy = vi.spyOn(process, 'exit');

describe('commands/auth', () => {
  beforeEach(() => {
    // @ts-expect-error Mock implementation
    processExitSpy.mockImplementation(() => {});
    mockedGlobalConfigFileExists.mockReturnValue(false);
  });

  describe('command', () => {
    it('should have the correct command structure', () => {
      expect(authCommand.command).toEqual('auth');
    });
  });

  describe('describe', () => {
    it('should provide a description', () => {
      expect(authCommand.describe).toBeDefined();
    });

    it('should mark the description as deprecated', () => {
      expect(authCommand.describe).toContain('[DEPRECATED]');
    });
  });

  describe('handler', () => {
    it('should log a deprecation warning when the handler runs', async () => {
      await authCommand.handler({
        _: ['auth'],
        authType: 'unsupported',
        disableTracking: false,
        exit: vi.fn(),
      } as unknown as Parameters<typeof authCommand.handler>[0]);

      expect(mockUiLogger.log).toHaveBeenCalledWith(
        expect.stringContaining(commands.auth.logs.deprecated)
      );
    });

    it('should not log a deprecation warning when global config exists', async () => {
      mockedGlobalConfigFileExists.mockReturnValue(true);

      await authCommand.handler({
        _: ['auth'],
        authType: 'unsupported',
        disableTracking: false,
        exit: vi.fn(),
      } as unknown as Parameters<typeof authCommand.handler>[0]);

      expect(mockUiLogger.log).not.toHaveBeenCalledWith(
        expect.stringContaining(commands.auth.logs.deprecated)
      );
      expect(mockUiLogger.error).toHaveBeenCalled();
    });
  });

  describe('handler with oauth2', () => {
    const oauthArgs = {
      _: ['auth'],
      authType: 'oauth2',
      config: '/path/to/hubspot.config.yml',
      disableTracking: true,
      exit: vi.fn(),
    } as unknown as Parameters<typeof authCommand.handler>[0];

    beforeEach(() => {
      mockedPromptUser.mockResolvedValue({
        name: 'oauth-account',
        accountId: 123456,
        clientId: 'client-id',
        clientSecret: 'client-secret',
        scopes: ['content'],
      });
      mockedAuthenticateWithOauth.mockResolvedValue(undefined);
      mockedSetAsDefaultAccountPrompt.mockResolvedValue(true);
      mockedGetConfigAccountIfExists.mockReturnValue(undefined);
    });

    it('should keep the sensitive flag of an account that is already in the config', async () => {
      mockedGetConfigAccountIfExists.mockReturnValue({
        accountId: 123456,
        sensitive: true,
      } as ReturnType<typeof configLib.getConfigAccountIfExists>);

      await authCommand.handler(oauthArgs);

      expect(mockedAuthenticateWithOauth).toHaveBeenCalledWith(
        expect.objectContaining({ accountId: 123456, sensitive: true })
      );
    });

    it('should not flag an account that is not sensitive', async () => {
      await authCommand.handler(oauthArgs);

      expect(mockedAuthenticateWithOauth).toHaveBeenCalledWith(
        expect.objectContaining({ accountId: 123456, sensitive: undefined })
      );
    });

    it('should authenticate without the flag when the config cannot be read', async () => {
      mockedGetConfigAccountIfExists.mockImplementation(() => {
        throw new Error('No config');
      });

      await authCommand.handler(oauthArgs);

      expect(mockedAuthenticateWithOauth).toHaveBeenCalledWith(
        expect.objectContaining({ accountId: 123456, sensitive: undefined })
      );
    });
  });

  describe('builder', () => {
    it('should support the correct options', () => {
      authCommand.builder(yargs as Argv);

      expect(optionsSpy).toHaveBeenCalledTimes(1);
      expect(optionsSpy).toHaveBeenCalledWith({
        'auth-type': expect.objectContaining({
          type: 'string',
          choices: ['personalaccesskey', 'oauth2'],
          default: 'personalaccesskey',
        }),
        account: expect.objectContaining({ type: 'string' }),
        'personal-access-key': expect.objectContaining({ type: 'string' }),
        'disable-tracking': expect.objectContaining({
          type: 'boolean',
          hidden: true,
          default: false,
        }),
      });

      expect(addConfigOptions).toHaveBeenCalledTimes(1);
      expect(addConfigOptions).toHaveBeenCalledWith(yargs);

      expect(addTestingOptions).toHaveBeenCalledTimes(1);
      expect(addTestingOptions).toHaveBeenCalledWith(yargs);
    });
  });
});
