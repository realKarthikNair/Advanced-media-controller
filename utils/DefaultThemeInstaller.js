import GLib from "gi://GLib";
import Gio from "gi://Gio";

const MATRIX_ARCHIVE_URL =
    "https://codeberg.org/sanjai-shaarugesh/matrix/archive/main.zip";

const SENTINEL_NAME = ".matrix-default-installed";

function _userThemesDir() {
    return GLib.build_filenamev([
        GLib.get_user_data_dir(),
        "gnome-shell", "extensions", "Advanced-media-controller-themes",
    ]);
}

function _sentinelPath() {
    return GLib.build_filenamev([_userThemesDir(), SENTINEL_NAME]);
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

function _loadContentsAsync(gFile) {
    return new Promise((resolve, reject) => {
        gFile.load_contents_async(null, (_f, res) => {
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

function _writeContentsAsync(gFile, bytes) {
    return new Promise((resolve, reject) => {
        gFile.replace_contents_bytes_async(
            GLib.Bytes.new(bytes),
            null,
            false,
            Gio.FileCreateFlags.REPLACE_DESTINATION,
            null,
            (_f, res) => {
                try {
                    gFile.replace_contents_finish(res);
                    resolve();
                } catch (e) {
                    reject(e);
                }
            },
        );
    });
}

function _rimraf(path) {
    try {
        const dir = Gio.File.new_for_path(path);
        const iter = dir.enumerate_children(
            "standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null
        );
        let info;
        while ((info = iter.next_file(null)) !== null) {
            const child = GLib.build_filenamev([path, info.get_name()]);
            if (info.get_file_type() === Gio.FileType.DIRECTORY) _rimraf(child);
            else {
                try { Gio.File.new_for_path(child).delete(null); } catch (_) {}
            }
        }
    } catch (_) {}
    try { Gio.File.new_for_path(path).delete(null); } catch (_) {}
}

function _scanForThemeFolder(path, depth) {
    if (depth < 0) return null;
    const hasMeta = GLib.file_test(
        GLib.build_filenamev([path, "metadata.json"]), GLib.FileTest.EXISTS
    );
    let hasJs = false;
    try {
        const iter = Gio.File.new_for_path(path).enumerate_children(
            "standard::name", Gio.FileQueryInfoFlags.NONE, null
        );
        let info;
        while ((info = iter.next_file(null)) !== null) {
            if (info.get_name().endsWith(".theme.js")) { hasJs = true; break; }
        }
    } catch (_) {}
    if (hasMeta && hasJs) return path;
    try {
        const iter = Gio.File.new_for_path(path).enumerate_children(
            "standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null
        );
        let info;
        while ((info = iter.next_file(null)) !== null) {
            if (info.get_file_type() !== Gio.FileType.DIRECTORY) continue;
            const sub = GLib.build_filenamev([path, info.get_name()]);
            const found = _scanForThemeFolder(sub, depth - 1);
            if (found) return found;
        }
    } catch (_) {}
    return null;
}

function _copyDirRecursive(src, dst) {
    GLib.mkdir_with_parents(dst, 0o755);
    const iter = Gio.File.new_for_path(src).enumerate_children(
        "standard::name,standard::type", Gio.FileQueryInfoFlags.NONE, null
    );
    let info;
    while ((info = iter.next_file(null)) !== null) {
        const name = info.get_name();
        const srcChild = GLib.build_filenamev([src, name]);
        const dstChild = GLib.build_filenamev([dst, name]);
        if (info.get_file_type() === Gio.FileType.DIRECTORY) {
            _copyDirRecursive(srcChild, dstChild);
        } else {
            Gio.File.new_for_path(srcChild).copy(
                Gio.File.new_for_path(dstChild),
                Gio.FileCopyFlags.OVERWRITE, null, null
            );
        }
    }
}

async function _installMatrixTheme() {
    const themesDir = _userThemesDir();
    GLib.mkdir_with_parents(themesDir, 0o755);

    const bytes = await _loadContentsAsync(Gio.File.new_for_uri(MATRIX_ARCHIVE_URL));

    const tmpBase = GLib.build_filenamev([
        GLib.get_tmp_dir(), `amc-matrix-${GLib.get_monotonic_time()}`,
    ]);
    const archivePath = `${tmpBase}.zip`;
    const extractDir = `${tmpBase}-extracted`;

    try {
        await _writeContentsAsync(Gio.File.new_for_path(archivePath), bytes);

        const proc = new Gio.Subprocess({
            argv: ["unzip", "-q", "-o", archivePath, "-d", extractDir],
            flags: Gio.SubprocessFlags.NONE,
        });
        proc.init(null);
        const code = await _subprocessWaitAsync(proc);
        if (code !== 0) throw new Error("extract_failed");

        const themeFolder = _scanForThemeFolder(extractDir, 4);
        if (!themeFolder) throw new Error("no_theme_folder_found");

        const folderName = GLib.path_get_basename(themeFolder);
        const dest = GLib.build_filenamev([themesDir, folderName]);
        _copyDirRecursive(themeFolder, dest);

        await _writeContentsAsync(
            Gio.File.new_for_path(_sentinelPath()),
            new TextEncoder().encode("1"),
        );
    } finally {
        _rimraf(archivePath);
        _rimraf(extractDir);
    }
}

export function installDefaultThemesIfNeeded() {
    if (GLib.file_test(_sentinelPath(), GLib.FileTest.EXISTS)) return;
    _installMatrixTheme().catch(_e => {});
}