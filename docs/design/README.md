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
- Colour only where it means something: green and red in diffs, for open and closed pull requests, and for lines in the commit graph (which uses the tints too), red for failures, and the three tints under Tokens. No brand accent, except in a theme that sets `action`: Dune’s solid buttons and switches are orange.
- Menus and popovers are glass: `glass` over a 16px blur, solid when the system asks for less transparency.
- No dividers and no outlined cards, except the `AskCard`. Separate with space. No bars down the left of a block either: notices are soft filled blocks with an icon (`NoticeRow`), and anything waiting on the user is an `AskCard`.
- A turn's steps fold into one `WorkRow` under the prompt: "Working 12s", then "Worked for 34s". Replies, plans, approvals and errors are never folded.
- Threads with more than one prompt get a `MessageDial` in the left gutter: a line per prompt, a preview on hover, and a click, drag or scroll to go there.
- Each of the user's messages has a row under it: when it was sent, then fork, rewind, edit and copy (`IconAction`). It stays in view on the latest message and shows on hover or focus on the others.
- Sidebar: plain background, no gradient wash and no film grain. One page per profile, swiped with two fingers (`SwipePages`: pages stay under the fingers, then spring to a page at the speed they were let go, and stretch past the ends), with dots at the bottom and the profile's name beside the window buttons. Each open space is a filled `SidebarGroup`. Busy threads of every profile are listed under “Working” at the bottom, the ones waiting for approval first.
- System UI font for text, Geist Mono for code, paths and numbers. Dune uses Geist Mono for everything.
- The header row is the window's title bar (`app-drag`); on macOS the window buttons sit in it (`window-inset`). Only the two pane toggles are pinned to its ends. The Nok mark sits beside the profile name, or at the start of the title bar while the sidebar is closed. When it gets narrow, the open thread’s title keeps its room longest.
- Panes: a layout (`lib/layout.ts`) is a tree of splits with the thread and the tool panes in it; `arrange` turns it into a box per pane, and `dock` moves things. One pane fills the room left, the thread unless another took the middle; the others keep their pixel sizes, and one never resizes another. Panes are placed side by side in the page (`Pane`, `PaneEdge`), never nested, so moving one keeps its terminal and scroll, and content doesn't reflow while a pane slides.
- Each tool (changes, files, open files, commits, pull requests, terminal, browser) lives in one pane, in every thread. Drag a tab to move a tool, or the grip to move a pane: to a side, an outer edge, onto a pane to join it, or onto the chat to take the middle. A preview shows where it lands. With no room side by side, panes float over the thread.
- Settings > Layout has a map to drag panes on, the built-in presets (`lib/layout-presets.ts`) and the user's own.
- Projects: a folder icon for one folder, stacked folders and a count for several. Manage projects lists those of every profile, with filters.
- Settings opens as a dialog over the current thread.
- Settings > Appearance: light or dark, a theme (Paper, the default, Flat, Gruvbox or Dune), tree lines and the profile swipe. A header can end up in either top corner of the window, or lower down: `useCorners` says which.
- A page in the Browser tab is a native view above everything the app draws. While a dialog, menu or toast is up, a picture takes its place (`useNativeView`).
- Controls are 26px (`h-control`), rows 28px (`h-row`), the send button 34px, the header 44px.
- Keyboard first: every shortcut lives in `apps/web/src/shortcuts/registry.ts`; chips, the ⌘/ sheet and Settings read from it, so none can show a shortcut that doesn't work. Each pane key has one job in every layout: ⌘B the sidebar and only that, ⌘L the work panes, ⌘J the terminal.
- Composer: a solid block over the thread, which scrolls under it and fades at both edges (`EdgeFade`). One row that grows with the text: attach, the text, send. Under it, as plain words with no icons: repo, model, mode, Plan and worktree, with what ↵ does at the end. The model picker holds a tab per agent, its models and the effort lever; looking at another agent changes nothing until a model is picked, and it stays open after a pick. While an approval waits, the composer’s text answers it.
- Welcome: five pages (agents, theme, layout, permissions, recent sessions) that stand alone with no panes, as one block in the middle of the window: text on the left, then dots on the left and Back and Continue on the right. Settings > General shows it again. It uses the same `ThemeSettings` and `PresetPicker` as Settings.
- A command Nok suggests (`CopyCommand`) has a play button, which runs it in a terminal in a dialog (`CommandRunDialog`), and a copy button. Nothing runs until it’s pressed.
- Starting a thread: the input box sits in the exact middle of the pane, the heading above it and recent sessions below (`StartLayout`).
- Opening and closing slides (`Reveal`), and so do workbench tabs. Only what was toggled moves; nothing slides when a view first appears.
- Anything still loading is a skeleton in the shape and size of what replaces it (`Loading` around `Skeleton`, `SkeletonRows`, `SkeletonLines`), never “Loading…” text or a spinner.
- Respect prefers-reduced-motion for every animation.

## Tokens (`@nok/tokens`)
- Themes: a theme is a short recipe in `themes.ts` with a light and a dark side; `mix` in `palette.ts` works out every colour from it, and tests check contrast in all of them. `data-palette` on `<html>` picks one. To add one, add a recipe and its name in `AppearanceSettings`. `flat` themes use one surface with lines between the panes, so fill a block in the thread with `block`, not `raised`. A theme can also change the interface font and corners (`shapes` in `themes.ts`).
Values live in TypeScript (`packages/tokens/src`) and `pnpm --filter @nok/tokens build:css` writes `css/tokens.css` (`--nok-*` variables) and `css/theme.css` (the Tailwind theme). A test fails if the CSS is stale, if any text colour misses WCAG AA on its surfaces, or if a colour name clashes with a text size.

- Surfaces: `canvas`, `raised`, `hover`, `selected`, `group` (with its own hover and selected), `inset`, `glass`. Lines: `line`, `line-strong`.
- Text: `fg`, `fg-2`, `fg-3`, `fg-4` (placeholder and disabled only). Emphasis: `ink` and `on-ink`. Solid buttons and switches: `action` and `on-action`, the same as ink in most themes.
- Diffs: `add-fg`, `add-bg`, `del-fg`, `del-bg`. Failure: `danger`. Behind dialogs: `scrim`.
- What the agent did: `tint-edit` (amber: changing files, and Full access), `tint-run` (violet: commands, and merged pull requests), `tint-look` (blue: reading, searching, the web). Only the icon and the `$` of a command are tinted; text stays grey. Limits turn `tint-edit` when 20% is left and `danger` at 5%.
- The website (`apps/site`) has its own look, ink on paper, from `src/site.ts` and `css/site.css`. The app doesn't use it.
- Type: `text-xs` 12, `text-sm` 13, `text-base` 14, `text-lg` 16, `text-xl` 20. Two weights: normal and semibold.
- Radius: `rounded-control` 6, `rounded-row` 8, `rounded-panel` 10, `rounded-composer` 16 (the message box, so its 8px send button sits evenly inside). Dune has its own, tighter set.
- Tailwind's own palette, sizes and radii are reset, so only these names exist. `pnpm lint` also runs `scripts/check-styles.mjs`, which rejects raw colours, raw lengths and off-grid spacing.

## Components (`@nok/ui`)
shadcn primitives (added with the shadcn CLI, restyled with tokens) plus Nok's own: `NoticeRow`, `AskCard`, `MessageDial`, `DiffLines`, `CommandBlock`, `LineCounts`, `Meter`, `SettingGroup` and `SettingRow`, `Segmented`, `Switch`, `TabStrip`, `EdgeFade`, `SidebarRow`, `SidebarGroup`, `TreeRow`, `Pane`, `PaneEdge`, `DropPreview`, `LayoutMap`, `LayoutPicker`, `SwipePages`, `PageDots`, `ImageThumb`, `ImagePreview`, `StatusMark`, `ToolRow`, `WorkRow`, `IconAction`, `EmptyState`, `Skeleton`, `Reveal`. The app adds no new look of its own: a new look is a token or a component here.

## Logo
logo/nok-mark.svg (black) and logo/nok-mark-white.svg. The app icon is the white mark on a near-black rounded square: `apps/desktop/build/icon.svg`. After changing it, run `pnpm --filter @nok/desktop icon` and commit the files it writes.
