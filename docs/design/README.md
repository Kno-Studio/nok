# Nok design references

Static HTML mockups exported from the design canvas. They are the visual spec for the web UI.
Rebuild them with the real stack (React + shadcn on Base UI + Tailwind v4). Don't copy the inline styles as they are.

Live canvas (newest version): https://claude.ai/artifact/GX3VtTAT8pAXtxpX4bChmS

## Screens
| File | What it shows | Phase |
| --- | --- | --- |
| screens/Setup.html | First launch: agent detection, import history | V0 |
| screens/FirstRun.html | Empty space, chat box dead centre, profile swipe sidebar | V0 |
| screens/Workbench.html | Thread running, flat tool rows, inline approval, workbench diff | V0 |
| screens/UsageLimit.html | Limit reached notice, all sidebar thread states | V0 |
| screens/CommandPalette.html | ⌘K palette over first run | V1 |
| screens/Settings.html | Settings > Agents, default mode | V1 |

## Rules taken from the designs
- Monochrome only. Ink for emphasis, four text greys (`fg` to `fg-4`), lines only where a control needs an edge.
- Red and green only in diffs (and red for a failed thread).
- Menus and popovers are glass: `glass` over a 16px blur, solid when the system asks for less transparency.
- No dividers and no outlined cards. Separate with space. Approvals and notices are flat rows with a 2px ink bar on the left (`NoticeRow`).
- Sidebar: plain background, no gradient wash and no film grain. One page per profile, swiped with two fingers (`SwipePages`), with dots at the bottom and the profile's name beside the window buttons. Each open space is a filled `SidebarGroup`.
- System UI font for text, Geist Mono for code, paths and numbers.
- The header row is the window's title bar (`app-drag`); on macOS the window buttons sit in it (`window-inset`). Only the two pane toggles are pinned to its ends.
- Side panes are `SidePane`: fixed pixel widths, one pane never resizes the other, and content doesn't reflow while a pane slides.
- Settings opens as a dialog over the current thread.
- Controls are 26px (`h-control`), rows 28px (`h-row`), the send button 34px, the header 44px.
- Keyboard first: every shortcut lives in `apps/web/src/shortcuts/registry.ts`; chips, the ⌘/ sheet and Settings read from it, so none can show a shortcut that doesn't work.
- Composer: the text sits on top; attach and send sit on a row below it. Repo, model, mode and worktree chips sit under the block.
- Respect prefers-reduced-motion for every animation.

## Tokens (`@nok/tokens`)
Values live in TypeScript (`packages/tokens/src`) and `pnpm --filter @nok/tokens build:css` writes `css/tokens.css` (`--nok-*` variables) and `css/theme.css` (the Tailwind theme). A test fails if the CSS is stale, if any text colour misses WCAG AA on its surfaces, or if a colour name clashes with a text size.

- Surfaces: `canvas`, `raised`, `hover`, `selected`, `group` (with its own hover and selected), `inset`, `glass`. Lines: `line`, `line-strong`.
- Text: `fg`, `fg-2`, `fg-3`, `fg-4` (placeholder and disabled only). Emphasis: `ink` and `on-ink`.
- Diffs: `add-fg`, `add-bg`, `del-fg`, `del-bg`. Failure: `danger`. Behind dialogs: `scrim`.
- Type: `text-xs` 12, `text-sm` 13, `text-base` 14, `text-lg` 16, `text-xl` 20. Two weights: normal and semibold.
- Radius: `rounded-control` 6, `rounded-row` 8, `rounded-panel` 10.
- Tailwind's own palette, sizes and radii are reset, so only these names exist. `pnpm lint` also runs `scripts/check-styles.mjs`, which rejects raw colours, raw lengths and off-grid spacing.

## Components (`@nok/ui`)
shadcn primitives (added with the shadcn CLI, restyled with tokens) plus Nok's own: `NoticeRow`, `SidebarRow`, `SidebarGroup`, `SidePane`, `SwipePages`, `PageDots`, `StatusMark`, `ToolRow`, `EmptyState`, `Skeleton`. The app adds no new look of its own: a new look is a token or a component here.

## Logo
logo/nok-mark.svg (black) and logo/nok-mark-white.svg.
