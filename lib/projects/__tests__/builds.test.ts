import { fetchProjectBuilds } from '@hubspot/local-dev-lib/api/projects';
import { BUILD_STATUS } from '@hubspot/local-dev-lib/enums/build';
import { Build } from '@hubspot/local-dev-lib/types/Build';
import { Project } from '@hubspot/local-dev-lib/types/Project';
import {
  getLastSuccessfulReleaseManagedBuild,
  platformVersionSupportsReleaseManagement,
  projectUsesReleaseManagement,
} from '../builds.js';

vi.mock('@hubspot/local-dev-lib/api/projects');

const mockedFetchProjectBuilds = vi.mocked(fetchProjectBuilds);

function makeBuild(
  buildId: number,
  status: string,
  platformVersion: string
): Build {
  return {
    buildId,
    status,
    platformVersion,
    subbuildStatuses: [],
  } as unknown as Build;
}

function mockBuildsPage(results: Build[]) {
  mockedFetchProjectBuilds.mockResolvedValue({
    data: { results, paging: {} },
  } as unknown as Awaited<ReturnType<typeof fetchProjectBuilds>>);
}

describe('lib/projects/builds', () => {
  describe('platformVersionSupportsReleaseManagement', () => {
    it.each([
      'unstable',
      'testing_v2',
      'breeze-unstable',
      '2027.03',
      '2027.09',
      '2028.03',
    ])('should return true for %s', platformVersion => {
      expect(platformVersionSupportsReleaseManagement(platformVersion)).toBe(
        true
      );
    });

    it.each([
      '2025.2',
      '2026.03',
      '2026.09',
      '2027.03-beta',
      'testing',
      'not-a-version',
    ])('should return false for %s', platformVersion => {
      expect(platformVersionSupportsReleaseManagement(platformVersion)).toBe(
        false
      );
    });

    it('should return false when there is no platform version', () => {
      expect(platformVersionSupportsReleaseManagement(undefined)).toBe(false);
    });
  });

  describe('projectUsesReleaseManagement', () => {
    it("should use the latest build's platform version", () => {
      const project = {
        latestBuild: makeBuild(3, BUILD_STATUS.FAILURE, 'unstable'),
      } as unknown as Project;

      expect(projectUsesReleaseManagement(project, '2026.09')).toBe(true);
    });

    it('should ignore the local platform version when the project has a build', () => {
      const project = {
        latestBuild: makeBuild(3, BUILD_STATUS.SUCCESS, '2026.09'),
      } as unknown as Project;

      expect(projectUsesReleaseManagement(project, 'unstable')).toBe(false);
    });

    it('should use the local platform version when the project has no builds', () => {
      expect(projectUsesReleaseManagement({} as Project, 'unstable')).toBe(
        true
      );
    });
  });

  describe('getLastSuccessfulReleaseManagedBuild', () => {
    it('should return a successful latest build without fetching builds', async () => {
      const latestBuild = makeBuild(5, BUILD_STATUS.SUCCESS, 'unstable');
      const project = {
        name: 'my-project',
        latestBuild,
      } as unknown as Project;

      await expect(
        getLastSuccessfulReleaseManagedBuild(123, project)
      ).resolves.toEqual(latestBuild);
      expect(mockedFetchProjectBuilds).not.toHaveBeenCalled();
    });

    it('should return the newest successful build when the latest build failed', async () => {
      const failedBuild = makeBuild(5, BUILD_STATUS.FAILURE, 'unstable');
      const successfulBuild = makeBuild(4, BUILD_STATUS.SUCCESS, 'unstable');
      mockBuildsPage([failedBuild, successfulBuild]);
      const project = {
        name: 'my-project',
        latestBuild: failedBuild,
      } as unknown as Project;

      await expect(
        getLastSuccessfulReleaseManagedBuild(123, project)
      ).resolves.toEqual(successfulBuild);
    });

    it('should return nothing when the newest successful build is from before release management', async () => {
      const failedBuild = makeBuild(5, BUILD_STATUS.FAILURE, 'unstable');
      mockBuildsPage([
        failedBuild,
        makeBuild(2, BUILD_STATUS.SUCCESS, '2026.09'),
      ]);
      const project = {
        name: 'my-project',
        latestBuild: failedBuild,
      } as unknown as Project;

      await expect(
        getLastSuccessfulReleaseManagedBuild(123, project)
      ).resolves.toBeUndefined();
    });

    it('should return nothing when no build succeeded', async () => {
      const failedBuild = makeBuild(5, BUILD_STATUS.FAILURE, 'unstable');
      mockBuildsPage([failedBuild]);
      const project = {
        name: 'my-project',
        latestBuild: failedBuild,
      } as unknown as Project;

      await expect(
        getLastSuccessfulReleaseManagedBuild(123, project)
      ).resolves.toBeUndefined();
    });
  });
});
