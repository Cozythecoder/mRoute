/**
 * Cost Command - Show cost and usage statistics
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';

export const costCommand: Command = {
  name: 'cost',
  description: 'Show cost and usage statistics',
  category: 'utility',
  aliases: ['price', 'tokens', 'usage'],
  options: [
    {
      name: 'period',
      short: 'p',
      description: 'Time period: session, day, week, month, all',
      type: 'string',
      default: 'session'
    },
    {
      name: 'provider',
      description: 'Filter by provider',
      type: 'string'
    },
    {
      name: 'format',
      short: 'f',
      description: 'Output format: text, json',
      type: 'string',
      default: 'text'
    }
  ],
  examples: [
    {
      command: 'mroute cost',
      description: 'Show current session costs'
    },
    {
      command: 'mroute cost --period week',
      description: 'Show weekly costs'
    },
    {
      command: 'mroute cost --provider anthropic',
      description: 'Show costs for specific provider'
    }
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const period = ctx.flags.period as string;
    const provider = ctx.flags.provider as string | undefined;
    const format = ctx.flags.format as string;

    // Mock cost data
    const costData = {
      period,
      summary: {
        totalCost: 0.0452,
        totalTokens: 45620,
        promptTokens: 21380,
        completionTokens: 24240,
        requestCount: 24
      },
      byProvider: [
        {
          provider: 'anthropic',
          model: 'claude-3-5-sonnet-20241022',
          cost: 0.0384,
          tokens: 38700,
          requests: 18
        },
        {
          provider: 'openai',
          model: 'gpt-4o',
          cost: 0.0068,
          tokens: 6920,
          requests: 6
        }
      ]
    };

    if (format === 'json') {
      output.writeln(JSON.stringify(costData, null, 2));
      return { success: true };
    }

    output.writeln(output.bold(`\nCost Report: ${period.charAt(0).toUpperCase() + period.slice(1)}\n`));

    output.writeln(output.bold('Summary:'));
    output.writeln(`  Total Cost: ${output.highlight(`$${costData.summary.totalCost.toFixed(4)}`)}`);
    output.writeln(`  Total Tokens: ${costData.summary.totalTokens.toLocaleString()}`);
    output.writeln(`    Prompt: ${costData.summary.promptTokens.toLocaleString()}`);
    output.writeln(`    Completion: ${costData.summary.completionTokens.toLocaleString()}`);
    output.writeln(`  Requests: ${costData.summary.requestCount}`);
    output.writeln();

    if (!provider) {
      output.writeln(output.bold('By Provider:'));
      for (const p of costData.byProvider) {
        output.writeln(`  ${output.highlight(p.provider)}`);
        output.writeln(`    Model: ${output.dim(p.model)}`);
        output.writeln(`    Cost: $${p.cost.toFixed(4)}`);
        output.writeln(`    Tokens: ${p.tokens.toLocaleString()}`);
        output.writeln(`    Requests: ${p.requests}`);
        output.writeln();
      }
    }

    // Cost efficiency tips
    const avgCostPer1k = (costData.summary.totalCost / costData.summary.totalTokens) * 1000;
    output.writeln(output.bold('Efficiency:'));
    output.writeln(`  Avg cost per 1K tokens: $${avgCostPer1k.toFixed(4)}`);

    if (avgCostPer1k > 0.002) {
      output.writeln(`  ${output.warning('Tip:')} Consider using models with lower cost per token`);
    }

    return { success: true };
  }
};
