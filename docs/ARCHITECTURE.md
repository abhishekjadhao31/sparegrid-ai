# Architecture

One Next.js App Router deployment serves /, /factory and /supplier. Server components render the public shells. Client components isolate React Hook Form, Zod validation and Recharts. Tailwind and a locally maintained shadcn/ui Button share navy, teal and amber styling.

lib/demo.ts holds explicitly labeled demo records. Search uses case-insensitive substrings over part numbers and names in preset distance order. Distances are fictional. Industrial compatibility requires engineering validation.

## Persistence boundary

lib/supabase.ts lazily configures a Supabase browser client with public configuration. The profiles migration ties PostgreSQL rows to Auth identities with owner-only read access. Organization type is descriptive. Public routes have no authorization boundary and never query profiles. Before introducing private routes add server session validation, trusted membership provisioning and policy tests. Keep privileged credentials out of the client.
