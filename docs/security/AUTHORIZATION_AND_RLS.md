# Authorization & Row-Level Security (RLS)

Frontend visibility is **never** treated as authorization. All data access is enforced in PostgreSQL RLS (`supabase/migrations/`) and validated in FastAPI endpoints.

## Family Roles

Setu enforces role-aware access inside `family_memberships`:
- `admin` — manages family settings, invitations, member permissions, removals (protected by sole-admin guard trigger in migration `000004`).
- `adult`, `guardian`, `caregiver`, `trusted` — active adult family members (`is_adult_family_member()`).
- `child` — restricted access; cannot invite members, change roles, or read private adult items.
- Revoked/suspended memberships lose access immediately because every helper checks `status = 'active'`.

## Recursion-Safe RLS Helper Functions

Defined in `20261227000002_rls_and_storage_policies.sql` with `SECURITY DEFINER` pinned to `SET search_path = public, auth` (`EXECUTE` revoked from `PUBLIC`, granted only to `authenticated`):

| Function | Check |
| --- | --- |
| `public.is_family_member(p_family_id)` | Active membership in `p_family_id` for `auth.uid()` |
| `public.has_family_role(p_family_id, p_roles)` | Active membership with matching role |
| `public.is_family_admin(p_family_id)` | Active `admin` role |
| `public.is_adult_family_member(p_family_id)` | Active role in `admin/adult/guardian/caregiver/trusted` |

Migrations `000005` and `000006` eliminate cross-table RLS recursion on `conversations`/`conversation_members` and `safety_analyses`/`trusted_contact_shares`.

## Least-Privilege Hardening

- **Migration `000007` (Applied & Live-Verified):** Column-level `UPDATE` policy with both `USING` and `WITH CHECK` on `story_processing_jobs`, preventing cross-family edits or ownership/family reassignment.
- **Migration `000010` (Applied & Live-Verified):** Recipient-scoped invitation lookup/accept/decline RPCs matching the authenticated caller's email (`auth.jwt()`) — fixes invite acceptance without requiring a secret token URL.
- **Migrations `000008` & `000009` (Committed, NOT Yet Applied):** Revoke excess `REFERENCES`, `TRIGGER`, `TRUNCATE`, and PostgreSQL 17 `MAINTAIN` grants from `authenticated`. Pending separate owner approval before live execution.

## Automated RLS Verification (`supabase/tests/`)

Five SQL verification suites test cross-family isolation, sole-admin protection, conversation/safety policies, `story_processing_jobs` updates, recipient-scoped invitations, and privilege revocations.
