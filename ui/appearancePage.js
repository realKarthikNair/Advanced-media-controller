import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import Gdk from "gi://Gdk";
import Gio from "gi://Gio";
import Pango from "gi://Pango";
import PangoCairo from "gi://PangoCairo";
import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

function _getSystemFontFamilies() {
  const fontMap = PangoCairo.FontMap.get_default();
  const families = fontMap.list_families();
  return families
    .map((f) => f.get_name())
    .sort((a, b) => a.localeCompare(b));
}

function _getDefaultFontFamily() {
  try {
    const gtkSettings = Gtk.Settings.get_default();
    if (gtkSettings) {
      const fontName = gtkSettings.gtk_font_name;
      if (fontName) {
        const desc = Pango.FontDescription.from_string(fontName);
        const family = desc.get_family();
        if (family) return family;
      }
    }
  } catch (_e) {}
  return "Sans";
}

function _makeSpinRow(opts) {
  if (typeof Adw.SpinRow !== "undefined") return new Adw.SpinRow(opts);
  const row = new Adw.ActionRow({
    title: opts.title,
    subtitle: opts.subtitle ?? "",
  });
  const spin = new Gtk.SpinButton({
    adjustment: opts.adjustment,
    valign: Gtk.Align.CENTER,
    digits: 0,
  });
  row.add_suffix(spin);
  row.activatable_widget = spin;
  Object.defineProperty(row, "value", {
    get: () => spin.value,
    set: (v) => { spin.value = v; },
  });
  spin.connect("value-changed", () => row.notify("value"));
  return row;
}

function _makeSwitchRow(opts) {
  if (typeof Adw.SwitchRow !== "undefined") return new Adw.SwitchRow(opts);
  const row = new Adw.ActionRow({
    title: opts.title,
    subtitle: opts.subtitle ?? "",
  });
  const sw = new Gtk.Switch({ valign: Gtk.Align.CENTER, active: false });
  row.add_suffix(sw);
  row.activatable_widget = sw;
  Object.defineProperty(row, "active", {
    get: () => sw.active,
    set: (v) => { sw.active = v; },
  });
  sw.connect("notify::active", () => row.notify("active"));
  return row;
}

function _makeColorRow(opts) {
  const { title, subtitle, settings, key, defaultHint } = opts;

  const row = new Adw.ActionRow({ title, subtitle });

  const inheritSw = new Gtk.Switch({
    valign: Gtk.Align.CENTER,
    tooltip_text: _("When ON the colour is inherited from the Shell theme"),
  });

  const colorBtn = new Gtk.ColorButton({
    valign: Gtk.Align.CENTER,
    use_alpha: true,
    tooltip_text: _("Pick a custom text colour"),
  });

  const _cssToRgba = (css) => {
    const rgba = new Gdk.RGBA();
    if (css && rgba.parse(css)) return rgba;
    return null;
  };

  const _rgbaToHex = (rgba) => {
    const r = Math.round(rgba.red * 255);
    const g = Math.round(rgba.green * 255);
    const b = Math.round(rgba.blue * 255);
    const a = rgba.alpha;
    if (Math.abs(a - 1.0) < 0.005)
      return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
    const ai = Math.round(a * 255);
    return `rgba(${r},${g},${b},${(ai / 255).toFixed(3)})`;
  };

  const storedCss = settings.get_string(key) || "";
  const storedRgba = _cssToRgba(storedCss);

  if (storedRgba) {
    colorBtn.rgba = storedRgba;
    inheritSw.active = false;
    colorBtn.sensitive = true;
  } else {
    const fallbackRgba = new Gdk.RGBA();
    fallbackRgba.parse(defaultHint || "rgba(255,255,255,1)");
    colorBtn.rgba = fallbackRgba;
    inheritSw.active = true;
    colorBtn.sensitive = false;
  }

  inheritSw.connect("notify::active", () => {
    if (inheritSw.active) {
      colorBtn.sensitive = false;
      settings.set_string(key, "");
    } else {
      colorBtn.sensitive = true;
      settings.set_string(key, _rgbaToHex(colorBtn.rgba));
    }
  });

  colorBtn.connect("color-set", () => {
    if (!inheritSw.active)
      settings.set_string(key, _rgbaToHex(colorBtn.rgba));
  });

  const inheritLabel = new Gtk.Label({
    label: _("Inherit"),
    valign: Gtk.Align.CENTER,
    css_classes: ["dim-label"],
  });

  row.add_suffix(inheritLabel);
  row.add_suffix(inheritSw);
  row.add_suffix(colorBtn);

  return row;
}

function _makeFontFamilyGroup(cfg) {
  const { groupTitle, groupDescription, settings, key, page } = cfg;

  const defaultFamily = _getDefaultFontFamily();
  const systemFamilies = _getSystemFontFamilies();
  const inheritLabel = _("Default (%s)").format(defaultFamily);
  const allEntries = [inheritLabel, ...systemFamilies];

  const group = new Adw.PreferencesGroup({
    title: groupTitle,
    description: groupDescription,
  });
  page.add(group);

  const storedFamily = settings.get_string(key) || "";
  let selectedIdx = 0;
  if (storedFamily) {
    const idx = systemFamilies.findIndex(
      (f) => f.toLowerCase() === storedFamily.toLowerCase()
    );
    selectedIdx = idx >= 0 ? idx + 1 : 0;
  }

  if (typeof Adw.ComboRow !== "undefined") {
    const stringModel = new Gtk.StringList();
    allEntries.forEach((e) => stringModel.append(e));

    let activeModel = stringModel;

    const searchEntry = new Gtk.SearchEntry({
      placeholder_text: _("Search fonts\u2026"),
      hexpand: true,
      valign: Gtk.Align.CENTER,
    });

    if (typeof Gtk.FilterListModel !== "undefined" &&
        typeof Gtk.StringFilter !== "undefined" &&
        typeof Gtk.PropertyExpression !== "undefined") {
      const filter = new Gtk.StringFilter({
        expression: Gtk.PropertyExpression.new(Gtk.StringObject, null, "string"),
        search: "",
        match_mode: Gtk.StringFilterMatchMode.SUBSTRING,
        ignore_case: true,
      });
      searchEntry.connect("search-changed", () => {
        filter.search = searchEntry.text;
      });
      activeModel = new Gtk.FilterListModel({ model: stringModel, filter });
    }

    const comboRow = new Adw.ComboRow({
      title: _("Font Family"),
      subtitle: _("Default uses the Shell / GTK theme font"),
      model: activeModel,
      selected: selectedIdx,
    });

    comboRow.add_prefix(searchEntry);

    let _updatingFromSettings = false;

    comboRow.connect("notify::selected", () => {
      if (_updatingFromSettings) return;
      const idx = comboRow.selected;
      const item = activeModel.get_item(idx);
      if (!item) return;
      const name = typeof item.get_string === "function"
        ? item.get_string()
        : String(item);
      settings.set_string(key, name === inheritLabel ? "" : name);
    });

    const sid = settings.connect(`changed::${key}`, () => {
      _updatingFromSettings = true;
      const v = settings.get_string(key) || "";
      if (!v) {
        comboRow.selected = 0;
        _updatingFromSettings = false;
        return;
      }
      const n = activeModel.get_n_items();
      for (let i = 0; i < n; i++) {
        const item = activeModel.get_item(i);
        const name = typeof item.get_string === "function"
          ? item.get_string()
          : String(item);
        if (name.toLowerCase() === v.toLowerCase()) {
          comboRow.selected = i;
          break;
        }
      }
      _updatingFromSettings = false;
    });

    comboRow.connect("destroy", () => {
      try { settings.disconnect(sid); } catch (_) {}
    });

    group.add(comboRow);
  } else {
    const row = new Adw.ActionRow({
      title: _("Font Family"),
      subtitle: _("Default uses the Shell / GTK theme font"),
    });

    const combo = new Gtk.ComboBoxText({ valign: Gtk.Align.CENTER });
    allEntries.forEach((e) => combo.append_text(e));
    combo.set_active(selectedIdx);

    combo.connect("changed", () => {
      const idx = combo.get_active();
      settings.set_string(key, idx <= 0 ? "" : allEntries[idx]);
    });

    const sid = settings.connect(`changed::${key}`, () => {
      const v = settings.get_string(key) || "";
      if (!v) { combo.set_active(0); return; }
      const idx = allEntries.findIndex(
        (f) => f.toLowerCase() === v.toLowerCase()
      );
      if (idx >= 0) combo.set_active(idx);
    });

    row.add_suffix(combo);
    row.activatable_widget = combo;
    row.connect("destroy", () => {
      try { settings.disconnect(sid); } catch (_) {}
    });
    group.add(row);
  }

  return group;
}

function _buildFontGroup(cfg) {
  const {
    groupTitle, groupDescription, settings, page,
    familyKey, sizeKey, sizeLower, sizeUpper, boldKey, colorKey, colorHint,
  } = cfg;

  _makeFontFamilyGroup({
    groupTitle,
    groupDescription,
    settings,
    key: familyKey,
    page,
  });

  const group = new Adw.PreferencesGroup();
  page.add(group);

  const sizeRow = _makeSpinRow({
    title: _("Font Size (px)"),
    subtitle: `${sizeLower}–${sizeUpper} px`,
    adjustment: new Gtk.Adjustment({
      lower: sizeLower,
      upper: sizeUpper,
      step_increment: 1,
      page_increment: 2,
      value: settings.get_int(sizeKey),
    }),
  });
  settings.bind(sizeKey, sizeRow, "value", Gio.SettingsBindFlags.DEFAULT);
  group.add(sizeRow);

  const boldRow = _makeSwitchRow({
    title: _("Bold"),
    subtitle: _("Use bold font weight"),
  });
  settings.bind(boldKey, boldRow, "active", Gio.SettingsBindFlags.DEFAULT);
  group.add(boldRow);

  const colorRow = _makeColorRow({
    title: _("Text Colour"),
    subtitle: _("\"Inherit\" uses the Shell theme colour"),
    settings,
    key: colorKey,
    defaultHint: colorHint,
  });
  group.add(colorRow);
}

export function buildAppearancePage(settings) {
  const page = new Adw.PreferencesPage({
    title: _("Appearance"),
    icon_name: "applications-graphics-symbolic",
  });

  _buildFontGroup({
    page, settings,
    groupTitle: _("Panel Label – Font Family"),
    groupDescription: _(
      "Font used for the track / artist text shown in the top panel bar. " +
      "Changes apply immediately.",
    ),
    familyKey: "panel-font-family",
    sizeKey:   "panel-font-size",
    sizeLower: 8, sizeUpper: 24,
    boldKey:   "panel-font-bold",
    colorKey:  "panel-font-color",
    colorHint: "rgba(255,255,255,0.9)",
  });

  const panelIconGroup = new Adw.PreferencesGroup({
    title: _("Panel App Icon"),
    description: _("Size of the application icon displayed in the top panel."),
  });
  page.add(panelIconGroup);

  const panelIconRow = _makeSpinRow({
    title: _("Icon Size (px)"),
    subtitle: _("12–32 px. Takes effect immediately."),
    adjustment: new Gtk.Adjustment({
      lower: 12, upper: 32,
      step_increment: 1, page_increment: 4,
      value: settings.get_int("panel-icon-size"),
    }),
  });
  settings.bind("panel-icon-size", panelIconRow, "value", Gio.SettingsBindFlags.DEFAULT);
  panelIconGroup.add(panelIconRow);

  _buildFontGroup({
    page, settings,
    groupTitle: _("Popup – Track Title Font Family"),
    groupDescription: _(
      "Font for the large track-title label inside the popup player.",
    ),
    familyKey: "popup-title-font-family",
    sizeKey:   "popup-title-font-size",
    sizeLower: 8, sizeUpper: 32,
    boldKey:   "popup-title-font-bold",
    colorKey:  "popup-title-font-color",
    colorHint: "rgba(255,255,255,1.0)",
  });

  _buildFontGroup({
    page, settings,
    groupTitle: _("Popup – Artist Name Font Family"),
    groupDescription: _(
      "Font for the artist-name label inside the popup player.",
    ),
    familyKey: "popup-artist-font-family",
    sizeKey:   "popup-artist-font-size",
    sizeLower: 8, sizeUpper: 28,
    boldKey:   "popup-artist-font-bold",
    colorKey:  "popup-artist-font-color",
    colorHint: "rgba(200,200,200,1.0)",
  });

  const tabIconGroup = new Adw.PreferencesGroup({
    title: _("Player-Tab Icons"),
    description: _(
      "Icon sizes and style used in the player-switcher tabs at the top of the popup. " +
      "Set sizes to 0 to follow the system / Shell-theme default. " +
      "Changes apply immediately.",
    ),
  });
  page.add(tabIconGroup);

  const monoRow = _makeSwitchRow({
    title: _("Monochrome Icons"),
    subtitle: _(
      "Show app icons in monochrome (symbolic style) instead of colour. " +
      "Symbolic icons match the panel text colour and adapt to light / dark themes. " +
      "Apps without a symbolic variant are desaturated automatically.",
    ),
  });
  settings.bind("monochrome-icons", monoRow, "active", Gio.SettingsBindFlags.DEFAULT);
  tabIconGroup.add(monoRow);

  const tabIconNote = new Adw.ActionRow({
    title: _("System default sizes"),
    subtitle: _(
      "Multi-tab icons default to 18 px; the single large icon defaults to 28 px. " +
      "Setting 0 restores the system default for that slot.",
    ),
    activatable: false,
  });
  tabIconNote.add_prefix(new Gtk.Image({
    icon_name: "dialog-information-symbolic",
    pixel_size: 20,
    valign: Gtk.Align.CENTER,
  }));
  tabIconGroup.add(tabIconNote);

  const tabIconRow = _makeSpinRow({
    title: _("Multi-player Tab Icon Size (px)"),
    subtitle: _("0 = system default (18 px), range 12–32 px"),
    adjustment: new Gtk.Adjustment({
      lower: 0, upper: 32,
      step_increment: 1, page_increment: 4,
      value: settings.get_int("tab-icon-size"),
    }),
  });
  settings.bind("tab-icon-size", tabIconRow, "value", Gio.SettingsBindFlags.DEFAULT);
  tabIconGroup.add(tabIconRow);

  const singleIconRow = _makeSpinRow({
    title: _("Single-player Icon Size (px)"),
    subtitle: _("0 = system default (28 px), range 16–48 px"),
    adjustment: new Gtk.Adjustment({
      lower: 0, upper: 48,
      step_increment: 1, page_increment: 4,
      value: settings.get_int("single-icon-size"),
    }),
  });
  settings.bind("single-icon-size", singleIconRow, "value", Gio.SettingsBindFlags.DEFAULT);
  tabIconGroup.add(singleIconRow);

  const resetGroup = new Adw.PreferencesGroup({
    title: _("Reset Appearance"),
    description: _(
      "To restore all appearance defaults, use the Reset All Settings button on the About page.",
    ),
  });
  page.add(resetGroup);

  const resetRow = new Adw.ActionRow({
    title: _("Reset appearance defaults"),
    subtitle: _("Clears all font, colour and icon-size overrides"),
    activatable: false,
  });

  const resetBtn = new Gtk.Button({
    label: _("Reset"),
    valign: Gtk.Align.CENTER,
    css_classes: ["destructive-action"],
  });

  resetBtn.connect("clicked", () => {
    const APPEARANCE_KEYS = [
      "panel-font-family", "panel-font-size", "panel-font-bold",
      "panel-font-color", "panel-icon-size",
      "popup-title-font-family", "popup-title-font-size", "popup-title-font-bold",
      "popup-title-font-color",
      "popup-artist-font-family", "popup-artist-font-size", "popup-artist-font-bold",
      "popup-artist-font-color",
      "tab-icon-size", "single-icon-size", "monochrome-icons",
    ];

    const dialog = new Adw.AlertDialog({
      heading: _("Reset Appearance?"),
      body: _("Restore font, colour and icon-size settings to their defaults?"),
      default_response: "cancel",
      close_response: "cancel",
    });
    dialog.add_response("cancel", _("Cancel"));
    dialog.add_response("reset", _("Reset"));
    dialog.set_response_appearance("reset", Adw.ResponseAppearance.DESTRUCTIVE);

    dialog.connect("response", (_, responseId) => {
      if (responseId === "reset")
        APPEARANCE_KEYS.forEach((k) => settings.reset(k));
    });

    let parent = resetBtn.get_root();
    if (!(parent instanceof Gtk.Window)) parent = null;
    dialog.present(parent ?? null);
  });

  resetRow.add_suffix(resetBtn);
  resetGroup.add(resetRow);

  return page;
}