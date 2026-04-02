/**
 * Settings API - POST /api/settings/detect-cli
 * Auto-detect CLI tool paths
 */

import { defineEventHandler, readBody } from 'h3';
import { detectCliPath } from '../../utils/config';

export default defineEventHandler(async (event) => {
  try {
    const { cli } = await readBody(event);

    if (!cli) {
      return {
        success: false,
        error: 'CLI name is required',
      };
    }

    const supportedClis = ['claude', 'codex', 'ollama', 'node', 'npm', 'pnpm'];
    if (!supportedClis.includes(cli)) {
      return {
        success: false,
        error: `Unsupported CLI: ${cli}. Supported: ${supportedClis.join(', ')}`,
      };
    }

    const path = await detectCliPath(cli);

    if (path) {
      return {
        success: true,
        data: {
          cli,
          path,
          detected: true,
        },
      };
    }

    return {
      success: false,
      error: `Could not detect ${cli} CLI. Please enter the path manually.`,
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
