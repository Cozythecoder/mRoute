/**
 * Interactive Tools Tests
 * Tests for AgentTool, AskUserQuestionTool, and SkillTool
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  AgentTool,
  AskUserQuestionTool,
  SkillTool,
  toolRegistry,
  createToolExecutor,
  DEFAULT_PERMISSIONS,
} from '@mroute/core';

describe('Interactive Tools', () => {
  let executor: ReturnType<typeof createToolExecutor>;

  beforeEach(() => {
    executor = createToolExecutor({
      workspaceRoot: '/tmp',
      permissions: {
        ...DEFAULT_PERMISSIONS,
        spawnAgent: true,
        useSkill: true,
      },
    });

    toolRegistry.register(new AgentTool());
    toolRegistry.register(new AskUserQuestionTool());
    toolRegistry.register(new SkillTool());
  });

  afterEach(() => {
    toolRegistry.unregister('agenttool');
    toolRegistry.unregister('askuserquestiontool');
    toolRegistry.unregister('skilltool');
  });

  describe('AgentTool', () => {
    it('should spawn an agent successfully', async () => {
      const result = await executor.execute('AgentTool', {
        description: 'Test agent task',
        prompt: 'Please analyze this code: console.log("hello")',
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('agent_result');
      expect(result.result?.response).toBeDefined();
      expect(result.result?.model).toBe('default');
    });

    it('should accept optional parameters', async () => {
      const result = await executor.execute('AgentTool', {
        description: 'Advanced task',
        prompt: 'Analyze this',
        model: 'claude-3-opus',
        temperature: 0.7,
        maxTokens: 1000,
        timeout: 60000,
      });

      expect(result.success).toBe(true);
      expect(result.result?.model).toBe('claude-3-opus');
    });

    it('should require approval', () => {
      const tool = new AgentTool();
      expect(tool.definition.requiresApproval).toBe(true);
    });

    it('should fail without spawn permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: {
          ...DEFAULT_PERMISSIONS,
          spawnAgent: false,
        },
      });

      const result = await restrictedExecutor.execute('AgentTool', {
        description: 'Test',
        prompt: 'Analyze',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should report progress during agent execution', async () => {
      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { ...DEFAULT_PERMISSIONS, spawnAgent: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('AgentTool', {
        description: 'Progress test',
        prompt: 'Test',
      });

      expect(progressStages).toContain('spawning');
      expect(progressStages).toContain('running');
      expect(progressStages).toContain('complete');
    });

    it('should work with aliases', async () => {
      const result = await executor.execute('agent', {
        description: 'Alias test',
        prompt: 'Test',
      });

      expect(result.success).toBe(true);
    });

    it('should validate required fields', async () => {
      const result = await executor.execute('AgentTool', {
        description: 'Missing prompt',
      });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should include prompt length in response', async () => {
      const longPrompt = 'a'.repeat(1000);

      const result = await executor.execute('AgentTool', {
        description: 'Long prompt test',
        prompt: longPrompt,
      });

      expect(result.success).toBe(true);
      expect(result.result?.response).toContain('1000');
    });

    it('should handle empty prompt gracefully', async () => {
      const result = await executor.execute('AgentTool', {
        description: 'Empty prompt test',
        prompt: '',
      });

      expect(result.success).toBe(true);
    });
  });

  describe('AskUserQuestionTool', () => {
    it('should ask a simple text question', async () => {
      const result = await executor.execute('AskUserQuestionTool', {
        question: 'What is your name?',
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('user_question');
      expect(result.result?.question).toBe('What is your name?');
      expect(result.result?.inputType).toBe('text');
      expect(result.result?.pending).toBe(true);
    });

    it('should ask a confirm question', async () => {
      const result = await executor.execute('AskUserQuestionTool', {
        question: 'Do you want to proceed?',
        type: 'confirm',
        defaultValue: false,
      });

      expect(result.success).toBe(true);
      expect(result.result?.inputType).toBe('confirm');
      expect(result.result?.defaultValue).toBe(false);
    });

    it('should ask a select question with options', async () => {
      const result = await executor.execute('AskUserQuestionTool', {
        question: 'Choose a provider:',
        type: 'select',
        options: ['anthropic', 'openai', 'ollama'],
      });

      expect(result.success).toBe(true);
      expect(result.result?.inputType).toBe('select');
      expect(result.result?.options).toEqual(['anthropic', 'openai', 'ollama']);
    });

    it('should ask a multiselect question', async () => {
      const result = await executor.execute('AskUserQuestionTool', {
        question: 'Select features:',
        type: 'multiselect',
        options: ['auth', 'logging', 'caching'],
        defaultValue: ['auth'],
      });

      expect(result.success).toBe(true);
      expect(result.result?.inputType).toBe('multiselect');
      expect(result.result?.defaultValue).toEqual(['auth']);
    });

    it('should include placeholder for text input', async () => {
      const result = await executor.execute('AskUserQuestionTool', {
        question: 'Enter your email:',
        type: 'text',
        placeholder: 'user@example.com',
      });

      expect(result.success).toBe(true);
      expect(result.result?.placeholder).toBe('user@example.com');
    });

    it('should not require approval', () => {
      const tool = new AskUserQuestionTool();
      expect(tool.definition.requiresApproval).toBe(false);
      expect(tool.definition.dangerous).toBe(false);
    });

    it('should include requestId in response', async () => {
      const result = await executor.execute('AskUserQuestionTool', {
        question: 'Test?',
      });

      expect(result.success).toBe(true);
      expect(result.result?.requestId).toBeDefined();
    });

    it('should work with aliases', async () => {
      const result1 = await executor.execute('ask', { question: 'Test?' });
      const result2 = await executor.execute('question', { question: 'Test?' });
      const result3 = await executor.execute('prompt', { question: 'Test?' });

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
      expect(result3.success).toBe(true);
    });

    it('should validate question is required', async () => {
      const result = await executor.execute('AskUserQuestionTool', {
        type: 'text',
      });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should report progress while waiting', async () => {
      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: DEFAULT_PERMISSIONS,
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('AskUserQuestionTool', {
        question: 'Waiting for response?',
      });

      expect(progressStages).toContain('waiting');
    });
  });

  describe('SkillTool', () => {
    it('should invoke a skill successfully', async () => {
      const result = await executor.execute('SkillTool', {
        name: 'commit',
        args: { message: 'Fix bug' },
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('skill_result');
      expect(result.result?.skillName).toBe('commit');
      expect(result.result?.success).toBe(true);
    });

    it('should invoke skill without args', async () => {
      const result = await executor.execute('SkillTool', {
        name: 'status',
      });

      expect(result.success).toBe(true);
      expect(result.result?.skillName).toBe('status');
    });

    it('should invoke skill with working directory', async () => {
      const result = await executor.execute('SkillTool', {
        name: 'test',
        args: { pattern: '*.test.ts' },
        workingDir: '/project',
      });

      expect(result.success).toBe(true);
      expect(result.result?.output).toContain('test');
    });

    it('should validate skill name format', async () => {
      const result = await executor.execute('SkillTool', {
        name: 'invalid/skill;name',
        args: {},
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Invalid skill name');
    });

    it('should fail without use skill permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: {
          ...DEFAULT_PERMISSIONS,
          useSkill: false,
        },
      });

      const result = await restrictedExecutor.execute('SkillTool', {
        name: 'commit',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should not require approval', () => {
      const tool = new SkillTool();
      expect(tool.definition.requiresApproval).toBe(false);
    });

    it('should report progress during skill invocation', async () => {
      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { ...DEFAULT_PERMISSIONS, useSkill: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('SkillTool', {
        name: 'test',
      });

      expect(progressStages).toContain('invoking');
      expect(progressStages).toContain('executing');
      expect(progressStages).toContain('complete');
    });

    it('should work with aliases', async () => {
      const result1 = await executor.execute('skill', { name: 'commit' });
      const result2 = await executor.execute('invoke', { name: 'commit' });

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
    });

    it('should validate name is required', async () => {
      const result = await executor.execute('SkillTool', {
        args: { key: 'value' },
      });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should include args in output', async () => {
      const result = await executor.execute('SkillTool', {
        name: 'commit',
        args: { message: 'Test commit', amend: true },
      });

      expect(result.success).toBe(true);
      expect(result.result?.output).toContain('message');
      expect(result.result?.output).toContain('amend');
    });
  });

  describe('Integration', () => {
    it('should execute tools in sequence', async () => {
      const results = await executor.executeSequence([
        { name: 'AskUserQuestionTool', input: { question: 'Step 1?' } },
        { name: 'SkillTool', input: { name: 'step2' } },
      ]);

      expect(results).toHaveLength(2);
      expect(results[0]?.success).toBe(true);
      expect(results[1]?.success).toBe(true);
    });

    it('should handle tool failures in sequence', async () => {
      const results = await executor.executeSequence([
        { name: 'SkillTool', input: { name: 'valid' } },
        { name: 'SkillTool', input: { name: 'invalid/name' } },
        { name: 'AgentTool', input: { description: 'Step 3', prompt: 'Test' } },
      ]);

      expect(results[0]?.success).toBe(true);
      expect(results[1]?.success).toBe(false);
      expect(results[2]?.success).toBe(true); // Continues after failure
    });
  });

  describe('Error Handling', () => {
    it('should provide execution time in all results', async () => {
      const result = await executor.execute('SkillTool', { name: 'test' });
      expect(result.executionTime).toBeGreaterThanOrEqual(0);
    });

    it('should include requestId in all results', async () => {
      const result = await executor.execute('AskUserQuestionTool', { question: 'Test?' });
      expect(result.requestId).toMatch(/^req-/);
    });

    it('should handle abort signal', async () => {
      const controller = new AbortController();
      const abortExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { ...DEFAULT_PERMISSIONS, spawnAgent: true },
        signal: controller.signal,
      });

      // Abort immediately
      controller.abort();

      const result = await abortExecutor.execute('AgentTool', {
        description: 'Aborted task',
        prompt: 'Test',
      });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('ABORTED');
    });
  });
});
