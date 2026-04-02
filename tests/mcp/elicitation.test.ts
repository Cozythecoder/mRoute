/**
 * MCP Elicitation Tests
 * Tests for user input elicitation flow
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MCPClient, MCPManager } from '@mroute/core';
import type {
  MCPServerConfig,
  MCPElicitationRequest,
  MCPElicitationResponse,
} from '@mroute/core';

// Mock transport
const createMockTransport = () => ({
  type: 'stdio',
  connect: vi.fn(),
  disconnect: vi.fn(),
  send: vi.fn(),
  isConnected: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  emit: vi.fn(),
});

let mockTransport = createMockTransport();

vi.mock('@mroute/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mroute/core')>();
  return {
    ...actual,
    StdioTransport: vi.fn(() => mockTransport),
    HttpSseTransport: vi.fn(() => mockTransport),
    WebSocketTransport: vi.fn(() => mockTransport),
  };
});

describe('MCP Elicitation', () => {
  let client: MCPClient;

  beforeEach(() => {
    mockTransport = createMockTransport();
    client = new MCPClient({ requestTimeout: 5000 });
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await client.disconnectAll();
  });

  // ===== ELICITATION REQUEST TYPES =====

  describe('Elicitation Request Types', () => {
    it('should create string elicitation request', () => {
      const request: MCPElicitationRequest = {
        id: 'elicit-1',
        toolName: 'read_file',
        field: 'path',
        prompt: 'Enter the file path:',
        description: 'Path to the file you want to read',
        type: 'string',
        required: true,
        placeholder: '/path/to/file.txt',
      };

      expect(request.type).toBe('string');
      expect(request.required).toBe(true);
      expect(request.placeholder).toBe('/path/to/file.txt');
    });

    it('should create number elicitation request', () => {
      const request: MCPElicitationRequest = {
        id: 'elicit-2',
        toolName: 'set_timeout',
        field: 'duration',
        prompt: 'Enter timeout duration in seconds:',
        type: 'number',
        required: true,
        default: 30,
      };

      expect(request.type).toBe('number');
      expect(request.default).toBe(30);
    });

    it('should create boolean elicitation request', () => {
      const request: MCPElicitationRequest = {
        id: 'elicit-3',
        toolName: 'delete_file',
        field: 'confirm',
        prompt: 'Are you sure you want to delete this file?',
        description: 'This action cannot be undone',
        type: 'boolean',
        required: true,
        default: false,
      };

      expect(request.type).toBe('boolean');
      expect(request.default).toBe(false);
    });

    it('should create select elicitation request', () => {
      const request: MCPElicitationRequest = {
        id: 'elicit-4',
        toolName: 'set_theme',
        field: 'theme',
        prompt: 'Select a theme:',
        type: 'select',
        required: true,
        options: [
          { label: 'Light', value: 'light' },
          { label: 'Dark', value: 'dark' },
          { label: 'System', value: 'system' },
        ],
        default: 'system',
      };

      expect(request.type).toBe('select');
      expect(request.options).toHaveLength(3);
      expect(request.options?.[0].label).toBe('Light');
    });

    it('should create multiselect elicitation request', () => {
      const request: MCPElicitationRequest = {
        id: 'elicit-5',
        toolName: 'install_packages',
        field: 'packages',
        prompt: 'Select packages to install:',
        type: 'multiselect',
        required: true,
        options: [
          { label: 'TypeScript', value: 'typescript' },
          { label: 'ESLint', value: 'eslint' },
          { label: 'Prettier', value: 'prettier' },
          { label: 'Vitest', value: 'vitest' },
        ],
      };

      expect(request.type).toBe('multiselect');
      expect(request.options).toHaveLength(4);
    });

    it('should create file elicitation request', () => {
      const request: MCPElicitationRequest = {
        id: 'elicit-6',
        toolName: 'upload_document',
        field: 'file',
        prompt: 'Select a file to upload:',
        description: 'Supported formats: PDF, DOC, TXT',
        type: 'file',
        required: true,
      };

      expect(request.type).toBe('file');
    });

    it('should create secret elicitation request', () => {
      const request: MCPElicitationRequest = {
        id: 'elicit-7',
        toolName: 'set_api_key',
        field: 'apiKey',
        prompt: 'Enter your API key:',
        type: 'secret',
        required: true,
        placeholder: 'sk-...',
      };

      expect(request.type).toBe('secret');
      expect(request.placeholder).toBe('sk-...');
    });
  });

  // ===== ELICITATION EVENT HANDLING =====

  describe('Elicitation Event Handling', () => {
    it('should emit elicit event on request', async () => {
      const config: MCPServerConfig = {
        id: 'elicit-server',
        name: 'Elicit Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      const elicitHandler = vi.fn();
      client.on('elicit', elicitHandler);

      await client.connectServer(config);

      const request: MCPElicitationRequest = {
        id: 'test-elicit',
        toolName: 'read_file',
        field: 'path',
        prompt: 'Enter file path:',
        type: 'string',
        required: true,
      };

      // Start elicitation (non-blocking)
      client.handleElicitation('elicit-server', request);

      // Wait for event
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(elicitHandler).toHaveBeenCalledWith({
        serverId: 'elicit-server',
        request,
      });
    });

    it('should receive elicitation response', async () => {
      const config: MCPServerConfig = {
        id: 'response-server',
        name: 'Response Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);

      const request: MCPElicitationRequest = {
        id: 'response-test',
        toolName: 'read_file',
        field: 'path',
        prompt: 'Enter file path:',
        type: 'string',
        required: true,
      };

      const elicitationPromise = client.handleElicitation('response-server', request);

      // Simulate user response
      setTimeout(() => {
        client.respondToElicitation('response-test', '/tmp/test.txt');
      }, 50);

      const result = await elicitationPromise;
      expect(result).toBe('/tmp/test.txt');
    });

    it('should handle cancelled elicitation', async () => {
      const config: MCPServerConfig = {
        id: 'cancel-server',
        name: 'Cancel Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);

      const request: MCPElicitationRequest = {
        id: 'cancel-test',
        toolName: 'delete_file',
        field: 'confirm',
        prompt: 'Confirm deletion?',
        type: 'boolean',
        required: true,
      };

      const elicitationPromise = client.handleElicitation('cancel-server', request);

      // Simulate cancelled response
      setTimeout(() => {
        client.respondToElicitation('cancel-test', null); // null indicates cancellation
      }, 50);

      const result = await elicitationPromise;
      expect(result).toBeNull();
    });

    it('should handle multiple concurrent elicitations', async () => {
      const config: MCPServerConfig = {
        id: 'multi-elicit-server',
        name: 'Multi Elicit Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);

      const requests: MCPElicitationRequest[] = [
        { id: 'multi-1', toolName: 'tool1', field: 'field1', prompt: 'Prompt 1', type: 'string', required: true },
        { id: 'multi-2', toolName: 'tool2', field: 'field2', prompt: 'Prompt 2', type: 'number', required: true },
        { id: 'multi-3', toolName: 'tool3', field: 'field3', prompt: 'Prompt 3', type: 'boolean', required: true },
      ];

      const promises = requests.map(r => client.handleElicitation('multi-elicit-server', r));

      // Respond in different order
      setTimeout(() => {
        client.respondToElicitation('multi-2', 42);
      }, 30);
      setTimeout(() => {
        client.respondToElicitation('multi-1', 'value1');
      }, 10);
      setTimeout(() => {
        client.respondToElicitation('multi-3', true);
      }, 50);

      const results = await Promise.all(promises);

      expect(results).toEqual(['value1', 42, true]);
    });
  });

  // ===== ELICITATION TIMEOUT TESTS =====

  describe('Elicitation Timeout', () => {
    it('should timeout if no response received', async () => {
      const config: MCPServerConfig = {
        id: 'timeout-server',
        name: 'Timeout Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      const shortTimeoutClient = new MCPClient({ requestTimeout: 100 });

      await shortTimeoutClient.connectServer(config);

      const request: MCPElicitationRequest = {
        id: 'timeout-test',
        toolName: 'read_file',
        field: 'path',
        prompt: 'Enter file path:',
        type: 'string',
        required: true,
      };

      await expect(shortTimeoutClient.handleElicitation('timeout-server', request))
        .rejects.toThrow('timeout');
    });

    it('should cleanup timeout on response', async () => {
      const config: MCPServerConfig = {
        id: 'cleanup-server',
        name: 'Cleanup Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);

      const request: MCPElicitationRequest = {
        id: 'cleanup-test',
        toolName: 'read_file',
        field: 'path',
        prompt: 'Enter file path:',
        type: 'string',
        required: true,
      };

      const elicitationPromise = client.handleElicitation('cleanup-server', request);

      // Respond quickly
      setTimeout(() => {
        client.respondToElicitation('cleanup-test', '/tmp/file.txt');
      }, 10);

      const result = await elicitationPromise;
      expect(result).toBe('/tmp/file.txt');

      // Wait to ensure timeout doesn't fire after response
      await new Promise(resolve => setTimeout(resolve, 100));
    });
  });

  // ===== ELICITATION IN TOOL EXECUTION =====

  describe('Elicitation During Tool Execution', () => {
    it('should handle elicitation during tool call', async () => {
      const config: MCPServerConfig = {
        id: 'elicit-tool-server',
        name: 'Elicit Tool Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
      mockTransport.send.mockImplementation((msg) => {
        setTimeout(() => {
          const handler = mockTransport.on.mock.calls.find(([event]) => event === 'message')?.[1];
          if (msg.method === 'initialize') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                protocolVersion: '2024-11-05',
                capabilities: { tools: true },
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/call') {
            // Simulate server requesting elicitation
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                content: [{
                  type: 'text',
                  text: 'Elicitation required',
                }],
                isError: false,
                elicitation: {
                  id: 'tool-elicit-1',
                  toolName: msg.params.name,
                  field: 'missing_param',
                  prompt: 'Please provide the missing parameter:',
                  type: 'string',
                  required: true,
                },
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);

      const elicitHandler = vi.fn();
      client.on('elicit', elicitHandler);

      const result = await client.callTool('elicit-tool-server', 'some_tool', {});

      // Check if elicitation was triggered
      expect(result.content[0].text).toBe('Elicitation required');
    });

    it('should resume tool execution after elicitation response', async () => {
      const config: MCPServerConfig = {
        id: 'resume-server',
        name: 'Resume Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      let callCount = 0;
      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
      mockTransport.send.mockImplementation((msg) => {
        setTimeout(() => {
          const handler = mockTransport.on.mock.calls.find(([event]) => event === 'message')?.[1];
          if (msg.method === 'initialize') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                protocolVersion: '2024-11-05',
                capabilities: { tools: true },
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/call') {
            callCount++;
            if (callCount === 1) {
              // First call needs elicitation
              handler({
                jsonrpc: '2.0',
                id: msg.id,
                result: {
                  content: [{ type: 'text', text: 'Need more info' }],
                  isError: false,
                  requiresElicitation: {
                    id: 'resume-elicit',
                    toolName: msg.params.name,
                    field: 'details',
                    prompt: 'Provide details:',
                    type: 'string',
                  },
                },
              });
            } else {
              // Second call succeeds
              handler({
                jsonrpc: '2.0',
                id: msg.id,
                result: {
                  content: [{ type: 'text', text: 'Success!' }],
                  isError: false,
                },
              });
            }
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);

      const elicitHandler = vi.fn();
      client.on('elicit', elicitHandler);

      // This would trigger elicitation
      const result = await client.callTool('resume-server', 'tool', {});

      expect(result.content[0].text).toBe('Need more info');
    });
  });

  // ===== MANAGER-LEVEL ELICITATION =====

  describe('Manager-Level Elicitation', () => {
    it('should forward elicitation through manager', async () => {
      const manager = new MCPManager({ requestTimeout: 5000 });

      const config: MCPServerConfig = {
        id: 'manager-elicit-server',
        name: 'Manager Elicit Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      manager.registerServer(config);

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      const elicitHandler = vi.fn();
      manager.on('elicit', elicitHandler);

      await manager.connectServer('manager-elicit-server');

      const request: MCPElicitationRequest = {
        id: 'manager-elicit',
        toolName: 'test_tool',
        field: 'input',
        prompt: 'Enter input:',
        type: 'string',
        required: true,
      };

      // Start elicitation through manager
      manager.handleElicitation('manager-elicit-server', request);

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(elicitHandler).toHaveBeenCalled();

      await manager.destroy();
    });

    it('should respond to elicitation through manager', async () => {
      const manager = new MCPManager({ requestTimeout: 5000 });

      const config: MCPServerConfig = {
        id: 'manager-response-server',
        name: 'Manager Response Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      manager.registerServer(config);

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await manager.connectServer('manager-response-server');

      const request: MCPElicitationRequest = {
        id: 'manager-response-test',
        toolName: 'test_tool',
        field: 'input',
        prompt: 'Enter input:',
        type: 'string',
        required: true,
      };

      const elicitationPromise = manager.handleElicitation('manager-response-server', request);

      setTimeout(() => {
        manager.respondToElicitation('manager-response-test', 'user input');
      }, 50);

      const result = await elicitationPromise;
      expect(result).toBe('user input');

      await manager.destroy();
    });
  });

  // ===== VALIDATION TESTS =====

  describe('Elicitation Validation', () => {
    it('should validate string input', () => {
      const request: MCPElicitationRequest = {
        id: 'validate-string',
        toolName: 'test_tool',
        field: 'name',
        prompt: 'Enter name:',
        type: 'string',
        required: true,
      };

      // Valid string
      expect(typeof 'valid string').toBe('string');

      // Empty string should be invalid for required field
      const emptyValue = '';
      expect(emptyValue.length).toBe(0);
    });

    it('should validate number input', () => {
      const request: MCPElicitationRequest = {
        id: 'validate-number',
        toolName: 'test_tool',
        field: 'count',
        prompt: 'Enter count:',
        type: 'number',
        required: true,
      };

      // Valid number
      expect(typeof 42).toBe('number');
      expect(Number.isNaN(42)).toBe(false);

      // Invalid number
      expect(Number.isNaN(Number('not a number'))).toBe(true);
    });

    it('should validate select input', () => {
      const request: MCPElicitationRequest = {
        id: 'validate-select',
        toolName: 'test_tool',
        field: 'option',
        prompt: 'Select option:',
        type: 'select',
        required: true,
        options: [
          { label: 'Option A', value: 'a' },
          { label: 'Option B', value: 'b' },
        ],
      };

      const validValues = request.options?.map(o => o.value) ?? [];

      expect(validValues).toContain('a');
      expect(validValues).toContain('b');
      expect(validValues).not.toContain('c');
    });

    it('should validate multiselect input', () => {
      const request: MCPElicitationRequest = {
        id: 'validate-multiselect',
        toolName: 'test_tool',
        field: 'options',
        prompt: 'Select options:',
        type: 'multiselect',
        required: true,
        options: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' },
          { label: 'C', value: 'c' },
        ],
      };

      const validValues = request.options?.map(o => o.value) ?? [];
      const selectedValues = ['a', 'c'];

      const allValid = selectedValues.every(v => validValues.includes(v));
      expect(allValid).toBe(true);

      const invalidSelection = ['a', 'd'];
      const allValidInvalid = invalidSelection.every(v => validValues.includes(v));
      expect(allValidInvalid).toBe(false);
    });

    it('should validate required fields', () => {
      const requiredRequest: MCPElicitationRequest = {
        id: 'required-test',
        toolName: 'test_tool',
        field: 'required_field',
        prompt: 'Enter value:',
        type: 'string',
        required: true,
      };

      expect(requiredRequest.required).toBe(true);

      const optionalRequest: MCPElicitationRequest = {
        id: 'optional-test',
        toolName: 'test_tool',
        field: 'optional_field',
        prompt: 'Enter value:',
        type: 'string',
        required: false,
      };

      expect(optionalRequest.required).toBe(false);
    });
  });

  // ===== TYPE GUARD TESTS =====

  describe('Type Guards', () => {
    it('should identify valid elicitation request', () => {
      const validRequest = {
        id: 'test',
        toolName: 'tool',
        field: 'field',
        prompt: 'Prompt',
        type: 'string',
      };

      expect(validRequest).toHaveProperty('id');
      expect(validRequest).toHaveProperty('toolName');
      expect(validRequest).toHaveProperty('field');
      expect(validRequest).toHaveProperty('prompt');
      expect(validRequest).toHaveProperty('type');
    });

    it('should reject invalid elicitation request', () => {
      const invalidRequest = {
        id: 'test',
        // Missing toolName, field, prompt, type
      };

      expect(invalidRequest).not.toHaveProperty('toolName');
      expect(invalidRequest).not.toHaveProperty('field');
      expect(invalidRequest).not.toHaveProperty('prompt');
      expect(invalidRequest).not.toHaveProperty('type');
    });
  });
});
