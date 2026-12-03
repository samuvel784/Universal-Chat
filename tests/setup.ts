// Test-only environment. Real secrets are never read by tests.
process.env.NODE_ENV = 'test';
process.env.GOOGLE_CLIENT_ID ||= 'test-client-id.apps.googleusercontent.com';
process.env.JWT_SECRET ||= 'test-secret-not-for-production';
process.env.CORS_ORIGIN ||= 'http://localhost:5173';

/**
 * Node 26 defines an unavailable `localStorage` global, so Vitest's jsdom environment keeps
 * that broken global instead of installing jsdom's storage. Provide a small spec-compliant
 * in-memory Storage for the browser-storage tests.
 */
class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(String(key)) ?? null;
  }

  key(index: number): string | null {
    return Array.from(this.values.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(String(key));
  }

  setItem(key: string, value: string): void {
    this.values.set(String(key), String(value));
  }
}

if (typeof window !== 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: new MemoryStorage() });
}
