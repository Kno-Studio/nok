# Nok design references

The rules below describe the app as it is. `screens/` holds the first HTML mockups, kept for reference: the app has moved on from them, so don't copy from them.

Design canvas: https://claude.ai/artifact/GX3VtTAT8pAXtxpX4bChmS

## Screens
| File | What it shows | Phase |
| --- | --- | --- |
| screens/Setup.html | First launch: agent detection, import history | V0 |
| screens/FirstRun.html | Empty space, chat box dead centre, profile swipe sidebar | V0 |
| screens/Workbench.html | Thread running, flat tool rows, inline approval, workbench diff | V0 |
| screens/UsageLimit.html | Limit reached notice, all sidebar thread states | V0 |
| screens/CommandPalette.html | ⌘K palette over first run | V1 |
| screens/Settings.html | Settings > Agents, default mode | V1 |

## Rules
- Greys first. Ink for emphasis, four text greys (`fg` to `fg-4`), lines only where a control needs an edge, and in the sidebar to join threads to their project and sub-threads to their thread.
- Colour only where it means something: green and red in diffs, red for failures, and the three tints under Tokens. No brand accent.
- Menus and popovers are glass: `glass` over a 16px blur, solid when the system asks for less transparency.
- No dividers and no outlined cards, except the `AskCard`. Separate with space. No bars down the left of a block either: notices are soft filled blocks with an icon (`NoticeRow`), and anything waiting on the user is an `AskCard`.
- A turn's steps fold into one `WorkRow` under the prompt: "Working 12s", then "Worked for 34s". Replies, plans, approvals and errors are never folded.
- Threads with more than one prompt get a `MessageDial` in the left gutter: a line per prompt, a preview on hover, and a click, drag or scroll to go there.
- Each of the user's messages has a row under it: when it was sent, then fork, rewind, edit and copy (`IconAction`). It stays in view on the latest message and shows on hover or focus on the others.
- Sidebar: plain background, no gradient wash and no film grain. One page per profile, swiped with two fingers (`SwipePages`), with dots at the bottom and the profile's name beside the window buttons. Each open space is a filled `SidebarGroup`. Busy threads of every profile are listed under “Working” at the bottom, the ones waiting for approval first.
- System UI font for text, Geist Mono for code, paths and numbers.
- The header row is the window's title bar (`app-drag`); on macOS the window buttons sit in it (`window-inset`). Only the two pane toggles are pinned to its ends.
- Side panes are `SidePane`: fixed pixel widths, one pane never resizes the other, and content doesn't reflow while a pane slides.
- Settings opens as a dialog over the current thread.
- Controls are 26px (`h-control`), rows 28px (`h-row`), the send button 34px, the header 44px.
- Keyboard first: every shortcut lives in `apps/web/src/shortcuts/registry.ts`; chips, the ⌘/ sheet and Settings read from it, so none can show a shortcut that doesn't work.
- Composer: a glass block over the thread, which scrolls under it and fades at both edges (`EdgeFade`). The text sits on top; attach and send sit on a row below it. Repo, model, mode and worktree chips sit under the block.
- Respect prefers-reduced-motion for every animation.

## Tokens (`@nok/tokens`)
Values live in TypeScript (`packages/tokens/src`) and `pnpm --filter @nok/tokens build:css` writes `css/tokens.css` (`--nok-*` variables) and `css/theme.css` (the Tailwind theme). A test fails if the CSS is stale, if any text colour misses WCAG AA on its surfaces, or if a colour name clashes with a text size.

- Surfaces: `canvas`, `raised`, `hover`, `selected`, `group` (with its own hover and selected), `inset`, `glass`. Lines: `line`, `line-strong`.
- Text: `fg`, `fg-2`, `fg-3`, `fg-4` (placeholder and disabled only). Emphasis: `ink` and `on-ink`.
- Diffs: `add-fg`, `add-bg`, `del-fg`, `del-bg`. Failure: `danger`. Behind dialogs: `scrim`.
- What the agent did: `tint-edit` (amber: changing files, and Full access), `tint-run` (violet: commands), `tint-look` (blue: reading, searching, the web). Only the icon and the `$` of a command are tinted; text stays grey. Limits turn `tint-edit` when 20% is left and `danger` at 5%.
- Type: `text-xs` 12, `text-sm` 13, `text-base` 14, `text-lg` 16, `text-xl` 20. Two weights: normal and semibold.
- Radius: `rounded-control` 6, `rounded-row` 8, `rounded-panel` 10.
- Tailwind's own palette, sizes and radii are reset, so only these names exist. `pnpm lint` also runs `scripts/check-styles.mjs`, which rejects raw colours, raw lengths and off-grid spacing.

## Components (`@nok/ui`)
shadcn primitives (added with the shadcn CLI, restyled with tokens) plus Nok's own: `NoticeRow`, `AskCard`, `MessageDial`, `DiffLines`, `CommandBlock`, `LineCounts`, `Meter`, `SettingGroup` and `SettingRow`, `Segmented`, `Switch`, `TabStrip`, `EdgeFade`, `SidebarRow`, `SidebarGroup`, `TreeRow`, `SidePane`, `SwipePages`, `PageDots`, `ImageThumb`, `ImagePreview`, `StatusMark`, `ToolRow`, `WorkRow`, `IconAction`, `EmptyState`, `Skeleton`. The app adds no new look of its own: a new look is a token or a component here.

## Logo
logo/nok-mark.svg (black) and logo/nok-mark-white.svg. The app icon is the white mark on a near-black rounded square: `apps/desktop/build/icon.svg`. After changing it, run `pnpm --filter @nok/desktop icon` and commit the files it writes.
