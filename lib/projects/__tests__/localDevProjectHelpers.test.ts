import path from 'path';
import fs from 'fs-extra';
import os from 'os';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Mock } from 'vitest';
import {
  downloadProject,
  fetchProjectBuilds,
} from '@hubspot/local-dev-lib/api/projects';
import { extractZipArchive } from '@hubspot/local-dev-lib/archive';
import { BUILD_STATUS } from '@hubspot/local-dev-lib/enums/build';
import { Project } from '@hubspot/local-dev-lib/types/Project';
import { isDeepEqual } from '@hubspot/local-dev-lib/isDeepEqual';
import {
  translate,
  type IntermediateRepresentationNodeLocalDev,
} from '@hubspot/project-parsing-lib/translate';
import {
  type LocallyChangedComponents,
  type ProjectConfig,
} from '../../../types/Projects.js';
import {
  compareLocalProjectToDeployed,
  getBuildToCompare,
  getLocallyChangedComponents,
} from '../localDev/helpers/project.js';
import SpinniesManager from '../../ui/SpinniesManager.js';
import { uiAccountDescription } from '../../ui/index.js';
import { EXIT_CODES } from '../../enums/exitCodes.js';
import { lib } from '../../../lang/en.js';

const emptyChanged: LocallyChangedComponents = {
  added: [],
  updated: [],
  removed: [],
};

// Mock all external dependencies
vi.mock('@hubspot/local-dev-lib/api/projects');
vi.mock('@hubspot/local-dev-lib/archive');
vi.mock('@hubspot/project-parsing-lib/translate');
vi.mock('@hubspot/local-dev-lib/isDeepEqual');
vi.mock('fs-extra');
vi.mock('../../utils/isDeepEqual.js');
vi.mock('../../ui/SpinniesManager.js');
vi.mock('@hubspot/local-dev-lib/config', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@hubspot/local-dev-lib/config')>();
  return {
    ...actual,
    getConfigAccountIfExists: vi.fn().mockReturnValue(undefined),
  };
});

describe('getLocallyChangedComponents', () => {
  const mockProjectName = 'test-project';
  const mockAccountId = 123456;
  const mockBuildId = 789;
  const mockProjectConfig: ProjectConfig = {
    name: mockProjectName,
    srcDir: 'src',
    platformVersion: '1.0.0',
  };

  const mockLocalNode: IntermediateRepresentationNodeLocalDev = {
    uid: 'component1',
    componentType: 'APP',
    localDev: {
      componentRoot: '/local/path',
      componentConfigPath: '/local/path/config.json',
      configUpdatedSinceLastUpload: false,
      removed: false,
      parsingErrors: [],
    },
    componentDeps: {},
    metaFilePath: 'app-hsmeta.json',
    config: { name: 'Component 1' },
    files: [],
  };

  const mockLocalProjectNodes = {
    component1: mockLocalNode,
  };

  const mockTempDir = '/tmp/test-temp-dir';
  const mockZippedProject = Buffer.from('fake-zip-data');

  beforeEach(() => {
    (fs.mkdtemp as unknown as Mock).mockResolvedValue(mockTempDir);
    (fs.pathExists as Mock).mockResolvedValue(true);
    (fs.readJson as Mock).mockResolvedValue({
      srcDir: 'src',
      platformVersion: '1.0.0',
    });
    (fs.remove as Mock).mockResolvedValue(undefined);
    vi.spyOn(os, 'tmpdir').mockReturnValue('/tmp');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('when projects are identical', () => {
    it('should return empty changed components for identical projects', async () => {
      (downloadProject as Mock).mockResolvedValue({ data: mockZippedProject });
      (extractZipArchive as Mock).mockResolvedValue(undefined);
      (translate as Mock).mockResolvedValue({
        intermediateRepresentation: {
          intermediateNodesIndexedByUid: mockLocalProjectNodes,
          profileData: undefined,
        },
        skippedHsMetaFiles: [],
      });
      (isDeepEqual as Mock).mockReturnValue(true);

      const result = await getLocallyChangedComponents(
        mockProjectConfig,
        mockAccountId,
        mockBuildId,
        mockLocalProjectNodes
      );

      expect(result).toEqual(emptyChanged);
      expect(isDeepEqual).toHaveBeenCalledWith(mockLocalNode, mockLocalNode, [
        'localDev',
        'componentDeps',
      ]);
      expect(fs.remove).toHaveBeenCalledWith(mockTempDir);
    });
  });

  describe('when projects are different', () => {
    it('should return added path for a node only present locally', async () => {
      (downloadProject as Mock).mockResolvedValue({ data: mockZippedProject });
      (extractZipArchive as Mock).mockResolvedValue(undefined);
      (translate as Mock).mockResolvedValue({
        intermediateRepresentation: {
          intermediateNodesIndexedByUid: {},
          profileData: undefined,
        },
        skippedHsMetaFiles: [],
      });

      const result = await getLocallyChangedComponents(
        mockProjectConfig,
        mockAccountId,
        mockBuildId,
        mockLocalProjectNodes
      );

      expect(result).toEqual({
        added: [
          path.join(mockProjectConfig.srcDir, mockLocalNode.metaFilePath),
        ],
        updated: [],
        removed: [],
      });
    });

    it('should return removed path for a node only present in deployed', async () => {
      (downloadProject as Mock).mockResolvedValue({ data: mockZippedProject });
      (extractZipArchive as Mock).mockResolvedValue(undefined);
      (translate as Mock).mockResolvedValue({
        intermediateRepresentation: {
          intermediateNodesIndexedByUid: mockLocalProjectNodes,
          profileData: undefined,
        },
        skippedHsMetaFiles: [],
      });

      const result = await getLocallyChangedComponents(
        mockProjectConfig,
        mockAccountId,
        mockBuildId,
        {}
      );

      expect(result).toEqual({
        added: [],
        updated: [],
        removed: [
          path.join(mockProjectConfig.srcDir, mockLocalNode.metaFilePath),
        ],
      });
    });

    it('should return updated path for a node that differs', async () => {
      const deployedNode = { ...mockLocalNode, config: { name: 'Changed' } };
      (downloadProject as Mock).mockResolvedValue({ data: mockZippedProject });
      (extractZipArchive as Mock).mockResolvedValue(undefined);
      (translate as Mock).mockResolvedValue({
        intermediateRepresentation: {
          intermediateNodesIndexedByUid: { component1: deployedNode },
          profileData: undefined,
        },
        skippedHsMetaFiles: [],
      });
      (isDeepEqual as Mock).mockReturnValue(false);

      const result = await getLocallyChangedComponents(
        mockProjectConfig,
        mockAccountId,
        mockBuildId,
        mockLocalProjectNodes
      );

      expect(result).toEqual({
        added: [],
        updated: [
          path.join(mockProjectConfig.srcDir, mockLocalNode.metaFilePath),
        ],
        removed: [],
      });
    });
  });

  describe('auto-generated component filtering', () => {
    it('should filter auto-generated nodes from local nodes before comparison', async () => {
      const autoGeneratedLocalNode: IntermediateRepresentationNodeLocalDev = {
        uid: 'serverless-pkg',
        componentType: 'SERVERLESS_PACKAGE',
        localDev: {
          componentRoot: '/local/pkg',
          componentConfigPath: '/local/pkg/config.json',
          configUpdatedSinceLastUpload: false,
          removed: false,
          parsingErrors: [],
        },
        componentDeps: {},
        metaFilePath: 'serverless-package-hsmeta.json',
        config: { name: 'Serverless Package' },
        files: [],
      };
      const localNodesWithAutoGenerated = {
        component1: mockLocalNode,
        'serverless-pkg': autoGeneratedLocalNode,
      };

      (downloadProject as Mock).mockResolvedValue({ data: mockZippedProject });
      (extractZipArchive as Mock).mockResolvedValue(undefined);
      (translate as Mock).mockResolvedValue({
        intermediateRepresentation: {
          intermediateNodesIndexedByUid: mockLocalProjectNodes,
          profileData: undefined,
        },
        skippedHsMetaFiles: [],
      });
      (isDeepEqual as Mock).mockReturnValue(true);

      const result = await getLocallyChangedComponents(
        mockProjectConfig,
        mockAccountId,
        mockBuildId,
        localNodesWithAutoGenerated
      );

      expect(result).toEqual(emptyChanged);
      expect(isDeepEqual).toHaveBeenCalledWith(mockLocalNode, mockLocalNode, [
        'localDev',
        'componentDeps',
      ]);
      expect(isDeepEqual).not.toHaveBeenCalledWith(
        autoGeneratedLocalNode,
        expect.anything(),
        expect.anything()
      );
    });

    it('should filter auto-generated nodes from deployed nodes before comparison', async () => {
      const autoGeneratedDeployedNode = {
        uid: 'serverless-pkg',
        componentType: 'SERVERLESS_PACKAGE',
        componentDeps: {},
        metaFilePath: 'serverless-package-hsmeta.json',
        config: { name: 'Serverless Package' },
        files: [],
      };
      const deployedNodesWithAutoGenerated = {
        component1: mockLocalNode,
        'serverless-pkg': autoGeneratedDeployedNode,
      };

      (downloadProject as Mock).mockResolvedValue({ data: mockZippedProject });
      (extractZipArchive as Mock).mockResolvedValue(undefined);
      (translate as Mock).mockResolvedValue({
        intermediateRepresentation: {
          intermediateNodesIndexedByUid: deployedNodesWithAutoGenerated,
          profileData: undefined,
        },
        skippedHsMetaFiles: [],
      });
      (isDeepEqual as Mock).mockReturnValue(true);

      const result = await getLocallyChangedComponents(
        mockProjectConfig,
        mockAccountId,
        mockBuildId,
        mockLocalProjectNodes
      );

      expect(result).toEqual(emptyChanged);
      expect(isDeepEqual).toHaveBeenCalledWith(mockLocalNode, mockLocalNode, [
        'localDev',
        'componentDeps',
      ]);
      expect(isDeepEqual).not.toHaveBeenCalledWith(
        expect.anything(),
        autoGeneratedDeployedNode,
        expect.anything()
      );
    });

    it('should preserve non-auto-generated nodes in the comparison', async () => {
      const secondLocalNode: IntermediateRepresentationNodeLocalDev = {
        uid: 'component2',
        componentType: 'APPLICATION',
        localDev: {
          componentRoot: '/local/app',
          componentConfigPath: '/local/app/config.json',
          configUpdatedSinceLastUpload: false,
          removed: false,
          parsingErrors: [],
        },
        componentDeps: {},
        metaFilePath: 'app-component-hsmeta.json',
        config: { name: 'App Component' },
        files: [],
      };
      const localNodesWithTwo = {
        component1: mockLocalNode,
        component2: secondLocalNode,
      };

      (downloadProject as Mock).mockResolvedValue({ data: mockZippedProject });
      (extractZipArchive as Mock).mockResolvedValue(undefined);
      (translate as Mock).mockResolvedValue({
        intermediateRepresentation: {
          intermediateNodesIndexedByUid: localNodesWithTwo,
          profileData: undefined,
        },
        skippedHsMetaFiles: [],
      });
      (isDeepEqual as Mock).mockReturnValue(true);

      const result = await getLocallyChangedComponents(
        mockProjectConfig,
        mockAccountId,
        mockBuildId,
        localNodesWithTwo
      );

      expect(result).toEqual(emptyChanged);
      expect(isDeepEqual).toHaveBeenCalledWith(mockLocalNode, mockLocalNode, [
        'localDev',
        'componentDeps',
      ]);
      expect(isDeepEqual).toHaveBeenCalledWith(
        secondLocalNode,
        secondLocalNode,
        ['localDev', 'componentDeps']
      );
    });
  });

  describe('error handling', () => {
    it('should return empty changed components and warn when download fails', async () => {
      (downloadProject as Mock).mockRejectedValue(new Error('Download Error'));

      const result = await getLocallyChangedComponents(
        mockProjectConfig,
        mockAccountId,
        mockBuildId,
        mockLocalProjectNodes
      );

      expect(result).toEqual(emptyChanged);
      expect(mockUiLogger.warn).toHaveBeenCalledOnce();
      expect(fs.remove).toHaveBeenCalledWith(mockTempDir);
    });

    it('should return empty changed components and warn when translation fails', async () => {
      (downloadProject as Mock).mockResolvedValue({ data: mockZippedProject });
      (extractZipArchive as Mock).mockResolvedValue(undefined);
      (translate as Mock).mockRejectedValue(new Error('Translation Error'));

      const result = await getLocallyChangedComponents(
        mockProjectConfig,
        mockAccountId,
        mockBuildId,
        mockLocalProjectNodes
      );

      expect(result).toEqual(emptyChanged);
      expect(mockUiLogger.warn).toHaveBeenCalledOnce();
      expect(fs.remove).toHaveBeenCalledWith(mockTempDir);
    });

    it('should default to "src" when hsproject.json has no srcDir field', async () => {
      (downloadProject as Mock).mockResolvedValue({ data: mockZippedProject });
      (extractZipArchive as Mock).mockResolvedValue(undefined);
      (fs.readJson as Mock).mockResolvedValue({ platformVersion: '1.0.0' });
      (translate as Mock).mockResolvedValue({
        intermediateRepresentation: {
          intermediateNodesIndexedByUid: mockLocalProjectNodes,
          profileData: undefined,
        },
        skippedHsMetaFiles: [],
      });
      (isDeepEqual as Mock).mockReturnValue(true);

      const result = await getLocallyChangedComponents(
        mockProjectConfig,
        mockAccountId,
        mockBuildId,
        mockLocalProjectNodes
      );

      expect(result).toEqual(emptyChanged);
      expect(translate).toHaveBeenCalledWith(
        expect.objectContaining({
          projectSourceDir: `${mockTempDir}/src`,
        }),
        expect.anything()
      );
    });
  });
});

describe('getBuildToCompare', () => {
  const accountId = 123456;

  it('should compare against the deployed build when the project does not use release management', async () => {
    const project = {
      name: 'test-project',
      deployedBuild: { buildId: 3, platformVersion: '2026.09' },
      latestBuild: {
        buildId: 4,
        status: BUILD_STATUS.SUCCESS,
        platformVersion: '2026.09',
      },
    } as unknown as Project;

    await expect(
      getBuildToCompare(accountId, project, '2026.09')
    ).resolves.toEqual({
      buildId: 3,
      platformVersion: '2026.09',
      isReleaseManaged: false,
    });
    expect(fetchProjectBuilds).not.toHaveBeenCalled();
  });

  it('should compare against the latest successful build when the project uses release management', async () => {
    const project = {
      name: 'test-project',
      deployedBuild: { buildId: 2, platformVersion: '2026.09' },
      latestBuild: {
        buildId: 6,
        status: BUILD_STATUS.SUCCESS,
        platformVersion: 'unstable',
      },
    } as unknown as Project;

    await expect(
      getBuildToCompare(accountId, project, 'unstable')
    ).resolves.toEqual({
      buildId: 6,
      platformVersion: 'unstable',
      isReleaseManaged: true,
    });
  });

  it('should report no build when the project has no successful build on release management', async () => {
    const failedBuild = {
      buildId: 6,
      status: BUILD_STATUS.FAILURE,
      platformVersion: 'unstable',
    };
    (fetchProjectBuilds as Mock).mockResolvedValue({
      data: {
        results: [
          failedBuild,
          {
            buildId: 2,
            status: BUILD_STATUS.SUCCESS,
            platformVersion: '2026.09',
          },
        ],
        paging: {},
      },
    });
    const project = {
      name: 'test-project',
      latestBuild: failedBuild,
    } as unknown as Project;

    await expect(
      getBuildToCompare(accountId, project, 'unstable')
    ).resolves.toEqual({
      buildId: undefined,
      platformVersion: 'unstable',
      isReleaseManaged: true,
    });
  });
});

describe('compareLocalProjectToDeployed', () => {
  const accountId = 123456;
  const exit = vi.fn();
  const messages = lib.localDevHelpers.project.compareLocalProjectToDeployed;
  const localNode: IntermediateRepresentationNodeLocalDev = {
    uid: 'component1',
    componentType: 'APP',
    localDev: {
      componentRoot: '/local/path',
      componentConfigPath: '/local/path/config.json',
      configUpdatedSinceLastUpload: false,
      removed: false,
      parsingErrors: [],
    },
    componentDeps: {},
    metaFilePath: 'app-hsmeta.json',
    config: { name: 'Component 1' },
    files: [],
  };
  const localProjectNodes = { component1: localNode };

  function projectConfig(platformVersion: string): ProjectConfig {
    return { name: 'test-project', srcDir: 'src', platformVersion };
  }

  beforeEach(() => {
    (fs.mkdtemp as unknown as Mock).mockResolvedValue('/tmp/test-temp-dir');
    (fs.pathExists as Mock).mockResolvedValue(true);
    (fs.readJson as Mock).mockResolvedValue({ srcDir: 'src' });
    (fs.remove as Mock).mockResolvedValue(undefined);
    (downloadProject as Mock).mockResolvedValue({
      data: Buffer.from('fake-zip-data'),
    });
    (extractZipArchive as Mock).mockResolvedValue(undefined);
    (translate as Mock).mockResolvedValue({
      intermediateRepresentation: {
        intermediateNodesIndexedByUid: localProjectNodes,
        profileData: undefined,
      },
      skippedHsMetaFiles: [],
    });
    (isDeepEqual as Mock).mockReturnValue(true);
  });

  it('should tell the developer to upload when a release-managed project has no successful build', async () => {
    await compareLocalProjectToDeployed(
      projectConfig('unstable'),
      accountId,
      { platformVersion: 'unstable', isReleaseManaged: true },
      localProjectNodes,
      exit
    );

    expect(mockUiLogger.error).toHaveBeenCalledWith(
      messages.noSuccessfulBuild(
        'test-project',
        uiAccountDescription(accountId),
        'unstable'
      )
    );
    expect(exit).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
    expect(downloadProject).not.toHaveBeenCalled();
  });

  it('should keep the deployed build message when a project without release management has no deployed build', async () => {
    await compareLocalProjectToDeployed(
      projectConfig('2026.09'),
      accountId,
      { isReleaseManaged: false },
      localProjectNodes,
      exit
    );

    expect(mockUiLogger.error).toHaveBeenCalledWith(
      messages.noDeployedBuild('test-project', uiAccountDescription(accountId))
    );
    expect(exit).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
  });

  it('should tell the developer to upload first when the local platform version moved onto release management', async () => {
    await compareLocalProjectToDeployed(
      projectConfig('unstable'),
      accountId,
      { buildId: 2, platformVersion: '2026.09', isReleaseManaged: false },
      localProjectNodes,
      exit,
      'qa'
    );

    expect(mockUiLogger.error).toHaveBeenCalledWith(
      messages.platformVersionMismatch('unstable', '2026.09', 'qa')
    );
    expect(exit).toHaveBeenCalledWith(EXIT_CODES.SUCCESS);
    expect(downloadProject).not.toHaveBeenCalled();
  });

  it('should still compare when neither platform version uses release management', async () => {
    await compareLocalProjectToDeployed(
      projectConfig('2026.09'),
      accountId,
      { buildId: 2, platformVersion: '2026.03', isReleaseManaged: false },
      localProjectNodes,
      exit
    );

    expect(downloadProject).toHaveBeenCalledWith(accountId, 'test-project', 2);
    expect(SpinniesManager.succeed).toHaveBeenCalledWith(
      'compareLocalProjectToDeployed',
      { text: messages.upToDate }
    );
    expect(exit).not.toHaveBeenCalled();
  });

  it('should compare against the latest build of a release-managed project', async () => {
    await compareLocalProjectToDeployed(
      projectConfig('unstable'),
      accountId,
      { buildId: 6, platformVersion: 'unstable', isReleaseManaged: true },
      localProjectNodes,
      exit
    );

    expect(downloadProject).toHaveBeenCalledWith(accountId, 'test-project', 6);
    expect(SpinniesManager.add).toHaveBeenCalledWith(
      'compareLocalProjectToDeployed',
      { text: messages.checkingLatestBuild }
    );
    expect(SpinniesManager.succeed).toHaveBeenCalledWith(
      'compareLocalProjectToDeployed',
      { text: messages.latestBuildUpToDate }
    );
    expect(exit).not.toHaveBeenCalled();
  });
});
