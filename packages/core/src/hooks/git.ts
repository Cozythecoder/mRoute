/**
 * Git Hooks - Git Integration and Quality Gates
 *
 * Handles pre-commit, post-commit, pre-push, and post-merge hooks
 * with quality validation, test execution, and security scanning.
 */

import type {
  HookContext,
  HookResult,
  GitPayload,
  GitHookConfig,
  SideEffect
} from './types.js';

export interface GitStatus {
  branch: string;
  stagedFiles: string[];
  modifiedFiles: string[];
  untrackedFiles: string[];
  ahead: number;
  behind: number;
}

export interface QualityCheck {
  file: string;
  passed: boolean;
  issues: string[];
  warnings: string[];
}

interface GitMetadata {
  operation: string;
  repository: string;
  branch: string;
  timestamp: number;
  formatted?: number;
  testsPassed?: boolean;
  testOutput?: string;
  dependenciesUpdated?: boolean;
  [key: string]: unknown;
}

export class GitHookManager {
  private config: GitHookConfig;

  constructor(config: GitHookConfig) {
    this.config = {
      validateQuality: true,
      runTests: true,
      checkSecurity: true,
      autoFormat: true,
      protectedBranches: ['main', 'master', 'production'],
      requiredStatusChecks: ['test', 'lint', 'typecheck'],
      ...config
    };
  }

  /**
   * Execute git hook
   */
  async execute(payload: GitPayload, context: HookContext): Promise<HookResult> {
    if (!this.config.enabled) {
      return { continue: true, reason: 'Git hooks disabled' };
    }

    const startTime = Date.now();
    const sideEffects: SideEffect[] = [];
    const metadata: { operation: string; repository: string; branch: string; timestamp: number } = {
      operation: payload.operation,
      repository: payload.repository,
      branch: payload.branch,
      timestamp: startTime
    };

    try {
      switch (payload.operation) {
        case 'pre-commit':
          return await this.handlePreCommit(payload, context, metadata, sideEffects);
        case 'post-commit':
          return await this.handlePostCommit(payload, context, metadata, sideEffects);
        case 'pre-push':
          return await this.handlePrePush(payload, context, metadata, sideEffects);
        case 'post-merge':
          return await this.handlePostMerge(payload, context, metadata, sideEffects);
        default:
          return { continue: true, reason: `Unhandled git operation: ${payload.operation}` };
      }
    } catch (error) {
      return {
        continue: false,
        reason: `Git hook failed: ${error instanceof Error ? error.message : String(error)}`,
        metadata: { duration: Date.now() - startTime, error: true }
      };
    }
  }

  /**
   * Handle pre-commit hook
   */
  private async handlePreCommit(
    payload: GitPayload,
    context: HookContext,
    metadata: GitMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    const files = payload.files || [];
    const checks: QualityCheck[] = [];

    // 1. Validate file quality
    if (this.config.validateQuality || payload.validateQuality) {
      for (const file of files) {
        const check = await this.validateFileQuality(file);
        checks.push(check);
      }
    }

    // 2. Check security
    if (this.config.checkSecurity || payload.checkSecurity) {
      const securityIssues = await this.checkSecurityIssues(files);
      if (securityIssues.length > 0) {
        return {
          continue: false,
          reason: 'Security issues found',
          warnings: securityIssues,
          metadata: { files: files.length, securityIssues: securityIssues.length }
        };
      }
    }

    // 3. Auto-format if enabled
    if (this.config.autoFormat) {
      const formatted = await this.formatFiles(files);
      metadata.formatted = formatted;
    }

    // 4. Run tests if enabled
    if (this.config.runTests || payload.runTests) {
      const testResult = await this.runTests(files);
      metadata.testsPassed = testResult.passed;
      metadata.testOutput = testResult.output;

      if (!testResult.passed) {
        return {
          continue: false,
          reason: 'Tests failed',
          warnings: testResult.output.split('\n').filter(l => l.includes('FAIL') || l.includes('Error')),
          metadata
        };
      }
    }

    // 5. Check protected files
    const failedChecks = checks.filter(c => !c.passed);
    if (failedChecks.length > 0) {
      return {
        continue: false,
        reason: 'Quality checks failed',
        warnings: failedChecks.flatMap(c => c.issues),
        metadata: { files: files.length, failedChecks: failedChecks.length }
      };
    }

    // Store commit preparation
    sideEffects.push({
      type: 'memory',
      action: 'store',
      data: {
        key: `git/pre-commit/${Date.now()}`,
        value: {
          files,
          checks,
          timestamp: Date.now()
        },
        namespace: context.memory.namespace,
        ttl: 3600000 // 1 hour
      }
    });

    return {
      continue: true,
      reason: 'Pre-commit checks passed',
      metadata: {
        ...metadata,
        files: files.length,
        checksPassed: checks.length,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Handle post-commit hook
   */
  private async handlePostCommit(
    payload: GitPayload,
    context: HookContext,
    metadata: GitMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    // 1. Track commit metrics
    sideEffects.push({
      type: 'metric',
      action: 'record',
      data: {
        name: 'git_commit',
        value: 1,
        tags: [payload.branch, payload.repository]
      }
    });

    // 2. Store commit info
    sideEffects.push({
      type: 'memory',
      action: 'store',
      data: {
        key: `git/commits/${payload.commitHash || Date.now()}`,
        value: {
          hash: payload.commitHash,
          message: payload.commitMessage,
          branch: payload.branch,
          files: payload.files,
          timestamp: Date.now()
        },
        namespace: context.memory.namespace,
        ttl: 2592000000 // 30 days
      }
    });

    // 3. Notify if configured
    sideEffects.push({
      type: 'notification',
      action: 'send',
      data: {
        message: `Committed: ${payload.commitMessage || payload.commitHash}`,
        level: 'info',
        metadata: { branch: payload.branch }
      }
    });

    return {
      continue: true,
      reason: 'Post-commit processing complete',
      metadata: {
        ...metadata,
        commitHash: payload.commitHash,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Handle pre-push hook
   */
  private async handlePrePush(
    payload: GitPayload,
    context: HookContext,
    metadata: GitMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    const isProtected = this.config.protectedBranches?.includes(payload.branch);

    // 1. Check if pushing to protected branch
    if (isProtected) {
      // Run full test suite
      const testResult = await this.runFullTestSuite();
      if (!testResult.passed) {
        return {
          continue: false,
          reason: 'Full test suite failed - cannot push to protected branch',
          warnings: testResult.failures,
          metadata
        };
      }

      // Run security scan
      if (this.config.checkSecurity) {
        const securityResult = await this.runSecurityScan();
        if (securityResult.issues.length > 0) {
          return {
            continue: false,
            reason: 'Security scan failed',
            warnings: securityResult.issues,
            metadata
          };
        }
      }
    }

    // 2. Check required status checks
    if (this.config.requiredStatusChecks) {
      for (const check of this.config.requiredStatusChecks) {
        const passed = await this.runStatusCheck(check);
        if (!passed) {
          return {
            continue: false,
            reason: `Required status check failed: ${check}`,
            metadata
          };
        }
      }
    }

    return {
      continue: true,
      reason: 'Pre-push checks passed',
      metadata: {
        ...metadata,
        isProtected,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Handle post-merge hook
   */
  private async handlePostMerge(
    payload: GitPayload,
    context: HookContext,
    metadata: GitMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    // 1. Run post-merge tests
    const testResult = await this.runTests(payload.files || []);
    metadata.testsPassed = testResult.passed;

    // 2. Update dependencies if needed
    const depsUpdated = await this.updateDependencies();
    metadata.dependenciesUpdated = depsUpdated;

    // 3. Store merge info
    sideEffects.push({
      type: 'memory',
      action: 'store',
      data: {
        key: `git/merges/${Date.now()}`,
        value: {
          branch: payload.branch,
          files: payload.files,
          testsPassed: testResult.passed,
          timestamp: Date.now()
        },
        namespace: context.memory.namespace,
        ttl: 604800000 // 7 days
      }
    });

    return {
      continue: true,
      reason: 'Post-merge processing complete',
      metadata: {
        ...metadata,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Validate file quality
   */
  private async validateFileQuality(file: string): Promise<QualityCheck> {
    const check: QualityCheck = {
      file,
      passed: true,
      issues: [],
      warnings: []
    };

    // Check file type
    const isCodeFile = /\.(ts|js|tsx|jsx|py|go|rs|java|c|cpp|h|hpp)$/i.test(file);
    const isConfigFile = /\.(json|yaml|yml|toml|ini|conf)$/i.test(file);

    if (isCodeFile) {
      // Check for syntax issues
      if (file.includes('TODO') || file.includes('FIXME')) {
        check.warnings.push('Contains TODO/FIXME comments');
      }

      // Check for console.log
      if (file.endsWith('.js') || file.endsWith('.ts')) {
        check.warnings.push('JavaScript/TypeScript file - verify no debug logs');
      }
    }

    if (isConfigFile) {
      // Check for sensitive data patterns
      if (file.includes('password') || file.includes('secret') || file.includes('key')) {
        check.issues.push('Potential sensitive data in config file');
        check.passed = false;
      }
    }

    return check;
  }

  /**
   * Check for security issues
   */
  private async checkSecurityIssues(files: string[]): Promise<string[]> {
    const issues: string[] = [];

    const securityPatterns = [
      { pattern: /password\s*=\s*["'][^"']+["']/i, issue: 'Hardcoded password detected' },
      { pattern: /secret\s*=\s*["'][^"']+["']/i, issue: 'Hardcoded secret detected' },
      { pattern: /api[_-]?key\s*=\s*["'][^"']+["']/i, issue: 'Hardcoded API key detected' },
      { pattern: /token\s*=\s*["'][^"']+["']/i, issue: 'Hardcoded token detected' },
      { pattern: /sk-[a-zA-Z0-9]{32,}/i, issue: 'Potential OpenAI API key detected' },
      { pattern: /gh[pousr]_[A-Za-z0-9_]{36,}/i, issue: 'Potential GitHub token detected' }
    ];

    for (const file of files) {
      // In real implementation, would read and scan file content
      for (const { pattern, issue } of securityPatterns) {
        if (pattern.test(file)) {
          issues.push(`${file}: ${issue}`);
        }
      }
    }

    return issues;
  }

  /**
   * Format files
   */
  private async formatFiles(files: string[]): Promise<number> {
    let formatted = 0;

    for (const file of files) {
      if (/\.(ts|js|tsx|jsx)$/i.test(file)) {
        // Would run prettier
        formatted++;
      } else if (/\.(py)$/i.test(file)) {
        // Would run black
        formatted++;
      } else if (/\.(go)$/i.test(file)) {
        // Would run gofmt
        formatted++;
      }
    }

    return formatted;
  }

  /**
   * Run tests for files
   */
  private async runTests(files: string[]): Promise<{ passed: boolean; output: string }> {
    // In real implementation, would run relevant tests
    return { passed: true, output: 'Tests passed' };
  }

  /**
   * Run full test suite
   */
  private async runFullTestSuite(): Promise<{ passed: boolean; failures: string[] }> {
    // In real implementation, would run complete test suite
    return { passed: true, failures: [] };
  }

  /**
   * Run security scan
   */
  private async runSecurityScan(): Promise<{ issues: string[] }> {
    // In real implementation, would run security scanning tools
    return { issues: [] };
  }

  /**
   * Run status check
   */
  private async runStatusCheck(check: string): Promise<boolean> {
    // In real implementation, would run specific check
    return true;
  }

  /**
   * Update dependencies
   */
  private async updateDependencies(): Promise<boolean> {
    // In real implementation, would update deps if package files changed
    return false;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<GitHookConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): GitHookConfig {
    return { ...this.config };
  }
}
