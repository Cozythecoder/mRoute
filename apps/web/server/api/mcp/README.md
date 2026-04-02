# MCP Integration

Real MCP (Model Context Protocol) support for mRoute with stdio, HTTP, and SSE transports.

## Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   Vue Components│────▶│   Nitro API      │────▶│  MCPClient      │
│                 │     │   (Nuxt Server)  │     │  (@mroute/core) │
└─────────────────┘     └──────────────────┘     └─────────────────┘
                              │                           │
                              ▼                           ▼
                        ┌──────────┐              ┌──────────────┐
                        │ Storage  │              │ MCP Servers  │
                        │ (Nitro)  │              │ (stdio/SSE)  │
                        └──────────┘              └──────────────┘
```

## Features

### 1. MCP Server Connection
- **stdio transport**: Connect to local MCP servers via command execution
- **HTTP/SSE transport**: Connect to remote MCP servers via HTTP/SSE
- **WebSocket transport**: Real-time bidirectional communication
- Connection health checks with automatic reconnection
- Per-server configuration with env vars and arguments

### 2. MCP Tools
- List tools from all connected servers (`tools/list`)
- Execute tools with proper argument validation (`tools/call`)
- Handle tool results including text, images, and resources
- Error handling and timeout management

### 3. MCP Resources
- List available resources (`resources/list`)
- Read resource content (`resources/read`)
- Support for text and binary (base64) content

### 4. UI Components
- **MCPServerPanel.vue**: Server management (add, edit, connect, disconnect)
- **MCPToolPanel.vue**: Tool browser and execution interface
- Server status indicators with health state

### 5. Configuration Storage
- Server configs stored in Nitro storage (file-based or database)
- Auto-connect on startup for enabled servers
- Enable/disable per server

## API Endpoints

### Servers
```
GET    /api/mcp/servers              List all servers with status
POST   /api/mcp/servers              Add new server
PUT    /api/mcp/servers/:id          Update server config
DELETE /api/mcp/servers/:id          Remove server
POST   /api/mcp/servers/:id/connect     Connect to server
POST   /api/mcp/servers/:id/disconnect  Disconnect from server
POST   /api/mcp/servers/:id/test        Health check
```

### Tools
```
GET  /api/mcp/tools                 List all tools from connected servers
POST /api/mcp/tools/:name/execute   Execute a tool
```

### Resources
```
GET  /api/mcp/resources             List all resources
POST /api/mcp/resources/read         Read a specific resource
```

## Configuration Format

```typescript
interface MCPServerConfig {
  id: string;                    // Unique identifier
  name: string;                  // Display name
  description?: string;
  transport: {
    type: 'stdio' | 'http' | 'websocket' | 'sse';
    // For stdio:
    command?: string;
    args?: string[];
    env?: Record<string, string>;
    cwd?: string;
    // For HTTP/WebSocket:
    url?: string;
    headers?: Record<string, string>;
  };
  enabled: boolean;
  autoConnect?: boolean;
}
```

## Example Usage

### Add a filesystem MCP server
```bash
POST /api/mcp/servers
{
  "id": "filesystem",
  "name": "Local Filesystem",
  "transport": {
    "type": "stdio",
    "command": "npx",
    "args": ["-y", "@modelcontextprotocol/server-filesystem", "/Users/user/docs"]
  },
  "enabled": true,
  "autoConnect": true
}
```

### Connect to a server
```bash
POST /api/mcp/servers/filesystem/connect
```

### List tools
```bash
GET /api/mcp/tools
```

### Execute a tool
```bash
POST /api/mcp/tools/read_file/execute
{
  "serverId": "filesystem",
  "arguments": {
    "path": "/Users/user/docs/example.txt"
  }
}
```

## Implementation Details

### Real MCP Protocol
The implementation uses the actual MCP protocol:
- JSON-RPC 2.0 message format
- Proper lifecycle (initialize -> initialized)
- Standard methods: `tools/list`, `tools/call`, `resources/list`, `resources/read`
- Error handling with standard MCP error codes

### Transport Layer
Located in `@mroute/core/src/mcp/`:
- `client.ts`: MCPClient class with connection management
- `stdio-transport.ts`: Child process-based transport
- `http-transport.ts`: HTTP/SSE transport with EventSource
- `websocket-transport.ts`: WebSocket transport
- `types.ts`: Full TypeScript type definitions

### Server-Side Integration
Located in `apps/web/server/`:
- `utils/mcp.ts`: Server-side MCP utilities with Nitro storage
- `plugins/mcp.ts`: Nitro plugin for auto-connect on startup
- `api/mcp/`: REST API endpoints

## Storage

Server configurations are stored using Nitro's storage layer:
- Key: `mcp:servers`
- Format: Array of `MCPServerConfig`
- Default storage: File-based (`/Users/cozy/Documents/mRoute/.data/mcp/servers.json`)

## Events

The MCP client emits events for:
- `server:connected` - Server connected successfully
- `server:disconnected` - Server disconnected
- `server:error` - Connection error occurred
- `tools:changed` - Tool list updated
- `resources:changed` - Resource list updated

## Security Considerations

1. **Command Execution**: stdio transport spawns child processes - validate commands
2. **Network Access**: HTTP/WebSocket transports can reach external services
3. **File System Access**: MCP servers may have filesystem access
4. **Environment Variables**: Be careful with sensitive env vars in server configs

## Testing

```bash
# Run MCP-specific tests
pnpm --filter @mroute/core test tests/mcp/

# Run all tests
pnpm test
```
