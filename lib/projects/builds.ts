import { type Build } from '@hubspot/local-dev-lib/types/Build';
import { type Project } from '@hubspot/local-dev-lib/types/Project';
import { fetchProjectBuilds } from '@hubspot/local-dev-lib/api/projects';
import { BUILD_STATUS } from '@hubspot/local-dev-lib/enums/build';

const RELEASE_MANAGED_INTERNAL_PLATFORM_VERSIONS = [
  'unstable',
  'testing_v2',
  'breeze-unstable',
];
const RELEASE_MANAGEMENT_MIN_YEAR = 2027;
const RELEASE_MANAGEMENT_MIN_MONTH = 3;
const GA_PLATFORM_VERSION_PATTERN = /^(\d{4})\.(\d{1,2})$/;

export async function getLastSuccessfulBuild(
  accountId: number,
  projectName: string,
  latestBuild?: Build
): Promise<Build | undefined> {
  if (latestBuild?.status === BUILD_STATUS.SUCCESS) {
    return latestBuild;
  }

  let after: string | undefined;
  let hasMore = true;
  while (hasMore) {
    const {
      data: { results, paging },
    } = await fetchProjectBuilds(accountId, projectName, {
      limit: 100,
      ...(after ? { after } : {}),
    });

    const successfulBuild = results.find(
      build => build.status === BUILD_STATUS.SUCCESS
    );
    if (successfulBuild) {
      return successfulBuild;
    }

    after = paging?.next?.after;
    hasMore = !!after;
  }

  return undefined;
}

export function platformVersionSupportsReleaseManagement(
  platformVersion: string | undefined
): boolean {
  if (!platformVersion) {
    return false;
  }

  if (RELEASE_MANAGED_INTERNAL_PLATFORM_VERSIONS.includes(platformVersion)) {
    return true;
  }

  const match = platformVersion.match(GA_PLATFORM_VERSION_PATTERN);
  if (!match) {
    return false;
  }

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  return (
    year > RELEASE_MANAGEMENT_MIN_YEAR ||
    (year === RELEASE_MANAGEMENT_MIN_YEAR &&
      month >= RELEASE_MANAGEMENT_MIN_MONTH)
  );
}

export function projectUsesReleaseManagement(
  project: Project,
  localPlatformVersion: string
): boolean {
  return platformVersionSupportsReleaseManagement(
    project.latestBuild?.platformVersion ?? localPlatformVersion
  );
}

export async function getLastSuccessfulReleaseManagedBuild(
  accountId: number,
  project: Project
): Promise<Build | undefined> {
  const build = await getLastSuccessfulBuild(
    accountId,
    project.name,
    project.latestBuild
  );

  return build &&
    platformVersionSupportsReleaseManagement(build.platformVersion)
    ? build
    : undefined;
}
