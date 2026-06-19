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

[Features](#features) • [Install](#install) • [Using it](#using-it) • [Screenshots](#-screenshots) • [Contributing](#contributing)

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

### The controls you'd expect, none of the ones you wouldn't

- Play / pause
- Next / previous
- Shuffle
- Repeat (off, track, playlist — the usual three states)
- A seek bar that actually drags smoothly instead of jumping in increments
- Artist / title / album shown without truncating into nonsense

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
<em>It's a small thing. It's a fun thing.</em>
</div>

<br>
<br>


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
<img width="100%" alt="Beautiful media controls integrated seamlessly into GNOME Shell — dark theme" src="img/img9.gif">
</details>
</td>
<td align="center" width="50%">
<details open>
<summary><b>☀️ Light Theme</b></summary>
<br>
<img width="100%" alt="Beautiful media controls integrated seamlessly into GNOME Shell — light theme" src="img/img9-l.gif">
</details>
</td>
</tr>
</table>

<br>
<em>Double-click toggles it. That's the whole interaction.</em>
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

### Option 2 — clone it yourself

```bash
# grab the repo
git clone https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller.git
cd Advanced-media-controller

# drop it into your extensions folder
cp -r . ~/.local/share/gnome-shell/extensions/Advanced-media-controller/

# reload GNOME Shell
# X11: Alt+F2 → type 'r' → Enter
# Wayland: log out, log back in (no way around this one, sorry)

# enable it
gnome-extensions enable advanced-media-controller@sanjai.com
```

### Option 3 — grab a release zip

```bash
# pull the latest packaged release
wget https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/releases/latest/download/Advanced-media-controller.zip

# install it
gnome-extensions install Advanced-media-controller.zip

# enable it
gnome-extensions enable advanced-media-controller@sanjai.com
```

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
- [ ] 🎨 A couple of alternate visual themes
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