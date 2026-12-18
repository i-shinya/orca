# Fork badge

The fork build is told apart from upstream Orca by a small dining-fork badge
(the other kind of "fork") on the app icon. The original artwork is unchanged;
only the built icons in `resources/build/` carry the badge. appId, app name
and data locations are untouched.

## Geometry

- Badge: amber disc (`#f59e0b`), white ring, white fork glyph tilted 18°.
- On the 1024px canvas: diameter 318px (~31%), center at (778, 778),
  bottom-right, straddling the icon's corner like a notification badge.
- At 48–64px the fork glyph reads clearly; at 32px it reads as a fork-like
  mark; at 16px only the amber dot survives — still enough to tell the fork
  build apart.

## In-app logo

The renderer shows the same badge on the in-app logo (titlebar, onboarding,
landing, settings icon) through the shared `OrcaLogo` component
(`src/renderer/src/components/icons/OrcaLogo.tsx`), which overlays
`fork-badge.svg` on `resources/logo.svg`. It is an overlay, not baked into the
SVG: call sites invert the white logo in light mode, and a baked-in badge
would be inverted along with it. If the badge artwork changes, the in-app
logo picks it up automatically; nothing to regenerate.

## Regenerating

The upstream source (`icon.icon`, Apple Icon Composer) cannot carry the
badge, and `generate.sh` rebuilds the built icons without it. After running
`generate.sh`, re-apply the badge:

```sh
python3 resources/icon-source/generate-fork-badge.py   # needs Pillow
```

The script re-renders `fork-badge.png` (vector source: `fork-badge.svg`),
composites it onto `resources/build/icon.png`, rebuilds `icon.ico` with the
repo's own Windows trim script, and repacks `icon.icns` from the composited
PNG. One difference from the macOS flow: repacked `.icns` small slots are not
safe-area-trimmed the way `generate.sh` trims them.
