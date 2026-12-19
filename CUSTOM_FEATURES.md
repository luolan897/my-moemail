# Custom features (fork-only, not in upstream)

This fork adds these features on top of upstream
[beilunyang/moemail](https://github.com/beilunyang/moemail) without
changing any upstream behaviour. All original features stay as-is.

## 1. Verification-code extraction + one-tap copy

- `app/lib/custom/verification-code.ts` — extracts codes from the
  subject/body/HTML (keyword-adjacent, bracketed, own-line, spaced
  digits, alphanumeric). Ordinary mail without a code shows nothing.
- `app/components/custom/verification-code-banner.tsx` — big banner
  in the message detail view and a compact chip in the message list;
  click to copy.

## 2. Registered accounts in the backend

- `app/api/roles/registered-accounts/route.ts` — read-only list of
  registered users (username / email / name / role) with each
  account's mailboxes and expiry. Open to Emperor / Duke / Knight
  (anyone with `manage_email`); civilians get 403. Password hashes
  and tokens are never selected.
- `app/components/custom/registered-accounts-panel.tsx` — panel on
  the profile page with search and pagination. Upstream's
  Emperor-only role panel is untouched.
- Registration IP + time: upstream never stored either, so
  `app/lib/custom/registration-log.ts` keeps its own lazily-created
  `custom_user_registration` table (no upstream schema/migration
  changes). New credential registrations and OAuth sign-ups record
  the client IP (`cf-connecting-ip`) and time; the panel shows them.
  Older accounts show an estimated time (first role assignment,
  else earliest mailbox) and IP as unrecorded.

## 3. Role permissions panel

- `app/components/custom/role-permissions-panel.tsx` — profile-page
  panel spelling out what Emperor / Duke / Knight / Civilian can do,
  derived from the real `ROLE_PERMISSIONS` map and default daily
  send limits, highlighting the viewer's own role.

## 4. Renew an email address

- `app/api/emails/[id]/renew/route.ts` — `POST { durationMs }` with
  one of the existing expiry options (1h / 24h / 3d) or `0` for
  permanent. Extends from `max(now, current expiry)`, so renewing
  early never loses time; an expired-but-not-cleaned address revives.
- `app/components/custom/renew-email-button.tsx` — dropdown button
  next to share/delete in the email list (hidden when permanent).

## Coexisting with upstream updates

Everything custom lives in new files. The only upstream files
touched are these, with insertions only (no deletions):

- `app/components/emails/message-view.tsx` — import + banner render
- `app/components/emails/message-list.tsx` — import + chip render
- `app/components/emails/email-list.tsx` — import + renew button
- `app/components/profile/profile-card.tsx` — import + panel render
- `app/api/auth/register/route.ts` — import + record registration
- `app/lib/auth.ts` — imports + `createUser` event recording OAuth
  registrations

The two new API routes sit under `/api/emails/` and `/api/roles/` so
the existing middleware matcher and permission checks cover them —
no middleware changes, no upstream schema changes (one custom
table created lazily at runtime), no new dependencies, no upstream i18n files touched (custom labels are
self-contained zh/en).

To sync upstream: merge `beilunyang/moemail` master into this fork's
master as usual. Conflicts, if any, can only be in the hook
points above; keep both sides (upstream change + the custom
import/render lines).

### 6. Emperor-editable role permissions

- `app/lib/custom/role-permissions.ts` + `app/api/roles/permissions/route.ts`:
  the Emperor can edit what duke/knight/civilian may do from the
  "各等级功能" panel (checkboxes + save + reset to defaults).
  Overrides are stored in the existing SITE_CONFIG KV under
  `CUSTOM_ROLE_PERMISSIONS`; roles without an override keep the
  upstream defaults. The Emperor always has every permission and
  cannot be edited (no lock-out). Only an Emperor session may PUT.
- `checkPermission` in `app/lib/auth.ts` now delegates to
  `hasEffectivePermission` (one-line change), so edits take effect
  server-side immediately. `app/hooks/use-role-permission.ts`
  fetches the effective map from `/api/roles/permissions` for UI
  gating, falling back to upstream defaults while loading.
- "View registered accounts" is its own permission
  (`view_registered_accounts`, in `role-permissions-client.ts`),
  separate from `manage_email`, so the two panel checkboxes toggle
  independently. Defaults: emperor/duke/knight. Overrides saved
  before this split (no `__v: 2` marker) are migrated on read:
  roles that had `manage_email` keep viewing registered accounts.
