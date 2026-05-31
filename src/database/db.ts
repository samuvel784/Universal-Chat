import Dexie, { type Table } from 'dexie';
import type { Message } from '../types';

class MyDatabase extends Dexie {
  messages!: Table<Message>;

  constructor() {
    super('ChatAppDatabase');
    this.version(1).stores({
      messages: 'id, senderId, createdAt'
    });
  }

  private pruneInProgress = false;

  async pruneMessages(limit: number = 1000): Promise<void> {
    if (this.pruneInProgress) return;
    this.pruneInProgress = true;
    try {
      const count = await this.messages.count();
      if (count > limit) {
        const messagesToPrune = await this.messages
          .orderBy('createdAt')
          .limit(count - limit)
          .toArray();
        if (messagesToPrune.length > 0) {
          await this.messages.bulkDelete(messagesToPrune.map(m => m.id));
        }
      }
    } finally {
      this.pruneInProgress = false;
    }
  }

  async purgeOlderThan(days: number): Promise<void> {
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    const deleted = await this.messages
      .where('createdAt')
      .below(cutoff)
      .delete();
    if (deleted > 0) {
      console.log(`IndexedDB: purged ${deleted} messages older than ${days} days`);
    }
  }
}

let dbInstance: MyDatabase | null = null;

function getDb(): MyDatabase {
  if (!dbInstance) {
    dbInstance = new MyDatabase();
  }
  return dbInstance;
}

export const db = new Proxy<MyDatabase>({} as MyDatabase, {
  get(_target, prop: string | symbol) {
    const instance = getDb();
    const value = (instance as unknown as Record<string, unknown>)[prop as string];
    if (typeof value === 'function') {
      return value.bind(instance);
    }
    return value;
  },
});
