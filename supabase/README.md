# Setu Supabase

Supabase may provide authentication, PostgreSQL hosting, Row Level Security and object storage.

## Responsibilities
- Supabase project configuration.
- Auth integration settings and templates where required.
- Platform-specific migrations only if selected as the canonical migration mechanism.
- Storage bucket policies and access controls.
- RLS policies and automated policy tests.
- Local development configuration.

## Security rules
- Never commit service-role keys or project secrets.
- Do not expose privileged credentials to the browser.
- Storage objects containing family recordings or documents must be private by default.
- Signed access must be short-lived and issued only after authorisation.
- Test that one family cannot read another family's records or files.

The system architecture must identify one canonical migration workflow between `database/migrations` and `supabase/migrations` before schema implementation begins.
