# Artist and gallery registry

- **Form:** `/apply` (English, Spanish, Kreyòl). Add `?src=tag` to track where people came from.
- **QR code:** `/apply/qr.png`, `/apply/qr.svg`. Printable sheet: `/apply/poster`. All accept `?src=tag`.
- **Data:** `registrants` (person or gallery, affiliations, causes) and `program_submissions` (one per call). Migration `004`, which needs `003`.
- **Privacy:** no public database access. The form writes through `/api/apply`; only people in `public.staff` can read rows.

## Go live
1. Apply migrations `003_shared_plans.sql` and `004_artist_registry.sql` to the Supabase project.
2. Set in Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EXPORT_TOKEN` (random, 24+ characters), `IP_HASH_SALT` (random). Optional: `NEXT_PUBLIC_SITE_URL` (default `https://artwalk.miami`).
3. Point `artwalk.miami` DNS at Vercel. The QR opens that address, so do not print it before this works.
4. Send one real test submission with a photo, from a phone.

## Live spreadsheet
1. Create a Google Sheet, then Extensions > Apps Script. Paste `docs/artist-sheet-sync.gs`.
2. Project Settings > Script Properties: `API_URL` = `https://artwalk.miami/api/admin/submissions`, `API_TOKEN` = the `ADMIN_EXPORT_TOKEN` value.
3. Reload the sheet, then ARtWalk > Turn on auto-sync, and approve.

New and changed entries appear within about 5 minutes. The database is the source of truth: columns A to V are overwritten, so review notes go to the right of column V. The sheet holds personal contact details; share it only with reviewers. Image links last 7 days and renew on each sync.

## Known limits
- Emails are not verified, so someone could update an entry by reusing its email. Confirm with selected artists directly.
- No confirmation email is sent yet.
- Spanish and Kreyòl text needs a native-speaker review.
- Materials carrying the DDA logo need DDA approval; the poster has no logo.
