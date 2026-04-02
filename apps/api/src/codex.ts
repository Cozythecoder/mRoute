import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";

export interface CodexWorkbenchMessage {
  id: string;
  role: "user" | "assistant" | "error";
  content: string;
  createdAt: string;
  meta?: Record<string, unknown>;
}

export interface CodexWorkbenchSession {
  id: string;
  title: string;
  cwd: string;
  status: "idle" | "running" | "error";
  threadId?: string;
  createdAt: string;
  updatedAt: string;
  messages: CodexWorkbenchMessage[];
  lastExitCode?: number;
  lastUsage?: Record<string, unknown>;
  lastStderr?: string;
}

export interface CodexWorkbenchStatus {
  available: boolean;
  binary: string;
  version?: string;
  error?: string;
  sessionCount: number;
  stateRoot: string;
}

export interface CodexController {
  getStatus(): Promise<CodexWorkbenchStatus>;
  listSessions(): Promise<CodexWorkbenchSession[]>;
  createSession(input?: { title?: string; cwd?: string }): Promise<CodexWorkbenchSession>;
  getSession(id: string): Promise<CodexWorkbenchSession | undefined>;
  sendMessage(
    id: string,
    input: {
      content: string;
    }
  ): Promise<CodexWorkbenchSession>;
}

interface CodexExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const content = await readFile(filePath, "utf8");
    return JSON.parse(content) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile(filePath: string, payload: unknown): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  await rename(tempPath, filePath);
}

function parseJsonLines(stdout: string): Array<Record<string, unknown>> {
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("{") && line.endsWith("}"))
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as Record<string, unknown>];
      } catch {
        return [];
      }
    });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

async function runCodex(binary: string, args: string[]): Promise<CodexExecResult> {
  return new Promise<CodexExecResult>((resolveResult, rejectResult) => {
    const child = spawn(binary, args, {
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });

    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });

    child.on("error", (error) => {
      rejectResult(error);
    });

    child.on("close", (code) => {
      resolveResult({
        code: typeof code === "number" ? code : 1,
        stdout,
        stderr
      });
    });
  });
}

export function createCodexController(stateRoot: string, binary = "codex"): CodexController {
  const root = resolve(stateRoot, "codex");
  const sessionsRoot = join(root, "sessions");

  async function sessionPath(id: string): Promise<string> {
    await mkdir(sessionsRoot, { recursive: true });
    return join(sessionsRoot, `${id}.json`);
  }

  async function saveSession(session: CodexWorkbenchSession): Promise<void> {
    await writeJsonFile(await sessionPath(session.id), session);
  }

  async function readSession(id: string): Promise<CodexWorkbenchSession | undefined> {
    return readJsonFile<CodexWorkbenchSession | undefined>(await sessionPath(id), undefined);
  }

  async function listSessions(): Promise<CodexWorkbenchSession[]> {
    await mkdir(sessionsRoot, { recursive: true });
    const entries = await readdir(sessionsRoot, { withFileTypes: true });
    const sessions = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && extname(entry.name) === ".json")
        .map(async (entry) => readJsonFile<CodexWorkbenchSession | undefined>(join(sessionsRoot, entry.name), undefined))
    );

    return sessions
      .filter((entry): entry is CodexWorkbenchSession => Boolean(entry))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  return {
    async getStatus(): Promise<CodexWorkbenchStatus> {
      const sessions = await listSessions();

      try {
        const result = await runCodex(binary, ["--version"]);
        const version = result.stdout.trim() || result.stderr.trim();

        if (result.code !== 0) {
          return {
            available: false,
            binary,
            ...(version ? { version } : {}),
            error: result.stderr.trim() || `codex exited with code ${result.code}`,
            sessionCount: sessions.length,
            stateRoot: root
          };
        }

        return {
          available: true,
          binary,
          version,
          sessionCount: sessions.length,
          stateRoot: root
        };
      } catch (error) {
        return {
          available: false,
          binary,
          error: error instanceof Error ? error.message : String(error),
          sessionCount: sessions.length,
          stateRoot: root
        };
      }
    },

    async listSessions(): Promise<CodexWorkbenchSession[]> {
      return listSessions();
    },

    async createSession(input: { title?: string; cwd?: string } = {}): Promise<CodexWorkbenchSession> {
      const now = nowIso();
      const session: CodexWorkbenchSession = {
        id: randomUUID(),
        title: input.title?.trim() || "Codex Session",
        cwd: resolve(input.cwd ?? process.cwd()),
        status: "idle",
        createdAt: now,
        updatedAt: now,
        messages: []
      };
      await saveSession(session);
      return session;
    },

    async getSession(id: string): Promise<CodexWorkbenchSession | undefined> {
      return readSession(id);
    },

    async sendMessage(
      id: string,
      input: {
        content: string;
      }
    ): Promise<CodexWorkbenchSession> {
      const session = await readSession(id);

      if (!session) {
        throw new Error(`Codex session "${id}" was not found.`);
      }

      const prompt = input.content.trim();

      if (!prompt) {
        throw new Error("Codex messages require non-empty content.");
      }

      const userMessage: CodexWorkbenchMessage = {
        id: randomUUID(),
        role: "user",
        content: prompt,
        createdAt: nowIso()
      };

      session.messages.push(userMessage);
      session.status = "running";
      session.updatedAt = userMessage.createdAt;
      await saveSession(session);

      const baseArgs = ["-C", session.cwd];
      const args = session.threadId
        ? [...baseArgs, "exec", "resume", "--skip-git-repo-check", "--json", session.threadId, prompt]
        : [...baseArgs, "exec", "--skip-git-repo-check", "--json", prompt];

      let execResult: CodexExecResult;

      try {
        execResult = await runCodex(binary, args);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const errorMessage: CodexWorkbenchMessage = {
          id: randomUUID(),
          role: "error",
          content: message,
          createdAt: nowIso()
        };
        session.messages.push(errorMessage);
        session.status = "error";
        session.updatedAt = errorMessage.createdAt;
        session.lastStderr = message;
        session.lastExitCode = 1;
        await saveSession(session);
        throw error;
      }

      const events = parseJsonLines(execResult.stdout);
      const threadEvent = events.find((event) => event.type === "thread.started" && typeof event.thread_id === "string");
      const messageEvents = events.filter(
        (event) => event.type === "item.completed" && isRecord(event.item) && event.item.type === "agent_message"
      );
      const lastMessageEvent = messageEvents.at(-1);
      const usageEvent = events.find((event) => event.type === "turn.completed" && isRecord(event.usage));
      const assistantText =
        isRecord(lastMessageEvent?.item) && typeof lastMessageEvent.item.text === "string" ? lastMessageEvent.item.text : undefined;

      if (!session.threadId && threadEvent && typeof threadEvent.thread_id === "string") {
        session.threadId = threadEvent.thread_id;
      }

      session.lastExitCode = execResult.code;
      if (execResult.stderr.trim()) {
        session.lastStderr = execResult.stderr.trim();
      } else {
        delete session.lastStderr;
      }

      if (isRecord(usageEvent?.usage)) {
        session.lastUsage = usageEvent.usage;
      } else {
        delete session.lastUsage;
      }

      if (execResult.code === 0 && assistantText) {
        const assistantMessage: CodexWorkbenchMessage = {
          id: randomUUID(),
          role: "assistant",
          content: assistantText,
          createdAt: nowIso()
        };
        session.messages.push(assistantMessage);
        session.status = "idle";
        session.updatedAt = assistantMessage.createdAt;
        await saveSession(session);
        return session;
      }

      const errorText =
        execResult.stderr.trim() ||
        (isRecord(lastMessageEvent?.item) && typeof lastMessageEvent.item.text === "string" ? lastMessageEvent.item.text : "") ||
        "Codex did not return a final assistant message.";
      const errorMessage: CodexWorkbenchMessage = {
        id: randomUUID(),
        role: "error",
        content: errorText,
        createdAt: nowIso()
      };
      session.messages.push(errorMessage);
      session.status = "error";
      session.updatedAt = errorMessage.createdAt;
      await saveSession(session);
      return session;
    }
  };
}
