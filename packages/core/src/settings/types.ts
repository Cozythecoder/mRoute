/**
 * mRoute Settings - Type Definitions
 * Comprehensive settings schema for both CLI and Web
 */

// ============================================
// Settings Categories
// ============================================

export type SettingCategory =
  | 'general'
  | 'models'
  | 'providers'
  | 'permissions'
  | 'mcp'
  | 'skills'
  | 'shortcuts'
  | 'notifications';

export type SettingType = 'string' | 'number' | 'boolean' | 'select' | 'multiselect' | 'array' | 'object' | 'password';

// ============================================
// Setting Schema Definition
// ============================================

export interface SettingSchema {
  key: string;
  type: SettingType;
  category: SettingCategory;
  label: string;
  description: string;
  default?: unknown;
  options?: Array<{ value: string; label: string }>;
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
  secret?: boolean; // For passwords/API keys - mask in UI
  placeholder?: string;
  validation?: {
    pattern?: string;
    message?: string;
    minLength?: number;
    maxLength?: number;
  };
  envVar?: string; // Associated environment variable
}

// ============================================
// Settings Data Structure
// ============================================

export interface GeneralSettings {
  theme: 'light' | 'dark' | 'system';
  language: string;
  autoSave: boolean;
  autoSaveInterval: number; // seconds
  confirmBeforeExit: boolean;
  showWelcomeMessage: boolean;
  defaultView: 'chat' | 'agents' | 'providers' | 'files' | 'settings';
  sidebarCollapsed: boolean;
  fontSize: 'small' | 'medium' | 'large';
  reducedMotion: boolean;
  highContrast: boolean;
}

export interface ModelSettings {
  defaultProvider: string;
  defaultModel: string;
  effortLevel: 'low' | 'medium' | 'high' | 'maximum';
  temperature: number;
  maxTokens: number;
  topP: number;
  frequencyPenalty: number;
  presencePenalty: number;
  enableCaching: boolean;
  cacheDuration: number; // minutes
  preferStreaming: boolean;
  autoCompactThreshold: number; // tokens
}

export interface ProviderApiConfig {
  apiKey?: string;
  baseUrl?: string;
  organizationId?: string;
  enabled: boolean;
  priority: number;
  timeout: number;
  maxRetries: number;
  customHeaders?: Record<string, string>;
}

export interface ProvidersSettings {
  anthropic: ProviderApiConfig;
  openai: ProviderApiConfig;
  ollama: ProviderApiConfig;
  gemini: ProviderApiConfig;
  [key: string]: ProviderApiConfig | undefined;
}

export interface PermissionSettings {
  defaultMode: 'read-only' | 'suggest' | 'auto-edit';
  requireApprovalFor: {
    fileWrite: boolean;
    fileDelete: boolean;
    executeCommand: boolean;
    installDependencies: boolean;
    modifyGit: boolean;
    networkAccess: boolean;
    systemChanges: boolean;
  };
  autoApproveSmallChanges: boolean;
  smallChangeThreshold: number; // lines
  trustProjectConfig: boolean;
  allowedDirectories: string[];
  blockedDirectories: string[];
  rememberDecisions: boolean;
  decisionExpiration: number; // hours
}

export interface MCPServerSetting {
  id: string;
  name: string;
  enabled: boolean;
  transport: 'stdio' | 'http' | 'websocket' | 'sse';
  command?: string;
  args?: string[];
  url?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
  cwd?: string;
  timeout?: number;
  autoConnect?: boolean;
  auth?: {
    type: 'oauth' | 'apiKey' | 'bearer' | 'basic';
    credentials?: Record<string, string>;
  };
}

export interface MCPSettings {
  enabled: boolean;
  servers: MCPServerSetting[];
  autoDiscover: boolean;
  defaultTimeout: number;
  maxConcurrentRequests: number;
}

export interface SkillSettings {
  enabled: boolean;
  directories: string[];
  enabledSkills: string[];
  disabledSkills: string[];
  autoLoadProjectSkills: boolean;
  autoLoadUserSkills: boolean;
  allowBundledSkills: boolean;
  skillTimeout: number;
  maxConcurrentSkills: number;
}

export interface ShortcutBinding {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  meta?: boolean;
}

export interface ShortcutsSettings {
  sendMessage: ShortcutBinding;
  newLine: ShortcutBinding;
  openCommandPalette: ShortcutBinding;
  toggleSidebar: ShortcutBinding;
  searchFiles: ShortcutBinding;
  goToChat: ShortcutBinding;
  goToAgents: ShortcutBinding;
  goToProviders: ShortcutBinding;
  goToSettings: ShortcutBinding;
  toggleTheme: ShortcutBinding;
  clearChat: ShortcutBinding;
  compactContext: ShortcutBinding;
  escape: ShortcutBinding;
}

export interface NotificationSettings {
  enabled: boolean;
  soundEnabled: boolean;
  desktopNotifications: boolean;
  showTokenCount: boolean;
  showCostEstimate: boolean;
  notifyOn: {
    messageComplete: boolean;
    agentComplete: boolean;
    error: boolean;
    warning: boolean;
    info: boolean;
  };
  quietHours: {
    enabled: boolean;
    start: string; // HH:mm format
    end: string;
  };
}

// ============================================
// Complete Settings Interface
// ============================================

export interface Settings {
  version: number;
  general: GeneralSettings;
  models: ModelSettings;
  providers: ProvidersSettings;
  permissions: PermissionSettings;
  mcp: MCPSettings;
  skills: SkillSettings;
  shortcuts: ShortcutsSettings;
  notifications: NotificationSettings;
}

// ============================================
// Settings Operations
// ============================================

export interface SettingsChange {
  key: string;
  oldValue: unknown;
  newValue: unknown;
  timestamp: number;
}

export interface SettingsDiff {
  changes: SettingsChange[];
  hasChanges: boolean;
}

export interface SettingsValidationError {
  key: string;
  message: string;
  value?: unknown;
}

export interface SettingsValidationResult {
  valid: boolean;
  errors: SettingsValidationError[];
}

export type SettingsSubscriber = (settings: Settings, changes: SettingsChange[]) => void;

// ============================================
// Settings Storage Interface
// ============================================

export interface SettingsStorage {
  load(): Promise<Settings>;
  save(settings: Settings): Promise<void>;
  reset(): Promise<Settings>;
  getDefaults(): Settings;
}

// ============================================
// API Response Types
// ============================================

export interface SettingsApiResponse<T = Settings> {
  success: boolean;
  data?: T;
  error?: string;
  validation?: SettingsValidationResult;
}

export interface SettingsSchemaResponse {
  success: boolean;
  categories: Array<{
    id: SettingCategory;
    label: string;
    description: string;
    icon?: string;
  }>;
  settings: SettingSchema[];
}
