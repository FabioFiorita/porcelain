export {
  EnvironmentStorage,
  type EnvironmentSnapshot,
  type MissingCredentialRemote,
} from './ports/environment-storage.ts';
export {
  AccessPlatform,
  type AccessPlatformValue,
} from './ports/access-platform.ts';
export { AccessStore } from './store.ts';
export {
  ConnectionFactory,
  type EnvironmentConnection,
  type RemoteConnection,
  RemoteConnectionFactory,
} from './ports/connection-factory.ts';
export { AccessSession } from './store/session.ts';
export { RemoteConnections } from './store/remote-connections.ts';
export { remoteConnectionsLayer } from './commands/remote-connections.ts';
export { pairBrowserSession } from './commands/pairing.ts';
export {
  readRemoteConnectionStatus,
  readingConnection,
  remoteWorkspaceNotice,
  remoteWritable,
  remoteWriteGuard,
  revalidateRemoteStatus,
} from './queries/environments.ts';
export {
  localConnectionNotice,
  localWritable,
} from './queries/local-connection.ts';
export {
  issuePairing,
  revokeAccess,
  setDeviceTrust,
  setRemoteAccess,
  setWaysInPermission,
  startServiceUpdate,
} from './commands/share.ts';
export {
  renameEnvironment,
  setEnvironmentIcon,
} from './commands/environment-label.ts';
export {
  checkServiceUpdate,
  readPairedAccess,
  readPairedAccessOnce,
  readRemoteAccess,
  readServiceUpdate,
  serviceUpdateSnapshot,
} from './queries/share.ts';
export {
  readBrowserAccess,
  readBrowserSession,
  type BrowserAccess,
} from './queries/session.ts';
export { disconnectBrowserSession } from './commands/session.ts';
export { EnvironmentCommands } from './commands/environments.ts';
export { EnvironmentMutations } from './store/environment-mutations.ts';
export {
  connectBrowserSession,
  restoreBrowserConnection,
} from './commands/session.ts';
export type { StatusActivity } from './ports/status-activity.ts';
export {
  runSettingsUpdates,
  SettingsUpdateError,
  type ServiceUpdateTarget,
  type MacAppUpdateTarget,
  type SettingsUpdateTarget,
} from './commands/settings-updates.ts';
export { settingsUpdateBatch } from './store/settings-updates.ts';
export {
  settingsUpdateAvailable,
  settingsUpdatesVisible,
  settingsUpdateVersion,
  settingsUpdateTrust,
  settingsUpdateCount,
  computersSummary,
  settingsUpdateBatchProgress,
  type SettingsUpdateEntry,
  type SettingsUpdateBatch,
} from './rules/settings-updates.ts';

export { setManagementPermission } from './commands/share.ts';
export { setNotifications } from './commands/notifications.ts';
