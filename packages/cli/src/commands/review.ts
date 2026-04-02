/**
 * mRoute CLI - Review Commands
 * /review and /ultrareview for PR analysis
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output, Spinner } from '../output.js';
import { input, confirm, select } from '../prompt.js';
import { execSync } from 'node:child_process';
import { MRoute } from 'mroute';

// Review cache for storing results
const reviewCache = new Map<string, ReviewResult>();

interface ReviewResult {
  id: string;
  prNumber: number;
  repo: string;
  summary: string;
  findings: ReviewFinding[];
  issues: ReviewIssue[];
  suggestions: ReviewSuggestion[];
  completedAt: Date;
}

interface ReviewFinding {
  type: 'security' | 'performance' | 'maintainability' | 'correctness' | 'style';
  severity: 'critical' | 'high' | 'medium' | 'low';
  file?: string;
  line?: number;
  message: string;
  description?: string;
}

interface ReviewIssue {
  id: string;
  type: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  file: string;
  line?: number;
  message: string;
  description: string;
}

interface ReviewSuggestion {
  id: string;
  category: string;
  priority: 'high' | 'medium' | 'low';
  description: string;
  benefit: string;
}

async function getCurrentPrInfo(): Promise<{ number: number; repo: string; branch: string } | null> {
  try {
    // Check if we're in a PR
    const prInfo = execSync('gh pr view --json number,headRepository,name --jq ".number, .headRepository.name, .headRefName" 2>/dev/null', {
      encoding: 'utf-8',
      cwd: process.cwd()
    }).trim().split('\n');

    if (prInfo.length >= 2) {
      return {
        number: parseInt(prInfo[0]!, 10),
        repo: prInfo[1]!,
        branch: prInfo[2] || 'unknown'
      };
    }
  } catch {
    // Not in a PR context
  }
  return null;
}

async function getPrDiff(prNumber: number, repo?: string): Promise<{ diff: string; title: string; description: string }> {
  const cmd = repo
    ? `gh pr diff ${prNumber} -R ${repo}`
    : `gh pr diff ${prNumber}`;

  const infoCmd = repo
    ? `gh pr view ${prNumber} -R ${repo} --json title,body`
    : `gh pr view ${prNumber} --json title,body`;

  const diff = execSync(cmd, { encoding: 'utf-8', cwd: process.cwd() });
  const info = JSON.parse(execSync(infoCmd, { encoding: 'utf-8', cwd: process.cwd() }));

  return {
    diff,
    title: info.title || 'Unknown PR',
    description: info.body || ''
  };
}

async function analyzePr(
  client: MRoute,
  diff: string,
  title: string,
  description: string,
  deep: boolean,
  focus?: string[]
): Promise<ReviewResult> {
  const focusAreas = focus?.length
    ? `Focus areas: ${focus.join(', ')}`
    : 'Focus on: security vulnerabilities, performance issues, maintainability concerns, correctness bugs, and code style';

  const depthPrompt = deep
    ? 'You are conducting an EXTREMELY THOROUGH code review (ultra-review). Analyze every line carefully. Look for subtle bugs, edge cases, security vulnerabilities, performance bottlenecks, and architectural issues. Be pedantic and exhaustive.'
    : 'You are conducting a standard code review. Identify significant issues, security concerns, and improvements.';

  const prompt = `${depthPrompt}

Review this pull request:

Title: ${title}
Description: ${description}

${focusAreas}

Diff:
${diff}

Provide a comprehensive review in this JSON format:
{
  "summary": "Overall assessment (2-4 sentences)",
  "findings": [
    {
      "type": "security|performance|maintainability|correctness|style",
      "severity": "critical|high|medium|low",
      "file": "filename.ext",
      "line": 123,
      "message": "Brief description",
      "description": "Detailed explanation"
    }
  ],
  "issues": [
    {
      "id": "issue-1",
      "type": "security|bug|performance|style|documentation",
      "severity": "critical|high|medium|low",
      "file": "filename.ext",
      "line": 123,
      "message": "Issue summary",
      "description": "Detailed description with impact"
    }
  ],
  "suggestions": [
    {
      "id": "sugg-1",
      "category": "refactoring|optimization|documentation|testing|architecture",
      "priority": "high|medium|low",
      "description": "What to improve",
      "benefit": "Why this helps"
    }
  ]
}

Critical = Must fix before merge
High = Should fix before merge
Medium = Fix when convenient
Low = Nice to have

Return ONLY valid JSON, no markdown formatting.`;

  const spinner = new Spinner(deep ? 'Running deep analysis...' : 'Analyzing PR...', output);
  spinner.start();

  try {
    const response = await client.chat({
      messages: [{ role: 'user', content: prompt }],
      provider: 'anthropic',
      model: deep ? 'claude-3-opus-20240229' : 'claude-3-5-sonnet-20241022',
      temperature: 0.2,
      maxTokens: 4000
    });

    spinner.stop();

    let result: Partial<ReviewResult> = {};

    try {
      const content = response.content || '{}';
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        result = JSON.parse(jsonMatch[0]);
      }
    } catch {
      // Fallback: use raw content as summary
      result.summary = response.content || 'Failed to parse structured review';
      result.findings = [];
      result.issues = [];
      result.suggestions = [];
    }

    return {
      id: `review-${Date.now()}`,
      prNumber: 0, // Will be set by caller
      repo: '', // Will be set by caller
      summary: result.summary || 'No summary provided',
      findings: result.findings || [],
      issues: result.issues || [],
      suggestions: result.suggestions || [],
      completedAt: new Date()
    };
  } catch (error) {
    spinner.stop();
    throw error;
  }
}

function printReview(result: ReviewResult, deep: boolean): void {
  output.writeln();
  output.writeln(output.bold('='.repeat(60)));
  output.writeln(output.bold(deep ? 'ULTRA REVIEW RESULTS' : 'CODE REVIEW RESULTS'));
  output.writeln(output.bold('='.repeat(60)));
  output.writeln();

  // Summary
  output.writeln(output.bold('Summary:'));
  output.writeln(result.summary);
  output.writeln();

  // Statistics
  const critical = result.findings.filter(f => f.severity === 'critical').length +
                   result.issues.filter(i => i.severity === 'critical').length;
  const high = result.findings.filter(f => f.severity === 'high').length +
               result.issues.filter(i => i.severity === 'high').length;
  const medium = result.findings.filter(f => f.severity === 'medium').length +
                 result.issues.filter(i => i.severity === 'medium').length;

  output.writeln(output.bold('Findings Summary:'));
  if (critical > 0) output.writeln(`  ${output.error(`Critical: ${critical}`)}`);
  if (high > 0) output.writeln(`  ${output.error(`High: ${high}`)}`);
  if (medium > 0) output.writeln(`  ${output.warning(`Medium: ${medium}`)}`);
  output.writeln(`  ${output.success(`Suggestions: ${result.suggestions.length}`)}`);
  output.writeln();

  // Critical findings
  if (critical > 0) {
    output.writeln(output.bold(output.error('CRITICAL ISSUES (Must fix):')));
    output.writeln(output.error('-'.repeat(60)));
    for (const finding of result.findings.filter(f => f.severity === 'critical')) {
      output.writeln(`  ${output.error('[CRITICAL]')} ${finding.file || 'General'}${finding.line ? `:${finding.line}` : ''}`);
      output.writeln(`    ${finding.message}`);
      if (finding.description) {
        output.writeln(`    ${output.dim(finding.description)}`);
      }
      output.writeln();
    }
    for (const issue of result.issues.filter(i => i.severity === 'critical')) {
      output.writeln(`  ${output.error('[CRITICAL]')} ${issue.file}${issue.line ? `:${issue.line}` : ''}`);
      output.writeln(`    ${issue.message}`);
      output.writeln(`    ${output.dim(issue.description)}`);
      output.writeln();
    }
  }

  // High findings
  if (high > 0) {
    output.writeln(output.bold(output.warning('HIGH PRIORITY (Should fix):')));
    output.writeln(output.warning('-'.repeat(60)));
    for (const finding of result.findings.filter(f => f.severity === 'high')) {
      output.writeln(`  ${output.warning('[HIGH]')} ${finding.file || 'General'}${finding.line ? `:${finding.line}` : ''}`);
      output.writeln(`    ${finding.message}`);
      output.writeln();
    }
    for (const issue of result.issues.filter(i => i.severity === 'high')) {
      output.writeln(`  ${output.warning('[HIGH]')} ${issue.file}${issue.line ? `:${issue.line}` : ''}`);
      output.writeln(`    ${issue.message}`);
      output.writeln();
    }
  }

  // Other findings
  const others = [
    ...result.findings.filter(f => f.severity === 'medium' || f.severity === 'low'),
    ...result.issues.filter(i => i.severity === 'medium' || i.severity === 'low')
  ];

  if (others.length > 0 && deep) {
    output.writeln(output.bold('Other Findings:'));
    output.writeln('-'.repeat(60));
    for (const item of others.slice(0, 10)) {
      const sev = 'severity' in item ? item.severity : 'low';
      const file = 'file' in item ? item.file : 'General';
      const line = 'line' in item && item.line ? `:${item.line}` : '';
      output.writeln(`  [${sev.toUpperCase()}] ${file}${line}: ${item.message}`);
    }
    if (others.length > 10) {
      output.writeln(`  ... and ${others.length - 10} more`);
    }
    output.writeln();
  }

  // Suggestions
  if (result.suggestions.length > 0) {
    output.writeln(output.bold('Suggestions:'));
    output.writeln('-'.repeat(60));
    for (const sugg of result.suggestions.slice(0, 5)) {
      const priority = sugg.priority === 'high' ? output.warning('[HIGH]') :
                      sugg.priority === 'medium' ? output.highlight('[MED]') : output.dim('[LOW]');
      output.writeln(`  ${priority} ${sugg.description}`);
      output.writeln(`    ${output.dim(sugg.benefit)}`);
    }
    output.writeln();
  }

  output.writeln(output.bold('='.repeat(60)));
  output.writeln(`Review completed at ${result.completedAt.toLocaleString()}`);
}

// =============================================================================
// Review Command
// =============================================================================

export const reviewCommand: Command = {
  name: 'review',
  description: 'Review a pull request using local gh CLI',
  aliases: ['/review'],
  category: 'core',
  options: [
    {
      name: 'pr',
      short: 'p',
      description: 'PR number to review',
      type: 'number'
    },
    {
      name: 'repo',
      short: 'r',
      description: 'Repository (owner/repo)',
      type: 'string'
    },
    {
      name: 'focus',
      short: 'f',
      description: 'Focus areas (comma-separated)',
      type: 'string'
    },
    {
      name: 'json',
      short: 'j',
      description: 'Output as JSON',
      type: 'boolean'
    }
  ],
  examples: [
    { command: 'mroute review', description: 'Review current PR' },
    { command: 'mroute review -p 123', description: 'Review PR #123' },
    { command: 'mroute review -p 123 -r owner/repo', description: 'Review PR in specific repo' },
    { command: 'mroute review --focus security,performance', description: 'Focus on security and performance' }
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    try {
      // Check for gh CLI
      try {
        execSync('gh --version', { stdio: 'ignore' });
      } catch {
        return {
          success: false,
          message: 'GitHub CLI (gh) is required. Install from https://cli.github.com',
          exitCode: 1
        };
      }

      // Get PR number
      let prNumber: number | undefined;
      let repo: string | undefined;

      if (typeof ctx.flags.pr === 'number') {
        prNumber = ctx.flags.pr;
      }
      if (typeof ctx.flags.repo === 'string') {
        repo = ctx.flags.repo;
      }

      // If no PR specified, try to detect current PR
      if (!prNumber) {
        const current = await getCurrentPrInfo();
        if (current) {
          prNumber = current.number;
          repo = current.repo;
          output.writeln(output.dim(`Detected PR #${prNumber} in ${repo}`));
        } else {
          if (ctx.interactive) {
            const inputStr = await input({ message: 'PR number or URL:' });
            if (inputStr.includes('/')) {
              // URL format: owner/repo/pull/123
              const match = inputStr.match(/pull\/(\d+)/);
              if (match) {
                prNumber = parseInt(match[1]!, 10);
                const repoMatch = inputStr.match(/github\.com\/([^/]+\/[^/]+)/);
                if (repoMatch) {
                  repo = repoMatch[1];
                }
              }
            } else {
              prNumber = parseInt(inputStr, 10);
            }
          } else {
            return {
              success: false,
              message: 'PR number required. Use --pr or run from a PR branch',
              exitCode: 1
            };
          }
        }
      }

      if (!prNumber) {
        return {
          success: false,
          message: 'No PR specified',
          exitCode: 1
        };
      }

      // Get focus areas
      let focus: string[] | undefined;
      if (typeof ctx.flags.focus === 'string') {
        focus = ctx.flags.focus.split(',').map(f => f.trim());
      }

      // Get PR diff
      const { diff, title, description } = await getPrDiff(prNumber, repo);

      output.writeln(output.highlight(`Reviewing PR #${prNumber}: ${title}`));
      if (repo) {
        output.writeln(output.dim(`Repository: ${repo}`));
      }
      output.writeln();

      // Initialize client
      const client = new MRoute();
      await client.initialize();

      // Analyze
      const result = await analyzePr(client, diff, title, description, false, focus);
      result.prNumber = prNumber;
      result.repo = repo || '';

      // Cache result
      reviewCache.set(result.id, result);

      // Output
      if (ctx.flags.json) {
        output.writeln(JSON.stringify(result, null, 2));
      } else {
        printReview(result, false);
      }

      return {
        success: true,
        data: result
      };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Review failed',
        exitCode: 1
      };
    }
  }
};

// =============================================================================
// Ultrareview Command
// =============================================================================

export const ultrareviewCommand: Command = {
  name: 'ultrareview',
  description: 'Deep analysis of a pull request (remote bughunter mode)',
  aliases: ['/ultrareview'],
  category: 'advanced',
  options: [
    {
      name: 'pr',
      short: 'p',
      description: 'PR number to review',
      type: 'number'
    },
    {
      name: 'repo',
      short: 'r',
      description: 'Repository (owner/repo)',
      type: 'string'
    },
    {
      name: 'focus',
      short: 'f',
      description: 'Focus areas (comma-separated)',
      type: 'string'
    },
    {
      name: 'json',
      short: 'j',
      description: 'Output as JSON',
      type: 'boolean'
    },
    {
      name: 'save',
      short: 's',
      description: 'Save report to file',
      type: 'string'
    }
  ],
  examples: [
    { command: 'mroute ultrareview', description: 'Deep review of current PR' },
    { command: 'mroute ultrareview -p 123', description: 'Deep review PR #123' },
    { command: 'mroute ultrareview -p 123 -s report.json', description: 'Save report to file' }
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    try {
      // Check for gh CLI
      try {
        execSync('gh --version', { stdio: 'ignore' });
      } catch {
        return {
          success: false,
          message: 'GitHub CLI (gh) is required. Install from https://cli.github.com',
          exitCode: 1
        };
      }

      // Get PR info (same as review command)
      let prNumber: number | undefined;
      let repo: string | undefined;

      if (typeof ctx.flags.pr === 'number') {
        prNumber = ctx.flags.pr;
      }
      if (typeof ctx.flags.repo === 'string') {
        repo = ctx.flags.repo;
      }

      if (!prNumber) {
        const current = await getCurrentPrInfo();
        if (current) {
          prNumber = current.number;
          repo = current.repo;
        } else {
          if (ctx.interactive) {
            const inputStr = await input({ message: 'PR number or URL:' });
            if (inputStr.includes('/')) {
              const match = inputStr.match(/pull\/(\d+)/);
              if (match) {
                prNumber = parseInt(match[1]!, 10);
              }
            } else {
              prNumber = parseInt(inputStr, 10);
            }
          }
        }
      }

      if (!prNumber) {
        return {
          success: false,
          message: 'PR number required',
          exitCode: 1
        };
      }

      output.writeln(output.bold(output.warning('Starting DEEP ANALYSIS (Bughunter Mode)')));
      output.writeln(output.dim('This will perform an exhaustive review using Claude Opus...'));
      output.writeln();

      // Get focus areas
      let focus: string[] | undefined;
      if (typeof ctx.flags.focus === 'string') {
        focus = ctx.flags.focus.split(',').map(f => f.trim());
      } else if (ctx.interactive) {
        const focusChoice = await select({
          message: 'Focus areas:',
          options: [
            { value: 'all', label: 'Everything (comprehensive)' },
            { value: 'security', label: 'Security only' },
            { value: 'performance', label: 'Performance only' },
            { value: 'architecture', label: 'Architecture & Design' },
            { value: 'custom', label: 'Custom' }
          ]
        });

        if (focusChoice === 'custom') {
          const custom = await input({ message: 'Enter focus areas (comma-separated):' });
          focus = custom.split(',').map(f => f.trim());
        } else if (focusChoice !== 'all') {
          focus = [focusChoice];
        }
      }

      // Get PR diff
      const { diff, title, description } = await getPrDiff(prNumber, repo);

      output.writeln(output.highlight(`Ultra-reviewing PR #${prNumber}: ${title}`));
      output.writeln(output.dim(`Repository: ${repo || 'current'}`));
      output.writeln(output.dim(`Focus: ${focus?.join(', ') || 'All areas'}`));
      output.writeln();

      // Initialize client
      const client = new MRoute();
      await client.initialize();

      // Deep analyze
      const result = await analyzePr(client, diff, title, description, true, focus);
      result.prNumber = prNumber;
      result.repo = repo || '';

      // Cache result
      reviewCache.set(result.id, result);

      // Output
      if (ctx.flags.json) {
        output.writeln(JSON.stringify(result, null, 2));
      } else {
        printReview(result, true);
      }

      // Save if requested
      if (typeof ctx.flags.save === 'string') {
        const { writeFile } = await import('node:fs/promises');
        await writeFile(ctx.flags.save, JSON.stringify(result, null, 2));
        output.writeln(output.success(`\nReport saved to ${ctx.flags.save}`));
      }

      return {
        success: true,
        data: result
      };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Ultra-review failed',
        exitCode: 1
      };
    }
  }
};
