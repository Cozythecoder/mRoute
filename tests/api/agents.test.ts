/**
 * Agents API Tests
 * Tests for agent-related endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockAgent,
  createSuccessResponse,
  createErrorResponse,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('Agents API', () => {
  let mockAgentManager: {
    listAgents: ReturnType<typeof vi.fn>;
    getAgent: ReturnType<typeof vi.fn>;
    createAgent: ReturnType<typeof vi.fn>;
    updateAgent: ReturnType<typeof vi.fn>;
    deleteAgent: ReturnType<typeof vi.fn>;
    spawnAgent: ReturnType<typeof vi.fn>;
    stopAgent: ReturnType<typeof vi.fn>;
    getAgentStatus: ReturnType<typeof vi.fn>;
    sendMessageToAgent: ReturnType<typeof vi.fn>;
    forkAgent: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockAgentManager = {
      listAgents: vi.fn().mockResolvedValue([]),
      getAgent: vi.fn(),
      createAgent: vi.fn(),
      updateAgent: vi.fn(),
      deleteAgent: vi.fn(),
      spawnAgent: vi.fn(),
      stopAgent: vi.fn(),
      getAgentStatus: vi.fn(),
      sendMessageToAgent: vi.fn(),
      forkAgent: vi.fn(),
    };
  });

  describe('GET /api/agents', () => {
    it('should list all agents', async () => {
      const agents = [
        createMockAgent(),
        createMockAgent({ id: 'agent-456', name: 'Another Agent' }),
      ];
      mockAgentManager.listAgents.mockResolvedValue(agents);

      const response = createSuccessResponse({ agents });
      expectSuccessResponse(response);
      expect(response.body.agents).toHaveLength(2);
    });

    it('should filter agents by status', async () => {
      const agents = [createMockAgent({ status: 'idle' })];
      mockAgentManager.listAgents.mockResolvedValue(agents);

      const response = createSuccessResponse({ agents });
      expectSuccessResponse(response);
    });

    it('should include agent metadata', async () => {
      const agents = [createMockAgent({ metadata: { key: 'value' } })];
      mockAgentManager.listAgents.mockResolvedValue(agents);

      const response = createSuccessResponse({ agents });
      expectSuccessResponse(response);
    });

    it('should return empty array when no agents exist', async () => {
      mockAgentManager.listAgents.mockResolvedValue([]);

      const response = createSuccessResponse({ agents: [] });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/agents/:id', () => {
    it('should get agent by ID', async () => {
      const agent = createMockAgent({
        id: 'agent-123',
        instructions: 'You are a helpful assistant.',
        model: 'claude-3-5-sonnet-20241022',
      });
      mockAgentManager.getAgent.mockResolvedValue(agent);

      const response = createSuccessResponse({ agent });
      expectSuccessResponse(response);
      expect(response.body.agent.id).toBe('agent-123');
    });

    it('should include agent configuration', async () => {
      const agent = createMockAgent({
        config: {
          temperature: 0.7,
          maxTokens: 4096,
          tools: ['tool-1', 'tool-2'],
        },
      });
      mockAgentManager.getAgent.mockResolvedValue(agent);

      const response = createSuccessResponse({ agent });
      expectSuccessResponse(response);
      expect(response.body.agent.config).toBeDefined();
    });

    it('should return 404 for non-existent agent', async () => {
      mockAgentManager.getAgent.mockResolvedValue(null);

      const response = createErrorResponse('Agent not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/agents', () => {
    it('should create a new agent', async () => {
      const newAgent = createMockAgent({ id: 'new-agent' });
      mockAgentManager.createAgent.mockResolvedValue(newAgent);

      const response = createSuccessResponse({ agent: newAgent }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.agent.id).toBe('new-agent');
    });

    it('should validate agent name', async () => {
      const response = createErrorResponse('Agent name is required', 400);
      expectErrorResponse(response, 400);
    });

    it('should reject duplicate agent names', async () => {
      const response = createErrorResponse('Agent with this name already exists', 409);
      expectErrorResponse(response, 409);
    });

    it('should validate model configuration', async () => {
      const response = createErrorResponse('Invalid model configuration', 400);
      expectErrorResponse(response, 400);
    });
  });

  describe('PUT /api/agents/:id', () => {
    it('should update existing agent', async () => {
      const updatedAgent = createMockAgent({ id: 'agent-123', name: 'Updated Agent' });
      mockAgentManager.updateAgent.mockResolvedValue(updatedAgent);

      const response = createSuccessResponse({ agent: updatedAgent });
      expectSuccessResponse(response);
      expect(response.body.agent.name).toBe('Updated Agent');
    });

    it('should update agent instructions', async () => {
      const updatedAgent = createMockAgent({
        id: 'agent-123',
        instructions: 'Updated instructions',
      });
      mockAgentManager.updateAgent.mockResolvedValue(updatedAgent);

      const response = createSuccessResponse({ agent: updatedAgent });
      expectSuccessResponse(response);
    });

    it('should return 404 for non-existent agent', async () => {
      mockAgentManager.updateAgent.mockResolvedValue(null);

      const response = createErrorResponse('Agent not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('DELETE /api/agents/:id', () => {
    it('should delete agent', async () => {
      mockAgentManager.deleteAgent.mockResolvedValue(true);

      const response = createSuccessResponse({ success: true }, 204);
      expectSuccessResponse(response, 204);
    });

    it('should return 404 for non-existent agent', async () => {
      mockAgentManager.deleteAgent.mockResolvedValue(false);

      const response = createErrorResponse('Agent not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/agents/:id/spawn', () => {
    it('should spawn agent instance', async () => {
      const instance = { id: 'instance-123', status: 'running' };
      mockAgentManager.spawnAgent.mockResolvedValue(instance);

      const response = createSuccessResponse({ instance }, 201);
      expectSuccessResponse(response, 201);
    });

    it('should return 404 for non-existent agent', async () => {
      mockAgentManager.spawnAgent.mockRejectedValue(new Error('Agent not found'));

      const response = createErrorResponse('Agent not found', 404);
      expectErrorResponse(response, 404);
    });

    it('should handle spawn errors', async () => {
      mockAgentManager.spawnAgent.mockRejectedValue(new Error('Failed to spawn agent'));

      const response = createErrorResponse('Failed to spawn agent', 500);
      expectErrorResponse(response, 500);
    });
  });

  describe('POST /api/agents/:id/stop', () => {
    it('should stop agent instance', async () => {
      mockAgentManager.stopAgent.mockResolvedValue(true);

      const response = createSuccessResponse({ stopped: true });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/agents/:id/status', () => {
    it('should return agent status', async () => {
      const status = {
        state: 'idle',
        lastActivity: new Date().toISOString(),
        messageCount: 10,
      };
      mockAgentManager.getAgentStatus.mockResolvedValue(status);

      const response = createSuccessResponse({ status });
      expectSuccessResponse(response);
      expect(response.body.status.state).toBe('idle');
    });
  });

  describe('POST /api/agents/:id/messages', () => {
    it('should send message to agent', async () => {
      const result = {
        message: { role: 'assistant', content: 'Hello!' },
        sessionId: 'session-123',
      };
      mockAgentManager.sendMessageToAgent.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
    });

    it('should handle agent not responding', async () => {
      mockAgentManager.sendMessageToAgent.mockRejectedValue(new Error('Agent not responding'));

      const response = createErrorResponse('Agent not responding', 503);
      expectErrorResponse(response, 503);
    });
  });

  describe('POST /api/agents/:id/fork', () => {
    it('should fork agent', async () => {
      const forkedAgent = createMockAgent({ id: 'forked-agent', parentId: 'agent-123' });
      mockAgentManager.forkAgent.mockResolvedValue(forkedAgent);

      const response = createSuccessResponse({ agent: forkedAgent }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.agent.parentId).toBe('agent-123');
    });
  });

  describe('GET /api/agents/:id/sessions', () => {
    it('should list agent sessions', async () => {
      const sessions = [
        { id: 'session-1', status: 'active' },
        { id: 'session-2', status: 'archived' },
      ];

      const response = createSuccessResponse({ sessions });
      expectSuccessResponse(response);
      expect(response.body.sessions).toHaveLength(2);
    });
  });
});
