import Adw from "gi://Adw";
import Gio from "gi://Gio";
import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

export function showThemeInfoDialog(page, t) {
    const dialog = new Adw.MessageDialog({
        heading: t.label,
        body: buildThemeInfoBody(t),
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

export function buildThemeInfoBody(t) {
    const lines = [];
    if (t.author) lines.push(_("Author: %s").format(t.author));
    if (t.version) lines.push(_("Version: %s").format(t.version));
    if (t.description) lines.push(`\n${t.description}`);
    if (t.repoUrl) lines.push(`\n${t.repoUrl}`);
    return lines.join("\n") || _("No additional information.");
}