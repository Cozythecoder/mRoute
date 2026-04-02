/**
 * Permissions Command
 * CLI interface for managing permissions
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output, select, confirm, input, number } from '../index.js';
import {
  PermissionManager,
  FilePermissionStorage,
  MemoryPermissionStorage,
  type PermissionMode,
  type PermissionRuleType,
  type PermissionDecision,
  PERMISSION_MODE_CONFIGS,
} from '@mroute/core';

function createManager(cwd: string) {
  const storage = new FilePermissionStorage(cwd);
  return new PermissionManager(storage);
}

export const permissionsCommand: Command = {
  name: 'permissions',
  description: 'Manage permission settings and approvals',
  aliases: ['perms', 'perm'],
  category: 'config',
  subcommands: [
    {
      name: 'mode',
      description: 'View or change permission mode',
      async action(ctx: CommandContext): Promise<CommandResult> {
        const manager = createManager(ctx.cwd);
        await manager.initialize();

        if (ctx.args.length === 0) {
          // Show current mode
          const currentMode = manager.getCurrentMode();
          const config = PERMISSION_MODE_CONFIGS[currentMode];

          output.writeln();
          output.writeln(output.bold('Current Permission Mode'));
          output.writeln(`  ${output.highlight(currentMode)}`);
          output.writeln(`  ${config.description}`);
          output.writeln();

          output.writeln(output.bold('Available Modes:'));
          for (const [mode, cfg] of Object.entries(PERMISSION_MODE_CONFIGS)) {
            const marker = mode === currentMode ? output.success(' → ') : '    ';
            output.writeln(`${marker}${output.highlight(mode.padEnd(20))} ${cfg.description}`);
          }
          output.writeln();

          return { success: true };
        }

        const newMode = ctx.args[0] as PermissionMode;
        if (!PERMISSION_MODE_CONFIGS[newMode]) {
          output.printError(`Invalid mode: ${newMode}`);
          output.writeln(`Valid modes: ${Object.keys(PERMISSION_MODE_CONFIGS).join(', ')}`);
          return { success: false, exitCode: 1 };
        }

        await manager.setMode(newMode);
        output.printSuccess(`Permission mode set to "${newMode}"`);

        return { success: true };
      },
    },
    {
      name: 'list',
      description: 'List permission rules',
      aliases: ['ls'],
      options: [
        {
          name: 'type',
          short: 't',
          description: 'Filter by rule type',
          type: 'string',
        },
      ],
      async action(ctx: CommandContext): Promise<CommandResult> {
        const manager = createManager(ctx.cwd);
        await manager.initialize();

        const rules = await manager.getRules();

        if (rules.length === 0) {
          output.writeln(output.dim('No permission rules configured.'));
          return { success: true };
        }

        // Filter by type if specified
        let filtered = rules;
        if (ctx.flags.type) {
          filtered = rules.filter(r => r.type === ctx.flags.type);
        }

        // Sort by priority (highest first)
        filtered.sort((a, b) => b.priority - a.priority);

        output.writeln();
        output.writeln(output.bold(`Permission Rules (${filtered.length}):`));
        output.writeln();

        for (const rule of filtered) {
          const status = rule.enabled ? output.success('✓') : output.error('✗');
          const decision = output.highlight(rule.decision.toUpperCase().padEnd(6));
          const type = output.dim(rule.type.padEnd(8));
          output.writeln(`  ${status} [${decision}] ${type} ${rule.name}`);
          output.writeln(`      Pattern: ${output.highlight(rule.pattern)}`);
          if (rule.description) {
            output.writeln(`      ${output.dim(rule.description)}`);
          }
          output.writeln(`      Priority: ${rule.priority}${rule.scope ? ` | Scope: ${rule.scope}` : ''}`);
          output.writeln();
        }

        return { success: true };
      },
    },
    {
      name: 'add',
      description: 'Add a permission rule',
      async action(ctx: CommandContext): Promise<CommandResult> {
        const manager = createManager(ctx.cwd);
        await manager.initialize();

        if (!ctx.interactive) {
          // Non-interactive mode - require all args
          const name = ctx.flags.name as string;
          const type = ctx.flags.type as PermissionRuleType;
          const pattern = ctx.flags.pattern as string;
          const decision = ctx.flags.decision as PermissionDecision;

          if (!name || !type || !pattern || !decision) {
            output.printError('Missing required flags: --name, --type, --pattern, --decision');
            return { success: false, exitCode: 1 };
          }

          const rule = await manager.addRule({
            name,
            type,
            pattern,
            decision,
            description: ctx.flags.description as string,
            enabled: ctx.flags.enabled !== 'false',
            priority: parseInt(ctx.flags.priority as string) || 0,
            scope: (ctx.flags.scope as 'global' | 'project' | 'session') || 'project',
          });

          output.printSuccess(`Created rule "${rule.name}" (${rule.id})`);
          return { success: true };
        }

        // Interactive mode
        output.writeln(output.bold('Add Permission Rule'));
        output.writeln();

        const name = await input({
          message: 'Rule name:',
          validate: (v) => v.length > 0 || 'Name is required',
        });

        const type = await select<PermissionRuleType>({
          message: 'Rule type:',
          options: [
            { value: 'tool', label: 'Tool', hint: 'Match by tool name (Edit, Bash, etc.)' },
            { value: 'path', label: 'Path', hint: 'Match by file/directory path' },
            { value: 'glob', label: 'Glob', hint: 'Match by glob pattern (*.js, src/**)' },
            { value: 'command', label: 'Command', hint: 'Match by command pattern for Bash' },
          ],
        });

        let patternHint = '';
        switch (type) {
          case 'tool':
            patternHint = 'Tool name (e.g., Edit, Bash, Write) or * for all';
            break;
          case 'path':
            patternHint = 'File/directory path (e.g., /src or /home/user/project)';
            break;
          case 'glob':
            patternHint = 'Glob pattern (e.g., src/**/*.ts or *.config.js)';
            break;
          case 'command':
            patternHint = 'Command pattern (e.g., git*, npm run*, rm -rf*)';
            break;
        }

        const pattern = await input({
          message: `Pattern (${patternHint}):`,
          validate: (v) => v.length > 0 || 'Pattern is required',
        });

        const decision = await select<PermissionDecision>({
          message: 'Decision when matched:',
          options: [
            { value: 'allow', label: 'Allow', hint: 'Automatically approve' },
            { value: 'deny', label: 'Deny', hint: 'Automatically deny' },
            { value: 'ask', label: 'Ask', hint: 'Prompt for approval' },
          ],
        });

        const description = await input({
          message: 'Description (optional):',
        });

        const priority = await number({
          message: 'Priority (higher = evaluated first):',
          default: 0,
        }) || 0;

        const scope = await select<'project' | 'global' | 'session'>({
          message: 'Rule scope:',
          options: [
            { value: 'project', label: 'Project', hint: 'Apply to current project only' },
            { value: 'global', label: 'Global', hint: 'Apply to all projects' },
            { value: 'session', label: 'Session', hint: 'Apply only to this session' },
          ],
        });

        const enabled = await confirm({
          message: 'Enable this rule?',
          default: true,
        });

        const rule = await manager.addRule({
          name,
          type,
          pattern,
          decision,
          description: description || undefined,
          enabled,
          priority,
          scope,
        });

        output.writeln();
        output.printSuccess(`Created rule "${rule.name}" (${rule.id})`);

        return { success: true };
      },
    },
    {
      name: 'remove',
      description: 'Remove a permission rule',
      aliases: ['rm', 'delete'],
      options: [
        {
          name: 'id',
          short: 'i',
          description: 'Rule ID to remove',
          type: 'string',
        },
        {
          name: 'yes',
          short: 'y',
          description: 'Skip confirmation',
          type: 'boolean',
        },
      ],
      async action(ctx: CommandContext): Promise<CommandResult> {
        const manager = createManager(ctx.cwd);
        await manager.initialize();

        let ruleId = ctx.flags.id as string;

        if (!ruleId && ctx.interactive) {
          const rules = await manager.getRules();
          if (rules.length === 0) {
            output.printError('No rules to remove');
            return { success: false, exitCode: 1 };
          }

          ruleId = await select({
            message: 'Select rule to remove:',
            options: rules.map(r => ({
              value: r.id,
              label: r.name,
              hint: `${r.type}: ${r.pattern} → ${r.decision}`,
            })),
          });
        }

        if (!ruleId) {
          output.printError('Rule ID required (--id <id>)');
          return { success: false, exitCode: 1 };
        }

        const rule = await manager.getRuleById(ruleId);
        if (!rule) {
          output.printError(`Rule "${ruleId}" not found`);
          return { success: false, exitCode: 1 };
        }

        const skipConfirm = ctx.flags.yes === true;
        if (!skipConfirm) {
          const confirmed = await confirm({
            message: `Remove rule "${rule.name}"?`,
            default: false,
          });

          if (!confirmed) {
            output.writeln(output.dim('Cancelled'));
            return { success: true };
          }
        }

        const success = await manager.removeRule(ruleId);
        if (success) {
          output.printSuccess(`Removed rule "${rule.name}"`);
        } else {
          output.printError(`Failed to remove rule "${ruleId}"`);
          return { success: false };
        }

        return { success: true };
      },
    },
    {
      name: 'pending',
      description: 'List and manage pending approvals',
      aliases: ['queue', 'approvals'],
      subcommands: [
        {
          name: 'list',
          description: 'List pending approvals',
          async action(ctx: CommandContext): Promise<CommandResult> {
            const manager = createManager(ctx.cwd);
            await manager.initialize();

            const pending = await manager.getPendingApprovals();

            if (pending.length === 0) {
              output.writeln(output.dim('No pending approvals.'));
              return { success: true };
            }

            output.writeln();
            output.writeln(output.bold(`Pending Approvals (${pending.length}):`));
            output.writeln();

            for (const approval of pending) {
              output.writeln(`  ${output.highlight(approval.id.slice(0, 8))} ${output.highlight(approval.request.tool)}`);
              output.writeln(`    ${approval.request.description}`);
              output.writeln(`    ${output.dim(`Requested: ${new Date(approval.requestedAt).toLocaleString()}`)}`);
              if (approval.autoExpireAt) {
                output.writeln(`    ${output.error(`Expires: ${new Date(approval.autoExpireAt).toLocaleString()}`)}`);
              }
              output.writeln();
            }

            return { success: true };
          },
        },
        {
          name: 'approve',
          description: 'Approve a pending request',
          options: [
            {
              name: 'id',
              short: 'i',
              description: 'Approval ID',
              type: 'string',
              required: true,
            },
          ],
          async action(ctx: CommandContext): Promise<CommandResult> {
            const manager = createManager(ctx.cwd);
            await manager.initialize();

            const approvalId = ctx.flags.id as string;

            if (!approvalId) {
              output.printError('Approval ID required (--id <id>)');
              return { success: false, exitCode: 1 };
            }

            const approval = await manager.approveRequest(approvalId);
            if (approval) {
              output.printSuccess(`Approved request ${approvalId.slice(0, 8)}`);
            } else {
              output.printError(`Approval "${approvalId}" not found or already decided`);
              return { success: false, exitCode: 1 };
            }

            return { success: true };
          },
        },
        {
          name: 'deny',
          description: 'Deny a pending request',
          options: [
            {
              name: 'id',
              short: 'i',
              description: 'Approval ID',
              type: 'string',
              required: true,
            },
          ],
          async action(ctx: CommandContext): Promise<CommandResult> {
            const manager = createManager(ctx.cwd);
            await manager.initialize();

            const approvalId = ctx.flags.id as string;

            if (!approvalId) {
              output.printError('Approval ID required (--id <id>)');
              return { success: false, exitCode: 1 };
            }

            const approval = await manager.denyRequest(approvalId);
            if (approval) {
              output.printSuccess(`Denied request ${approvalId.slice(0, 8)}`);
            } else {
              output.printError(`Approval "${approvalId}" not found or already decided`);
              return { success: false, exitCode: 1 };
            }

            return { success: true };
          },
        },
      ],
    },
    {
      name: 'check',
      description: 'Check if an operation would be allowed',
      async action(ctx: CommandContext): Promise<CommandResult> {
        const manager = createManager(ctx.cwd);
        await manager.initialize();

        const tool = ctx.args[0];
        if (!tool) {
          output.printError('Tool name required (e.g., permissions check Edit)');
          return { success: false, exitCode: 1 };
        }

        let args: Record<string, unknown> = {};
        if (ctx.flags.args) {
          try {
            args = JSON.parse(ctx.flags.args as string);
          } catch {
            output.printError('Invalid JSON in --args flag');
            return { success: false, exitCode: 1 };
          }
        }

        const result = await manager.checkPermission(tool, args, {
          cwd: ctx.cwd,
        });

        output.writeln();
        output.writeln(output.bold(`Permission Check: ${tool}`));
        output.writeln(`  Decision: ${output.highlight(result.decision.toUpperCase())}`);
        output.writeln(`  Reason: ${result.reason}`);
        if (result.rule) {
          output.writeln(`  Matched Rule: ${result.rule.name} (${result.rule.decision})`);
        }
        output.writeln();

        return { success: true, data: result };
      },
    },
    {
      name: 'history',
      description: 'Show permission decision history',
      options: [
        {
          name: 'limit',
          short: 'n',
          description: 'Number of records to show',
          type: 'number',
          default: 20,
        },
      ],
      async action(ctx: CommandContext): Promise<CommandResult> {
        const manager = createManager(ctx.cwd);
        await manager.initialize();

        const limit = (ctx.flags.limit as number) || 20;
        const history = await manager.getDecisionHistory(limit);

        if (history.length === 0) {
          output.writeln(output.dim('No decision history.'));
          return { success: true };
        }

        output.writeln();
        output.writeln(output.bold(`Decision History (last ${history.length}):`));
        output.writeln();

        for (const record of history) {
          const decision = record.decision === 'allow'
            ? output.success('ALLOW')
            : record.decision === 'deny'
              ? output.error('DENY')
              : output.highlight('ASK');

          output.writeln(`  ${output.dim(new Date(record.timestamp).toLocaleString())} [${decision}] ${record.tool}`);
          output.writeln(`    Mode: ${record.mode}${record.ruleId ? ` | Rule: ${record.ruleId.slice(0, 8)}` : ''}`);
        }

        output.writeln();

        return { success: true };
      },
    },
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    // Default action - show current mode and help
    const manager = createManager(ctx.cwd);
    await manager.initialize();

    const currentMode = manager.getCurrentMode();
    const config = PERMISSION_MODE_CONFIGS[currentMode];

    output.writeln();
    output.writeln(output.bold('mRoute Permissions'));
    output.writeln();

    output.writeln(output.bold('Current Mode:'));
    output.writeln(`  ${output.highlight(currentMode)}`);
    output.writeln(`  ${config.description}`);
    output.writeln();

    const rules = await manager.getRules();
    const pending = await manager.getPendingApprovals();

    output.writeln(output.bold('Summary:'));
    output.writeln(`  Rules: ${output.highlight(String(rules.length))}`);
    output.writeln(`  Pending Approvals: ${output.highlight(String(pending.length))}`);
    output.writeln();

    output.writeln(output.bold('Subcommands:'));
    output.writeln(`  ${output.highlight('mode')} [name]     View or change permission mode`);
    output.writeln(`  ${output.highlight('list')}           List permission rules`);
    output.writeln(`  ${output.highlight('add')}            Add a permission rule`);
    output.writeln(`  ${output.highlight('remove')} <id>    Remove a permission rule`);
    output.writeln(`  ${output.highlight('pending')}        List and manage pending approvals`);
    output.writeln(`  ${output.highlight('check')} <tool>   Check if an operation would be allowed`);
    output.writeln(`  ${output.highlight('history')}        Show decision history`);
    output.writeln();

    output.writeln(output.dim('Run "mroute permissions <subcommand> --help" for more info'));
    output.writeln();

    return { success: true };
  },
};
