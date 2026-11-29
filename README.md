# Short — YouTube Shorts Manager

Mobile-first workspace to manage multiple YouTube channels and the Short-form production workflow.

## Stack
- Next.js App Router (static export)
- Supabase (Auth, Postgres, Storage planned)
- Cloudflare Pages

## Build
```bash
npm install
npm run build
```
Cloudflare Pages: build command `npx next build`, output directory `out`.

## Supabase
1. Copy `.env.example` to `.env.local` and set the project URL and publishable/anon key.
2. Run `supabase/schema.sql` in SQL Editor after reviewing it.

This starter dashboard currently uses sample data. Database connection and authentication are the next integration step.
