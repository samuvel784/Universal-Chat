import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;

async function main() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 30000,
  });

  const client = await pool.connect();
  try {
    console.log('Running migration...');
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

      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'avatar_color') THEN
          ALTER TABLE users ADD COLUMN avatar_color VARCHAR(10) DEFAULT '#6366F1';
        END IF;
      END $$;

      CREATE SEQUENCE IF NOT EXISTS users_unique_id_seq START 0 MINVALUE 0;

      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'unique_id') THEN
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

      CREATE TABLE IF NOT EXISTS message_reports (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
        reason TEXT DEFAULT '',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(reporter_id, message_id)
      );

      CREATE TABLE IF NOT EXISTS notification_states (
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        from_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        unread_count INTEGER DEFAULT 0,
        last_message_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        PRIMARY KEY (user_id, from_user_id)
      );

      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'messages' AND column_name = 'conversation_id') THEN
          ALTER TABLE messages ADD COLUMN conversation_id TEXT;
        END IF;
      END $$;

      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'custom_status') THEN
          ALTER TABLE users ADD COLUMN custom_status VARCHAR(80) DEFAULT '';
        END IF;
      END $$;
    `);
    console.log('Migration SQL executed successfully');

    const tables = ['users', 'messages', 'friends', 'friend_requests', 'notification_states', 'message_reactions', 'message_reports'];
    for (const table of tables) {
      const { rows } = await client.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = $1`, [table]
      );
      console.log(`  ${table}: ${rows.length} columns (${rows.map(r => r.column_name).join(', ')})`);
    }
    console.log('Schema validation complete');
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
