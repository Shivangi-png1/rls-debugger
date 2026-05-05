# RLS Debugger

A Supabase Row Level Security policy debugger powered by Claude AI.

**Live:** https://rls-debugger.vercel.app

## Setup

1. Set your Anthropic API key:
   ```bash
   # Vercel
   vercel env add ANTHROPIC_API_KEY
   ```

2. Run locally:
   ```bash
   npx vercel dev
   ```

3. Deploy:
   ```bash
   vercel --prod
   ```

## Usage

Paste your RLS policy and a failing query, select the Postgres role, and click **Debug with AI**. Claude returns a plain-English explanation, root cause, corrected policy, change diff, and suggested test queries.

## API

`POST /api/debug` — `{ policy, query, role, context? }` → `{ explanation, root_cause, fixed_policy, changes[], tests[], confidence }`
