import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import Gio from "gi://Gio";
import {
  ExtensionPreferences,
  gettext as _,
} from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

import { parseBrowserSourceId, labelForId } from "./lib/utils.js";
import { buildGeneralPage } from "./ui/generalPage.js";
import { buildPopupPage } from "./ui/popupPage.js";
import { buildAppearancePage } from "./ui/appearancePage.js";
import { buildPlayerFilterPage } from "./ui/playerFilterPage.js";
import { buildLyricsPage } from "./ui/lyricsPage.js";
import { buildVinylAppsPage } from "./ui/vinylAppsPage.js";
import { createAboutPage } from "./ui/aboutPage.js";
import { buildProgressBarPage } from "./ui/themes/progressBarPage.js";

const INSTANCES_KEY = "vinyl-app-instances";
const ENABLED_KEY = "vinyl-app-ids";
const DISABLED_KEY = "vinyl-app-disabled-ids";
const DISC_ICON = "media-optical-cd-audio-symbolic";

const BROWSER_IDS = new Set([
  "google-chrome",
  "google-chrome-stable",
  "google-chrome-beta",
  "chromium",
  "chromium-browser",
  "brave-browser",
  "com.brave.Browser",
  "brave-browser-stable",
  "firefox",
  "org.mozilla.firefox",
  "firefox-esr",
  "microsoft-edge",
  "microsoft-edge-stable",
  "microsoft-edge-beta",
  "com.microsoft.Edge",
  "vivaldi-stable",
  "vivaldi",
  "opera",
  "opera-stable",
  "com.opera.Opera",
  "epiphany",
  "org.gnome.Epiphany",
  "midori",
  "falkon",
]);

const MEDIA_CATEGORIES = [
  "audio",
  "music",
  "video",
  "player",
  "multimedia",
  "media",
];

const GENERIC_TOKENS = [
  "org",
  "com",
  "net",
  "io",
  "app",
  "application",
  "browser",
  "client",
  "player",
  "media",
  "desktop",
  "instance",
  "snap",
  "flatpak",
];

const stripDesktop = (id) => id.replace(/\.desktop$/, "");

function normalizeAppId(id) {
  return id ? stripDesktop(id) : null;
}

function parseInstance(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function readInstances(settings) {
  return settings
    .get_strv(INSTANCES_KEY)
    .map((raw) => parseInstance(raw))
    .filter((obj) => obj?.id);
}

function idMatches(storedId, normId) {
  const lower = (storedId ?? "").toLowerCase();
  if (normId.includes("--")) return lower === normId;
  return lower === normId || lower.split(".").pop() === normId;
}

function updateInstances(settings, normId, update) {
  const instances = settings.get_strv(INSTANCES_KEY).map((raw) => {
    const obj = parseInstance(raw);
    if (!obj || !idMatches(obj.id, normId)) return raw;
    return JSON.stringify(update(obj));
  });
  settings.set_strv(INSTANCES_KEY, instances);
}

function updateInstanceEnabledField(settings, normId, enabled) {
  updateInstances(settings, normId, (obj) => ({ ...obj, enabled }));
}

function renameInstance(settings, normId, newName) {
  updateInstances(settings, normId, ({ customName, ...rest }) =>
    newName ? { ...rest, customName: newName } : rest,
  );
}

function deleteInstance(settings, id, normId) {
  const instances = settings.get_strv(INSTANCES_KEY).filter((raw) => {
    const obj = parseInstance(raw);
    return !obj || !idMatches(obj.id, normId);
  });
  settings.set_strv(INSTANCES_KEY, instances);
  setAppVinylState(settings, id, normId, false);
}

function buildMatchSet(appId) {
  const lower = appId.toLowerCase();
  const ids = new Set([lower]);

  if (!lower.includes("--")) {
    const parts = lower.split(".");
    if (parts.length > 1) ids.add(parts[parts.length - 1]);
  }
  return ids;
}

function sameBrowserSource(idA, idB) {
  const a = parseBrowserSourceId(idA);
  const b = parseBrowserSourceId(idB);

  return Boolean(
    a &&
    b &&
    a.source === b.source &&
    (a.browser === b.browser ||
      a.browser.includes(b.browser) ||
      b.browser.includes(a.browser)),
  );
}

function isAppEnabled(normId, ids) {
  const isComposite = normId.includes("--");
  const tail = normId.split(".").pop();

  return ids.some((stored) => {
    const matchSet = buildMatchSet(stored);
    if (matchSet.has(normId)) return true;
    if (isComposite) return sameBrowserSource(normId, stored.toLowerCase());
    return matchSet.has(tail);
  });
}

// Vinyl is on for everything that was not switched off explicitly
function isVinylActive(normId, settings) {
  return (
    isAppEnabled(normId, settings.get_strv(ENABLED_KEY)) ||
    !isAppEnabled(normId, settings.get_strv(DISABLED_KEY))
  );
}

function setAppVinylState(settings, appId, normId, enable) {
  const enabledIds = settings.get_strv(ENABLED_KEY);
  const disabledIds = settings.get_strv(DISABLED_KEY);
  const isComposite = normId.includes("--");
  const tail = normId.split(".").pop();

  const sameApp = (id) => {
    const lower = id.toLowerCase();
    if (lower === normId) return true;
    if (isComposite) return sameBrowserSource(normId, lower);

    const matchSet = buildMatchSet(id);
    return matchSet.has(normId) || matchSet.has(tail);
  };

  if (enable) {
    if (!isAppEnabled(normId, enabledIds)) enabledIds.push(appId);
    settings.set_strv(ENABLED_KEY, enabledIds);
    settings.set_strv(
      DISABLED_KEY,
      disabledIds.filter((id) => !sameApp(id)),
    );
  } else {
    if (!isAppEnabled(normId, disabledIds)) disabledIds.push(appId);
    settings.set_strv(
      ENABLED_KEY,
      enabledIds.filter((id) => !sameApp(id)),
    );
    settings.set_strv(DISABLED_KEY, disabledIds);
  }
}

function findAppInfo(desktopId, fallbackId) {
  const tokens = new Set();
  for (const base of [desktopId, fallbackId]) {
    if (!base) continue;

    const stripped = base
      .replace(/\.instance[_\d]+$/i, "")
      .replace(/\.\d+$/, "");
    for (const variant of [base, stripped]) {
      const lower = variant.toLowerCase();
      tokens.add(lower);
      tokens.add(`${lower}.desktop`);
      for (const seg of lower.split(".")) {
        if (seg.length > 2) tokens.add(seg);
      }
    }
  }
  for (const generic of GENERIC_TOKENS) tokens.delete(generic);

  const apps = Gio.AppInfo.get_all();
  const idOf = (app) => (app.get_id() ?? "").toLowerCase();

  return (
    apps.find(
      (app) => tokens.has(idOf(app)) || tokens.has(stripDesktop(idOf(app))),
    ) ??
    apps.find((app) =>
      stripDesktop(idOf(app))
        .split(".")
        .some((seg) => seg.length > 2 && tokens.has(seg)),
    ) ??
    apps.find((app) => {
      const name = (app.get_display_name() ?? "").toLowerCase();
      const firstWord = name.split(/\s+/)[0];
      return (
        tokens.has(name.replace(/\s+/g, "")) ||
        (firstWord.length > 2 && tokens.has(firstWord))
      );
    }) ??
    null
  );
}

function loadMediaAndBrowserApps() {
  const seen = new Set();

  const apps = Gio.AppInfo.get_all().filter((app) => {
    if (!app.should_show()) return false;

    const rawId = app.get_id() || "";
    const normId = normalizeAppId(rawId).toLowerCase();
    if (seen.has(normId)) return false;

    const categories = (app.get_categories() || "").toLowerCase();
    const isMedia = MEDIA_CATEGORIES.some((c) => categories.includes(c));
    const isBrowser =
      BROWSER_IDS.has(normId) || BROWSER_IDS.has(stripDesktop(rawId));

    if (!isMedia && !isBrowser) return false;
    seen.add(normId);
    return true;
  });

  return apps.sort((a, b) => a.get_name().localeCompare(b.get_name()));
}

function appImage(gicon, pixelSize) {
  return new Gtk.Image({
    ...(gicon ? { gicon } : { icon_name: DISC_ICON }),
    pixel_size: pixelSize,
    valign: Gtk.Align.CENTER,
  });
}

function describeInstance(obj, appInfo) {
  const normId = obj.id.toLowerCase();
  const parsed = parseBrowserSourceId(normId);

  if (parsed) {
    const browserId = obj.desktopId || parsed.browser;
    return {
      parsed,
      name: labelForId(normId),
      icon: findAppInfo(browserId, browserId)?.get_icon() ?? null,
    };
  }

  return {
    parsed: null,
    name:
      appInfo?.get_display_name() ||
      appInfo?.get_name() ||
      obj.name ||
      obj.desktopId ||
      obj.id,
    icon: appInfo?.get_icon() ?? null,
  };
}

function refreshInstancesList(helpers, settings) {
  const { instancesGroup, instanceRows } = helpers;

  for (const row of instanceRows.values()) instancesGroup.remove(row);
  instanceRows.clear();

  const instances = readInstances(settings);

  if (instances.length === 0) {
    const placeholder = new Adw.ActionRow({
      title: _("No instances saved yet"),
      subtitle: _(
        "Toggle vinyl mode on the album art in the popup to save an instance here.",
      ),
      activatable: false,
    });
    const icon = appImage(null, 28);
    icon.opacity = 0.4;
    placeholder.add_prefix(icon);

    instanceRows.set("__placeholder__", placeholder);
    instancesGroup.add(placeholder);
    return;
  }

  // entries resolving to the same app are shown as one row
  const groups = new Map();
  for (const obj of instances) {
    const normId = obj.id.toLowerCase();
    let appInfo = null;
    let key = normId;

    if (!normId.includes("--")) {
      appInfo = findAppInfo(obj.desktopId || obj.id, obj.id);
      key = appInfo
        ? stripDesktop(appInfo.get_id() ?? "").toLowerCase() || normId
        : normId.replace(/\.instance[_\d]+$/i, "").replace(/\.\d+$/, "");
    }

    const group = groups.get(key);
    if (!group) {
      groups.set(key, { best: { obj, appInfo }, ids: new Set([normId]) });
      continue;
    }

    group.ids.add(normId);
    if (!group.best.obj.enabled && obj.enabled) group.best = { obj, appInfo };
  }

  for (const { best, ids } of groups.values()) {
    const { obj, appInfo } = best;
    const { parsed, name: resolvedName, icon } = describeInstance(obj, appInfo);
    const customName = obj.customName?.trim() ?? "";
    const displayName = customName || resolvedName;
    const normId = obj.id.toLowerCase();

    const baseSubtitle = parsed
      ? _("%s via %s").format(parsed.source.replace(/-/g, " "), parsed.browser)
      : obj.id;

    const row = new Adw.ActionRow({
      title: displayName,
      subtitle: customName
        ? `${baseSubtitle}  ·  ${_("renamed from")} "${resolvedName}"`
        : baseSubtitle,
      activatable: false,
    });
    row.add_prefix(appImage(icon, 28));

    const renameButton = new Gtk.Button({
      icon_name: "document-edit-symbolic",
      valign: Gtk.Align.CENTER,
      css_classes: ["flat"],
      tooltip_text: _("Rename “%s”").format(displayName),
    });
    renameButton.connect("clicked", () =>
      showRenameDialog(helpers, settings, normId, displayName, resolvedName),
    );
    row.add_suffix(renameButton);

    const toggle = new Gtk.Switch({
      active: [...ids].some((id) => isVinylActive(id, settings)),
      valign: Gtk.Align.CENTER,
    });
    toggle.connect("state-set", (_widget, state) => {
      for (const id of ids) {
        setAppVinylState(settings, id, id, state);
        updateInstanceEnabledField(settings, id, state);
      }
      return false;
    });
    row.add_suffix(toggle);

    const removeButton = new Gtk.Button({
      icon_name: "list-remove-symbolic",
      valign: Gtk.Align.CENTER,
      css_classes: ["destructive-action", "flat"],
      tooltip_text: _("Remove %s from saved instances").format(resolvedName),
    });
    removeButton.connect("clicked", () => {
      for (const id of ids) deleteInstance(settings, id, id);
    });
    row.add_suffix(removeButton);

    instancesGroup.add(row);
    instanceRows.set(obj.id, row);
  }
}

function showRenameDialog(
  helpers,
  settings,
  normId,
  currentDisplay,
  resolvedName,
) {
  const sourceName = normId.includes("--") ? labelForId(normId) : resolvedName;

  // Adw.AlertDialog needs libadwaita 1.5, GNOME 45 ships 1.4
  const Dialog = Adw.AlertDialog ?? Adw.MessageDialog;
  const dialog = new Dialog({
    heading: _("Rename Instance"),
    body: _(
      'Enter a custom display name for "%s".\nLeave blank to reset to the default.',
    ).format(sourceName),
    default_response: "rename",
    close_response: "cancel",
  });
  dialog.add_response("cancel", _("Cancel"));
  dialog.add_response("rename", _("Rename"));
  dialog.set_response_appearance("rename", Adw.ResponseAppearance.SUGGESTED);

  const entryRow = new Adw.EntryRow({
    title: _("Display name"),
    text:
      currentDisplay !== resolvedName && currentDisplay !== sourceName
        ? currentDisplay
        : "",
    show_apply_button: true,
  });

  const list = new Gtk.ListBox({
    selection_mode: Gtk.SelectionMode.NONE,
    css_classes: ["boxed-list"],
    margin_top: 12,
    margin_bottom: 4,
  });
  list.append(entryRow);

  const clamp = new Adw.Clamp({
    maximum_size: 480,
    tightening_threshold: 320,
  });
  clamp.set_child(list);
  dialog.set_extra_child(clamp);

  const commit = () => renameInstance(settings, normId, entryRow.text.trim());
  const commitAndClose = () => {
    commit();
    dialog.close();
  };
  entryRow.connect("entry-activated", commitAndClose);
  entryRow.connect("apply", commitAndClose);
  dialog.connect("response", (_dialog, response) => {
    if (response === "rename") commit();
  });

  const parent = helpers.instancesGroup.get_root();
  if (Adw.AlertDialog) {
    dialog.present(parent);
  } else {
    dialog.set_transient_for(parent);
    dialog.present();
  }

  const mapId = entryRow.connect("map", () => {
    entryRow.grab_focus();
    entryRow.disconnect(mapId);
  });
}

function saveSystemApp(settings, appId, name, normId) {
  const record = JSON.stringify({
    id: appId,
    name,
    desktopId: appId,
    busName: "",
    enabled: true,
  });

  const instances = settings.get_strv(INSTANCES_KEY).filter((raw) => {
    const obj = parseInstance(raw);
    return obj?.id?.toLowerCase() !== normId;
  });
  instances.push(record);
  settings.set_strv(INSTANCES_KEY, instances);
}

function renderAppList(helpers, systemApps, settings) {
  const { appListBox } = helpers;
  const query = helpers.currentSearchQuery ?? "";

  let child;
  while ((child = appListBox.get_first_child())) appListBox.remove(child);

  const sectionLabel = (text, marginTop) =>
    new Gtk.Label({
      label: text,
      xalign: 0,
      css_classes: ["caption", "dim-label"],
      margin_top: marginTop,
      margin_bottom: 2,
      margin_start: 8,
    });

  const shown = new Set();
  const savedRows = [];

  for (const obj of readInstances(settings)) {
    const normId = obj.id.toLowerCase();
    if (shown.has(normId)) continue;

    const appInfo = normId.includes("--")
      ? null
      : findAppInfo(obj.desktopId || obj.id, obj.id);
    const { parsed, name: resolvedName, icon } = describeInstance(obj, appInfo);
    const customName = obj.customName?.trim() ?? "";
    const displayName = customName || resolvedName;

    if (query) {
      const searchable = [
        displayName,
        resolvedName,
        normId,
        parsed
          ? `${parsed.source} ${parsed.browser} ${obj.mprisIdentity ?? ""}`
          : "",
      ];
      if (!searchable.some((text) => text.toLowerCase().includes(query)))
        continue;
    }

    shown.add(normId);
    savedRows.push({
      id: obj.id,
      normId,
      parsed,
      resolvedName,
      customName,
      displayName,
      icon,
    });
  }

  if (savedRows.length > 0) {
    appListBox.append(sectionLabel(_("Saved Instances"), 8));

    for (const saved of savedRows) {
      const { id, normId, parsed, resolvedName, customName, displayName } =
        saved;
      const baseSubtitle = parsed
        ? _("Browser: %s · Source: %s").format(
            parsed.browser,
            parsed.source.replace(/-/g, " "),
          )
        : id;

      const row = new Adw.ActionRow({
        title: displayName,
        subtitle: customName
          ? `${baseSubtitle}  ·  ${_("renamed from")} "${resolvedName}"`
          : baseSubtitle,
        activatable: false,
      });
      row.add_prefix(appImage(saved.icon, 24));

      const toggle = new Gtk.Switch({
        active: isVinylActive(normId, settings),
        valign: Gtk.Align.CENTER,
      });
      toggle.connect("state-set", (_widget, state) => {
        setAppVinylState(settings, id, normId, state);
        updateInstanceEnabledField(settings, normId, state);
        return false;
      });
      row.add_suffix(toggle);
      appListBox.append(row);
    }
  }

  const otherApps = systemApps.filter(
    (app) => !shown.has(normalizeAppId(app.get_id() || "").toLowerCase()),
  );

  if (otherApps.length > 0 && savedRows.length > 0)
    appListBox.append(sectionLabel(_("Other Apps"), 10));

  for (const app of otherApps) {
    const appId = normalizeAppId(app.get_id());
    if (!appId) continue;

    const normId = appId.toLowerCase();
    const row = new Adw.ActionRow({
      title: app.get_name(),
      subtitle: appId,
      activatable: false,
    });

    const icon = app.get_icon();
    if (icon) row.add_prefix(appImage(icon, 24));

    const toggle = new Gtk.Switch({
      active: isVinylActive(normId, settings),
      valign: Gtk.Align.CENTER,
    });
    toggle.connect("state-set", (_widget, state) => {
      if (state) saveSystemApp(settings, appId, app.get_name(), normId);
      else updateInstanceEnabledField(settings, normId, false);

      setAppVinylState(settings, appId, normId, state);
      return false;
    });
    row.add_suffix(toggle);
    appListBox.append(row);
  }

  if (savedRows.length === 0 && otherApps.length === 0) {
    appListBox.append(
      new Gtk.Label({
        label: _("No matching apps found"),
        css_classes: ["dim-label"],
        margin_top: 16,
        margin_bottom: 16,
      }),
    );
  }
}

function createVinylHelpers() {
  const helpers = {
    findAppInfo,
    normalizeAppId,
    buildMatchSet,
    isAppEnabled,
    setAppVinylState,
    updateInstanceEnabledField,
    deleteInstance,
    loadMediaAndBrowserApps,
    renderAppList: (apps, settings) => renderAppList(helpers, apps, settings),
    refreshInstancesList: (settings) => refreshInstancesList(helpers, settings),
    showRenameDialog: (settings, id, normId, currentDisplay, resolvedName) =>
      showRenameDialog(helpers, settings, normId, currentDisplay, resolvedName),

    // filled in by buildVinylAppsPage()
    instancesGroup: null,
    instanceRows: null,
    appListBox: null,
    allApps: null,
    currentSearchQuery: "",
  };
  return helpers;
}

export default class MediaControlsPreferences extends ExtensionPreferences {
  fillPreferencesWindow(window) {
    const settings = this.getSettings();

    window.set_title(_("Advanced Media Controller"));
    window.set_default_size(700, 760);

    window.add(buildGeneralPage(settings));
    window.add(buildPopupPage(settings));
    window.add(buildAppearancePage(settings));

    const vinylPage = this._addPage(window, _("Vinyl Apps"), DISC_ICON);
    buildVinylAppsPage(vinylPage, settings, createVinylHelpers());

    const filterPage = this._addPage(
      window,
      _("Player Filter"),
      "view-list-symbolic",
    );
    buildPlayerFilterPage(filterPage, settings, findAppInfo);

    const lyricsPage = this._addPage(
      window,
      _("Lyrics"),
      "audio-x-generic-symbolic",
    );
    buildLyricsPage(lyricsPage, settings);

    const progressPage = this._addPage(
      window,
      _("Progress Bar"),
      "media-seek-forward-symbolic",
    );
    buildProgressBarPage(progressPage, settings, this.dir.get_path());

    window.add(createAboutPage(this.dir.get_path(), settings));
  }

  _addPage(window, title, iconName) {
    const page = new Adw.PreferencesPage({ title, icon_name: iconName });
    window.add(page);
    return page;
  }
}