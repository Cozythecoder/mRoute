/**
 * Context Manager - Manages conversation context with token tracking,
 * compaction strategies, and session summaries.
 *
 * Features:
 * - Token counting per message
 * - Context window visualization
 * - Automatic compaction triggers
 * - Manual compaction (snip, microcompact, reactive)
 * - Session summary generation
 * - Image stripping for prompt-too-long
 * - Context replacement tracking
 */

import type {
  ContextWindow,
  ContextMessage,
  ContextStats,
  CompactStrategy,
  CompactResult,
  CompactOptions,
  ContextSummary,
  SnipResult,
  IContextManager,
  LLMContentPart,
} from "./types.js";

/**
 * Simple tokenizer estimation (approx 4 chars = 1 token for English)
 * More accurate for code with regex-based heuristics
 */
function estimateTokenCount(content: string | LLMContentPart[]): number {
  if (Array.isArray(content)) {
    return content.reduce((sum, part) => {
      if (part.type === "text" && part.text) {
        return sum + estimateTokenCount(part.text);
      } else if (part.type === "image") {
        // Images typically count as 1000+ tokens depending on detail level
        return sum + 1000;
      }
      return sum;
    }, 0);
  }

  // GPT-style tokenizer approximation
  // 1. Count words
  const words = content.split(/\s+/).filter(Boolean);
  // 2. Count special patterns (code, URLs, etc)
  const codeBlocks = (content.match(/```[\s\S]*?```/g) || []).length;
  const inlineCode = (content.match(/`[^`]+`/g) || []).length;
  const urls = (content.match(/https?:\/\/[^\s]+/g) || []).length;

  // Base: ~1.3 tokens per word for English
  let tokens = Math.ceil(words.length * 1.3);
  // Code tends to be more token-dense
  tokens += codeBlocks * 10; // Block overhead
  tokens += inlineCode * 3;
  tokens += urls * 5;

  return Math.max(1, tokens);
}

/**
 * Generate a unique ID
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * ContextManager implementation
 */
export class ContextManager implements IContextManager {
  private context: ContextWindow;
  private stats: ContextStats;
  private history: ContextStats["history"];

  constructor(maxTokens: number = 128000) {
    this.history = [];
    this.context = {
      id: generateId(),
      messages: [],
      totalTokens: 0,
      maxTokens,
      remainingTokens: maxTokens,
      usagePercent: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.stats = this.initializeStats();
  }

  private initializeStats(): ContextStats {
    return {
      totalMessages: 0,
      totalTokens: 0,
      userTokens: 0,
      assistantTokens: 0,
      systemTokens: 0,
      imageTokens: 0,
      byModel: {},
      byProvider: {},
      history: [],
    };
  }

  /**
   * Get current context window
   */
  getContext(): ContextWindow {
    return { ...this.context };
  }

  /**
   * Get token usage statistics
   */
  getStats(): ContextStats {
    return {
      ...this.stats,
      history: [...this.history],
    };
  }

  /**
   * Add a message to the context
   */
  addMessage(
    message: Omit<ContextMessage, "id" | "timestamp">
  ): ContextMessage {
    const tokenCount = estimateTokenCount(message.content);
    const newMessage: ContextMessage = {
      ...message,
      id: generateId(),
      timestamp: new Date(),
      tokenCount,
    };

    this.context.messages.push(newMessage);
    this.context.totalTokens += tokenCount;
    this.context.remainingTokens = Math.max(
      0,
      this.context.maxTokens - this.context.totalTokens
    );
    this.context.usagePercent =
      (this.context.totalTokens / this.context.maxTokens) * 100;
    this.context.updatedAt = new Date();

    // Update stats
    this.stats.totalMessages++;
    this.stats.totalTokens += tokenCount;

    if (message.role === "user") {
      this.stats.userTokens += tokenCount;
    } else if (message.role === "assistant") {
      this.stats.assistantTokens += tokenCount;
    } else if (message.role === "system") {
      this.stats.systemTokens += tokenCount;
    }

    // Track image tokens
    if (Array.isArray(message.content)) {
      const imageCount = message.content.filter((p) => p.type === "image").length;
      this.stats.imageTokens += imageCount * 1000;
    }

    // Track by provider/model
    const model = message.metadata?.model || "unknown";
    const provider = message.metadata?.provider || "unknown";

    if (!this.stats.byModel[model]) {
      this.stats.byModel[model] = { messages: 0, tokens: 0 };
    }
    this.stats.byModel[model]!.messages++;
    this.stats.byModel[model]!.tokens += tokenCount;

    if (!this.stats.byProvider[provider]) {
      this.stats.byProvider[provider] = { messages: 0, tokens: 0 };
    }
    this.stats.byProvider[provider]!.messages++;
    this.stats.byProvider[provider]!.tokens += tokenCount;

    // Add to history every 5 messages
    if (this.stats.totalMessages % 5 === 0) {
      this.history.push({
        timestamp: new Date(),
        totalTokens: this.context.totalTokens,
        messageCount: this.context.messages.length,
      });
    }

    return newMessage;
  }

  /**
   * Compact context using specified strategy
   */
  async compact(
    strategy: CompactStrategy,
    options: CompactOptions = {}
  ): Promise<CompactResult> {
    const messagesBefore = this.context.messages.length;
    const tokensBefore = this.context.totalTokens;

    let result: CompactResult;

    switch (strategy) {
      case "snip":
        result = this.executeSnip(options);
        break;
      case "microcompact":
        result = this.executeMicrocompact(options);
        break;
      case "reactive":
        result = await this.executeReactive(options);
        break;
      case "summary":
        result = await this.executeSummary(options);
        break;
      default:
        result = {
          success: false,
          strategy,
          messagesBefore,
          messagesAfter: messagesBefore,
          tokensBefore,
          tokensAfter: tokensBefore,
          tokensSaved: 0,
          error: `Unknown strategy: ${strategy}`,
        };
    }

    return result;
  }

  /**
   * Snip - Remove oldest N messages
   */
  snip(count: number): SnipResult {
    if (count <= 0 || count >= this.context.messages.length) {
      return {
        success: false,
        removedMessages: 0,
        removedTokens: 0,
        removedImages: 0,
        newStartIndex: 0,
      };
    }

    let removedTokens = 0;
    let removedImages = 0;
    const removed: ContextMessage[] = [];

    for (let i = 0; i < count && i < this.context.messages.length; i++) {
      const msg = this.context.messages[i]!;
      removed.push(msg);
      removedTokens += msg.tokenCount || 0;
      if (Array.isArray(msg.content)) {
        removedImages += msg.content.filter((p) => p.type === "image").length;
      }
    }

    this.context.messages = this.context.messages.slice(count);
    this.context.totalTokens -= removedTokens;
    this.context.remainingTokens = Math.max(
      0,
      this.context.maxTokens - this.context.totalTokens
    );
    this.context.usagePercent =
      (this.context.totalTokens / this.context.maxTokens) * 100;

    return {
      success: true,
      removedMessages: count,
      removedTokens,
      removedImages,
      newStartIndex: count,
    };
  }

  private executeSnip(options: CompactOptions): CompactResult {
    const preserveRecent = options.preserveRecent || 4;
    const preserveSystem = options.preserveSystem ?? true;

    // Count how many we can remove
    let removableCount = 0;
    let removableTokens = 0;

    for (let i = 0; i < this.context.messages.length - preserveRecent; i++) {
      const msg = this.context.messages[i]!;
      if (preserveSystem && msg.role === "system") continue;
      removableCount++;
      removableTokens += msg.tokenCount || 0;
    }

    if (removableCount === 0) {
      return {
        success: false,
        strategy: "snip",
        messagesBefore: this.context.messages.length,
        messagesAfter: this.context.messages.length,
        tokensBefore: this.context.totalTokens,
        tokensAfter: this.context.totalTokens,
        tokensSaved: 0,
        error: "No messages available to snip",
      };
    }

    const snipResult = this.snip(removableCount);

    return {
      success: snipResult.success,
      strategy: "snip",
      messagesBefore: this.context.messages.length + removableCount,
      messagesAfter: this.context.messages.length,
      tokensBefore: this.context.totalTokens + removableTokens,
      tokensAfter: this.context.totalTokens,
      tokensSaved: snipResult.removedTokens,
      removedImages: snipResult.removedImages,
    };
  }

  private executeMicrocompact(options: CompactOptions): CompactResult {
    // Microcompact combines adjacent user-assistant pairs into summaries
    const messagesBefore = this.context.messages.length;
    const tokensBefore = this.context.totalTokens;
    const preserveRecent = options.preserveRecent || 2;
    const preserveSystem = options.preserveSystem ?? true;

    const newMessages: ContextMessage[] = [];
    const replacedMessages: CompactResult["replacedMessages"] = [];
    let i = 0;

    while (i < this.context.messages.length - preserveRecent) {
      const msg = this.context.messages[i]!;

      if (preserveSystem && msg.role === "system") {
        newMessages.push(msg);
        i++;
        continue;
      }

      // Look for user-assistant pairs
      if (
        msg.role === "user" &&
        i + 1 < this.context.messages.length - preserveRecent &&
        this.context.messages[i + 1]?.role === "assistant"
      ) {
        const userMsg = msg;
        const assistantMsg = this.context.messages[i + 1]!;
        const originalIndex = i;

        // Create micro-summary
        const userContent = Array.isArray(userMsg.content)
          ? userMsg.content.find((p) => p.type === "text")?.text || "[image]"
          : userMsg.content;
        const summary = `[Previous: ${userContent.slice(0, 50)}${userContent.length > 50 ? "..." : ""} -> ${Array.isArray(assistantMsg.content) ? "[response]" : assistantMsg.content.slice(0, 50)}...]`;

        const summaryMsg: ContextMessage = {
          id: generateId(),
          role: "system",
          content: summary,
          timestamp: new Date(),
          tokenCount: estimateTokenCount(summary),
          metadata: { compacted: 'true' },
        };

        newMessages.push(summaryMsg);
        replacedMessages.push({
          originalIndex,
          replacement: summary,
        });
        i += 2;
      } else {
        newMessages.push(msg);
        i++;
      }
    }

    // Add preserved recent messages
    for (
      let j = this.context.messages.length - preserveRecent;
      j < this.context.messages.length;
      j++
    ) {
      if (j >= 0) {
        newMessages.push(this.context.messages[j]!);
      }
    }

    this.context.messages = newMessages;
    this.recalculateTokens();

    return {
      success: true,
      strategy: "microcompact",
      messagesBefore,
      messagesAfter: this.context.messages.length,
      tokensBefore,
      tokensAfter: this.context.totalTokens,
      tokensSaved: tokensBefore - this.context.totalTokens,
      replacedMessages,
    };
  }

  private async executeReactive(options: CompactOptions): Promise<CompactResult> {
    // Reactive compaction - aggressive when context is nearly full
    const usagePercent = this.context.usagePercent;

    if (usagePercent < 80) {
      return {
        success: false,
        strategy: "reactive",
        messagesBefore: this.context.messages.length,
        messagesAfter: this.context.messages.length,
        tokensBefore: this.context.totalTokens,
        tokensAfter: this.context.totalTokens,
        tokensSaved: 0,
        error: "Context not full enough for reactive compaction (usage < 80%)",
      };
    }

    // If > 95% full, do summary mode
    if (usagePercent > 95) {
      return await this.executeSummary(options);
    }

    // If 80-95% full, do microcompact
    return this.executeMicrocompact(options);
  }

  private async executeSummary(options: CompactOptions): Promise<CompactResult> {
    const messagesBefore = this.context.messages.length;
    const tokensBefore = this.context.totalTokens;
    const preserveRecent = options.preserveRecent || 4;
    const preserveSystem = options.preserveSystem ?? true;

    // Collect messages to summarize
    const messagesToSummarize: ContextMessage[] = [];
    const preservedMessages: ContextMessage[] = [];

    for (let i = 0; i < this.context.messages.length; i++) {
      const msg = this.context.messages[i]!;
      const isRecent =
        i >= this.context.messages.length - preserveRecent;

      if (preserveSystem && msg.role === "system" && !isRecent) {
        preservedMessages.push(msg);
      } else if (isRecent) {
        preservedMessages.push(msg);
      } else {
        messagesToSummarize.push(msg);
      }
    }

    // Generate summary content
    const summaryContent = this.generateSummaryContent(messagesToSummarize);

    const summaryMessage: ContextMessage = {
      id: generateId(),
      role: "system",
      content: summaryContent,
      timestamp: new Date(),
      tokenCount: estimateTokenCount(summaryContent),
      metadata: { description: 'summary' },
    };

    this.context.messages = preserveSystem
      ? [
          ...preservedMessages.filter((m) => m.role === "system"),
          summaryMessage,
          ...preservedMessages.filter((m) => m.role !== "system"),
        ]
      : [summaryMessage, ...preservedMessages];

    this.recalculateTokens();

    return {
      success: true,
      strategy: "summary",
      messagesBefore,
      messagesAfter: this.context.messages.length,
      tokensBefore,
      tokensAfter: this.context.totalTokens,
      tokensSaved: tokensBefore - this.context.totalTokens,
      summary: summaryContent,
    };
  }

  private generateSummaryContent(messages: ContextMessage[]): string {
    // Simple extraction-based summary
    const topics = new Set<string>();
    const keyPoints: string[] = [];

    for (const msg of messages) {
      const content = Array.isArray(msg.content)
        ? msg.content.find((p) => p.type === "text")?.text || ""
        : msg.content;

      // Extract keywords (capitalized phrases)
      const matches = content.match(/\b[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)*\b/g);
      if (matches) {
        matches.forEach((m) => topics.add(m));
      }

      // First sentence is often key
      const firstSentence = content.split(/[.!?]/)[0];
      if (firstSentence && firstSentence.length > 10) {
        keyPoints.push(firstSentence.slice(0, 100));
      }
    }

    const summary = `[Summary of ${messages.length} previous messages. Topics: ${Array.from(topics).slice(0, 5).join(", ")}. Key points: ${keyPoints.slice(0, 3).join("; ")}]`;

    return summary;
  }

  /**
   * Generate a session summary
   */
  async generateSummary(): Promise<ContextSummary> {
    const now = new Date();
    const duration = Math.floor(
      (now.getTime() - this.context.createdAt.getTime()) / 1000
    );

    // Extract topics from messages
    const topics = new Set<string>();
    const keyExchanges: ContextSummary["keyExchanges"] = [];

    for (let i = 0; i < this.context.messages.length - 1; i++) {
      const msg = this.context.messages[i]!;
      const nextMsg = this.context.messages[i + 1];

      if (msg.role === "user" && nextMsg?.role === "assistant") {
        const userContent = Array.isArray(msg.content)
          ? msg.content.find((p) => p.type === "text")?.text || "[image]"
          : msg.content;
        const assistantContent = Array.isArray(nextMsg.content)
          ? nextMsg.content.find((p) => p.type === "text")?.text || "[response]"
          : nextMsg.content;

        // Extract topics
        const matches = userContent.match(/\b[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)*\b/g);
        if (matches) {
          matches.forEach((m) => topics.add(m));
        }

        keyExchanges.push({
          userMessage: userContent.slice(0, 100),
          assistantResponse: assistantContent.slice(0, 100),
          timestamp: msg.timestamp,
        });
      }
    }

    return {
      sessionId: this.context.id,
      title: this.context.metadata?.title,
      messageCount: this.context.messages.length,
      totalTokens: this.context.totalTokens,
      duration,
      startTime: this.context.createdAt,
      endTime: now,
      topics: Array.from(topics).slice(0, 10),
      keyExchanges: keyExchanges.slice(-5),
    };
  }

  /**
   * Clear all context
   */
  clear(): void {
    this.context.messages = [];
    this.context.totalTokens = 0;
    this.context.remainingTokens = this.context.maxTokens;
    this.context.usagePercent = 0;
    this.context.updatedAt = new Date();
    this.stats = this.initializeStats();
    this.history = [];
  }

  /**
   * Set maximum token limit
   */
  setMaxTokens(maxTokens: number): void {
    this.context.maxTokens = maxTokens;
    this.context.remainingTokens = Math.max(
      0,
      maxTokens - this.context.totalTokens
    );
    this.context.usagePercent =
      (this.context.totalTokens / maxTokens) * 100;
  }

  /**
   * Strip images from messages to save tokens
   */
  stripImages(messageIds?: string[]): number {
    let strippedCount = 0;

    for (const msg of this.context.messages) {
      if (messageIds && !messageIds.includes(msg.id)) continue;

      if (Array.isArray(msg.content)) {
        const imageParts = msg.content.filter((p) => p.type === "image");
        if (imageParts.length > 0) {
          // Replace images with placeholder text
          msg.content = msg.content
            .filter((p) => p.type !== "image")
            .concat(
              imageParts.map(() => ({
                type: "text" as const,
                text: "[image removed for token efficiency]",
              }))
            );
          strippedCount += imageParts.length;
          this.stats.imageTokens -= imageParts.length * 1000;
        }
      }
    }

    this.recalculateTokens();
    return strippedCount;
  }

  /**
   * Check if context should trigger automatic compaction
   */
  shouldAutoCompact(threshold: number = 85): boolean {
    return this.context.usagePercent >= threshold;
  }

  /**
   * Get recommended compaction strategy based on context state
   */
  getRecommendedStrategy(): CompactStrategy {
    const usage = this.context.usagePercent;

    if (usage > 95) {
      return "summary";
    } else if (usage > 85) {
      return "microcompact";
    } else if (usage > 75) {
      return "reactive";
    }
    return "snip";
  }

  private recalculateTokens(): void {
    this.context.totalTokens = this.context.messages.reduce(
      (sum, m) => sum + (m.tokenCount || 0),
      0
    );
    this.context.remainingTokens = Math.max(
      0,
      this.context.maxTokens - this.context.totalTokens
    );
    this.context.usagePercent =
      (this.context.totalTokens / this.context.maxTokens) * 100;
  }
}

export { estimateTokenCount };
