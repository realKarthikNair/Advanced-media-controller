> Fork of https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller, which I forked on Dec 30 2026 to fix the log flooding after every screen lock.

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="icons/media-logo.png">
  <source media="(prefers-color-scheme: light)" srcset="icons/media-logo.png">
  <img src="icons/media-logo.png" alt="Advanced Media Controller Icon" width="128">
</picture>

# Advanced Media Controller

### A GNOME Shell extension I got tired of not having

_MPRIS media controls that actually look like they belong in your panel, not bolted onto it_

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![Made with GJS](https://img.shields.io/badge/Made%20with-GJS-orange.svg)](https://gjs.guide/)
[![JavaScript](https://img.shields.io/badge/Language-JavaScript-yellow.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)

[Features](#features) • [Install](#install) • [Using it](#using-it) • [Themes](#themes) • [Contributing](#contributing)

</div>

---

I wanted a media widget on my panel that didn't look like a debug overlay. Most MPRIS applets either show a wall of text or a single tiny play button and call it a day. This one has album art, a vinyl spin animation if you're into that kind of thing, and it actually handles having five browser tabs playing audio at once without falling over. Built it for myself first, cleaned it up enough to share.

---

## Features

### It doesn't look like a GNOME extension from 2015

- Real album art, rendered properly, not squished into a 24px box
- Transitions that don't stutter when you skip tracks fast
- Matches your shell theme instead of fighting it
- Dark and light both get equal attention — I'm not just slapping `#fff` on everything and calling it "light mode support"

<div align="center">

<table>
<tr>
<td align="center" width="50%">
<details open>
<summary><b>🌙 Dark Theme</b></summary>
<br>
<img width="100%" alt="Beautiful media controls integrated seamlessly into GNOME Shell — dark theme" src="img/img.png">
</details>
</td>
<td align="center" width="50%">
<details open>
<summary><b>☀️ Light Theme</b></summary>
<br>
<img width="100%" alt="Beautiful media controls integrated seamlessly into GNOME Shell — light theme" src="img/img-l.png">
</details>
</td>
</tr>
</table>

<br>
<em>Same widget, two themes, zero compromise either direction.</em>
</div>

### 🎛️ The controls you'd expect, none of the ones you wouldn't

- ▶️ Play / pause
- ⏭️ Next / ⏮️ Previous
- 🔀 Shuffle
- 🔁 Repeat (off, track, playlist — the usual three states)
- 🎚️ A seek bar that actually drags smoothly instead of jumping in increments
- 🎵 Artist / title / album shown without truncating into nonsense

<div align="center">

<table>
<tr>
<td align="center" width="50%">
<details open>
<summary><b>🌙 Dark Theme</b></summary>
<br>
<img width="100%" alt="Beautiful media controls integrated seamlessly into GNOME Shell — dark theme" src="img/img5.gif">
</details>
</td>
<td align="center" width="50%">
<details open>
<summary><b>☀️ Light Theme</b></summary>
<br>
<img width="100%" alt="Beautiful media controls integrated seamlessly into GNOME Shell — light theme" src="img/img5.gif">
</details>
</td>
</tr>
</table>

<br>
<em>Top-panel controls — no popup needed for the basics.</em>
</div>

### Immersive theme

New in this release: a theme that puts the album art front and center. It's meant for when you want the player to feel like a proper now-playing screen instead of a widget.

<video src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/d2b49212-1fd1-4950-b21a-c230adcd7bfb" title="Immersive Theme" controls autoplay loop muted playsinline></video>

### Animated progress slider and themes

The progress slider is now drawn by a small theme engine, so it can be more than a line with a dot on it. You can pick from the installed themes, drop in your own animated thumb, or switch back to the plain GTK slider if you'd rather keep things boring.

Themes are just a folder with a `.theme.js` file in it, which means you can make your own and install it straight from a URL. Details are in [Themes](#themes) below.

## Screenshots

<div align="center">

<table>
<thead>
<tr>
<th align="center">Preview 1</th>
<th align="center">Preview 2</th>
<th align="center">Preview 3</th>
</tr>
</thead>
<tbody>
<tr>
<td width="33%" align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/daf3e7db-17da-40ee-90ca-dadcd64bdb33" alt="Animated Progress Slider" width="100%"></td>
<td width="33%" align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/b0773148-815c-4ee6-a19c-742bf975a065" alt="Custom Animated Theme Engine" width="100%"></td>
<td width="33%" align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/ae4450fa-c30b-4411-a5e4-8b6e9f01b4ae" alt="Preview 3" width="100%"></td>
</tr>
<tr>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/57797a84-9c4c-4cc6-a422-a0e1e8b7f569" alt="Preview 4" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/d032fd09-6bd8-4c5c-87bd-462f10282c1a" alt="Preview 5" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/42f24431-ca81-4ea0-9c94-d0070413809e" alt="Preview 6" width="100%"></td>
</tr>
<tr>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/12beb675-313f-4acb-9076-50278dde06d1" alt="Preview 7" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/c45df727-62bf-4958-8536-f1d5b233cc04" alt="Preview 8" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/2839406e-d6b9-43d7-9074-324c5319cfd3" alt="Preview 9" width="100%"></td>
</tr>
<tr>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/a052aefc-0d42-4fb9-8dab-9d4ff034f476" alt="Preview 10" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/6d636e7f-496c-44ac-97ad-7496d5957706" alt="Preview 11" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/a3a88387-0af0-49a9-b50d-ca65d22a9742" alt="Preview 12" width="100%"></td>
</tr>
<tr>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/ad6c3f68-b28d-4856-a2c3-61da68302819" alt="Preview 13" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/1c856661-8c5f-4dea-9c19-8b01ba0ed51f" alt="Preview 14" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/bd4ea03b-ea9c-4132-9af7-3cdef17fc55e" alt="Preview 15" width="100%"></td>
</tr>
<tr>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/7042a9a1-91d2-4b88-8d8f-251c7ddd610b" alt="Preview 16" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/23a029fb-3456-4399-84a1-0ce7e17c5f0f" alt="Preview 17" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/13711622-8432-478c-9e7e-d66121586035" alt="Preview 18" width="100%"></td>
</tr>
<tr>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/9192a814-b8d5-48b5-89d8-33aae68ff6be" alt="Preview 19" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/15f3a532-f24a-4b1f-ac8a-e7b120e86b66" alt="Preview 20" width="100%"></td>
<td align="center"><img src="https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/07632399-085a-41e1-957b-92dd8dd1fa09" alt="Preview 21" width="100%"></td>
</tr>
</tbody>
</table>

</div>

### Multiple players, no flickering, no confusion

This is the part that actually took effort. If you've got Spotify running and three YouTube tabs open in Firefox, most MPRIS clients either pick one at random or just break. This one tracks every player independently and lets you flip between them.

- 🦊 Firefox — each tab is its own MPRIS source, handled correctly
- 🌐 Chrome / Chromium — same deal
- 🦁 Brave — tested, works
- 🔵 Edge — also tested, also works

<div align="center">

<table>
<tr>
<td align="center" width="50%">
<details open>
<summary><b>🌙 Dark Theme</b></summary>
<br>
<img width="100%" alt="Beautiful media controls integrated seamlessly into GNOME Shell — dark theme" src="img/img10.png">
</details>
</td>
<td align="center" width="50%">
<details open>
<summary><b>☀️ Light Theme</b></summary>
<br>
<img width="100%" alt="Beautiful media controls integrated seamlessly into GNOME Shell — light theme" src="img/img-10-l.png">
</details>
</td>
</tr>
</table>

<br>
<em>Switching sources is one click, not a guessing game.</em>
</div>

### The vinyl thing (yes, it spins)

Honestly this started as "what if the album art just spun like a record while something's playing" and I liked it enough to keep it. The artist name rotates with it. Completely optional, lives behind a double-click.

<div align="center">
  <br>
<em>Double-click the album art to toggle the vinyl effect on or off</em>
  <br>
  <br>
<table>
<tr>
<td align="center" width="50%">
<details open>
<summary><b>🌙 Dark Theme</b></summary>
<br>
<img width="100%" alt="Vinyl effect — dark theme" src="img/img9.gif">
</details>
</td>
<td align="center" width="50%">
<details open>
<summary><b>☀️ Light Theme</b></summary>
<br>
<img width="100%" alt="Vinyl effect — light theme" src="img/img9-l.gif">
</details>
</td>
</tr>
</table>

<br>
<em>It's a small thing. It's a fun thing.</em>
</div>

### Settings that don't make you edit a config file by hand

#### Panel position

- Left, center, or right — your call
- Index control if you've got other extensions fighting for the same slot
- Toggle individual pieces (art, label, controls) on or off independently

#### Label behavior

- Custom format string — order artist / title / album / track number however you want them
- Fixed-width or dynamic title length
- Smooth marquee scroll for tracks with names longer than your panel
- Scroll speed and pause-between-loops, both adjustable, because everyone has an opinion on this and I didn't want to pick for you

<div align="center">

<table>
<tr>
<td align="center" width="50%">
<details open>
<summary><b>General section</b></summary>
<br>
<img width="100%" alt="Preferences — General section, panel placement and label options" src="img/img4.png">
</details>
</td>
<td align="center" width="50%">
<details open>
<summary><b>Vinyl Apps section</b></summary>
<br>
<img width="100%" alt="Preferences — Vinyl Apps section, per-app vinyl toggle and saved instances" src="img/img6.png">
</details>
</td>
</tr>
<tr>
<td align="center" width="50%">
<details open>
<summary><b>Appearance section</b></summary>
<br>
<img width="100%" alt="Preferences — Appearance section, theming and visual options" src="img/img7.png">
</details>
</td>
<td align="center" width="50%">
<details open>
<summary><b>About section</b></summary>
<br>
<img width="100%" alt="Preferences — About section, version and links" src="img/img8.png">
</details>
</td>
</tr>
</table>

<br>
<em>Preferences panel — built with GTK4/Libadwaita, not a wall of GSettings keys.</em>
</div>

### Everything it can actually do

- Play / Pause / Stop
- Next / Previous track
- Volume up / down
- Toggle shuffle / repeat
- Pop open the full menu
- Raise or quit the player
- Jump straight to preferences

---

## Install

### Option 1 — GNOME Extensions site (easiest)

It's live on the official site. Click through, flip the toggle, done — no terminal required.

<div align="center">

<a href="https://extensions.gnome.org/extension/9184/advanced-media-controller/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="img/gnome.png">
    <source media="(prefers-color-scheme: light)" srcset="img/gnome.png">
    <img src="img/gnome.png" alt="Get it on GNOME Extensions" height="100">
  </picture>
</a>

</div>

### Option 2 — grab a release zip

Download `advanced-media-controller@sanjai.com.zip` from the [releases page](https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/releases), then:

```bash
gnome-extensions install --force advanced-media-controller@sanjai.com.zip
gnome-extensions enable advanced-media-controller@sanjai.com
```

### Option 3 — build it with make

```bash
git clone https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller.git
cd Advanced-media-controller
make install
make enable
gnome-extensions enable advanced-media-controller@sanjai.com
```

### Option 4 — copy the files yourself

```bash
git clone https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller.git
cd Advanced-media-controller
cp -r . ~/.local/share/gnome-shell/extensions/advanced-media-controller@sanjai.com/
gnome-extensions enable advanced-media-controller@sanjai.com
```

After installing from a zip or from source, GNOME Shell needs a reload to pick it up:

- **X11:** Alt+F2, type `r`, Enter
- **Wayland:** log out and back in (no way around this one, sorry)

---

## Using it

### The 30-second version

1. Install it (see above)
2. Start playing something — Rhythmbox, VLC, a YouTube tab, whatever
3. The controller shows up in your panel on its own, no config needed
4. Click it to open the full popup with everything

### Day to day

- **Panel play button** — quick play/pause without opening anything
- **Click the applet** — full popup: art, seek bar, all the controls
- **Drag the seek bar** — jump to any point in the track
- **Click a player icon** — switch which source you're controlling, if you've got more than one going

---


Want to install custom animated progress bar themes or create your own? I've documented the whole process here:

- **Install and browse themes:** [THEMES.md](https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/src/branch/main/THEMES.md)
- **Theme system documentation:** [THEME_SYSTEM.md](https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/src/branch/main/THEME_SYSTEM.md)

You can install custom themes from supported Git repository URLs, specific theme folders, direct JavaScript file URLs, or theme archives. You can also create your own animated sliders using JavaScript and Cairo. If you enjoy tinkering with GNOME Shell, feel free to build your own animations and share them!

---

## **🎨 Installing a Theme**

Open the Advanced Media Controller preferences, navigate to the **Themes** section, and click **Install Theme from URL**.

![Install a custom animated progress bar theme from a URL](https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/attachments/7d9c35d9-1d14-4008-8d7f-9e46ecf8a0f0)

Paste a supported URL into the installer.

### **🔗 Supported URL Formats**

**1. Git Repository Root URL**

Paste the main URL of a Git repository containing themes, provided the installer supports discovering themes from the repository root.

Example:

`https://codeberg.org/username/my-themes`

**2. Theme Folder URL**

Paste a link to a specific theme directory inside a GitHub, Codeberg, or GitLab repository.

For example, to install the **Sabito** theme, use:

`https://codeberg.org/sanjai-shaarugesh/Demons-slayer-themes/src/branch/main/sabito`

Browse the [Sabito theme folder](https://codeberg.org/sanjai-shaarugesh/Demons-slayer-themes/src/branch/main/sabito).

**3. Direct JavaScript File URL**

If supported by the installer, provide a direct URL to the theme's `.js` file instead of a repository's HTML file-view page.

Example format:

`https://example.com/my-theme.js`

**4. Theme Archive URL**

If supported by the installer, provide a direct link to a `.zip` or `.tar.gz` archive containing the theme files.

Example formats:

- `https://example.com/my-theme.zip`
- `https://example.com/my-theme.tar.gz`

> **Important:** Repository URLs, theme folder URLs, raw JavaScript file URLs, and archive URLs are different formats. Use only the formats supported by the current installer. Repository-root installation requires the installer to discover themes from the repository root.

### **📂 Manual Installation**

You can also manually place theme folders in the extension's themes directory:

```text
~/.local/share/gnome-shell/extensions/advanced-media-controller@sanjai.com/themes/
```

For ready-made themes, visit the [Demons Slayer Themes repository](https://codeberg.org/sanjai-shaarugesh/Demons-slayer-themes).

> **🔒 Security note:** Themes are JavaScript and run with the extension's permissions. Only install themes from sources you trust.

---

## **🛠️ Making Your Own Theme**

A theme is a folder containing two files:

```text
my-theme/
├── metadata.json
└── my-theme.js
```

The theme's JavaScript file is loaded as a plain script, with `Cairo`, `GLib`, and `_API_VERSION` already in scope. It must define a `theme` object containing at least these properties:

- **`id`** — A unique string identifying the theme.
- **`drawTrack`** — The function responsible for drawing the progress slider.

If either property is missing, the extension skips the theme.

### **💻 Minimal JavaScript Example**

```js
const theme = {
    id: "my-theme",

    drawTrack() {
        // Draw your custom slider using Cairo.
    },
};
```

This is a minimal structural example. Refer to an existing theme for the actual drawing arguments and expected implementation.

The easiest way to get started is to explore the existing themes in the [Demons Slayer Themes repository](https://codeberg.org/sanjai-shaarugesh/Demons-slayer-themes). Study the theme source code to understand how `drawTrack` works and what information belongs in `metadata.json`.

Once your theme is ready, place its folder in the themes directory or publish it in a Git repository and install it through **Install Theme from URL**, using a URL format supported by the installer.

---

## **📚 Documentation and Resources**

- **[THEMES.md — Installation and theme collection](https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/src/branch/main/THEMES.md)**
- **[THEME_SYSTEM.md — Theme system and development](https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/src/branch/main/THEME_SYSTEM.md)**
- **[Demons Slayer Themes — Browse custom themes](https://codeberg.org/sanjai-shaarugesh/Demons-slayer-themes)**

Have fun experimenting with animated progress bars, creating your own visual styles, and sharing your themes with the GNOME community!

--- 

## What changed recently

### Immersive mode

- Player tabs stay visible even when the track has no known duration
- Timestamps show whenever `mpris:length` is available, no track ID needed
- If a player doesn't report its position, the extension falls back to a local clock
- The track ID is cached per player, so switching tabs no longer resets the progress bar to `0:00`
- Paused players are read once, so the position where you stopped is kept

### Album art

- Higher-resolution art for Spotify, YouTube Music, Google Images, YouTube, Apple Music and SoundCloud
- High-res cover URLs are tried first, with the original URL as a fallback if the download fails
- Cache filenames come from the high-res URL, so old low-res thumbnails aren't reused
- Missing and zero-byte cached files are ignored and downloaded again
- Cover downloads can be cancelled, and pending ones are cancelled when you change track or the widget is destroyed
- Stale fallback requests can no longer load art after the track has changed
- Local `file://` covers and existing cached files work like before

---

## Supported players

Anything that speaks MPRIS, which is most things at this point:

- 🎵 Rhythmbox
- 🎬 VLC
- 🎧 Spotify
- 🌐 Firefox, Chrome, Brave, Edge — any Chromium or Gecko browser with active media
- 🎼 Lollypop
- 📻 Gapless
- Probably whatever else you're running — open an issue if something doesn't show up

---

## Troubleshooting

### Nothing shows up in the panel

1. Confirm it's actually enabled: `gnome-extensions list` — look for `advanced-media-controller@sanjai.com`
2. Is something actually playing? No active player, no widget — that's intentional, not a bug
3. Reload the shell (Alt+F2, `r`, Enter — X11 only, Wayland users log out)
4. Tail the logs if it's still not showing: `journalctl -f -o cat /usr/bin/gnome-shell`

### Buttons don't do anything

- Double-check your player actually implements MPRIS — most do, but not all
- Restart the player itself first, it's usually that
- Peek at the extension settings for anything conflicting

### A theme won't install from a URL

- Make sure the link points at a repo, a folder, a `.theme.js` file or an archive
- The theme folder needs both a `metadata.json` and a `.theme.js` file
- Check the logs with `journalctl -f -o cat /usr/bin/gnome-shell` while you try it

If none of that fixes it, open an issue with your GNOME Shell version and what player you're using — "it's broken" without details is hard to act on.

---

## Contributing

Bug reports, feature requests, docs fixes, UI polish, translations, actual code — all of it is welcome. I'm one person maintaining this in spare time, so PRs genuinely help.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR — it's short, mostly just "how to file an issue that I can actually act on."

---

## License

GPL-3.0. Full text in [LICENSE](LICENSE).

---

## Support

This is a free-time project — no company behind it, no funding, just me fixing bugs after work. If it's useful to you:

- ⭐ Star the repo — costs nothing, helps visibility
- 🐛 File bugs when you hit them
- 💡 Suggest features, even half-baked ones
- 🌍 Translate it if your language isn't covered
- ☕ Or just throw a few bucks at the coffee fund below, entirely optional

<div align="center">

### Support development

<table>
<tr>
<td align="center" width="33%">

<!-- Ko-fi -->
<a href="https://ko-fi.com/sanjai_shaarugesh" target="_blank">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="icons/kofi_symbol.webp">
    <source media="(prefers-color-scheme: light)" srcset="icons/kofi_symbol.webp">
    <img src="icons/kofi_symbol.webp" alt="Ko-fi" height="45">
  </picture>
</a>

<br>
<strong>Ko-fi</strong>
<br><br>

<a href="https://ko-fi.com/sanjai_shaarugesh" target="_blank">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="icons/qr-kofi.png">
    <source media="(prefers-color-scheme: light)" srcset="icons/qr-kofi.png">
    <img width="100%" src="icons/qr-kofi.png" alt="Ko-fi QR" style="border-radius: 12px;">
  </picture>
</a>

</td>
<td align="center" width="33%">

<!-- Buy Me a Coffee -->
<a href="https://buymeacoffee.com/sanjai" target="_blank">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="icons/bmc_white.svg">
    <source media="(prefers-color-scheme: light)" srcset="icons/bmc.svg">
    <img src="icons/bmc.svg" alt="Buy Me A Coffee" height="45">
  </picture>
</a>

<br>
<strong>Buy Me a Coffee</strong>
<br><br>

<a href="https://buymeacoffee.com/sanjai" target="_blank">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="icons/bmc_qr.png">
    <source media="(prefers-color-scheme: light)" srcset="icons/bmc_qr.png">
    <img width="100%" src="icons/bmc_qr.png" alt="Buy Me A Coffee QR" style="border-radius: 12px;">
  </picture>
</a>

</td>
<td align="center" width="33%">

<!-- Liberapay -->
<a href="https://liberapay.com/sanjai" target="_blank">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="icons/liberapay_logo_white-on-yellow.svg">
    <source media="(prefers-color-scheme: light)" srcset="icons/liberapay_logo_black-on-yellow.svg">
    <img src="icons/liberapay_logo_black-on-yellow.svg" alt="Liberapay" height="45">
  </picture>
</a>

<br>
<strong>Liberapay</strong>
<br><br>

<a href="https://liberapay.com/sanjai" target="_blank">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="icons/qr-liberapay.png">
    <source media="(prefers-color-scheme: light)" srcset="icons/qr-liberapay.png">
    <img width="100%" src="icons/qr-liberapay.png" alt="Liberapay QR" style="border-radius: 12px;">
  </picture>
</a>

</td>
</tr>
</table>

<br>

<sub><i>Whatever you can spare keeps this maintained. No pressure either way.</i></sub>

</div>

---

## Credits

### Built on

- **MPRIS** — the D-Bus spec that makes any of this possible in the first place
- **GNOME Shell** — for being extensible enough to let weird little projects like this exist

### Stack

- JavaScript (GJS)
- GNOME Shell's extension API
- D-Bus
- GTK4 / Libadwaita for the preferences UI
- An unreasonable amount of coffee

<div align="center">

<a href="https://extensions.gnome.org/extension/9184/advanced-media-controller/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="img/gnome.png">
    <source media="(prefers-color-scheme: light)" srcset="img/gnome.png">
    <img src="img/gnome.png" alt="Get it on GNOME Extensions" height="100">
  </picture>
</a>

</div>

### Thanks

- The GNOME community generally — extensions wouldn't be a thing without the platform work
- Everyone who's opened an issue, however small
- Anyone who tested an early build and told me what was broken instead of just uninstalling silently

---

## Contact

- **Issues**: [Codeberg Issues](https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/issues)
- **Discussions**: use the issue tracker with a `question` label — Codeberg doesn't have a separate discussions tab

---

## What's next

Roughly in the order I'll get to them, no promises on timing:

- [ ] 🌍 More language coverage
- [ ] 🎛️ Some kind of EQ control, if I can make it not feel bolted-on
- [ ] 🔊 Per-player volume, independent of system volume
- [ ] 📊 Basic playback stats (mostly because I'm curious what I actually listen to)
- [ ] 🎨 More themes for the progress slider
- [ ] ⌨️ Keyboard shortcuts for the common actions

Got an idea that's not on here? Open an issue — that's literally what decides the order.

---

<div align="center">

[![Translation status](https://hosted.weblate.org/widget/advanced-media-controller/advanced-media-controller/multi-green.svg)](https://hosted.weblate.org/engage/advanced-media-controller/)

</div>

<div align="center">

**If this saved you from another janky media applet, a star helps other people find it too.**

---

Built by [Sanjai Shaarugesh](https://codeberg.org/sanjai-shaarugesh) — mostly late at night, mostly with coffee.

</div>