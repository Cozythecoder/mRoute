/**
 * Flow Nexus Test Suite
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { FlowNexus } from "../src/index.js";

describe("FlowNexus", () => {
  let nexus: FlowNexus;

  beforeEach(() => {
    nexus = new FlowNexus({
      apiKey: "test-api-key",
      baseUrl: "https://api.test.flow-nexus.ruv.io/v1",
      environment: "development",
    });
  });

  describe("Initialization", () => {
    it("should create instance with config", () => {
      expect(nexus).toBeDefined();
    });

    it("should create instance from environment", () => {
      process.env.FLOW_NEXUS_API_KEY = "env-api-key";
      const fromEnv = FlowNexus.fromEnv();
      expect(fromEnv).toBeDefined();
      delete process.env.FLOW_NEXUS_API_KEY;
    });

    it("should expose all sub-managers", () => {
      expect(nexus.auth).toBeDefined();
      expect(nexus.swarm).toBeDefined();
      expect(nexus.sandbox).toBeDefined();
      expect(nexus.workflow).toBeDefined();
      expect(nexus.deployment).toBeDefined();
      expect(nexus.payments).toBeDefined();
      expect(nexus.challenges).toBeDefined();
    });
  });

  describe("Configuration", () => {
    it("should use default values when not specified", () => {
      const defaultNexus = new FlowNexus();
      expect(defaultNexus).toBeDefined();
    });

    it("should respect custom configuration", () => {
      const customNexus = new FlowNexus({
        apiKey: "custom-key",
        baseUrl: "https://custom.api.com",
        timeout: 60000,
        retries: 5,
      });
      expect(customNexus).toBeDefined();
    });
  });

  describe("Event Handling", () => {
    it("should emit events", () => {
      const handler = vi.fn();
      nexus.on("test", handler);
      nexus.emit("test", { data: "value" });
      expect(handler).toHaveBeenCalledWith({ data: "value" });
    });

    it("should support once listeners", () => {
      const handler = vi.fn();
      nexus.once("test", handler);
      nexus.emit("test", { data: "first" });
      nexus.emit("test", { data: "second" });
      expect(handler).toHaveBeenCalledTimes(1);
    });
  });
});

describe("Types", () => {
  it("should export all type definitions", async () => {
    const types = await import("../src/types.js");
    expect(types).toBeDefined();
    expect(types.SwarmTopologySchema).toBeDefined();
    expect(types.SandboxTemplateSchema).toBeDefined();
  });
});

describe("Sub-managers", () => {
  describe("AuthManager", () => {
    it("should be instantiable", async () => {
      const { AuthManager } = await import("../src/auth/index.js");
      const manager = new AuthManager({
        apiKey: "test",
        baseUrl: "https://test.com",
        websocketUrl: "wss://test.com",
        timeout: 30000,
        retries: 3,
        environment: "development",
      });
      expect(manager).toBeDefined();
    });
  });

  describe("CloudSwarmManager", () => {
    it("should be instantiable", async () => {
      const { CloudSwarmManager } = await import("../src/cloud/index.js");
      const manager = new CloudSwarmManager({
        apiKey: "test",
        baseUrl: "https://test.com",
        websocketUrl: "wss://test.com",
        timeout: 30000,
        retries: 3,
        environment: "development",
      });
      expect(manager).toBeDefined();
    });
  });

  describe("E2BSandboxManager", () => {
    it("should be instantiable", async () => {
      const { E2BSandboxManager } = await import("../src/e2b/index.js");
      const manager = new E2BSandboxManager({
        apiKey: "test",
        baseUrl: "https://test.com",
        websocketUrl: "wss://test.com",
        timeout: 30000,
        retries: 3,
        environment: "development",
      });
      expect(manager).toBeDefined();
    });
  });

  describe("WorkflowEngine", () => {
    it("should be instantiable", async () => {
      const { WorkflowEngine } = await import("../src/workflow/index.js");
      const manager = new WorkflowEngine({
        apiKey: "test",
        baseUrl: "https://test.com",
        websocketUrl: "wss://test.com",
        timeout: 30000,
        retries: 3,
        environment: "development",
      });
      expect(manager).toBeDefined();
    });
  });

  describe("DeploymentManager", () => {
    it("should be instantiable", async () => {
      const { DeploymentManager } = await import("../src/deployment/index.js");
      const manager = new DeploymentManager({
        apiKey: "test",
        baseUrl: "https://test.com",
        websocketUrl: "wss://test.com",
        timeout: 30000,
        retries: 3,
        environment: "development",
      });
      expect(manager).toBeDefined();
    });
  });

  describe("PaymentManager", () => {
    it("should be instantiable", async () => {
      const { PaymentManager } = await import("../src/payments/index.js");
      const manager = new PaymentManager({
        apiKey: "test",
        baseUrl: "https://test.com",
        websocketUrl: "wss://test.com",
        timeout: 30000,
        retries: 3,
        environment: "development",
      });
      expect(manager).toBeDefined();
    });
  });

  describe("ChallengeManager", () => {
    it("should be instantiable", async () => {
      const { ChallengeManager } = await import("../src/challenges/index.js");
      const manager = new ChallengeManager({
        apiKey: "test",
        baseUrl: "https://test.com",
        websocketUrl: "wss://test.com",
        timeout: 30000,
        retries: 3,
        environment: "development",
      });
      expect(manager).toBeDefined();
    });
  });
});
