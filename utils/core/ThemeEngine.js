import GLib from "gi://GLib";
import Gio from "gi://Gio";
import Cairo from "gi://cairo";

export const THEME_API_VERSION = 1;

export { ThemeContext } from "./themeContext.js";
export { ThumbContext } from "./themeContext.js";
export { normaliseThemeUrl } from "./themeUtils.js";

import {
    loadContentsAsync,
    extractArchive,
    scanForThemeFolderRecursive,
    rimraf,
    copyDirRecursive,
    parseMetadata,
    loadThemeJs,
} from "./themeUtils.js";

import { BUILTIN_THEMES } from "./builtinThemes.js";

export class ThemeEngine {
    constructor(extensionDir) {
        this._extensionDir = extensionDir;
        this._themes = new Map();
        this._activeThemeId = "default";
        this._activeTheme = null;
        this._monitor = null;
        this._userThemesDir = GLib.build_filenamev([
            GLib.get_user_data_dir(),
            "gnome-shell", "extensions", "Advanced-media-controller-themes",
        ]);
        this._loadBuiltins();
        this._watchUserDir();
    }

    _loadBuiltins() {
        for (const theme of BUILTIN_THEMES) {
            const thumbFile = this._findBuiltinThumb(theme.id);
            this._themes.set(theme.id, { theme, meta: null, builtin: true, folderPath: null, thumbFile });
        }
    }

    _findBuiltinThumb(themeId) {
        if (!this._extensionDir) return null;
        const bases = [
            GLib.build_filenamev([this._extensionDir, "themes", themeId]),
            GLib.build_filenamev([this._extensionDir, "utils", "core", "themes", themeId]),
            GLib.build_filenamev([this._extensionDir, "assets", "themes", themeId]),
        ];
        for (const base of bases) {
            for (const name of ["thumb.gif", "thumb.webp", "thumb.png", "preview.gif", "preview.png"]) {
                const p = GLib.build_filenamev([base, name]);
                if (GLib.file_test(p, GLib.FileTest.EXISTS)) return p;
            }
        }
        return null;
    }

    _watchUserDir() {
        try {
            GLib.mkdir_with_parents(this._userThemesDir, 0o755);
            const dir = Gio.File.new_for_path(this._userThemesDir);
            this._monitor = dir.monitor_directory(Gio.FileMonitorFlags.NONE, null);
            this._monitor.connect("changed", () => this._reloadUserThemes());
            this._reloadUserThemes();
        } catch (_) {}
    }

    _reloadUserThemes() {
        const builtinIds = new Set(BUILTIN_THEMES.map(t => t.id));
        for (const id of [...this._themes.keys()]) {
            if (!builtinIds.has(id)) this._themes.delete(id);
        }

        try {
            const dir = Gio.File.new_for_path(this._userThemesDir);
            const iter = dir.enumerate_children(
                "standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null
            );
            let info;
            while ((info = iter.next_file(null)) !== null) {
                if (info.get_file_type() !== Gio.FileType.DIRECTORY) continue;
                const folderPath = GLib.build_filenamev([this._userThemesDir, info.get_name()]);
                this._loadUserThemeFolder(folderPath, info.get_name());
            }
        } catch (_) {}

        try {
            const dir = Gio.File.new_for_path(this._userThemesDir);
            const iter = dir.enumerate_children(
                "standard::name", Gio.FileQueryInfoFlags.NONE, null
            );
            let info;
            while ((info = iter.next_file(null)) !== null) {
                const name = info.get_name();
                if (!name.endsWith(".theme.js")) continue;
                const jsPath = GLib.build_filenamev([this._userThemesDir, name]);
                this._loadLegacyUserTheme(jsPath);
            }
        } catch (_) {}
    }

    _loadUserThemeFolder(folderPath, folderName) {
        const metaPath = GLib.build_filenamev([folderPath, "metadata.json"]);
        const meta = parseMetadata(metaPath);

        let resolvedJs = null;
        const candidates = [
            GLib.build_filenamev([folderPath, `${folderName}.theme.js`]),
            GLib.build_filenamev([folderPath, "theme.js"]),
        ];
        for (const c of candidates) {
            if (GLib.file_test(c, GLib.FileTest.EXISTS)) { resolvedJs = c; break; }
        }
        if (!resolvedJs) {
            try {
                const dir = Gio.File.new_for_path(folderPath);
                const iter = dir.enumerate_children("standard::name", Gio.FileQueryInfoFlags.NONE, null);
                let info;
                while ((info = iter.next_file(null)) !== null) {
                    const n = info.get_name();
                    if (n.endsWith(".theme.js")) {
                        resolvedJs = GLib.build_filenamev([folderPath, n]);
                        break;
                    }
                }
            } catch (_) {}
        }

        if (!resolvedJs) return;

        const theme = loadThemeJs(resolvedJs, Cairo, THEME_API_VERSION);
        if (!theme) return;

        if (BUILTIN_THEMES.find(b => b.id === theme.id)) return;

        if (meta) {
            theme.label = meta.name || theme.label || theme.id;
            theme.author = meta.author || theme.author || "";
            theme.version = meta.version || theme.version || "1.0";
            theme.description = meta.description || "";
            theme.repoUrl = meta.repoUrl || meta.url || "";
        }

        const thumbFile = meta?.thumb
            ? GLib.build_filenamev([folderPath, meta.thumb])
            : this._findThumb(folderPath);

        this._themes.set(theme.id, { theme, meta, builtin: false, folderPath, thumbFile });
    }

    _findThumb(folderPath) {
        for (const name of ["thumb.gif", "thumb.webp", "thumb.png", "preview.gif", "preview.png"]) {
            const p = GLib.build_filenamev([folderPath, name]);
            if (GLib.file_test(p, GLib.FileTest.EXISTS)) return p;
        }
        return null;
    }

    _loadLegacyUserTheme(jsPath) {
        const theme = loadThemeJs(jsPath, Cairo, THEME_API_VERSION);
        if (!theme) return;
        if (BUILTIN_THEMES.find(b => b.id === theme.id)) return;
        if (this._themes.has(theme.id)) return;
        this._themes.set(theme.id, { theme, meta: null, builtin: false, folderPath: null, thumbFile: null });
    }

    setActiveTheme(id) {
        this._activeThemeId = id || "default";
        const entry = this._themes.get(this._activeThemeId);
        this._activeTheme = entry ? entry.theme : null;
    }

    getActiveTheme() {
        const entry = this._themes.get(this._activeThemeId);
        return (entry ? entry.theme : null) ?? this._themes.get("default")?.theme ?? null;
    }

    getActiveThemeEntry() {
        return this._themes.get(this._activeThemeId) ?? this._themes.get("default") ?? null;
    }

    getThemeEntry(id) {
        return this._themes.get(id) ?? null;
    }

    listThemes() {
        return [...this._themes.values()].map(entry => {
            const meta = entry.meta;
            const theme = entry.theme;
            return {
                id: theme.id,
                label: meta?.name || theme.label || theme.id,
                author: meta?.author || theme.author || "",
                version: meta?.version || theme.version || "1.0",
                description: meta?.description || theme.description || "",
                repoUrl: meta?.repoUrl || meta?.url || theme.repoUrl || "",
                builtin: !!entry.builtin,
                folderPath: entry.folderPath || null,
                thumbFile: entry.thumbFile || null,
                meta: meta || null,
            };
        });
    }

    getUserThemesDir() {
        return this._userThemesDir;
    }

    getInstalledFolderThemeId(destFolderPath) {
        for (const [id, entry] of this._themes) {
            if (!entry.builtin && entry.folderPath === destFolderPath) return id;
        }
        return null;
    }

    getInstalledFileThemeId(destFilePath) {
        const basename = GLib.path_get_basename(destFilePath);
        for (const [id, entry] of this._themes) {
            if (!entry.builtin && !entry.folderPath && basename === `${id}.theme.js`) return id;
        }
        for (const [id, entry] of this._themes) {
            if (!entry.builtin && !entry.folderPath) return id;
        }
        return null;
    }

    installThemeFolder(srcFolderPath) {
        try {
            let hasJs = false;
            try {
                const dir = Gio.File.new_for_path(srcFolderPath);
                const iter = dir.enumerate_children("standard::name", Gio.FileQueryInfoFlags.NONE, null);
                let info;
                while ((info = iter.next_file(null)) !== null) {
                    if (info.get_name().endsWith(".theme.js")) { hasJs = true; break; }
                }
            } catch (_) {}
            const metaSrc = GLib.build_filenamev([srcFolderPath, "metadata.json"]);
            if (!GLib.file_test(metaSrc, GLib.FileTest.EXISTS) || !hasJs) return null;
            const name = GLib.path_get_basename(srcFolderPath);
            const dest = GLib.build_filenamev([this._userThemesDir, name]);
            copyDirRecursive(srcFolderPath, dest);
            this._reloadUserThemes();
            return dest;
        } catch (_) {
            return null;
        }
    }

    installThemeFile(srcPath) {
        try {
            const basename = GLib.path_get_basename(srcPath);
            const dest = GLib.build_filenamev([this._userThemesDir, basename]);
            Gio.File.new_for_path(srcPath).copy(
                Gio.File.new_for_path(dest), Gio.FileCopyFlags.OVERWRITE, null, null
            );
            this._reloadUserThemes();
            return dest;
        } catch (_) {
            return null;
        }
    }

    deleteUserTheme(themeId) {
        const entry = this._themes.get(themeId);
        if (!entry || entry.builtin) return false;
        try {
            if (entry.folderPath) {
                _deleteDirRecursive(entry.folderPath);
            } else {
                const jsPath = GLib.build_filenamev([this._userThemesDir, `${themeId}.theme.js`]);
                try { Gio.File.new_for_path(jsPath).delete(null); } catch (_) {}
            }
        } catch (_) {}
        this._themes.delete(themeId);
        return true;
    }

    async installThemeFromUrl(normUrl, isSingle, cancellable, subdir, onProgress, _cbRepoName, _cbBranch) {
        if (onProgress) onProgress("downloading", 0, null);

        if (!isSingle && subdir) {
            try {
                const result = await this._installSubdirViaApi(
                    normUrl, subdir, cancellable, onProgress, _cbRepoName, _cbBranch
                );
                if (result) {
                    if (result.id) {
                        const entry = this._themes.get(result.id);
                        result.thumbFile = entry?.thumbFile ?? null;
                    }
                    return result;
                }
            } catch (_) {}
        }

        const bytes = await loadContentsAsync(
            Gio.File.new_for_uri(normUrl),
            cancellable ?? null,
            (p) => { if (onProgress) onProgress("downloading", p * 0.7, null); }
        );

        if (onProgress) onProgress("downloading", 0.7, null);

        if (isSingle) {
            if (onProgress) onProgress("installing", 0.85, null);
            const basename = GLib.path_get_basename(normUrl.split("?")[0]);
            const dest = GLib.build_filenamev([this._userThemesDir, basename]);
            GLib.mkdir_with_parents(this._userThemesDir, 0o755);
            Gio.File.new_for_path(dest).replace_contents(
                bytes, null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null
            );
            this._reloadUserThemes();
            const id = this.getInstalledFileThemeId(dest);
            const entry = id ? this._themes.get(id) : null;
            if (onProgress) onProgress("done", 1.0, null);
            return { ok: true, type: "file", dest, id, thumbFile: entry?.thumbFile ?? null };
        }

        const isTarGz = normUrl.endsWith(".tar.gz") || normUrl.endsWith(".tgz");
        const ext = isTarGz ? ".tar.gz" : ".zip";
        const tmpBase = GLib.build_filenamev([GLib.get_tmp_dir(), `amc-theme-${GLib.get_monotonic_time()}`]);
        const archivePath = `${tmpBase}${ext}`;
        const extractDir = `${tmpBase}-extracted`;

        try {
            GLib.mkdir_with_parents(tmpBase, 0o755);
            Gio.File.new_for_path(archivePath).replace_contents(
                bytes, null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null
            );

            if (onProgress) onProgress("extracting", 0.72, null);
            await extractArchive(archivePath, extractDir, isTarGz);
            if (onProgress) onProgress("extracting", 0.82, null);

            let searchRoot = extractDir;

            if (subdir) {
                const subdirParts = subdir.split("/");
                const direct = GLib.build_filenamev([extractDir, ...subdirParts]);
                if (GLib.file_test(direct, GLib.FileTest.IS_DIR)) {
                    searchRoot = direct;
                } else {
                    let resolved = false;

                    if (_cbRepoName && _cbBranch) {
                        const cbRoot = GLib.build_filenamev([extractDir, `${_cbRepoName}-${_cbBranch}`, ...subdirParts]);
                        if (GLib.file_test(cbRoot, GLib.FileTest.IS_DIR)) {
                            searchRoot = cbRoot;
                            resolved = true;
                        }
                    }

                    if (!resolved) {
                        try {
                            const topDir = Gio.File.new_for_path(extractDir);
                            const iter = topDir.enumerate_children(
                                "standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null
                            );
                            let firstInfo = iter.next_file(null);
                            while (firstInfo !== null) {
                                if (firstInfo.get_file_type() === Gio.FileType.DIRECTORY) {
                                    const candidate = GLib.build_filenamev([extractDir, firstInfo.get_name(), ...subdirParts]);
                                    if (GLib.file_test(candidate, GLib.FileTest.IS_DIR)) {
                                        searchRoot = candidate;
                                        resolved = true;
                                        break;
                                    }
                                }
                                firstInfo = iter.next_file(null);
                            }
                        } catch (_) {}
                    }

                    if (!resolved) {
                        const leaf = subdirParts[subdirParts.length - 1];
                        const found = _findDirRecursive(extractDir, leaf, 6);
                        if (found) searchRoot = found;
                    }
                }
            }

            if (onProgress) onProgress("installing", 0.88, null);

            const themeFolder = scanForThemeFolderRecursive(searchRoot, 4);
            if (!themeFolder) throw new Error("no_theme_found");

            const folderName = GLib.path_get_basename(themeFolder);
            GLib.mkdir_with_parents(this._userThemesDir, 0o755);
            const dest = GLib.build_filenamev([this._userThemesDir, folderName]);
            copyDirRecursive(themeFolder, dest);
            this._reloadUserThemes();
            const id = this.getInstalledFolderThemeId(dest);
            const entry = id ? this._themes.get(id) : null;
            if (onProgress) onProgress("done", 1.0, null);
            return { ok: true, type: "folder", dest, id, thumbFile: entry?.thumbFile ?? null };
        } finally {
            rimraf(tmpBase);
            try { Gio.File.new_for_path(archivePath).delete(null); } catch (_) {}
            rimraf(extractDir);
        }
    }

    async _installSubdirViaApi(normUrl, subdir, cancellable, onProgress, _cbRepoName, _cbBranch) {
        const apiInfo = _parseRepoUrl(normUrl, subdir, _cbRepoName, _cbBranch);
        if (!apiInfo) return null;

        const { apiUrl, rawBase, destName } = apiInfo;

        if (onProgress) onProgress("listing", 0.05, null);

        const listBytes = await loadContentsAsync(
            Gio.File.new_for_uri(apiUrl),
            cancellable ?? null,
            null
        );

        const listText = new TextDecoder().decode(listBytes);
        let files;
        try {
            const parsed = JSON.parse(listText);
            files = Array.isArray(parsed) ? parsed : (parsed.tree ?? null);
        } catch (_) {
            return null;
        }

        if (!files || files.length === 0) return null;

        const relevant = files.filter(f => {
            const t = f.type ?? f.mode;
            return t !== "tree" && t !== "040000";
        });

        if (relevant.length === 0) return null;

        const destDir = GLib.build_filenamev([this._userThemesDir, destName]);
        GLib.mkdir_with_parents(destDir, 0o755);

        let done = 0;
        const total = relevant.length;

        const downloads = relevant.map(async (f) => {
            const filename = f.name ?? GLib.path_get_basename(f.path ?? "");
            if (!filename) return;

            const rawUrl = f.download_url ?? `${rawBase}/${encodeURIComponent(filename)}`;

            const fileBytes = await loadContentsAsync(
                Gio.File.new_for_uri(rawUrl),
                cancellable ?? null,
                null
            );

            const destPath = GLib.build_filenamev([destDir, filename]);
            Gio.File.new_for_path(destPath).replace_contents(
                fileBytes, null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null
            );

            done++;
            if (onProgress) onProgress("downloading", 0.1 + (done / total) * 0.75, `${filename} (${done}/${total})`);
        });

        await Promise.all(downloads);

        if (onProgress) onProgress("installing", 0.9, null);

        const themeFolder = scanForThemeFolderRecursive(destDir, 2);
        if (!themeFolder && !GLib.file_test(GLib.build_filenamev([destDir, "metadata.json"]), GLib.FileTest.EXISTS)) {
            rimraf(destDir);
            return null;
        }

        this._reloadUserThemes();
        const id = this.getInstalledFolderThemeId(destDir);
        const entry = id ? this._themes.get(id) : null;
        if (onProgress) onProgress("done", 1.0, null);
        return { ok: true, type: "folder", dest: destDir, id, thumbFile: entry?.thumbFile ?? null };
    }

    exportThemeFile(themeId, destDir) {
        const entry = this._themes.get(themeId);
        if (!entry || entry.builtin) return null;
        try {
            if (entry.folderPath) {
                const name = GLib.path_get_basename(entry.folderPath);
                const dst = GLib.build_filenamev([destDir, name]);
                copyDirRecursive(entry.folderPath, dst);
                return dst;
            }
            const src = GLib.build_filenamev([this._userThemesDir, `${themeId}.theme.js`]);
            const dst = GLib.build_filenamev([destDir, `${themeId}.theme.js`]);
            Gio.File.new_for_path(src).copy(
                Gio.File.new_for_path(dst), Gio.FileCopyFlags.OVERWRITE, null, null
            );
            return dst;
        } catch (_) {
            return null;
        }
    }

    destroy() {
        if (this._monitor) {
            this._monitor.cancel();
            this._monitor = null;
        }
        this._themes.clear();
    }
}

function _deleteDirRecursive(path) {
    try {
        const dir = Gio.File.new_for_path(path);
        const iter = dir.enumerate_children(
            "standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null
        );
        let info;
        while ((info = iter.next_file(null)) !== null) {
            const child = GLib.build_filenamev([path, info.get_name()]);
            if (info.get_file_type() === Gio.FileType.DIRECTORY)
                _deleteDirRecursive(child);
            else
                try { Gio.File.new_for_path(child).delete(null); } catch (_) {}
        }
    } catch (_) {}
    try { Gio.File.new_for_path(path).delete(null); } catch (_) {}
}

function _parseRepoUrl(normUrl, subdir, _cbRepoName, _cbBranch) {
    const cbZip = normUrl.match(/^https?:\/\/codeberg\.org\/([^/]+\/[^/]+)\/archive\/([^/]+)\.zip$/);
    if (cbZip) {
        const [, repo, branch] = cbZip;
        const repoName = _cbRepoName ?? repo.split("/")[1];
        const apiUrl = `https://codeberg.org/api/v1/repos/${repo}/contents/${subdir}?ref=${branch}`;
        const rawBase = `https://codeberg.org/${repo}/raw/branch/${branch}/${subdir}`;
        const destName = subdir.split("/").pop() ?? repoName;
        return { apiUrl, rawBase, destName };
    }

    const ghZip = normUrl.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+)\/archive\/refs\/heads\/([^/]+)\.zip$/);
    if (ghZip) {
        const [, repo, branch] = ghZip;
        const apiUrl = `https://api.github.com/repos/${repo}/contents/${subdir}?ref=${branch}`;
        const rawBase = `https://raw.githubusercontent.com/${repo}/${branch}/${subdir}`;
        const destName = subdir.split("/").pop() ?? repo.split("/")[1];
        return { apiUrl, rawBase, destName };
    }

    const glZip = normUrl.match(/^https?:\/\/gitlab\.com\/([^/]+\/[^/]+)\/-\/archive\/([^/]+)\/[^/]+-[^/]+\.zip$/);
    if (glZip) {
        const [, repo, branch] = glZip;
        const apiUrl = `https://gitlab.com/api/v4/projects/${encodeURIComponent(repo)}/repository/tree?path=${subdir}&ref=${branch}&recursive=false`;
        const rawBase = `https://gitlab.com/${repo}/-/raw/${branch}/${subdir}`;
        const destName = subdir.split("/").pop() ?? repo.split("/")[1];
        return { apiUrl, rawBase, destName };
    }

    return null;
}

function _findDirRecursive(basePath, targetName, depth) {
    if (depth < 0) return null;
    try {
        const dir = Gio.File.new_for_path(basePath);
        const iter = dir.enumerate_children(
            "standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null
        );
        let info;
        while ((info = iter.next_file(null)) !== null) {
            if (info.get_file_type() !== Gio.FileType.DIRECTORY) continue;
            const name = info.get_name();
            const childPath = GLib.build_filenamev([basePath, name]);
            if (name === targetName) return childPath;
            const found = _findDirRecursive(childPath, targetName, depth - 1);
            if (found) return found;
        }
    } catch (_) {}
    return null;
}