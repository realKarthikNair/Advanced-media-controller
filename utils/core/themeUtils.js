import GLib from "gi://GLib";
import Gio from "gi://Gio";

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

    const ghSubdir = s.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+)\/tree\/([^/]+)\/(.+)$/);
    if (ghSubdir) {
        const [, repo, branch, subdir] = ghSubdir;
        return {
            ok: true,
            url: `https://github.com/${repo}/archive/refs/heads/${branch}.zip`,
            single: false,
            subdir: subdir.replace(/\/+$/, ""),
        };
    }

    const cbSubdir = s.match(/^https?:\/\/codeberg\.org\/([^/]+\/[^/]+)\/src\/branch\/([^/]+)\/(.+)$/);
    if (cbSubdir) {
        const [, repo, branch, subdir] = cbSubdir;
        const repoName = repo.split("/")[1] ?? repo;
        return {
            ok: true,
            url: `https://codeberg.org/${repo}/archive/${branch}.zip`,
            single: false,
            subdir: subdir.replace(/\/+$/, ""),
            _cbRepoName: repoName,
            _cbBranch: branch,
        };
    }

    const glSubdir = s.match(/^https?:\/\/gitlab\.com\/([^/]+\/[^/]+)\/-\/tree\/([^/]+)\/(.+)$/);
    if (glSubdir) {
        const [, repo, branch, subdir] = glSubdir;
        const slug = repo.replace("/", "-");
        return {
            ok: true,
            url: `https://gitlab.com/${repo}/-/archive/${branch}/${slug}-${branch}.zip`,
            single: false,
            subdir: subdir.replace(/\/+$/, ""),
        };
    }

    const ghRepo = s.match(/^https?:\/\/github\.com\/([^/]+\/[^/?#]+)([/?#].*)?$/);
    if (ghRepo)
        return { ok: true, url: `https://github.com/${ghRepo[1]}/archive/refs/heads/main.zip`, single: false };

    const cbRepo = s.match(/^https?:\/\/codeberg\.org\/([^/]+\/[^/?#]+)([/?#].*)?$/);
    if (cbRepo)
        return { ok: true, url: `https://codeberg.org/${cbRepo[1]}/archive/main.zip`, single: false };

    const glRepo = s.match(/^https?:\/\/gitlab\.com\/([^/]+\/[^/?#]+)([/?#].*)?$/);
    if (glRepo) {
        const slug = glRepo[1].replace("/", "-");
        return { ok: true, url: `https://gitlab.com/${glRepo[1]}/-/archive/main/${slug}-main.zip`, single: false };
    }

    if (/\.theme\.js(\?.*)?$/.test(s)) return { ok: true, url: s.split("?")[0], single: true };
    if (/\.(zip|tar\.gz|tgz)(\?.*)?$/.test(s)) return { ok: true, url: s.split("?")[0], single: false };

    return { ok: false, error: "unrecognised_url" };
}

export function loadContentsAsync(gFile, cancellable, onProgress) {
    return new Promise((resolve, reject) => {
        gFile.load_contents_async(cancellable, (_f, res) => {
            try {
                const [ok, contents] = gFile.load_contents_finish(res);
                if (ok && contents && contents.length > 0) {
                    if (onProgress) onProgress(1.0);
                    resolve(contents);
                } else {
                    reject(new Error("empty_response"));
                }
            } catch (e) {
                reject(e);
            }
        });
    });
}

export function subprocessWaitAsync(proc) {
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

export async function extractArchive(archivePath, destDir, isTarGz) {
    GLib.mkdir_with_parents(destDir, 0o755);
    const argv = isTarGz
        ? ["tar", "-xzf", archivePath, "-C", destDir]
        : ["unzip", "-q", "-o", archivePath, "-d", destDir];
    const proc = new Gio.Subprocess({ argv, flags: Gio.SubprocessFlags.NONE });
    proc.init(null);
    const code = await subprocessWaitAsync(proc);
    if (code !== 0) throw new Error("extract_failed");
}

export function scanForThemeFolderRecursive(path, depth) {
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
            const found = scanForThemeFolderRecursive(sub, depth - 1);
            if (found) return found;
        }
    } catch (_) {}
    return null;
}

export function rimraf(path) {
    try {
        const dir = Gio.File.new_for_path(path);
        const iter = dir.enumerate_children("standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null);
        let info;
        while ((info = iter.next_file(null)) !== null) {
            const child = GLib.build_filenamev([path, info.get_name()]);
            if (info.get_file_type() === Gio.FileType.DIRECTORY) rimraf(child);
            else { try { Gio.File.new_for_path(child).delete(null); } catch (_) {} }
        }
    } catch (_) {}
    try { Gio.File.new_for_path(path).delete(null); } catch (_) {}
}

export function copyDirRecursive(src, dst) {
    GLib.mkdir_with_parents(dst, 0o755);
    const dir = Gio.File.new_for_path(src);
    const iter = dir.enumerate_children("standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null);
    let info;
    while ((info = iter.next_file(null)) !== null) {
        const name = info.get_name();
        const srcChild = GLib.build_filenamev([src, name]);
        const dstChild = GLib.build_filenamev([dst, name]);
        if (info.get_file_type() === Gio.FileType.DIRECTORY) {
            copyDirRecursive(srcChild, dstChild);
        } else {
            Gio.File.new_for_path(srcChild).copy(
                Gio.File.new_for_path(dstChild), Gio.FileCopyFlags.OVERWRITE, null, null
            );
        }
    }
}

export function parseMetadata(metaPath) {
    try {
        const [ok, bytes] = GLib.file_get_contents(metaPath);
        if (!ok) return null;
        return JSON.parse(new TextDecoder().decode(bytes));
    } catch (_) {
        return null;
    }
}

export function loadThemeJs(jsPath, Cairo, THEME_API_VERSION) {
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