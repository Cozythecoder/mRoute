/**
 * Git Routes - API endpoints for Git operations
 */

import { execSync, spawn } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const execAsync = promisify(execSync);

interface GitStatus {
  branch: string;
  ahead: number;
  behind: number;
  staged: GitFileChange[];
  unstaged: GitFileChange[];
  untracked: string[];
  conflicted: string[];
  stashed: number;
  clean: boolean;
}

interface GitFileChange {
  path: string;
  status: "added" | "modified" | "deleted" | "renamed";
  originalPath?: string;
  diff?: string;
}

interface GitCommit {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  email: string;
  date: string;
  relativeDate: string;
  parents: string[];
  branch?: string;
  tags: string[];
}

interface GitBranch {
  name: string;
  current: boolean;
  remote?: string;
  ahead: number;
  behind: number;
  lastCommit?: string;
}

interface GitDiff {
  path: string;
  oldPath?: string;
  status: "added" | "modified" | "deleted" | "renamed";
  additions: number;
  deletions: number;
  diff: string;
}

interface GitStash {
  index: number;
  message: string;
  branch: string;
  date: string;
}

// Helper to execute git commands
async function execGit(args: string[], cwd: string = process.cwd()): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("git", args, { cwd, env: process.env });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("close", (code) => {
      if (code === 0 || (code === 1 && stdout)) {
        resolve(stdout.trim());
      } else {
        reject(new Error(stderr || `Git command failed with code ${code}`));
      }
    });

    child.on("error", (err) => {
      reject(new Error(`Failed to execute git: ${err.message}`));
    });
  });
}

// Check if directory is a git repository
async function isGitRepo(cwd: string): Promise<boolean> {
  try {
    await execGit(["rev-parse", "--git-dir"], cwd);
    return true;
  } catch {
    return false;
  }
}

// Get current branch name
async function getCurrentBranch(cwd: string): Promise<string> {
  try {
    return await execGit(["rev-parse", "--abbrev-ref", "HEAD"], cwd);
  } catch {
    return "HEAD";
  }
}

// Get git status
async function getGitStatus(cwd: string): Promise<GitStatus> {
  if (!(await isGitRepo(cwd))) {
    throw new Error("Not a git repository");
  }

  const branch = await getCurrentBranch(cwd);

  // Get ahead/behind count
  let ahead = 0;
  let behind = 0;
  try {
    const upstream = await execGit(["rev-parse", "--abbrev-ref", "@{upstream}"], cwd);
    const counts = await execGit(["rev-list", "--left-right", "--count", `${branch}...${upstream}`], cwd);
    const [a, b] = counts.split("\t").map(n => parseInt(n, 10));
    ahead = a || 0;
    behind = b || 0;
  } catch {
    // No upstream
  }

  // Get stash count
  let stashed = 0;
  try {
    const stashList = await execGit(["stash", "list"], cwd);
    stashed = stashList ? stashList.split("\n").filter(l => l.trim()).length : 0;
  } catch {
    // No stash
  }

  // Parse status
  const staged: GitFileChange[] = [];
  const unstaged: GitFileChange[] = [];
  const untracked: string[] = [];
  const conflicted: string[] = [];

  try {
    const statusOutput = await execGit(["status", "--porcelain", "-z", "--find-renames"], cwd);
    if (statusOutput) {
      const entries = statusOutput.split("\0").filter(Boolean);

      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]!;
        if (entry.length < 3) continue;

        const x = entry[0]!; // staged status
        const y = entry[1]!; // unstaged status
        const rest = entry.slice(3);

        // Handle renamed files (they have format: XY oldpath\0newpath)
        if (x === "R" || y === "R") {
          const newPath = entries[i + 1];
          if (newPath) {
            i++; // Skip the next entry as it's the new path
            if (x !== " ") {
              staged.push({ path: newPath, status: "renamed", originalPath: rest });
            }
            if (y !== " ") {
              unstaged.push({ path: newPath, status: "renamed", originalPath: rest });
            }
          }
          continue;
        }

        const change: GitFileChange = { path: rest, status: getStatusFromCode(x !== " " ? x : y) };

        // Conflicted
        if (x === "U" || y === "U" || x === "A" && y === "A" || x === "D" && y === "D") {
          conflicted.push(rest);
        }
        // Untracked
        else if (x === "?" && y === "?") {
          untracked.push(rest);
        }
        // Staged
        else if (x !== " " && x !== "?") {
          staged.push(change);
        }
        // Unstaged
        else if (y !== " ") {
          unstaged.push(change);
        }
      }
    }
  } catch {
    // No changes
  }

  const clean = staged.length === 0 && unstaged.length === 0 && untracked.length === 0 && conflicted.length === 0;

  return {
    branch,
    ahead,
    behind,
    staged,
    unstaged,
    untracked,
    conflicted,
    stashed,
    clean,
  };
}

function getStatusFromCode(code: string): "added" | "modified" | "deleted" | "renamed" {
  switch (code) {
    case "A": return "added";
    case "M": return "modified";
    case "D": return "deleted";
    case "R": return "renamed";
    default: return "modified";
  }
}

// Get diff for files
async function getDiff(files: string[], staged: boolean, cwd: string): Promise<GitDiff[]> {
  const diffs: GitDiff[] = [];

  for (const file of files) {
    try {
      const args = staged ? ["diff", "--cached", "--", file] : ["diff", "--", file];
      const diffOutput = await execGit(args, cwd);

      let additions = 0;
      let deletions = 0;

      if (diffOutput) {
        for (const line of diffOutput.split("\n")) {
          if (line.startsWith("+") && !line.startsWith("+++")) additions++;
          if (line.startsWith("-") && !line.startsWith("---")) deletions++;
        }
      }

      diffs.push({
        path: file,
        status: "modified",
        additions,
        deletions,
        diff: diffOutput || "",
      });
    } catch {
      // File might be new or deleted
    }
  }

  return diffs;
}

// Get commit log
async function getLog(options: { maxCount?: number; branch?: string; skip?: number }, cwd: string): Promise<GitCommit[]> {
  const { maxCount = 50, branch, skip = 0 } = options;

  const args = [
    "log",
    `--max-count=${maxCount}`,
    `--skip=${skip}`,
    "--pretty=format:%H|%h|%s|%an|%ae|%ai|%ar|%P|%D",
    branch || "HEAD",
  ];

  const output = await execGit(args, cwd);
  const commits: GitCommit[] = [];

  for (const line of output.split("\n")) {
    const parts = line.split("|");
    if (parts.length >= 8) {
      const [hash, shortHash, message, author, email, date, relativeDate, parents, refs] = parts;
      const tags: string[] = [];
      let branchName: string | undefined;

      if (refs) {
        for (const ref of refs.split(",")) {
          const trimmed = ref.trim();
          if (trimmed.startsWith("tag: ")) {
            tags.push(trimmed.slice(5));
          } else if (!trimmed.startsWith("HEAD")) {
            branchName = trimmed;
          }
        }
      }

      commits.push({
        hash: hash!,
        shortHash: shortHash!,
        message: message!,
        author: author!,
        email: email!,
        date: date!,
        relativeDate: relativeDate!,
        parents: parents ? parents.split(" ").filter(Boolean) : [],
        branch: branchName,
        tags,
      });
    }
  }

  return commits;
}

// Get branches
async function getBranches(cwd: string): Promise<GitBranch[]> {
  const args = ["branch", "-vv", "--format=%(refname:short)|%(HEAD)|%(upstream:short)|%(upstream:track)"];
  const output = await execGit(args, cwd);

  const branches: GitBranch[] = [];

  for (const line of output.split("\n")) {
    if (!line.trim()) continue;
    const [name, isCurrent, remote, track] = line.split("|");

    let ahead = 0;
    let behind = 0;

    if (track) {
      const match = track.match(/\[ahead\s+(\d+)(?:,\s*behind\s+(\d+))?\]/);
      if (match) {
        ahead = parseInt(match[1]!, 10) || 0;
        behind = parseInt(match[2]!, 10) || 0;
      }
      const behindMatch = track.match(/\[behind\s+(\d+)\]/);
      if (behindMatch) {
        behind = parseInt(behindMatch[1]!, 10);
      }
    }

    branches.push({
      name: name!,
      current: isCurrent === "*",
      remote: remote || undefined,
      ahead,
      behind,
    });
  }

  return branches;
}

// Create commit
async function createCommit(message: string, files: string[] | undefined, options: { amend?: boolean; noVerify?: boolean }, cwd: string): Promise<{ hash: string; shortHash: string }> {
  const { amend = false, noVerify = false } = options;

  // Stage files if specified
  if (files && files.length > 0) {
    await execGit(["add", "--", ...files], cwd);
  } else if (!amend) {
    // Stage all changes for commit
    await execGit(["add", "-A"], cwd);
  }

  // Create commit
  const args = ["commit"];
  if (amend) args.push("--amend", "--no-edit");
  args.push("-m", message);
  if (noVerify) args.push("--no-verify");

  await execGit(args, cwd);

  // Get the commit hash
  const hash = await execGit(["rev-parse", "HEAD"], cwd);
  const shortHash = await execGit(["rev-parse", "--short", "HEAD"], cwd);

  return { hash, shortHash };
}

// Push changes
async function pushChanges(options: { force?: boolean; setUpstream?: boolean; remote?: string; branch?: string } = {}, cwd: string): Promise<void> {
  const { force = false, setUpstream = false, remote = "origin", branch } = options;

  const args = ["push"];
  if (force) args.push("--force");
  if (setUpstream) args.push("--set-upstream");
  args.push(remote);
  if (branch) args.push(branch);

  await execGit(args, cwd);
}

// Create/switch branch
async function switchBranch(branch: string, options: { create?: boolean; from?: string } = {}, cwd: string): Promise<void> {
  const { create = false, from } = options;

  const args = ["checkout"];
  if (create) args.push("-b");
  args.push(branch);
  if (from) args.push(from);

  await execGit(args, cwd);
}

// Checkout files
async function checkoutFiles(files: string[], options: { staged?: boolean } = {}, cwd: string): Promise<void> {
  const { staged = false } = options;

  const args = staged ? ["checkout", "--staged", "--", ...files] : ["checkout", "--", ...files];
  await execGit(args, cwd);
}

// Stash changes
async function stashChanges(options: { message?: string; keepIndex?: boolean; includeUntracked?: boolean } = {}, cwd: string): Promise<number> {
  const { message, keepIndex = false, includeUntracked = false } = options;

  const args = ["stash", "push"];
  if (message) args.push("-m", message);
  if (keepIndex) args.push("--keep-index");
  if (includeUntracked) args.push("--include-untracked");

  await execGit(args, cwd);

  // Return new stash count
  const stashList = await execGit(["stash", "list"], cwd);
  return stashList ? stashList.split("\n").filter(l => l.trim()).length : 0;
}

// Pop stash
async function popStash(index: number = 0, cwd: string): Promise<void> {
  await execGit(["stash", "pop", `stash@{${index}}`], cwd);
}

// Get stash list
async function getStashList(cwd: string): Promise<GitStash[]> {
  const output = await execGit(["stash", "list", "--format=%gd|%s|%cr"], cwd);
  const stashes: GitStash[] = [];

  for (const line of output.split("\n")) {
    if (!line.trim()) continue;
    const [ref, message, date] = line.split("|");
    const match = ref!.match(/stash@\{(\d+)\}/);
    if (match) {
      stashes.push({
        index: parseInt(match[1]!, 10),
        message: message || "WIP",
        branch: "unknown",
        date: date || "unknown",
      });
    }
  }

  return stashes;
}

// Generate commit message with AI
async function generateCommitMessage(cwd: string, apiClient: { chat: (req: { messages: Array<{ role: string; content: string }> }) => Promise<{ content: string }> }): Promise<string> {
  const status = await getGitStatus(cwd);

  if (status.clean) {
    throw new Error("No changes to commit");
  }

  // Build context for AI
  let context = "Git changes summary:\n\n";

  if (status.staged.length > 0) {
    context += "Staged changes:\n";
    for (const file of status.staged) {
      context += `- ${file.status}: ${file.path}${file.originalPath ? ` (from ${file.originalPath})` : ""}\n`;
    }
    context += "\n";
  }

  if (status.unstaged.length > 0) {
    context += "Unstaged changes:\n";
    for (const file of status.unstaged) {
      context += `- ${file.status}: ${file.path}${file.originalPath ? ` (from ${file.originalPath})` : ""}\n`;
    }
    context += "\n";
  }

  // Get diffs for staged files
  if (status.staged.length > 0) {
    try {
      const diffOutput = await execGit(["diff", "--cached", "--stat"], cwd);
      context += `\nDiff stats:\n${diffOutput}\n`;
    } catch {
      // Ignore
    }
  }

  const response = await apiClient.chat({
    messages: [
      {
        role: "system",
        content: "You are a helpful assistant that writes concise, conventional commit messages. Analyze the git changes and generate a clear, descriptive commit message following conventional commit format (e.g., 'feat: add user authentication', 'fix: resolve null pointer exception'). Keep it under 72 characters for the first line. Be specific but concise."
      },
      {
        role: "user",
        content: context,
      },
    ],
  });

  return response.content.trim();
}

// API Route Handlers
export async function handleGitRoutes(
  url: string,
  method: string,
  body: string,
  cwd: string,
  apiClient: { chat: (req: { messages: Array<{ role: string; content: string }> }) => Promise<{ content: string }> }
): Promise<{ status: number; body: unknown } | null> {
  const isGitEndpoint = url.startsWith("/api/git");
  if (!isGitEndpoint) return null;

  const payload = body ? JSON.parse(body) : {};

  // GET /api/git/status - Get git status
  if (url === "/api/git/status" && method === "GET") {
    try {
      const status = await getGitStatus(cwd);
      return { status: 200, body: { success: true, status } };
    } catch (error) {
      return { status: 400, body: { success: false, error: error instanceof Error ? error.message : "Failed to get status" } };
    }
  }

  // POST /api/git/commit - Create commit
  if (url === "/api/git/commit" && method === "POST") {
    const message = payload.message as string;
    const files = payload.files as string[] | undefined;
    const amend = payload.amend === true;
    const noVerify = payload.noVerify === true;
    const generate = payload.generate === true;

    if (!message && !generate) {
      return { status: 400, body: { success: false, error: "Message is required or use generate=true" } };
    }

    try {
      let commitMessage = message;
      if (generate) {
        commitMessage = await generateCommitMessage(cwd, apiClient);
      }

      const result = await createCommit(commitMessage!, files, { amend, noVerify }, cwd);
      return {
        status: 201,
        body: {
          success: true,
          hash: result.hash,
          shortHash: result.shortHash,
          message: commitMessage,
        },
      };
    } catch (error) {
      return { status: 400, body: { success: false, error: error instanceof Error ? error.message : "Failed to create commit" } };
    }
  }

  // POST /api/git/push - Push changes
  if (url === "/api/git/push" && method === "POST") {
    const force = payload.force === true;
    const setUpstream = payload.setUpstream === true;
    const remote = payload.remote as string || "origin";
    const branch = payload.branch as string | undefined;

    try {
      await pushChanges({ force, setUpstream, remote, branch }, cwd);
      return { status: 200, body: { success: true, message: "Pushed successfully" } };
    } catch (error) {
      return { status: 400, body: { success: false, error: error instanceof Error ? error.message : "Failed to push" } };
    }
  }

  // POST /api/git/branch - Create/switch branch
  if (url === "/api/git/branch" && method === "POST") {
    const name = payload.name as string;
    const create = payload.create !== false; // Default to creating if not exists
    const from = payload.from as string | undefined;
    const switchTo = payload.switch !== false;

    if (!name) {
      return { status: 400, body: { success: false, error: "Branch name is required" } };
    }

    try {
      if (switchTo) {
        await switchBranch(name, { create, from }, cwd);
      } else {
        // Just create without switching
        await execGit(["branch", name, ...(from ? [from] : [])], cwd);
      }
      return { status: 200, body: { success: true, branch: name } };
    } catch (error) {
      return { status: 400, body: { success: false, error: error instanceof Error ? error.message : "Failed to create/switch branch" } };
    }
  }

  // GET /api/git/branches - List branches
  if (url === "/api/git/branches" && method === "GET") {
    try {
      const branches = await getBranches(cwd);
      return { status: 200, body: { success: true, branches } };
    } catch (error) {
      return { status: 400, body: { success: false, error: error instanceof Error ? error.message : "Failed to list branches" } };
    }
  }

  // POST /api/git/checkout - Checkout files
  if (url === "/api/git/checkout" && method === "POST") {
    const files = payload.files as string[];
    const staged = payload.staged === true;

    if (!files || files.length === 0) {
      return { status: 400, body: { success: false, error: "Files are required" } };
    }

    try {
      await checkoutFiles(files, { staged }, cwd);
      return { status: 200, body: { success: true, message: "Files checked out" } };
    } catch (error) {
      return { status: 400, body: { success: false, error: error instanceof Error ? error.message : "Failed to checkout files" } };
    }
  }

  // GET /api/git/diff - Get diff
  if (url === "/api/git/diff" && method === "GET") {
    const files = payload.files as string[] | undefined;
    const staged = payload.staged === true;

    try {
      const fileList = files || [];
      const diffs = await getDiff(fileList, staged, cwd);
      return { status: 200, body: { success: true, diffs } };
    } catch (error) {
      return { status: 400, body: { success: false, error: error instanceof Error ? error.message : "Failed to get diff" } };
    }
  }

  // GET /api/git/log - Get commit log
  if (url === "/api/git/log" && method === "GET") {
    const maxCount = payload.maxCount ? parseInt(payload.maxCount as string, 10) : 50;
    const branch = payload.branch as string | undefined;
    const skip = payload.skip ? parseInt(payload.skip as string, 10) : 0;

    try {
      const commits = await getLog({ maxCount, branch, skip }, cwd);
      return { status: 200, body: { success: true, commits } };
    } catch (error) {
      return { status: 400, body: { success: false, error: error instanceof Error ? error.message : "Failed to get log" } };
    }
  }

  // POST /api/git/stash - Stash changes
  if (url === "/api/git/stash" && method === "POST") {
    const action = payload.action as "push" | "pop" | "list" | "drop" | "apply" | "clear";
    const message = payload.message as string | undefined;
    const index = payload.index !== undefined ? parseInt(payload.index as string, 10) : 0;

    try {
      switch (action) {
        case "push": {
          const count = await stashChanges({ message, keepIndex: payload.keepIndex === true, includeUntracked: payload.includeUntracked === true }, cwd);
          return { status: 200, body: { success: true, stashes: count } };
        }
        case "pop": {
          await popStash(index, cwd);
          const list = await getStashList(cwd);
          return { status: 200, body: { success: true, stashes: list } };
        }
        case "list": {
          const list = await getStashList(cwd);
          return { status: 200, body: { success: true, stashes: list } };
        }
        case "drop": {
          await execGit(["stash", "drop", `stash@{${index}}`], cwd);
          const list = await getStashList(cwd);
          return { status: 200, body: { success: true, stashes: list } };
        }
        case "apply": {
          await execGit(["stash", "apply", `stash@{${index}}`], cwd);
          return { status: 200, body: { success: true, message: "Stash applied" } };
        }
        case "clear": {
          await execGit(["stash", "clear"], cwd);
          return { status: 200, body: { success: true, stashes: [] } };
        }
        default:
          return { status: 400, body: { success: false, error: "Invalid stash action" } };
      }
    } catch (error) {
      return { status: 400, body: { success: false, error: error instanceof Error ? error.message : "Stash operation failed" } };
    }
  }

  // POST /api/git/pr - Create PR
  if (url === "/api/git/pr" && method === "POST") {
    const title = payload.title as string;
    const body = payload.body as string | undefined;
    const base = payload.base as string | undefined;
    const head = payload.head as string | undefined;
    const draft = payload.draft === true;

    if (!title) {
      return { status: 400, body: { success: false, error: "Title is required" } };
    }

    try {
      // Detect platform
      const remoteUrl = await execGit(["remote", "get-url", "origin"], cwd);
      let prUrl: string;
      let platform: string;

      if (remoteUrl.includes("github.com")) {
        platform = "github";
        const match = remoteUrl.match(/github\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?$/);
        if (!match) {
          throw new Error("Could not parse GitHub URL");
        }
        const [, owner, repo] = match;
        const currentBranch = await getCurrentBranch(cwd);
        prUrl = `https://github.com/${owner}/${repo}/compare/${base || "main"}...${head || currentBranch}?expand=1&title=${encodeURIComponent(title)}${body ? `&body=${encodeURIComponent(body)}` : ""}${draft ? "&draft=1" : ""}`;
      } else if (remoteUrl.includes("gitlab.com")) {
        platform = "gitlab";
        const match = remoteUrl.match(/gitlab\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?$/);
        if (!match) {
          throw new Error("Could not parse GitLab URL");
        }
        const [, owner, repo] = match;
        const currentBranch = await getCurrentBranch(cwd);
        prUrl = `https://gitlab.com/${owner}/${repo}/-/merge_requests/new?merge_request[source_branch]=${head || currentBranch}&merge_request[target_branch]=${base || "main"}&merge_request[title]=${encodeURIComponent(title)}${draft ? "&merge_request[draft]=1" : ""}`;
      } else {
        throw new Error("Unsupported git platform. Only GitHub and GitLab are supported.");
      }

      return {
        status: 200,
        body: {
          success: true,
          platform,
          url: prUrl,
          message: `Open this URL to create a PR on ${platform}:`,
        },
      };
    } catch (error) {
      return { status: 400, body: { success: false, error: error instanceof Error ? error.message : "Failed to create PR" } };
    }
  }

  // POST /api/git/pr/generate - Generate PR title and description
  if (url === "/api/git/pr/generate" && method === "POST") {
    try {
      // Get diff against base branch
      const base = payload.base as string || "main";
      const currentBranch = await getCurrentBranch(cwd);

      let diffOutput: string;
      try {
        diffOutput = await execGit(["diff", `${base}...${currentBranch}`, "--stat"], cwd);
      } catch {
        diffOutput = await execGit(["diff", `${base}..${currentBranch}`, "--stat"], cwd);
      }

      // Get commits
      const commits = await getLog({ maxCount: 10, branch: `${base}..${currentBranch}` }, cwd);

      let context = `Branch: ${currentBranch}\nBase: ${base}\n\nCommits:\n`;
      for (const commit of commits.slice(0, 5)) {
        context += `- ${commit.shortHash}: ${commit.message}\n`;
      }

      context += `\nChanges:\n${diffOutput}\n`;

      const response = await apiClient.chat({
        messages: [
          {
            role: "system",
            content: "You are a helpful assistant that writes clear, descriptive PR titles and descriptions. Generate a concise PR title (under 72 chars) and a brief description explaining the changes. Return the response in this format:\n\nTitle: <title>\n\nDescription:\n<description>"
          },
          {
            role: "user",
            content: context,
          },
        ],
      });

      const content = response.content.trim();
      const titleMatch = content.match(/Title:\s*(.+?)(?:\n|$)/);
      const descMatch = content.match(/Description:\s*([\s\S]*)$/);

      return {
        status: 200,
        body: {
          success: true,
          title: titleMatch?.[1]?.trim() || "Update code",
          description: descMatch?.[1]?.trim() || "",
        },
      };
    } catch (error) {
      return { status: 400, body: { success: false, error: error instanceof Error ? error.message : "Failed to generate PR description" } };
    }
  }

  return null;
}
