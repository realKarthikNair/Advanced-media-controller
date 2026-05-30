import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import GdkPixbuf from "gi://GdkPixbuf";
import Gdk from "gi://Gdk";
import Cairo from "gi://cairo";
import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

const PRESET_GIFS = [
    { id: "sonic",    label: "Sonic",    file: "Sonic.gif",    color: "#1565c0", trackStyle: "sonic" },
    { id: "nyancat",  label: "Nyan Cat", file: "Cat.gif",      color: "#cc6fa8", trackStyle: "nyancat" },
    { id: "zenitsu",  label: "Zenitsu",  file: "Zenitsu.gif",  color: "#f5a623", trackStyle: "zenitsu" },
];

function _makeSwitchRow(opts) {
    if (typeof Adw.SwitchRow !== "undefined") return new Adw.SwitchRow(opts);
    const row = new Adw.ActionRow({ title: opts.title, subtitle: opts.subtitle ?? "" });
    const sw = new Gtk.Switch({ valign: Gtk.Align.CENTER, active: false });
    row.add_suffix(sw);
    row.activatable_widget = sw;
    Object.defineProperty(row, "active", {
        get: () => sw.active,
        set: (v) => { sw.active = v; },
    });
    sw.connect("notify::active", () => row.notify("active"));
    return row;
}

function _resolveGifPath(extensionDir, filename) {
    if (!extensionDir) return null;
    const p1 = GLib.build_filenamev([extensionDir, "media", filename]);
    if (GLib.file_test(p1, GLib.FileTest.EXISTS)) return p1;
    const p2 = GLib.build_filenamev([extensionDir, filename]);
    if (GLib.file_test(p2, GLib.FileTest.EXISTS)) return p2;
    return null;
}

function _loadAnimationIter(path) {
    if (!path) return null;
    try {
        const anim = GdkPixbuf.PixbufAnimation.new_from_file(path);
        if (!anim || anim.is_static_image()) return null;
        try { return anim.get_iter(null); } catch (_) { return null; }
    } catch (_) { return null; }
}

function _loadPixbufScaled(path, size) {
    if (!path) return null;
    try {
        const anim = GdkPixbuf.PixbufAnimation.new_from_file(path);
        const pb = anim.get_static_image();
        if (!pb) return null;
        return pb.scale_simple(size, size, GdkPixbuf.InterpType.BILINEAR);
    } catch (_) { return null; }
}

function _gifIdFromPath(path) {
    if (!path) return "none";
    const base = path.toLowerCase().replace(/\\/g, "/").split("/").pop();
    if (base.includes("zenitsu")) return "zenitsu";
    if (base.includes("sonic")) return "sonic";
    if (base.includes("cat") || base.includes("nyan")) return "nyancat";
    return "none";
}

function _readSystemAccentColor() {
    try {
        const styleManager = Adw.StyleManager.get_default();
        if (styleManager && typeof styleManager.get_accent_color === "function") {
            const accent = styleManager.get_accent_color();
            const rgba = accent.to_rgba();
            return { r: rgba.red, g: rgba.green, b: rgba.blue };
        }
    } catch (_) {}
    return { r: 0.208, g: 0.518, b: 0.894 };
}

function _buildPreviewWidget(ratio, barColor, gifPath, previewSize, getThumbPixbuf, useSystemColor, trackStyle) {
    ratio = Math.max(0, Math.min(1, ratio));
    const THUMB = 28;
    const BAR_H = 4;
    const W = previewSize || 260;
    const H = THUMB + 16;
    const ts = trackStyle || "none";

    const area = new Gtk.DrawingArea({
        content_width: W,
        content_height: H,
        hexpand: true,
        vexpand: false,
    });

    area.set_draw_func((widget, cr, width, height) => {
        const currentPixbuf = getThumbPixbuf ? getThumbPixbuf() : null;
        const trackY = height / 2;
        const trackLeft = THUMB / 2;
        const trackRight = width - THUMB / 2;
        const trackLen = trackRight - trackLeft;
        const fillEnd = trackLeft + ratio * trackLen;

        cr.save();
        cr.setLineCap(1);

        if (ts === "zenitsu") {
            _previewZenitsu(cr, trackLeft, trackRight, trackLen, trackY, fillEnd, BAR_H);
        } else if (ts === "sonic") {
            _previewSonic(cr, trackLeft, trackRight, trackLen, trackY, fillEnd, BAR_H);
        } else if (ts === "nyancat") {
            _previewNyan(cr, trackLeft, trackRight, trackLen, trackY, fillEnd, BAR_H);
        } else {
            let r = 0.208, g = 0.518, b = 0.894;
            if (useSystemColor) {
                const sys = _readSystemAccentColor();
                r = sys.r; g = sys.g; b = sys.b;
            } else if (barColor) {
                try {
                    const rgba = new Gdk.RGBA();
                    if (rgba.parse(barColor)) { r = rgba.red; g = rgba.green; b = rgba.blue; }
                } catch (_) {}
            }

            cr.setLineWidth(BAR_H);
            cr.setSourceRGBA(0.3, 0.3, 0.3, 0.35);
            cr.moveTo(trackLeft, trackY);
            cr.lineTo(trackRight, trackY);
            cr.stroke();

            cr.setSourceRGBA(r, g, b, 0.9);
            cr.moveTo(trackLeft, trackY);
            cr.lineTo(fillEnd, trackY);
            cr.stroke();

            if (currentPixbuf) {
                try {
                    cr.save();
                    cr.arc(fillEnd, trackY, THUMB / 2, 0, 2 * Math.PI);
                    cr.clip();
                    Gdk.cairo_set_source_pixbuf(cr, currentPixbuf, fillEnd - THUMB / 2, trackY - THUMB / 2);
                    cr.paint();
                    cr.restore();
                } catch (_) {
                    cr.setSourceRGBA(r, g, b, 1.0);
                    cr.arc(fillEnd, trackY, THUMB / 2, 0, 2 * Math.PI);
                    cr.fill();
                }
            } else {
                cr.setSourceRGBA(r, g, b, 1.0);
                cr.arc(fillEnd, trackY, THUMB / 2 * 0.55, 0, 2 * Math.PI);
                cr.fill();
                cr.setSourceRGBA(1, 1, 1, 0.8);
                cr.setLineWidth(1.5);
                cr.arc(fillEnd, trackY, THUMB / 2 * 0.55, 0, 2 * Math.PI);
                cr.stroke();
            }
        }

        if ((ts === "zenitsu" || ts === "sonic" || ts === "nyancat") && currentPixbuf) {
            try {
                cr.save();
                cr.arc(fillEnd, trackY, THUMB / 2, 0, 2 * Math.PI);
                cr.clip();
                Gdk.cairo_set_source_pixbuf(cr, currentPixbuf, fillEnd - THUMB / 2, trackY - THUMB / 2);
                cr.paint();
                cr.restore();
            } catch (_) {}
        }

        cr.restore();
    });

    return area;
}

function _previewZenitsu(cr, trackLeft, trackRight, trackLen, trackY, fillEnd, barH) {
    cr.setLineWidth(6);
    cr.setLineCap(1);
    cr.setSourceRGBA(0.05, 0.04, 0.0, 0.7);
    cr.moveTo(trackLeft, trackY);
    cr.lineTo(trackRight, trackY);
    cr.stroke();

    const stripeW = 12;
    cr.save();
    cr.rectangle(trackLeft, trackY - 4, trackLen, 8);
    cr.clip();
    for (let sx = trackLeft; sx < trackRight + stripeW; sx += stripeW * 2) {
        cr.setSourceRGBA(1.0, 0.82, 0.0, 0.07);
        cr.moveTo(sx, trackY - 4);
        cr.lineTo(sx + stripeW, trackY - 4);
        cr.lineTo(sx + stripeW - 4, trackY + 4);
        cr.lineTo(sx - 4, trackY + 4);
        cr.closePath();
        cr.fill();
    }
    cr.restore();

    if (fillEnd > trackLeft + 2) {
        cr.save();
        cr.rectangle(trackLeft, 0, fillEnd - trackLeft, 200);
        cr.clip();

        const outerGlow = new Cairo.LinearGradient(trackLeft, 0, fillEnd, 0);
        outerGlow.addColorStopRGBA(0.0,  0.9,  0.7,  0.0, 0.5);
        outerGlow.addColorStopRGBA(0.5,  1.0,  0.82, 0.0, 0.85);
        outerGlow.addColorStopRGBA(1.0,  1.0,  0.9,  0.1, 1.0);
        cr.setSource(outerGlow);
        cr.setLineWidth(7);
        cr.moveTo(trackLeft, trackY);
        cr.lineTo(fillEnd, trackY);
        cr.stroke();

        const coreGrad = new Cairo.LinearGradient(trackLeft, 0, fillEnd, 0);
        coreGrad.addColorStopRGBA(0.0, 1.0, 0.95, 0.6, 0.7);
        coreGrad.addColorStopRGBA(1.0, 1.0, 1.0,  1.0, 1.0);
        cr.setSource(coreGrad);
        cr.setLineWidth(2.5);
        cr.moveTo(trackLeft, trackY);
        cr.lineTo(fillEnd, trackY);
        cr.stroke();

        for (let sx = trackLeft; sx < fillEnd + stripeW; sx += stripeW * 2) {
            cr.setSourceRGBA(0.05, 0.02, 0.0, 0.15);
            cr.moveTo(sx, trackY - 3);
            cr.lineTo(sx + stripeW * 0.6, trackY - 3);
            cr.lineTo(sx + stripeW * 0.6 - 3, trackY + 3);
            cr.lineTo(sx - 3, trackY + 3);
            cr.closePath();
            cr.fill();
        }

        cr.restore();

        const auraGrad = new Cairo.RadialGradient(fillEnd, trackY, 0, fillEnd, trackY, 16);
        auraGrad.addColorStopRGBA(0.0, 1.0, 1.0,  0.8, 0.95);
        auraGrad.addColorStopRGBA(0.3, 1.0, 0.88, 0.0, 0.6);
        auraGrad.addColorStopRGBA(1.0, 1.0, 0.5,  0.0, 0.0);
        cr.setSource(auraGrad);
        cr.arc(fillEnd, trackY, 16, 0, 2 * Math.PI);
        cr.fill();

        cr.setLineWidth(1.5);
        cr.setLineCap(1);
        cr.setLineJoin(1);
        cr.setSourceRGBA(1.0, 1.0, 0.6, 0.9);
        cr.moveTo(fillEnd + 2, trackY - 10);
        cr.lineTo(fillEnd - 1, trackY - 1);
        cr.lineTo(fillEnd + 3, trackY - 1);
        cr.lineTo(fillEnd + 1, trackY + 10);
        cr.stroke();
        cr.setLineWidth(0.7);
        cr.setSourceRGBA(1.0, 1.0, 1.0, 0.95);
        cr.moveTo(fillEnd + 2, trackY - 10);
        cr.lineTo(fillEnd - 1, trackY - 1);
        cr.lineTo(fillEnd + 3, trackY - 1);
        cr.lineTo(fillEnd + 1, trackY + 10);
        cr.stroke();
    }
}

function _previewSonic(cr, trackLeft, trackRight, trackLen, trackY, fillEnd, barH) {
    cr.setLineWidth(barH);

    cr.setSourceRGBA(0.15, 0.15, 0.15, 0.3);
    cr.moveTo(trackLeft, trackY);
    cr.lineTo(trackRight, trackY);
    cr.stroke();

    cr.setSourceRGBA(0.0, 0.3, 1.0, 1.0);
    cr.moveTo(trackLeft, trackY);
    cr.lineTo(fillEnd, trackY);
    cr.stroke();

    const numLines = 4;
    for (let i = 0; i < numLines; i++) {
        const lx = fillEnd - 8 - i * 9;
        if (lx < trackLeft) break;
        const alpha = (1 - i / numLines) * 0.6;
        cr.setSourceRGBA(0.6, 0.8, 1.0, alpha);
        cr.setLineWidth(Math.max(1, 2.5 - i * 0.5));
        cr.moveTo(lx - 12, trackY);
        cr.lineTo(lx, trackY);
        cr.stroke();
    }
}

function _previewNyan(cr, trackLeft, trackRight, trackLen, trackY, fillEnd, barH) {
    const RAINBOW = [
        [1.0, 0.0, 0.0], [1.0, 0.5, 0.0], [1.0, 1.0, 0.0],
        [0.0, 0.85, 0.0], [0.0, 0.45, 1.0], [0.55, 0.0, 0.85],
    ];
    const NUM = RAINBOW.length;
    const BAND_H = 2.5;
    const startY = trackY - (NUM * BAND_H) / 2;

    cr.setLineWidth(BAND_H);

    for (let i = 0; i < NUM; i++) {
        const [r, g, b] = RAINBOW[i];
        const y = startY + i * BAND_H + BAND_H / 2;

        cr.setSourceRGBA(r * 0.2, g * 0.2, b * 0.2, 0.2);
        cr.moveTo(trackLeft, y);
        cr.lineTo(trackRight, y);
        cr.stroke();

        cr.setSourceRGBA(r, g, b, 0.95);
        cr.moveTo(trackLeft, y);
        cr.lineTo(fillEnd, y);
        cr.stroke();
    }
}

export function buildProgressBarPage(page, settings, extensionDir) {
    const _connIds = [];
    const _sc = (sig, fn) => _connIds.push(settings.connect(sig, fn));

    let _destroyed = false;

    const getCurrentGifPath = () => {
        try { return settings.get_string("progress-gif-path") || ""; } catch (_) { return ""; }
    };

    const getCurrentColor = () => {
        try { return settings.get_string("progress-bar-color") || "#3584e4"; } catch (_) { return "#3584e4"; }
    };

    const getUseSystemColor = () => {
        try { return settings.get_boolean("progress-bar-use-system-color"); } catch (_) { return false; }
    };

    const getGifEnabled = () => {
        try { return settings.get_boolean("progress-gif-enabled"); } catch (_) { return false; }
    };

    let _gifFrameIter = null;
    let _gifCurrentPixbuf = null;
    let _gifFrameTimeout = null;
    const PREVIEW_THUMB = 28;

    const _stopGifPreview = () => {
        if (_gifFrameTimeout) { GLib.source_remove(_gifFrameTimeout); _gifFrameTimeout = null; }
        _gifFrameIter = null;
        _gifCurrentPixbuf = null;
    };

    const _startGifPreview = (gifPath) => {
        _stopGifPreview();
        if (!gifPath) return;

        const iter = _loadAnimationIter(gifPath);
        if (!iter) {
            _gifCurrentPixbuf = _loadPixbufScaled(gifPath, PREVIEW_THUMB);
            return;
        }
        _gifFrameIter = iter;

        const _advanceFrame = () => {
            if (_destroyed || !_gifFrameIter) return;
            const pb = _gifFrameIter.get_pixbuf();
            if (pb) {
                try { _gifCurrentPixbuf = pb.scale_simple(PREVIEW_THUMB, PREVIEW_THUMB, GdkPixbuf.InterpType.BILINEAR); }
                catch (_) { _gifCurrentPixbuf = pb; }
            }
            const delay = Math.max(20, _gifFrameIter.get_delay_time() > 0 ? _gifFrameIter.get_delay_time() : 80);
            _gifFrameTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
                _gifFrameTimeout = null;
                if (_destroyed || !_gifFrameIter) return GLib.SOURCE_REMOVE;
                try { _gifFrameIter.advance(null); } catch (_) {}
                _advanceFrame();
                return GLib.SOURCE_REMOVE;
            });
        };
        _advanceFrame();
    };

    const _getPreviewPixbuf = () => _gifCurrentPixbuf;

    let _previewAnimTimeout = null;
    let _previewRatio = 0.45;
    let _previewForward = true;

    const _stopPreviewAnim = () => {
        if (_previewAnimTimeout) { GLib.source_remove(_previewAnimTimeout); _previewAnimTimeout = null; }
    };

    page.connect("destroy", () => {
        _destroyed = true;
        for (const id of _connIds) { try { settings.disconnect(id); } catch (_) {} }
        _connIds.length = 0;
        _stopGifPreview();
        _stopPreviewAnim();
    });

    const enableGroup = new Adw.PreferencesGroup({
        title: _("Animated GIF / WebP Thumb"),
        description: _("Replace the default slider thumb with an animated GIF or WebP that rides along the progress bar"),
    });
    page.add(enableGroup);

    const enableRow = _makeSwitchRow({
        title: _("Enable Animated Thumb"),
        subtitle: _("Show an animated GIF or WebP image as the slider thumb on the progress bar"),
    });
    settings.bind("progress-gif-enabled", enableRow, "active", Gio.SettingsBindFlags.DEFAULT);
    enableGroup.add(enableRow);

    const systemColorGroup = new Adw.PreferencesGroup({
        title: _("Progress Bar Style"),
        description: _("Switch to the native GNOME progress slider — uses your system theme accent colour exactly as GNOME Shell draws it"),
    });
    page.add(systemColorGroup);

    const systemColorRow = _makeSwitchRow({
        title: _("Use Native GNOME Slider"),
        subtitle: _("Renders the stock GNOME Shell slider with your current theme accent colour. The live preview below shows the detected colour."),
    });
    try { systemColorRow.active = settings.get_boolean("progress-bar-use-system-color"); } catch (_) {}
    settings.bind("progress-bar-use-system-color", systemColorRow, "active", Gio.SettingsBindFlags.DEFAULT);
    systemColorGroup.add(systemColorRow);

    const systemAccentRow = new Adw.ActionRow({
        title: _("Detected System Accent Colour"),
        subtitle: _("This is the colour that will be used when the native slider is enabled"),
        activatable: false,
    });

    const accentSwatch = new Gtk.DrawingArea({
        content_width: 32,
        content_height: 32,
        valign: Gtk.Align.CENTER,
    });

    accentSwatch.set_draw_func((_w, cr) => {
        const sys = _readSystemAccentColor();
        cr.setSourceRGBA(sys.r, sys.g, sys.b, 1.0);
        cr.arc(16, 16, 14, 0, 2 * Math.PI);
        cr.fill();
        cr.setSourceRGBA(0, 0, 0, 0.15);
        cr.arc(16, 16, 14, 0, 2 * Math.PI);
        cr.setLineWidth(1);
        cr.stroke();
    });

    systemAccentRow.add_suffix(accentSwatch);
    systemColorGroup.add(systemAccentRow);

    const livePreviewGroup = new Adw.PreferencesGroup({
        title: _("Live Preview"),
        description: _("See how the progress bar looks with your current settings"),
    });
    page.add(livePreviewGroup);

    const previewRow = new Adw.ActionRow({ activatable: false });

    let _lastGifPath = null;

    const _getActiveTrackStyle = () => {
        const enabled = getGifEnabled();
        if (!enabled) return "none";
        return _gifIdFromPath(getCurrentGifPath());
    };

    {
        const enabled = getGifEnabled();
        const gifPath = enabled ? getCurrentGifPath() : null;
        _lastGifPath = gifPath || null;
        _startGifPreview(_lastGifPath);
    }

    const _previewBox = new Gtk.Box({
        orientation: Gtk.Orientation.VERTICAL,
        margin_top: 8,
        margin_bottom: 8,
        margin_start: 12,
        margin_end: 12,
    });

    let _currentPreviewWidget = null;

    const _rebuildPreview = () => {
        if (_destroyed) return;

        const enabled = getGifEnabled();
        const gifPath = enabled ? getCurrentGifPath() : null;
        const color = getCurrentColor();
        const useSystem = getUseSystemColor();
        const ts = _getActiveTrackStyle();

        if (gifPath !== _lastGifPath) {
            _lastGifPath = gifPath;
            _startGifPreview(gifPath || null);
        }

        const getPixbuf = (gifPath && enabled) ? _getPreviewPixbuf : null;

        const newWidget = _buildPreviewWidget(_previewRatio, color, gifPath, 280, getPixbuf, useSystem, ts);

        if (_currentPreviewWidget) {
            _previewBox.remove(_currentPreviewWidget);
            _currentPreviewWidget = null;
        }
        _currentPreviewWidget = newWidget;
        _previewBox.append(_currentPreviewWidget);

        accentSwatch.queue_draw();
    };

    _rebuildPreview();

    const _startPreviewAnim = () => {
        _stopPreviewAnim();
        _previewAnimTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
            if (_destroyed) {
                _previewAnimTimeout = null;
                return GLib.SOURCE_REMOVE;
            }
            if (_previewForward) {
                _previewRatio += 0.008;
                if (_previewRatio >= 1.0) { _previewRatio = 1.0; _previewForward = false; }
            } else {
                _previewRatio -= 0.008;
                if (_previewRatio <= 0.0) { _previewRatio = 0.0; _previewForward = true; }
            }
            _rebuildPreview();
            return GLib.SOURCE_CONTINUE;
        });
    };

    _startPreviewAnim();

    previewRow.set_child(_previewBox);
    livePreviewGroup.add(previewRow);

    _sc("changed::progress-gif-enabled", () => {
        if (_destroyed) return;
        const enabled = getGifEnabled();
        const gifPath = enabled ? getCurrentGifPath() : null;
        _lastGifPath = gifPath;
        _startGifPreview(gifPath || null);
        _rebuildPreview();
    });
    _sc("changed::progress-gif-path", () => {
        if (_destroyed) return;
        const enabled = getGifEnabled();
        const gifPath = enabled ? getCurrentGifPath() : null;
        _lastGifPath = gifPath;
        _startGifPreview(gifPath || null);
        _rebuildPreview();
    });
    _sc("changed::progress-bar-color", () => { if (!_destroyed) _rebuildPreview(); });
    _sc("changed::progress-bar-use-system-color", () => { if (!_destroyed) _rebuildPreview(); });

    const presetsGroup = new Adw.PreferencesGroup({
        title: _("Preset Themes"),
        description: _("Pick a built-in animated theme — applies the GIF and matching bar colour in one click"),
    });
    page.add(presetsGroup);

    for (const preset of PRESET_GIFS) {
        const resolvedPath = extensionDir ? _resolveGifPath(extensionDir, preset.file) : null;

        const row = new Adw.ActionRow({
            title: preset.label,
            subtitle: resolvedPath
                ? _("GIF: %s  •  Color: %s").format(preset.file, preset.color)
                : _("GIF file not found in extension directory"),
            activatable: !!resolvedPath,
        });

        const previewImg = _buildPreviewWidget(0.5, preset.color, resolvedPath, 120, null, false, preset.trackStyle);
        previewImg.valign = Gtk.Align.CENTER;
        previewImg.width_request = 120;

        const previewFrame = new Gtk.Frame({ valign: Gtk.Align.CENTER, css_classes: ["card"] });
        previewFrame.set_child(previewImg);
        row.add_suffix(previewFrame);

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
            });
            row.add_suffix(applyBtn);
        }

        presetsGroup.add(row);
    }

    const customGroup = new Adw.PreferencesGroup({
        title: _("Custom GIF / WebP"),
        description: _("Upload your own GIF or WebP to use as the progress bar thumb. The file is copied into the extension\u2019s media folder."),
    });
    page.add(customGroup);

    const currentPathRow = new Adw.ActionRow({
        title: _("Current File"),
        subtitle: getCurrentGifPath() || _("None \u2014 using default slider thumb"),
        activatable: false,
    });
    currentPathRow.add_prefix(new Gtk.Image({ icon_name: "image-x-generic-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    _sc("changed::progress-gif-path", () => {
        if (_destroyed) return;
        const p = getCurrentGifPath();
        currentPathRow.subtitle = p || _("None \u2014 using default slider thumb");
    });
    customGroup.add(currentPathRow);

    const uploadRow = new Adw.ActionRow({
        title: _("Upload a GIF or WebP"),
        subtitle: _("Choose a .gif or .webp file from your computer to use as the animated thumb"),
        activatable: true,
    });
    uploadRow.add_prefix(new Gtk.Image({ icon_name: "document-open-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    uploadRow.add_suffix(new Gtk.Image({ icon_name: "go-next-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));

    uploadRow.connect("activated", () => {
        const dialog = new Gtk.FileDialog({ title: _("Choose a GIF or WebP file"), modal: true });
        const filter = new Gtk.FileFilter();
        filter.set_name(_("Animated images (GIF, WebP)"));
        filter.add_mime_type("image/gif");
        filter.add_mime_type("image/webp");
        filter.add_pattern("*.gif");
        filter.add_pattern("*.webp");
        const filterStore = Gio.ListStore.new(Gtk.FileFilter);
        filterStore.append(filter);
        dialog.filters = filterStore;
        dialog.default_filter = filter;

        const root = page.get_root ? page.get_root() : null;
        dialog.open(root, null, (dlg, result) => {
            try {
                const file = dlg.open_finish(result);
                if (!file) return;
                const srcPath = file.get_path();
                if (!srcPath) return;

                if (extensionDir) {
                    const mediaDir = GLib.build_filenamev([extensionDir, "media"]);
                    GLib.mkdir_with_parents(mediaDir, 0o755);
                    const basename = GLib.path_get_basename(srcPath);
                    const destPath = GLib.build_filenamev([mediaDir, basename]);
                    const srcFile = Gio.File.new_for_path(srcPath);
                    const destFile = Gio.File.new_for_path(destPath);
                    srcFile.copy(destFile, Gio.FileCopyFlags.OVERWRITE, null, null);
                    settings.set_string("progress-gif-path", destPath);
                } else {
                    settings.set_string("progress-gif-path", srcPath);
                }
                settings.set_boolean("progress-gif-enabled", true);
            } catch (_) {}
        });
    });
    customGroup.add(uploadRow);

    const clearRow = new Adw.ActionRow({
        title: _("Clear Custom File"),
        subtitle: _("Remove the custom GIF/WebP and revert to the default slider thumb"),
        activatable: true,
    });
    clearRow.add_prefix(new Gtk.Image({ icon_name: "user-trash-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER, css_classes: ["error"] }));
    clearRow.connect("activated", () => {
        settings.set_string("progress-gif-path", "");
        settings.set_boolean("progress-gif-enabled", false);
    });
    customGroup.add(clearRow);

    const colorGroup = new Adw.PreferencesGroup({
        title: _("Progress Bar Colour"),
        description: _("Set the fill colour of the progress track (disabled when native GNOME slider is active)"),
    });
    page.add(colorGroup);

    const colorRow = new Adw.ActionRow({
        title: _("Bar Colour"),
        subtitle: _("Click the swatch to open the colour picker"),
        activatable: false,
    });

    const colorBtn = new Gtk.ColorButton({ valign: Gtk.Align.CENTER, use_alpha: false });

    const _syncColorSensitivity = () => { colorBtn.sensitive = !getUseSystemColor(); };
    _syncColorSensitivity();

    try { const rgba = new Gdk.RGBA(); rgba.parse(getCurrentColor()); colorBtn.rgba = rgba; } catch (_) {}

    colorBtn.connect("color-set", () => {
        try { settings.set_string("progress-bar-color", _rgbaToHex(colorBtn.get_rgba())); } catch (_) {}
    });
    _sc("changed::progress-bar-color", () => {
        if (_destroyed) return;
        try { const rgba = new Gdk.RGBA(); rgba.parse(getCurrentColor()); colorBtn.rgba = rgba; } catch (_) {}
    });
    _sc("changed::progress-bar-use-system-color", () => { if (!_destroyed) _syncColorSensitivity(); });
    colorRow.add_suffix(colorBtn);
    colorGroup.add(colorRow);

    const colorPresets = [
        { label: _("GNOME Blue"),    hex: "#3584e4" },
        { label: _("Green"),         hex: "#33d17a" },
        { label: _("Purple"),        hex: "#9141ac" },
        { label: _("Red"),           hex: "#e01b24" },
        { label: _("Orange"),        hex: "#ff7800" },
        { label: _("Pink"),          hex: "#dc8add" },
        { label: _("Teal"),          hex: "#2ec27e" },
        { label: _("Sonic Blue"),    hex: "#1565c0" },
        { label: _("Nyan Pink"),     hex: "#cc6fa8" },
        { label: _("Zenitsu Gold"),  hex: "#f5a623" },
    ];

    const colorPresetsGroup = new Adw.PreferencesGroup({
        title: _("Colour Presets"),
        description: _("Quick-apply a colour to the progress bar"),
    });
    page.add(colorPresetsGroup);

    const colorFlow = new Gtk.FlowBox({
        max_children_per_line: 9,
        min_children_per_line: 3,
        selection_mode: Gtk.SelectionMode.NONE,
        homogeneous: true,
        column_spacing: 6,
        row_spacing: 6,
        margin_top: 6,
        margin_bottom: 6,
        margin_start: 6,
        margin_end: 6,
    });

    for (const cp of colorPresets) {
        const btn = new Gtk.Button({ tooltip_text: cp.label, css_classes: ["flat"] });
        const swatch = new Gtk.DrawingArea({ content_width: 24, content_height: 24 });
        swatch.set_draw_func((_w, cr) => {
            const rgba = new Gdk.RGBA();
            rgba.parse(cp.hex);
            cr.setSourceRGBA(rgba.red, rgba.green, rgba.blue, 1.0);
            cr.arc(12, 12, 11, 0, 2 * Math.PI);
            cr.fill();
            cr.setSourceRGBA(0, 0, 0, 0.15);
            cr.arc(12, 12, 11, 0, 2 * Math.PI);
            cr.setLineWidth(1);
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
        subtitle: _("Disable GIF thumb and restore the default bar colour"),
        activatable: true,
    });
    resetRow.add_prefix(new Gtk.Image({ icon_name: "edit-clear-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    resetRow.connect("activated", () => {
        settings.set_boolean("progress-gif-enabled", false);
        settings.set_string("progress-gif-path", "");
        settings.set_string("progress-bar-color", "#3584e4");
        settings.set_boolean("progress-bar-use-system-color", false);
    });
    resetGroup.add(resetRow);
}

function _rgbaToHex(rgba) {
    const to255 = (v) => Math.round(v * 255);
    const hex = (v) => to255(v).toString(16).padStart(2, "0");
    return `#${hex(rgba.red)}${hex(rgba.green)}${hex(rgba.blue)}`;
}