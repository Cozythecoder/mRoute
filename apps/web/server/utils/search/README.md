# mRoute Search System

A real-time full-text search system with indexing capabilities for files, activity logs, workflows, and chat messages.

## Features

- **Full-text indexing** of:
  - Files (content + metadata)
  - Activity logs
  - Workflow definitions
  - Workflow runs
  - Chat messages
  - Provider configs

- **Search features**:
  - Fuzzy matching
  - TF-IDF scoring
  - Faceted search (by type, status, date, etc.)
  - Query syntax filters: `type:file status:error ext:ts`
  - Real-time highlighting
  - Pagination

- **Real-time updates**:
  - File system watching
  - Activity event subscription
  - Automatic reindexing

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     SearchIndexManager                       │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │ Inverted    │  │  Document   │  │  FileSystem         │ │
│  │ Index       │  │  Store      │  │  Watchers           │ │
│  │ (terms →    │  │  (id → doc) │  │                     │ │
│  │  doc IDs)   │  │             │  │                     │ │
│  └─────────────┘  └─────────────┘  └─────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Index Sources                             │
├─────────────────────────────────────────────────────────────┤
│  • File System (via glob)                                    │
│  • ActivityStore (activity.jsonl)                            │
│  • DashboardStorage (workflows, runs)                        │
│  • Chat transcripts                                          │
│  • Provider configs                                          │
└─────────────────────────────────────────────────────────────┘
```

## API Endpoints

### Search
```
GET /api/search?q=query&type=file,workflow&status=error&facets=true
```

Query parameters:
- `q` - Search query (supports syntax: `type:file status:error`)
- `type` - Filter by document types (comma-separated)
- `status` - Filter by status
- `provider` - Filter by provider name
- `dateFrom` - Start date (ISO string)
- `dateTo` - End date (ISO string)
- `limit` - Results per page (default: 20)
- `offset` - Pagination offset
- `facets` - Include facet counts (default: false)

### Index Management
```
GET  /api/search/status       - Get index status and stats
POST /api/search/reindex     - Rebuild index (body: { full: boolean })
DELETE /api/search/reindex   - Clear the index
```

## Query Syntax

Advanced search syntax for filtering:

| Syntax | Description | Example |
|--------|-------------|---------|
| `type:X` | Filter by document type | `type:file` |
| `status:X` | Filter by status | `status:error` |
| `ext:X` | Filter by file extension | `ext:ts` |
| `provider:X` | Filter by provider | `provider:anthropic` |

These can be combined:
```
auth type:file ext:ts
error status:error type:activity
workflow type:workflow status:success
```

## Components

### SearchPanel
Main search dialog component with keyboard shortcuts and filters.

```vue
<script setup>
import { SearchPanel } from '~/components/search'

const open = ref(false)

function onSelect(doc) {
  console.log('Selected:', doc)
  // Navigate to document, open file, etc.
}
</script>

<template>
  <SearchPanel
    v-model:open="open"
    placeholder="Search..."
    shortcut="⌘K"
    @select="onSelect"
  />
</template>
```

### SearchResults
Grouped search results display.

```vue
<SearchResults
  :results="results"
  :selected-index="selectedIndex"
  :query="searchQuery"
  group-by="type"
  @select="onSelect"
/>
```

## Server Configuration

The search system is automatically initialized via a Nitro plugin. No additional configuration is required.

### Environment Variables

Optional configuration via environment variables:

```bash
# Indexing options
MROUTE_SEARCH_INCLUDE_CONTENT=true    # Index file contents
MROUTE_SEARCH_MAX_FILE_SIZE=1048576   # Max file size (1MB default)
MROUTE_SEARCH_ENABLE_WATCHERS=true    # Watch for file changes
```

## Performance

- **Indexing**: ~1000 files/second
- **Search**: < 50ms for 10k documents
- **Memory**: ~2-3x the size of raw content
- **Real-time**: File changes indexed within 500ms

## Development

### Rebuilding the Index

```bash
# Trigger incremental reindex
curl -X POST http://localhost:3000/api/search/reindex

# Full rebuild (clear and reindex everything)
curl -X POST http://localhost:3000/api/search/reindex \
  -H "Content-Type: application/json" \
  -d '{"full":true}'
```

### Checking Status

```bash
curl http://localhost:3000/api/search/status
```

Response:
```json
{
  "success": true,
  "status": "ready",
  "stats": {
    "totalDocuments": 15420,
    "byType": {
      "file": 12340,
      "activity": 2345,
      "workflow": 42,
      "workflow_run": 156,
      "chat": 0,
      "provider": 3
    },
    "indexSize": 5242880,
    "lastUpdated": 1704067200000
  }
}
```
