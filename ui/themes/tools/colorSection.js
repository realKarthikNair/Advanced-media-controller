import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import Gdk from "gi://Gdk";
import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";
import { rgbaToHex } from "../helpers/previewHelpers.js";
import { TAU, COLOR_PRESETS } from "../constants.js";

export function buildColorGroup(page, settings, previewArea, getCurrentColor, getUseSystemColor, cleanups, destroyedRef) {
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

    let colorBtn;

    const idSysColor = settings.connect("changed::progress-bar-use-system-color", () => {
        if (destroyedRef.value) return;
        sysSwitch.active = getUseSystemColor();
        colorBtn.sensitive = !sysSwitch.active;
        previewArea.queue_draw();
    });
    cleanups.push(() => { try { settings.disconnect(idSysColor); } catch (_) {} });

    sysColorRow.add_suffix(sysSwitch);
    colorGroup.add(sysColorRow);

    const colorRow = new Adw.ActionRow({
        title: _("Custom Bar Colour"),
        subtitle: _("Click the swatch to open the colour picker"),
        activatable: false,
    });
    colorBtn = new Gtk.ColorButton({ valign: Gtk.Align.CENTER, use_alpha: false, sensitive: !getUseSystemColor() });
    try { const rgba = new Gdk.RGBA(); rgba.parse(getCurrentColor()); colorBtn.rgba = rgba; } catch (_) {}
    colorBtn.connect("color-set", () => {
        try { settings.set_string("progress-bar-color", rgbaToHex(colorBtn.get_rgba())); } catch (_) {}
    });

    const idBarColor = settings.connect("changed::progress-bar-color", () => {
        if (destroyedRef.value) return;
        try { const rgba = new Gdk.RGBA(); rgba.parse(getCurrentColor()); colorBtn.rgba = rgba; } catch (_) {}
        previewArea.queue_draw();
    });
    cleanups.push(() => { try { settings.disconnect(idBarColor); } catch (_) {} });

    colorRow.add_suffix(colorBtn);
    colorGroup.add(colorRow);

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

    return { colorGroup, colorPresetsGroup };
}