import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ScenarioWorkspace } from "../src/index";

describe("@mroute/scenario-engine", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((entry) => rm(entry, { recursive: true, force: true })));
  });

  it("builds a scenario world from seed materials", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mroute-scenario-"));
    tempDirs.push(dir);
    const workspace = new ScenarioWorkspace(dir);
    const project = await workspace.createProject({
      title: "Policy Reaction",
      requirement: "Predict how the public reacts to a proposed policy memo.",
      seeds: [
        {
          title: "Policy Memo",
          kind: "report",
          content: "Alice Johnson from Civic Agency discusses Project Aurora in River City."
        }
      ]
    });

    const built = await workspace.buildWorld(project.id);

    expect(built.entities.length).toBeGreaterThan(0);
    expect(built.personas.length).toBeGreaterThan(0);
    expect(built.status).toBe("world_built");
  });

  it("runs a deterministic simulation and generates a report", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mroute-scenario-"));
    tempDirs.push(dir);
    const workspace = new ScenarioWorkspace(dir);
    const project = await workspace.createProject({
      title: "Market Rumor",
      requirement: "Predict how a market rumor evolves online.",
      seeds: [
        {
          title: "Seed Note",
          kind: "note",
          content: "Nova Labs, Orion Fund, and Maya Chen are central to the rumor."
        }
      ]
    });
    await workspace.buildWorld(project.id);
    const run = await workspace.runSimulation(project.id, {
      rounds: 3
    });
    const report = await workspace.generateReport(run.id);

    expect(run.rounds).toHaveLength(3);
    expect(report.markdown).toContain("Executive Summary");
  });

  it("uses the optional language driver for richer persona interaction", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mroute-scenario-"));
    tempDirs.push(dir);
    const driver = {
      complete: vi.fn(async (prompt: string) => `driver:${prompt.slice(0, 24)}`)
    };
    const workspace = new ScenarioWorkspace(dir, { driver });
    const project = await workspace.createProject({
      title: "Election Narrative",
      requirement: "Predict how the campaign narrative changes after a leak.",
      seeds: [
        {
          title: "Leak",
          kind: "article",
          content: "Sofia Martinez and Reform Committee respond to the Harbor State leak."
        }
      ]
    });
    const built = await workspace.buildWorld(project.id);
    const run = await workspace.runSimulation(project.id, {
      rounds: 2,
      model: "google/gemini-2.5-flash"
    });
    const reply = await workspace.chatWithPersona(run.id, built.personas[0]!.id, "What matters most now?");

    expect(driver.complete).toHaveBeenCalled();
    expect(reply).toContain("driver:");
  });
});
