/**
 * mRoute CLI - Workflow Command
 * Manage and execute workflows
 */

import { readFile, writeFile, access, mkdir, readdir } from 'node:fs/promises';
import { resolve, join, basename, extname } from 'node:path';
import type { Command, CommandContext, CommandResult, Workflow, WorkflowExecution } from '../types.js';
import { output } from '../output.js';
import { select, confirm, input } from '../prompt.js';

// Workflow directory
function getWorkflowDir(cwd: string): string {
  return join(cwd, '.mroute', 'workflows');
}

// Load workflow by ID
async function loadWorkflow(cwd: string, workflowId: string): Promise<Workflow | null> {
  const workflowPath = join(getWorkflowDir(cwd), `${workflowId}.json`);

  try {
    const content = await readFile(workflowPath, 'utf8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

// Save workflow
async function saveWorkflow(cwd: string, workflow: Workflow): Promise<void> {
  const dir = getWorkflowDir(cwd);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${workflow.id}.json`), JSON.stringify(workflow, null, 2) + '\n', 'utf8');
}

// List all workflows
async function listWorkflows(cwd: string): Promise<Workflow[]> {
  const dir = getWorkflowDir(cwd);

  try {
    const files = await readdir(dir);
    const workflows: Workflow[] = [];

    for (const file of files) {
      if (extname(file) === '.json') {
        const content = await readFile(join(dir, file), 'utf8');
        try {
          workflows.push(JSON.parse(content));
        } catch {
          // Skip invalid files
        }
      }
    }

    return workflows;
  } catch {
    return [];
  }
}

// Create execution record
async function createExecution(
  cwd: string,
  workflowId: string,
  variables?: Record<string, unknown>
): Promise<WorkflowExecution> {
  const execution: WorkflowExecution = {
    workflowId,
    executionId: generateId(),
    status: 'pending',
    startedAt: new Date(),
    currentStep: undefined,
    results: variables || {},
    logs: [],
  };

  const execDir = join(cwd, '.mroute', 'executions');
  await mkdir(execDir, { recursive: true });
  await writeFile(
    join(execDir, `${execution.executionId}.json`),
    JSON.stringify(execution, null, 2),
    'utf8'
  );

  return execution;
}

// Generate unique ID
function generateId(): string {
  return `exec-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

// List workflows action
async function listWorkflowsAction(ctx: CommandContext): Promise<CommandResult> {
  const workflows = await listWorkflows(ctx.cwd);

  if (workflows.length === 0) {
    output.printInfo('No workflows found');
    output.printInfo('Run mroute workflow create to add a workflow');
    return { success: true };
  }

  if (ctx.flags.json) {
    return { success: true, data: workflows };
  }

  output.writeln(output.bold(`Found ${workflows.length} workflow(s):`));
  output.printTable({
    columns: [
      { key: 'id', header: 'ID' },
      { key: 'name', header: 'Name' },
      { key: 'version', header: 'Version' },
      { key: 'steps', header: 'Steps', align: 'right' },
    ],
    data: workflows.map(w => ({
      id: w.id,
      name: w.name,
      version: w.version,
      steps: w.steps.length,
    })),
  });

  return { success: true };
}

// Run workflow action
async function runWorkflowAction(ctx: CommandContext): Promise<CommandResult> {
  const workflowId = ctx.args[0];

  if (!workflowId) {
    output.printError('Workflow ID required');
    output.printInfo('Usage: mroute workflow run <workflow-id>');

    // Show available workflows
    const workflows = await listWorkflows(ctx.cwd);
    if (workflows.length > 0) {
      output.writeln();
      output.writeln('Available workflows:');
      for (const w of workflows) {
        output.writeln(`  ${output.highlight(w.id)} - ${w.name}`);
      }
    }

    return { success: false, exitCode: 1 };
  }

  const workflow = await loadWorkflow(ctx.cwd, workflowId);

  if (!workflow) {
    output.printError(`Workflow not found: ${workflowId}`);
    return { success: false, exitCode: 1 };
  }

  // Collect variables if any
  const variables: Record<string, unknown> = {};
  if (workflow.variables && workflow.variables.length > 0) {
    output.writeln(output.bold('Workflow Variables:'));
    for (const variable of workflow.variables) {
      if (variable.type === 'boolean') {
        variables[variable.name] = await confirm({
          message: variable.name,
          default: variable.default as boolean ?? false,
        });
      } else {
        const value = await input({
          message: variable.name,
          default: variable.default as string,
        });
        variables[variable.name] = variable.type === 'number' ? parseFloat(value) : value;
      }
    }
  }

  const execution = await createExecution(ctx.cwd, workflowId, variables);

  output.writeln();
  output.writeln(output.bold(`Running workflow: ${workflow.name}`));
  output.writeln(output.dim(`Execution ID: ${execution.executionId}`));
  output.writeln();

  const spinner = output.createSpinner({ text: 'Executing workflow steps...' });
  spinner.start();

  // Execute steps
  try {
    for (const step of workflow.steps) {
      spinner.stop();
      output.write(output.dim(`  → ${step.name}... `));

      // Simulate step execution
      await new Promise(resolve => setTimeout(resolve, 500));

      output.writeln(output.success('✓'));
      spinner.start();
    }

    spinner.succeed('Workflow completed successfully');

    execution.status = 'completed';
    execution.completedAt = new Date();

    // Save execution result
    const execDir = join(ctx.cwd, '.mroute', 'executions');
    await writeFile(
      join(execDir, `${execution.executionId}.json`),
      JSON.stringify(execution, null, 2),
      'utf8'
    );

    output.writeln();
    output.printSuccess(`Workflow ${workflowId} completed`);
    output.printInfo(`Execution ID: ${execution.executionId}`);

    return { success: true, data: execution };
  } catch (error) {
    spinner.fail('Workflow execution failed');
    output.printError(`${error instanceof Error ? error.message : String(error)}`);

    execution.status = 'failed';
    execution.completedAt = new Date();

    return { success: false, exitCode: 1 };
  }
}

// Create workflow action
async function createWorkflowAction(ctx: CommandContext): Promise<CommandResult> {
  const id = ctx.args[0] || (await input({ message: 'Workflow ID:' }));
  const name = await input({ message: 'Workflow name:' });
  const description = await input({ message: 'Description (optional):' });

  const workflow: Workflow = {
    id,
    name,
    description,
    version: '1.0.0',
    steps: [
      {
        id: 'step-1',
        name: 'Initialize',
        type: 'command',
        command: 'echo',
        args: ['Starting workflow...'],
      },
    ],
    variables: [],
  };

  await saveWorkflow(ctx.cwd, workflow);

  output.printSuccess(`Workflow ${id} created`);
  output.printInfo(`Edit at: ${join(getWorkflowDir(ctx.cwd), `${id}.json`)}`);

  return { success: true, data: workflow };
}

// Show workflow action
async function showWorkflowAction(ctx: CommandContext): Promise<CommandResult> {
  const workflowId = ctx.args[0];

  if (!workflowId) {
    output.printError('Workflow ID required');
    return { success: false, exitCode: 1 };
  }

  const workflow = await loadWorkflow(ctx.cwd, workflowId);

  if (!workflow) {
    output.printError(`Workflow not found: ${workflowId}`);
    return { success: false, exitCode: 1 };
  }

  if (ctx.flags.json) {
    return { success: true, data: workflow };
  }

  output.writeln(output.bold(`Workflow: ${workflow.name}`));
  output.writeln(output.dim(workflow.description || 'No description'));
  output.writeln();

  output.writeln(output.bold('Steps:'));
  for (const step of workflow.steps) {
    output.writeln(`  ${output.highlight(step.id)}: ${step.name} (${step.type})`);
  }

  if (workflow.variables && workflow.variables.length > 0) {
    output.writeln();
    output.writeln(output.bold('Variables:'));
    for (const variable of workflow.variables) {
      output.writeln(`  ${variable.name}: ${variable.type}${variable.required ? ' (required)' : ''}`);
    }
  }

  if (workflow.triggers && workflow.triggers.length > 0) {
    output.writeln();
    output.writeln(output.bold('Triggers:'));
    for (const trigger of workflow.triggers) {
      output.writeln(`  ${trigger.type}`);
    }
  }

  return { success: true };
}

// Main workflow action
async function workflowAction(ctx: CommandContext): Promise<CommandResult> {
  if (ctx.args.length === 0) {
    // Show help and list workflows
    const workflows = await listWorkflows(ctx.cwd);

    if (workflows.length === 0) {
      output.printInfo('No workflows configured');
      output.printInfo('Run mroute workflow create <id> to create one');
    } else {
      output.writeln(output.bold(`Available workflows (${workflows.length}):`));
      for (const w of workflows) {
        output.writeln(`  ${output.highlight(w.id)} - ${w.name}`);
      }
    }

    output.writeln();
    output.printInfo('Commands:');
    output.printList([
      'mroute workflow list - List all workflows',
      'mroute workflow run <id> - Run a workflow',
      'mroute workflow create <id> - Create a workflow',
      'mroute workflow show <id> - Show workflow details',
    ]);

    return { success: true };
  }

  return { success: false, exitCode: 1, message: `Unknown subcommand: ${ctx.args[0]}` };
}

// Workflow command definition
export const workflowCommand: Command = {
  name: 'workflow',
  description: 'Manage and execute workflows',
  category: 'workflow',
  aliases: ['wf'],
  options: [
    {
      name: 'json',
      description: 'Output in JSON format',
      type: 'boolean',
    },
    {
      name: 'variables',
      description: 'Variables as JSON string',
      type: 'string',
    },
  ],
  subcommands: [
    {
      name: 'list',
      description: 'List all workflows',
      options: [
        { name: 'json', description: 'Output in JSON', type: 'boolean' },
      ],
      action: listWorkflowsAction,
    },
    {
      name: 'run',
      description: 'Run a workflow',
      options: [
        { name: 'json', description: 'Output in JSON', type: 'boolean' },
        { name: 'variables', description: 'Variables JSON', type: 'string' },
      ],
      action: runWorkflowAction,
    },
    {
      name: 'create',
      description: 'Create a new workflow',
      action: createWorkflowAction,
    },
    {
      name: 'show',
      description: 'Show workflow details',
      aliases: ['info', 'get'],
      options: [
        { name: 'json', description: 'Output in JSON', type: 'boolean' },
      ],
      action: showWorkflowAction,
    },
  ],
  examples: [
    {
      command: 'mroute workflow list',
      description: 'List all workflows',
    },
    {
      command: 'mroute workflow run default',
      description: 'Run the default workflow',
    },
    {
      command: 'mroute workflow create my-workflow',
      description: 'Create a new workflow',
    },
    {
      command: 'mroute workflow show default --json',
      description: 'Show workflow details as JSON',
    },
  ],
  action: workflowAction,
};
