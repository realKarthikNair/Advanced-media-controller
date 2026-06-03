import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import Gdk from "gi://Gdk";
import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";
import { ThemeEngine } from "../../utils/core/ThemeEngine.js";
import { loadFirstFrame } from "./helpers/previewHelpers.js";
import { USER_THEMES_DIR, THUMB_SIZE } from "./constants.js";
import { makeSettingsHelpers } from "./helpers/settingsHelpers.js";
import { buildPreview } from "./tools/previewSection.js";
import { buildThemeGroup } from "./tools/themeSection.js";
import { buildGifGroup } from "./tools/gifSection.js";
import { buildColorGroup } from "./tools/colorSection.js";



export function buildProgressBarPage(page, settings, extensionDir) {
    GLib.mkdir_with_parents(USER_THEMES_DIR, 0o755);

    const themeEngine = new ThemeEngine(extensionDir);
    themeEngine.setActiveTheme(
        (() => { try { return settings.get_string("progress-theme-id") || "default"; } catch (_) { return "default"; } })()
    );

    const destroyedRef = { value: false };
    const _cleanups = [];

    globalThis._themeGdk = { Gdk };
    _cleanups.push(() => { delete globalThis._themeGdk; });

    const {
        _sc,
        getCurrentThemeId,
        getCurrentGifPath,
        getCurrentColor,
        getUseSystemColor,
        getUseNativeSlider,
    } = makeSettingsHelpers(settings, _cleanups);

    const { previewArea, setPreviewRatio, setPreviewGifPixbuf, getPreviewGifPixbuf } = buildPreview(
        themeEngine,
        getUseNativeSlider,
        getCurrentColor,
        getUseSystemColor,
        _cleanups,
        destroyedRef
    );

    try {
        const initGifPath = getCurrentGifPath();
        if (initGifPath) setPreviewGifPixbuf(loadFirstFrame(initGifPath, THUMB_SIZE));
    } catch (_) {}

    const previewGroup = new Adw.PreferencesGroup({
        title: _("Preview"),
        description: _("Drag the slider to preview any playback position"),
    });
    page.add(previewGroup);

    const previewBox = new Gtk.Box({
        orientation: Gtk.Orientation.VERTICAL,
        spacing: 6,
        margin_top: 10,
        margin_bottom: 4,
    });
    previewBox.append(previewArea);

    const previewSlider = new Gtk.Scale({
        orientation: Gtk.Orientation.HORIZONTAL,
        draw_value: false,
        hexpand: true,
        value_pos: Gtk.PositionType.LEFT,
    });
    previewSlider.set_range(0, 1);
    previewSlider.set_value(0.48);
    previewSlider.connect("value-changed", () => { setPreviewRatio(previewSlider.get_value()); });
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
        subtitle: _("Follows your system theme colour automatically; disables custom themes"),
    });
    const nativeSwitch = new Gtk.Switch({ valign: Gtk.Align.CENTER, active: getUseNativeSlider() });
    nativeSwitch.connect("notify::active", () => {
        settings.set_boolean("progress-use-native-slider", nativeSwitch.active);
    });
    _sc("changed::progress-use-native-slider", () => {
        if (destroyedRef.value) return;
        nativeSwitch.active = getUseNativeSlider();
        previewArea.queue_draw();
    });
    nativeSliderRow.add_suffix(nativeSwitch);
    sliderModeGroup.add(nativeSliderRow);

    const _applyThemeThumb = (t) => {
        if (!t.thumbFile) return;
        settings.set_string("progress-gif-path", t.thumbFile);
        settings.set_boolean("progress-gif-enabled", true);
        try { setPreviewGifPixbuf(loadFirstFrame(t.thumbFile, THUMB_SIZE)); } catch (_) {}
    };

    buildThemeGroup(
        page, settings, themeEngine, previewArea,
        _applyThemeThumb, getCurrentThemeId, _cleanups, destroyedRef, extensionDir
    );

  

    buildGifGroup(
        page, settings, themeEngine, previewArea,
        getPreviewGifPixbuf, setPreviewGifPixbuf,
        getCurrentGifPath, extensionDir, _cleanups, destroyedRef
    );

    buildColorGroup(
        page, settings, previewArea,
        getCurrentColor, getUseSystemColor, _cleanups, destroyedRef
    );

    const resetGroup = new Adw.PreferencesGroup({ title: _("Reset") });
    page.add(resetGroup);

    const resetRow = new Adw.ActionRow({
        title: _("Reset to Defaults"),
        subtitle: _("Revert to Default theme, disable animated thumb, restore GNOME Blue"),
        activatable: true,
    });
    resetRow.add_prefix(new Gtk.Image({
        icon_name: "edit-clear-symbolic",
        pixel_size: 20,
        valign: Gtk.Align.CENTER,
    }));
    resetRow.connect("activated", () => {
        settings.set_string("progress-theme-id", "default");
        settings.set_boolean("progress-gif-enabled", false);
        settings.set_string("progress-gif-path", "");
        settings.set_string("progress-bar-color", "#3584e4");
        settings.set_boolean("progress-bar-use-system-color", false);
        settings.set_boolean("progress-use-native-slider", false);
        themeEngine.setActiveTheme("default");
        setPreviewGifPixbuf(null);
        previewArea.queue_draw();
    });
    resetGroup.add(resetRow);

    page.connect("destroy", () => {
        destroyedRef.value = true;
        for (const fn of _cleanups) try { fn(); } catch (_) {}
        themeEngine.destroy();
    });
}