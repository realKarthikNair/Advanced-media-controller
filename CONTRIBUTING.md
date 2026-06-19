<div align="center">
<img src="icons/media-logo.png" alt="icon" width="128">
   
# 🤝 Contributing to Advanced Media Controller

Thanks for wanting to help make this extension better! 🎉


---

</div>

## 🚀 Quick Start

### For Bug Reports 🐛

Found a bug? Here's what we need:

1. **What happened** vs **what you expected**
2. **Steps to reproduce** the issue
3. **Your system info**: GNOME version, media player you're using
4. **Logs** (if possible): 
   ```bash
   journalctl -f -o cat /usr/bin/gnome-shell | grep "Media Controls"
   ```

**Example:**
```
Bug: Extension crashes when I switch from Spotify to Firefox

Steps:
1. Play music on Gapless
2. Open YouTube in Firefox
3. Extension disappears

Expected: Should show both players

System: GNOME 49, Gapless Flatpak app 
```

### For Feature Ideas 💡

Got a cool idea? Tell us:

1. **What problem** would this solve?
2. **How it should work**
3. **Why it's useful** to others

**Example:**
```
Feature: Volume slider in the popup

Why: I want to adjust volume without opening the media player

How: Add a slider below the seek bar (like GNOME's volume control)
```

---

## 💻 Code Contributions

### First Time?

1. **Fork** this repo on codeberg
2. **Clone** your fork:
   ```bash
   git clone https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller
   ```
3. **Install** for testing:
   ```bash
   cd advanced-media-controller
   ln -s $(pwd) ~/.local/share/gnome-shell/extensions/advanced-media-controller@sanjai.com
   glib-compile-schemas schemas/
   gnome-extensions enable advanced-media-controller@sanjai.com
   ```
4. **Restart GNOME** (Alt+F2, type `r`) / **Wayland** (logout and login again) / 
    - bash 
    ```
    dbus-run-session gnome-shell --devkit --wayland
```

### Making Changes

1. **Create a branch**:
   ```bash
   git checkout -b fix/my-bug-fix
   # or
   git checkout -b feature/my-cool-feature
   ```

2. **Make your changes**

3. **Test everything**:
   - ✅ Does it still work with Gapless?
   - ✅ Does it work with multiple players?
   - ✅ No errors in logs?

4. **Commit**:
   ```bash
   git add .
   git commit -m "Fix: Crash when switching players"
   ```

5. **Push**:
   ```bash
   git push origin fix/my-bug-fix
   ```

6. **Open a Pull Request** on codeberg

---

## 🎨 Important Code Rules

### ⚠️ CRITICAL: Prevent System Logout

**Always clean up D-Bus proxies properly:**

```javascript
// ✅ GOOD
class PlayerProxy {
    constructor() {
        this.isDestroyed = false;
    }

    onDestroy() {
        if (this.isDestroyed) return;
        this.isDestroyed = true;
        
        // Disconnect signals
        if (this.signalId) {
            this.proxy.disconnectSignal(this.signalId);
        }
        
        // Dispose proxy
        if (this.proxy) {
            this.proxy.run_dispose();
        }
    }
}

// ❌ BAD: Missing cleanup = SYSTEM LOGOUT!
```

### 🚫 Never Use Browser Storage

```javascript
// ❌ NEVER DO THIS
localStorage.setItem('key', 'value');  // Causes extension to fail!

// ✅ DO THIS INSTEAD
const settings = this.getSettings();
settings.set_string('key', 'value');
```

### ✅ Always Check Destroyed State

```javascript
// ✅ GOOD
if (this.isDestroyed) return;
doSomething();

// ❌ BAD: Operating on destroyed objects
doSomething();  // Can crash!
```

---

## 📁 Project Structure

```
advanced-media-controller/
├── extension.js          # Main extension code
├── prefs.js             # Settings window
├── utils/
│   ├── indicator.js        # panel indicator code
│   └── mpris.js    # D-Bus helpers
│   └── ui.js 
├── schemas/             # Settings definitions
    └── org.gnome.shell.extensions.advanced-media-controller.gschema.xml            # GTK interface files
├── stylesheet.css
```

**Files you'll likely edit:**
- `extension.js` - Adding features
- `prefs.js` - Adding settings
- `utils.js/ui` - UI changes
- `schemas/org.gnome.shell.extensions.advanced-media-controller.gschema.xml` - New settings

---

## 🧪 Testing Checklist

Before submitting, test these:

- [ ] ✅ Works with Gapless (native AND Flatpak)
- [ ] ✅ Works with Firefox/Chrome
- [ ] ✅ Multiple players at once
- [ ] ✅ Enable/disable extension
- [ ] ✅ All settings work
- [ ] ✅ No errors in logs

**View logs:**
```bash
journalctl -f -o cat /usr/bin/gnome-shell
```

---

## 🎯 Common Tasks

### Adding a New Setting

1. **Add to schema** (`schemas/*.gschema.xml`):
```xml
<key name="my-setting" type="b">
    <default>true</default>
    <summary>My Cool Setting</summary>
</key>
```

2. **Compile**:
```bash
glib-compile-schemas schemas/
```

3. **Add UI** in `prefs.js`:
```javascript
this.bindSetting("my-setting", "sr-my-setting", "active");
```

4. **Use in extension.js**:
```javascript
this.mySetting = this.settings.get_boolean("my-setting");
```

### Debugging

**Use Looking Glass** (Alt+F2, type `lg`):
```javascript
// Access extension
let ext = imports.ui.main.extensionManager.lookup('advanced-media-controller@sanjai.com');

// Check current state
ext.extension.playerProxies.size;

// Test something
ext.extension.setActivePlayer();
```

---

## 📝 Pull Request Tips

**Good PR title:**
- ✅ `Fix: Extension crashes with Spotify Flatpak`
- ✅ `Feature: Add volume control slider`
- ❌ `Updated files`

**Good PR description:**
```markdown
## What This Fixes
Extension was crashing when using Spotify Flatpak due to improper 
D-Bus proxy cleanup.

## Changes Made
- Added isDestroyed flag to PlayerProxy
- Properly disconnect signals before destroying
- Call run_dispose() on all proxies

## Testing Done
- ✅ Tested with Spotify Flatpak
- ✅ Tested lock/unlock
- ✅ Tested with multiple players
- ✅ No errors in logs

Fixes #123
```

---

## 🌍 Translations

Help translate to your language:

1. Copy `po/template.pot` to `po/YOUR_LANG.po`
2. Translate strings
3. Test by changing your system language
4. Submit PR

---

## 💖 Support

If you find this extension useful, consider:

- ⭐ **Starring** the repository
- 🐛 **Reporting** bugs
- 💡 **Suggesting** features
- 🌍 **Translating** to your language
- ☕ **Buying me a coffee**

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

## ❓ Need Help?
- **Issues**: [Codeberg Issues](https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/issues)
- **Discussions**: use the issue tracker with a `question` label — Codeberg doesn't have a separate discussions tab

---

## 🎉 Thank You!

Every contribution makes this extension better for everyone!

**Your code** → **Helps thousands of GNOME users** → **You're awesome!** 🌟

---

## 📜 Code of Conduct

Simple rules:
- 🤝 Be respectful
- 💙 Be welcoming to newcomers  
- 🎯 Stay on topic
- ✨ Have fun!

---

<div align="center">

## ⭐ Star History

**Star ⭐ this repository if you find it useful!**



Made with ❤️ by [Sanjai Shaarugesh](https://codeberg.org/sanjai-shaarugesh)

</div>


<div align="center">

**Ready to contribute? Let's do this! 🚀**

[Report Bug](https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/issues) · 
[Suggest Feature](https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/issues) · 


</div>
