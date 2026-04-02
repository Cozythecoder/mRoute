/**
 * GET /api/cli - List all CLI management endpoints
 *
 * Returns documentation of available CLI routes
 */

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  const baseUrl = '/api/cli';

  return {
    object: 'cli.endpoints',
    description: 'CLI Binary Manager API - Download, install, and manage AI CLI tools from official GitHub releases',
    features: [
      'Download official binaries from GitHub releases',
      'Automatic platform/architecture detection',
      'SHA256 checksum verification',
      'Real-time installation progress via SSE',
      'Health checks with API key validation',
      'Auto-update support',
      'Custom binary paths',
    ],
    endpoints: [
      {
        path: baseUrl,
        method: 'GET',
        description: 'List all CLI management endpoints (this endpoint)',
        parameters: [],
        response: 'Documentation of available CLI routes',
      },
      {
        path: `${baseUrl}/status`,
        method: 'GET',
        description: 'Get CLI binary status',
        parameters: [
          { name: 'cli', type: 'string', required: false, description: 'Specific CLI name to check' },
          { name: 'checkUpdates', type: 'boolean', required: false, default: true, description: 'Check for available updates' },
        ],
        response: 'BinaryStatus or BinaryStatus[] with summary',
      },
      {
        path: `${baseUrl}/versions`,
        method: 'GET',
        description: 'Get version information for CLIs',
        parameters: [
          { name: 'cli', type: 'string', required: false, description: 'Specific CLI to get versions for' },
        ],
        response: 'BinaryStatus[] or { installed, available: BinaryRelease[] }',
      },
      {
        path: `${baseUrl}/install-binary`,
        method: 'POST',
        description: 'Install CLI binary from GitHub releases with real-time progress',
        parameters: [
          { name: 'cli', type: 'string', required: true, description: 'CLI name (claude, codex, ollama)' },
          { name: 'version', type: 'string', required: false, description: 'Specific version (default: latest)' },
          { name: 'force', type: 'boolean', required: false, description: 'Force reinstall if already installed' },
          { name: 'skipVerify', type: 'boolean', required: false, description: 'Skip checksum verification' },
        ],
        notes: [
          'Supports SSE (Server-Sent Events) for real-time progress updates',
          'Set Accept: text/event-stream header for SSE mode',
          'Downloads from official GitHub releases',
          'Automatically detects platform and architecture',
          'Verifies SHA256 checksums when available',
        ],
        response: 'BinaryInstallResult or SSE events',
      },
      {
        path: `${baseUrl}/update-binary`,
        method: 'POST',
        description: 'Update a CLI binary to the latest version',
        parameters: [
          { name: 'cli', type: 'string', required: true, description: 'CLI name to update' },
          { name: 'version', type: 'string', required: false, description: 'Specific version to update to' },
        ],
        response: 'BinaryInstallResult',
      },
      {
        path: `${baseUrl}/uninstall`,
        method: 'POST',
        description: 'Uninstall a CLI binary',
        parameters: [
          { name: 'cli', type: 'string', required: true, description: 'CLI name to uninstall' },
        ],
        response: '{ success: boolean, cli: string }',
      },
      {
        path: `${baseUrl}/health-check`,
        method: 'GET',
        description: 'Run health check on installed CLI binaries',
        parameters: [
          { name: 'cli', type: 'string', required: false, description: 'Specific CLI to check (default: all)' },
        ],
        response: 'HealthCheckResult or HealthCheckResult[] with summary',
        notes: [
          'Checks binary functionality (version command)',
          'Validates environment variables (API keys)',
          'Tests connectivity to cloud services',
          'Reports update availability',
        ],
      },
      {
        path: `${baseUrl}/check`,
        method: 'POST',
        description: 'Check if a CLI tool is installed (legacy compatibility)',
        parameters: [
          { name: 'command', type: 'string', required: false, description: 'Legacy: generic command name' },
          { name: 'cli', type: 'string', required: false, description: 'CLI name from registry' },
          { name: 'includeVersion', type: 'boolean', required: false, default: true, description: 'Include version info' },
        ],
        response: 'CLIStatus or { found, path, version }',
      },
      {
        path: `${baseUrl}/check-all`,
        method: 'POST',
        description: 'Check all registered CLIs in parallel (legacy)',
        parameters: [],
        response: '{ clis: CLIStatus[], installed, available, updatesAvailable, durationMs }',
      },
    ],
    dataTypes: {
      BinaryStatus: {
        name: 'string - CLI tool name',
        installed: 'boolean - whether the binary is installed',
        version: 'string? - currently installed version',
        latestVersion: 'string? - latest available version from GitHub',
        path: 'string? - installation path',
        installDate: 'string? - ISO timestamp of installation',
        lastChecked: 'string - ISO timestamp of last check',
        updateAvailable: 'boolean - whether an update is available',
        healthy: 'boolean - health check status',
        size: 'number? - binary size in bytes',
        issues: 'string[]? - list of issues',
      },
      BinaryRelease: {
        version: 'string - release version',
        tagName: 'string - GitHub tag name',
        publishedAt: 'string - ISO timestamp',
        prerelease: 'boolean - whether this is a prerelease',
        changelog: 'string? - release notes',
      },
      BinaryInstallResult: {
        success: 'boolean - installation success',
        cli: 'string - CLI name',
        version: 'string - installed version',
        path: 'string - installation path',
        previousVersion: 'string? - previous version if update',
        isUpdate: 'boolean - whether this was an update',
        error: 'string? - error message if failed',
        logs: 'string[] - installation logs',
      },
      HealthCheckResult: {
        name: 'string - CLI name',
        healthy: 'boolean - overall health status',
        version: 'string? - detected version',
        binaryWorks: 'boolean - binary executes successfully',
        connectivityTest: 'boolean? - cloud connectivity test',
        apiKeyValid: 'boolean? - API key validation status',
        issues: 'string[] - list of issues found',
        recommendations: 'string[] - recommended actions',
        timestamp: 'string - ISO timestamp',
      },
    },
    installDirectory: '~/.mroute/bin/',
    supportedCLIs: [
      { name: 'claude', displayName: 'Claude CLI', source: 'anthropics/claude-code', envVar: 'ANTHROPIC_API_KEY' },
      { name: 'codex', displayName: 'Codex CLI', source: 'openai/codex', envVar: 'OPENAI_API_KEY' },
      { name: 'ollama', displayName: 'Ollama', source: 'ollama/ollama', envVar: 'OLLAMA_HOST' },
    ],
    examples: [
      {
        description: 'Get status of all CLIs',
        request: { method: 'GET', path: `${baseUrl}/status` },
      },
      {
        description: 'Get available releases for a CLI',
        request: { method: 'GET', path: `${baseUrl}/versions?cli=claude` },
      },
      {
        description: 'Install a CLI with real-time progress (SSE)',
        request: {
          method: 'POST',
          path: `${baseUrl}/install-binary`,
          headers: { 'Accept': 'text/event-stream' },
          body: { cli: 'claude' },
        },
      },
      {
        description: 'Update a CLI',
        request: { method: 'POST', path: `${baseUrl}/update-binary`, body: { cli: 'claude' } },
      },
      {
        description: 'Run health check',
        request: { method: 'GET', path: `${baseUrl}/health-check` },
      },
    ],
  };
});
