# Swipe Secret Santa

A company Secret Santa with a playable winter village. Brush snow off the roof, build a snowman, decorate the tree, and watch Santa drop a gift. The exchange uses Google sign-in, anonymous gift clues until reveal, and a draw that pairs participants across teams.

## Run locally

```sh
npm ci
npm run build
npx --yes serve dist
```

The winter village runs without any backend setup. The gift exchange needs your own Supabase project:

1. Set your Supabase project URL and **publishable** key in `src/config.js`. Never put a service-role key in the frontend.
2. Replace `company.example.com` in `src/app.js` and the SQL files with your Google Workspace domain (including the escaped company[.]example[.]com patterns in SQL). In `supabase/organizer_account.sql`, `supabase/revealed_assignments.sql`, and `supabase/cross_team_draw.sql`, replace the example organizer email with the verified Google address of your organizer.
3. Apply the SQL files in this order: `install.sql`, `organizer_account.sql`, `revealed_assignments.sql`, `cross_team_draw.sql`.
4. Enable the Google provider in Supabase Auth, and add your site's exact root URL to the allowed redirect URLs. Then rebuild with `npm run build` and serve or deploy `dist/`.

No live deployment settings, privileged keys, or participant data are included.

## Tests

```sh
node supabase/test.mjs
```

The tests use an isolated local database with dummy identities. Run them on the unmodified example configuration.
