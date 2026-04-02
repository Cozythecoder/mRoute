/**
 * Permission Manager
 * Core permission management logic for mRoute
 */

import {
  type PermissionMode,
  type PermissionDecision,
  type PermissionRule,
  type PermissionRuleType,
  type PermissionRequest,
  type PendingApproval,
  type PermissionSettings,
  type PermissionCheckResult,
  type PermissionDecisionRecord,
  DANGEROUS_TOOLS,
  SAFE_TOOLS,
  PERMISSION_MODE_CONFIGS,
} from './types.js';

export interface PermissionStorage {
  getSettings(): Promise<PermissionSettings>;
  saveSettings(settings: PermissionSettings): Promise<void>;
  addPendingApproval(approval: PendingApproval): Promise<void>;
  updatePendingApproval(id: string, status: 'approved' | 'denied'): Promise<void>;
  removePendingApproval(id: string): Promise<void>;
  clearPendingApprovals(): Promise<void>;
  addDecisionRecord(record: PermissionDecisionRecord): Promise<void>;
}

export interface PermissionNotifier {
  notify(request: PermissionRequest): Promise<void>;
  notifyDecision(approvalId: string, decision: PermissionDecision): Promise<void>;
}

export class PermissionManager {
  private settings: PermissionSettings;
  private storage: PermissionStorage;
  private notifier?: PermissionNotifier;
  private sessionApprovals: Map<string, { decision: PermissionDecision; timestamp: number }> = new Map();
  private autoAcceptCount: Map<string, number> = new Map();

  constructor(
    storage: PermissionStorage,
    options?: {
      notifier?: PermissionNotifier;
      initialMode?: PermissionMode;
    }
  ) {
    this.storage = storage;
    this.notifier = options?.notifier;
    this.settings = {
      currentMode: options?.initialMode ?? 'default',
      rules: [],
      pendingApprovals: [],
      sessionApprovals: new Map(),
      history: [],
    };
  }

  async initialize(): Promise<void> {
    this.settings = await this.storage.getSettings();
  }

  // ============================================
  // Mode Management
  // ============================================

  getCurrentMode(): PermissionMode {
    return this.settings.currentMode;
  }

  async setMode(mode: PermissionMode): Promise<void> {
    if (!PERMISSION_MODE_CONFIGS[mode]) {
      throw new Error(`Invalid permission mode: ${mode}`);
    }

    this.settings.currentMode = mode;
    await this.storage.saveSettings(this.settings);

    // Clear session approvals when changing modes
    this.sessionApprovals.clear();
    this.autoAcceptCount.clear();
  }

  getAvailableModes(): PermissionMode[] {
    return Object.keys(PERMISSION_MODE_CONFIGS) as PermissionMode[];
  }

  getModeConfig(mode: PermissionMode) {
    return PERMISSION_MODE_CONFIGS[mode];
  }

  // ============================================
  // Rule Management
  // ============================================

  async getRules(): Promise<PermissionRule[]> {
    return [...this.settings.rules];
  }

  async addRule(rule: Omit<PermissionRule, 'id' | 'createdAt' | 'updatedAt'>): Promise<PermissionRule> {
    const newRule: PermissionRule = {
      ...rule,
      id: this.generateId(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.settings.rules.push(newRule);
    await this.storage.saveSettings(this.settings);
    return newRule;
  }

  async updateRule(id: string, updates: Partial<Omit<PermissionRule, 'id' | 'createdAt'>>): Promise<PermissionRule | null> {
    const index = this.settings.rules.findIndex(r => r.id === id);
    if (index === -1) return null;

    const existing = this.settings.rules[index];
    if (!existing) return null;

    this.settings.rules[index] = {
      ...existing,
      ...updates,
      id: existing.id, // Ensure id is not overwritten
      createdAt: existing.createdAt, // Ensure createdAt is not overwritten
      updatedAt: new Date().toISOString(),
    };

    await this.storage.saveSettings(this.settings);
    return this.settings.rules[index] ?? null;
  }

  async removeRule(id: string): Promise<boolean> {
    const index = this.settings.rules.findIndex(r => r.id === id);
    if (index === -1) return false;

    this.settings.rules.splice(index, 1);
    await this.storage.saveSettings(this.settings);
    return true;
  }

  async getRuleById(id: string): Promise<PermissionRule | null> {
    return this.settings.rules.find(r => r.id === id) ?? null;
  }

  async findMatchingRules(type: PermissionRuleType, pattern: string): Promise<PermissionRule[]> {
    return this.settings.rules.filter(r =>
      r.enabled &&
      r.type === type &&
      this.matchesPattern(pattern, r.pattern)
    );
  }

  // ============================================
  // Permission Checking
  // ============================================

  async checkPermission(
    tool: string,
    args: Record<string, unknown>,
    context?: { cwd?: string; file?: string; line?: number }
  ): Promise<PermissionCheckResult> {
    const mode = this.getCurrentMode();
    const modeConfig = PERMISSION_MODE_CONFIGS[mode];

    // Check if tool is dangerous
    const isDangerous = DANGEROUS_TOOLS.includes(tool);
    const isSafe = SAFE_TOOLS.includes(tool);

    // In dontAsk mode, allow everything
    if (mode === 'dontAsk') {
      return { decision: 'allow', reason: 'Mode: dontAsk - all operations allowed' };
    }

    // In auto mode with classifier, we'd call an AI here
    if (mode === 'auto') {
      // For now, treat auto like default but with potential for AI classification
      // In a full implementation, this would classify the request risk level
      const risk = this.assessRisk(tool, args);
      if (risk === 'low') {
        return { decision: 'allow', reason: 'Auto mode: low risk operation' };
      }
    }

    // Check explicit rules first (highest priority)
    const matchingRules = await this.findMatchingRulesForTool(tool, args, context);
    const enabledRules = matchingRules.filter(r => r.enabled).sort((a, b) => b.priority - a.priority);

    for (const rule of enabledRules) {
      if (this.matchesRule(rule, tool, args, context)) {
        return {
          decision: rule.decision,
          rule,
          reason: `Rule "${rule.name}" matched: ${rule.decision}`,
        };
      }
    }

    // Check mode-specific auto-accept
    if (modeConfig.autoAccept?.includes(tool)) {
      return { decision: 'allow', reason: `Mode ${mode} auto-accepts ${tool}` };
    }

    if (modeConfig.autoDeny?.includes(tool)) {
      return { decision: 'deny', reason: `Mode ${mode} auto-denies ${tool}` };
    }

    // Check session-level approvals for bypassPermissions mode
    if (mode === 'bypassPermissions') {
      const sessionKey = `${tool}:${this.getArgsSignature(args)}`;
      const cached = this.sessionApprovals.get(sessionKey);
      if (cached) {
        return {
          decision: cached.decision,
          reason: `Session-level ${cached.decision} (cached)`,
        };
      }
    }

    // Safe tools are always allowed
    if (isSafe) {
      return { decision: 'allow', reason: `${tool} is in safe tools list` };
    }

    // Check max auto-accept limit
    if (modeConfig.maxAutoAcceptPerSession !== undefined) {
      const count = this.autoAcceptCount.get(tool) ?? 0;
      if (count >= modeConfig.maxAutoAcceptPerSession) {
        return {
          decision: 'ask',
          reason: `Auto-accept limit (${modeConfig.maxAutoAcceptPerSession}) reached for ${tool}`,
        };
      }
    }

    // If not dangerous and not in plan mode, allow
    if (!isDangerous && mode !== 'plan') {
      return { decision: 'allow', reason: `${tool} is not dangerous` };
    }

    // Default: ask for permission
    return {
      decision: 'ask',
      reason: isDangerous
        ? `${tool} is a dangerous operation requiring approval`
        : 'Plan mode requires explicit approval for all operations',
    };
  }

  // ============================================
  // Pending Approvals
  // ============================================

  async createApprovalRequest(
    tool: string,
    args: Record<string, unknown>,
    description: string,
    context?: { cwd?: string; file?: string; line?: number },
    options?: { autoExpireMinutes?: number }
  ): Promise<PendingApproval> {
    const request: PermissionRequest = {
      id: this.generateId(),
      tool,
      arguments: args,
      description,
      timestamp: new Date().toISOString(),
      context,
    };

    const approval: PendingApproval = {
      id: this.generateId(),
      request,
      status: 'pending',
      requestedAt: new Date().toISOString(),
      autoExpireAt: options?.autoExpireMinutes
        ? new Date(Date.now() + options.autoExpireMinutes * 60000).toISOString()
        : undefined,
    };

    this.settings.pendingApprovals.push(approval);
    await this.storage.addPendingApproval(approval);

    // Notify if notifier is configured
    if (this.notifier) {
      await this.notifier.notify(request);
    }

    return approval;
  }

  async getPendingApprovals(): Promise<PendingApproval[]> {
    // Filter out expired approvals
    const now = new Date().toISOString();
    return this.settings.pendingApprovals.filter(
      a => a.status === 'pending' && (!a.autoExpireAt || a.autoExpireAt > now)
    );
  }

  async approveRequest(id: string): Promise<PendingApproval | null> {
    const approval = this.settings.pendingApprovals.find(a => a.id === id);
    if (!approval || approval.status !== 'pending') return null;

    approval.status = 'approved';
    approval.decidedAt = new Date().toISOString();

    // Cache in session approvals for bypassPermissions mode
    if (this.settings.currentMode === 'bypassPermissions') {
      const sessionKey = `${approval.request.tool}:${this.getArgsSignature(approval.request.arguments)}`;
      this.sessionApprovals.set(sessionKey, { decision: 'allow', timestamp: Date.now() });
    }

    // Record the decision
    await this.recordDecision({
      id: this.generateId(),
      requestId: approval.request.id,
      tool: approval.request.tool,
      decision: 'allow',
      timestamp: new Date().toISOString(),
      mode: this.settings.currentMode,
    });

    await this.storage.updatePendingApproval(id, 'approved');

    if (this.notifier) {
      await this.notifier.notifyDecision(id, 'allow');
    }

    return approval;
  }

  async denyRequest(id: string): Promise<PendingApproval | null> {
    const approval = this.settings.pendingApprovals.find(a => a.id === id);
    if (!approval || approval.status !== 'pending') return null;

    approval.status = 'denied';
    approval.decidedAt = new Date().toISOString();

    // Cache in session approvals for bypassPermissions mode
    if (this.settings.currentMode === 'bypassPermissions') {
      const sessionKey = `${approval.request.tool}:${this.getArgsSignature(approval.request.arguments)}`;
      this.sessionApprovals.set(sessionKey, { decision: 'deny', timestamp: Date.now() });
    }

    // Record the decision
    await this.recordDecision({
      id: this.generateId(),
      requestId: approval.request.id,
      tool: approval.request.tool,
      decision: 'deny',
      timestamp: new Date().toISOString(),
      mode: this.settings.currentMode,
    });

    await this.storage.updatePendingApproval(id, 'denied');

    if (this.notifier) {
      await this.notifier.notifyDecision(id, 'deny');
    }

    return approval;
  }

  async cancelRequest(id: string): Promise<boolean> {
    const index = this.settings.pendingApprovals.findIndex(a => a.id === id);
    if (index === -1) return false;

    this.settings.pendingApprovals.splice(index, 1);
    await this.storage.removePendingApproval(id);
    return true;
  }

  async clearPendingApprovals(): Promise<void> {
    this.settings.pendingApprovals = [];
    await this.storage.clearPendingApprovals();
  }

  // ============================================
  // History
  // ============================================

  async getDecisionHistory(limit?: number): Promise<PermissionDecisionRecord[]> {
    const history = [...this.settings.history];
    history.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return limit ? history.slice(0, limit) : history;
  }

  private async recordDecision(record: PermissionDecisionRecord): Promise<void> {
    this.settings.history.push(record);
    if (this.settings.history.length > 1000) {
      this.settings.history = this.settings.history.slice(-500);
    }
    await this.storage.addDecisionRecord(record);
  }

  // ============================================
  // Helper Methods
  // ============================================

  private async findMatchingRulesForTool(
    tool: string,
    args: Record<string, unknown>,
    context?: { cwd?: string; file?: string; line?: number }
  ): Promise<PermissionRule[]> {
    const rules: PermissionRule[] = [];

    // Tool-specific rules
    rules.push(...this.settings.rules.filter(r => r.type === 'tool' && this.matchesPattern(tool, r.pattern)));

    // Path-specific rules
    if (context?.file || args.path || args.file_path || args.filePath) {
      const path = (context?.file || args.path || args.file_path || args.filePath) as string;
      rules.push(...this.settings.rules.filter(r => r.type === 'path' && this.matchesPath(path, r.pattern)));
    }

    // Glob pattern rules
    if (context?.file || args.path || args.file_path || args.filePath) {
      const path = (context?.file || args.path || args.file_path || args.filePath) as string;
      rules.push(...this.settings.rules.filter(r => r.type === 'glob' && this.matchesGlob(path, r.pattern)));
    }

    // Command rules (for Bash tool)
    if (tool === 'Bash' && args.command) {
      const command = args.command as string;
      rules.push(...this.settings.rules.filter(r => r.type === 'command' && this.matchesCommand(command, r.pattern)));
    }

    return rules;
  }

  private matchesRule(
    rule: PermissionRule,
    tool: string,
    args: Record<string, unknown>,
    context?: { cwd?: string; file?: string; line?: number }
  ): boolean {
    switch (rule.type) {
      case 'tool':
        return this.matchesPattern(tool, rule.pattern);
      case 'path':
        const path = (context?.file || args.path || args.file_path || args.filePath) as string;
        return path ? this.matchesPath(path, rule.pattern) : false;
      case 'glob':
        const globPath = (context?.file || args.path || args.file_path || args.filePath) as string;
        return globPath ? this.matchesGlob(globPath, rule.pattern) : false;
      case 'command':
        if (tool !== 'Bash') return false;
        const command = args.command as string;
        return command ? this.matchesCommand(command, rule.pattern) : false;
      default:
        return false;
    }
  }

  private matchesPattern(value: string, pattern: string): boolean {
    // Exact match
    if (value === pattern) return true;
    // Wildcard match
    if (pattern === '*') return true;
    // Prefix match (e.g., "Bash:*" matches all Bash operations)
    if (pattern.endsWith(':*') && value.startsWith(pattern.slice(0, -1))) return true;
    // Contains match (e.g., "*dangerous*")
    if (pattern.startsWith('*') && pattern.endsWith('*')) {
      return value.includes(pattern.slice(1, -1));
    }
    return false;
  }

  private matchesPath(path: string, pattern: string): boolean {
    // Normalize paths
    const normalizedPath = path.replace(/\\/g, '/');
    const normalizedPattern = pattern.replace(/\\/g, '/');
    return normalizedPath === normalizedPattern || normalizedPath.startsWith(normalizedPattern + '/');
  }

  private matchesGlob(path: string, pattern: string): boolean {
    // Simple glob matching - convert glob to regex
    const regexPattern = pattern
      .replace(/\\/g, '\\\\')
      .replace(/\./g, '\\.')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(path);
  }

  private matchesCommand(command: string, pattern: string): boolean {
    // Match command patterns
    // pattern: "rm -rf" matches command "rm -rf /path"
    // pattern: "git*" matches "git status", "git commit", etc.
    if (pattern.endsWith('*')) {
      return command.startsWith(pattern.slice(0, -1));
    }
    return command.includes(pattern);
  }

  private getArgsSignature(args: Record<string, unknown>): string {
    // Create a signature of the arguments for session caching
    const keys = Object.keys(args).sort();
    return keys.map(k => `${k}:${JSON.stringify(args[k])}`).join('|');
  }

  private assessRisk(tool: string, args: Record<string, unknown>): 'low' | 'medium' | 'high' {
    // Simple risk assessment for auto mode
    if (SAFE_TOOLS.includes(tool)) return 'low';
    if (tool === 'Read') return 'low';

    if (tool === 'Bash') {
      const command = (args.command as string) || '';
      const dangerousPatterns = ['rm -rf', 'sudo', '>', '|', 'dd', 'mkfs', 'format'];
      if (dangerousPatterns.some(p => command.includes(p))) return 'high';
      if (command.startsWith('ls') || command.startsWith('cat') || command.startsWith('echo')) return 'low';
      return 'medium';
    }

    if (tool === 'Write' || tool === 'Edit') {
      const path = (args.file_path || args.path) as string;
      if (path) {
        const sensitivePatterns = ['.env', 'config', 'password', 'secret', 'key', 'token'];
        if (sensitivePatterns.some(p => path.toLowerCase().includes(p))) return 'high';
      }
      return 'medium';
    }

    if (DANGEROUS_TOOLS.includes(tool)) return 'high';

    return 'medium';
  }

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }
}

export { DANGEROUS_TOOLS, SAFE_TOOLS, PERMISSION_MODE_CONFIGS };
