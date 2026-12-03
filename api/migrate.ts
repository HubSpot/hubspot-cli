import { HubSpotPromise } from '@hubspot/local-dev-lib/types/Http';
import { PLATFORM_VERSIONS } from '@hubspot/project-parsing-lib/constants';
import { UNMIGRATABLE_REASONS } from '@hubspot/local-dev-lib/constants/projects';
import { http } from '@hubspot/local-dev-lib/http';
import { MIGRATION_STATUS } from '@hubspot/local-dev-lib/types/Migration';

const MIGRATIONS_API_PATH_V2 = 'dfs/migrations/v2';

export const MIGRATION_WARNING_TYPES = {
  UNLISTED_APP_OVER_PRIVATE_INSTALL_LIMIT:
    'UNLISTED_APP_OVER_PRIVATE_INSTALL_LIMIT',
  PORTAL_LEVEL_APP_WITH_HACKY_USER_LEVEL_BEHAVIOR:
    'PORTAL_LEVEL_APP_WITH_HACKY_USER_LEVEL_BEHAVIOR',
};

export type MigrationWarningType = keyof typeof MIGRATION_WARNING_TYPES;

export interface MigrationWarning {
  type: MigrationWarningType;
  installCount?: number;
}

interface BaseMigrationApp {
  appId: number;
  appName: string;
  isMigratable: boolean;
  migrationComponents: ListAppsMigrationComponent[];
  migrationWarnings?: MigrationWarning[];
  projectName?: string;
}

export interface MigratableApp extends BaseMigrationApp {
  isMigratable: true;
  unmigratableReason?: undefined;
}

export const CLI_UNMIGRATABLE_REASONS = {
  PART_OF_PROJECT_ALREADY: 'PART_OF_PROJECT_ALREADY',
  PORTAL_LEVEL_APP_WITH_HACKY_USER_LEVEL_BEHAVIOR:
    'PORTAL_LEVEL_APP_WITH_HACKY_USER_LEVEL_BEHAVIOR',
  USER_LEVEL_FIRST_PARTY_APP_CALLING_PORTAL_LEVEL_ENDPOINTS:
    'USER_LEVEL_FIRST_PARTY_APP_CALLING_PORTAL_LEVEL_ENDPOINTS',
} as const;

export interface UnmigratableApp extends BaseMigrationApp {
  isMigratable: false;
  unmigratableReason:
    keyof typeof UNMIGRATABLE_REASONS | keyof typeof CLI_UNMIGRATABLE_REASONS;
}

export type MigrationApp = MigratableApp | UnmigratableApp;

export interface ListAppsResponse {
  migratableApps: MigratableApp[];
  unmigratableApps: UnmigratableApp[];
}

export interface ListThemesResponse {
  migratableThemes: {
    THEME: string[];
    REACT_THEME: string[];
  };
}

export interface InitializeAppMigrationResponse {
  migrationId: number;
}

export interface ListAppsMigrationComponent {
  id: string;
  componentType: string;
  isSupported: boolean;
}

export type ContinueAppMigrationResponse = {
  migrationId: number;
};

export interface MigrationBaseStatus {
  id: number;
}

export interface MigrationInProgress extends MigrationBaseStatus {
  status: typeof MIGRATION_STATUS.IN_PROGRESS;
}

export interface MigrationInputRequired extends MigrationBaseStatus {
  status: typeof MIGRATION_STATUS.INPUT_REQUIRED;
  componentsRequiringUids: Record<
    string,
    {
      componentType: string;
      componentHint: string;
    }
  >;
}

export interface MigrationSuccess extends MigrationBaseStatus {
  status: typeof MIGRATION_STATUS.SUCCESS;
  buildId: number;
}

interface ComponentError {
  componentType: string;
  developerSymbol?: string;
  errorMessage: string;
}

export interface MigrationFailed extends MigrationBaseStatus {
  status: typeof MIGRATION_STATUS.FAILURE;
  projectErrorDetail: string;
  componentErrors: ComponentError[];
}

export type MigrationStatus =
  | MigrationInProgress
  | MigrationInputRequired
  | MigrationSuccess
  | MigrationFailed;

export function isMigrationStatus(error: unknown): error is MigrationStatus {
  return (
    typeof error === 'object' &&
    error !== null &&
    'id' in error &&
    'status' in error
  );
}

export async function listAppsForMigration(
  accountId: number,
  platformVersion: string,
  appId: number | undefined
): HubSpotPromise<ListAppsResponse> {
  return http.get<ListAppsResponse>(accountId, {
    url: `${MIGRATIONS_API_PATH_V2}/list-apps`,
    params: {
      platformVersion: mapPlatformVersionToEnum(platformVersion),
      appId,
    },
  });
}

function mapPlatformVersionToEnum(platformVersion: string): string {
  if (platformVersion === PLATFORM_VERSIONS.UNSTABLE) {
    return PLATFORM_VERSIONS.UNSTABLE.toUpperCase();
  }

  const reformattedPlatformVersion = platformVersion
    .replaceAll('.', '_')
    .replaceAll('-', '_')
    .toUpperCase();

  return `V${reformattedPlatformVersion}`;
}

export async function initializeAppMigration(
  accountId: number,
  applicationId: number,
  platformVersion: string,
  acknowledgedWarnings: MigrationWarningType[] = []
): HubSpotPromise<InitializeAppMigrationResponse> {
  const acknowledgedInstallLimits = acknowledgedWarnings.some(
    type =>
      type === MIGRATION_WARNING_TYPES.UNLISTED_APP_OVER_PRIVATE_INSTALL_LIMIT
  );
  const otherAcknowledgedWarnings = acknowledgedWarnings.filter(
    type =>
      type !== MIGRATION_WARNING_TYPES.UNLISTED_APP_OVER_PRIVATE_INSTALL_LIMIT
  );

  return http.post(accountId, {
    url: `${MIGRATIONS_API_PATH_V2}/migrations`,
    data: {
      applicationId,
      platformVersion: mapPlatformVersionToEnum(platformVersion),
      ...(acknowledgedInstallLimits && { acknowledgedInstallLimits }),
      ...(otherAcknowledgedWarnings.length > 0 && {
        acknowledgedWarnings: otherAcknowledgedWarnings,
      }),
    },
  });
}

export async function continueAppMigration(
  portalId: number,
  migrationId: number,
  componentUids: Record<string, string>,
  projectName: string
): HubSpotPromise<ContinueAppMigrationResponse> {
  return http.post(portalId, {
    url: `${MIGRATIONS_API_PATH_V2}/migrations/continue`,
    data: {
      migrationId,
      projectName,
      componentUids,
    },
  });
}

export async function checkMigrationStatusV2(
  accountId: number,
  id: number
): HubSpotPromise<MigrationStatus> {
  return http.get<MigrationStatus>(accountId, {
    url: `${MIGRATIONS_API_PATH_V2}/migrations/${id}/status`,
  });
}
