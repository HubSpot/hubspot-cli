import { Mocked } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getConfigAccountIfExists } from '@hubspot/local-dev-lib/config';
import {
  chooseAccountWhenDefaultIsSensitive,
  refuseSensitiveTargets,
  rejectAccountForProfileProject,
} from '../sensitiveAccountGuard.js';
import { mcpFeedbackRequest } from '../../../utils/feedbackTracking.js';
import { McpLogger } from '../../../utils/logger.js';
import { MCP_ELICITATION_TIMEOUT } from '../../../../lib/constants.js';
import {
  MOCK_PRODUCTION_TARGET,
  MOCK_SANDBOX_TARGET,
  getMockConfigAccount,
  getMockSensitiveConfigAccount,
} from '../../../../lib/testUtils.js';

vi.mock('../../../utils/feedbackTracking');
vi.mock('../../../utils/logger.js');
vi.mock('@hubspot/local-dev-lib/config');

const baseOptions = {
  action: 'Deploy build #7',
  toolName: 'deploy-project',
  targets: {
    candidates: [MOCK_PRODUCTION_TARGET],
    recommended: MOCK_PRODUCTION_TARGET,
  },
};

describe('mcp-server/tools/project/sensitiveAccountGuard', () => {
  let mockLogger: Mocked<McpLogger>;

  beforeEach(() => {
    mockLogger = { error: vi.fn() } as unknown as Mocked<McpLogger>;
    vi.mocked(mcpFeedbackRequest).mockResolvedValue('');
    vi.mocked(getConfigAccountIfExists).mockImplementation(
      getMockSensitiveConfigAccount
    );
  });

  describe('refuseSensitiveTargets()', () => {
    it('should return nothing when the target account is not sensitive', async () => {
      vi.mocked(getConfigAccountIfExists).mockImplementation(
        getMockConfigAccount
      );

      const result = await refuseSensitiveTargets(mockLogger, baseOptions);

      expect(result).toBeUndefined();
      expect(mockLogger.error).not.toHaveBeenCalled();
    });

    it('should return nothing when the account is not in the config', async () => {
      const result = await refuseSensitiveTargets(mockLogger, {
        ...baseOptions,
        targets: {
          candidates: [MOCK_SANDBOX_TARGET],
          recommended: MOCK_SANDBOX_TARGET,
        },
      });

      expect(result).toBeUndefined();
    });

    it('should return an error response naming the sensitive account', async () => {
      const result = await refuseSensitiveTargets(mockLogger, baseOptions);

      expect(result).toEqual({
        content: [
          {
            type: 'text',
            text: expect.stringContaining(
              'Deploy build #7 targets sensitive account Prod Portal [standard] (111), so deploy-project did not run.'
            ),
          },
        ],
        isError: true,
      });
    });

    it('should log the refusal with the tool name', async () => {
      await refuseSensitiveTargets(mockLogger, baseOptions);

      expect(mockLogger.error).toHaveBeenCalledWith(
        'deploy-project',
        expect.stringContaining('sensitive account')
      );
    });

    it('should not offer a flag or confirmation that skips the refusal', async () => {
      const result = await refuseSensitiveTargets(mockLogger, baseOptions);

      expect(result?.content[0].text).not.toContain('confirmProductionAccount');
      expect(result?.content[0].text).toContain(
        'Do not call deploy-project again'
      );
    });

    it('should only check the recommended account when there is one', async () => {
      const result = await refuseSensitiveTargets(mockLogger, {
        ...baseOptions,
        targets: {
          candidates: [MOCK_PRODUCTION_TARGET, MOCK_SANDBOX_TARGET],
          recommended: MOCK_SANDBOX_TARGET,
        },
      });

      expect(result).toBeUndefined();
    });

    it('should return nothing when there is no recommended account, even if a candidate is sensitive', async () => {
      const result = await refuseSensitiveTargets(mockLogger, {
        ...baseOptions,
        targets: {
          candidates: [MOCK_SANDBOX_TARGET, MOCK_PRODUCTION_TARGET],
        },
      });

      expect(result).toBeUndefined();
      expect(mockLogger.error).not.toHaveBeenCalled();
    });
  });

  describe('rejectAccountForProfileProject()', () => {
    it('should return an error that tells the model to pass a profile instead', async () => {
      const result = await rejectAccountForProfileProject(mockLogger, {
        toolName: 'upload-project',
        canSelectProfile: true,
      });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain(
        'upload-project did not run. This project uses profiles'
      );
      expect(result.content[0].text).toContain('profile argument');
    });

    it('should tell the model to ask the user to use --profile when the tool cannot choose a profile', async () => {
      const result = await rejectAccountForProfileProject(mockLogger, {
        toolName: 'deploy-project',
        canSelectProfile: false,
      });

      expect(result.content[0].text).toContain('with --profile');
      expect(result.content[0].text).not.toContain('profile argument');
    });

    it('should log the rejection with the tool name', async () => {
      await rejectAccountForProfileProject(mockLogger, {
        toolName: 'upload-project',
        canSelectProfile: true,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'upload-project',
        expect.stringContaining('uses profiles')
      );
    });
  });

  describe('chooseAccountWhenDefaultIsSensitive()', () => {
    const otherSandbox = {
      ...MOCK_SANDBOX_TARGET,
      accountId: 333,
      accountName: 'Other Sandbox',
    };
    const skippedTargets = {
      candidates: [MOCK_PRODUCTION_TARGET, MOCK_SANDBOX_TARGET, otherSandbox],
      skippedSensitive: MOCK_PRODUCTION_TARGET,
    };
    const chooseOptions = {
      action: 'Upload my-project',
      toolName: 'upload-project',
      targets: skippedTargets,
    };
    let mockMcpServer: Mocked<McpServer>;

    beforeEach(() => {
      mockMcpServer = {
        server: {
          getClientCapabilities: vi.fn().mockReturnValue({
            elicitation: { form: {} },
          }),
          elicitInput: vi.fn().mockResolvedValue({
            action: 'accept',
            content: { account: '222' },
          }),
        },
      } as unknown as Mocked<McpServer>;
    });

    it('should return the targets unchanged when no sensitive account was skipped', async () => {
      const targets = {
        candidates: [MOCK_SANDBOX_TARGET],
        recommended: MOCK_SANDBOX_TARGET,
      };

      const result = await chooseAccountWhenDefaultIsSensitive(
        mockMcpServer,
        mockLogger,
        { ...chooseOptions, targets }
      );

      expect(result).toEqual({ targets });
      expect(mockMcpServer.server.elicitInput).not.toHaveBeenCalled();
    });

    it('should ask the user to pick from the accounts that are not sensitive', async () => {
      await chooseAccountWhenDefaultIsSensitive(
        mockMcpServer,
        mockLogger,
        chooseOptions
      );

      expect(mockMcpServer.server.elicitInput).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining(
            'Upload my-project would use sensitive account Prod Portal [standard] (111)'
          ),
          requestedSchema: expect.objectContaining({
            properties: {
              account: expect.objectContaining({ enum: ['222', '333'] }),
            },
          }),
        }),
        { timeout: MCP_ELICITATION_TIMEOUT }
      );
    });

    it('should recommend the account the user picked', async () => {
      const result = await chooseAccountWhenDefaultIsSensitive(
        mockMcpServer,
        mockLogger,
        chooseOptions
      );

      expect(result).toEqual({
        targets: {
          candidates: skippedTargets.candidates,
          recommended: MOCK_SANDBOX_TARGET,
        },
      });
    });

    it('should ask even when only one other account exists', async () => {
      await chooseAccountWhenDefaultIsSensitive(mockMcpServer, mockLogger, {
        ...chooseOptions,
        targets: {
          candidates: [MOCK_PRODUCTION_TARGET, MOCK_SANDBOX_TARGET],
          skippedSensitive: MOCK_PRODUCTION_TARGET,
        },
      });

      expect(mockMcpServer.server.elicitInput).toHaveBeenCalledTimes(1);
    });

    it('should refuse without asking when every account is sensitive', async () => {
      const result = await chooseAccountWhenDefaultIsSensitive(
        mockMcpServer,
        mockLogger,
        {
          ...chooseOptions,
          targets: {
            candidates: [MOCK_PRODUCTION_TARGET],
            skippedSensitive: MOCK_PRODUCTION_TARGET,
          },
        }
      );

      expect(mockMcpServer.server.elicitInput).not.toHaveBeenCalled();
      expect(result).toEqual({
        response: expect.objectContaining({
          isError: true,
          content: [
            {
              type: 'text',
              text: expect.stringContaining(
                'targets sensitive account Prod Portal [standard] (111), so upload-project did not run'
              ),
            },
          ],
        }),
      });
    });

    it('should not run when the user cancels the account choice', async () => {
      vi.mocked(mockMcpServer.server.elicitInput).mockResolvedValue({
        action: 'cancel',
      });

      const result = await chooseAccountWhenDefaultIsSensitive(
        mockMcpServer,
        mockLogger,
        chooseOptions
      );

      expect(result).toEqual({
        response: expect.objectContaining({
          isError: true,
          content: [
            {
              type: 'text',
              text: expect.stringContaining(
                'The user did not choose another account instead of sensitive account Prod Portal [standard] (111), so upload-project did not run'
              ),
            },
          ],
        }),
      });
      expect(mockLogger.error).toHaveBeenCalledWith(
        'upload-project',
        expect.stringContaining('did not choose another account')
      );
    });

    it('should ask the model to pass the account argument when the client cannot elicit', async () => {
      vi.mocked(mockMcpServer.server.getClientCapabilities).mockReturnValue({});

      const result = await chooseAccountWhenDefaultIsSensitive(
        mockMcpServer,
        mockLogger,
        chooseOptions
      );

      expect(mockMcpServer.server.elicitInput).not.toHaveBeenCalled();
      expect(result).toEqual({
        response: expect.objectContaining({
          isError: true,
          content: [
            {
              type: 'text',
              text: expect.stringContaining(
                'call upload-project again with the account argument set to the ID of one of these'
              ),
            },
          ],
        }),
      });
    });

    it('should not offer the sensitive account as a choice when the client cannot elicit', async () => {
      vi.mocked(mockMcpServer.server.getClientCapabilities).mockReturnValue({});

      const result = await chooseAccountWhenDefaultIsSensitive(
        mockMcpServer,
        mockLogger,
        chooseOptions
      );

      expect(JSON.stringify(result)).toContain('(account: 222)');
      expect(JSON.stringify(result)).toContain('(account: 333)');
      expect(JSON.stringify(result)).not.toContain('(account: 111)');
    });
  });
});
