export type FilePreference = { path: string; pinned: boolean; hidden: boolean };

export type FilePreferenceKey = { projectId: string; path: string };

export type ProjectFilePreference = {
  projectId: string;
  preference: FilePreference;
};

export type ListFilePreferencesInput = { projectId: string };

export type ListFilePreferencesResult = { preferences: FilePreference[] };

export type SetFilePreferenceInput = {
  projectId: string;
  path: string;
  flag: 'pinned' | 'hidden';
  value: boolean;
};

export type SetFilePreferenceResult = {
  preferences: FilePreference[];
  changed: boolean;
};

export type SetFilePreferenceOptions = { maxPreferences: number };
