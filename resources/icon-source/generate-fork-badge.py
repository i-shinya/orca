#!/usr/bin/env python3
"""Regenerate the fork badge and re-apply it to resources/build icons.

The upstream icon source (icon.icon) is an Apple Icon Composer project and
cannot carry this badge, so the badge lives here as a rendered asset
(fork-badge.png / fork-badge.svg) and is composited onto the built icons.
Run after resources/icon-source/generate.sh whenever icons are regenerated:
  python3 resources/icon-source/generate-fork-badge.py   (needs Pillow)
It rewrites resources/build/icon.png, icon.ico (via the repo trim script)
and icon.icns. See FORK-BADGE.md for the geometry.
"""
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
BUILD = HERE.parent / "build"
SS = 4
S = 1024 * SS
AMBER = (245, 158, 11, 255)
WHITE = (255, 255, 255, 255)
BADGE_DIAMETER = 318  # on the 1024px canvas (~31%)
BADGE_CENTER = 778    # x and y (~76%)


def fork_polygon(cx, cy, h):
    w_head = h * 0.36
    tine_w = w_head / 3.6
    slot_w = (w_head - 3 * tine_w) / 2
    tine_len = h * 0.34
    top = cy - h / 2
    neck_hw = h * 0.045
    bot_hw = h * 0.038
    y_neck = top + tine_len + h * 0.16
    y_bot = cy + h / 2
    x0 = cx - w_head / 2
    pts = [(cx - neck_hw, y_neck)]
    for i in range(9):
        t = i / 8
        pts.append((
            (1 - t) ** 2 * (cx - neck_hw) + 2 * (1 - t) * t * (cx - neck_hw) + t * t * x0,
            (1 - t) ** 2 * y_neck + 2 * (1 - t) * t * (top + tine_len * 0.95) + t * t * (top + tine_len),
        ))
    pts += [(x0, top + tine_w / 2), (x0 + tine_w / 2, top), (x0 + tine_w, top + tine_w / 2)]
    s1x = x0 + tine_w + slot_w
    pts += [(x0 + tine_w, top + tine_len), (s1x, top + tine_len),
            (s1x, top + tine_w / 2), (s1x + tine_w / 2, top), (s1x + tine_w, top + tine_w / 2),
            (s1x + tine_w, top + tine_len)]
    s2x = s1x + tine_w + slot_w
    pts += [(s2x, top + tine_len),
            (s2x, top + tine_w / 2), (s2x + tine_w / 2, top), (s2x + tine_w, top + tine_w / 2)]
    xr = x0 + w_head
    pts.append((xr, top + tine_len))
    for i in range(1, 9):
        t = i / 8
        pts.append((
            (1 - t) ** 2 * xr + 2 * (1 - t) * t * (cx + neck_hw) + t * t * (cx + neck_hw),
            (1 - t) ** 2 * (top + tine_len) + 2 * (1 - t) * t * (top + tine_len * 0.95) + t * t * y_neck,
        ))
    pts += [(cx + bot_hw, y_bot - bot_hw), (cx, y_bot), (cx - bot_hw, y_bot - bot_hw),
            (cx - neck_hw, y_neck)]
    return pts


def draw_badge():
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = S / 2
    d.ellipse([0, 0, S, S], fill=WHITE)
    ri = S / 2 - S * 0.035
    d.ellipse([c - ri, c - ri, c + ri, c + ri], fill=AMBER)
    glyph = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glyph).polygon(fork_polygon(c, c, S * 0.62), fill=WHITE)
    img.alpha_composite(glyph.rotate(18, resample=Image.BICUBIC, center=(c, c)))
    return img.resize((1024, 1024), Image.LANCZOS)


def main():
    badge = draw_badge()
    badge.save(HERE / "fork-badge.png")
    icon_path = BUILD / "icon.png"
    icon = Image.open(icon_path).convert("RGBA")
    # Strip a previously applied badge is not possible; expect a clean icon
    # from generate.sh. Composite at bottom-right.
    b = badge.resize((BADGE_DIAMETER, BADGE_DIAMETER), Image.LANCZOS)
    icon.alpha_composite(b, (BADGE_CENTER - BADGE_DIAMETER // 2,) * 2)
    icon.save(icon_path)
    root = HERE.parent.parent
    subprocess.run(
        ["node", str(root / "config/scripts/desktop-distribution/windows/trim-windows-icon-source.mjs")],
        check=True,
    )
    icon.save(BUILD / "icon.icns", sizes=[(16, 16), (32, 32), (64, 64), (128, 128),
                                          (256, 256), (512, 512), (1024, 1024)])
    print("fork badge applied to resources/build/icon.{png,ico,icns}")


if __name__ == "__main__":
    sys.exit(main())
