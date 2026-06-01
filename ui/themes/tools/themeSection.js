import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";
import { normaliseThemeUrl } from "../../../utils/core/ThemeEngine.js";
import { showThemeInfoDialog } from "../themeInfoDialog.js";
import { USER_THEMES_DIR, SAMPLE_THEME_SRC } from "../constants.js";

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

export function buildThemeGroup(page, settings, themeEngine, previewArea, applyThemeThumb, getCurrentThemeId, cleanups, destroyedRef) {
    const applyThumb = applyThemeThumb;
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
        if (destroyedRef.value) return;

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
                    applyThumb(t);
                    previewArea.queue_draw();
                }
            });
            row.add_prefix(check);

            row.connect("activated", () => {
                settings.set_string("progress-theme-id", t.id);
                themeEngine.setActiveTheme(t.id);
                applyThumb(t);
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
                    const confirmDlg = new Adw.MessageDialog({
                        heading: _("Remove \u201c%s\u201d?").format(t.label),
                        body: _("This will permanently delete the theme files. This action cannot be undone."),
                        transient_for: page.get_root?.() ?? null,
                        modal: true,
                    });
                    confirmDlg.add_response("cancel", _("Cancel"));
                    confirmDlg.add_response("delete", _("Delete"));
                    confirmDlg.set_response_appearance("delete", Adw.ResponseAppearance.DESTRUCTIVE);
                    confirmDlg.set_default_response("cancel");
                    confirmDlg.connect("response", (_d, resp) => {
                        confirmDlg.destroy();
                        if (resp !== "delete") return;
                        try {
                            if (t.folderPath) {
                                _deleteDir(t.folderPath);
                            } else {
                                const p = GLib.build_filenamev([USER_THEMES_DIR, `${t.id}.theme.js`]);
                                Gio.File.new_for_path(p).delete(null);
                            }
                        } catch (_) {}
                        if (getCurrentThemeId() === t.id)
                            settings.set_string("progress-theme-id", "default");
                        _rebuildThemeRows();
                    });
                    confirmDlg.present();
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
                    showThemeInfoDialog(page, t);
                });
                row.add_suffix(infoBtn);
            }

            themeListBox.append(row);
        }
    };

    _rebuildThemeRows();

    const id = settings.connect("changed::progress-theme-id", () => {
        if (destroyedRef.value) return;
        themeEngine.setActiveTheme(getCurrentThemeId());
        previewArea.queue_draw();
        _rebuildThemeRows();
    });
    cleanups.push(() => { try { settings.disconnect(id); } catch (_) {} });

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
                        if (entry) applyThumb(entry);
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
                        if (entry) applyThumb(entry);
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

            themeEngine.installThemeFromUrl(norm.url, norm.single, cancel, norm.subdir ?? null).then(result => {
                if (cancel.is_cancelled()) return;
                _cancellable = null;
                dlg.destroy();
                if (result.id) {
                    settings.set_string("progress-theme-id", result.id);
                    themeEngine.setActiveTheme(result.id);
                    const te = themeEngine.getThemeEntry(result.id);
                    if (te?.thumbFile) applyThumb(te);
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

        cleanups.push(() => { if (_cancellable) { _cancellable.cancel(); _cancellable = null; } });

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

    return { themeGroup };
}