import GLib from "gi://GLib";
import Gio from "gi://Gio";

import {
  fetchBytes,
  extractArchive,
  scanForThemeFolderRecursive,
  copyDirRecursive,
  rimraf,
} from "./core/themeUtils.js";

const MATRIX_ARCHIVE_URL =
  "https://codeberg.org/sanjai-shaarugesh/matrix/archive/main.zip";

const THEMES_DIR = GLib.build_filenamev([
  GLib.get_user_data_dir(),
  "gnome-shell",
  "extensions",
  "Advanced-media-controller-themes",
]);
const SENTINEL = GLib.build_filenamev([
  THEMES_DIR,
  ".matrix-default-installed",
]);

async function installMatrixTheme(cancellable) {
  GLib.mkdir_with_parents(THEMES_DIR, 0o755);

  const tmpBase = GLib.build_filenamev([
    GLib.get_tmp_dir(),
    `amc-matrix-${GLib.get_monotonic_time()}`,
  ]);
  const archivePath = `${tmpBase}.zip`;
  const extractDir = `${tmpBase}-extracted`;

  try {
    GLib.file_set_contents(
      archivePath,
      await fetchBytes(MATRIX_ARCHIVE_URL, cancellable),
    );
    await extractArchive(archivePath, extractDir, false);

    const themeFolder = scanForThemeFolderRecursive(extractDir, 4);
    if (!themeFolder) throw new Error(_("No theme folder found in archive"));

    copyDirRecursive(
      themeFolder,
      GLib.build_filenamev([THEMES_DIR, GLib.path_get_basename(themeFolder)]),
    );
    GLib.file_set_contents(SENTINEL, "1");
  } finally {
    rimraf(archivePath);
    rimraf(extractDir);
  }
}

// Returns a Gio.Cancellable, cancel it from disable()
export function installDefaultThemesIfNeeded() {
  const cancellable = new Gio.Cancellable();

  if (!GLib.file_test(SENTINEL, GLib.FileTest.EXISTS)) {
    installMatrixTheme(cancellable).catch((e) => {
      if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
        console.error( _('Default theme install failed: %s').format(e.message));
    });
  }
  return cancellable;
}
