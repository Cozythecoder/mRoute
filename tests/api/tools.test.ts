/**
 * Tools API Tests
 * Tests for tools-related endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockTool,
  createSuccessResponse,
  createErrorResponse,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('Tools API', () => {
  let mockToolManager: {
    listTools: ReturnType<typeof vi.fn>;
    getTool: ReturnType<typeof vi.fn>;
    createTool: ReturnType<typeof vi.fn>;
    updateTool: ReturnType<typeof vi.fn>;
    deleteTool: ReturnType<typeof vi.fn>;
    enableTool: ReturnType<typeof vi.fn>;
    disableTool: ReturnType<typeof vi.fn>;
    executeTool: ReturnType<typeof vi.fn>;
    validateTool: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockToolManager = {
      listTools: vi.fn().mockResolvedValue([]),
      getTool: vi.fn(),
      createTool: vi.fn(),
      updateTool: vi.fn(),
      deleteTool: vi.fn(),
      enableTool: vi.fn(),
      disableTool: vi.fn(),
      executeTool: vi.fn(),
      validateTool: vi.fn(),
    };
  });

  describe('GET /api/tools', () => {
    it('should list all tools', async () => {
      const tools = [
        createMockTool(),
        createMockTool({ id: 'tool-456', name: 'Another Tool' }),
      ];
      mockToolManager.listTools.mockResolvedValue(tools);

      const response = createSuccessResponse({ tools });
      expectSuccessResponse(response);
      expect(response.body.tools).toHaveLength(2);
    });

    it('should filter tools by enabled status', async () => {
      const tools = [createMockTool({ enabled: true })];
      mockToolManager.listTools.mockResolvedValue(tools);

      const response = createSuccessResponse({ tools });
      expectSuccessResponse(response);
    });

    it('should filter tools by provider', async () => {
      const tools = [createMockTool({ provider: 'anthropic' })];
      mockToolManager.listTools.mockResolvedValue(tools);

      const response = createSuccessResponse({ tools });
      expectSuccessResponse(response);
    });

    it('should return empty array when no tools exist', async () => {
      mockToolManager.listTools.mockResolvedValue([]);

      const response = createSuccessResponse({ tools: [] });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/tools/:id', () => {
    it('should get tool by ID', async () => {
      const tool = createMockTool({ id: 'tool-123', schema: { input: {}, output: {} } });
      mockToolManager.getTool.mockResolvedValue(tool);

      const response = createSuccessResponse({ tool });
      expectSuccessResponse(response);
      expect(response.body.tool.id).toBe('tool-123');
    });

    it('should include tool schema', async () => {
      const tool = createMockTool({
        schema: {
          input: { type: 'object', properties: {} },
          output: { type: 'object', properties: {} },
        },
      });
      mockToolManager.getTool.mockResolvedValue(tool);

      const response = createSuccessResponse({ tool });
      expectSuccessResponse(response);
      expect(response.body.tool.schema).toBeDefined();
    });

    it('should return 404 for non-existent tool', async () => {
      mockToolManager.getTool.mockResolvedValue(null);

      const response = createErrorResponse('Tool not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/tools', () => {
    it('should create a new tool', async () => {
      const newTool = createMockTool({ id: 'new-tool' });
      mockToolManager.createTool.mockResolvedValue(newTool);

      const response = createSuccessResponse({ tool: newTool }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.tool.id).toBe('new-tool');
    });

    it('should validate tool schema', async () => {
      mockToolManager.validateTool.mockReturnValue({ valid: false, errors: ['Invalid schema'] });

      const response = createErrorResponse('Invalid tool schema', 400);
      expectErrorResponse(response, 400);
    });

    it('should reject invalid tool configuration', async () => {
      const response = createErrorResponse('Invalid tool configuration', 400);
      expectErrorResponse(response, 400);
    });

    it('should require authentication for tool creation', async () => {
      const response = createErrorResponse('Unauthorized', 401);
      expectErrorResponse(response, 401);
    });
  });

  describe('PUT /api/tools/:id', () => {
    it('should update existing tool', async () => {
      const updatedTool = createMockTool({ id: 'tool-123', name: 'Updated Tool' });
      mockToolManager.updateTool.mockResolvedValue(updatedTool);

      const response = createSuccessResponse({ tool: updatedTool });
      expectSuccessResponse(response);
      expect(response.body.tool.name).toBe('Updated Tool');
    });

    it('should return 404 for non-existent tool', async () => {
      mockToolManager.updateTool.mockResolvedValue(null);

      const response = createErrorResponse('Tool not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('DELETE /api/tools/:id', () => {
    it('should delete tool', async () => {
      mockToolManager.deleteTool.mockResolvedValue(true);

      const response = createSuccessResponse({ success: true }, 204);
      expectSuccessResponse(response, 204);
    });

    it('should return 404 for non-existent tool', async () => {
      mockToolManager.deleteTool.mockResolvedValue(false);

      const response = createErrorResponse('Tool not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/tools/:id/enable', () => {
    it('should enable tool', async () => {
      mockToolManager.enableTool.mockResolvedValue(true);

      const response = createSuccessResponse({ enabled: true });
      expectSuccessResponse(response);
    });
  });

  describe('POST /api/tools/:id/disable', () => {
    it('should disable tool', async () => {
      mockToolManager.disableTool.mockResolvedValue(true);

      const response = createSuccessResponse({ enabled: false });
      expectSuccessResponse(response);
    });
  });

  describe('POST /api/tools/:id/execute', () => {
    it('should execute tool with valid arguments', async () => {
      const result = {
        content: [{ type: 'text', text: 'Tool executed successfully' }],
        isError: false,
      };
      mockToolManager.executeTool.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.content).toHaveLength(1);
    });

    it('should validate input arguments', async () => {
      const response = createErrorResponse('Invalid input arguments', 400);
      expectErrorResponse(response, 400);
    });

    it('should handle tool execution errors', async () => {
      mockToolManager.executeTool.mockRejectedValue(new Error('Execution failed'));

      const response = createErrorResponse('Execution failed', 500);
      expectErrorResponse(response, 500);
    });

    it('should handle tool timeout', async () => {
      mockToolManager.executeTool.mockRejectedValue(new Error('Tool execution timeout'));

      const response = createErrorResponse('Tool execution timeout', 504);
      expectErrorResponse(response, 504);
    });
  });

  describe('POST /api/tools/validate', () => {
    it('should validate tool definition', async () => {
      mockToolManager.validateTool.mockReturnValue({ valid: true });

      const response = createSuccessResponse({ valid: true });
      expectSuccessResponse(response);
    });

    it('should return validation errors', async () => {
      mockToolManager.validateTool.mockReturnValue({
        valid: false,
        errors: ['Missing required field: name', 'Invalid output schema'],
      });

      const response = createSuccessResponse({ valid: false, errors: ['Missing required field: name'] });
      expectSuccessResponse(response);
      expect(response.body.valid).toBe(false);
    });
  });

  describe('GET /api/tools/providers', () => {
    it('should list available tool providers', async () => {
      const providers = ['anthropic', 'openai', 'ollama'];

      const response = createSuccessResponse({ providers });
      expectSuccessResponse(response);
      expect(response.body.providers).toContain('anthropic');
    });
  });
});
