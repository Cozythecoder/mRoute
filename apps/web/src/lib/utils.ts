import { marked } from 'marked';

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  provider?: string;
  model?: string;
  cost?: number;
  tokens?: number;
  isStreaming?: boolean;
}

export interface ChatState {
  messages: Message[];
  isLoading: boolean;
  selectedProvider: string;
  selectedModel: string;
  error: string | null;
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 15);
}

export function formatCost(cost: number): string {
  return `$${cost.toFixed(6)}`;
}

export function formatTokens(tokens: number): string {
  return tokens.toLocaleString();
}

export function renderMarkdown(content: string): string {
  return marked.parse(content, { async: false }) as string;
}

export const PROVIDER_COLORS: Record<string, string> = {
  anthropic: '#d97757',
  openai: '#10a37f',
  ollama: '#ff6b35',
  default: '#6366f1'
};

export function getProviderColor(provider: string): string {
  return PROVIDER_COLORS[provider] || PROVIDER_COLORS.default;
}
