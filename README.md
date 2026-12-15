# Swipe Secret Santa

A company Secret Santa with a playable winter village. Brush snow off the roof, build a snowman, decorate the tree, and watch Santa drop a gift. The exchange uses Google sign-in, a draw that pairs participants across teams, and a server-timed reveal.

## Run locally

```sh
npm ci
npm run build
npx --yes serve dist
```

The winter village runs without any backend setup. The gift exchange needs your own Supabase project:

1. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SANTA_COMPANY_DOMAIN` in the build environment. Never put a service-role key in the frontend.
2. Replace `company.example.com` in the SQL files with your Google Workspace domain (including the escaped company[.]example[.]com patterns in SQL). In `supabase/organizer_account.sql`, `supabase/revealed_assignments.sql`, `supabase/cross_team_draw.sql`, and `supabase/team_management.sql`, replace the example organizer email with the verified Google address of your organizer.
3. Apply the SQL files in this order: `install.sql`, `organizer_account.sql`, `revealed_assignments.sql`, `cross_team_draw.sql`, `team_management.sql`, `admin_gift_cards.sql`, `interest_limit.sql`, `profile_edit_policy.sql`, `timed_reveal.sql`, `poetic_clues.sql`, `stored_poems.sql`, `organizer_named_poems.sql`, `plain_language_poems.sql`, `gift_summary.sql`, `pending_interests.sql`, `organizer_workflow.sql`, `locked_reveal_schedule.sql`, `reshuffle_and_pending_signins.sql`, `reshuffle_scoped_delete.sql`, `pause_assignment_changes.sql`.
4. Enable the Google provider in Supabase Auth, and add your site's exact root URL to the allowed redirect URLs. Then rebuild with `npm run build` and serve or deploy `dist/`.

## Deploy on Vercel

Import this GitHub repository into Vercel. The repository config uses `npm run build` and serves `dist/`. Set the three build variables above for Production, and add the exact Vercel production URL with a trailing slash to the Supabase Auth redirect allowlist. If reusing the original, already configured Supabase project, do **not** rerun the setup SQL or change its Site URL.

No live deployment settings, privileged keys, or participant data are included.

Organizers can add and rename teams before lock, and delete teams that have no signups.

The organizer’s Teammates tab lists saved gift cards and participants who signed in to Secret Santa but have not saved a card. This does not import users from other apps sharing the same Supabase project. **Export CSV** downloads the current filtered teammate list for Excel or another spreadsheet editor; it includes each teammate’s saved poem, but not matches or recipient data.

Organizers can set a maximum number of unique interests in Settings. A blank value keeps the exchange uncapped.

Organizers can turn off editing after the first gift-card save in Settings. Existing cards are not changed or removed.

Before drawing, save the **Recipient reveal date and time (IST)** in Organizer → Settings. Press **Assign gifts** in Overview to close signups and run the one-time randomized cross-team draw. The reveal time is locked after assignment. An existing draw without a reveal time can set it once. Already revealed events stay revealed.

Participants use **My Mystery Match** on the homepage. Before the scheduled time the server returns only a short, anonymous verse. It withholds raw answers, identity fields, and organizer pairings. Each saved gift card has one stored poem generated from its interests and wish list, using plain category names rather than the raw answers. If there is no wish list, the poem suggests a gift inspired by their interests. Existing cards are backfilled. Organizer → Teammates shows the poem under the author’s gift card, including before reveal. Only organizers receive this author mapping. Organizer → Poems remains an unlabeled preview before reveal. Participant recipient names and assignment pairs are still withheld until reveal. A status request at or after that time unlocks the recipient automatically without a manual action or a cron job.

For an existing database at the profile-edit revision, apply `supabase/timed_reveal.sql`, then `supabase/poetic_clues.sql` `supabase/stored_poems.sql`, `supabase/organizer_named_poems.sql`, and `supabase/plain_language_poems.sql`, before releasing the matching frontend. These migrations do not change existing verified organizers or assignments.

## Tests

```sh
node supabase/test.mjs
```

The tests use an isolated local database with dummy identities. Run them on the unmodified example configuration.

Organizer → Settings → **What gifters see before reveal** selects Poem (default) or Gift summary. Gift summary returns only standardized interests and recognized gift items, with private account details and raw text still sealed. The switch does not affect saved letters, CSV poems, assignments, or the reveal date.

Organizer → Teammates → Pending → **Edit interests** saves a private suggestion for a teammate who has signed in but not submitted a card. The teammate can edit it before saving; draft-only teammates remain pending and are not added to the draw.

Once signups are locked, set **Show anonymous gift clues** and **Reveal recipient names** in Settings (IST). Organizers can view and swap two recipients in Assignments without breaking the cross-team rule; swaps lock at name reveal. Confirm and tell both gifters yourself if clues are already visible. Teammates → Edit details can update saved gift cards without changing assignments. Teams lock when the draw runs. Bulk edit gender is independent, organizer-only, and never changes the draw or the CSV export.

Assignments → **Reshuffle assignments** replaces the current draw before names are released, keeping the same reveal schedule. If clues are already visible, warn gifters before continuing. Before a draw or reshuffle, set a team for every pending sign-in in Teammates. Those teammates are included without needing to save clues.

When assignment changes are paused, organizers can still read the draw in Assignments. Swap and reshuffle require the private event flag `assignment_changes_enabled` to be enabled again by maintenance.
