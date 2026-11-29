# Connecting to Supabase

Next.js uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in
`.env.local`. Versioned SQL migrations define row-level security and grants.
For setup or an existing database upgrade, follow the
[database setup instructions](README.md#2-configurar-supabase).

For direct SQL access, use the connection string from the project's **Connect**
dialog with a PostgreSQL client. The application uses the Supabase API.
