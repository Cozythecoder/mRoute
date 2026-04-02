/**
 * GET /api/workflows/schema
 * Get workflow JSON schema for validation
 */

export default defineEventHandler(async () => {
  return {
    success: true,
    schema: {
      // Root workflow definition
      type: 'object',
      required: ['name', 'steps'],
      properties: {
        id: {
          type: 'string',
          description: 'Unique workflow identifier (auto-generated if not provided)',
        },
        name: {
          type: 'string',
          description: 'Human-readable workflow name',
        },
        description: {
          type: 'string',
          description: 'Workflow description',
        },
        version: {
          type: 'string',
          default: '1.0.0',
          description: 'Workflow version',
        },
        variables: {
          type: 'array',
          description: 'Input variables for the workflow',
          items: {
            type: 'object',
            required: ['name', 'type'],
            properties: {
              name: { type: 'string' },
              type: {
                type: 'string',
                enum: ['string', 'number', 'boolean', 'array', 'object'],
              },
              default: {
                description: 'Default value for the variable',
              },
              required: {
                type: 'boolean',
                default: false,
              },
              description: {
                type: 'string',
              },
            },
          },
        },
        steps: {
          type: 'array',
          description: 'Workflow steps to execute',
          items: {
            $ref: '#/$defs/step',
          },
        },
        triggers: {
          type: 'array',
          description: 'Workflow triggers',
          items: {
            type: 'object',
            required: ['type'],
            properties: {
              type: {
                type: 'string',
                enum: ['schedule', 'webhook', 'manual', 'event'],
              },
              config: {
                type: 'object',
              },
            },
          },
        },
      },

      // Step definitions
      $defs: {
        step: {
          type: 'object',
          required: ['id', 'name', 'type'],
          properties: {
            id: {
              type: 'string',
              description: 'Unique step identifier within the workflow',
            },
            name: {
              type: 'string',
              description: 'Human-readable step name',
            },
            type: {
              type: 'string',
              enum: ['agent', 'tool', 'condition', 'loop', 'parallel', 'wait'],
              description: 'Step type',
            },
            description: {
              type: 'string',
            },
            condition: {
              type: 'string',
              description: 'JavaScript expression - step only runs if true',
            },
            enabled: {
              type: 'boolean',
              default: true,
              description: 'Whether step is enabled',
            },
            maxRetries: {
              type: 'number',
              default: 0,
              description: 'Maximum retry attempts on failure',
            },
            retryDelayMs: {
              type: 'number',
              default: 1000,
              description: 'Delay between retries in milliseconds',
            },
            timeoutMs: {
              type: 'number',
              description: 'Step timeout in milliseconds',
            },
            onError: {
              type: 'string',
              enum: ['stop', 'continue', 'retry'],
              default: 'stop',
              description: 'Error handling strategy',
            },
            onErrorStepId: {
              type: 'string',
              description: 'Step to jump to on error (if onError is not set)',
            },
            inputs: {
              type: 'object',
              description: 'Map step inputs from workflow context',
              additionalProperties: { type: 'string' },
            },
            outputs: {
              type: 'object',
              description: 'Map step outputs to workflow context',
              additionalProperties: { type: 'string' },
            },

            // Agent step
            agent: {
              type: 'object',
              required: ['prompt'],
              properties: {
                type: {
                  type: 'string',
                  enum: ['coder', 'reviewer', 'architect', 'tester', 'debugger', 'custom'],
                  default: 'custom',
                },
                name: {
                  type: 'string',
                  description: 'Agent instance name',
                },
                prompt: {
                  type: 'string',
                  description: 'Agent prompt (can use template variables like {{varName}})',
                },
                provider: {
                  type: 'string',
                  description: 'LLM provider to use',
                },
                model: {
                  type: 'string',
                  description: 'Model to use',
                },
                mode: {
                  type: 'string',
                  enum: ['sync', 'async'],
                  default: 'sync',
                },
                worktree: {
                  type: 'boolean',
                  default: false,
                  description: 'Whether to use isolated git worktree',
                },
                timeoutMs: {
                  type: 'number',
                  default: 300000,
                  description: 'Agent timeout in milliseconds',
                },
                env: {
                  type: 'object',
                  description: 'Environment variables',
                  additionalProperties: { type: 'string' },
                },
              },
            },

            // Tool step
            tool: {
              type: 'object',
              required: ['name', 'input'],
              properties: {
                name: {
                  type: 'string',
                  description: 'Tool name',
                },
                input: {
                  type: 'object',
                  description: 'Tool input parameters',
                },
                timeoutMs: {
                  type: 'number',
                  description: 'Tool timeout in milliseconds',
                },
              },
            },

            // Condition step
            conditionConfig: {
              type: 'object',
              required: ['expression'],
              properties: {
                expression: {
                  type: 'string',
                  description: 'JavaScript expression to evaluate',
                },
                trueStepId: {
                  type: 'string',
                  description: 'Step to execute if true',
                },
                falseStepId: {
                  type: 'string',
                  description: 'Step to execute if false',
                },
              },
            },

            // Loop step
            loop: {
              type: 'object',
              required: ['items', 'itemVar', 'steps'],
              properties: {
                items: {
                  type: 'string',
                  description: 'Expression evaluating to array, or "range:start,end"',
                },
                itemVar: {
                  type: 'string',
                  description: 'Variable name for current item',
                },
                steps: {
                  type: 'array',
                  items: { $ref: '#/$defs/step' },
                  description: 'Steps to execute for each item',
                },
              },
            },

            // Parallel step
            parallel: {
              type: 'object',
              required: ['steps'],
              properties: {
                steps: {
                  type: 'array',
                  items: { $ref: '#/$defs/step' },
                  description: 'Steps to execute in parallel',
                },
                maxConcurrency: {
                  type: 'number',
                  description: 'Maximum concurrent executions',
                },
              },
            },

            // Wait step
            wait: {
              type: 'object',
              required: ['durationMs'],
              properties: {
                durationMs: {
                  type: 'number',
                  description: 'Duration to wait in milliseconds',
                },
              },
            },
          },
        },
      },
    },

    examples: {
      simpleAgent: {
        name: 'Code Review',
        description: 'Review code with an agent',
        version: '1.0.0',
        variables: [
          {
            name: 'filePath',
            type: 'string',
            required: true,
            description: 'Path to file to review',
          },
        ],
        steps: [
          {
            id: 'read-file',
            name: 'Read File',
            type: 'tool',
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
            id: 'review',
            name: 'Review Code',
            type: 'agent',
            condition: 'fileContent.length > 0',
            agent: {
              type: 'reviewer',
              prompt: 'Review this code:\n\n{{fileContent}}',
            },
          },
        ],
      },

      loopExample: {
        name: 'Process Files',
        description: 'Process multiple files in a loop',
        steps: [
          {
            id: 'process-files',
            name: 'Process Files',
            type: 'loop',
            loop: {
              items: '{{fileList}}',
              itemVar: 'file',
              steps: [
                {
                  id: 'process',
                  name: 'Process File',
                  type: 'tool',
                  tool: {
                    name: 'fileRead',
                    input: {
                      path: '{{file.path}}',
                    },
                  },
                },
              ],
            },
          },
        ],
      },

      conditionExample: {
        name: 'Conditional Execution',
        steps: [
          {
            id: 'check',
            name: 'Check Condition',
            type: 'condition',
            conditionConfig: {
              expression: '{{shouldRunAgent}} === true',
            },
          },
          {
            id: 'conditional-agent',
            name: 'Run Agent',
            type: 'agent',
            condition: '{{shouldRunAgent}} === true',
            agent: {
              prompt: 'Do something',
            },
          },
        ],
      },
    },
  };
});
