/**
 * Bridge state manager for tracking bridge status and sessions
 */

import type {
  BridgeState,
  BridgeStatus,
  BridgeSession,
  BridgeConfig,
  BridgeStateFull,
  BridgeEvent,
  BridgeEventType,
  BridgeEventListener,
  SessionActivity,
  SessionDoneStatus,
} from './types.js';
import { DEFAULT_SESSION_TIMEOUT_MS } from './types.js';

/**
 * Manages the state of a bridge instance including sessions
 */
export class BridgeStateManager {
  private state: BridgeStateFull;
  private listeners: Set<BridgeEventListener> = new Set();
  private sessionCleanupInterval?: NodeJS.Timeout;

  constructor(config: BridgeConfig) {
    this.state = {
      status: {
        state: 'idle',
        bridgeId: config.bridgeId,
        activeSessions: 0,
        maxSessions: config.maxSessions,
      },
      sessions: [],
      config,
    };
  }

  /**
   * Get current bridge status
   */
  getStatus(): BridgeStatus {
    return { ...this.state.status };
  }

  /**
   * Get all sessions
   */
  getSessions(): BridgeSession[] {
    return [...this.state.sessions];
  }

  /**
   * Get active sessions only
   */
  getActiveSessions(): BridgeSession[] {
    return this.state.sessions.filter(
      (s) => s.status === 'active'
    );
  }

  /**
   * Get a specific session by ID
   */
  getSession(id: string): BridgeSession | undefined {
    return this.state.sessions.find((s) => s.id === id);
  }

  /**
   * Update bridge state
   */
  setState(state: BridgeState): void {
    const oldState = this.state.status.state;
    this.state.status.state = state;
    this.state.status.lastActivity = Date.now();

    this.emit({
      type: 'state_change',
      timestamp: Date.now(),
      data: { from: oldState, to: state },
    });
  }

  /**
   * Update bridge status
   */
  updateStatus(updates: Partial<BridgeStatus>): void {
    this.state.status = { ...this.state.status, ...updates };
    this.state.status.lastActivity = Date.now();
  }

  /**
   * Add a new session
   */
  addSession(session: Omit<BridgeSession, 'startTime'>): BridgeSession {
    const fullSession: BridgeSession = {
      ...session,
      startTime: Date.now(),
    };

    this.state.sessions.push(fullSession);
    this.updateActiveSessionCount();

    this.emit({
      type: 'session_start',
      timestamp: Date.now(),
      data: fullSession,
    });

    return fullSession;
  }

  /**
   * Update a session
   */
  updateSession(
    id: string,
    updates: Partial<BridgeSession>
  ): BridgeSession | undefined {
    const index = this.state.sessions.findIndex((s) => s.id === id);
    if (index === -1) return undefined;

    this.state.sessions[index] = {
      ...this.state.sessions[index]!,
      ...updates,
    };

    return this.state.sessions[index];
  }

  /**
   * Complete a session
   */
  completeSession(
    id: string,
    status: SessionDoneStatus
  ): BridgeSession | undefined {
    const session = this.updateSession(id, {
      status,
      endTime: Date.now(),
    });

    if (session) {
      this.updateActiveSessionCount();
      this.emit({
        type: 'session_end',
        timestamp: Date.now(),
        data: session,
      });
    }

    return session;
  }

  /**
   * Kill a session (mark as interrupted)
   */
  killSession(id: string): BridgeSession | undefined {
    return this.completeSession(id, 'interrupted');
  }

  /**
   * Add activity to a session
   */
  addSessionActivity(
    id: string,
    activity: Omit<SessionActivity, 'timestamp'>
  ): boolean {
    const session = this.getSession(id);
    if (!session || session.status !== 'active') return false;

    const fullActivity: SessionActivity = {
      ...activity,
      timestamp: Date.now(),
    };

    session.activities.push(fullActivity);
    session.currentActivity = fullActivity;

    // Keep only last 10 activities
    if (session.activities.length > 10) {
      session.activities.shift();
    }

    this.emit({
      type: 'session_activity',
      timestamp: Date.now(),
      data: { sessionId: id, activity: fullActivity },
    });

    return true;
  }

  /**
   * Remove a session
   */
  removeSession(id: string): boolean {
    const index = this.state.sessions.findIndex((s) => s.id === id);
    if (index === -1) return false;

    this.state.sessions.splice(index, 1);
    this.updateActiveSessionCount();
    return true;
  }

  /**
   * Clean up old completed sessions
   */
  cleanupOldSessions(maxAgeMs: number = 60 * 60 * 1000): number {
    const cutoff = Date.now() - maxAgeMs;
    const originalLength = this.state.sessions.length;

    this.state.sessions = this.state.sessions.filter((s) => {
      // Keep active sessions
      if (s.status === 'active') return true;
      // Keep recent completed sessions
      if (s.endTime && s.endTime > cutoff) return true;
      return false;
    });

    const removed = originalLength - this.state.sessions.length;
    if (removed > 0) {
      this.updateActiveSessionCount();
    }
    return removed;
  }

  /**
   * Start automatic cleanup of old sessions
   */
  startCleanupInterval(intervalMs: number = 5 * 60 * 1000): void {
    this.stopCleanupInterval();
    this.sessionCleanupInterval = setInterval(() => {
      this.cleanupOldSessions();
    }, intervalMs);
  }

  /**
   * Stop automatic cleanup
   */
  stopCleanupInterval(): void {
    if (this.sessionCleanupInterval) {
      clearInterval(this.sessionCleanupInterval);
      this.sessionCleanupInterval = undefined;
    }
  }

  /**
   * Get expired sessions (exceeded timeout)
   */
  getExpiredSessions(): BridgeSession[] {
    const timeout = this.state.config.sessionTimeoutMs ?? DEFAULT_SESSION_TIMEOUT_MS;
    const cutoff = Date.now() - timeout;

    return this.state.sessions.filter(
      (s) => s.status === 'active' && s.startTime < cutoff
    );
  }

  /**
   * Check if bridge can accept more sessions
   */
  canAcceptSessions(): boolean {
    return this.state.status.activeSessions < this.state.status.maxSessions;
  }

  /**
   * Get full bridge state
   */
  getFullState(): BridgeStateFull {
    return {
      status: { ...this.state.status },
      sessions: [...this.state.sessions],
      config: { ...this.state.config },
    };
  }

  /**
   * Subscribe to bridge events
   */
  subscribe(listener: BridgeEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Emit an event to all listeners
   */
  private emit(event: BridgeEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        // Ignore listener errors
      }
    }
  }

  /**
   * Update active session count
   */
  private updateActiveSessionCount(): void {
    this.state.status.activeSessions = this.state.sessions.filter(
      (s) => s.status === 'active'
    ).length;
  }

  /**
   * Dispose of the state manager
   */
  dispose(): void {
    this.stopCleanupInterval();
    this.listeners.clear();
  }
}
