/**
 * Session spawner for creating child processes that run Claude Code sessions
 */

import { spawn, type ChildProcess } from 'child_process';
import { createInterface } from 'readline';
import type {
  SessionSpawner,
  SessionHandle,
  SessionSpawnOptions,
  SessionDoneStatus,
  SessionActivity,
} from './types.js';

const MAX_ACTIVITIES = 10;
const MAX_STDERR_LINES = 10;

/** Dependencies for the session spawner */
export interface SessionSpawnerDeps {
  /** Path to executable (node or claude binary) */
  execPath: string;
  /** Arguments before CLI flags (e.g., script path for node) */
  scriptArgs: string[];
  /** Environment variables */
  env: NodeJS.ProcessEnv;
  /** Enable verbose logging */
  verbose: boolean;
  /** Enable sandbox mode */
  sandbox: boolean;
  /** Debug file path */
  debugFile?: string;
  /** Permission mode */
  permissionMode?: string;
  /** Debug callback */
  onDebug: (msg: string) => void;
  /** Activity callback */
  onActivity?: (sessionId: string, activity: SessionActivity) => void;
}

/** Permission request from child process */
export interface PermissionRequest {
  type: 'control_request';
  request_id: string;
  request: {
    subtype: 'can_use_tool';
    tool_name: string;
    input: Record<string, unknown>;
    tool_use_id: string;
  };
}

/** Map tool names to human-readable verbs */
const TOOL_VERBS: Record<string, string> = {
  Read: 'Reading',
  Write: 'Writing',
  Edit: 'Editing',
  MultiEdit: 'Editing',
  Bash: 'Running',
  Glob: 'Searching',
  Grep: 'Searching',
  WebFetch: 'Fetching',
  WebSearch: 'Searching',
  Task: 'Running task',
  FileReadTool: 'Reading',
  FileWriteTool: 'Writing',
  FileEditTool: 'Editing',
  GlobTool: 'Searching',
  GrepTool: 'Searching',
  BashTool: 'Running',
  NotebookEditTool: 'Editing notebook',
  LSP: 'LSP',
};

/**
 * Sanitize a session ID for use in file names
 */
export function safeFilenameId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}

/**
 * Create a summary string for a tool
 */
function toolSummary(name: string, input: Record<string, unknown>): string {
  const verb = TOOL_VERBS[name] ?? name;
  const target =
    (input.file_path as string) ??
    (input.filePath as string) ??
    (input.pattern as string) ??
    (input.command as string | undefined)?.slice(0, 60) ??
    (input.url as string) ??
    (input.query as string) ??
    '';

  if (target) {
    return `${verb} ${target}`;
  }
  return verb;
}

/**
 * Extract activities from an NDJSON line
 */
function extractActivities(
  line: string,
  sessionId: string,
  onDebug: (msg: string) => void
): SessionActivity[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return [];
  }

  if (!parsed || typeof parsed !== 'object') {
    return [];
  }

  const msg = parsed as Record<string, unknown>;
  const activities: SessionActivity[] = [];
  const now = Date.now();

  switch (msg.type) {
    case 'assistant': {
      const message = msg.message as Record<string, unknown> | undefined;
      if (!message) break;
      const content = message.content;
      if (!Array.isArray(content)) break;

      for (const block of content) {
        if (!block || typeof block !== 'object') continue;
        const b = block as Record<string, unknown>;

        if (b.type === 'tool_use') {
          const name = (b.name as string) ?? 'Tool';
          const input = (b.input as Record<string, unknown>) ?? {};
          const summary = toolSummary(name, input);
          activities.push({
            type: 'tool_start',
            summary,
            timestamp: now,
          });
          onDebug(`[bridge:activity] sessionId=${sessionId} tool_use name=${name}`);
        } else if (b.type === 'text') {
          const text = (b.text as string) ?? '';
          if (text.length > 0) {
            activities.push({
              type: 'text',
              summary: text.slice(0, 80),
              timestamp: now,
            });
          }
        }
      }
      break;
    }
    case 'result': {
      const subtype = msg.subtype as string | undefined;
      if (subtype === 'success') {
        activities.push({
          type: 'result',
          summary: 'Session completed',
          timestamp: now,
        });
      } else if (subtype) {
        const errors = msg.errors as string[] | undefined;
        const errorSummary = errors?.[0] ?? `Error: ${subtype}`;
        activities.push({
          type: 'error',
          summary: errorSummary,
          timestamp: now,
        });
      }
      break;
    }
  }

  return activities;
}

/**
 * Create a session spawner
 */
export function createSessionSpawner(deps: SessionSpawnerDeps): SessionSpawner {
  return {
    spawn(opts: SessionSpawnOptions, dir: string): SessionHandle {
      const safeId = safeFilenameId(opts.sessionId);
      const args = [
        ...deps.scriptArgs,
        '--print',
        '--sdk-url',
        opts.sdkUrl,
        '--session-id',
        opts.sessionId,
        '--input-format',
        'stream-json',
        '--output-format',
        'stream-json',
        '--replay-user-messages',
        ...(deps.verbose ? ['--verbose'] : []),
        ...(deps.debugFile ? ['--debug-file', deps.debugFile.replace(/\.log$/, `-${safeId}.log`)] : []),
        ...(deps.permissionMode ? ['--permission-mode', deps.permissionMode] : []),
      ];

      // Prepare environment
      const env: NodeJS.ProcessEnv = {
        ...deps.env,
        CLAUDE_CODE_OAUTH_TOKEN: undefined, // Strip OAuth token
        CLAUDE_CODE_ENVIRONMENT_KIND: 'bridge',
        ...(deps.sandbox && { CLAUDE_CODE_FORCE_SANDBOX: '1' }),
        CLAUDE_CODE_SESSION_ACCESS_TOKEN: opts.accessToken,
        // v1: HybridTransport
        CLAUDE_CODE_POST_FOR_SESSION_INGRESS_V2: '1',
        // v2: SSETransport + CCRClient
        ...(opts.useCcrV2 && {
          CLAUDE_CODE_USE_CCR_V2: '1',
          CLAUDE_CODE_WORKER_EPOCH: String(opts.workerEpoch),
        }),
      };

      deps.onDebug(`[bridge:session] Spawning sessionId=${opts.sessionId}`);
      deps.onDebug(`[bridge:session] Child args: ${args.join(' ')}`);

      // Spawn child process
      const child: ChildProcess = spawn(deps.execPath, args, {
        cwd: dir,
        stdio: ['pipe', 'pipe', 'pipe'],
        env,
        windowsHide: true,
      });

      deps.onDebug(`[bridge:session] sessionId=${opts.sessionId} pid=${child.pid}`);

      const activities: SessionActivity[] = [];
      let currentActivity: SessionActivity | null = null;
      const lastStderr: string[] = [];
      let sigkillSent = false;
      let firstUserMessageSeen = false;

      // Buffer stderr
      if (child.stderr) {
        const stderrRl = createInterface({ input: child.stderr });
        stderrRl.on('line', (line) => {
          if (deps.verbose) {
            process.stderr.write(line + '\n');
          }
          if (lastStderr.length >= MAX_STDERR_LINES) {
            lastStderr.shift();
          }
          lastStderr.push(line);
        });
      }

      // Parse NDJSON from stdout
      if (child.stdout) {
        const rl = createInterface({ input: child.stdout });
        rl.on('line', (line) => {
          deps.onDebug(`[bridge:ws] sessionId=${opts.sessionId} <<< ${line.slice(0, 200)}`);

          if (deps.verbose) {
            process.stderr.write(line + '\n');
          }

          const extracted = extractActivities(line, opts.sessionId, deps.onDebug);
          for (const activity of extracted) {
            if (activities.length >= MAX_ACTIVITIES) {
              activities.shift();
            }
            activities.push(activity);
            currentActivity = activity;
            deps.onActivity?.(opts.sessionId, activity);
          }

          // Detect first user message
          try {
            const msg = JSON.parse(line) as Record<string, unknown>;
            if (
              msg.type === 'user' &&
              !firstUserMessageSeen &&
              opts.onFirstUserMessage
            ) {
              const message = msg.message as Record<string, unknown> | undefined;
              const content = message?.content;
              let text: string | undefined;
              if (typeof content === 'string') {
                text = content;
              } else if (Array.isArray(content)) {
                for (const block of content) {
                  if (
                    block &&
                    typeof block === 'object' &&
                    (block as Record<string, unknown>).type === 'text'
                  ) {
                    text = (block as Record<string, unknown>).text as string;
                    break;
                  }
                }
              }
              text = text?.trim();
              if (text && !msg.parent_tool_use_id && !msg.isSynthetic) {
                firstUserMessageSeen = true;
                opts.onFirstUserMessage(text);
              }
            }
          } catch {
            // Non-JSON line, skip
          }
        });
      }

      const done = new Promise<SessionDoneStatus>((resolve) => {
        child.on('close', (code, signal) => {
          if (signal === 'SIGTERM' || signal === 'SIGINT') {
            deps.onDebug(`[bridge:session] sessionId=${opts.sessionId} interrupted`);
            resolve('interrupted');
          } else if (code === 0) {
            deps.onDebug(`[bridge:session] sessionId=${opts.sessionId} completed`);
            resolve('completed');
          } else {
            deps.onDebug(`[bridge:session] sessionId=${opts.sessionId} failed exit_code=${code}`);
            resolve('failed');
          }
        });

        child.on('error', (err) => {
          deps.onDebug(`[bridge:session] sessionId=${opts.sessionId} spawn error: ${err.message}`);
          resolve('failed');
        });
      });

      const handle: SessionHandle = {
        sessionId: opts.sessionId,
        done,
        activities,
        accessToken: opts.accessToken,
        lastStderr,
        get currentActivity(): SessionActivity | null {
          return currentActivity;
        },
        kill(): void {
          if (!child.killed) {
            deps.onDebug(`[bridge:session] Sending SIGTERM to sessionId=${opts.sessionId}`);
            if (process.platform === 'win32') {
              child.kill();
            } else {
              child.kill('SIGTERM');
            }
          }
        },
        forceKill(): void {
          if (!sigkillSent && child.pid) {
            sigkillSent = true;
            deps.onDebug(`[bridge:session] Sending SIGKILL to sessionId=${opts.sessionId}`);
            if (process.platform === 'win32') {
              child.kill();
            } else {
              child.kill('SIGKILL');
            }
          }
        },
        writeStdin(data: string): void {
          if (child.stdin && !child.stdin.destroyed) {
            deps.onDebug(`[bridge:ws] sessionId=${opts.sessionId} >>> ${data.slice(0, 200)}`);
            child.stdin.write(data);
          }
        },
        updateAccessToken(token: string): void {
          handle.accessToken = token;
          handle.writeStdin(
            JSON.stringify({
              type: 'update_environment_variables',
              variables: { CLAUDE_CODE_SESSION_ACCESS_TOKEN: token },
            }) + '\n'
          );
          deps.onDebug(`[bridge:session] Sent token refresh via stdin for sessionId=${opts.sessionId}`);
        },
      };

      return handle;
    },
  };
}
