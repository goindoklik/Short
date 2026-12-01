# Kubang Short — YouTube Content Studio

Mobile-first workspace for the Kubang Kata production workflow.

## Stack
- Next.js App Router 15 with static export for Cloudflare Pages
- Supabase Auth, Postgres, Row Level Security, and private Storage buckets
- Cloudflare Pages Functions for AI, YouTube OAuth/upload/Analytics, and server-side integrations
- FFmpeg WASM for browser-side MP4 rendering

## Production
- Cloudflare Pages project: `kubangshort`
- Production URL: https://kubangshort.pages.dev
- Production branch: `main`
- Build command: `npx next build`
- Output directory: `out`

## Local development
```bash
npm install
cp .env.example .env.local
npm run dev
```

Set the Supabase URL and anon/publishable key in `.env.local` for client-side Auth and Storage access.

## Cloudflare Pages environment variables

Configure server-side values as Cloudflare Pages environment variables/secrets. Never put secret keys in `.env.example` or client-side variables.

- Supabase: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- Owner-only Kubang AI tools: `KUBANG_USER_ID`, `KUBANG_CHAT_TOKEN`
- OpenAI: `OPENAI_API_KEY`
- YouTube OAuth: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- Optional OAuth callback override: `GOOGLE_REDIRECT_URI`
- AI Era integration: `AI_ERA_API_KEY`

The `KUBANG_USER_ID` value must be the Supabase Auth user ID of the account that owns the Kubang Short workspace. The service-role key must remain server-side.

## Supabase setup
1. Review and apply `supabase/schema.sql` in the Supabase SQL Editor for a fresh setup.
2. For an existing database, apply the relevant SQL files in `supabase/migrations/` in order.
3. Keep the private Storage buckets and owner-folder policies in place. User-owned files are stored under each authenticated user's ID.
4. Do not expose `SUPABASE_SERVICE_ROLE_KEY` or YouTube refresh tokens to the browser.

## Main workflows
- Bank Short: generate seven quote drafts per category, edit metadata, and attach background video and music.
- Production: render ready Bank Short items sequentially in the browser and save MP4 files to Video Shorts.
- Editor: import source material from Bank Short or render a video from manually supplied text, background, and music.
- Video Shorts: manage metadata, thumbnails, schedules, and YouTube uploads.
- YouTube Analytics: read channel performance after the channel has authorized the Analytics scope.

## Build
```bash
npm run build
```

There is no repository GitHub Actions build workflow configured at present. Confirm the Cloudflare Pages deployment status after changes are pushed to `main`.
