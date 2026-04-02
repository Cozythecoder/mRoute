/**
 * Event Emitter - Simple event emitter for Flow Nexus
 */

export type EventHandler = (...args: unknown[]) => void;

export class EventEmitter {
  private events: Map<string, EventHandler[]> = new Map();

  on(event: string, handler: EventHandler): void {
    const handlers = this.events.get(event) || [];
    handlers.push(handler);
    this.events.set(event, handlers);
  }

  off(event: string, handler: EventHandler): void {
    const handlers = this.events.get(event) || [];
    const index = handlers.indexOf(handler);
    if (index > -1) {
      handlers.splice(index, 1);
      this.events.set(event, handlers);
    }
  }

  emit(event: string, ...args: unknown[]): void {
    const handlers = this.events.get(event) || [];
    for (const handler of handlers) {
      try {
        handler(...args);
      } catch (error) {
        console.error(`Error in event handler for ${event}:`, error);
      }
    }

    // Also emit to wildcard listeners
    const wildcardHandlers = this.events.get("*") || [];
    for (const handler of wildcardHandlers) {
      try {
        handler(event, ...args);
      } catch (error) {
        console.error(`Error in wildcard event handler:`, error);
      }
    }
  }

  once(event: string, handler: EventHandler): void {
    const onceHandler = (...args: unknown[]) => {
      this.off(event, onceHandler);
      handler(...args);
    };
    this.on(event, onceHandler);
  }

  removeAllListeners(event?: string): void {
    if (event) {
      this.events.delete(event);
    } else {
      this.events.clear();
    }
  }
}
