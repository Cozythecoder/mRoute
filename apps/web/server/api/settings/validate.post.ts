/**
 * Settings API - POST /api/settings/validate
 * Validate settings without saving
 */

import { defineEventHandler, readBody } from 'h3';
import type { Settings } from 'mroute';

interface ValidationError {
  key: string;
  message: string;
}

export default defineEventHandler(async (event) => {
  try {
    const settings = await readBody(event) as Partial<Settings>;
    const errors: ValidationError[] = [];

    // Validate provider API keys format
    if (settings.providers) {
      for (const [provider, config] of Object.entries(settings.providers)) {
        if (!config || typeof config !== 'object') continue;

        const { apiKey, baseUrl, enabled } = config as {
          apiKey?: string;
          baseUrl?: string;
          enabled?: boolean;
        };

        // Only validate enabled providers
        if (!enabled) continue;

        // Validate API key format
        if (apiKey) {
          if (provider === 'anthropic') {
            if (!apiKey.match(/^sk-ant-[a-zA-Z0-9-]+$/)) {
              errors.push({
                key: `providers.${provider}.apiKey`,
                message: 'Anthropic API key should start with "sk-ant-"',
              });
            }
          }
          if (provider === 'openai') {
            if (!apiKey.match(/^sk-[a-zA-Z0-9]+$/)) {
              errors.push({
                key: `providers.${provider}.apiKey`,
                message: 'OpenAI API key should start with "sk-"',
              });
            }
          }
        }

        // Validate base URL format
        if (baseUrl) {
          try {
            new URL(baseUrl);
          } catch {
            errors.push({
              key: `providers.${provider}.baseUrl`,
              message: 'Invalid URL format',
            });
          }
        }
      }
    }

    // Validate model settings
    if (settings.models) {
      const { temperature, maxTokens, topP } = settings.models;

      if (temperature !== undefined && (temperature < 0 || temperature > 2)) {
        errors.push({
          key: 'models.temperature',
          message: 'Temperature must be between 0 and 2',
        });
      }

      if (maxTokens !== undefined && (maxTokens < 1 || maxTokens > 128000)) {
        errors.push({
          key: 'models.maxTokens',
          message: 'Max tokens must be between 1 and 128000',
        });
      }

      if (topP !== undefined && (topP < 0 || topP > 1)) {
        errors.push({
          key: 'models.topP',
          message: 'Top P must be between 0 and 1',
        });
      }
    }

    // Validate notification quiet hours format
    if (settings.notifications?.quietHours?.enabled) {
      const { start, end } = settings.notifications.quietHours;
      const timeRegex = /^([0-1]?\d|2[0-3]):([0-5]\d)$/;

      if (start && !timeRegex.test(start)) {
        errors.push({
          key: 'notifications.quietHours.start',
          message: 'Time must be in HH:mm format (e.g., 22:00)',
        });
      }

      if (end && !timeRegex.test(end)) {
        errors.push({
          key: 'notifications.quietHours.end',
          message: 'Time must be in HH:mm format (e.g., 08:00)',
        });
      }
    }

    return {
      success: errors.length === 0,
      data: {
        valid: errors.length === 0,
        errors,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
