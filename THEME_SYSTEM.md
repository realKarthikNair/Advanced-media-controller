# Advanced Media Controller — Progress Bar Theme System

> **What's this file?** This is the **quick-reference spec** for the theme engine — the API contract between your `.theme.js` file and the extension. If you want the full beginner walkthrough, open `THEMES.md`. If you just need "what fields does `ctx` have again?" — you're in the right place.

---

## For users: applying a theme

1. Open **Extensions → Advanced Media Controller → Progress Bar**
2. Pick any theme from the **Theme** list and click it
3. Optionally set an animated thumb via **Animated Thumb (GIF / WebP)**

---

## For users: installing a theme someone shared

**Single-file theme (`.theme.js`):**

1. Go to **Progress Bar → Install .theme.js File** and pick the file, **or**
2. Drop the `.theme.js` file straight into:
   ```
   ~/.local/share/gnome-shell/extensions/Advanced-media-controller-themes/
   ```

**Folder theme (with metadata and optional thumb):**

1. Go to **Progress Bar → Install Theme Folder** and pick the folder, **or**
2. Copy the whole folder into:
   ```
   ~/.local/share/gnome-shell/extensions/Advanced-media-controller-themes/
   ```

The themes folder is **watched live** — the extension detects changes and reloads instantly. No shell restart needed.

---

## For users: creating your own theme

1. Click **Create New Theme** — a starter `.theme.js` lands in the themes folder automatically
2. Edit it at:
   ```
   ~/.local/share/gnome-shell/extensions/Advanced-media-controller-themes/my-custom-theme.theme.js
   ```
   Use any text editor — nano, VSCode, gedit, whatever you like
3. **Save the file → theme reloads instantly.** No restart, no refresh button
4. Click **Open Themes Folder** to pop open the folder in your file manager
5. Click **Theme Authoring Guide** (in the Theme section) to reopen `THEMES.md`

---

## For theme authors: the API

A theme is a **plain JavaScript object** assigned to a variable named `theme` inside a `.theme.js` file. That's it. No classes, no exports, no build step.

```js
const theme = {
    id: "my-theme",          // unique slug — no spaces, lowercase recommended
    label: "My Theme",       // what shows up in the UI list
    author: "Your Name",
    version: "1.0",
    description: "One-line description shown in the info dialog",
    repoUrl: "https://github.com/you/my-theme",

    drawTrack(ctx) { /* draws the progress bar — required */ },
    drawThumb(ctx) { /* draws the playhead dot — optional */ },
};
```

> No `export` keyword. The engine loads the file via `new Function(...)`, not ES modules.

---

### `drawTrack(ctx)` — TrackContext fields

This function is called ~60 times per second. Draw your progress bar here.

| Field | Type | What it means |
|---|---|---|
| `cr` | Cairo context | Your drawing handle — all Cairo calls go here |
| `W`, `H` | number | Full canvas width / height in px |
| `ratio` | 0 → 1 | How far through the song we are. `0` = start, `1` = end |
| `offset` | number | Animation counter — goes up by **2 every ~33 ms**, wraps at 10 000. Feed into `Math.sin()` to animate |
| `isPlaying` | boolean | `true` while music plays, `false` when paused — use this to calm animations down on pause |
| `trackY` | number | The vertical centre of the track line in px |
| `margin` | number | Left and right padding in px — equals thumb radius + 2 |
| `trackW` | number | Total usable width — `W − margin × 2` |
| `fillStart` | number | X where your fill starts — always equals `margin` |
| `fillEnd` | number | X where your fill ends — moves right as the song plays: `margin + ratio × trackW` |

**Canvas anatomy:**
```
(0,0)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━(W,0)
      margin                        margin
       ├──────────── trackW ───────────┤
       │                               │
  fillStart ●══════════╗               │   ← trackY
                    fillEnd        W-margin
(0,H)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━(W,H)
```

---

### `drawThumb(ctx)` — ThumbContext fields

This function draws the little dot/disc sitting at the current playback position. **Completely optional** — leave it out and no thumb is drawn at all.

The Cairo context is **already translated** so `(0, 0)` is the top-left of the thumb's bounding box — you don't need to account for its position on screen.

| Field | Type | What it means |
|---|---|---|
| `cr` | Cairo context | Drawing handle, pre-translated to the thumb's top-left corner |
| `size` | number | Thumb diameter in px — **32 px** in the shell, **28 px** in the prefs preview |
| `cx`, `cy` | number | Centre of the thumb — always `size / 2` |
| `r` | number | Radius — always `size / 2 − 1` |
| `ratio` | 0 → 1 | Same playback position as the track |
| `offset` | number | Same animation counter as the track |
| `isPlaying` | boolean | Same as track |
| `pixbuf` | GdkPixbuf \| null | Current GIF / WebP frame if the user uploaded one, `null` otherwise |

---

### Available globals inside a theme file

The sandbox injects exactly four names. Everything else — `fetch`, `document`, `imports`, `require` — does not exist here.

| Name | What it gives you |
|---|---|
| `Cairo` | The full `gi://cairo` namespace — `Cairo.LinearGradient`, `Cairo.RadialGradient`, `Cairo.LineCap`, `Cairo.LineJoin`, etc. |
| `GLib` | GLib utilities — useful for `GLib.get_monotonic_time()` to seed a random number generator |
| `THEME_API_VERSION` | Integer, currently `1` — check this if you ever need to guard version-specific code |
| `globalThis._themeGdk` | Object with `{ Gdk }` — only needed when painting a pixbuf onto the Cairo context |

> **No `eval()`, no network, no other GI imports.** The sandbox is intentionally minimal — safe to run any theme from anyone.

---

### Drawing a GIF / WebP pixbuf as the thumb

If the user uploads an animated image in preferences, `ctx.pixbuf` is the current decoded frame. Always check for it first, then fall through to your own drawing if it's `null`:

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
                return;                                         // done — skip fallback below
            }
        } catch (_) {}
    }

    // ← your custom fallback drawing when no animated thumb is set
},
```

The pixbuf is already **pre-scaled to `size × size`** by the engine — no scaling code needed on your end.

---

### Rounded pill track — the standard pattern

Want proper capsule-shaped ends on your progress bar? Use this reusable helper — it's the same pattern used by all the built-in themes:

```js
drawTrack(ctx) {
    const { cr, margin, trackY, trackW, fillStart, fillEnd, ratio } = ctx;

    const trackH = 6;
    const R      = trackH / 2;   // corner radius = half height = perfect pill ends
    const ty     = trackY - trackH / 2;

    function pill(x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);   // don't let r exceed half the width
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

    // filled portion
    if (ratio > 0.005) {
        pill(fillStart, ty, fillEnd - fillStart, trackH, R);
        cr.setSourceRGBA(0.3, 0.7, 1.0, 1.0);
        cr.fill();
    }
},
```

---

### Animation — how `offset` works

`offset` ticks up by 2 every ~33 ms (roughly 60 fps) and wraps back to 0 at 10 000. The key formula:

```js
const pulse = Math.sin(offset * k);  // gives a smooth -1..1 oscillation

// k controls speed:
// 0.05 → very slow drift
// 0.10 → gentle breathe
// 0.20 → noticeable shimmer
// 0.40 → fast flicker
```

Map it to something useful:

```js
const alpha  = Math.sin(offset * 0.12) * 0.3 + 0.6;   // 0.3 → 0.9
const radius = r + Math.sin(offset * 0.10) * 3;        // r±3 px
const speed  = isPlaying ? 3.0 : 0.8;                  // calm down when paused
```

Scrolling pattern:

```js
const scrollX = (offset * 2) % patternWidth;   // loops seamlessly
```

---

### Folder theme layout

```
my-theme/
├── metadata.json
├── my-theme.theme.js      ← or theme.js, or any *.theme.js
└── thumb.gif              ← optional; auto-discovered
```

**`metadata.json` fields** (all optional — fall back to values declared in the `.theme.js`):

```json
{
    "name":        "My Theme",
    "author":      "Your Name",
    "version":     "1.0",
    "description": "Short description shown in the info dialog",
    "repoUrl":     "https://github.com/you/my-theme",
    "thumb":       "thumb.gif"
}
```

If `thumb` is omitted, the engine searches the folder for `thumb.gif`, `thumb.webp`, `thumb.png`, `preview.gif`, or `preview.png` — in that order.

A folder theme must have both `metadata.json` **and** at least one `.theme.js` file, or the install is rejected.

---

### Single-file theme layout

A bare `.theme.js` dropped directly into the themes folder. No surrounding folder, no `metadata.json`. All metadata comes from fields on the `theme` object: `id`, `label`, `author`, `version`, `description`, `repoUrl`.

---

### Sharing your theme

Share the single `.theme.js` file, or zip the whole theme folder. Recipients install via **Install .theme.js File** / **Install Theme Folder**, or by dropping it into the themes folder directly.

---

### GNOME compatibility

The theme engine renders inside `St.DrawingArea` → Cairo, composited by Clutter — the same GPU-accelerated stack GNOME Shell itself uses. No GdkWindow, no GTK drawing, no WebGL.

Fully supported on **GNOME 40 – 50**.

---

### Review guideline compliance

- No `eval()` — themes run via `new Function(...)` with an explicit allowlist of safe globals (`Cairo`, `GLib`, `THEME_API_VERSION`)
- No network access inside themes
- All `GLib` timeout sources created by the engine are removed in `ThemeEngine.destroy()`
- `ProgressSlider.destroy()` calls `themeEngine.destroy()` before `super.destroy()`
- Settings signal handlers are stored by ID and disconnected in `destroy()`
- All `GLib.source_remove()` calls are guarded by null-checks
- The directory monitor is cancelled and nulled in `ThemeEngine.destroy()`
