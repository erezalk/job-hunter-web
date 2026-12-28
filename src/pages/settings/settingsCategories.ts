export type SettingsCategory = 'appearance' | 'board' | 'calendar' | 'ai' | 'jobSearch' | 'integrations' | 'data' | 'account'

export interface SettingsCategoryDef {
  key: SettingsCategory
  label: string
}

export const SETTINGS_CATEGORIES: SettingsCategoryDef[] = [
  { key: 'appearance', label: 'Appearance' },
  { key: 'board', label: 'Board' },
  { key: 'calendar', label: 'Calendar' },
  { key: 'ai', label: 'AI Matching' },
  { key: 'jobSearch', label: 'Job Search' },
  { key: 'integrations', label: 'Claude / MCP' },
  { key: 'data', label: 'Data' },
  { key: 'account', label: 'Account' },
]
