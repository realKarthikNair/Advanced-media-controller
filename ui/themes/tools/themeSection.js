import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import GdkPixbuf from "gi://GdkPixbuf";
import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";
import { normaliseThemeUrl } from "../../../utils/core/ThemeEngine.js";
import { showThemeInfoDialog } from "../themeInfoDialog.js";
import { resolveGifPath, loadFirstFrame } from "../helpers/previewHelpers.js";
import { USER_THEMES_DIR, SAMPLE_THEME_SRC, THUMB_SIZE, PRESET_GIFS } from "../constants.js";

const _BUILTIN_MEDIA_MAP = Object.fromEntries(
    PRESET_GIFS.map(p => [p.themeId, p.file])
);

function _showDialog({ heading, body, responses, defaultResponse, root, onResponse }) {
    const useAlert = typeof Adw.AlertDialog !== "undefined";
    if (useAlert) {
        const dlg = new Adw.AlertDialog({ heading, body });
        for (const [id, label] of responses) dlg.add_response(id, label);
        if (defaultResponse) dlg.set_default_response(defaultResponse);
        dlg.connect("response", (_d, resp) => onResponse(resp));
        dlg.present(root ?? null);
    } else {
        const dlg = new Adw.MessageDialog({ heading, body, transient_for: root ?? null, modal: true });
        for (const [id, label] of responses) dlg.add_response(id, label);
        if (defaultResponse) dlg.set_default_response(defaultResponse);
        dlg.connect("response", (_d, resp) => { dlg.destroy(); onResponse(resp); });
        dlg.present();
    }
}

function _themeSubtitle(t) {
    if (t.builtin) return _("Built-in");
    const parts = [];
    if (t.author) parts.push(t.author);
    if (t.version) parts.push(`v${t.version}`);
    return parts.join("  ·  ") || _("User theme");
}

function _hasInfo(t) {
    return !t.builtin && !!(t.author || t.version || t.description || t.repoUrl);
}

function _resolveBuiltinPixbuf(t, extensionDir) {
    if (t.thumbFile) {
        try {
            return GdkPixbuf.Pixbuf.new_from_file_at_scale(t.thumbFile, THUMB_SIZE, THUMB_SIZE, true);
        } catch (_) {}
    }
    const mediaFile = _BUILTIN_MEDIA_MAP[t.id];
    if (mediaFile && extensionDir) {
        const resolved = resolveGifPath(extensionDir, mediaFile);
        if (resolved) return loadFirstFrame(resolved, THUMB_SIZE);
    }
    return null;
}

function _makeAnimatedThumbWidget(t, themeEngine, extensionDir, cleanups, destroyedRef) {
    const entry = themeEngine.getThemeEntry ? themeEngine.getThemeEntry(t.id) : null;
    const themeObj = entry?.theme ?? null;
    const pixbuf = _resolveBuiltinPixbuf(t, extensionDir);

    const size = THUMB_SIZE;
    const area = new Gtk.DrawingArea({
        content_width: size,
        content_height: size,
        valign: Gtk.Align.CENTER,
    });

    if (!themeObj || typeof themeObj.drawThumb !== "function") {
        if (pixbuf) {
            area.set_draw_func((_w, cr) => {
                const TAU = Math.PI * 2;
                cr.save();
                cr.arc(size / 2, size / 2, size / 2, 0, TAU);
                cr.clip();
                try {
                    const { Gdk } = globalThis._themeGdk ?? {};
                    if (Gdk) { Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0); cr.paint(); }
                } catch (_) {}
                cr.restore();
            });
        } else {
            area.set_draw_func((_w, cr) => {
                const TAU = Math.PI * 2;
                const cx = size / 2, cy = size / 2, r = size / 2 - 1;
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
        return area;
    }

    let offset = 0;
    area.set_draw_func((_w, cr) => {
        const tctx = {
            cr, size,
            ratio: 0.5,
            offset,
            isPlaying: true,
            cx: size / 2, cy: size / 2, r: size / 2 - 1,
            pixbuf,
        };
        try { themeObj.drawThumb(tctx); } catch (_) {}
    });

    let animId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
        if (destroyedRef.value) return GLib.SOURCE_REMOVE;
        offset = (offset + 2) % 10000;
        area.queue_draw();
        return GLib.SOURCE_CONTINUE;
    });
    cleanups.push(() => { if (animId) { GLib.source_remove(animId); animId = null; } });

    return area;
}

function _getRoot(page) {
    try { return page.get_root?.() ?? null; } catch (_) { return null; }
}

export function buildThemeGroup(page, settings, themeEngine, previewArea, applyThemeThumb, getCurrentThemeId, cleanups, destroyedRef, extensionDir) {
    const applyThumb = applyThemeThumb;

    const themeGroup = new Adw.PreferencesGroup({
        title: _("Theme"),
        description: _("Choose a built-in theme or install a custom one"),
    });
    page.add(themeGroup);

    const scrollWin = new Gtk.ScrolledWindow({
        min_content_height: 360,
        max_content_height: 620,
        vscrollbar_policy: Gtk.PolicyType.AUTOMATIC,
        hscrollbar_policy: Gtk.PolicyType.NEVER,
        margin_top: 2,
        margin_bottom: 2,
    });

    const themeListBox = new Gtk.ListBox({
        selection_mode: Gtk.SelectionMode.NONE,
        css_classes: ["boxed-list"],
    });
    scrollWin.set_child(themeListBox);

    const scrollRow = new Adw.ActionRow({ activatable: false });
    scrollRow.set_child(scrollWin);
    themeGroup.add(scrollRow);

    const _rowAnimCleanups = [];
    cleanups.push(() => {
        for (const fn of _rowAnimCleanups) { try { fn(); } catch (_) {} }
        _rowAnimCleanups.length = 0;
    });

    const _clearRowAnims = () => {
        for (const fn of _rowAnimCleanups) { try { fn(); } catch (_) {} }
        _rowAnimCleanups.length = 0;
    };

    const _activateTheme = (t) => {
        settings.set_string("progress-theme-id", t.id);
        themeEngine.setActiveTheme(t.id);
        if (t.thumbFile) applyThumb(t);
        previewArea.queue_draw();
        _rebuildThemeRows();
    };

    const _scrollToTheme = (themeId) => {
        GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            if (destroyedRef.value) return GLib.SOURCE_REMOVE;
            const adj = scrollWin.get_vadjustment();
            if (!adj) return GLib.SOURCE_REMOVE;
            const themes = themeEngine.listThemes();
            let targetIndex = -1;
            for (let i = 0; i < themes.length; i++) {
                if (themes[i].id === themeId) { targetIndex = i; break; }
            }
            if (targetIndex < 0) return GLib.SOURCE_REMOVE;
            let offsetY = 0;
            let rowHeight = 0;
            let rowChild = themeListBox.get_first_child();
            let idx = 0;
            while (rowChild) {
                const h = rowChild.get_allocated_height();
                if (idx === targetIndex) { rowHeight = h; break; }
                offsetY += h;
                rowChild = rowChild.get_next_sibling();
                idx++;
            }
            const pageSize = adj.get_page_size();
            const upper = adj.get_upper();
            const center = offsetY + rowHeight / 2 - pageSize / 2;
            adj.set_value(Math.max(0, Math.min(upper - pageSize, center)));
            return GLib.SOURCE_REMOVE;
        });
    };

    const _rebuildThemeRows = () => {
        if (destroyedRef.value) return;

        const vadj = scrollWin.get_vadjustment();
        const savedScroll = vadj ? vadj.get_value() : 0;

        _clearRowAnims();

        let child = themeListBox.get_first_child();
        while (child) {
            const next = child.get_next_sibling();
            themeListBox.remove(child);
            child = next;
        }

        const currentId = getCurrentThemeId();
        const _all = themeEngine.listThemes();
        const themes = [..._all.filter(t => t.id === currentId), ..._all.filter(t => t.id !== currentId)];

        for (const t of themes) {
            const isActive = t.id === currentId;

            const row = new Adw.ActionRow({
                title: t.label,
                subtitle: _themeSubtitle(t),
                activatable: !isActive,
            });

            if (isActive) row.add_css_class("accent");

            const thumbWidget = _makeAnimatedThumbWidget(t, themeEngine, extensionDir, _rowAnimCleanups, destroyedRef);
            row.add_prefix(thumbWidget);

            const check = new Gtk.CheckButton({ valign: Gtk.Align.CENTER, active: isActive });
            check.connect("toggled", () => { if (check.active) _activateTheme(t); });
            row.add_prefix(check);

            row.connect("activated", () => { _activateTheme(t); });

            const suffixBox = new Gtk.Box({ spacing: 0, valign: Gtk.Align.CENTER });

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
                suffixBox.append(linkBtn);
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
                    const root = _getRoot(page);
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
                    _showDialog({
                        heading: _("Remove \u201c%s\u201d?").format(t.label),
                        body: _("This will permanently delete the theme files."),
                        responses: [["cancel", _("Cancel")], ["delete", _("Delete")]],
                        defaultResponse: "cancel",
                        root: _getRoot(page),
                        onResponse: (resp) => {
                            if (resp !== "delete") return;
                            themeEngine.deleteUserTheme(t.id);
                            if (getCurrentThemeId() === t.id)
                                settings.set_string("progress-theme-id", "default");
                            _rebuildThemeRows();
                        },
                    });
                });

                suffixBox.append(exportBtn);
                suffixBox.append(delBtn);
            }

            if (_hasInfo(t)) {
                const infoBtn = new Gtk.Button({
                    icon_name: "dialog-information-symbolic",
                    valign: Gtk.Align.CENTER,
                    css_classes: ["flat"],
                    tooltip_text: _("Theme info"),
                });
                infoBtn.connect("clicked", () => { showThemeInfoDialog(page, t, themeEngine); });
                suffixBox.append(infoBtn);
            }

            if (suffixBox.get_first_child()) row.add_suffix(suffixBox);

            themeListBox.append(row);
        }

        if (savedScroll > 0) {
            GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                if (destroyedRef.value) return GLib.SOURCE_REMOVE;
                const adj = scrollWin.get_vadjustment();
                if (adj) adj.set_value(savedScroll);
                return GLib.SOURCE_REMOVE;
            });
        }

        const activeId = getCurrentThemeId();
        if (activeId) _scrollToTheme(activeId);
    };

    _rebuildThemeRows();

    const idTheme = settings.connect("changed::progress-theme-id", () => {
        if (destroyedRef.value) return;
        themeEngine.setActiveTheme(getCurrentThemeId());
        previewArea.queue_draw();
        _rebuildThemeRows();
    });
    cleanups.push(() => { try { settings.disconnect(idTheme); } catch (_) {} });

    const installGroup = new Adw.PreferencesGroup({ title: _("Install Themes") });
    page.add(installGroup);

    const installRow = new Adw.ActionRow({
        title: _("Install Theme Folder"),
        subtitle: _("Folder with a .theme.js file (and optional metadata.json)"),
        activatable: true,
    });
    installRow.add_prefix(new Gtk.Image({ icon_name: "folder-open-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    installRow.add_suffix(new Gtk.Image({ icon_name: "go-next-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));
    installRow.connect("activated", () => {
        const dlg = new Gtk.FileDialog({ title: _("Choose a theme folder"), modal: true });
        const root = _getRoot(page);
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
                        if (entry?.thumbFile) applyThumb(entry);
                        previewArea.queue_draw();
                    }
                    _rebuildThemeRows();
                    if (installedId) _scrollToTheme(installedId);
                } else {
                    _showDialog({
                        heading: _("Install failed"),
                        body: _("The folder must contain a .theme.js file."),
                        responses: [["close", _("OK")]],
                        root,
                        onResponse: () => {},
                    });
                }
            } catch (_) {}
        });
    });
    installGroup.add(installRow);

    const installFileRow = new Adw.ActionRow({
        title: _("Install .theme.js File"),
        subtitle: _("Single-file theme without metadata"),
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
        const root = _getRoot(page);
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
                        if (entry?.thumbFile) applyThumb(entry);
                        previewArea.queue_draw();
                    }
                    _rebuildThemeRows();
                    if (loadedId) _scrollToTheme(loadedId);
                }
            } catch (_) {}
        });
    });
    installGroup.add(installFileRow);

    const installUrlRow = new Adw.ActionRow({
        title: _("Install from URL"),
        subtitle: _("GitHub, Codeberg, GitLab \u2014 repo, subfolder, or raw .theme.js"),
        activatable: true,
    });
    installUrlRow.add_prefix(new Gtk.Image({ icon_name: "network-receive-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    installUrlRow.add_suffix(new Gtk.Image({ icon_name: "go-next-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));
    installUrlRow.connect("activated", () => {
        const root = _getRoot(page);

        const urlEntry = new Gtk.Entry({
            placeholder_text: _("https://codeberg.org/user/repo"),
            hexpand: true,
            activates_default: true,
        });

        const progressBar = new Gtk.ProgressBar({ visible: false, show_text: true, hexpand: true });
        const fileCountLabel = new Gtk.Label({ label: "", xalign: 0, visible: false, css_classes: ["caption", "dim-label"] });
        const statusLabel = new Gtk.Label({ label: "", wrap: true, xalign: 0, visible: false, css_classes: ["dim-label"] });

        const progressBox = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 4 });
        progressBox.append(progressBar);
        progressBox.append(fileCountLabel);

        const contentBox = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10, margin_top: 4 });
        contentBox.append(urlEntry);
        contentBox.append(progressBox);
        contentBox.append(statusLabel);

        const _STAGE_LABELS = {
            listing:     _("Listing files\u2026"),
            downloading: _("Downloading\u2026"),
            extracting:  _("Extracting\u2026"),
            installing:  _("Installing\u2026"),
            done:        _("Done"),
        };

        const _setStatus = (msg, isError) => {
            statusLabel.label = msg;
            statusLabel.css_classes = isError ? ["error"] : ["dim-label"];
            statusLabel.visible = !!msg;
        };

        const _onProgress = (stage, fraction, detail) => {
            GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                if (destroyedRef.value) return GLib.SOURCE_REMOVE;
                progressBar.visible = true;
                progressBar.fraction = Math.max(0, Math.min(1, fraction));
                progressBar.text = _STAGE_LABELS[stage] ?? stage;
                if (detail) { fileCountLabel.label = detail; fileCountLabel.visible = true; }
                else fileCountLabel.visible = false;
                return GLib.SOURCE_REMOVE;
            });
        };

        let _cancellable = null;
        let _dlgWidget = null;

        const _doInstall = () => {
            const input = urlEntry.text.trim();
            if (!input) return;

            const norm = normaliseThemeUrl(input);
            if (!norm.ok) {
                _setStatus(_("Unrecognised URL. Paste a GitHub, Codeberg, or GitLab link."), true);
                return;
            }

            if (_dlgWidget) {
                try { _dlgWidget.set_response_enabled?.("install", false); } catch (_) {}
                try { _dlgWidget.set_response_enabled?.("cancel", false); } catch (_) {}
            }
            urlEntry.sensitive = false;
            progressBar.visible = true;
            progressBar.fraction = 0;
            progressBar.text = _("Starting\u2026");
            fileCountLabel.visible = false;
            _setStatus("", false);

            _cancellable = new Gio.Cancellable();
            const cancel = _cancellable;

            themeEngine.installThemeFromUrl(
                norm.url, norm.single, cancel,
                norm.subdir ?? null, _onProgress,
                norm._cbRepoName ?? null, norm._cbBranch ?? null,
                norm
            ).then(result => {
                if (cancel.is_cancelled()) return;
                _cancellable = null;
                try { _dlgWidget?.close?.(); _dlgWidget?.destroy?.(); } catch (_) {}
                if (result?.id) {
                    settings.set_string("progress-theme-id", result.id);
                    themeEngine.setActiveTheme(result.id);
                    const entry = themeEngine.getThemeEntry(result.id);
                    if (entry?.thumbFile) applyThumb({ id: result.id, thumbFile: entry.thumbFile });
                    else if (result.thumbFile) applyThumb({ id: result.id, thumbFile: result.thumbFile });
                    previewArea.queue_draw();
                }
                _rebuildThemeRows();
                if (result?.id) _scrollToTheme(result.id);
            }).catch(err => {
                if (cancel.is_cancelled()) return;
                _cancellable = null;
                progressBar.visible = false;
                fileCountLabel.visible = false;
                if (_dlgWidget) {
                    try { _dlgWidget.set_response_enabled?.("install", true); } catch (_) {}
                    try { _dlgWidget.set_response_enabled?.("cancel", true); } catch (_) {}
                }
                urlEntry.sensitive = true;
                const msg = err?.message ?? String(err);
                const friendly = {
                    empty_response: _("The server returned an empty response. Check the URL."),
                    extract_failed: _("Could not extract the archive. Ensure \u2018unzip\u2019 or \u2018tar\u2019 is installed."),
                    no_theme_found: _("No theme found. The folder must contain a .theme.js file."),
                };
                _setStatus(friendly[msg] ?? _("Download failed: %s").format(msg), true);
            });
        };

        const useAlert = typeof Adw.AlertDialog !== "undefined";

        if (useAlert) {
            const dlg = new Adw.AlertDialog({
                heading: _("Install Theme from URL"),
                body: _("Paste a GitHub, Codeberg, or GitLab repo, subfolder, or direct .theme.js URL."),
                extra_child: contentBox,
            });
            dlg.add_response("cancel", _("Cancel"));
            dlg.add_response("install", _("Install"));
            dlg.set_response_appearance("install", Adw.ResponseAppearance.SUGGESTED);
            dlg.set_default_response("install");
            _dlgWidget = dlg;
            dlg.connect("response", (_d, resp) => {
                if (resp === "cancel") { if (_cancellable) { _cancellable.cancel(); _cancellable = null; } return; }
                if (resp === "install") _doInstall();
            });
            cleanups.push(() => { if (_cancellable) { _cancellable.cancel(); _cancellable = null; } });
            dlg.present(root);
            urlEntry.grab_focus();
        } else {
            const dlg = new Adw.MessageDialog({
                heading: _("Install Theme from URL"),
                body: _("Paste a GitHub, Codeberg, or GitLab repo, subfolder, or direct .theme.js URL."),
                transient_for: root,
                modal: true,
                extra_child: contentBox,
            });
            dlg.add_response("cancel", _("Cancel"));
            dlg.add_response("install", _("Install"));
            dlg.set_response_appearance("install", Adw.ResponseAppearance.SUGGESTED);
            dlg.set_default_response("install");
            _dlgWidget = dlg;
            dlg.connect("response", (_d, resp) => {
                if (resp === "cancel") { if (_cancellable) { _cancellable.cancel(); _cancellable = null; } dlg.destroy(); return; }
                if (resp !== "install") { dlg.destroy(); return; }
                _doInstall();
            });
            cleanups.push(() => { if (_cancellable) { _cancellable.cancel(); _cancellable = null; } });
            dlg.present();
            urlEntry.grab_focus();
        }
    });
    installGroup.add(installUrlRow);

    const authoringGroup = new Adw.PreferencesGroup({ title: _("Authoring") });
    page.add(authoringGroup);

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
            _showDialog({
                heading: _("Theme file created"),
                body: _("Edit the file to create your custom theme:\n%s").format(destPath),
                responses: [["ok", _("Open Folder")], ["close", _("OK")]],
                defaultResponse: "close",
                root: _getRoot(page),
                onResponse: (resp) => {
                    if (resp === "ok") {
                        try { Gio.AppInfo.launch_default_for_uri(Gio.File.new_for_path(USER_THEMES_DIR).get_uri(), null); } catch (_) {}
                    }
                },
            });
        } catch (_) {}
    });
    authoringGroup.add(createRow);

    const userDirRow = new Adw.ActionRow({
        title: _("Open Themes Folder"),
        subtitle: USER_THEMES_DIR,
        activatable: true,
    });
    userDirRow.add_prefix(new Gtk.Image({ icon_name: "folder-open-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    userDirRow.connect("activated", () => {
        try { Gio.AppInfo.launch_default_for_uri(Gio.File.new_for_path(USER_THEMES_DIR).get_uri(), null); } catch (_) {}
    });
    authoringGroup.add(userDirRow);

    const docsRow = new Adw.ActionRow({
        title: _("Theme Authoring Guide"),
        subtitle: _("How to create and share custom themes"),
        activatable: true,
    });
    docsRow.add_prefix(new Gtk.Image({ icon_name: "help-contents-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
    docsRow.add_suffix(new Gtk.Image({ icon_name: "web-browser-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));
    docsRow.connect("activated", () => {
        try { Gio.AppInfo.launch_default_for_uri("https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/src/branch/alpha/THEME_SYSTEM.md", null); } catch (_) {}
    });
    authoringGroup.add(docsRow);

    const browseRow = new Adw.ActionRow({ activatable: true });
        browseRow.set_title(_("Theme Installation &amp; Sharing Guide"));
        browseRow.set_subtitle(_("Learn how to install and share themes"));
        browseRow.add_prefix(new Gtk.Image({ icon_name: "emblem-shared-symbolic", pixel_size: 20, valign: Gtk.Align.CENTER }));
        browseRow.add_suffix(new Gtk.Image({ icon_name: "web-browser-symbolic", pixel_size: 16, valign: Gtk.Align.CENTER }));
        browseRow.connect("activated", () => {
            try { Gio.AppInfo.launch_default_for_uri("https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller/src/branch/alpha/THEMES.md", null); } catch (_) {}
        });
        authoringGroup.add(browseRow);

    return { themeGroup };
}