# Setu RLS Access Matrix

**Branch:** `nikhil/database`  
**Default posture:** Deny by default on all 36 `public` tables and all 4 private Storage buckets (`setu-memories`, `setu-voice`, `setu-documents`, `setu-storyworld`).

| Resource | Owner | Family Admin | Adult / Guardian / Caregiver | Child | Revoked / Other Family |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `profiles` | R/W self | R shared (if `family`) | R shared (if `family`) | R shared (if `family`) | Denied |
| `user_preferences` | R/W | Denied | Denied | Denied | Denied |
| `consent_records` (unlocked) | R/W | Denied | Denied | Denied | Denied |
| `consent_records` (`whatsapp`, `voice_calling`, `voice_cloning`) | R only | Denied | Denied | Denied | Denied |
| `families` | R/W (if admin) | R/W | R | R | Denied |
| `family_memberships` | R / self-delete | R/W/D | R | R | Denied |
| `family_invitations` | Admin only | R/W (no anon) | Denied | Denied | Denied |
| `memories` (`family`) | R/W/D | R/W/D | R (I own) | R (I own) | Denied |
| `memories` (`private`) | R/W/D | Denied | Denied | Denied | Denied |
| `stories` (`family`, consent=true) | R/W/D | R/W/D | R | R | Denied |
| `documents` (`private`) | R/W/D | Denied | Denied | Denied | Denied |
| `documents` (`family`) | R/W/D | R | R | Denied | Denied |
| `safety_analyses` | R/I/D | Only if shared | Only if shared | Denied | Denied |
| `commitments` (`family`) | R/W/D | R/W/D | R (W caregiver/guardian) | R (I own) | Denied |
| `family_events` (`family`) | R/W/D | R/W/D | R/I | R (no create) | Denied |
| `audit_events` | R own | R family | Denied | Denied | Denied |
| `storage.objects` (`setu-documents`) | R/I/D own path | Denied | Denied | Denied | Denied |
| `storage.objects` (`memories`/`voice`/`storyworld`) | R/I/D own path | R family path | R family path | R family path | Denied |

## Verification

Run `supabase/tests/rls_isolation_test.sql` against a PostgreSQL 18 / Supabase instance after applying migrations `000001` and `000002`.
