import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { createLlmCacheController, type LlmCacheController } from "@mroute/llm-cache";

export interface ScenarioSeed {
  id: string;
  title: string;
  kind: "text" | "note" | "report" | "article";
  content: string;
  source?: string;
}

export interface ScenarioEntity {
  id: string;
  name: string;
  kind: "person" | "organization" | "topic" | "location";
  evidence: string[];
  summary: string;
}

export interface ScenarioPersona {
  id: string;
  entityId: string;
  name: string;
  role: string;
  goals: string[];
  concerns: string[];
  communicationStyle: string;
  memory: string[];
}

export interface ScenarioGraphEdge {
  sourceId: string;
  targetId: string;
  relation: string;
}

export interface ScenarioProject {
  id: string;
  title: string;
  requirement: string;
  createdAt: string;
  updatedAt: string;
  status: "draft" | "world_built" | "simulated" | "reported";
  seeds: ScenarioSeed[];
  entities: ScenarioEntity[];
  personas: ScenarioPersona[];
  graphEdges: ScenarioGraphEdge[];
}

export interface ScenarioAction {
  id: string;
  round: number;
  personaId: string;
  personaName: string;
  actionType: "speak" | "react" | "organize" | "escalate" | "deescalate" | "observe";
  content: string;
  impactScore: number;
}

export interface ScenarioRound {
  round: number;
  summary: string;
  actions: ScenarioAction[];
  momentum: number;
  tension: number;
}

export interface ScenarioRun {
  id: string;
  projectId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  rounds: ScenarioRound[];
  status: "queued" | "running" | "completed";
  totalRounds: number;
}

export interface ScenarioReport {
  id: string;
  projectId: string;
  runId: string;
  createdAt: string;
  executiveSummary: string;
  outcomes: string[];
  risks: string[];
  opportunities: string[];
  markdown: string;
}

export interface ScenarioLanguageDriver {
  complete(prompt: string, options?: { model?: string; provider?: string }): Promise<string>;
}

export interface ScenarioWorkspaceOptions {
  driver?: ScenarioLanguageDriver;
  cache?: LlmCacheController<string>;
}

export interface CreateScenarioProjectInput {
  title: string;
  requirement: string;
  seeds: Array<Omit<ScenarioSeed, "id">>;
}

export interface RunScenarioOptions {
  rounds?: number;
  model?: string;
  provider?: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function sentenceCase(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/(^\w)/, (segment) => segment.toUpperCase());
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function titleTokens(text: string): string[] {
  const matches = text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/g) ?? [];
  return matches.filter((entry) => entry.length > 2);
}

function acronymTokens(text: string): string[] {
  return text.match(/\b[A-Z]{2,}\b/g) ?? [];
}

function hashtagTokens(text: string): string[] {
  return (text.match(/#[A-Za-z0-9_-]+/g) ?? []).map((entry) => entry.replace(/^#/, ""));
}

function inferEntityKind(name: string): ScenarioEntity["kind"] {
  if (/\b(Inc|Corp|Company|Agency|Committee|Group|Studio|Lab)\b/i.test(name)) {
    return "organization";
  }

  if (/\b(City|Province|State|Street|District|Town)\b/i.test(name)) {
    return "location";
  }

  const parts = name.trim().split(/\s+/);

  if (parts.length >= 2 && parts.every((entry) => /^[A-Z]/.test(entry))) {
    return "person";
  }

  return "topic";
}

function uniqueByName(values: string[]): string[] {
  return [...new Set(values.map((entry) => sentenceCase(entry)))];
}

function heuristicEntities(seeds: ScenarioSeed[]): ScenarioEntity[] {
  const evidenceMap = new Map<string, string[]>();

  for (const seed of seeds) {
    const fragments = uniqueByName([
      ...titleTokens(seed.content),
      ...acronymTokens(seed.content),
      ...hashtagTokens(seed.content)
    ]);

    for (const fragment of fragments) {
      const evidence = evidenceMap.get(fragment) ?? [];
      evidence.push(seed.title);
      evidenceMap.set(fragment, evidence);
    }
  }

  return [...evidenceMap.entries()]
    .slice(0, 12)
    .map(([name, evidence]) => ({
      id: randomUUID(),
      name,
      kind: inferEntityKind(name),
      evidence,
      summary: `${name} repeatedly appears across the uploaded seed materials and is likely to influence the scenario.`
    }));
}

function buildGraphEdges(entities: ScenarioEntity[]): ScenarioGraphEdge[] {
  const edges: ScenarioGraphEdge[] = [];

  for (let index = 0; index < entities.length - 1; index += 1) {
    const current = entities[index];
    const next = entities[index + 1];

    if (!current || !next) {
      continue;
    }

    edges.push({
      sourceId: current.id,
      targetId: next.id,
      relation: current.kind === "person" && next.kind === "organization" ? "influences" : "correlates_with"
    });
  }

  return edges;
}

function createPersonaFromEntity(entity: ScenarioEntity): ScenarioPersona {
  const roleByKind: Record<ScenarioEntity["kind"], string> = {
    person: "stakeholder",
    organization: "institution",
    topic: "narrative actor",
    location: "regional observer"
  };

  return {
    id: randomUUID(),
    entityId: entity.id,
    name: entity.name,
    role: roleByKind[entity.kind],
    goals: [
      `Protect the position of ${entity.name}.`,
      "Advance the interests most aligned with the scenario."
    ],
    concerns: [
      "Unexpected public reaction.",
      "Loss of control over the narrative."
    ],
    communicationStyle:
      entity.kind === "person"
        ? "Direct and opinionated."
        : entity.kind === "organization"
          ? "Measured and institutional."
          : "Signal-seeking and adaptive.",
    memory: [entity.summary]
  };
}

async function driverComplete(
  driver: ScenarioLanguageDriver | undefined,
  cache: LlmCacheController<string>,
  prompt: string,
  options: { model?: string; provider?: string } = {}
): Promise<string | undefined> {
  if (!driver) {
    return undefined;
  }

  const request = {
    provider: options.provider ?? "scenario-engine",
    model: options.model ?? "planner",
    messages: [{ role: "user", content: prompt }]
  };
  const cached = await cache.get(request);

  if (cached?.response) {
    return cached.response;
  }

  try {
    const response = await driver.complete(prompt, options);
    await cache.set(request, response);
    return response;
  } catch {
    // Scenario flows must degrade to heuristic/local behavior when no provider
    // auth or network is available during first-run usage.
    return undefined;
  }
}

async function enrichPersonas(
  personas: ScenarioPersona[],
  project: ScenarioProject,
  driver: ScenarioLanguageDriver | undefined,
  cache: LlmCacheController<string>,
  options: { model?: string; provider?: string }
): Promise<ScenarioPersona[]> {
  if (!driver) {
    return personas;
  }

  return Promise.all(
    personas.map(async (persona) => {
      const prompt = [
        `Project: ${project.title}`,
        `Requirement: ${project.requirement}`,
        `Persona: ${persona.name} (${persona.role})`,
        "Return one short paragraph that sharpens this persona's worldview, motivation, and communication style."
      ].join("\n");
      const completion = await driverComplete(driver, cache, prompt, options);

      return completion
        ? {
            ...persona,
            memory: [...persona.memory, completion]
          }
        : persona;
    })
  );
}

function summarizeRound(actions: ScenarioAction[]): string {
  if (actions.length === 0) {
    return "No meaningful actions were produced in this round.";
  }

  return actions
    .slice(0, 3)
    .map((action) => `${action.personaName} chose to ${action.actionType}: ${action.content}`)
    .join(" ");
}

function deterministicAction(persona: ScenarioPersona, round: number, requirement: string): ScenarioAction {
  const actionTypePool: ScenarioAction["actionType"][] = ["speak", "react", "organize", "observe", "escalate", "deescalate"];
  const actionType = actionTypePool[(round + persona.name.length) % actionTypePool.length] ?? "observe";
  const content = sentenceCase(
    `${persona.name} tries to ${actionType.replace("_", " ")} around ${requirement.toLowerCase()} while protecting ${persona.goals[0]?.toLowerCase() ?? "their interests"}.`
  );

  return {
    id: randomUUID(),
    round,
    personaId: persona.id,
    personaName: persona.name,
    actionType,
    content,
    impactScore: clamp((persona.name.length + round * 3) % 10, 1, 9)
  };
}

async function generateAction(
  persona: ScenarioPersona,
  round: number,
  project: ScenarioProject,
  previousSummary: string,
  driver: ScenarioLanguageDriver | undefined,
  cache: LlmCacheController<string>,
  options: { model?: string; provider?: string }
): Promise<ScenarioAction> {
  if (!driver) {
    return deterministicAction(persona, round, project.requirement);
  }

  const prompt = [
    `Project: ${project.title}`,
    `Requirement: ${project.requirement}`,
    `Round: ${round}`,
    `Previous summary: ${previousSummary || "none"}`,
    `Persona: ${persona.name}`,
    `Role: ${persona.role}`,
    `Goals: ${persona.goals.join("; ")}`,
    `Concerns: ${persona.concerns.join("; ")}`,
    `Style: ${persona.communicationStyle}`,
    "Write one short action the persona would take next in this simulated world."
  ].join("\n");
  const completion = await driverComplete(driver, cache, prompt, options);

  if (!completion) {
    return deterministicAction(persona, round, project.requirement);
  }

  return {
    id: randomUUID(),
    round,
    personaId: persona.id,
    personaName: persona.name,
    actionType: "react",
    content: sentenceCase(completion),
    impactScore: clamp(Math.round(completion.length / 20), 1, 9)
  };
}

async function buildReport(
  project: ScenarioProject,
  run: ScenarioRun,
  driver: ScenarioLanguageDriver | undefined,
  cache: LlmCacheController<string>,
  options: { model?: string; provider?: string }
): Promise<ScenarioReport> {
  const fallbackSummary = `Scenario ${project.title} completed ${run.rounds.length} rounds with ${project.personas.length} personas. The strongest momentum came from ${run.rounds[run.rounds.length - 1]?.summary ?? "the final round summary"}.`;
  let executiveSummary = fallbackSummary;

  if (driver) {
    const prompt = [
      `Project: ${project.title}`,
      `Requirement: ${project.requirement}`,
      `Rounds: ${run.rounds.map((round) => `Round ${round.round}: ${round.summary}`).join("\n")}`,
      "Write an executive summary with concrete outcomes, risks, and opportunities."
    ].join("\n");
    executiveSummary = (await driverComplete(driver, cache, prompt, options)) ?? fallbackSummary;
  }

  const risks = run.rounds
    .filter((round) => round.tension >= 6)
    .slice(0, 3)
    .map((round) => `Round ${round.round} showed elevated tension around ${round.summary.toLowerCase()}`);
  const opportunities = run.rounds
    .filter((round) => round.momentum >= 6)
    .slice(0, 3)
    .map((round) => `Round ${round.round} created forward momentum through ${round.summary.toLowerCase()}`);
  const outcomes = run.rounds.slice(-3).map((round) => `Round ${round.round}: ${round.summary}`);
  const markdown = [
    `# ${project.title}`,
    "",
    "## Executive Summary",
    executiveSummary,
    "",
    "## Outcomes",
    ...outcomes.map((entry) => `- ${entry}`),
    "",
    "## Risks",
    ...(risks.length > 0 ? risks.map((entry) => `- ${entry}`) : ["- No major risk spikes were detected."]),
    "",
    "## Opportunities",
    ...(opportunities.length > 0
      ? opportunities.map((entry) => `- ${entry}`)
      : ["- The simulation remained stable without a dominant breakout opportunity."])
  ].join("\n");

  return {
    id: randomUUID(),
    projectId: project.id,
    runId: run.id,
    createdAt: nowIso(),
    executiveSummary,
    outcomes,
    risks,
    opportunities,
    markdown
  };
}

async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const content = await readFile(filePath, "utf8");
    return JSON.parse(content) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(filePath: string, payload: unknown): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

export class ScenarioWorkspace {
  private readonly cache: LlmCacheController<string>;
  private readonly projectsRoot: string;
  private readonly runsRoot: string;
  private readonly reportsRoot: string;

  public constructor(private readonly rootPath: string, private readonly options: ScenarioWorkspaceOptions = {}) {
    this.cache = options.cache ?? createLlmCacheController<string>({
      backend: "memory",
      namespace: "mroute-scenario"
    });
    this.projectsRoot = join(rootPath, "projects");
    this.runsRoot = join(rootPath, "runs");
    this.reportsRoot = join(rootPath, "reports");
  }

  private async ensureDirs(): Promise<void> {
    await Promise.all([
      mkdir(this.projectsRoot, { recursive: true }),
      mkdir(this.runsRoot, { recursive: true }),
      mkdir(this.reportsRoot, { recursive: true })
    ]);
  }

  private projectPath(id: string): string {
    return join(this.projectsRoot, `${id}.json`);
  }

  private runPath(id: string): string {
    return join(this.runsRoot, `${id}.json`);
  }

  private reportPath(id: string): string {
    return join(this.reportsRoot, `${id}.json`);
  }

  public async createProject(input: CreateScenarioProjectInput): Promise<ScenarioProject> {
    await this.ensureDirs();
    const now = nowIso();
    const project: ScenarioProject = {
      id: randomUUID(),
      title: input.title,
      requirement: input.requirement,
      createdAt: now,
      updatedAt: now,
      status: "draft",
      seeds: input.seeds.map((seed) => ({
        ...seed,
        id: randomUUID()
      })),
      entities: [],
      personas: [],
      graphEdges: []
    };

    await writeJson(this.projectPath(project.id), project);
    return project;
  }

  public async getProject(id: string): Promise<ScenarioProject | undefined> {
    await this.ensureDirs();
    return readJson<ScenarioProject | undefined>(this.projectPath(id), undefined);
  }

  public async listProjects(): Promise<ScenarioProject[]> {
    await this.ensureDirs();
    const entries = await readdir(this.projectsRoot, { withFileTypes: true });
    const projects = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
        .map(async (entry) => readJson<ScenarioProject | undefined>(join(this.projectsRoot, entry.name), undefined))
    );

    return projects
      .filter((entry): entry is ScenarioProject => Boolean(entry))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  public async buildWorld(projectId: string, options: { model?: string; provider?: string } = {}): Promise<ScenarioProject> {
    const project = await this.getProject(projectId);

    if (!project) {
      throw new Error(`Scenario project "${projectId}" was not found.`);
    }

    const entities = heuristicEntities(project.seeds);
    const graphEdges = buildGraphEdges(entities);
    const personas = await enrichPersonas(
      entities.map(createPersonaFromEntity),
      project,
      this.options.driver,
      this.cache,
      options
    );
    const nextProject: ScenarioProject = {
      ...project,
      status: "world_built",
      updatedAt: nowIso(),
      entities,
      personas,
      graphEdges
    };

    await writeJson(this.projectPath(projectId), nextProject);
    return nextProject;
  }

  public async runSimulation(projectId: string, options: RunScenarioOptions = {}): Promise<ScenarioRun> {
    const project = await this.getProject(projectId);

    if (!project) {
      throw new Error(`Scenario project "${projectId}" was not found.`);
    }

    if (project.personas.length === 0) {
      throw new Error(`Scenario project "${projectId}" does not have a built world yet.`);
    }

    await this.ensureDirs();
    const totalRounds = options.rounds ?? 4;
    const run: ScenarioRun = {
      id: randomUUID(),
      projectId,
      title: `${project.title} Simulation`,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      rounds: [],
      status: "running",
      totalRounds
    };

    let previousSummary = "";

    for (let round = 1; round <= totalRounds; round += 1) {
      const actions = await Promise.all(
        project.personas.map((persona) =>
          generateAction(persona, round, project, previousSummary, this.options.driver, this.cache, options)
        )
      );
      const summary = summarizeRound(actions);
      previousSummary = summary;

      run.rounds.push({
        round,
        summary,
        actions,
        momentum: clamp(Math.round(actions.reduce((sum, action) => sum + action.impactScore, 0) / actions.length), 1, 10),
        tension: clamp(
          Math.round(actions.filter((action) => action.actionType === "escalate").length * 3 + round),
          1,
          10
        )
      });
      run.updatedAt = nowIso();
      await writeJson(this.runPath(run.id), run);
    }

    run.status = "completed";
    run.updatedAt = nowIso();
    await writeJson(this.runPath(run.id), run);

    const updatedProject: ScenarioProject = {
      ...project,
      status: "simulated",
      updatedAt: nowIso()
    };
    await writeJson(this.projectPath(project.id), updatedProject);

    return run;
  }

  public async getRun(id: string): Promise<ScenarioRun | undefined> {
    await this.ensureDirs();
    return readJson<ScenarioRun | undefined>(this.runPath(id), undefined);
  }

  public async listRuns(projectId?: string): Promise<ScenarioRun[]> {
    await this.ensureDirs();
    const entries = await readdir(this.runsRoot, { withFileTypes: true });
    const runs = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
        .map(async (entry) => readJson<ScenarioRun | undefined>(join(this.runsRoot, entry.name), undefined))
    );

    return runs
      .filter((entry): entry is ScenarioRun => Boolean(entry))
      .filter((entry) => (projectId ? entry.projectId === projectId : true))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  public async generateReport(
    runId: string,
    options: { model?: string; provider?: string } = {}
  ): Promise<ScenarioReport> {
    const run = await this.getRun(runId);

    if (!run) {
      throw new Error(`Scenario run "${runId}" was not found.`);
    }

    const project = await this.getProject(run.projectId);

    if (!project) {
      throw new Error(`Scenario project "${run.projectId}" was not found.`);
    }

    const report = await buildReport(project, run, this.options.driver, this.cache, options);
    await writeJson(this.reportPath(report.id), report);
    await writeJson(this.projectPath(project.id), {
      ...project,
      status: "reported",
      updatedAt: nowIso()
    });
    return report;
  }

  public async getReport(id: string): Promise<ScenarioReport | undefined> {
    await this.ensureDirs();
    return readJson<ScenarioReport | undefined>(this.reportPath(id), undefined);
  }

  public async listReports(projectId?: string): Promise<ScenarioReport[]> {
    await this.ensureDirs();
    const entries = await readdir(this.reportsRoot, { withFileTypes: true });
    const reports = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
        .map(async (entry) => readJson<ScenarioReport | undefined>(join(this.reportsRoot, entry.name), undefined))
    );

    return reports
      .filter((entry): entry is ScenarioReport => Boolean(entry))
      .filter((entry) => (projectId ? entry.projectId === projectId : true))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }

  public async chatWithPersona(
    runId: string,
    personaId: string,
    prompt: string,
    options: { model?: string; provider?: string } = {}
  ): Promise<string> {
    const run = await this.getRun(runId);

    if (!run) {
      throw new Error(`Scenario run "${runId}" was not found.`);
    }

    const project = await this.getProject(run.projectId);

    if (!project) {
      throw new Error(`Scenario project "${run.projectId}" was not found.`);
    }

    const persona = project.personas.find((entry) => entry.id === personaId);

    if (!persona) {
      throw new Error(`Scenario persona "${personaId}" was not found.`);
    }

    if (!this.options.driver) {
      return `${persona.name} would answer cautiously: ${sentenceCase(prompt)}`;
    }

    const completion = await driverComplete(
      this.options.driver,
      this.cache,
      [
        `You are ${persona.name}, a persona in the scenario "${project.title}".`,
        `Role: ${persona.role}`,
        `Goals: ${persona.goals.join("; ")}`,
        `Concerns: ${persona.concerns.join("; ")}`,
        `Recent rounds: ${run.rounds.slice(-2).map((round) => round.summary).join(" ")}`,
        `User prompt: ${prompt}`,
        "Respond in character and keep the answer grounded in the simulation."
      ].join("\n"),
      options
    );

    return completion ?? `${persona.name} pauses and offers a guarded answer.`;
  }
}
