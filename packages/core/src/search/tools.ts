/**
 * Tool search - Search for available tools by name, description, or keywords
 */

export interface ToolDefinition {
  name: string;
  description: string;
  category?: string;
  keywords?: string[];
  aliases?: string[];
  inputSchema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  examples?: string[];
  deprecated?: boolean;
}

export interface ToolSearchOptions {
  query: string;
  category?: string;
  includeDeprecated?: boolean;
  limit?: number;
  exact?: boolean;
}

export interface ToolMatch {
  tool: ToolDefinition;
  score: number;
  matchType: 'name' | 'alias' | 'description' | 'keyword' | 'category';
  matchedText?: string;
}

/**
 * Search tools by various criteria
 */
export function searchTools(
  tools: ToolDefinition[],
  options: ToolSearchOptions
): ToolMatch[] {
  const {
    query,
    category,
    includeDeprecated = false,
    limit = 20,
    exact = false,
  } = options;

  const matches: ToolMatch[] = [];
  const queryLower = query.toLowerCase();

  for (const tool of tools) {
    // Skip deprecated tools unless included
    if (tool.deprecated && !includeDeprecated) continue;

    // Filter by category
    if (category && tool.category !== category) continue;

    let score = 0;
    let matchType: ToolMatch['matchType'] | null = null;
    let matchedText: string | undefined;

    // Check name match (highest priority)
    if (exact) {
      if (tool.name.toLowerCase() === queryLower) {
        score = 100;
        matchType = 'name';
        matchedText = tool.name;
      }
    } else {
      const nameIndex = tool.name.toLowerCase().indexOf(queryLower);
      if (nameIndex !== -1) {
        score = 100 - nameIndex;
        matchType = 'name';
        matchedText = tool.name;

        // Prefix match bonus
        if (nameIndex === 0) score += 20;
      }
    }

    // Check aliases
    if (!matchType && tool.aliases) {
      for (const alias of tool.aliases) {
        const aliasLower = alias.toLowerCase();
        if (exact ? aliasLower === queryLower : aliasLower.includes(queryLower)) {
          score = 80;
          matchType = 'alias';
          matchedText = alias;
          break;
        }
      }
    }

    // Check keywords
    if (!matchType && tool.keywords) {
      for (const keyword of tool.keywords) {
        const keywordLower = keyword.toLowerCase();
        if (exact ? keywordLower === queryLower : keywordLower.includes(queryLower)) {
          score = 60;
          matchType = 'keyword';
          matchedText = keyword;
          break;
        }
      }
    }

    // Check category
    if (!matchType && tool.category) {
      const catLower = tool.category.toLowerCase();
      if (exact ? catLower === queryLower : catLower.includes(queryLower)) {
        score = 50;
        matchType = 'category';
        matchedText = tool.category;
      }
    }

    // Check description
    if (!matchType && tool.description) {
      const descIndex = tool.description.toLowerCase().indexOf(queryLower);
      if (descIndex !== -1) {
        score = 40;
        matchType = 'description';
        matchedText = tool.description.slice(descIndex, descIndex + query.length + 30);
      }
    }

    // Fuzzy name matching for non-exact searches
    if (!matchType && !exact) {
      const fuzzyScore = calculateFuzzyMatch(queryLower, tool.name.toLowerCase());
      if (fuzzyScore > 0.5) {
        score = fuzzyScore * 35;
        matchType = 'name';
        matchedText = tool.name;
      }
    }

    if (matchType && score > 0) {
      // Boost exact matches
      if (matchedText?.toLowerCase() === queryLower) {
        score += 25;
      }

      // Penalize deprecated tools
      if (tool.deprecated) {
        score -= 10;
      }

      matches.push({
        tool,
        score,
        matchType,
        matchedText,
      });
    }
  }

  // Sort by score descending
  matches.sort((a, b) => b.score - a.score);

  return matches.slice(0, limit);
}

/**
 * Calculate fuzzy match score (0-1)
 */
function calculateFuzzyMatch(query: string, target: string): number {
  if (query.length > target.length) return 0;

  let queryIndex = 0;
  let matches = 0;

  for (let i = 0; i < target.length && queryIndex < query.length; i++) {
    if (target[i] === query[queryIndex]) {
      matches++;
      queryIndex++;
    }
  }

  if (matches !== query.length) return 0;

  // Calculate quality score
  return matches / target.length;
}

/**
 * Group tools by category
 */
export function groupToolsByCategory(tools: ToolDefinition[]): Map<string, ToolDefinition[]> {
  const groups = new Map<string, ToolDefinition[]>();

  for (const tool of tools) {
    const cat = tool.category || 'Uncategorized';
    if (!groups.has(cat)) {
      groups.set(cat, []);
    }
    groups.get(cat)!.push(tool);
  }

  return groups;
}

/**
 * Get tool suggestions based on partial input
 */
export function getToolSuggestions(
  tools: ToolDefinition[],
  partial: string,
  limit = 5
): ToolDefinition[] {
  if (!partial.trim()) {
    // Return most popular/important tools when no input
    return tools
      .filter(t => !t.deprecated)
      .slice(0, limit);
  }

  const matches = searchTools(tools, { query: partial, limit: limit * 2 });

  // Return unique tools
  const seen = new Set<string>();
  const suggestions: ToolDefinition[] = [];

  for (const match of matches) {
    if (!seen.has(match.tool.name)) {
      seen.add(match.tool.name);
      suggestions.push(match.tool);

      if (suggestions.length >= limit) break;
    }
  }

  return suggestions;
}

/**
 * Format tool for display
 */
export function formatTool(tool: ToolDefinition, match?: ToolMatch): string {
  const parts: string[] = [];

  // Name with optional alias indicator
  if (match?.matchType === 'alias' && match.matchedText) {
    parts.push(`${tool.name} (${match.matchedText})`);
  } else {
    parts.push(tool.name);
  }

  // Category
  if (tool.category) {
    parts.push(`[${tool.category}]`);
  }

  // Description
  if (tool.description) {
    let desc = tool.description;
    if (desc.length > 60) {
      desc = `${desc.slice(0, 57)}...`;
    }
    parts.push('-', desc);
  }

  // Deprecated warning
  if (tool.deprecated) {
    parts.push('(deprecated)');
  }

  return parts.join(' ');
}

/**
 * Find tool by exact name or alias
 */
export function findToolByName(
  tools: ToolDefinition[],
  name: string
): ToolDefinition | undefined {
  const nameLower = name.toLowerCase();

  for (const tool of tools) {
    if (tool.name.toLowerCase() === nameLower) {
      return tool;
    }

    if (tool.aliases?.some(a => a.toLowerCase() === nameLower)) {
      return tool;
    }
  }

  return undefined;
}
