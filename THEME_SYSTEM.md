# Advanced Media Controller — Progress Bar Theme System

## For users: applying a theme

1. Open **Extensions** → **Advanced Media Controller** → **Progress Bar**
2. Pick any theme from the **Theme** list and click it
3. Optionally upload a GIF/WebP thumb via **Animated Thumb**

## For users: installing a theme someone shared

1. Go to **Progress Bar → Install Theme File** and pick the `.theme.js` file, **or**
2. Drop the file into `~/.local/share/gnome-shell/extensions/media-controller-themes/`

The theme folder is watched live — no restart needed.

## For users: creating your own theme

1. Click **Create New Theme** to save a fully-documented starter file to the themes folder
2. Edit `~/.local/share/gnome-shell/extensions/media-controller-themes/my-custom-theme.theme.js` in any text editor
3. The extension reloads the file automatically whenever you save it
4. Click **Open Themes Folder** to reveal the folder in your file manager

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

### `drawTrack(ctx)` — TrackContext fields

| Field | Type | Description |
|---|---|---|
| `cr` | Cairo context | GPU-composited via Clutter |
| `W`, `H` | number | Canvas width / height (px) |
| `ratio` | 0..1 | Current playback position |
| `offset` | number | Animation counter, +2 every ~33ms |
| `isPlaying` | boolean | Whether playback is active |
| `trackY` | number | Y-center of the track line |
| `margin` | number | Horizontal margin (px) |
| `trackW` | number | Usable track width |
| `fillEnd` | number | X where fill ends (= margin + ratio × trackW) |
| `fillStart` | number | Same as margin |

### `drawThumb(ctx)` — ThumbContext fields

| Field | Type | Description |
|---|---|---|
| `cr` | Cairo context | Same as track ctx but translated to thumb origin |
| `size` | number | Thumb diameter in px (32px in the shell, 28px in prefs preview) |
| `cx`, `cy`, `r` | number | Center x/y, radius |
| `ratio`, `offset`, `isPlaying` | | Same as track |
| `pixbuf` | GdkPixbuf \| null | Current GIF frame when user uploaded a GIF, else null |

The context is **pre-translated** so `(0, 0)` is the top-left of the thumb's bounding box.
`(cx, cy)` is always `(size/2, size/2)`.

### Available globals inside a theme file

- `Cairo` — the full `gi://cairo` namespace (`Cairo.LineCap`, `Cairo.LinearGradient`, etc.)
- `GLib` — GLib utilities
- `THEME_API_VERSION` — integer, currently `1`
- `globalThis._themeGdk.Gdk` — Gdk namespace (for drawing a pixbuf with `Gdk.cairo_set_source_pixbuf`)

### Drawing a GIF pixbuf as the thumb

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
    // fallback drawing when no GIF
},
```

### Sharing your theme

Zip up (or just share) the single `.theme.js` file. Users drag it onto **Install Theme File**
or drop it into their `~/.local/share/gnome-shell/extensions/media-controller-themes/` folder.

### GNOME compatibility

The theme engine runs inside a `St.DrawingArea` → Cairo path, which is Clutter-composited
and therefore fully GPU-accelerated on all GNOME 40–50 compositors.
No GdkWindow, no GTK drawing, no WebGL — all rendering is done through the same
`gi://cairo` + `gi://Clutter` stack that GNOME Shell itself uses.

### Review guideline compliance

- No `eval()` — themes are loaded via `new Function(...)` with an explicit allowlist of safe globals
- No network access inside themes
- All GLib sources created by the engine are removed in `ThemeEngine.destroy()`
- `ProgressSlider.destroy()` calls `themeEngine.destroy()` before `super.destroy()`
- Settings signal handlers are disconnected by ID in `destroy()`
- All `GLib.source_remove` calls are guarded by null-checks