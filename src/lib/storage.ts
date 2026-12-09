import { PendingOfflineSubmission, WorkspaceConfig } from '../types/kpm';

const CONFIG_KEY = 'kpm_pkh_workspace_config_v1';
const OFFLINE_QUEUE_KEY = 'kpm_pkh_offline_queue_v1';

const DEFAULT_CONFIG: WorkspaceConfig = {
  spreadsheetId: '',
  spreadsheetTitle: '',
  sheetName: '',
  driveFolderId: '',
  driveFolderName: 'Foto Usaha KPM PKH Graduasi',
  defaultPendamping: '',
  defaultKabupaten: '',
  activeBulanUsulan: '',
};

export function loadWorkspaceConfig(): WorkspaceConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveWorkspaceConfig(config: WorkspaceConfig): void {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota failures
  }
}

export function loadOfflineQueue(): PendingOfflineSubmission[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(queue: PendingOfflineSubmission[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore storage quota failures
  }
}
