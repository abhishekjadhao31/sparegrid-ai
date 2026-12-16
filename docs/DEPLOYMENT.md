# Local and Vercel setup

Use Node 24 and npm ci. Start development with npm run dev. Run the checks in AGENTS.md. Browser tests launch the production build on port 3100. Install the browser using npx playwright install --with-deps chromium.

Import the repository into Vercel with the Next.js preset and project root unchanged. Use npm run build. No environment variables are needed for the public demo. Check /, /factory and /supplier in preview before promoting. All demo data is explicitly labeled. Industrial compatibility requires engineering validation.

For future Auth integration, apply supabase/migrations/0001_profiles.sql once in a fresh Supabase SQL editor. Copy .env.example to .env.local and fill in the project URL and publishable key. Set equivalent Vercel environment variables and redeploy. Never use a secret or service role key here. Test anonymous denial and two-user isolation before connecting private data.
