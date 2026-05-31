import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import GdkPixbuf from "gi://GdkPixbuf";
import Gdk from "gi://Gdk";
import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";
import { ThemeEngine, normaliseThemeUrl } from "../utils/ThemeEngine.js";

const USER_THEMES_DIR = GLib.build_filenamev([
    GLib.get_user_data_dir(),
    "gnome-shell", "extensions", "Advanced-media-controller-themes",
]);

const THUMB_SIZE = 28;
const PREVIEW_W = 300;
const PREVIEW_H = 48;
const PREVIEW_MARGIN = THUMB_SIZE / 2 + 4;
const TAU = Math.PI * 2;

const SAMPLE_THEME_SRC = `\
const theme = {
    id: "my-custom-theme",
    label: "My Custom Theme",
    author: "Your Name",
    version: "1.0",

    drawTrack(ctx) {
        const { cr, margin, trackY, trackW, fillEnd, ratio, offset } = ctx;
        const pulse = Math.sin(offset * 0.15) * 0.5 + 0.5;
        const th = 4;
        const r = 2;
        const ty = trackY - th / 2;

        cr.save();
        cr.setSourceRGBA(1, 1, 1, 0.12);
        _roundedRect(cr, margin, ty, trackW, th, r);
        cr.fill();

        if (ratio > 0) {
            const fillW = Math.max(th, fillEnd - margin);
            const g = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
            g.addColorStopRGBA(0,   0.1, 0.9, 0.6, 1.0);
            g.addColorStopRGBA(0.5, 0.0, 0.7, 1.0, 1.0);
            g.addColorStopRGBA(1,   0.5, 0.2, 1.0, 1.0);
            cr.setSource(g);
            _roundedRect(cr, margin, ty, fillW + pulse * 2, th, r);
            cr.fill();
        }
        cr.restore();
    },

    drawThumb(ctx) {
        const { cr, cx, cy, r, offset } = ctx;
        const pulse = Math.sin(offset * 0.15) * 0.5 + 0.5;
        cr.save();
        const glow = new Cairo.RadialGradient(cx, cy, 0, cx, cy, r + 8 + pulse * 4);
        glow.addColorStopRGBA(0,   0.3, 0.9, 1.0, 0.8);
        glow.addColorStopRGBA(0.5, 0.0, 0.6, 1.0, 0.3);
        glow.addColorStopRGBA(1,   0.0, 0.3, 0.8, 0.0);
        cr.setSource(glow);
        cr.arc(cx, cy, r + 8 + pulse * 4, 0, Math.PI * 2);
        cr.fill();
        const bg = new Cairo.RadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r);
        bg.addColorStopRGBA(0, 0.6, 1.0, 0.9, 1.0);
        bg.addColorStopRGBA(1, 0.1, 0.5, 0.9, 1.0);
        cr.setSource(bg);
        cr.arc(cx, cy, r, 0, Math.PI * 2);
        cr.fill();
        cr.setSourceRGBA(1, 1, 1, 0.35);
        cr.setLineWidth(1.5);
        cr.arc(cx, cy, r - 0.75, 0, Math.PI * 2);
        cr.stroke();
        cr.restore();
    },
};

function _roundedRect(cr, x, y, w, h, r) {
    const PI = Math.PI;
    cr.newPath();
    cr.arc(x + r,     y + r,     r, PI,         3 * PI / 2);
    cr.arc(x + w - r, y + r,     r, 3 * PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0,           PI / 2);
    cr.arc(x + r,     y + h - r, r, PI / 2,      PI);
    cr.closePath();
}
`;

function _rgbaToHex(rgba) {
    const hex = (v) => Math.round(v * 255).toString(16).padStart(2, "0");
    return `#${hex(rgba.red)}${hex(rgba.green)}${hex(rgba.blue)}`;
}

function _resolveGifPath(extensionDir, filename) {
    if (!extensionDir) return null;
    for (const p of [
        GLib.build_filenamev([extensionDir, "media", filename]),
        GLib.build_filenamev([extensionDir, filename]),
    ]) {
        if (GLib.file_test(p, GLib.FileTest.EXISTS)) return p;
    }
    return null;
}

function _loadFirstFrame(path, size) {
    if (!path) return null;
    try {
        const anim = GdkPixbuf.PixbufAnimation.new_from_file(path);
        const pb = anim.get_static_image();
        return pb ? pb.scale_simple(size, size, GdkPixbuf.InterpType.BILINEAR) : null;
    } catch (_) { return null; }
}

function _buildPreviewArea(width, height) {
    return new Gtk.DrawingArea({
        content_width: width,
        content_height: height,
        hexpand: true,
        vexpand: false,
    });
}

export function buildProgressBarPage(page, settings, extensionDir) {
    GLib.mkdir_with_parents(USER_THEMES_DIR, 0o755);

    const themeEngine = new ThemeEngine(extensionDir);
    themeEngine.setActiveTheme(
        (() => { try { return settings.get_string("progress-theme-id") || "default"; } catch (_) { return "default"; } })()
    );
    let _destroyed = false;
    const _cleanups = [];

    globalThis._themeGdk = { Gdk };
    _cleanups.push(() => { delete globalThis._themeGdk; });

    const _sc = (key, fn) => {
        const id = settings.connect(key, fn);
        _cleanups.push(() => { try { settings.disconnect(id); } catch (_) {} });
    };

    const getCurrentThemeId = () => {
        try { return settings.get_string("progress-theme-id") || "default"; } catch (_) { return "default"; }
    };
    const getCurrentGifPath = () => {
        try { return settings.get_string("progress-gif-path") || ""; } catch (_) { return ""; }
    };
    const getCurrentColor = () => {
        try { return settings.get_string("progress-bar-color") || "#3584e4"; } catch (_) { return "#3584e4"; }
    };
    const getUseSystemColor = () => {
        try { return settings.get_boolean("progress-bar-use-system-color"); } catch (_) { return false; }
    };
    const getUseNativeSlider = () => {
        try { return settings.get_boolean("progress-use-native-slider"); } catch (_) { return false; }
    };

    let previewRatio = 0.48;
    let previewOffset = 0;
    let previewGifPixbuf = null;
    try {
        const initGifPath = getCurrentGifPath();
        if (initGifPath) previewGifPixbuf = _loadFirstFrame(initGifPath, THUMB_SIZE);
    } catch (_) {}

    const previewArea = _buildPreviewArea(PREVIEW_W, PREVIEW_H);

    previewArea.set_draw_func((_widget, cr, W, H) => {
        if (getUseNativeSlider()) {
            const styleCtx = previewArea.get_style_context();
            const color = styleCtx.get_color();
            const fillColor = { r: 0.208, g: 0.518, b: 0.894 };
            if (!getUseSystemColor()) {
                const hex = getCurrentColor();
                try {
                    const rgba = new Gdk.RGBA();
                    if (rgba.parse(hex)) {
                        fillColor.r = rgba.red;
                        fillColor.g = rgba.green;
                        fillColor.b = rgba.blue;
                    }
                } catch (_) {}
            }
            const th = 4;
            const r = 2;
            const margin = PREVIEW_MARGIN;
            const trackW = W - margin * 2;
            const trackY = H / 2;
            const ty = trackY - th / 2;
            const fillEnd = margin + Math.max(0, Math.min(1, previewRatio)) * trackW;
            cr.save();
            cr.setSourceRGBA(color.red, color.green, color.blue, 0.15);
            _roundedRectCr(cr, margin, ty, trackW, th, r);
            cr.fill();
            if (previewRatio > 0) {
                const fillW = Math.max(th, fillEnd - margin);
                cr.setSourceRGBA(fillColor.r, fillColor.g, fillColor.b, 1.0);
                _roundedRectCr(cr, margin, ty, fillW, th, r);
                cr.fill();
            }
            const thumbR = 7;
            cr.setSourceRGBA(fillColor.r, fillColor.g, fillColor.b, 1.0);
            cr.arc(fillEnd, trackY, thumbR, 0, TAU);
            cr.fill();
            cr.restore();
            return;
        }

        const theme = themeEngine.getActiveTheme();
        if (!theme) { cr.$dispose?.(); return; }

        const trackY = H / 2;
        const margin = PREVIEW_MARGIN;
        const trackW = W - margin * 2;
        const fillEnd = margin + Math.max(0, Math.min(1, previewRatio)) * trackW;

        const tctx = {
            cr, W, H,
            ratio: previewRatio,
            offset: previewOffset,
            isPlaying: true,
            trackY, margin, trackW, fillEnd, fillStart: margin,
        };
        try { theme.drawTrack(tctx); } catch (_) {}

        if (typeof theme.drawThumb === "function") {
            const size = THUMB_SIZE;
            const thumbX = margin + Math.max(0, Math.min(1, previewRatio)) * trackW;
            cr.save();
            cr.translate(thumbX - size / 2, trackY - size / 2);
            const tctx2 = {
                cr, size,
                ratio: previewRatio,
                offset: previewOffset,
                isPlaying: true,
                cx: size / 2, cy: size / 2, r: size / 2 - 1,
                pixbuf: previewGifPixbuf,
            };
            try { theme.drawThumb(tctx2); } catch (_) {}
            cr.restore();
        }
    });

    let previewAnimId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
        if (_destroyed) return GLib.SOURCE_REMOVE;
        previewOffset = (previewOffset + 2) % 10000;
        previewArea.queue_draw();
        return GLib.SOURCE_CONTINUE;
    });
    _cleanups.push(() => { if (previewAnimId) { GLib.source_remove(previewAnimId); previewAnimId = null; } });

    const previewGroup = new Adw.PreferencesGroup({
        title: _("Live Preview"),
        description: _("Drag the slider to preview any position"),
    });
    page.add(previewGroup);

    const previewBox = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin_top: 8, margin_bottom: 8 });
    previewBox.append(previewArea);

    const previewSlider = new Gtk.Scale({
        orientation: Gtk.Orientation.HORIZONTAL,
        draw_value: false,
        hexpand: true,
        value_pos: Gtk.PositionType.LEFT,
    });
    previewSlider.set_range(0, 1);
    previewSlider.set_value(previewRatio);
    previewSlider.connect("value-changed", () => { previewRatio = previewSlider.get_value(); });
    previewBox.append(previewSlider);

    const previewRow = new Adw.ActionRow({ activatable: false });
    previewRow.set_child(previewBox);
    previewGroup.add(previewRow);

    const sliderModeGroup = new Adw.PreferencesGroup({
        title: _("Slider Style"),
        description: _("Switch between the themed Cairo renderer and the native GTK slider"),
    });
    page.add(sliderModeGroup);

    const nativeSliderRow = new Adw.ActionRow({
        title: _("Use Native GTK Slider"),
        subtitle: _("Follows your system theme colour automatically; disables all custom themes"),
    });
    const nativeSwitch = new Gtk.Switch({ valign: Gtk.Align.CENTER, active: getUseNativeSlider() });
    nativeSwitch.connect("notify::active", () => {
        settings.set_boolean("progress-use-native-slider", nativeSwitch.active);
    });
    _sc("changed::progress-use-native-slider", () => {
        if (_destroyed) return;
        nativeSwitch.active = getUseNativeSlider();
        previewArea.queue_draw();
    });
    nativeSliderRow.add_suffix(nativeSwitch);
    sliderModeGroup.add(nativeSliderRow);

    const themeGroup = new Adw.PreferencesGroup({
        title: _("Theme"),
        description: _("Choose a built-in theme or install a custom theme folder"),
    });
    page.add(themeGroup);

    const themeListBox = new Gtk.ListBox({
        selection_mode: Gtk.SelectionMode.SINGLE,
        css_classes: ["boxed-list"],
        margin_top: 4,
    });
    const themeListRow = new Adw.ActionRow({ activatable: false });
    themeListRow.set_child(themeListBox);
    themeGroup.add(themeListRow);

    const _rebuildThemeRows = () => {
        if (_destroyed) return;

        let child = themeListBox.get_first_child();
        while (child) {
            const next = child.get_next_sibling();
            themeListBox.remove(child);
            child = next;
        }

        const themes = themeEngine.listThemes();
        const currentId = getCurrentThemeId();

        for (const t of themes) {
            const isActive = t.id === currentId;

            let subtitle = t.builtin ? _("Built-in") : _("User theme");
            if (t.author && t.author !== "Built-in") subtitle = t.author;
            if (!t.builtin && t.version) subtitle += `  ·  v${t.version}`;

            const row = new Adw.ActionRow({
                title: t.label,
                subtitle,
                activatable: true,
            });

            const check = new Gtk.CheckButton({ valign: Gtk.Align.CENTER, active: isActive });
            check.connect("toggled", () => {
                if (check.active) {
                    settings.set_string("progress-theme-id", t.id);
                    themeEngine.setActiveTheme(t.id);
                    _applyThemeThumb(t);
                    previewArea.queue_draw();
                }
            });
            row.add_prefix(check);

            row.connect("activated", () => {
                settings.set_string("progress-theme-id", t.id);
                themeEngine.setActiveTheme(t.id);
                _applyThemeThumb(t);
                previewArea.queue_draw();
                _rebuildThemeRows();
            });

            if (!t.builtin && t.repoUrl) {
                const linkBtn = new Gtk.Button({
                    icon_name: "web-browser-symbolic",
                    valign: Gtk.Align.CENTER,
                    css_classes: ["flat"],
                    tooltip_text: t.repoUrl,
                });
                linkBtn.connect("clicked", () => {
                    try { Gio.AppInfo.launch_default_for_uri(t.repoUrl, null); } catch (_) {}
                });
                row.add_suffix(linkBtn);
            }

            if (!t.builtin) {
                const exportBtn = new Gtk.Button({
                    icon_name: "document-save-symbolic",
                    valign: Gtk.Align.CENTER,
                    css_classes: ["flat"],
                    tooltip_text: _("Export theme"),
                });
                exportBtn.connect("clicked", () => {
                    const dlg = new Gtk.FileDialog({ title: _("Save theme folder\u2026"), modal: true });
                    const root = page.get_root?.() ?? null;
                    dlg.select_folder(root, null, (d, res) => {
                        try {
                            const file = d.select_folder_finish(res);
                            if (!file) return;
                            themeEngine.exportThemeFile(t.id, file.get_path());
                        } catch (_) {}
                    });
                });

                const delBtn = new Gtk.Button({
                    icon_name: "user-trash-symbolic",
                    valign: Gtk.Align.CENTER,
                    css_classes: ["flat", "destructive-action"],
                    tooltip_text: _("Remove theme"),
                });
                delBtn.connect("clicked", () => {
                    try {
                        if (t.folderPath) {
                            _deleteDir(t.folderPath);
                        } else {
                            const p = GLib.build_filenamev([USER_THEMES_DIR, `${t.id}.theme.js`]);
                            Gio.File.new_for_path(p).delete(null);
                        }
                    } catch (_) {}
                    if (currentId === t.id) settings.set_string("progress-theme-id", "default");
                    _rebuildThemeRows();
                });

                const btnBox = new Gtk.Box({ spacing: 2, valign: Gtk.Align.CENTER });
                btnBox.append(exportBtn);
                btnBox.append(delBtn);
                row.add_suffix(btnBox);
            }

            if (!t.builtin && (t.author || t.version || t.description || t.repoUrl)) {
                const infoBtn = new Gtk.Button({
                    icon_name: "dialog-information-symbolic",
                    valign: Gtk.Align.CENTER,
                    css_classes: ["flat"],
                    tooltip_text: _("Theme info"),
                });
                infoBtn.connect("clicked", () => {
                    _showThemeInfoDialog(page, t);
                });
                row.add_suffix(infoBtn);
            }

            themeListBox.append(row);
        }
    };

    function _applyThemeThumb(t) {
        if (!t.thumbFile) return;
        settings.set_string("progress-gif-path", t.thumbFile);
        settings.set_boolean("progress-gif-enabled", true);
        try { previewGifPixbuf = _loadFirstFrame(t.thumbFile, THUMB_SIZE); } catch (_) {}
        _updateGifPathRow();
    }

    _rebuildThemeRows();

    _sc("changed::progress-theme-id", () => {
        if (_destroyed) return;
        themeEngine.setActiveTheme(getCurrentThemeId());
        previewArea.queue_draw();
        _rebuildThemeRows();
    });

    const installRow = new Adw.ActionRow({
        title: _("Install Theme Folder"),
        subtitle: _("Select a folder containing metadata.json and a .theme.js file"),
        activatable: true,
    });
    installRow.add_prefix(new Gtk.Image({ icon_name: "folder-open-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    installRow.add_suffix(new Gtk.Image({ icon_name: "go-next-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));
    installRow.connect("activated", () => {
        const dlg = new Gtk.FileDialog({ title: _("Choose a theme folder"), modal: true });
        const root = page.get_root?.() ?? null;
        dlg.select_folder(root, null, (d, res) => {
            try {
                const file = d.select_folder_finish(res);
                if (!file) return;
                const dest = themeEngine.installThemeFolder(file.get_path());
                if (dest) {
                    const installedId = themeEngine.getInstalledFolderThemeId(dest);
                    if (installedId) {
                        settings.set_string("progress-theme-id", installedId);
                        themeEngine.setActiveTheme(installedId);
                        const entry = themeEngine.getThemeEntry(installedId);
                        if (entry) _applyThemeThumb(entry);
                        previewArea.queue_draw();
                    }
                    _rebuildThemeRows();
                } else {
                    const errDlg = new Adw.MessageDialog({
                        heading: _("Install failed"),
                        body: _("The folder must contain a metadata.json and a .theme.js file."),
                        transient_for: root,
                        modal: true,
                    });
                    errDlg.add_response("close", _("OK"));
                    errDlg.connect("response", (_d) => { _d.destroy(); });
                    errDlg.present();
                }
            } catch (_) {}
        });
    });
    themeGroup.add(installRow);

    const installFileRow = new Adw.ActionRow({
        title: _("Install .theme.js File"),
        subtitle: _("Load a single-file theme (no metadata)"),
        activatable: true,
    });
    installFileRow.add_prefix(new Gtk.Image({ icon_name: "document-open-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    installFileRow.add_suffix(new Gtk.Image({ icon_name: "go-next-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));
    installFileRow.connect("activated", () => {
        const dlg = new Gtk.FileDialog({ title: _("Choose a .theme.js file"), modal: true });
        const filter = new Gtk.FileFilter();
        filter.set_name(_("Theme files (*.theme.js)"));
        filter.add_pattern("*.theme.js");
        const store = Gio.ListStore.new(Gtk.FileFilter);
        store.append(filter);
        dlg.filters = store;
        dlg.default_filter = filter;
        const root = page.get_root?.() ?? null;
        dlg.open(root, null, (d, res) => {
            try {
                const file = d.open_finish(res);
                if (!file) return;
                const dest = themeEngine.installThemeFile(file.get_path());
                if (dest) {
                    const loadedId = themeEngine.getInstalledFileThemeId(dest);
                    if (loadedId) {
                        settings.set_string("progress-theme-id", loadedId);
                        themeEngine.setActiveTheme(loadedId);
                        const entry = themeEngine.getThemeEntry(loadedId);
                        if (entry) _applyThemeThumb(entry);
                        previewArea.queue_draw();
                    }
                    _rebuildThemeRows();
                }
            } catch (_) {}
        });
    });
    themeGroup.add(installFileRow);

    const installUrlRow = new Adw.ActionRow({
        title: _("Install from URL"),
        subtitle: _("GitHub, Codeberg, GitLab or any raw .theme.js link"),
        activatable: true,
    });
    installUrlRow.add_prefix(new Gtk.Image({ icon_name: "network-receive-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    installUrlRow.add_suffix(new Gtk.Image({ icon_name: "go-next-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));
    installUrlRow.connect("activated", () => {
        const root = page.get_root?.() ?? null;

        const urlEntry = new Gtk.Entry({
            placeholder_text: "https://github.com/user/repo  or  https://codeberg.org/user/repo",
            hexpand: true,
            activates_default: true,
        });

        const spinner = new Gtk.Spinner({ halign: Gtk.Align.CENTER, visible: false });

        const statusLabel = new Gtk.Label({
            label: "",
            wrap: true,
            xalign: 0,
            visible: false,
        });

        const contentBox = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10, margin_top: 4 });
        contentBox.append(urlEntry);
        contentBox.append(spinner);
        contentBox.append(statusLabel);

        const dlg = new Adw.MessageDialog({
            heading: _("Install Theme from URL"),
            body: _("Paste a GitHub, Codeberg, GitLab repository URL, or a direct .theme.js file link."),
            transient_for: root,
            modal: true,
            extra_child: contentBox,
        });
        dlg.add_response("cancel", _("Cancel"));
        dlg.add_response("install", _("Install"));
        dlg.set_response_appearance("install", Adw.ResponseAppearance.SUGGESTED);
        dlg.set_default_response("install");

        let _cancellable = null;

        const _setStatus = (msg, isError) => {
            statusLabel.label = msg;
            statusLabel.css_classes = isError ? ["error"] : ["dim-label"];
            statusLabel.visible = !!msg;
        };

        dlg.connect("response", (_d, resp) => {
            if (resp === "cancel") {
                if (_cancellable) { _cancellable.cancel(); _cancellable = null; }
                dlg.destroy();
                return;
            }
            if (resp !== "install") { dlg.destroy(); return; }

            const input = urlEntry.text.trim();
            if (!input) return;

            const norm = normaliseThemeUrl(input);
            if (!norm.ok) {
                _setStatus(_("Unrecognised URL. Use a GitHub, Codeberg, or GitLab repo/file link."), true);
                return;
            }

            dlg.set_response_enabled("install", false);
            urlEntry.sensitive = false;
            spinner.start();
            spinner.visible = true;
            _setStatus(_("Downloading\u2026"), false);

            _cancellable = new Gio.Cancellable();
            const cancel = _cancellable;

            themeEngine.installThemeFromUrl(norm.url, norm.single, cancel).then(result => {
                if (cancel.is_cancelled()) return;
                _cancellable = null;
                dlg.destroy();
                if (result.id) {
                    settings.set_string("progress-theme-id", result.id);
                    themeEngine.setActiveTheme(result.id);
                    const te = themeEngine.getThemeEntry(result.id);
                    if (te?.thumbFile) _applyThemeThumb(te);
                    previewArea.queue_draw();
                }
                _rebuildThemeRows();
            }).catch(err => {
                if (cancel.is_cancelled()) return;
                _cancellable = null;
                spinner.stop();
                spinner.visible = false;
                dlg.set_response_enabled("install", true);
                dlg.set_response_enabled("cancel", true);
                urlEntry.sensitive = true;
                const msg = err?.message ?? String(err);
                const friendly = {
                    empty_response: _("The server returned an empty response. Check the URL."),
                    extract_failed: _("Could not extract the archive. Make sure \u2018unzip\u2019 or \u2018tar\u2019 is installed."),
                    no_theme_found: _("No theme found in the repository. It must contain a metadata.json and a .theme.js file."),
                };
                _setStatus(friendly[msg] ?? _("Download failed: %s").format(msg), true);
            });
        });

        _cleanups.push(() => { if (_cancellable) { _cancellable.cancel(); _cancellable = null; } });

        dlg.present();
        urlEntry.grab_focus();
    });
    themeGroup.add(installUrlRow);

    const createRow = new Adw.ActionRow({
        title: _("Create New Theme"),
        subtitle: _("Save a starter .theme.js template to the themes folder"),
        activatable: true,
    });
    createRow.add_prefix(new Gtk.Image({ icon_name: "document-new-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    createRow.connect("activated", () => {
        GLib.mkdir_with_parents(USER_THEMES_DIR, 0o755);
        const destPath = GLib.build_filenamev([USER_THEMES_DIR, "my-custom-theme.theme.js"]);
        try {
            GLib.file_set_contents(destPath, SAMPLE_THEME_SRC);
            themeEngine.installThemeFile(destPath);
            _rebuildThemeRows();
            const dialog = new Adw.MessageDialog({
                heading: _("Theme file created"),
                body: _("Edit the file to create your custom theme:\n%s").format(destPath),
                transient_for: page.get_root?.() ?? null,
                modal: true,
            });
            dialog.add_response("ok", _("Open Folder"));
            dialog.add_response("close", _("OK"));
            dialog.set_response_appearance("ok", Adw.ResponseAppearance.SUGGESTED);
            dialog.connect("response", (_d, resp) => {
                if (resp === "ok") {
                    try {
                        Gio.AppInfo.launch_default_for_uri(
                            Gio.File.new_for_path(USER_THEMES_DIR).get_uri(), null
                        );
                    } catch (_) {}
                }
                dialog.destroy();
            });
            dialog.present();
        } catch (_) {}
    });
    themeGroup.add(createRow);

    const userDirRow = new Adw.ActionRow({
        title: _("Open Themes Folder"),
        subtitle: USER_THEMES_DIR,
        activatable: true,
    });
    userDirRow.add_prefix(new Gtk.Image({ icon_name: "folder-open-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    userDirRow.connect("activated", () => {
        try {
            Gio.AppInfo.launch_default_for_uri(
                Gio.File.new_for_path(USER_THEMES_DIR).get_uri(), null
            );
        } catch (_) {}
    });
    themeGroup.add(userDirRow);

    const docsRow = new Adw.ActionRow({
        title: _("Theme Authoring Guide"),
        subtitle: _("How to create and share custom themes"),
        activatable: true,
    });
    docsRow.add_prefix(new Gtk.Image({ icon_name: "help-contents-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    docsRow.add_suffix(new Gtk.Image({ icon_name: "web-browser-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));
    docsRow.connect("activated", () => {
        try {
            Gio.AppInfo.launch_default_for_uri(
                "https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/src/branch/alpha/THEME_SYSTEM.md", null
            );
        } catch (_) {}
    });
    themeGroup.add(docsRow);

    const browseRow = new Adw.ActionRow({
        title: _("Theme Installation and sharing guide"),
        subtitle: _("Learn how to install and share you're themes"),
        activatable: true,
    });
    browseRow.add_prefix(new Gtk.Image({ icon_name: "emblem-shared-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    browseRow.add_suffix(new Gtk.Image({ icon_name: "web-browser-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));
    browseRow.connect("activated", () => {
        try {
            Gio.AppInfo.launch_default_for_uri(
                "https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/src/branch/alpha/THEMES.md", null
            );
        } catch (_) {}
    });
    themeGroup.add(browseRow);

    const gifGroup = new Adw.PreferencesGroup({
        title: _("Animated Thumb (GIF / WebP)"),
        description: _("Replaces the thumb ball with an animated image. Auto-applied when a theme with a bundled thumb is selected."),
    });
    page.add(gifGroup);

    const THUMB_PREVIEW_SIZE = 48;
    const thumbPreviewArea = new Gtk.DrawingArea({
        content_width: THUMB_PREVIEW_SIZE,
        content_height: THUMB_PREVIEW_SIZE,
        valign: Gtk.Align.CENTER,
        halign: Gtk.Align.CENTER,
    });
    let thumbPreviewOffset = 0;
    thumbPreviewArea.set_draw_func((_widget, cr) => {
        const theme = themeEngine.getActiveTheme();
        if (!theme || typeof theme.drawThumb !== "function") return;
        const size = THUMB_PREVIEW_SIZE;
        const tctx2 = {
            cr, size,
            ratio: 0.5,
            offset: thumbPreviewOffset,
            isPlaying: true,
            cx: size / 2, cy: size / 2, r: size / 2 - 1,
            pixbuf: previewGifPixbuf,
        };
        try { theme.drawThumb(tctx2); } catch (_) {}
    });

    let thumbPreviewAnimId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
        if (_destroyed) return GLib.SOURCE_REMOVE;
        thumbPreviewOffset = (thumbPreviewOffset + 2) % 10000;
        thumbPreviewArea.queue_draw();
        return GLib.SOURCE_CONTINUE;
    });
    _cleanups.push(() => { if (thumbPreviewAnimId) { GLib.source_remove(thumbPreviewAnimId); thumbPreviewAnimId = null; } });

    _sc("changed::progress-gif-path", () => {
        if (_destroyed) return;
        thumbPreviewArea.queue_draw();
    });
    _sc("changed::progress-theme-id", () => {
        if (_destroyed) return;
        thumbPreviewArea.queue_draw();
    });

    const thumbPreviewRow = new Adw.ActionRow({
        title: _("Thumb Preview"),
        subtitle: _("Live preview of the current thumb ball"),
        activatable: false,
    });
    thumbPreviewRow.add_suffix(thumbPreviewArea);
    gifGroup.add(thumbPreviewRow);

    const PRESET_GIFS = [
        { id: "sonic",   label: "Sonic",    file: "Sonic.gif",  color: "#1565c0", themeId: "sonic" },
        { id: "nyancat", label: "Nyan Cat", file: "Cat.gif",     color: "#cc6fa8", themeId: "nyancat" },
        { id: "zenitsu", label: "Zenitsu",  file: "Zenitsu.gif", color: "#f5a623", themeId: "zenitsu" },
    ];

    for (const preset of PRESET_GIFS) {
        const resolvedPath = _resolveGifPath(extensionDir, preset.file);
        const thumbPixbuf = resolvedPath ? _loadFirstFrame(resolvedPath, THUMB_SIZE) : null;

        const row = new Adw.ActionRow({
            title: preset.label,
            subtitle: resolvedPath
                ? _("Built-in preset")
                : _("File not found \u2014 add %s to the media folder").format(preset.file),
            activatable: !!resolvedPath,
        });

        if (thumbPixbuf) {
            const img = new Gtk.DrawingArea({ content_width: THUMB_SIZE, content_height: THUMB_SIZE, valign: Gtk.Align.CENTER });
            img.set_draw_func((_w, cr) => {
                cr.save();
                cr.arc(THUMB_SIZE / 2, THUMB_SIZE / 2, THUMB_SIZE / 2, 0, TAU);
                cr.clip();
                Gdk.cairo_set_source_pixbuf(cr, thumbPixbuf, 0, 0);
                cr.paint();
                cr.restore();
            });
            row.add_prefix(img);
        } else {
            row.add_prefix(new Gtk.Image({ icon_name: "image-missing-symbolic", pixel_size: THUMB_SIZE, valign: Gtk.Align.CENTER }));
        }

        if (resolvedPath) {
            const applyBtn = new Gtk.Button({
                label: _("Apply"),
                valign: Gtk.Align.CENTER,
                css_classes: ["suggested-action"],
            });
            applyBtn.connect("clicked", () => {
                settings.set_boolean("progress-gif-enabled", true);
                settings.set_string("progress-gif-path", resolvedPath);
                settings.set_string("progress-bar-color", preset.color);
                settings.set_boolean("progress-bar-use-system-color", false);
                settings.set_string("progress-theme-id", preset.themeId);
                themeEngine.setActiveTheme(preset.themeId);
                try { previewGifPixbuf = _loadFirstFrame(resolvedPath, THUMB_SIZE); } catch (_) {}
                previewArea.queue_draw();
                thumbPreviewArea.queue_draw();
                _rebuildThemeRows();
                _updateGifPathRow();
            });
            row.add_suffix(applyBtn);
        }
        gifGroup.add(row);
    }

    let gifPathRow;

    const uploadRow = new Adw.ActionRow({
        title: _("Upload Custom GIF / WebP"),
        subtitle: getCurrentGifPath() || _("None"),
        activatable: true,
    });
    uploadRow.add_prefix(new Gtk.Image({ icon_name: "document-open-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    uploadRow.add_suffix(new Gtk.Image({ icon_name: "go-next-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));
    gifPathRow = uploadRow;

    function _updateGifPathRow() {
        if (gifPathRow) gifPathRow.subtitle = getCurrentGifPath() || _("None");
    }

    _sc("changed::progress-gif-path", () => {
        if (_destroyed) return;
        _updateGifPathRow();
        try {
            const p = getCurrentGifPath();
            previewGifPixbuf = p ? _loadFirstFrame(p, THUMB_SIZE) : null;
        } catch (_) {}
        previewArea.queue_draw();
    });

    uploadRow.connect("activated", () => {
        const dlg = new Gtk.FileDialog({ title: _("Choose a GIF or WebP file"), modal: true });
        const filter = new Gtk.FileFilter();
        filter.set_name(_("Animated images (GIF, WebP)"));
        filter.add_mime_type("image/gif");
        filter.add_mime_type("image/webp");
        filter.add_pattern("*.gif");
        filter.add_pattern("*.webp");
        const store = Gio.ListStore.new(Gtk.FileFilter);
        store.append(filter);
        dlg.filters = store;
        dlg.default_filter = filter;
        const root = page.get_root?.() ?? null;
        dlg.open(root, null, (d, res) => {
            try {
                const file = d.open_finish(res);
                if (!file) return;
                const srcPath = file.get_path();
                const mediaDir = GLib.build_filenamev([USER_THEMES_DIR, "thumbs"]);
                GLib.mkdir_with_parents(mediaDir, 0o755);
                const destPath = GLib.build_filenamev([mediaDir, GLib.path_get_basename(srcPath)]);
                try {
                    Gio.File.new_for_path(srcPath).copy(
                        Gio.File.new_for_path(destPath),
                        Gio.FileCopyFlags.OVERWRITE,
                        null,
                        null
                    );
                    settings.set_string("progress-gif-path", destPath);
                } catch (_) {
                    settings.set_string("progress-gif-path", srcPath);
                }
                settings.set_boolean("progress-gif-enabled", true);
            } catch (_) {}
        });
    });
    gifGroup.add(uploadRow);

    const clearGifRow = new Adw.ActionRow({
        title: _("Clear Animated Thumb"),
        subtitle: _("Revert to the theme\u2019s default thumb ball"),
        activatable: true,
    });
    clearGifRow.add_prefix(new Gtk.Image({
        icon_name: "user-trash-symbolic", pixel_size: 20,
        valign: Gtk.Align.CENTER, css_classes: ["error"],
    }));
    clearGifRow.connect("activated", () => {
        settings.set_string("progress-gif-path", "");
        settings.set_boolean("progress-gif-enabled", false);
        previewGifPixbuf = null;
        previewArea.queue_draw();
        _updateGifPathRow();
    });
  gifGroup.add(clearGifRow);

  const thumbLink = new Adw.ActionRow({
      title: _("Get Animated Thumb"),
      subtitle: _("Download Animated Stickers Here"),
      activatable: true,
  });
  thumbLink.add_prefix(new Gtk.Image({ icon_name: "help-contents-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
  thumbLink.add_suffix(new Gtk.Image({ icon_name: "web-browser-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));
  thumbLink.connect("activated", () => {
      try {
          Gio.AppInfo.launch_default_for_uri(
              "https://giphy.com/?type=stickers", null
          );
      } catch (_) {}
  });
  gifGroup.add(thumbLink);

    const colorGroup = new Adw.PreferencesGroup({
        title: _("Bar Colour"),
        description: _("Used by themes that respect the bar colour setting"),
    });
    page.add(colorGroup);

    const sysColorRow = new Adw.ActionRow({
        title: _("Use System Accent Colour"),
        subtitle: _("Follow the GNOME accent colour from Settings \u2192 Appearance"),
    });
    const sysSwitch = new Gtk.Switch({ valign: Gtk.Align.CENTER, active: getUseSystemColor() });
    sysSwitch.connect("notify::active", () => {
        settings.set_boolean("progress-bar-use-system-color", sysSwitch.active);
    });
    _sc("changed::progress-bar-use-system-color", () => {
        if (_destroyed) return;
        sysSwitch.active = getUseSystemColor();
        colorBtn.sensitive = !sysSwitch.active;
        previewArea.queue_draw();
    });
    sysColorRow.add_suffix(sysSwitch);
    colorGroup.add(sysColorRow);

    const colorRow = new Adw.ActionRow({
        title: _("Custom Bar Colour"),
        subtitle: _("Click the swatch to open the colour picker"),
        activatable: false,
    });
    const colorBtn = new Gtk.ColorButton({ valign: Gtk.Align.CENTER, use_alpha: false, sensitive: !getUseSystemColor() });
    try { const rgba = new Gdk.RGBA(); rgba.parse(getCurrentColor()); colorBtn.rgba = rgba; } catch (_) {}
    colorBtn.connect("color-set", () => {
        try { settings.set_string("progress-bar-color", _rgbaToHex(colorBtn.get_rgba())); } catch (_) {}
    });
    _sc("changed::progress-bar-color", () => {
        if (_destroyed) return;
        try { const rgba = new Gdk.RGBA(); rgba.parse(getCurrentColor()); colorBtn.rgba = rgba; } catch (_) {}
        previewArea.queue_draw();
    });
    colorRow.add_suffix(colorBtn);
    colorGroup.add(colorRow);

    const COLOR_PRESETS = [
        { label: _("GNOME Blue"),   hex: "#3584e4" },
        { label: _("Green"),        hex: "#33d17a" },
        { label: _("Purple"),       hex: "#9141ac" },
        { label: _("Red"),          hex: "#e01b24" },
        { label: _("Orange"),       hex: "#ff7800" },
        { label: _("Pink"),         hex: "#dc8add" },
        { label: _("Teal"),         hex: "#2ec27e" },
        { label: _("Sonic Blue"),   hex: "#1565c0" },
        { label: _("Nyan Pink"),    hex: "#cc6fa8" },
        { label: _("Thunder Gold"), hex: "#f5a623" },
    ];

    const colorPresetsGroup = new Adw.PreferencesGroup({ title: _("Colour Presets") });
    page.add(colorPresetsGroup);

    const colorFlow = new Gtk.FlowBox({
        max_children_per_line: 10,
        min_children_per_line: 4,
        selection_mode: Gtk.SelectionMode.NONE,
        homogeneous: true,
        column_spacing: 6,
        row_spacing: 6,
        margin_top: 6, margin_bottom: 6, margin_start: 6, margin_end: 6,
    });

    for (const cp of COLOR_PRESETS) {
        const btn = new Gtk.Button({ tooltip_text: cp.label, css_classes: ["flat"] });
        const swatch = new Gtk.DrawingArea({ content_width: 24, content_height: 24 });
        swatch.set_draw_func((_w, cr) => {
            const rgba = new Gdk.RGBA();
            rgba.parse(cp.hex);
            cr.setSourceRGBA(rgba.red, rgba.green, rgba.blue, 1.0);
            cr.arc(12, 12, 11, 0, TAU);
            cr.fill();
            cr.setSourceRGBA(0, 0, 0, 0.15);
            cr.setLineWidth(1);
            cr.arc(12, 12, 11, 0, TAU);
            cr.stroke();
        });
        btn.set_child(swatch);
        btn.connect("clicked", () => {
            settings.set_boolean("progress-bar-use-system-color", false);
            settings.set_string("progress-bar-color", cp.hex);
        });
        colorFlow.append(btn);
    }

    const colorFlowRow = new Adw.ActionRow({ activatable: false });
    colorFlowRow.set_child(colorFlow);
    colorPresetsGroup.add(colorFlowRow);

    const resetGroup = new Adw.PreferencesGroup({ title: _("Reset") });
    page.add(resetGroup);

    const resetRow = new Adw.ActionRow({
        title: _("Reset to Defaults"),
        subtitle: _("Revert to Default theme, disable GIF thumb, restore GNOME Blue"),
        activatable: true,
    });
    resetRow.add_prefix(new Gtk.Image({ icon_name: "edit-clear-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    resetRow.connect("activated", () => {
        settings.set_string("progress-theme-id", "default");
        settings.set_boolean("progress-gif-enabled", false);
        settings.set_string("progress-gif-path", "");
        settings.set_string("progress-bar-color", "#3584e4");
        settings.set_boolean("progress-bar-use-system-color", false);
        settings.set_boolean("progress-use-native-slider", false);
        themeEngine.setActiveTheme("default");
        previewGifPixbuf = null;
        previewArea.queue_draw();
        _updateGifPathRow();
        _rebuildThemeRows();
    });
    resetGroup.add(resetRow);

    page.connect("destroy", () => {
        _destroyed = true;
        for (const fn of _cleanups) try { fn(); } catch (_) {}
        themeEngine.destroy();
    });
}

function _roundedRectCr(cr, x, y, w, h, r) {
    const PI = Math.PI;
    cr.newPath();
    cr.arc(x + r,     y + r,     r, PI,         3 * PI / 2);
    cr.arc(x + w - r, y + r,     r, 3 * PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0,           PI / 2);
    cr.arc(x + r,     y + h - r, r, PI / 2,      PI);
    cr.closePath();
}

function _showThemeInfoDialog(page, t) {
    const dialog = new Adw.MessageDialog({
        heading: t.label,
        body: _buildThemeInfoBody(t),
        transient_for: page.get_root?.() ?? null,
        modal: true,
    });
    if (t.repoUrl) {
        dialog.add_response("repo", _("Open Repository"));
        dialog.set_response_appearance("repo", Adw.ResponseAppearance.SUGGESTED);
    }
    dialog.add_response("close", _("Close"));
    dialog.connect("response", (_d, resp) => {
        if (resp === "repo" && t.repoUrl) {
            try { Gio.AppInfo.launch_default_for_uri(t.repoUrl, null); } catch (_) {}
        }
        dialog.destroy();
    });
    dialog.present();
}

function _buildThemeInfoBody(t) {
    const lines = [];
    if (t.author) lines.push(_("Author: %s").format(t.author));
    if (t.version) lines.push(_("Version: %s").format(t.version));
    if (t.description) lines.push(`\n${t.description}`);
    if (t.repoUrl) lines.push(`\n${t.repoUrl}`);
    return lines.join("\n") || _("No additional information.");
}

function _deleteDir(path) {
    const dir = Gio.File.new_for_path(path);
    try {
        const iter = dir.enumerate_children("standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null);
        let info;
        while ((info = iter.next_file(null)) !== null) {
            const child = GLib.build_filenamev([path, info.get_name()]);
            if (info.get_file_type() === Gio.FileType.DIRECTORY) _deleteDir(child);
            else Gio.File.new_for_path(child).delete(null);
        }
    } catch (_) {}
    try { dir.delete(null); } catch (_) {}
}