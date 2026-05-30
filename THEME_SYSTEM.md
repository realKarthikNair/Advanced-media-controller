# Advanced Media Controller — Progress Bar Theme System

## For users: applying a theme

1. Open **Extensions** → **Advanced Media Controller** → **Progress Bar**
2. Pick any theme from the **Theme** list and click it
3. Optionally set an animated thumb via **Animated Thumb (GIF / WebP)**

## For users: installing a theme someone shared

**Single-file theme (`.theme.js`):**

1. Go to **Progress Bar → Install .theme.js File** and pick the file, **or**
2. Drop the `.theme.js` file into `~/.local/share/gnome-shell/extensions/media-controller-themes/`

**Folder theme (with metadata and optional thumb):**

1. Go to **Progress Bar → Install Theme Folder** and pick the folder, **or**
2. Copy the folder into `~/.local/share/gnome-shell/extensions/media-controller-themes/`

The themes folder is watched live — no shell restart needed.

## For users: creating your own theme

1. Click **Create New Theme** — a starter `.theme.js` is saved to the themes folder
2. Edit `~/.local/share/gnome-shell/extensions/media-controller-themes/my-custom-theme.theme.js` in any text editor
3. The extension reloads the file automatically on every save
4. Click **Open Themes Folder** to reveal the folder in your file manager
5. Click **Theme Authoring Guide** (in the Theme section) to reopen this document

## For theme authors: the API

A theme is a plain JavaScript object assigned to a variable named `theme` inside a `.theme.js` file.

```js
const theme = {
    id: "my-theme",          // unique slug, no spaces
    label: "My Theme",       // shown in the UI
    author: "Your Name",
    version: "1.0",

    drawTrack(ctx) { /* ... */ },
    drawThumb(ctx) { /* ... */ },
};
```

The file must end with that variable assignment — no `export` keyword.

---

### `drawTrack(ctx)` — TrackContext fields

| Field | Type | Description |
|---|---|---|
| `cr` | Cairo context | GPU-composited via Clutter |
| `W`, `H` | number | Canvas width / height (px) |
| `ratio` | 0..1 | Current playback position (clamped) |
| `offset` | number | Animation counter, increments by 2 every ~33 ms |
| `isPlaying` | boolean | Whether playback is active |
| `trackY` | number | Y-centre of the track line |
| `margin` | number | Horizontal margin in px (= thumb radius + 2) |
| `trackW` | number | Usable track width (= W − margin × 2) |
| `fillStart` | number | X where the fill begins (= margin) |
| `fillEnd` | number | X where the fill ends (= margin + ratio × trackW) |

---

### `drawThumb(ctx)` — ThumbContext fields

| Field | Type | Description |
|---|---|---|
| `cr` | Cairo context | Translated so (0, 0) is the top-left of the thumb bounding box |
| `size` | number | Thumb diameter in px — **32 px** in the shell, **28 px** in the prefs preview |
| `cx`, `cy` | number | Centre of the thumb — always `size / 2` |
| `r` | number | Radius — always `size / 2 − 1` |
| `ratio` | 0..1 | Same as track (clamped) |
| `offset` | number | Same animation counter as track |
| `isPlaying` | boolean | Same as track |
| `pixbuf` | GdkPixbuf \| null | Current GIF / WebP frame when the user has uploaded one, else `null` |

`drawThumb` is **optional** — if omitted the thumb is not drawn.

---

### Available globals inside a theme file

These are injected by the engine via `new Function(...)` and are the only external names available:

| Name | What it is |
|---|---|
| `Cairo` | Full `gi://cairo` namespace — `Cairo.LinearGradient`, `Cairo.RadialGradient`, `Cairo.LineCap`, etc. |
| `GLib` | GLib utilities (e.g. `GLib.get_monotonic_time()`) |
| `THEME_API_VERSION` | Integer, currently `1` |
| `globalThis._themeGdk.Gdk` | Gdk namespace — needed to paint a pixbuf with `Gdk.cairo_set_source_pixbuf` |

> **No `eval()`, no network, no other GI imports** — the sandbox only receives the four names above.

---

### Drawing a GIF / WebP pixbuf as the thumb

```js
drawThumb(ctx) {
    const { cr, cx, cy, r, pixbuf } = ctx;
    if (pixbuf) {
        try {
            const { Gdk } = globalThis._themeGdk ?? {};
            if (Gdk) {
                cr.save();
                cr.arc(cx, cy, r, 0, Math.PI * 2);
                cr.clip();
                Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0);
                cr.paint();
                cr.restore();
                return;
            }
        } catch (_) {}
    }
    // fallback when no animated thumb is set
},
```

The pixbuf is already **scaled to `size × size`** by the engine before it is passed in.

---

### Folder theme layout (optional, enables metadata + bundled thumb)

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

If `thumb` is omitted, the engine searches the folder for the first file named
`thumb.gif`, `thumb.webp`, `thumb.png`, `preview.gif`, or `preview.png` (in that order).

A folder theme must contain both `metadata.json` **and** at least one `.theme.js` file
or the install will be rejected.

---

### Single-file theme layout

A bare `.theme.js` file dropped directly into the themes folder (no surrounding folder, no
`metadata.json`). All metadata comes from fields on the `theme` object itself:
`id`, `label`, `author`, `version`, `description`, `repoUrl`.

---

### Sharing your theme

Share the single `.theme.js` file, or zip the whole theme folder.
Recipients install it via **Install .theme.js File** / **Install Theme Folder**, or by
dropping it into `~/.local/share/gnome-shell/extensions/media-controller-themes/`.

---

### GNOME compatibility

The theme engine renders inside a `St.DrawingArea` → Cairo path that is composited by
Clutter — the same GPU-accelerated stack GNOME Shell itself uses.
No GdkWindow, no GTK drawing, no WebGL.
Fully supported on **GNOME 40 – 50**.

---

### Review guideline compliance

- No `eval()` — themes are executed via `new Function(...)` with an explicit allowlist of safe globals (`Cairo`, `GLib`, `THEME_API_VERSION`)
- No network access inside themes
- All `GLib` timeout sources created by the engine are removed in `ThemeEngine.destroy()`
- `ProgressSlider.destroy()` calls `themeEngine.destroy()` before `super.destroy()`
- Settings signal handlers are stored by ID and disconnected in `destroy()`
- All `GLib.source_remove()` calls are guarded by null-checks
- The directory monitor is cancelled and nulled in `ThemeEngine.destroy()`