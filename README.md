# Swipe Secret Santa

A company Secret Santa with a playable winter village. Brush snow off the roof, build a snowman, decorate the tree, and watch Santa drop a gift. The exchange uses Google sign-in, anonymous gift clues until reveal, and a draw that pairs participants across teams.

## Run locally

```sh
npm ci
npm run build
npx --yes serve dist
```

The winter village runs without any backend setup. The gift exchange needs your own Supabase project:

1. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SANTA_COMPANY_DOMAIN` in the build environment. Never put a service-role key in the frontend.
2. Replace `company.example.com` in the SQL files with your Google Workspace domain (including the escaped company[.]example[.]com patterns in SQL). In `supabase/organizer_account.sql`, `supabase/revealed_assignments.sql`, `supabase/cross_team_draw.sql`, and `supabase/team_management.sql`, replace the example organizer email with the verified Google address of your organizer.
3. Apply the SQL files in this order: `install.sql`, `organizer_account.sql`, `revealed_assignments.sql`, `cross_team_draw.sql`, `team_management.sql`, `admin_gift_cards.sql`, `interest_limit.sql`, `profile_edit_policy.sql`.
4. Enable the Google provider in Supabase Auth, and add your site's exact root URL to the allowed redirect URLs. Then rebuild with `npm run build` and serve or deploy `dist/`.

## Deploy on Vercel

Import this GitHub repository into Vercel. The repository config uses `npm run build` and serves `dist/`. Set the three build variables above for Production, and add the exact Vercel production URL with a trailing slash to the Supabase Auth redirect allowlist. If reusing the original, already configured Supabase project, do **not** rerun the setup SQL or change its Site URL.

No live deployment settings, privileged keys, or participant data are included.

Organizers can add and rename teams before lock, and delete teams that have no signups.

The organizer’s Teammates tab lists saved gift cards and participants who signed in to Secret Santa but have not saved a card. This does not import users from other apps sharing the same Supabase project.

Organizers can set a maximum number of unique interests in Settings. A blank value keeps the exchange uncapped.

Organizers can turn off editing after the first gift-card save in Settings. Existing cards are not changed or removed.

## Tests

```sh
node supabase/test.mjs
```

The tests use an isolated local database with dummy identities. Run them on the unmodified example configuration.
