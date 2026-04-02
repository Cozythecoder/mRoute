/**
 * Sample Workflows for mRoute Workflow Engine
 * These can be loaded via the API or CLI
 */

import type { WorkflowDefinition } from './workflow-engine';

export const sampleWorkflows: WorkflowDefinition[] = [
  {
    id: 'code-review',
    name: 'Code Review Workflow',
    description: 'Automated code review with agent and tool integration',
    version: '1.0.0',
    variables: [
      {
        name: 'filePath',
        type: 'string',
        required: true,
        description: 'Path to the file to review',
      },
      {
        name: 'focus',
        type: 'string',
        default: 'general',
        description: 'Review focus: general, security, performance, or style',
      },
    ],
    steps: [
      {
        id: 'validate-input',
        name: 'Validate Input',
        type: 'tool',
        tool: {
          name: 'fileStats',
          input: {
            path: '{{filePath}}',
          },
        },
        outputs: {
          'exists': 'fileExists',
          'size': 'fileSize',
        },
        onError: 'stop',
      },
      {
        id: 'read-file',
        name: 'Read File Content',
        type: 'tool',
        condition: '{{fileExists}} === true',
        tool: {
          name: 'fileRead',
          input: {
            path: '{{filePath}}',
          },
        },
        outputs: {
          'content': 'fileContent',
        },
      },
      {
        id: 'review-code',
        name: 'Review with Agent',
        type: 'agent',
        condition: '{{fileContent.length}} > 0',
        agent: {
          type: 'reviewer',
          name: 'Code Reviewer',
          prompt: 'Please review the following code file for {{focus}} issues:\n\nFile: {{filePath}}\n\n```\n{{fileContent}}\n```\n\nProvide specific recommendations and identify any potential issues.',
          mode: 'sync',
          timeoutMs: 120000,
        },
        outputs: {
          'content': 'reviewResult',
        },
      },
      {
        id: 'summarize',
        name: 'Generate Summary',
        type: 'agent',
        condition: '{{reviewResult.length}} > 0',
        agent: {
          type: 'architect',
          name: 'Summary Generator',
          prompt: 'Summarize this code review in 3-5 bullet points:\n\n{{reviewResult}}',
          mode: 'sync',
          timeoutMs: 30000,
        },
        outputs: {
          'content': 'summary',
        },
      },
    ],
    triggers: [
      { type: 'manual' },
    ],
  },

  {
    id: 'multi-file-analysis',
    name: 'Multi-File Analysis',
    description: 'Analyze multiple files using a loop with agent execution',
    version: '1.0.0',
    variables: [
      {
        name: 'files',
        type: 'array',
        required: true,
        description: 'Array of file paths to analyze',
      },
      {
        name: 'analysisType',
        type: 'string',
        default: 'complexity',
        description: 'Type of analysis to perform',
      },
    ],
    steps: [
      {
        id: 'init-results',
        name: 'Initialize Results',
        type: 'wait',
        wait: {
          durationMs: 100,
        },
        outputs: {
          'result': 'analysisResults',
        },
      },
      {
        id: 'analyze-files',
        name: 'Analyze Each File',
        type: 'loop',
        loop: {
          items: '{{files}}',
          itemVar: 'filePath',
          steps: [
            {
              id: 'read',
              name: 'Read File',
              type: 'tool',
              tool: {
                name: 'fileRead',
                input: {
                  path: '{{filePath}}',
                },
              },
              outputs: {
                'content': 'currentContent',
              },
            },
            {
              id: 'analyze',
              name: 'Analyze Content',
              type: 'agent',
              agent: {
                type: 'architect',
                prompt: 'Analyze this file for {{analysisType}}:\n\nFile: {{filePath}}\n\n```\n{{currentContent}}\n```\n\nProvide a brief analysis.',
                mode: 'sync',
                timeoutMs: 60000,
              },
              outputs: {
                'content': 'currentAnalysis',
              },
            },
          ],
        },
      },
      {
        id: 'aggregate',
        name: 'Aggregate Results',
        type: 'agent',
        agent: {
          type: 'architect',
          prompt: 'Aggregate these file analyses into a comprehensive summary:\n\n{{analysisResults}}',
          mode: 'sync',
          timeoutMs: 60000,
        },
      },
    ],
    triggers: [
      { type: 'manual' },
    ],
  },

  {
    id: 'conditional-deployment',
    name: 'Conditional Deployment',
    description: 'Deploy only if tests pass and user approves',
    version: '1.0.0',
    variables: [
      {
        name: 'runTests',
        type: 'boolean',
        default: true,
        description: 'Whether to run tests before deployment',
      },
      {
        name: 'environment',
        type: 'string',
        default: 'staging',
        description: 'Target deployment environment',
      },
    ],
    steps: [
      {
        id: 'check-tests',
        name: 'Run Tests?',
        type: 'condition',
        conditionConfig: {
          expression: '{{runTests}} === true',
          trueStepId: 'run-tests',
          falseStepId: 'skip-tests',
        },
      },
      {
        id: 'run-tests',
        name: 'Run Test Suite',
        type: 'tool',
        tool: {
          name: 'commandExecute',
          input: {
            command: 'npm test',
            timeoutMs: 300000,
          },
        },
        outputs: {
          'exitCode': 'testExitCode',
          'stdout': 'testOutput',
        },
        onError: 'stop',
      },
      {
        id: 'skip-tests',
        name: 'Skip Tests',
        type: 'wait',
        wait: { durationMs: 100 },
      },
      {
        id: 'check-results',
        name: 'Check Test Results',
        type: 'condition',
        condition: '{{runTests}} === false || {{testExitCode}} === 0',
        conditionConfig: {
          expression: '{{runTests}} === false || {{testExitCode}} === 0',
        },
      },
      {
        id: 'deploy',
        name: 'Deploy to Environment',
        type: 'agent',
        condition: '{{runTests}} === false || {{testExitCode}} === 0',
        agent: {
          type: 'coder',
          prompt: 'Deploy the application to {{environment}} environment. Run the appropriate deployment commands and verify success.',
          mode: 'sync',
          timeoutMs: 300000,
        },
        onError: 'stop',
      },
      {
        id: 'notify-failure',
        name: 'Notify Test Failure',
        type: 'agent',
        condition: '{{runTests}} === true && {{testExitCode}} !== 0',
        agent: {
          type: 'custom',
          prompt: 'Tests failed with exit code {{testExitCode}}. Output:\n{{testOutput}}\n\nPlease summarize the test failures.',
          mode: 'sync',
        },
      },
    ],
    triggers: [
      { type: 'manual' },
      { type: 'webhook' },
    ],
  },

  {
    id: 'parallel-processing',
    name: 'Parallel File Processing',
    description: 'Process multiple files in parallel with concurrency limits',
    version: '1.0.0',
    variables: [
      {
        name: 'filePaths',
        type: 'array',
        required: true,
        description: 'Array of file paths to process',
      },
      {
        name: 'maxConcurrency',
        type: 'number',
        default: 3,
        description: 'Maximum number of parallel processes',
      },
    ],
    steps: [
      {
        id: 'parallel-process',
        name: 'Process Files in Parallel',
        type: 'parallel',
        parallel: {
          maxConcurrency: 3,
          steps: [
            {
              id: 'validate',
              name: 'Validate Files',
              type: 'tool',
              tool: {
                name: 'fileStats',
                input: {
                  path: '{{filePaths[0]}}',
                },
              },
            },
            {
              id: 'search',
              name: 'Search Patterns',
              type: 'tool',
              tool: {
                name: 'grep',
                input: {
                  pattern: 'TODO|FIXME',
                  path: '.',
                },
              },
            },
          ],
        },
      },
      {
        id: 'aggregate-parallel',
        name: 'Aggregate Results',
        type: 'agent',
        agent: {
          type: 'architect',
          prompt: 'Review the parallel processing results and provide a summary of findings.',
          mode: 'sync',
        },
      },
    ],
    triggers: [
      { type: 'manual' },
    ],
  },

  {
    id: 'debugging-workflow',
    name: 'Automated Debugging',
    description: 'Debug an issue with systematic agent investigation',
    version: '1.0.0',
    variables: [
      {
        name: 'errorMessage',
        type: 'string',
        required: true,
        description: 'Error message to investigate',
      },
      {
        name: 'context',
        type: 'string',
        default: '',
        description: 'Additional context about the error',
      },
    ],
    steps: [
      {
        id: 'investigate',
        name: 'Investigate Error',
        type: 'agent',
        agent: {
          type: 'debugger',
          prompt: 'Investigate this error and find the root cause:\n\nError: {{errorMessage}}\n\nContext: {{context}}\n\nSearch through the codebase for relevant files, analyze the error pattern, and identify the likely cause.',
          mode: 'sync',
          timeoutMs: 180000,
        },
        outputs: {
          'content': 'investigationResult',
        },
      },
      {
        id: 'find-files',
        name: 'Find Relevant Files',
        type: 'tool',
        tool: {
          name: 'glob',
          input: {
            pattern: '**/*.ts',
          },
        },
        outputs: {
          'matches': 'tsFiles',
        },
      },
      {
        id: 'propose-fix',
        name: 'Propose Fix',
        type: 'agent',
        agent: {
          type: 'debugger',
          prompt: 'Based on the investigation:\n{{investigationResult}}\n\nPropose a specific code fix for the identified issue. Include the file path and the exact changes needed.',
          mode: 'sync',
          timeoutMs: 120000,
        },
        outputs: {
          'content': 'proposedFix',
        },
      },
      {
        id: 'review-fix',
        name: 'Review Proposed Fix',
        type: 'agent',
        agent: {
          type: 'reviewer',
          prompt: 'Review this proposed fix:\n\n{{proposedFix}}\n\nIs it safe? Will it resolve the issue without introducing new bugs?',
          mode: 'sync',
          timeoutMs: 60000,
        },
      },
    ],
    triggers: [
      { type: 'manual' },
      { type: 'event' },
    ],
  },
];

/**
 * Initialize sample workflows in storage
 */
export async function initializeSampleWorkflows(storage: { saveWorkflow: (w: WorkflowDefinition) => Promise<void> }): Promise<void> {
  for (const workflow of sampleWorkflows) {
    await storage.saveWorkflow(workflow);
  }
}
