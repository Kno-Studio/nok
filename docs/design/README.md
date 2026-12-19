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
- Monochrome only. Ink #0A0A0A for emphasis; greys #52525B, #6B6B70, #76767C (lowest allowed for text); lines #E4E4E7.
- Red and green only in diffs (and red for a failed thread).
- No dividers and no outlined cards. Separate with space. Approvals and notices are flat rows with a 2px ink bar on the left.
- Sidebar: gradient #F2F2F3 → #FFFFFF across the first 640px, film grain (feTurbulence 0.85, opacity .34, multiply).
- System UI font for text, Geist Mono for code, paths and numbers.
- Small controls: buttons 26px tall, 12px text, radius 7. Main send button 34px.
- Keyboard first: show kbd chips (⌘K, ⌘J, ⌘B, ↵).
- Respect prefers-reduced-motion for every animation.

## Logo
logo/nok-mark.svg (black) and logo/nok-mark-white.svg. Use it at 16px in the sidebar.
