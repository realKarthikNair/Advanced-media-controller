import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import GLib from "gi://GLib";
import Gio from "gi://Gio";
import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

export function showThemeInfoDialog(page, t, themeEngine) {
    const useAlert = typeof Adw.AlertDialog !== "undefined";
    const root = page.get_root?.() ?? null;

    const contentBox = new Gtk.Box({
        orientation: Gtk.Orientation.VERTICAL,
        spacing: 12,
        margin_top: 4,
    });

    const headerBox = new Gtk.Box({
        orientation: Gtk.Orientation.HORIZONTAL,
        spacing: 12,
        valign: Gtk.Align.CENTER,
    });

    const thumbSize = 56;
    const thumbArea = new Gtk.DrawingArea({
        content_width: thumbSize,
        content_height: thumbSize,
        valign: Gtk.Align.CENTER,
        halign: Gtk.Align.CENTER,
    });

    let _thumbOffset = 0;
    let _thumbAnimId = null;

    const entry = themeEngine?.getThemeEntry ? themeEngine.getThemeEntry(t.id) : null;
    const themeObj = entry?.theme ?? null;
    const thumbFile = t.thumbFile ?? entry?.thumbFile ?? null;
    let pixbuf = null;

    if (thumbFile) {
        try {
            const GdkPixbuf = imports.gi.GdkPixbuf;
            const anim = GdkPixbuf.PixbufAnimation.new_from_file(thumbFile);
            const pb = anim.get_static_image();
            if (pb) pixbuf = pb.scale_simple(thumbSize, thumbSize, GdkPixbuf.InterpType.BILINEAR);
        } catch (_) {}
    }

    const TAU = Math.PI * 2;

    if (themeObj && typeof themeObj.drawThumb === "function") {
        thumbArea.set_draw_func((_w, cr) => {
            const tctx = {
                cr,
                size: thumbSize,
                ratio: 0.5,
                offset: _thumbOffset,
                isPlaying: true,
                cx: thumbSize / 2,
                cy: thumbSize / 2,
                r: thumbSize / 2 - 1,
                pixbuf,
            };
            try { themeObj.drawThumb(tctx); } catch (_) {}
        });

        _thumbAnimId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
            _thumbOffset = (_thumbOffset + 2) % 10000;
            thumbArea.queue_draw();
            return GLib.SOURCE_CONTINUE;
        });
    } else if (pixbuf) {
        thumbArea.set_draw_func((_w, cr) => {
            cr.save();
            cr.arc(thumbSize / 2, thumbSize / 2, thumbSize / 2, 0, TAU);
            cr.clip();
            try {
                const { Gdk } = globalThis._themeGdk ?? {};
                if (Gdk) { Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0); cr.paint(); }
            } catch (_) {}
            cr.restore();
        });
    } else {
        thumbArea.set_draw_func((_w, cr) => {
            const cx = thumbSize / 2, cy = thumbSize / 2, r = thumbSize / 2 - 1;
            cr.save();
            cr.setSourceRGBA(0.208, 0.518, 0.894, 1);
            cr.arc(cx, cy, r, 0, TAU);
            cr.fill();
            cr.setSourceRGBA(1, 1, 1, 0.3);
            cr.setLineWidth(1.5);
            cr.arc(cx, cy, r - 0.75, 0, TAU);
            cr.stroke();
            cr.restore();
        });
    }

    headerBox.append(thumbArea);

    const metaBox = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 2, valign: Gtk.Align.CENTER });
    const titleLabel = new Gtk.Label({
        label: t.label,
        xalign: 0,
        css_classes: ["title-4"],
    });
    metaBox.append(titleLabel);

    const parts = [];
    if (t.author) parts.push(t.author);
    if (t.version) parts.push(`v${t.version}`);
    if (parts.length > 0) {
        const subLabel = new Gtk.Label({
            label: parts.join("  ·  "),
            xalign: 0,
            css_classes: ["dim-label", "caption" ,"bold"],
        });
        metaBox.append(subLabel);
    }
    headerBox.append(metaBox);
    contentBox.append(headerBox);

    if (t.description) {
        const sep = new Gtk.Separator({ orientation: Gtk.Orientation.HORIZONTAL });
        contentBox.append(sep);
        const descLabel = new Gtk.Label({
            label: t.description,
            xalign: 0,
            wrap: true,
            max_width_chars: 42,
        });
        contentBox.append(descLabel);
    }

    if (t.repoUrl) {
        const escapedUrl = t.repoUrl.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        const urlLabel = new Gtk.Label({
            label: `<a href="${escapedUrl}">${escapedUrl}</a>`,
            use_markup: true,
            xalign: 0,
            wrap: true,
            css_classes: ["dim-label", "caption"],
        });
        contentBox.append(urlLabel);
    }

    const _stopAnim = () => {
        if (_thumbAnimId) { GLib.source_remove(_thumbAnimId); _thumbAnimId = null; }
    };

    if (useAlert) {
        const dlg = new Adw.AlertDialog({
            heading: t.label,
            extra_child: contentBox,
        });
        if (t.repoUrl) {
            dlg.add_response("repo", _("Open Repository"));
            dlg.set_response_appearance("repo", Adw.ResponseAppearance.SUGGESTED);
        }
        dlg.add_response("close", _("Close"));
        dlg.set_close_response("close");
        dlg.connect("response", (_d, resp) => {
            _stopAnim();
            if (resp === "repo" && t.repoUrl) {
                try { Gio.AppInfo.launch_default_for_uri(t.repoUrl, null); } catch (_) {}
            }
        });
        dlg.present(root);
    } else {
        const dlg = new Adw.MessageDialog({
            heading: t.label,
            transient_for: root,
            modal: true,
            extra_child: contentBox,
        });
        if (t.repoUrl) {
            dlg.add_response("repo", _("Open Repository"));
            dlg.set_response_appearance("repo", Adw.ResponseAppearance.SUGGESTED);
        }
        dlg.add_response("close", _("Close"));
        dlg.set_close_response("close");
        dlg.connect("response", (_d, resp) => {
            _stopAnim();
            if (resp === "repo" && t.repoUrl) {
                try { Gio.AppInfo.launch_default_for_uri(t.repoUrl, null); } catch (_) {}
            }
            dlg.destroy();
        });

        const keyCtrl = new Gtk.EventControllerKey();
        keyCtrl.connect("key-pressed", (_ctrl, keyval) => {
            if (keyval === Gtk.accelerator_parse("Escape")[0] ||
                keyval === 0xff1b) {
                _stopAnim();
                dlg.destroy();
                return true;
            }
            return false;
        });
        dlg.add_controller(keyCtrl);

        dlg.present();
    }
}

export function buildThemeInfoBody(t) {
    const lines = [];
    if (t.author) lines.push(_("Author: %s").format(t.author));
    if (t.version) lines.push(_("Version: %s").format(t.version));
    if (t.description) lines.push(`\n${t.description}`);
    if (t.repoUrl) lines.push(`\n${t.repoUrl}`);
    return lines.join("\n") || _("No additional information.");
}