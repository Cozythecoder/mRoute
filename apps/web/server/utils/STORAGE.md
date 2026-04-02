# mRoute Storage Layer

A real persistent storage system for mRoute with SQLite (primary) and JSON file (fallback) backends.

## Overview

The storage layer provides persistent storage for:

- **Activities** - User/system activity logs
- **Providers** - LLM provider configurations (API keys, endpoints, etc.)
- **Workflows** - Workflow definitions and runs
- **Agents** - Agent process tracking
- **Settings** - Application settings
- **API Keys** - API key management
- **Memory** - Memory/embedding storage

## Architecture

```
┌─────────────────┐
│  Storage API    │  ← REST endpoints (/api/storage/*)
├─────────────────┤
│  Typed Storage  │  ← ActivityStorage, ProviderStorage, etc.
├─────────────────┤
│ StorageManager  │  ← Unified interface
├─────────────────┤
│ SQLite │ JSON   │  ← Backend abstraction
└─────────────────┘
```

## Database Schema

### activities
```sql
CREATE TABLE activities (
  id TEXT PRIMARY KEY,
  timestamp INTEGER NOT NULL,
  type TEXT NOT NULL,
  user TEXT,
  status TEXT NOT NULL,
  metadata TEXT,
  related_id TEXT
);
```

### providers
```sql
CREATE TABLE providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  api_key TEXT,
  endpoint_url TEXT,
  config TEXT,
  status TEXT NOT NULL,
  created_at INTEGER,
  updated_at INTEGER
);
```

### workflows
```sql
CREATE TABLE workflows (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  definition TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### workflow_runs
```sql
CREATE TABLE workflow_runs (
  id TEXT PRIMARY KEY,
  workflow_id TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  logs TEXT,
  result TEXT
);
```

### agents
```sql
CREATE TABLE agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  process_id INTEGER,
  status TEXT NOT NULL,
  spawned_at INTEGER NOT NULL,
  config TEXT
);
```

### settings
```sql
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### api_keys
```sql
CREATE TABLE api_keys (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  permissions TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
```

### memory
```sql
CREATE TABLE memory (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  embedding TEXT,
  metadata TEXT,
  created_at INTEGER NOT NULL
);
```

## Storage Mode

The system automatically selects the best available storage:

1. **SQLite** (primary) - Uses `better-sqlite3` for fast, reliable storage
2. **JSON files** (fallback) - Uses JSON files in `~/.mroute/data/` if SQLite unavailable

### Storage Location

- **Data**: `~/.mroute/data/` (JSON mode) or `~/.mroute/mroute.db` (SQLite)
- **Backups**: `~/.mroute/backups/`

## Usage

### Server-Side (Nuxt API)

```typescript
import { getProviderStorage, getWorkflowStorage } from '~/server/utils/db';

// Get provider storage
const providerStorage = getProviderStorage();

// Create a provider
const provider = providerStorage.create({
  name: 'anthropic',
  type: 'claude',
  api_key: process.env.ANTHROPIC_API_KEY,
  endpoint_url: 'https://api.anthropic.com',
  status: 'active'
});

// Get all active providers
const providers = providerStorage.list({
  where: { status: 'active' }
});

// Update a provider
providerStorage.update(provider.id, {
  status: 'inactive'
});
```

### API Endpoints

#### Storage Status
```
GET /api/storage/status
```

Response:
```json
{
  "success": true,
  "storage": {
    "mode": "sqlite",
    "tables": ["activities", "providers", ...],
    "counts": { "providers": 5, ... },
    "isSqlite": true
  },
  "migrations": {
    "currentVersion": 5,
    "targetVersion": 5,
    "isLatest": true
  }
}
```

#### Providers
```
GET    /api/storage/providers      # List all providers
POST   /api/storage/providers      # Create/update provider
DELETE /api/storage/providers/:id   # Delete provider
```

#### Workflows
```
GET    /api/storage/workflows      # List all workflows
POST   /api/storage/workflows      # Create/update workflow
DELETE /api/storage/workflows/:id   # Delete workflow
```

#### Agents
```
GET    /api/storage/agents         # List all agents
POST   /api/storage/agents         # Create/update agent
DELETE /api/storage/agents/:id     # Delete agent
```

#### Activities
```
GET    /api/storage/activities?type=chat&limit=50
POST   /api/storage/activities
```

#### Settings
```
GET    /api/storage/settings       # Get all settings
GET    /api/storage/settings/:key  # Get specific setting
POST   /api/storage/settings/:key  # Set setting value
```

#### Backups
```
GET    /api/storage/backups        # List backups
POST   /api/storage/backup         # Create backup
POST   /api/storage/restore        # Restore from backup
```

#### Migrations
```
GET    /api/storage/migrations          # List migrations
POST   /api/storage/migrations/run      # Run pending migrations
```

## Migrations

The system includes a migration framework for schema updates.

### Current Migrations

| Version | Name | Description |
|---------|------|-------------|
| 1 | initial_schema | Create all base tables |
| 2 | add_indexes | Add performance indexes |
| 3 | add_provider_metrics | Provider metrics tracking |
| 4 | add_user_sessions | User session management |
| 5 | add_request_logs | Request logging |

### Running Migrations

Migrations run automatically on server startup. To manually run migrations:

```bash
# Via API
POST /api/storage/migrations/run

# Response
{
  "success": true,
  "migrated": [3, 4, 5],
  "message": "Applied 3 migration(s)"
}
```

## Backup & Restore

### Creating Backups

```bash
POST /api/storage/backup
{
  "name": "pre-release-backup"  // optional, auto-generated if omitted
}
```

### Restoring Backups

```bash
POST /api/storage/restore
{
  "path": "/Users/<user>/.mroute/backups/backup-2024-...json"
}
```

### Listing Backups

```bash
GET /api/storage/backups
```

## Typed Storage Clients

Each entity has a typed storage client with full CRUD operations:

### ActivityStorage
- `create(activity)` - Create activity
- `update(id, data)` - Update activity
- `delete(id)` - Delete activity
- `getById(id)` - Get single activity
- `list(options)` - List with filtering
- `count(options)` - Count records

### ProviderStorage
- `create(provider)` - Create provider
- `update(id, data)` - Update provider
- `delete(id)` - Delete provider
- `getById(id)` - Get by ID
- `getByName(name)` - Get by name (unique)
- `list(options)` - List providers

### WorkflowStorage
- `create(workflow)` - Create workflow
- `update(id, data)` - Update workflow
- `delete(id)` - Delete workflow (cascades to runs)
- `getById(id)` - Get workflow
- `list(options)` - List workflows

### WorkflowRunStorage
- `create(run)` - Create workflow run
- `update(id, data)` - Update run status
- `delete(id)` - Delete run
- `getById(id)` - Get run
- `listByWorkflow(workflowId)` - List runs for workflow
- `list(options)` - List all runs

### AgentStorage
- `create(agent)` - Create agent record
- `update(id, data)` - Update agent
- `delete(id)` - Delete agent
- `getById(id)` - Get agent
- `list(options)` - List agents
- `listByStatus(status)` - Filter by status

### SettingsStorage
- `set(key, value)` - Set setting
- `get(key)` - Get setting
- `getAll()` - Get all settings
- `delete(key)` - Delete setting

### ApiKeyStorage
- `create(apiKey)` - Create API key
- `delete(id)` - Revoke API key
- `getById(id)` - Get API key
- `getByHash(hash)` - Lookup by key hash
- `list(options)` - List API keys

### MemoryStorage
- `create(memory)` - Store memory
- `delete(id)` - Delete memory
- `getById(id)` - Get memory
- `list(options)` - List memories
- `searchByContent(query)` - Simple text search

## Low-Level Storage Manager

For custom operations:

```typescript
import { getStorageManager } from '~/server/utils/db';

const storage = getStorageManager();

// Generic CRUD
storage.createTable('custom_table', 'id TEXT PRIMARY KEY, data TEXT');
storage.insert('custom_table', { id: '1', data: 'value' });
storage.update('custom_table', '1', { data: 'updated' });
storage.delete('custom_table', '1');
const records = storage.query('custom_table', {
  where: { status: 'active' },
  limit: 10,
  orderBy: { column: 'created_at', direction: 'DESC' }
});

// Transactions (SQLite only)
storage.transaction(() => {
  storage.insert('table1', data1);
  storage.insert('table2', data2);
});

// Backup/restore
const backupPath = storage.backup('my-backup');
storage.restore(backupPath);
```

## Security

- API keys are stored with SHA256 hashing
- Provider API keys in settings use AES-256-GCM encryption
- SQLite uses WAL mode for durability
- JSON storage uses atomic writes

## Fallback Behavior

If SQLite is unavailable:
1. System automatically falls back to JSON storage
2. Same API works on both backends
3. Data persists in `~/.mroute/data/*.json`
4. Backups still work

## Development

### Adding a New Migration

1. Add to `migrations.ts`:
```typescript
{
  version: 6,
  name: 'my_migration',
  up: (storage, mode) => {
    if (mode === 'sqlite') {
      storage.createTable('new_table', 'id TEXT PRIMARY KEY, ...');
    }
  },
  down: (storage, mode) => {
    if (mode === 'sqlite') {
      storage.exec?.('DROP TABLE IF EXISTS new_table');
    }
  }
}
```

2. Run migrations via API

### Testing

```bash
# Check storage status
curl http://localhost:4173/api/storage/status

# Create a provider
curl -X POST http://localhost:4173/api/storage/providers \
  -H "Content-Type: application/json" \
  -d '{"name": "test", "type": "openai", "status": "active"}'

# List providers
curl http://localhost:4173/api/storage/providers
```

## Files

### Core
- `server/utils/db.ts` - Main database utilities and storage clients
- `server/utils/migrations.ts` - Migration system
- `server/plugins/database-init.ts` - Initialization plugin

### API Routes
- `server/api/storage/status.get.ts` - Storage status
- `server/api/storage/migrations*.ts` - Migration management
- `server/api/storage/backup*.ts` - Backup/restore
- `server/api/storage/providers*.ts` - Provider CRUD
- `server/api/storage/workflows*.ts` - Workflow CRUD
- `server/api/storage/agents*.ts` - Agent CRUD
- `server/api/storage/activities*.ts` - Activity CRUD
- `server/api/storage/settings*.ts` - Settings CRUD
