import GLib from "gi://GLib";
import Gio from "gi://Gio";
import Cairo from "gi://cairo";

export const THEME_API_VERSION = 1;

export function normaliseThemeUrl(raw) {
    const s = raw.trim().replace(/\/+$/, "");
    if (!s) return { ok: false, error: "empty" };

    const ghBlob = s.match(
        /^https?:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([^/]+)\/(.+\.theme\.js)(\?.*)?$/
    );
    if (ghBlob)
        return { ok: true, url: `https://raw.githubusercontent.com/${ghBlob[1]}/${ghBlob[2]}/${ghBlob[3]}`, single: true };

    const ghRaw = s.match(/^https?:\/\/raw\.githubusercontent\.com\/.+\.theme\.js(\?.*)?$/);
    if (ghRaw) return { ok: true, url: s.split("?")[0], single: true };

    const cbSrc = s.match(
        /^https?:\/\/codeberg\.org\/([^/]+\/[^/]+)\/src\/branch\/([^/]+)\/(.+\.theme\.js)(\?.*)?$/
    );
    if (cbSrc)
        return { ok: true, url: `https://codeberg.org/${cbSrc[1]}/raw/branch/${cbSrc[2]}/${cbSrc[3]}`, single: true };

    const cbRaw = s.match(/^https?:\/\/codeberg\.org\/.+\/raw\/branch\/.+\.theme\.js(\?.*)?$/);
    if (cbRaw) return { ok: true, url: s.split("?")[0], single: true };

    const ghRepo = s.match(/^https?:\/\/github\.com\/([^/]+\/[^/?#]+)(\/tree\/([^/?#]+))?([/?#].*)?$/);
    if (ghRepo) {
        const branch = ghRepo[3] || "main";
        return { ok: true, url: `https://github.com/${ghRepo[1]}/archive/refs/heads/${branch}.zip`, single: false };
    }

    const cbRepo = s.match(/^https?:\/\/codeberg\.org\/([^/]+\/[^/?#]+)(\/src\/branch\/([^/?#]+))?([/?#].*)?$/);
    if (cbRepo) {
        const branch = cbRepo[3] || "main";
        return { ok: true, url: `https://codeberg.org/${cbRepo[1]}/archive/${branch}.zip`, single: false };
    }

    const glRepo = s.match(/^https?:\/\/gitlab\.com\/([^/]+\/[^/?#]+)(\/tree\/([^/?#]+))?([/?#].*)?$/);
    if (glRepo) {
        const branch = glRepo[3] || "main";
        return { ok: true, url: `https://gitlab.com/${glRepo[1]}/-/archive/${branch}/${glRepo[1].replace("/", "-")}-${branch}.zip`, single: false };
    }

    if (/\.theme\.js(\?.*)?$/.test(s)) return { ok: true, url: s.split("?")[0], single: true };
    if (/\.(zip|tar\.gz|tgz)(\?.*)?$/.test(s)) return { ok: true, url: s.split("?")[0], single: false };

    return { ok: false, error: "unrecognised_url" };
}

function _loadContentsAsync(gFile, cancellable) {
    return new Promise((resolve, reject) => {
        gFile.load_contents_async(cancellable, (_f, res) => {
            try {
                const [ok, contents] = gFile.load_contents_finish(res);
                if (ok && contents && contents.length > 0) resolve(contents);
                else reject(new Error("empty_response"));
            } catch (e) {
                reject(e);
            }
        });
    });
}

function _subprocessWaitAsync(proc) {
    return new Promise((resolve, reject) => {
        proc.wait_async(null, (_p, res) => {
            try {
                proc.wait_finish(res);
                resolve(proc.get_exit_status());
            } catch (e) {
                reject(e);
            }
        });
    });
}

async function _extractArchive(archivePath, destDir, isTarGz) {
    GLib.mkdir_with_parents(destDir, 0o755);
    const argv = isTarGz
        ? ["tar", "-xzf", archivePath, "-C", destDir]
        : ["unzip", "-q", "-o", archivePath, "-d", destDir];
    const proc = new Gio.Subprocess({
        argv,
        flags: Gio.SubprocessFlags.NONE,
    });
    proc.init(null);
    const code = await _subprocessWaitAsync(proc);
    if (code !== 0) throw new Error("extract_failed");
}

function _scanForThemeFolderRecursive(path, depth) {
    if (depth < 0) return null;
    const hasMeta = GLib.file_test(GLib.build_filenamev([path, "metadata.json"]), GLib.FileTest.EXISTS);
    let hasJs = false;
    try {
        const dir = Gio.File.new_for_path(path);
        const iter = dir.enumerate_children("standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null);
        let info;
        while ((info = iter.next_file(null)) !== null) {
            if (info.get_name().endsWith(".theme.js")) { hasJs = true; break; }
        }
    } catch (_) {}
    if (hasMeta && hasJs) return path;
    try {
        const dir = Gio.File.new_for_path(path);
        const iter = dir.enumerate_children("standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null);
        let info;
        while ((info = iter.next_file(null)) !== null) {
            if (info.get_file_type() !== Gio.FileType.DIRECTORY) continue;
            const sub = GLib.build_filenamev([path, info.get_name()]);
            const found = _scanForThemeFolderRecursive(sub, depth - 1);
            if (found) return found;
        }
    } catch (_) {}
    return null;
}

function _rimraf(path) {
    try {
        const dir = Gio.File.new_for_path(path);
        const iter = dir.enumerate_children("standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null);
        let info;
        while ((info = iter.next_file(null)) !== null) {
            const child = GLib.build_filenamev([path, info.get_name()]);
            if (info.get_file_type() === Gio.FileType.DIRECTORY) _rimraf(child);
            else { try { Gio.File.new_for_path(child).delete(null); } catch (_) {} }
        }
    } catch (_) {}
    try { Gio.File.new_for_path(path).delete(null); } catch (_) {}
}

export class ThemeContext {
    constructor(cr, W, H, ratio, offset, isPlaying, trackY, margin) {
        this.cr = cr;
        this.W = W;
        this.H = H;
        this.ratio = Math.max(0, Math.min(1, ratio));
        this.offset = offset;
        this.isPlaying = isPlaying;
        this.trackY = trackY;
        this.margin = margin;
        this.trackW = W - margin * 2;
        this.fillEnd = margin + this.ratio * this.trackW;
        this.fillStart = margin;
    }
}

export class ThumbContext {
    constructor(cr, size, ratio, offset, isPlaying, pixbuf) {
        this.cr = cr;
        this.size = size;
        this.ratio = Math.max(0, Math.min(1, ratio));
        this.offset = offset;
        this.isPlaying = isPlaying;
        this.pixbuf = pixbuf;
        this.cx = size / 2;
        this.cy = size / 2;
        this.r = size / 2 - 1;
    }
}

function _parseMetadata(metaPath) {
    try {
        const [ok, bytes] = GLib.file_get_contents(metaPath);
        if (!ok) return null;
        return JSON.parse(new TextDecoder().decode(bytes));
    } catch (_) {
        return null;
    }
}

function _loadThemeJs(jsPath) {
    try {
        const [ok, bytes] = GLib.file_get_contents(jsPath);
        if (!ok) return null;
        const src = new TextDecoder().decode(bytes);
        const fn = new Function(
            "Cairo", "GLib", "THEME_API_VERSION",
            `"use strict";\n${src}\nif(typeof theme==="undefined")throw new Error("theme not defined");return theme;`
        );
        const theme = fn(Cairo, GLib, THEME_API_VERSION);
        if (!theme || typeof theme.id !== "string" || typeof theme.drawTrack !== "function")
            return null;
        return theme;
    } catch (_) {
        return null;
    }
}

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
            this._themes.set(theme.id, { theme, meta: null, builtin: true });
        }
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
        for (const id of this._themes.keys()) {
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
                const folderName = info.get_name();
                const folderPath = GLib.build_filenamev([this._userThemesDir, folderName]);
                this._loadUserThemeFolder(folderPath, folderName);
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

        const meta = _parseMetadata(metaPath);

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

        const theme = _loadThemeJs(resolvedJs);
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

        this._themes.set(theme.id, {
            theme,
            meta,
            builtin: false,
            folderPath,
            thumbFile,
        });
    }

    _findThumb(folderPath) {
        for (const name of ["thumb.gif", "thumb.webp", "thumb.png", "preview.gif", "preview.png"]) {
            const p = GLib.build_filenamev([folderPath, name]);
            if (GLib.file_test(p, GLib.FileTest.EXISTS)) return p;
        }
        return null;
    }

    _loadLegacyUserTheme(jsPath) {
        const theme = _loadThemeJs(jsPath);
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
        return [...this._themes.values()].map(entry => ({
            id: entry.theme.id,
            label: entry.theme.label || entry.theme.id,
            author: entry.theme.author || "",
            version: entry.theme.version || "1.0",
            description: entry.theme.description || "",
            repoUrl: entry.theme.repoUrl || "",
            builtin: !!entry.builtin,
            folderPath: entry.folderPath || null,
            thumbFile: entry.thumbFile || null,
            meta: entry.meta || null,
        }));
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
            if (!entry.builtin && !entry.folderPath) {
                if (basename === `${id}.theme.js`) return id;
            }
        }
        for (const [id, entry] of this._themes) {
            if (!entry.builtin && !entry.folderPath) {
                return id;
            }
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
            _copyDirRecursive(srcFolderPath, dest);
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

    async installThemeFromUrl(normUrl, isSingle, cancellable) {
        const bytes = await _loadContentsAsync(Gio.File.new_for_uri(normUrl), cancellable ?? null);

        if (isSingle) {
            const basename = GLib.path_get_basename(normUrl.split("?")[0]);
            const dest = GLib.build_filenamev([this._userThemesDir, basename]);
            GLib.mkdir_with_parents(this._userThemesDir, 0o755);
            Gio.File.new_for_path(dest).replace_contents(bytes, null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null);
            this._reloadUserThemes();
            const id = this.getInstalledFileThemeId(dest);
            return { ok: true, type: "file", dest, id };
        }

        const isTarGz = normUrl.endsWith(".tar.gz") || normUrl.endsWith(".tgz");
        const ext = isTarGz ? ".tar.gz" : ".zip";
        const tmpBase = GLib.build_filenamev([GLib.get_tmp_dir(), `amc-theme-${GLib.get_monotonic_time()}`]);
        const archivePath = `${tmpBase}${ext}`;
        const extractDir = `${tmpBase}-extracted`;

        try {
            GLib.mkdir_with_parents(tmpBase, 0o755);
            Gio.File.new_for_path(archivePath).replace_contents(bytes, null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null);

            await _extractArchive(archivePath, extractDir, isTarGz);

            const themeFolder = _scanForThemeFolderRecursive(extractDir, 4);
            if (!themeFolder) throw new Error("no_theme_found");

            const folderName = GLib.path_get_basename(themeFolder);
            GLib.mkdir_with_parents(this._userThemesDir, 0o755);
            const dest = GLib.build_filenamev([this._userThemesDir, folderName]);
            _copyDirRecursive(themeFolder, dest);
            this._reloadUserThemes();
            const id = this.getInstalledFolderThemeId(dest);
            return { ok: true, type: "folder", dest, id };
        } finally {
            _rimraf(tmpBase);
            try { Gio.File.new_for_path(archivePath).delete(null); } catch (_) {}
            _rimraf(extractDir);
        }
    }

    exportThemeFile(themeId, destDir) {
        const entry = this._themes.get(themeId);
        if (!entry || entry.builtin) return null;
        try {
            if (entry.folderPath) {
                const name = GLib.path_get_basename(entry.folderPath);
                const dst = GLib.build_filenamev([destDir, name]);
                _copyDirRecursive(entry.folderPath, dst);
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

function _copyDirRecursive(src, dst) {
    GLib.mkdir_with_parents(dst, 0o755);
    const dir = Gio.File.new_for_path(src);
    const iter = dir.enumerate_children("standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null);
    let info;
    while ((info = iter.next_file(null)) !== null) {
        const name = info.get_name();
        const srcChild = GLib.build_filenamev([src, name]);
        const dstChild = GLib.build_filenamev([dst, name]);
        if (info.get_file_type() === Gio.FileType.DIRECTORY) {
            _copyDirRecursive(srcChild, dstChild);
        } else {
            Gio.File.new_for_path(srcChild).copy(
                Gio.File.new_for_path(dstChild), Gio.FileCopyFlags.OVERWRITE, null, null
            );
        }
    }
}

const _sin = Math.sin;
const _cos = Math.cos;
const _PI = Math.PI;
const _TAU = _PI * 2;

const TRACK_H = 4;
const RADIUS = TRACK_H / 2;

function _roundedRect(cr, x, y, w, h, r) {
    cr.newPath();
    cr.arc(x + r, y + r, r, _PI, 3 * _PI / 2);
    cr.arc(x + w - r, y + r, r, 3 * _PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0, _PI / 2);
    cr.arc(x + r, y + h - r, r, _PI / 2, _PI);
    cr.closePath();
}

const BUILTIN_THEMES = [
    {
        id: "default",
        label: "Default",
        author: "Built-in",
        version: "1.0",

        drawTrack(ctx) {
            const { cr, margin, trackY, trackW, fillEnd, ratio } = ctx;
            const th = TRACK_H;
            const r = RADIUS;
            const ty = trackY - th / 2;

            cr.save();
            cr.setSourceRGBA(1, 1, 1, 0.15);
            _roundedRect(cr, margin, ty, trackW, th, r);
            cr.fill();

            if (ratio > 0) {
                const fillW = Math.max(th, fillEnd - margin);
                const g = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
                g.addColorStopRGBA(0, 0.208, 0.518, 0.894, 1);
                g.addColorStopRGBA(1, 0.4, 0.7, 1.0, 1);
                cr.setSource(g);
                _roundedRect(cr, margin, ty, fillW, th, r);
                cr.fill();
            }
            cr.restore();
        },

        drawThumb(ctx) {
            const { cr, cx, cy, r, pixbuf } = ctx;
            if (pixbuf) {
                try {
                    const { Gdk } = globalThis._themeGdk ?? {};
                    if (Gdk) {
                        cr.save();
                        cr.arc(cx, cy, r, 0, _TAU);
                        cr.clip();
                        Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0);
                        cr.paint();
                        cr.restore();
                        return;
                    }
                } catch (_) {}
            }
            cr.save();
            const bg = new Cairo.RadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r);
            bg.addColorStopRGBA(0, 0.55, 0.78, 1.0, 1);
            bg.addColorStopRGBA(1, 0.208, 0.518, 0.894, 1);
            cr.setSource(bg);
            cr.arc(cx, cy, r, 0, _TAU);
            cr.fill();
            cr.setSourceRGBA(1, 1, 1, 0.35);
            cr.setLineWidth(1.5);
            cr.arc(cx, cy, r - 0.75, 0, _TAU);
            cr.stroke();
            cr.restore();
        },
    },

    {
        id: "zenitsu",
        label: "Zenitsu Thunder",
        author: "Built-in",
        version: "1.0",

        drawTrack(ctx) {
            const { cr, margin, trackY, trackW, fillEnd, offset, ratio } = ctx;
            const pulse = _sin(offset * 0.18) * 0.5 + 0.5;
            const pulse2 = _sin(offset * 0.11 + 1.2) * 0.5 + 0.5;
            const th = TRACK_H + pulse * 2;
            const r = th / 2;
            const ty = trackY - th / 2;

            cr.save();
            cr.setSourceRGBA(0.05, 0.04, 0.0, 0.7);
            _roundedRect(cr, margin, ty, trackW, th, r);
            cr.fill();

            if (ratio > 0) {
                const fillW = Math.max(th, fillEnd - margin);
                const outerGlow = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
                outerGlow.addColorStopRGBA(0.0, 0.6, 0.45, 0.0, 0.0);
                outerGlow.addColorStopRGBA(0.15, 0.9, 0.7, 0.0, 0.5);
                outerGlow.addColorStopRGBA(0.5, 1.0, 0.82, 0.0, 0.8);
                outerGlow.addColorStopRGBA(0.85, 0.9, 0.55, 0.0, 0.9);
                outerGlow.addColorStopRGBA(1.0, 1.0, 0.9, 0.1, 1.0);
                cr.setSource(outerGlow);
                _roundedRect(cr, margin, ty, fillW, th, r);
                cr.fill();

                const coreGrad = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
                coreGrad.addColorStopRGBA(0.0, 1.0, 0.95, 0.6, 0.6);
                coreGrad.addColorStopRGBA(0.5, 1.0, 1.0, 0.9, 0.9);
                coreGrad.addColorStopRGBA(1.0, 1.0, 1.0, 1.0, 1.0);
                cr.setSource(coreGrad);
                _roundedRect(cr, margin, ty + th * 0.3, fillW, th * 0.4, th * 0.2);
                cr.fill();

                const STRIPE = 14;
                const sPhase = offset % (STRIPE * 2);
                cr.save();
                _roundedRect(cr, margin, ty, fillW, th, r);
                cr.clip();
                for (let sx = margin - sPhase; sx < fillEnd + STRIPE; sx += STRIPE * 2) {
                    cr.setSourceRGBA(0.05, 0.02, 0.0, 0.18 + 0.1 * pulse);
                    cr.moveTo(sx, ty);
                    cr.lineTo(sx + STRIPE * 0.6, ty);
                    cr.lineTo(sx + STRIPE * 0.6 - 3, ty + th);
                    cr.lineTo(sx - 3, ty + th);
                    cr.closePath();
                    cr.fill();
                }
                cr.restore();

                for (const seed of [0, 1, 2]) {
                    const boltPhase = (offset + seed * 23) % 60;
                    if (boltPhase > 30) continue;
                    const ba = boltPhase < 5 ? boltPhase / 5 : boltPhase < 20 ? 1.0 : (30 - boltPhase) / 10;
                    if (ba <= 0) continue;
                    const rng = (n) => _sin(seed * 17.3 + n * 5.7 + Math.floor(offset / 30) * 3.1) * 0.5 + 0.5;
                    const bx = margin + rng(0) * (fillEnd - margin - 20) + 10;
                    if (bx > fillEnd - 4 || bx < margin + 4) continue;
                    const bh = 10 + rng(1) * 8;
                    const bmid = trackY - bh * 0.3 + rng(2) * bh * 0.3;
                    const boff = -3 + rng(3) * 6;
                    cr.save();
                    cr.setLineWidth(1.2 + pulse * 0.6);
                    cr.setLineCap(Cairo.LineCap.ROUND);
                    cr.setLineJoin(Cairo.LineJoin.ROUND);
                    cr.setSourceRGBA(1.0, 1.0, 0.5, ba * 0.55);
                    cr.moveTo(bx + 2, trackY - bh);
                    cr.lineTo(bx + boff, bmid);
                    cr.lineTo(bx + 3 + boff, bmid);
                    cr.lineTo(bx + 1, trackY + bh * 0.7);
                    cr.stroke();
                    cr.setLineWidth(0.6);
                    cr.setSourceRGBA(1.0, 1.0, 1.0, ba * 0.8);
                    cr.moveTo(bx + 2, trackY - bh);
                    cr.lineTo(bx + boff, bmid);
                    cr.lineTo(bx + 3 + boff, bmid);
                    cr.lineTo(bx + 1, trackY + bh * 0.7);
                    cr.stroke();
                    cr.restore();
                }

                if (ratio > 0.02) {
                    const auraR = 10 + pulse * 5;
                    const auraGrad = new Cairo.RadialGradient(fillEnd, trackY, 0, fillEnd, trackY, auraR + 8);
                    auraGrad.addColorStopRGBA(0.0, 1.0, 1.0, 0.8, 0.95);
                    auraGrad.addColorStopRGBA(0.25, 1.0, 0.88, 0.0, 0.7 + pulse * 0.2);
                    auraGrad.addColorStopRGBA(0.6, 1.0, 0.65, 0.0, 0.3);
                    auraGrad.addColorStopRGBA(1.0, 1.0, 0.5, 0.0, 0.0);
                    cr.setSource(auraGrad);
                    cr.arc(fillEnd, trackY, auraR + 8, 0, _TAU);
                    cr.fill();

                    for (let i = 0; i < 6; i++) {
                        const st = (offset * 0.12 + i * (_PI * 2 / 6)) % _TAU;
                        const sparkR = 6 + pulse2 * 8 + i * 1.5;
                        const sparkAngle = st + i * 1.05;
                        const sx2 = fillEnd + _cos(sparkAngle) * sparkR;
                        const sy2 = trackY + _sin(sparkAngle) * sparkR * 0.5;
                        cr.save();
                        cr.setLineWidth(1.0);
                        cr.setLineCap(Cairo.LineCap.ROUND);
                        cr.setSourceRGBA(1.0, 0.95, 0.3, 0.4 + 0.55 * Math.abs(_sin(st + i)));
                        cr.moveTo(sx2, sy2);
                        cr.lineTo(sx2 + _cos(sparkAngle + 0.5) * (2.5 + pulse * 2), sy2 + _sin(sparkAngle + 0.5) * (2.5 + pulse * 2) * 0.5);
                        cr.stroke();
                        cr.restore();
                    }
                }
            }
            cr.restore();
        },

        drawThumb(ctx) {
            const { cr, cx, cy, r, offset, pixbuf } = ctx;
            if (pixbuf) {
                try {
                    const { Gdk } = globalThis._themeGdk ?? {};
                    if (Gdk) {
                        cr.save();
                        cr.arc(cx, cy, r, 0, _TAU);
                        cr.clip();
                        Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0);
                        cr.paint();
                        cr.restore();
                        return;
                    }
                } catch (_) {}
            }
            const pulse = _sin(offset * 0.18) * 0.5 + 0.5;
            cr.save();
            const glowR = new Cairo.RadialGradient(cx, cy, r * 0.3, cx, cy, r + 6 + pulse * 4);
            glowR.addColorStopRGBA(0, 1.0, 0.95, 0.3, 0.9);
            glowR.addColorStopRGBA(0.5, 1.0, 0.75, 0.0, 0.5);
            glowR.addColorStopRGBA(1, 1.0, 0.6, 0.0, 0.0);
            cr.setSource(glowR);
            cr.arc(cx, cy, r + 6 + pulse * 4, 0, _TAU);
            cr.fill();
            const bg = new Cairo.RadialGradient(cx - r * 0.25, cy - r * 0.25, 0, cx, cy, r);
            bg.addColorStopRGBA(0, 1.0, 0.98, 0.6, 1);
            bg.addColorStopRGBA(0.6, 1.0, 0.82, 0.0, 1);
            bg.addColorStopRGBA(1, 0.8, 0.55, 0.0, 1);
            cr.setSource(bg);
            cr.arc(cx, cy, r, 0, _TAU);
            cr.fill();
            cr.setSourceRGBA(1, 1, 0.6, 0.5);
            cr.setLineWidth(1.5);
            cr.arc(cx, cy, r - 0.75, 0, _TAU);
            cr.stroke();
            const boltH = r * 0.65;
            cr.setSourceRGBA(0.05, 0.02, 0.0, 0.7);
            cr.setLineWidth(2);
            cr.setLineCap(Cairo.LineCap.ROUND);
            cr.setLineJoin(Cairo.LineJoin.ROUND);
            cr.moveTo(cx + 2, cy - boltH);
            cr.lineTo(cx - 2, cy - 1);
            cr.lineTo(cx + 3, cy - 1);
            cr.lineTo(cx + 1, cy + boltH);
            cr.stroke();
            cr.setSourceRGBA(1, 1, 0.9, 0.9);
            cr.setLineWidth(1.2);
            cr.moveTo(cx + 2, cy - boltH);
            cr.lineTo(cx - 2, cy - 1);
            cr.lineTo(cx + 3, cy - 1);
            cr.lineTo(cx + 1, cy + boltH);
            cr.stroke();
            cr.restore();
        },
    },

    {
        id: "sonic",
        label: "Sonic Speed",
        author: "Built-in",
        version: "1.0",

        drawTrack(ctx) {
            const { cr, margin, trackY, trackW, fillEnd, offset, ratio } = ctx;
            const th = TRACK_H;
            const r = RADIUS;
            const ty = trackY - th / 2;

            cr.save();
            cr.setSourceRGBA(0.15, 0.15, 0.15, 0.3);
            _roundedRect(cr, margin, ty, trackW, th, r);
            cr.fill();

            if (ratio > 0) {
                const fillW = Math.max(th, fillEnd - margin);
                const speedGrad = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
                speedGrad.addColorStopRGBA(0.0, 0.0, 0.3, 1.0, 1.0);
                speedGrad.addColorStopRGBA(0.5, 0.15, 0.55, 1.0, 1.0);
                speedGrad.addColorStopRGBA(1.0, 0.8, 0.9, 1.0, 1.0);
                cr.setSource(speedGrad);
                _roundedRect(cr, margin, ty, fillW, th, r);
                cr.fill();

                const TOTAL = 28;
                const phase = offset % TOTAL;
                for (let i = 0; i < 6; i++) {
                    const baseX = fillEnd - 10 - i * 12 - phase * 0.5;
                    if (baseX < margin || baseX > fillEnd) continue;
                    const alpha = (1.0 - i / 6) * 0.7;
                    cr.setSourceRGBA(0.6, 0.8, 1.0, alpha);
                    cr.setLineWidth(Math.max(1, 3 - i * 0.4));
                    cr.setLineCap(Cairo.LineCap.ROUND);
                    cr.moveTo(baseX - 11, trackY - i * 0.3);
                    cr.lineTo(baseX, trackY - i * 0.3);
                    cr.stroke();
                    if (i > 0) {
                        cr.moveTo(baseX - 7, trackY + i * 0.3);
                        cr.lineTo(baseX, trackY + i * 0.3);
                        cr.stroke();
                    }
                }
            }
            cr.restore();
        },

        drawThumb(ctx) {
            const { cr, cx, cy, r, offset, pixbuf } = ctx;
            if (pixbuf) {
                try {
                    const { Gdk } = globalThis._themeGdk ?? {};
                    if (Gdk) {
                        cr.save();
                        cr.arc(cx, cy, r, 0, _TAU);
                        cr.clip();
                        Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0);
                        cr.paint();
                        cr.restore();
                        return;
                    }
                } catch (_) {}
            }
            cr.save();
            const bg = new Cairo.RadialGradient(cx - r * 0.3, cy - r * 0.35, 0, cx, cy, r);
            bg.addColorStopRGBA(0, 0.45, 0.72, 1.0, 1);
            bg.addColorStopRGBA(0.6, 0.0, 0.38, 0.85, 1);
            bg.addColorStopRGBA(1, 0.0, 0.2, 0.6, 1);
            cr.setSource(bg);
            cr.arc(cx, cy, r, 0, _TAU);
            cr.fill();
            cr.setSourceRGBA(0.8, 0.9, 1.0, 0.4);
            cr.setLineWidth(1.5);
            cr.arc(cx, cy, r - 0.75, 0, _TAU);
            cr.stroke();
            for (let i = 0; i < 3; i++) {
                const lx = cx + r * 0.55 - i * r * 0.22;
                const alpha = (1 - i * 0.3) * 0.7;
                cr.setSourceRGBA(0.85, 0.95, 1.0, alpha);
                cr.setLineWidth(1.5 - i * 0.35);
                cr.setLineCap(Cairo.LineCap.ROUND);
                cr.moveTo(lx, cy - r * 0.3 - i * 1.5);
                cr.lineTo(lx - r * 0.5, cy - r * 0.3 - i * 1.5);
                cr.stroke();
            }
            cr.restore();
        },
    },

    {
        id: "nyancat",
        label: "Nyan Cat",
        author: "Built-in",
        version: "1.0",

        drawTrack(ctx) {
            const { cr, margin, trackY, trackW, fillEnd, offset, ratio } = ctx;
            const RAINBOW = [
                [1.0, 0.0, 0.0],
                [1.0, 0.5, 0.0],
                [1.0, 1.0, 0.0],
                [0.0, 0.85, 0.0],
                [0.0, 0.45, 1.0],
                [0.55, 0.0, 0.85],
            ];
            const BAND_H = 3;
            const totalH = RAINBOW.length * BAND_H;
            const startY = trackY - totalH / 2;

            cr.save();

            for (let i = 0; i < RAINBOW.length; i++) {
                const [rr, g, b] = RAINBOW[i];
                const y = startY + i * BAND_H + BAND_H / 2;
                const bR = BAND_H / 2;

                _roundedRect(cr, margin, startY + i * BAND_H, trackW, BAND_H, bR);
                cr.setSourceRGBA(rr * 0.2, g * 0.2, b * 0.2, 0.2);
                cr.fill();

                if (ratio > 0 && fillEnd > margin + 2) {
                    const fillW = Math.max(BAND_H, fillEnd - margin);
                    cr.save();
                    _roundedRect(cr, margin, startY, fillW, totalH, BAND_H / 2);
                    cr.clip();
                    cr.setSourceRGBA(rr, g, b, 0.95);
                    cr.setLineWidth(BAND_H);
                    cr.setLineCap(Cairo.LineCap.ROUND);
                    const steps = Math.ceil(fillEnd - margin);
                    let first = true;
                    for (let px = 0; px <= steps; px++) {
                        const wx = margin + px;
                        const wy = y + _sin((px + offset * 1.5 + i * 7) / 40 * _PI * 2) * 0.6;
                        if (first) { cr.moveTo(wx, wy); first = false; }
                        else cr.lineTo(wx, wy);
                    }
                    cr.stroke();
                    cr.restore();
                }
            }

            const STAR_PHASE = offset * 0.1;
            for (const sp of [0.15, 0.35, 0.55, 0.7, 0.85]) {
                const sx = margin + sp * trackW;
                if (sx > fillEnd) continue;
                const sy = trackY + _sin(STAR_PHASE + sp * 6) * 8;
                cr.setSourceRGBA(1, 1, 1, 0.4 + 0.4 * Math.abs(_sin(STAR_PHASE + sp * 3)));
                cr.arc(sx, sy, 1.2, 0, _TAU);
                cr.fill();
            }
            cr.restore();
        },

        drawThumb(ctx) {
            const { cr, cx, cy, r, offset, pixbuf } = ctx;
            if (pixbuf) {
                try {
                    const { Gdk } = globalThis._themeGdk ?? {};
                    if (Gdk) {
                        cr.save();
                        cr.arc(cx, cy, r, 0, _TAU);
                        cr.clip();
                        Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0);
                        cr.paint();
                        cr.restore();
                        return;
                    }
                } catch (_) {}
            }
            cr.save();
            const RAINBOW = [
                [1.0, 0.0, 0.0], [1.0, 0.5, 0.0], [1.0, 1.0, 0.0],
                [0.0, 0.85, 0.0], [0.0, 0.45, 1.0], [0.55, 0.0, 0.85],
            ];
            for (let i = 0; i < RAINBOW.length; i++) {
                const [rr, g, b] = RAINBOW[i];
                const a0 = (i / RAINBOW.length) * _TAU + offset * 0.06;
                const a1 = ((i + 1) / RAINBOW.length) * _TAU + offset * 0.06;
                cr.setSourceRGBA(rr, g, b, 1.0);
                cr.moveTo(cx, cy);
                cr.arc(cx, cy, r, a0, a1);
                cr.closePath();
                cr.fill();
            }
            cr.setSourceRGBA(1, 1, 1, 0.9);
            cr.arc(cx, cy, r * 0.4, 0, _TAU);
            cr.fill();
            cr.setSourceRGBA(0.9, 0.5, 0.75, 1);
            cr.arc(cx, cy, r * 0.22, 0, _TAU);
            cr.fill();
            cr.restore();
        },
    },

    {
        id: "plasma",
        label: "Plasma Wave",
        author: "Built-in",
        version: "1.0",

        drawTrack(ctx) {
            const { cr, margin, trackY, trackW, fillEnd, offset, ratio } = ctx;
            const th = TRACK_H;
            const r = RADIUS;
            const ty = trackY - th / 2;

            cr.save();
            cr.setSourceRGBA(0.05, 0.0, 0.15, 0.5);
            _roundedRect(cr, margin, ty, trackW, th, r);
            cr.fill();

            if (ratio > 0) {
                const fillW = Math.max(th, fillEnd - margin);
                const t = offset * 0.04;
                const g = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
                g.addColorStopRGBA(0.0, _sin(t) * 0.5 + 0.5, 0.0, 1.0, 1.0);
                g.addColorStopRGBA(0.33, 0.5, _sin(t + 2) * 0.5 + 0.5, 1.0, 1.0);
                g.addColorStopRGBA(0.66, 1.0, 0.0, _sin(t + 4) * 0.5 + 0.5, 1.0);
                g.addColorStopRGBA(1.0, _sin(t + 6) * 0.5 + 0.5, 0.0, 1.0, 1.0);

                cr.save();
                _roundedRect(cr, margin, ty, fillW, th, r);
                cr.clip();
                cr.setSource(g);
                cr.setLineWidth(th);
                cr.setLineCap(Cairo.LineCap.ROUND);
                let first = true;
                for (let px = 0; px <= fillEnd - margin; px++) {
                    const wx = margin + px;
                    const wy = trackY + _sin((px * 0.08) + offset * 0.2) * (th * 0.4);
                    if (first) { cr.moveTo(wx, wy); first = false; }
                    else cr.lineTo(wx, wy);
                }
                cr.stroke();
                cr.restore();

                const glow = new Cairo.RadialGradient(fillEnd, trackY, 0, fillEnd, trackY, 16);
                glow.addColorStopRGBA(0, 0.8, 0.4, 1.0, 0.9);
                glow.addColorStopRGBA(0.5, 0.5, 0.0, 1.0, 0.4);
                glow.addColorStopRGBA(1, 0.3, 0.0, 0.8, 0.0);
                cr.setSource(glow);
                cr.arc(fillEnd, trackY, 16, 0, _TAU);
                cr.fill();
            }
            cr.restore();
        },

        drawThumb(ctx) {
            const { cr, cx, cy, r, offset } = ctx;
            cr.save();
            const t = offset * 0.04;
            const glowR = new Cairo.RadialGradient(cx, cy, 0, cx, cy, r + 8);
            glowR.addColorStopRGBA(0, _sin(t) * 0.5 + 0.5, 0.2, 1.0, 1.0);
            glowR.addColorStopRGBA(0.5, 0.6, 0.0, 1.0, 0.5);
            glowR.addColorStopRGBA(1, 0.3, 0.0, 0.8, 0.0);
            cr.setSource(glowR);
            cr.arc(cx, cy, r + 8, 0, _TAU);
            cr.fill();
            const bg = new Cairo.RadialGradient(cx, cy, 0, cx, cy, r);
            bg.addColorStopRGBA(0, 0.9, 0.5, 1.0, 1.0);
            bg.addColorStopRGBA(0.5, 0.5, 0.0, 1.0, 1.0);
            bg.addColorStopRGBA(1, 0.2, 0.0, 0.7, 1.0);
            cr.setSource(bg);
            cr.arc(cx, cy, r, 0, _TAU);
            cr.fill();
            for (let ring = 0; ring < 3; ring++) {
                cr.setSourceRGBA(1.0, 0.6, 1.0, 0.4 - ring * 0.1);
                cr.setLineWidth(1.2 - ring * 0.3);
                cr.arc(cx, cy, r * (0.35 + ring * 0.22), 0, _TAU);
                cr.stroke();
            }
            cr.restore();
        },
    },

    {
        id: "fire",
        label: "Fire",
        author: "Built-in",
        version: "1.0",

        drawTrack(ctx) {
            const { cr, margin, trackY, trackW, fillEnd, offset, ratio } = ctx;
            const th = TRACK_H;
            const r = RADIUS;
            const ty = trackY - th / 2;

            cr.save();
            cr.setSourceRGBA(0.1, 0.05, 0.0, 0.5);
            _roundedRect(cr, margin, ty, trackW, th, r);
            cr.fill();

            if (ratio > 0) {
                const fillW = Math.max(th, fillEnd - margin);
                const g = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
                g.addColorStopRGBA(0.0, 0.6, 0.05, 0.0, 1.0);
                g.addColorStopRGBA(0.4, 1.0, 0.25, 0.0, 1.0);
                g.addColorStopRGBA(0.75, 1.0, 0.65, 0.0, 1.0);
                g.addColorStopRGBA(1.0, 1.0, 0.95, 0.4, 1.0);
                cr.setSource(g);
                _roundedRect(cr, margin, ty, fillW, th, r);
                cr.fill();

                const embLen = Math.min(fillEnd - margin, 60);
                for (let i = 0; i < 8; i++) {
                    const phase = (offset * 0.15 + i * 0.77) % _TAU;
                    const ex = fillEnd - 4 - i * (embLen / 8);
                    const ey = trackY + _sin(phase) * (2 + i * 0.3);
                    const ea = (1 - i / 8) * 0.7;
                    cr.setSourceRGBA(1.0, 0.6 + _sin(phase) * 0.2, 0.0, ea);
                    cr.arc(ex, ey, 1.5 - i * 0.12, 0, _TAU);
                    cr.fill();
                }

                const glowFire = new Cairo.RadialGradient(fillEnd, trackY, 0, fillEnd, trackY, 14);
                glowFire.addColorStopRGBA(0, 1.0, 0.9, 0.4, 1.0);
                glowFire.addColorStopRGBA(0.4, 1.0, 0.4, 0.0, 0.6);
                glowFire.addColorStopRGBA(1, 0.8, 0.1, 0.0, 0.0);
                cr.setSource(glowFire);
                cr.arc(fillEnd, trackY, 14, 0, _TAU);
                cr.fill();
            }
            cr.restore();
        },

        drawThumb(ctx) {
            const { cr, cx, cy, r, offset } = ctx;
            cr.save();
            const pulse = _sin(offset * 0.22) * 0.5 + 0.5;
            const outerGlow = new Cairo.RadialGradient(cx, cy, 0, cx, cy, r + 10 + pulse * 5);
            outerGlow.addColorStopRGBA(0, 1.0, 0.8, 0.2, 0.9);
            outerGlow.addColorStopRGBA(0.4, 1.0, 0.35, 0.0, 0.5);
            outerGlow.addColorStopRGBA(1, 0.6, 0.0, 0.0, 0.0);
            cr.setSource(outerGlow);
            cr.arc(cx, cy, r + 10 + pulse * 5, 0, _TAU);
            cr.fill();
            const bg = new Cairo.RadialGradient(cx - r * 0.2, cy - r * 0.3, 0, cx, cy, r);
            bg.addColorStopRGBA(0, 1.0, 0.95, 0.5, 1.0);
            bg.addColorStopRGBA(0.4, 1.0, 0.5, 0.0, 1.0);
            bg.addColorStopRGBA(1, 0.7, 0.05, 0.0, 1.0);
            cr.setSource(bg);
            cr.arc(cx, cy, r, 0, _TAU);
            cr.fill();
            cr.setSourceRGBA(1.0, 0.7, 0.0, 0.3);
            cr.setLineWidth(1.5);
            cr.arc(cx, cy, r - 0.75, 0, _TAU);
            cr.stroke();
            cr.restore();
        },
    },
];