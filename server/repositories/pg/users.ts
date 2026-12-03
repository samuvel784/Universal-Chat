import type { AccountRecord, PublicUser, UserRepository } from '../types.js';
import { escapeLike, iso, type Db } from './helpers.js';

type UserRow = { id: string; display_name: string; avatar_url: string | null; unique_id: number | null; email?: string; created_at?: Date; status?: string };

const toPublic = (r: UserRow): PublicUser => ({ id: r.id, displayName: r.display_name, avatarUrl: r.avatar_url ?? '', uniqueId: r.unique_id });
const toAccount = (r: UserRow): AccountRecord => ({ ...toPublic(r), email: r.email ?? '', createdAt: r.created_at ? iso(r.created_at) : '', status: r.status ?? 'offline' });

export class PgUserRepository implements UserRepository {
  constructor(private readonly pool: Db) {}

  async findPublic(id: string): Promise<PublicUser | null> {
    const { rows } = await this.pool.query<UserRow>('SELECT id, display_name, avatar_url, unique_id FROM users WHERE id = $1', [id]);
    return rows[0] ? toPublic(rows[0]) : null;
  }

  async findAccount(id: string): Promise<AccountRecord | null> {
    const { rows } = await this.pool.query<UserRow>('SELECT id, email, display_name, avatar_url, unique_id, created_at, status FROM users WHERE id = $1', [id]);
    return rows[0] ? toAccount(rows[0]) : null;
  }

  async countAll(): Promise<number> {
    const { rows } = await this.pool.query<{ n: string }>('SELECT COUNT(*) AS n FROM users');
    return Number(rows[0].n);
  }

  async searchAccounts(query: string, limit: number): Promise<AccountRecord[]> {
    const idMatch = query.match(/^#?(\d{1,9})$/);
    const like = `%${escapeLike(query)}%`;
    const { rows } = await this.pool.query<UserRow>(
      `SELECT id, email, display_name, avatar_url, unique_id, created_at, status
         FROM users
        WHERE display_name ILIKE $1 ESCAPE '\\' OR email ILIKE $1 ESCAPE '\\' OR ($2::int IS NOT NULL AND unique_id = $2::int)
        ORDER BY display_name ASC
        LIMIT $3`,
      [like, idMatch ? Number(idMatch[1]) : null, limit],
    );
    return rows.map(toAccount);
  }
}
