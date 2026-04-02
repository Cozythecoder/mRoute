declare module "redis" {
  export function createClient(options?: { url?: string }): {
    connect(): Promise<void>;
    get(key: string): Promise<string | null>;
    set(key: string, value: string, options?: { PX?: number }): Promise<unknown>;
    quit(): Promise<unknown>;
    disconnect(): Promise<void>;
  };
}
