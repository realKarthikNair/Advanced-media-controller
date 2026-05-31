# Advanced Media Controller — Progress Bar Theme System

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
2. Drop the `.theme.js` file into `~/.local/share/gnome-shell/extensions/Advanced-media-controller-themes/`

**Folder theme (with metadata and optional thumb):**

1. Go to **Progress Bar → Install Theme Folder** and pick the folder, **or**
2. Copy the entire folder into `~/.local/share/gnome-shell/extensions/Advanced-media-controller-themes/`

The themes folder is watched live — no shell restart needed.

---

## For users: creating your own theme

1. Click **Create New Theme** — a starter `.theme.js` is written to the themes folder
2. Open `~/.local/share/gnome-shell/extensions/Advanced-media-controller-themes/my-custom-theme.theme.js` in any text editor
3. The extension reloads the file automatically on every save
4. Click **Open Themes Folder** to reveal the directory in your file manager
5. Click **Theme Authoring Guide** in the Theme section to reopen this document

---

## Theme API reference

A theme is a plain JavaScript object assigned to a variable named `theme` at the top level of a `.theme.js` file.

```js
const theme = {
    id: "my-theme",        // unique slug, lowercase, no spaces — used as the settings key
    label: "My Theme",     // display name shown in the UI
    author: "Your Name",
    version: "1.0",
    description: "One-line description shown in the info dialog",
    repoUrl: "https://github.com/you/my-theme",

    drawTrack(ctx) { /* required */ },
    drawThumb(ctx) { /* optional */ },
};
```

The file must not use `export` — the engine loads it with `new Function(...)`.

---

### `drawTrack(ctx)` — TrackContext fields

| Field | Type | Description |
|---|---|---|
| `cr` | Cairo context | GPU-composited via Clutter |
| `W`, `H` | number | Full canvas width / height in px |
| `ratio` | 0..1 | Current playback position, clamped |
| `offset` | number | Animation counter — increments by 2 every ~33 ms, wraps at 10 000 |
| `isPlaying` | boolean | `true` when a track is actively playing |
| `trackY` | number | Y-centre of the track line |
| `margin` | number | Horizontal margin in px (= thumb radius + 2) |
| `trackW` | number | Usable track width (= `W − margin × 2`) |
| `fillStart` | number | X coordinate where the fill begins (= `margin`) |
| `fillEnd` | number | X coordinate where the fill ends (= `margin + ratio × trackW`) |

---

### `drawThumb(ctx)` — ThumbContext fields

| Field | Type | Description |
|---|---|---|
| `cr` | Cairo context | Translated so (0, 0) is the top-left of the thumb bounding box |
| `size` | number | Thumb diameter in px — **32 px** in the shell, **28 px** in the prefs preview |
| `cx`, `cy` | number | Centre of the thumb — always `size / 2` |
| `r` | number | Radius — always `size / 2 − 1` |
| `ratio` | 0..1 | Same playback position as the track |
| `offset` | number | Same animation counter as the track |
| `isPlaying` | boolean | Same as track |
| `pixbuf` | GdkPixbuf \| null | Current GIF/WebP frame when the user has set one, else `null` |

`drawThumb` is **optional** — omit it entirely and no thumb is drawn.

---

### Available globals inside a theme file

These names are injected by the engine. They are the only external symbols available — themes run in a strict sandbox with no access to the DOM, shell internals, or the filesystem.

| Name | What it is |
|---|---|
| `Cairo` | Full `gi://cairo` namespace — `Cairo.LinearGradient`, `Cairo.RadialGradient`, `Cairo.LineCap`, `Cairo.LineJoin`, etc. |
| `GLib` | GLib utilities — e.g. `GLib.get_monotonic_time()` for seeding RNG, `GLib.PRIORITY_DEFAULT` |
| `THEME_API_VERSION` | Integer, currently `1` — check this if you need to guard version-specific code |
| `globalThis._themeGdk` | Object with `{ Gdk }` — only needed to paint a pixbuf onto the Cairo context |

> **No `eval()`, no network, no other GI imports.** Only the four names above are in scope.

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
    // fallback drawing when no animated thumb is set
    cr.save();
    cr.setSourceRGBA(1, 1, 1, 0.9);
    cr.arc(cx, cy, r, 0, Math.PI * 2);
    cr.fill();
    cr.restore();
},
```

The pixbuf is already **scaled to `size × size` pixels** by the engine before it is passed in — no scaling needed in your code.

---

## Theme file formats

### Single-file theme

A single `.theme.js` file placed directly inside the themes folder. All metadata comes from fields on the `theme` object (`id`, `label`, `author`, `version`, `description`, `repoUrl`).

```
Advanced-media-controller-themes/
└── my-theme.theme.js
```

This is the simplest format. The filename does not need to match the `id` field, but it is good practice to keep them in sync.

---

### Folder theme (with metadata and optional bundled thumb)

```
my-theme/
├── metadata.json            required
├── my-theme.theme.js        required — or theme.js, or any *.theme.js
├── thumb.gif                optional — auto-discovered
└── preview.png              optional — fallback preview image
```

The folder name becomes the install directory name. It does not have to match the theme `id`, but again, keeping them consistent avoids confusion.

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

If `thumb` is omitted the engine searches the folder for the first file named `thumb.gif`, `thumb.webp`, `thumb.png`, `preview.gif`, or `preview.png` — in that order.

A folder theme must contain both `metadata.json` **and** at least one `.theme.js` file, or the install is rejected.

---

## Step-by-step: writing your first theme

### 1. Start from the built-in template

In the extension preferences, go to **Progress Bar → Create New Theme**. This writes a working starter file to `~/.local/share/gnome-shell/extensions/Advanced-media-controller-themes/my-custom-theme.theme.js` and opens an editor prompt.

### 2. Understand the coordinate system

```
┌────────────────────────────────────────────────────┐  H px
│  margin                              margin         │
│   │←─────────────── trackW ───────────────→│       │
│   │◀══════════════╗          ·              │       │
│   fillStart    fillEnd    trackY             │       │
└────────────────────────────────────────────────────┘
   0                                           W px
```

- Draw the **unfilled track** from `margin` to `margin + trackW`
- Draw the **filled portion** from `fillStart` to `fillEnd`
- `trackY` is vertically centred — `H / 2` at runtime

### 3. Minimal working track

```js
const theme = {
    id: "my-theme",
    label: "My Theme",
    author: "Your Name",
    version: "1.0",

    drawTrack(ctx) {
        const { cr, margin, trackY, trackW, fillEnd, ratio } = ctx;
        const h = 4;
        const r = 2;
        const ty = trackY - h / 2;
        const PI = Math.PI;

        function roundedRect(x, y, w) {
            cr.newPath();
            cr.arc(x + r,     ty + r,     r, PI,       3 * PI / 2);
            cr.arc(x + w - r, ty + r,     r, 3 * PI / 2, 0);
            cr.arc(x + w - r, ty + h - r, r, 0,         PI / 2);
            cr.arc(x + r,     ty + h - r, r, PI / 2,    PI);
            cr.closePath();
        }

        cr.save();

        cr.setSourceRGBA(1, 1, 1, 0.15);
        roundedRect(margin, ty, trackW);
        cr.fill();

        if (ratio > 0) {
            const fillW = Math.max(h, fillEnd - margin);
            cr.setSourceRGBA(0.2, 0.6, 1.0, 1.0);
            roundedRect(margin, ty, fillW);
            cr.fill();
        }

        cr.restore();
    },
};
```

### 4. Add animation

`offset` increments by 2 every ~33 ms, so `Math.sin(offset * k)` gives a smooth oscillation. The frequency `k` controls speed — smaller values = slower.

```js
drawTrack(ctx) {
    const { cr, margin, trackY, trackW, fillEnd, ratio, offset } = ctx;
    const pulse = Math.sin(offset * 0.1) * 0.5 + 0.5;   // 0..1 oscillation

    // use `pulse` to animate glow radius, colour alpha, fill width, etc.
},
```

### 5. Add a thumb

```js
drawThumb(ctx) {
    const { cr, cx, cy, r, offset } = ctx;
    const pulse = Math.sin(offset * 0.15) * 0.5 + 0.5;

    cr.save();

    const glow = new Cairo.RadialGradient(cx, cy, 0, cx, cy, r + 6 + pulse * 4);
    glow.addColorStopRGBA(0,   0.3, 0.8, 1.0, 0.8);
    glow.addColorStopRGBA(0.6, 0.1, 0.5, 1.0, 0.2);
    glow.addColorStopRGBA(1,   0,   0,   0,   0);
    cr.setSource(glow);
    cr.arc(cx, cy, r + 6 + pulse * 4, 0, Math.PI * 2);
    cr.fill();

    cr.setSourceRGBA(0.2, 0.6, 1.0, 1.0);
    cr.arc(cx, cy, r, 0, Math.PI * 2);
    cr.fill();

    cr.restore();
},
```

### 6. Live-reload while editing

The extension watches the themes folder with `Gio.FileMonitor`. Every time you save the file the theme reloads instantly — no need to restart GNOME Shell or close the preferences window.

### 7. Upgrade to a folder theme

Once your theme is working, wrap it into the folder format to add a `metadata.json` and an optional bundled thumb GIF:

```
my-theme/
├── metadata.json
├── my-theme.theme.js
└── thumb.gif
```

---

## Cairo drawing quick reference

The Cairo context (`cr`) follows the standard Cairo API exposed through GJS. All coordinates are in pixels.

```js
// Solid colour
cr.setSourceRGBA(r, g, b, a);          // 0..1 each

// Linear gradient (x0,y0) → (x1,y1)
const g = new Cairo.LinearGradient(x0, y0, x1, y1);
g.addColorStopRGBA(offset, r, g, b, a); // offset 0..1
cr.setSource(g);

// Radial gradient inner circle cx,cy,r0 → outer cx,cy,r1
const g = new Cairo.RadialGradient(cx, cy, r0, cx, cy, r1);
g.addColorStopRGBA(0, r, g, b, a);
cr.setSource(g);

// Paths
cr.moveTo(x, y);
cr.lineTo(x, y);
cr.arc(cx, cy, radius, startAngle, endAngle);  // angles in radians
cr.closePath();

// Painting
cr.fill();
cr.stroke();
cr.paint();                             // fills the entire clip region

// Clip
cr.save();
cr.arc(cx, cy, r, 0, Math.PI * 2);
cr.clip();
// ... draw inside the clip ...
cr.restore();                           // always restore after clip

// Line style
cr.setLineWidth(px);
cr.setLineCap(Cairo.LineCap.ROUND);
cr.setLineJoin(Cairo.LineJoin.ROUND);
```

> **Always balance `cr.save()` / `cr.restore()`** — the Cairo context is shared across the entire draw call. Leaving state on the stack corrupts subsequent drawing.

---

## Publishing on GitHub

### Repository structure

For a single-file theme the repository can contain just one file at the root:

```
your-repo/
└── my-theme.theme.js
```

For a folder theme, place the theme folder at the repository root:

```
your-repo/
├── README.md
├── my-theme/
│   ├── metadata.json
│   ├── my-theme.theme.js
│   └── thumb.gif
└── preview.png          optional screenshot for the README
```

The extension's URL installer downloads `https://github.com/user/repo/archive/refs/heads/main.zip`, extracts it, and scans up to 4 directories deep for a valid theme folder (`metadata.json` + `.theme.js`).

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

The [sanjai-shaarugesh/matrix](https://codeberg.org/sanjai-shaarugesh/matrix) repository is an example of a **flat folder theme**: all files live directly at the repository root with no subfolder, and the installer finds them correctly:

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

The installer supports any HTTPS URL that points to:

- A **zip archive** containing at least one `metadata.json` + `.theme.js` anywhere up to 4 directories deep
- A **tar.gz archive** with the same requirement  
- A **direct `.theme.js` URL** reachable over HTTPS

Forgejo and Gitea instances (self-hosted or otherwise) use the same archive URL pattern as Codeberg:  
`https://your-instance.example.com/user/repo/archive/main.zip`

GitLab (gitlab.com or self-hosted) archive URL pattern:  
`https://gitlab.com/user/repo/-/archive/main/repo-main.zip`

Paste any of these directly into **Install from URL** and the extension handles the rest.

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

All fields are optional and fall back to values declared inside the `.theme.js` object itself (`id`, `label`, `author`, `version`, `description`, `repoUrl`).

### `.theme.js` identity fields

```js
const theme = {
    id:          "my-theme",        // must be unique — used as the GSettings key
    label:       "My Theme",        // shown in the theme picker list
    author:      "Your Name",
    version:     "1.0",
    description: "Short description",
    repoUrl:     "https://github.com/you/my-theme",
    // ...
};
```

The `id` must be a string with no spaces. If two installed themes share the same `id`, only the first one loaded is kept. Choose something specific — e.g. `"matrix-rain-sanjai"` rather than `"matrix"`.

### Versioning

Use `MAJOR.MINOR` semver. The extension shows the version in the theme list subtitle and in the info dialog. Bump the version in both `metadata.json` and the `.theme.js` when you publish an update.

---

## Listing your theme in the community index

To have your theme appear in the **Browse Community Themes** link inside the extension:

1. Open a pull request or issue on the main extension repository at  
   `https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller`
2. Add an entry to `THEMES.md` in the format:

```markdown
| [My Theme](https://codeberg.org/you/my-theme) | Your Name | Matrix digital rain | [Install](https://codeberg.org/you/my-theme) |
```

The table columns are: **Name / Link**, **Author**, **Description**, **Install URL**.

---

## GNOME compatibility

The theme engine renders inside a `St.DrawingArea` → Cairo path composited by Clutter — the same GPU-accelerated stack GNOME Shell itself uses. No GdkWindow, no GTK drawing, no WebGL.

Fully supported on **GNOME 40 through 50**.

The `THEME_API_VERSION` constant is currently `1`. If the API gains breaking changes in a future release, the version will be incremented and the engine will warn about incompatible themes rather than silently misbehaving. You can guard version-specific code like this:

```js
const theme = {
    id: "my-theme",
    label: "My Theme",

    drawTrack(ctx) {
        if (typeof THEME_API_VERSION !== "undefined" && THEME_API_VERSION < 1) return;
        // ...
    },
};
```

---

## Review guideline compliance

- No `eval()` — themes execute via `new Function(...)` with an explicit allowlist of safe globals
- No network access inside themes — the sandbox receives no `fetch`, `XMLHttpRequest`, or GI imports beyond `Cairo` and `GLib`
- All GLib timeout sources created by the engine are removed in `ThemeEngine.destroy()`
- `ProgressSlider.destroy()` calls `themeEngine.destroy()` before `super.destroy()`
- Settings signal handlers are stored by ID and disconnected in `destroy()`
- All `GLib.source_remove()` calls are guarded by null-checks
- The directory file monitor is cancelled and nulled in `ThemeEngine.destroy()`
- Network downloads happen only in the prefs process via `Gio.File.load_contents_async` — never in the shell process
- Archive extraction uses `Gio.Subprocess` (async, guarded by `Gio.Cancellable`) — no shell injection, no privileged processes
- Temp directories are always cleaned up in a `finally` block regardless of success or failure
- The `Gio.Cancellable` used during download is cancelled if the prefs window is closed mid-flight