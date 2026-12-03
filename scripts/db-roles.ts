import 'dotenv/config';
import { Client } from 'pg';

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const roles = await client.query(`
    select rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole
      from pg_roles
     where rolname in ('postgres', 'anon', 'authenticated', 'service_role')
     order by rolname
  `);
  console.log(roles.rows);
  const grants = await client.query(`
    select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
      from information_schema.role_table_grants
     where table_schema = 'public' and grantee in ('anon', 'authenticated')
     group by table_name, grantee
     order by table_name, grantee
  `);
  console.log(grants.rows);
} finally {
  await client.end();
}
