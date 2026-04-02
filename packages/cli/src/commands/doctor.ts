/**
 * mRoute CLI - Doctor Command
 * System diagnostics and health checks
 */

import { access } from 'node:fs/promises';
import { join } from 'node:path';
import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';

interface HealthCheck {
  name: string;
  status: 'ok' | 'warning' | 'error';
  message: string;
  fixable?: boolean;
}

async function runHealthChecks(cwd: string): Promise<HealthCheck[]> {
  const checks: HealthCheck[] = [];

  // Node.js version
  const nodeVersion = process.version;
  const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0] || '0', 10);
  checks.push({
    name: 'Node.js',
    status: majorVersion >= 18 ? 'ok' : 'warning',
    message: `Version ${nodeVersion}`,
  });

  // Git
  try {
    const { execSync } = await import('child_process');
    const gitVersion = execSync('git --version', { encoding: 'utf8' }).trim();
    checks.push({
      name: 'Git',
      status: 'ok',
      message: gitVersion,
    });
  } catch {
    checks.push({
      name: 'Git',
      status: 'warning',
      message: 'Not installed',
      fixable: false,
    });
  }

  // API keys
  const hasAnthropic = !!process.env.ANTHROPIC_API_KEY;
  const hasOpenAI = !!process.env.OPENAI_API_KEY;

  if (hasAnthropic || hasOpenAI) {
    checks.push({
      name: 'API Keys',
      status: 'ok',
      message: `Anthropic: ${hasAnthropic ? 'yes' : 'no'}, OpenAI: ${hasOpenAI ? 'yes' : 'no'}`,
    });
  } else {
    checks.push({
      name: 'API Keys',
      status: 'error',
      message: 'No API keys configured',
      fixable: true,
    });
  }

  // mRoute initialization
  try {
    await access(join(cwd, '.mroute'));
    checks.push({
      name: 'mRoute Config',
      status: 'ok',
      message: 'Initialized',
    });
  } catch {
    checks.push({
      name: 'mRoute Config',
      status: 'warning',
      message: 'Not initialized',
      fixable: true,
    });
  }

  // Memory
  try {
    await access(join(cwd, '.mroute', 'memory'));
    checks.push({
      name: 'Memory',
      status: 'ok',
      message: 'Ready',
    });
  } catch {
    checks.push({
      name: 'Memory',
      status: 'warning',
      message: 'Not initialized',
      fixable: true,
    });
  }

  return checks;
}

async function doctorAction(ctx: CommandContext): Promise<CommandResult> {
  const spinner = output.createSpinner({ text: 'Running health checks...' });
  spinner.start();

  const checks = await runHealthChecks(ctx.cwd);
  const okCount = checks.filter(c => c.status === 'ok').length;
  const warningCount = checks.filter(c => c.status === 'warning').length;
  const errorCount = checks.filter(c => c.status === 'error').length;

  spinner.stop();

  if (ctx.flags.json) {
    return {
      success: errorCount === 0,
      data: { checks, summary: { ok: okCount, warning: warningCount, error: errorCount } },
    };
  }

  output.writeln(output.bold('Health Check Results'));
  output.writeln();

  for (const check of checks) {
    const icon = check.status === 'ok' ? output.success('✓') :
                 check.status === 'warning' ? output.warning('⚠') :
                 output.error('✗');
    const status = check.status === 'ok' ? output.dim(check.status) :
                   check.status === 'warning' ? output.warning(check.status) :
                   output.error(check.status);

    output.writeln(`${icon} ${output.bold(check.name)}: ${check.message} ${status}`);
  }

  output.writeln();
  output.writeln(`${output.success('✓')} ${okCount} passed, ${output.warning(String(warningCount))} warnings, ${errorCount > 0 ? output.error(String(errorCount)) : output.dim(String(errorCount))} errors`);

  // Auto-fix if requested
  if (ctx.flags.fix && errorCount > 0) {
    output.writeln();
    output.writeln(output.bold('Attempting to fix issues...'));
    output.printInfo('Some issues require manual configuration');
    output.printInfo('Run mroute init --wizard to initialize the project');
  }

  return { success: errorCount === 0, data: { checks } };
}

export const doctorCommand: Command = {
  name: 'doctor',
  description: 'System diagnostics and health checks',
  category: 'utility',
  options: [
    { name: 'fix', description: 'Attempt to fix issues', type: 'boolean' },
    { name: 'json', description: 'Output in JSON', type: 'boolean' },
  ],
  examples: [
    { command: 'mroute doctor', description: 'Run diagnostics' },
    { command: 'mroute doctor --fix', description: 'Fix issues automatically' },
  ],
  action: doctorAction,
};
