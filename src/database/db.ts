import Dexie, { type Table } from 'dexie';
import type { Message } from '../types';

export interface MetaRecord {
  key: string;
  value: string;
}

class MyDatabase extends Dexie {
  messages!: Table<Message>;
  /** Small bookkeeping rows (e.g. the last server reset version this cache was synchronised with). */
  meta!: Table<MetaRecord>;

  constructor() {
    super('ChatAppDatabase');
    this.version(1).stores({
      messages: 'id, senderId, createdAt'
    });
    // v2 only adds the `meta` table; the `messages` store and its data are untouched.
    this.version(2).stores({
      messages: 'id, senderId, createdAt',
      meta: 'key',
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
