# Advanced Media Controller — Progress Bar Theme System

> **What's this file?** The full guide — how to use themes, how to install them, how to build your own from scratch, how to publish them, and how to make them look genuinely stunning. If you just want the raw API reference, open `THEME_SYSTEM.md`.

---

## Table of Contents

- [For users: applying a theme](#for-users-applying-a-theme)
- [For users: installing from a URL](#for-users-installing-from-a-url)
- [For users: installing a shared theme file](#for-users-installing-a-shared-theme-file)
- [For users: creating your own theme](#for-users-creating-your-own-theme)
- [Theme API reference](#theme-api-reference)
  - [drawTrack context fields](#drawtrack-ctx--trackcontext-fields)
  - [drawThumb context fields](#drawthumb-ctx--thumbcontext-fields)
  - [Available globals](#available-globals-inside-a-theme-file)
  - [Drawing a GIF / WebP pixbuf](#drawing-a-gif--webp-pixbuf-as-the-thumb)
- [Theme file formats](#theme-file-formats)
  - [Single-file theme](#single-file-theme)
  - [Folder theme](#folder-theme-with-metadata-and-optional-bundled-thumb)
- [Step-by-step: writing your first theme](#step-by-step-writing-your-first-theme)
- [Animation techniques](#animation-techniques)
- [Building blocks — copy-paste recipes](#building-blocks--copy-paste-recipes)
- [Theme ideas to get you started](#theme-ideas-to-get-you-started)
- [Cairo drawing reference](#cairo-drawing-quick-reference)
- [Publishing on GitHub](#publishing-on-github)
- [Publishing on Codeberg](#publishing-on-codeberg)
- [Publishing on any Git host](#publishing-on-any-git-host)
- [Repository structure guide](#repository-structure-guide)
- [Listing your theme in the community index](#listing-your-theme-in-the-community-index)
- [GNOME compatibility](#gnome-compatibility)
- [Review guideline compliance](#review-guideline-compliance)

---

## For users: applying a theme

1. Open **Extensions → Advanced Media Controller → Progress Bar**
2. Pick any theme from the **Theme** list and click it
3. Optionally attach an animated thumb via **Animated Thumb (GIF / WebP)**

---

## For users: installing from a URL

1. Open **Progress Bar → Install from URL**
2. Paste any of the following:
   - A GitHub repository URL: `https://github.com/user/repo`
   - A Codeberg repository URL: `https://codeberg.org/user/repo`
   - A GitLab repository URL: `https://gitlab.com/user/repo`
   - A direct link to a `.theme.js` file (raw GitHub, Codeberg raw, or any HTTPS URL)
3. Click **Install** — the theme downloads, extracts, and activates automatically

The extension resolves all common URL formats to the correct download endpoint and handles both single-file themes and full folder themes with bundled GIF/WebP thumbs.

---

## For users: installing a shared theme file

**Single-file theme (`.theme.js`):**

1. Go to **Progress Bar → Install .theme.js File** and pick the file, **or**
2. Drop the `.theme.js` file into:
   ```
   ~/.local/share/gnome-shell/extensions/Advanced-media-controller-themes/
   ```

**Folder theme (with metadata and optional thumb):**

1. Go to **Progress Bar → Install Theme Folder** and pick the folder, **or**
2. Copy the entire folder into:
   ```
   ~/.local/share/gnome-shell/extensions/Advanced-media-controller-themes/
   ```

The themes folder is **watched live** — the extension detects the new file and loads it immediately. No shell restart needed.

---

## For users: creating your own theme

1. Click **Create New Theme** — a starter `.theme.js` is written to the themes folder
2. Open the file in any text editor:
   ```
   ~/.local/share/gnome-shell/extensions/Advanced-media-controller-themes/my-custom-theme.theme.js
   ```
3. **Save → theme reloads instantly.** Every save triggers a live reload — no restart, no close-and-reopen
4. Click **Open Themes Folder** to reveal the directory in your file manager
5. Click **Theme Authoring Guide** in the Theme section to reopen this document

---

## Theme API reference

A theme is a **plain JavaScript object** assigned to a variable named `theme` at the top level of a `.theme.js` file. Two drawing functions, some metadata fields — that's the whole API.

```js
const theme = {
    id: "my-theme",        // unique slug, lowercase, no spaces — used as the settings key
    label: "My Theme",     // display name shown in the UI
    author: "Your Name",
    version: "1.0",
    description: "One-line description shown in the info dialog",
    repoUrl: "https://github.com/you/my-theme",

    drawTrack(ctx) { /* required — draws the progress bar */ },
    drawThumb(ctx) { /* optional — draws the playhead dot */ },
};
```

> No `export` keyword. The engine loads the file via `new Function(...)`, not ES modules.

---

### `drawTrack(ctx)` — TrackContext fields

Called ~60 times per second. This is where you draw your progress bar.

| Field | Type | Description |
|---|---|---|
| `cr` | Cairo context | Your drawing handle — all Cairo calls go on this |
| `W`, `H` | number | Full canvas width / height in px |
| `ratio` | 0..1 | Current playback position — `0` = start, `1` = end |
| `offset` | number | Animation counter — increments by **2 every ~33 ms**, wraps at 10 000. Feed into `Math.sin()` to drive animations |
| `isPlaying` | boolean | `true` when music is actively playing — use this to slow or stop animations on pause |
| `trackY` | number | Y-centre of the track line in px |
| `margin` | number | Horizontal margin in px — equals thumb radius + 2 |
| `trackW` | number | Usable track width — `W − margin × 2` |
| `fillStart` | number | X where the fill begins — always equals `margin` |
| `fillEnd` | number | X where the fill ends — `margin + ratio × trackW` — moves right as the song plays |

**How the canvas lays out:**

<div style="text-align: center;">
  <img src="./icons/advanced-media-controller.png" alt="canvas layout" style="display: block; margin-left: auto; margin-right: auto;">
</div>   

Draw your background rail from `margin` to `margin + trackW`. Draw your filled portion from `fillStart` to `fillEnd`.

---

### `drawThumb(ctx)` — ThumbContext fields

Draws the dot/disc sitting at the playhead. **Completely optional** — omit this function and no thumb is rendered.

The Cairo context is **pre-translated** so `(0, 0)` is the top-left of the thumb's bounding box. Use `cx` and `cy` as the centre — they're always `size / 2`.

| Field | Type | Description |
|---|---|---|
| `cr` | Cairo context | Drawing handle, already translated to the thumb's top-left corner |
| `size` | number | Thumb diameter in px — **32 px** in the shell, **28 px** in the prefs preview |
| `cx`, `cy` | number | Centre of the thumb — always `size / 2` |
| `r` | number | Radius — always `size / 2 − 1` |
| `ratio` | 0..1 | Same playback position as the track |
| `offset` | number | Same animation counter as the track |
| `isPlaying` | boolean | Same as track |
| `pixbuf` | GdkPixbuf \| null | Current GIF / WebP frame if the user uploaded one, `null` otherwise |

`drawThumb` is **optional** — omit it entirely and no thumb is drawn.

---

### Available globals inside a theme file

The sandbox injects exactly four names. Everything else (`fetch`, `document`, `require`, `imports`) does not exist here.

| Name | What it is |
|---|---|
| `Cairo` | Full `gi://cairo` namespace — `Cairo.LinearGradient`, `Cairo.RadialGradient`, `Cairo.LineCap`, `Cairo.LineJoin`, etc. |
| `GLib` | GLib utilities — e.g. `GLib.get_monotonic_time()` for seeding a random number generator |
| `THEME_API_VERSION` | Integer, currently `1` — check this if you need to guard version-specific code |
| `globalThis._themeGdk` | Object with `{ Gdk }` — only needed to paint a pixbuf onto the Cairo context |

> **No `eval()`, no network, no other GI imports.** The sandbox is intentionally tiny and safe — you can install themes from strangers without worry.

---

### Drawing a GIF / WebP pixbuf as the thumb

If the user uploads an animated image in the preferences, `ctx.pixbuf` is the current decoded frame. Check for it first — fall through to your own drawing if it's `null`:

```js
drawThumb(ctx) {
    const { cr, cx, cy, r, pixbuf } = ctx;

    if (pixbuf) {
        try {
            const { Gdk } = globalThis._themeGdk ?? {};
            if (Gdk) {
                cr.save();
                cr.arc(cx, cy, r, 0, Math.PI * 2);
                cr.clip();                                      // clip to a circle
                Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0); // paint the frame
                cr.paint();
                cr.restore();
                return;                                         // done — skip fallback
            }
        } catch (_) {}
    }

    // your fallback drawing when no animated thumb is set
    cr.save();
    cr.setSourceRGBA(1, 1, 1, 0.9);
    cr.arc(cx, cy, r, 0, Math.PI * 2);
    cr.fill();
    cr.restore();
},
```

The pixbuf is already **scaled to `size × size` pixels** by the engine before it arrives — no scaling needed in your code.

---

## Theme file formats

### Single-file theme

One `.theme.js` file placed directly in the themes folder. All metadata lives on the `theme` object.

```
Advanced-media-controller-themes/
└── my-theme.theme.js
```

Simplest possible format. The filename doesn't need to match the `id` field, but keeping them in sync is good practice.

---

### Folder theme (with metadata and optional bundled thumb)

Use this when you want to bundle a GIF/WebP animated thumb or add richer metadata separate from the code.

```
my-theme/
├── metadata.json            ← required
├── my-theme.theme.js        ← required (or theme.js, or any *.theme.js)
├── thumb.gif                ← optional — auto-applied on install
└── preview.png              ← optional — fallback preview image
```

The folder name becomes the install directory name. Keeping it consistent with the `id` avoids confusion.

**`metadata.json` fields** (all optional — fall back to values declared inside the `.theme.js`):

```json
{
    "name":        "My Theme",
    "author":      "Your Name",
    "version":     "1.0",
    "description": "Short description shown in the info dialog",
    "repoUrl":     "https://codeberg.org/you/my-theme",
    "thumb":       "thumb.gif"
}
```

If `thumb` is omitted the engine searches the folder for `thumb.gif`, `thumb.webp`, `thumb.png`, `preview.gif`, or `preview.png` in that order.

A folder theme must have both `metadata.json` **and** at least one `.theme.js` file, or the install is rejected.

---

## Step-by-step: writing your first theme

### 1. Start from the built-in template

Go to **Progress Bar → Create New Theme**. This writes a working starter file to the themes folder and opens an editor prompt. Or just create a new `.theme.js` file manually — the extension picks it up automatically.

### 2. Understand the coordinate system

```
┌────────────────────────────────────────────────────┐  H px
│  margin                              margin         │
│   │←─────────────── trackW ───────────────→│       │
│   │                                          │      │
│   fillStart ●══════════════╗    trackY ──── │       │
│                          fillEnd             │      │
└────────────────────────────────────────────────────┘
   0                                           W px
```

- Draw the **background rail** from `margin` to `margin + trackW`
- Draw the **filled portion** from `fillStart` to `fillEnd`
- `trackY` is the vertical centre — `H / 2` at runtime

### 3. Minimal working track — flat line

```js
const theme = {
    id: "my-theme",
    label: "My Theme",
    author: "Your Name",
    version: "1.0",

    drawTrack(ctx) {
        const { cr, margin, trackY, trackW, fillEnd, ratio } = ctx;

        // background rail
        cr.setSourceRGBA(1, 1, 1, 0.15);
        cr.setLineWidth(4);
        cr.moveTo(margin, trackY);
        cr.lineTo(margin + trackW, trackY);
        cr.stroke();

        // filled portion
        if (ratio > 0) {
            cr.setSourceRGBA(0.2, 0.6, 1.0, 1.0);
            cr.moveTo(margin, trackY);
            cr.lineTo(fillEnd, trackY);
            cr.stroke();
        }
    },
};
```

### 4. Upgrade to a pill shape — rounded ends

A pill (capsule) shape is just a rounded rectangle. The trick is: corner radius = half the height → perfect semicircular ends.

```js
drawTrack(ctx) {
    const { cr, margin, trackY, trackW, fillStart, fillEnd, ratio } = ctx;

    const trackH = 6;
    const R      = trackH / 2;   // = 3 — perfect pill ends
    const ty     = trackY - trackH / 2;

    // reusable helper — draws a rounded-rect path
    function pill(x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        cr.newPath();
        cr.arc(x + r,     y + r,     r, Math.PI,       Math.PI * 1.5);
        cr.arc(x + w - r, y + r,     r, Math.PI * 1.5, 0);
        cr.arc(x + w - r, y + h - r, r, 0,             Math.PI * 0.5);
        cr.arc(x + r,     y + h - r, r, Math.PI * 0.5, Math.PI);
        cr.closePath();
    }

    // background rail
    pill(margin, ty, trackW, trackH, R);
    cr.setSourceRGBA(1, 1, 1, 0.12);
    cr.fill();

    // filled pill
    if (ratio > 0.005) {
        pill(fillStart, ty, fillEnd - fillStart, trackH, R);
        cr.setSourceRGBA(0.2, 0.6, 1.0, 1.0);
        cr.fill();
    }
},
```

### 5. Add a gradient fill

```js
if (ratio > 0.005) {
    const fillW = fillEnd - fillStart;
    const grad  = new Cairo.LinearGradient(fillStart, 0, fillEnd, 0);
    grad.addColorStopRGBA(0.0, 0.10, 0.43, 0.66, 1.0);  // dark blue at start
    grad.addColorStopRGBA(1.0, 0.31, 0.76, 0.97, 1.0);  // bright cyan at playhead
    pill(fillStart, ty, fillW, trackH, R);
    cr.setSource(grad);
    cr.fill();
}
```

### 6. Add a thumb

```js
drawThumb(ctx) {
    const { cr, cx, cy, r, offset } = ctx;
    const pulse = Math.sin(offset * 0.15) * 0.5 + 0.5;   // 0..1

    cr.save();

    // pulsing outer glow
    const glow = new Cairo.RadialGradient(cx, cy, 0, cx, cy, r + 6 + pulse * 4);
    glow.addColorStopRGBA(0,   0.3, 0.8, 1.0, 0.8);
    glow.addColorStopRGBA(0.6, 0.1, 0.5, 1.0, 0.2);
    glow.addColorStopRGBA(1,   0,   0,   0,   0.0);
    cr.setSource(glow);
    cr.arc(cx, cy, r + 6 + pulse * 4, 0, Math.PI * 2);
    cr.fill();

    // disc
    cr.setSourceRGBA(0.2, 0.6, 1.0, 1.0);
    cr.arc(cx, cy, r, 0, Math.PI * 2);
    cr.fill();

    cr.restore();
},
```

### 7. Live-reload while editing

Every file save triggers an instant reload. Edit → save → look at the bar → repeat. No restart needed.

### 8. Upgrade to a folder theme

Once happy, wrap into the folder format to add a `metadata.json` and optionally bundle a GIF thumb:

```
my-theme/
├── metadata.json
├── my-theme.theme.js
└── thumb.gif
```

---

## Animation techniques

`offset` ticks up by 2 every ~33 ms and wraps at 10 000. The core pattern:

```js
const pulse = Math.sin(offset * k);   // smooth -1..1 oscillation
```

**Speed guide:**

| `k` | Feel |
|---|---|
| `0.05` | Very slow, dreamy drift |
| `0.10` | Gentle breathe |
| `0.15` | Medium pulse |
| `0.25` | Noticeable shimmer |
| `0.50` | Fast flicker |

**Map to useful ranges:**

```js
const alpha  = Math.sin(offset * 0.12) * 0.3 + 0.6;   // 0.3 → 0.9
const radius = r + Math.sin(offset * 0.10) * 3;        // r ± 3 px
```

**Speed up when playing, slow down when paused:**

```js
const speed = isPlaying ? 3.5 : 1.0;
const y = trackY + amp * Math.sin((x - offset * speed) * freq);
```

**Scrolling / looping pattern:**

```js
const scrollX = (offset * 2) % patternWidth;   // seamless loop
```

**Moving particles:**

```js
for (let i = 0; i < 8; i++) {
    const x = fillStart + (offset * 1.5 + i * 60) % (fillEnd - fillStart);
    const y = trackY - 4 * Math.sin(offset * 0.15 + i);
    cr.arc(x, y, 1.5, 0, Math.PI * 2);
    cr.fill();
}
```

**Clipping waves inside the pill** — so the wave doesn't paint outside the bar:

```js
pill(fillStart, ty, fillW, trackH, R);
cr.save();
cr.clip();           // clip region = pill shape
// ... draw wave here ...
cr.restore();        // ALWAYS restore — or everything after this breaks
```

---

## Building blocks — copy-paste recipes

These are complete, drop-in snippets. Paste them inside `drawTrack` or `drawThumb` and adjust the colours.

### Glowing gradient fill

```js
const grad = new Cairo.LinearGradient(fillStart, 0, fillEnd, 0);
grad.addColorStopRGBA(0.0, 0.55, 0.04, 0.00, 1.0);   // dark ember
grad.addColorStopRGBA(0.5, 0.95, 0.28, 0.00, 1.0);   // orange
grad.addColorStopRGBA(1.0, 1.00, 0.80, 0.15, 1.0);   // near-white hot
cr.setSource(grad);
cr.setLineWidth(5);
cr.moveTo(fillStart, trackY);
cr.lineTo(fillEnd,   trackY);
cr.stroke();
```

### Sine wave animation inside the fill

```js
if (ratio > 0.01) {
    const amp  = isPlaying ? 2.5 : 1.0;
    const wlen = 28;
    const spd  = isPlaying ? 3.0 : 1.0;

    cr.setSourceRGBA(0.6, 0.9, 1.0, 0.7);
    cr.setLineWidth(1.8);
    cr.newPath();
    for (let x = fillStart; x <= fillEnd; x += 1.5) {
        const y = trackY + amp * Math.sin((x - offset * spd) * (2 * Math.PI / wlen));
        x <= fillStart + 1.5 ? cr.moveTo(x, y) : cr.lineTo(x, y);
    }
    cr.stroke();
}
```

### Rising spark particles

```js
const numSparks = isPlaying ? 8 : 3;
for (let i = 0; i < numSparks; i++) {
    const sx    = fillStart + (offset * 1.5 + i * 73) % (fillEnd - fillStart);
    const riseT = (i % 4) / 3;
    const sy    = trackY - 3 - riseT * 8;
    const alpha = (1 - riseT) * 0.8;
    cr.setSourceRGBA(1.0, 0.8, 0.2, alpha);
    cr.arc(sx, sy, 1.2, 0, Math.PI * 2);
    cr.fill();
}
```

### Rotating sun rays on the thumb

```js
const numRays = 10;
const speed   = isPlaying ? 0.025 : 0.007;
cr.setLineWidth(1.0);
for (let i = 0; i < numRays; i++) {
    const a     = offset * speed + (i / numRays) * Math.PI * 2;
    const inner = r * 0.55;
    const outer = r * 0.88;
    cr.setSourceRGBA(1.0, 0.9, 0.3, i % 2 === 0 ? 0.9 : 0.5);
    cr.moveTo(cx + inner * Math.cos(a), cy + inner * Math.sin(a));
    cr.lineTo(cx + outer * Math.cos(a), cy + outer * Math.sin(a));
    cr.stroke();
}
```

### Rotating spiral on the thumb

```js
const turns    = 2.5;
const maxR     = r * 0.4;
const steps    = 80;
const rotSpeed = isPlaying ? 0.10 : 0.03;

cr.setSourceRGBA(0.31, 0.76, 0.97, 0.85);
cr.setLineWidth(1.2);
cr.newPath();
for (let i = 0; i <= steps; i++) {
    const t  = i / steps;
    const sr = maxR * t;
    const a  = t * turns * Math.PI * 2 + offset * rotSpeed;
    i === 0
        ? cr.moveTo(cx + sr * Math.cos(a), cy + sr * Math.sin(a))
        : cr.lineTo(cx + sr * Math.cos(a), cy + sr * Math.sin(a));
}
cr.stroke();
```

### Checkerboard tile fill (haori / anime pattern)

```js
const tileW = 11;
const count = Math.ceil((fillEnd - fillStart) / tileW) + 1;
for (let i = 0; i < count; i++) {
    const tx    = fillStart + i * tileW;
    const nextX = Math.min(tx + tileW, fillEnd);
    if (nextX <= tx) break;
    const even = i % 2 === 0;
    cr.setSourceRGBA(even ? 0.08 : 0.10, even ? 0.04 : 0.43, even ? 0.02 : 0.55, 1.0);
    cr.rectangle(tx, trackY - 3, nextX - tx, 6);
    cr.fill();
}
```

### Pulsing outer glow halo around the pill

```js
const glowAlpha = isPlaying
    ? 0.30 + 0.14 * Math.sin(offset * 0.15)
    : 0.12;
cr.setSourceRGBA(0.5, 0.9, 1.0, glowAlpha);
cr.setLineWidth(5.0);
pill(fillStart, ty, fillW, trackH, R);   // same path as your fill
cr.stroke();
```

### Orbiting dots around the thumb

```js
const numDots = isPlaying ? 5 : 2;
for (let i = 0; i < numDots; i++) {
    const a  = offset * 0.08 + i * (Math.PI * 2 / numDots);
    const er = r + 4 + Math.sin(offset * 0.17 + i) * 2;
    cr.setSourceRGBA(1.0, 0.85, 0.15, 0.7);
    cr.arc(cx + er * Math.cos(a), cy + er * Math.sin(a), 1.5, 0, Math.PI * 2);
    cr.fill();
}
```

---

## Theme ideas to get you started

Here's a cheat-sheet of concepts with the exact techniques needed for each:

| Theme idea | Key technique |
|---|---|
| **Matrix rain** | `cr.rectangle()` green column segments, scroll using `offset` |
| **Neon cyberpunk** | Draw the same line 3× with increasing `setLineWidth` and decreasing alpha |
| **Ocean waves** | Two overlapping sine waves, different phase offsets, one high alpha / one low |
| **Galaxy stars** | Dots at pseudo-random positions seeded from `GLib.get_monotonic_time()` |
| **Lava lamp** | Radial gradient whose centre point shifts along the track using `offset` |
| **Glitch / VHS** | Horizontal bands with random horizontal displacement, regenerated every ~30 frames |
| **DNA helix** | Two sine waves 180° out of phase, connected by vertical rungs at regular x intervals |
| **Equaliser bars** | `cr.rectangle()` columns of varying heights driven by staggered `Math.sin` per column |
| **Lightning bolt** | Jagged `lineTo` path with random vertical offsets, regenerated when `(offset % 12 === 0)` |
| **Breathing circle thumb** | `r + Math.sin(offset * 0.15) * 3` — a radius that slowly inhales and exhales |
| **Clock face thumb** | Hour, minute, second hands from `offset` — one revolution every N frames |
| **Fire / Hinokami** | Molten gradient fill + sine wave clipped to pill + rising spark particles + sun-disc thumb |
| **Water / Tanjiro** | Checkerboard tile fill + two-layer wave + droplets above the track + spiral thumb |
| **Retro scanlines** | Thin horizontal stripes overlaid with low alpha, scrolling slowly downward |
| **Starfield warp** | Dots moving outward from centre with speed proportional to distance — classic warp effect |

---

## Cairo drawing quick reference

The Cairo context (`cr`) is the standard Cairo API exposed through GJS. All coordinates are in pixels.

```js
// ── Colour ──────────────────────────────────────────────────────────────────
cr.setSourceRGBA(r, g, b, a);           // all values 0.0..1.0
// common colours:
// white     1,   1,   1,   0.9
// black     0,   0,   0,   0.8
// orange    1,   0.4, 0,   1.0
// cyan      0.3, 0.8, 1,   1.0
// gold      1,   0.8, 0.1, 1.0

// ── Linear gradient (left to right) ─────────────────────────────────────────
const g = new Cairo.LinearGradient(x0, y0, x1, y1);
g.addColorStopRGBA(0.0, r, g, b, a);   // colour at (x0,y0)
g.addColorStopRGBA(0.5, r, g, b, a);   // colour at midpoint
g.addColorStopRGBA(1.0, r, g, b, a);   // colour at (x1,y1)
cr.setSource(g);

// ── Radial gradient (glow / disc) ────────────────────────────────────────────
const g = new Cairo.RadialGradient(cx, cy, 0, cx, cy, r);
// inner circle at cx,cy radius 0 (a point) → outer circle radius r
g.addColorStopRGBA(0.0, 1.0, 1.0, 0.9, 1.0);  // hot white centre
g.addColorStopRGBA(0.6, 1.0, 0.5, 0.0, 1.0);  // orange mid
g.addColorStopRGBA(1.0, 0.4, 0.0, 0.0, 0.0);  // dark transparent edge
cr.setSource(g);

// ── Shapes ───────────────────────────────────────────────────────────────────
cr.arc(cx, cy, radius, 0, Math.PI * 2);   // full circle
cr.arc(cx, cy, radius, 0, Math.PI);       // top half
cr.fill();     // fills the inside of the current path
cr.stroke();   // draws only the outline

cr.moveTo(x1, y1);
cr.lineTo(x2, y2);
cr.stroke();   // draws the line

cr.rectangle(x, y, width, height);
cr.fill();

// ── Line style ────────────────────────────────────────────────────────────────
cr.setLineWidth(2.0);
cr.setLineCap(Cairo.LineCap.ROUND);    // rounded ends
cr.setLineCap(Cairo.LineCap.BUTT);    // flat ends (default)
cr.setLineJoin(Cairo.LineJoin.ROUND); // rounded corners

// ── Clipping — draw only inside a shape ──────────────────────────────────────
cr.save();                            // MUST save before clipping
cr.arc(cx, cy, r, 0, Math.PI * 2);
cr.clip();
// ... everything here is clipped to the circle ...
cr.restore();                         // MUST restore — removes the clip

// ── Painting ─────────────────────────────────────────────────────────────────
cr.paint();   // fills the entire clip region with the current source
```

> **Always balance `cr.save()` and `cr.restore()`** — the Cairo context is shared across the entire draw call. Leaving unrestored state corrupts everything drawn after your function returns.

---

## Publishing on GitHub

### Repository structure

Single-file theme — one file at the root:

```
your-repo/
└── my-theme.theme.js
```

Folder theme — theme folder at the root:

```
your-repo/
├── README.md
├── my-theme/
│   ├── metadata.json
│   ├── my-theme.theme.js
│   └── thumb.gif
└── preview.png          optional screenshot for the README
```

The extension's URL installer downloads `https://github.com/user/repo/archive/refs/heads/main.zip`, extracts it, and scans up to 4 directories deep for a valid theme folder.

### URL formats users can paste

| What the user pastes | What gets downloaded |
|---|---|
| `https://github.com/user/repo` | `main` branch zip |
| `https://github.com/user/repo/tree/dev` | `dev` branch zip |
| `https://github.com/user/repo/blob/main/my-theme.theme.js` | raw single file |
| Raw file URL directly | file downloaded as-is |

### README template

````markdown
# My Theme for Advanced Media Controller

A progress bar theme for the [Advanced Media Controller](https://extensions.gnome.org/extension/XXXX/)
GNOME Shell extension.

## Install

Open **Extensions → Advanced Media Controller → Progress Bar → Install from URL** and paste:

```
https://github.com/YOUR_USERNAME/YOUR_REPO
```

## Manual install

Download `my-theme.theme.js` and drop it into:

```
~/.local/share/gnome-shell/extensions/Advanced-media-controller-themes/
```

## Preview

![preview](preview.png)

## License

GPL-2.0-or-later
````

---

## Publishing on Codeberg

### Repository structure

Identical to GitHub. Place the theme folder at the repository root:

```
your-repo/
├── README.md
├── metadata.json          if single-level (no subfolder)
├── my-theme.theme.js      if single-level
└── thumb.gif              optional
```

Or with a subfolder:

```
your-repo/
├── README.md
└── my-theme/
    ├── metadata.json
    ├── my-theme.theme.js
    └── thumb.gif
```

The installer downloads `https://codeberg.org/user/repo/archive/main.zip` and handles both layouts automatically.

### URL formats users can paste

| What the user pastes | What gets downloaded |
|---|---|
| `https://codeberg.org/user/repo` | `main` branch zip |
| `https://codeberg.org/user/repo/src/branch/dev` | `dev` branch zip |
| `https://codeberg.org/user/repo/src/branch/main/my.theme.js` | raw single file |
| `https://codeberg.org/user/repo/raw/branch/main/my.theme.js` | raw single file |

### The matrix theme — reference layout

The [sanjai-shaarugesh/matrix](https://codeberg.org/sanjai-shaarugesh/matrix) repository is a real example of a **flat folder theme** — all files at the repo root, no subfolder, and the installer finds everything correctly:

```
matrix/                         ← repository root
├── metadata.json
├── matrix-rain.theme.js
└── Matrix.gif
```

```json
{
    "name": "Matrix Rain",
    "author": "sanjai-shaarugesh",
    "version": "1.0",
    "description": "Matrix digital rain effect",
    "repoUrl": "https://codeberg.org/sanjai-shaarugesh/matrix",
    "thumb": "Matrix.gif"
}
```

---

## Publishing on any Git host

The installer supports any HTTPS URL pointing to:

- A **zip archive** containing at least one `metadata.json` + `.theme.js` anywhere up to 4 directories deep
- A **tar.gz archive** with the same requirement
- A **direct `.theme.js` URL** reachable over HTTPS

Forgejo and Gitea instances use the same archive URL pattern as Codeberg:
`https://your-instance.example.com/user/repo/archive/main.zip`

GitLab archive URL pattern:
`https://gitlab.com/user/repo/-/archive/main/repo-main.zip`

Paste any of these into **Install from URL** and the extension handles the rest.

---

## Repository structure guide

### Minimum required files

| File | Required | Purpose |
|---|---|---|
| `*.theme.js` | **yes** | The theme code |
| `metadata.json` | yes for folder themes | Name, author, version, description |
| `thumb.gif` / `thumb.webp` | no | Bundled animated thumb — auto-applied on install |
| `preview.png` | no | Static screenshot for README / community index |
| `README.md` | no | Documentation for your repository page |

### `metadata.json` full reference

```json
{
    "name":        "My Theme",
    "author":      "Your Name",
    "version":     "1.0",
    "description": "A longer description shown in the in-app info dialog. Can be several sentences.",
    "repoUrl":     "https://github.com/you/my-theme",
    "thumb":       "thumb.gif"
}
```

All fields are optional — they fall back to values declared inside the `.theme.js` object itself.

### `.theme.js` identity fields

```js
const theme = {
    id:          "my-theme",        // must be unique — used as the GSettings key
    label:       "My Theme",        // shown in the theme picker list
    author:      "Your Name",
    version:     "1.0",
    description: "Short description",
    repoUrl:     "https://github.com/you/my-theme",
};
```

The `id` must have no spaces. If two installed themes share the same `id`, only the first one loaded is kept — choose something specific like `"matrix-rain-sanjai"` rather than just `"matrix"`.

### Versioning

Use `MAJOR.MINOR` semver. The extension shows the version in the theme list subtitle and in the info dialog. Bump the version in both `metadata.json` and the `.theme.js` when you publish an update.

---

## Listing your theme in the community index

To have your theme appear in **Browse Community Themes** inside the extension:

1. Open a pull request or issue on the main extension repository:
   `https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller`
2. Add an entry to `THEMES.md` in this format:

```markdown
| [My Theme](https://codeberg.org/you/my-theme) | Your Name | Short description | [Install](https://codeberg.org/you/my-theme) |
```

The table columns are: **Name / Link**, **Author**, **Description**, **Install URL**.

---

## GNOME compatibility

The theme engine renders inside `St.DrawingArea` → Cairo, composited by Clutter — the same GPU-accelerated stack GNOME Shell itself uses. No GdkWindow, no GTK drawing, no WebGL.

Fully supported on **GNOME 40 through 50**.

`THEME_API_VERSION` is currently `1`. If the API gains breaking changes in a future release the version increments and the engine warns about incompatible themes rather than silently misbehaving. Guard version-specific code like this:

```js
drawTrack(ctx) {
    if (typeof THEME_API_VERSION !== "undefined" && THEME_API_VERSION < 1) return;
    // your code
},
```

---

## Review guideline compliance

- No `eval()` — themes execute via `new Function(...)` with an explicit allowlist of safe globals
- No network access inside themes — no `fetch`, `XMLHttpRequest`, or GI imports beyond `Cairo` and `GLib`
- All GLib timeout sources created by the engine are removed in `ThemeEngine.destroy()`
- `ProgressSlider.destroy()` calls `themeEngine.destroy()` before `super.destroy()`
- Settings signal handlers are stored by ID and disconnected in `destroy()`
- All `GLib.source_remove()` calls are guarded by null-checks
- The directory file monitor is cancelled and nulled in `ThemeEngine.destroy()`
- Network downloads happen only in the prefs process via `Gio.File.load_contents_async` — never in the shell process
- Archive extraction uses `Gio.Subprocess` (async, guarded by `Gio.Cancellable`) — no shell injection, no privileged processes
- Temp directories are always cleaned up in a `finally` block regardless of success or failure
- The `Gio.Cancellable` used during download is cancelled if the prefs window is closed mid-flight
