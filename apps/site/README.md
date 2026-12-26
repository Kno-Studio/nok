# Nok website

The public site: a home page, a download page, docs, the roadmap and a changelog. It's built with Astro into static files. The only JavaScript it sends draws the figures.

- **Run it:** `pnpm dev:site`, then open http://localhost:4321.
- **Build it:** `pnpm --filter @nok/site build` writes to `dist/`.
- **Add a release:** add `src/content/changelog/<version>.md`. The newest version there is also what the Download button gets, so publish the GitHub release first.
- **Edit the docs:** each page is a file in `src/content/docs/`. `group` and `order` at the top set its place in the menu. The shortcuts table comes from the app's own list.
- **Edit the roadmap:** it's `ROADMAP.md` at the top of the repo.
- **Change the look:** colours and type sizes are in `packages/tokens/src/site.ts`. Run `pnpm --filter @nok/tokens build:css` after editing.
- **Change a drawing:** each one is a function in `src/figures/`, given a canvas, its size and the time.

## Deploy

On Vercel, set the root directory to `apps/site`. Set `SITE_URL` (such as `https://example.com`) once there's a domain; share links and the sitemap use it.

The Download button points at GitHub releases, which visitors can only open once the repo is public.
