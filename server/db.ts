import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;

/**
 * Vercel env values are often pasted with surrounding quotes or with the password wrapped in
 * square brackets, which breaks URL parsing (the bracket becomes part of the host and DNS fails
 * with ENOTFOUND). Normalising here keeps the deployed function robust without exposing secrets.
 */
function connectionString(): string | undefined {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) return undefined;
  let value = raw.replace(/^['"]|['"]$/g, '').trim();
  try {
    const url = new URL(value);
    const user = url.username;
    const password = url.password;
    if (user.includes('[') || user.includes(']') || password.includes('[') || password.includes(']')) {
      url.username = user.replace(/[[\]]/g, '');
      url.password = password.replace(/[[\]]/g, '');
      value = url.toString();
    }

    // Supabase's direct host (`db.<ref>.supabase.co`) is IPv6-only in many regions and
    // fails on Vercel with ENOTFOUND. Prefer the IPv4 pooler when the env still points
    // at the direct host. `SUPABASE_POOLER_HOST` overrides the region-specific default.
    const direct = /^db\.([a-z0-9]+)\.supabase\.co$/i.exec(url.hostname);
    if (direct) {
      const ref = direct[1];
      url.hostname = process.env.SUPABASE_POOLER_HOST || 'aws-1-ap-south-1.pooler.supabase.com';
      url.port = '6543';
      if (!url.username.includes('.')) url.username = `postgres.${ref}`;
      value = url.toString();
    }
    return value;
  } catch {
    return value;
  }
}

export function databaseHost(): string {
  const raw = connectionString();
  if (!raw) return 'unset';
  try {
    return new URL(raw).hostname || 'empty';
  } catch {
    return 'unparseable';
  }
}

const pool = new Pool({
  connectionString: connectionString(),
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Unexpected database pool error:', err);
});

const REQUIRED_COLUMNS = {
  users: ['id', 'google_id', 'email', 'display_name', 'avatar_url', 'avatar_color', 'bio', 'custom_status', 'status', 'unique_id', 'last_profile_edit', 'created_at'],
  messages: ['id', 'sender_id', 'text', 'reply_to_id', 'conversation_id', 'created_at', 'edited_at'],
  friends: ['user_id', 'friend_id', 'created_at'],
  friend_requests: ['id', 'from_user_id', 'to_user_id', 'status', 'created_at'],
  notification_states: ['user_id', 'from_user_id', 'unread_count', 'last_message_at'],
  message_reactions: ['id', 'message_id', 'user_id', 'emoji', 'created_at'],
};

export async function validateSchema(): Promise<Record<string, { exists: boolean; missing: string[] }>> {
  const result: Record<string, { exists: boolean; missing: string[] }> = {};
  const client = await pool.connect();
  try {
    for (const [table, columns] of Object.entries(REQUIRED_COLUMNS)) {
      const tableCheck = await client.query(
        `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = $1) as exists`,
        [table]
      );
      if (!tableCheck.rows[0].exists) {
        result[table] = { exists: false, missing: columns };
        continue;
      }
      const colCheck = await client.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = $1`,
        [table]
      );
      const existing = new Set(colCheck.rows.map(r => r.column_name));
      const missing = columns.filter(c => !existing.has(c));
      result[table] = { exists: true, missing };
    }
    return result;
  } finally {
    client.release();
  }
}

export async function migrate() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        google_id VARCHAR(255) UNIQUE NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        display_name VARCHAR(50) NOT NULL,
        avatar_url TEXT DEFAULT '',
        avatar_color VARCHAR(10) DEFAULT '#6366F1',
        bio TEXT DEFAULT '',
        status VARCHAR(20) DEFAULT 'offline',
        last_profile_edit TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'users' AND column_name = 'avatar_color'
        ) THEN
          ALTER TABLE users ADD COLUMN avatar_color VARCHAR(10) DEFAULT '#6366F1';
        END IF;
      END $$;

      CREATE SEQUENCE IF NOT EXISTS users_unique_id_seq START 1 MINVALUE 0;

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'users' AND column_name = 'unique_id'
        ) THEN
          ALTER TABLE users ADD COLUMN unique_id INTEGER UNIQUE DEFAULT nextval('users_unique_id_seq');
        END IF;
      END $$;

      CREATE TABLE IF NOT EXISTS friend_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        from_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        to_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(from_user_id, to_user_id)
      );

      CREATE TABLE IF NOT EXISTS friends (
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        friend_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        PRIMARY KEY (user_id, friend_id)
      );

      CREATE TABLE IF NOT EXISTS messages (
        id UUID PRIMARY KEY,
        sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        text TEXT NOT NULL,
        reply_to_id UUID REFERENCES messages(id) ON DELETE SET NULL,
        created_at BIGINT NOT NULL,
        edited_at BIGINT
      );

      CREATE TABLE IF NOT EXISTS message_reactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        emoji VARCHAR(100) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(message_id, user_id, emoji)
      );

      CREATE TABLE IF NOT EXISTS notification_states (
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        from_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        unread_count INTEGER DEFAULT 0,
        last_message_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        PRIMARY KEY (user_id, from_user_id)
      );

      CREATE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id);
      CREATE INDEX IF NOT EXISTS idx_users_display_name ON users(display_name);
      CREATE INDEX IF NOT EXISTS idx_users_unique_id ON users(unique_id);
      CREATE INDEX IF NOT EXISTS idx_friend_requests_to ON friend_requests(to_user_id, status);
      CREATE INDEX IF NOT EXISTS idx_friend_requests_from ON friend_requests(from_user_id, status);
      CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id);
      CREATE INDEX IF NOT EXISTS idx_reactions_message ON message_reactions(message_id);
      CREATE INDEX IF NOT EXISTS idx_reactions_user ON message_reactions(user_id);
      CREATE INDEX IF NOT EXISTS idx_messages_reply_to ON messages(reply_to_id);
      CREATE INDEX IF NOT EXISTS idx_notifications_user ON notification_states(user_id);

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'messages' AND column_name = 'conversation_id'
        ) THEN
          ALTER TABLE messages ADD COLUMN conversation_id TEXT;
          CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);
        END IF;
      END $$;

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'users' AND column_name = 'custom_status'
        ) THEN
          ALTER TABLE users ADD COLUMN custom_status VARCHAR(80) DEFAULT '';
        END IF;
      END $$;
    `);
    console.log('Migration complete');
  } finally {
    client.release();
  }
}

// Auto-run migration when executed directly
const isMain = process.argv[1] && (
  process.argv[1].replace(/\\/g, '/').includes('/server/db.ts') ||
  process.argv[1].replace(/\\/g, '/').includes('/server/db.js')
);
if (isMain) {
  migrate().then(() => {
    console.log('Migration completed successfully');
    process.exit(0);
  }).catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}

export default pool;
