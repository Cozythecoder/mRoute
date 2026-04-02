/**
 * mRoute Core - Interactive Tools
 * User interaction and skill invocation tools
 */

import { z } from 'zod';
import { BaseTool } from './base.js';
import type { ToolDefinition, ToolContext } from './types.js';

// ============================================
// Ask User Question Tool
// ============================================

const AskUserQuestionInputSchema = z.object({
  question: z.string().describe('The question to ask the user'),
  options: z.array(z.string()).optional().describe('Predefined options for the user to choose from'),
  type: z.enum(['text', 'confirm', 'select', 'multiselect']).optional().default('text').describe('Type of question'),
  defaultValue: z.union([z.string(), z.boolean(), z.array(z.string())]).optional().describe('Default value'),
  placeholder: z.string().optional().describe('Placeholder text for text input'),
});

export interface AskUserQuestionResult {
  response: string | boolean | string[];
  type: 'text' | 'confirm' | 'select' | 'multiselect';
}

export class AskUserQuestionTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'AskUserQuestionTool',
    description: 'Ask the user a question and wait for their response. Use this to gather information or confirm actions.',
    category: 'system',
    inputSchema: AskUserQuestionInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'Simple text question',
        input: { question: 'What is your name?' },
        description: 'Ask for user name',
      },
      {
        name: 'Confirm action',
        input: { question: 'Do you want to proceed with the deployment?', type: 'confirm', defaultValue: false },
        description: 'Ask for confirmation',
      },
      {
        name: 'Select from options',
        input: { question: 'Which provider do you want to use?', type: 'select', options: ['anthropic', 'openai', 'ollama'] },
        description: 'Let user select from options',
      },
    ],
    aliases: ['ask', 'question', 'prompt'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { question, options, type, defaultValue, placeholder } = input as z.infer<typeof AskUserQuestionInputSchema>;

    this.reportProgress(context, 'waiting', `Waiting for user response to: "${question}"`, 50, {
      type: 'confirmation',
      question,
      options,
      inputType: type,
      defaultValue,
      placeholder,
    });

    // In a real implementation, this would send a message to the user and wait for a response
    // The response would come through a callback or a message queue
    // For now, we return a placeholder indicating that the question was asked

    // Note: This tool is designed to be used in an interactive session where
    // there's a mechanism for the user to respond (e.g., WebSocket, stdio, etc.)

    return {
      type: 'user_question',
      question,
      options,
      inputType: type,
      defaultValue,
      placeholder,
      // The actual response would be filled in by the calling framework
      response: undefined,
      pending: true,
      requestId: context.requestId,
    };
  }
}

// ============================================
// Skill Tool
// ============================================

const SkillInputSchema = z.object({
  name: z.string().describe('Name of the skill to invoke'),
  args: z.record(z.any()).optional().describe('Arguments to pass to the skill'),
  workingDir: z.string().optional().describe('Working directory for the skill execution'),
});

export interface SkillResult {
  skillName: string;
  success: boolean;
  output: string;
  exitCode?: number;
  artifacts?: string[];
}

export class SkillTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'SkillTool',
    description: 'Invoke a Claude Code skill (like /commit, /review-pr, /doc). Skills are specialized commands for common tasks.',
    category: 'system',
    inputSchema: SkillInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'Invoke commit skill',
        input: { name: 'commit', args: { message: 'Fix bug' } },
        description: 'Run the /commit skill',
      },
      {
        name: 'Review PR',
        input: { name: 'review-pr', args: { pr: '123' } },
        description: 'Review a pull request',
      },
    ],
    aliases: ['skill', 'invoke'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { name: skillName, args, workingDir } = input as z.infer<typeof SkillInputSchema>;

    this.reportProgress(context, 'invoking', `Invoking skill "${skillName}"...`, 10);

    // Check permission
    if (!context.permissions.useSkill) {
      throw new Error('Permission denied: skill invocation not allowed');
    }

    // Validate skill name (security check)
    if (!/^[a-z0-9_-]+$/i.test(skillName)) {
      throw new Error(`Invalid skill name: "${skillName}". Only alphanumeric characters, hyphens, and underscores are allowed.`);
    }

    this.reportProgress(context, 'executing', `Executing skill "${skillName}"...`, 50, {
      skillName,
      args,
    });

    // In a real implementation, this would:
    // 1. Load the skill module
    // 2. Execute it with the provided arguments
    // 3. Capture and return the output

    // For now, we return a mock result indicating the skill was invoked
    // The actual implementation would integrate with the skill system

    const result: SkillResult = {
      skillName,
      success: true,
      output: `Skill "${skillName}" would be executed with args: ${JSON.stringify(args || {})}`,
      artifacts: [],
    };

    this.reportProgress(context, 'complete', `Skill "${skillName}" completed`, 100, {
      type: 'skill_result',
      success: result.success,
    });

    return {
      type: 'skill_result',
      ...result,
    };
  }
}

// ============================================
// Agent Tool
// ============================================

const AgentInputSchema = z.object({
  description: z.string().describe('Description of what the agent should do'),
  prompt: z.string().describe('The prompt to send to the agent'),
  model: z.string().optional().describe('Model to use for the agent'),
  temperature: z.number().optional().describe('Temperature for the model'),
  maxTokens: z.number().optional().describe('Maximum tokens to generate'),
  timeout: z.number().optional().default(300000).describe('Timeout in milliseconds (default 5 minutes)'),
});

export interface AgentResult {
  response: string;
  model: string;
  tokensUsed?: {
    prompt: number;
    completion: number;
    total: number;
  };
  finishReason?: string;
}

export class AgentTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'AgentTool',
    description: 'Spawn a sub-agent to perform a task. The agent will execute independently and return its result.',
    category: 'agent',
    inputSchema: AgentInputSchema,
    requiresApproval: true,
    dangerous: false,
    examples: [
      {
        name: 'Simple agent task',
        input: {
          description: 'Summarize this code',
          prompt: 'Please analyze this code and provide a summary:\n\n```typescript\nfunction add(a, b) { return a + b; }\n```',
        },
        description: 'Spawn an agent to summarize code',
      },
    ],
    aliases: ['agent', 'spawn'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { description, prompt, model, temperature, maxTokens, timeout } = input as z.infer<typeof AgentInputSchema>;

    this.reportProgress(context, 'spawning', `Spawning agent: "${description}"...`, 10);

    // Check permission
    if (!context.permissions.spawnAgent) {
      throw new Error('Permission denied: spawning agents not allowed');
    }

    this.reportProgress(context, 'running', `Agent is running...`, 50, {
      description,
      model,
    });

    // In a real implementation, this would:
    // 1. Create a new agent instance
    // 2. Send the prompt to the LLM
    // 3. Stream back any results
    // 4. Return the final response

    // For now, return a mock result
    // The actual implementation would integrate with the LLM provider system

    const result: AgentResult = {
      response: `Agent would process: "${description}" with prompt length ${prompt.length} chars`,
      model: model || 'default',
    };

    this.reportProgress(context, 'complete', `Agent completed task`, 100, {
      type: 'agent_result',
      description,
    });

    return {
      type: 'agent_result',
      ...result,
    };
  }
}
