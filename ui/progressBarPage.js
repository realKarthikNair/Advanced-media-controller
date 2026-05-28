import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import GdkPixbuf from "gi://GdkPixbuf";
import Gdk from "gi://Gdk";
import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

const PRESET_GIFS = [
  {
    id: "sonic",
    label: "Sonic",
    file: "Sonic.gif",
    color: "#d4920a",
  },
  {
    id: "nyancat",
    label: "Nyan Cat",
    file: "Cat.gif",
    color: "#cc6fa8",
  },
  {
    id: "zenitsu",
    label: "Zenitsu",
    file: "Zenitsu.gif",
    color: "#e8a020",
  },
];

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
    set: (v) => {
      sw.active = v;
    },
  });
  sw.connect("notify::active", () => row.notify("active"));
  return row;
}

function _resolveGifPath(extensionDir, filename) {
  if (!extensionDir) return null;
  const gifPath = GLib.build_filenamev([extensionDir, "media", filename]);
  if (GLib.file_test(gifPath, GLib.FileTest.EXISTS)) return gifPath;
  const gifPath2 = GLib.build_filenamev([extensionDir, filename]);
  if (GLib.file_test(gifPath2, GLib.FileTest.EXISTS)) return gifPath2;
  return null;
}

function _loadAnimationIter(path) {
  if (!path) return null;
  try {
    const anim = GdkPixbuf.PixbufAnimation.new_from_file(path);
    if (!anim || anim.is_static_image()) return null;
    try {
      return anim.get_iter(null);
    } catch (_) {
      return null;
    }
  } catch (_) {
    return null;
  }
}

function _loadPixbufScaled(path, size) {
  if (!path) return null;
  try {
    const anim = GdkPixbuf.PixbufAnimation.new_from_file(path);
    const pb = anim.get_static_image();
    if (!pb) return null;
    return pb.scale_simple(size, size, GdkPixbuf.InterpType.BILINEAR);
  } catch (_) {
    return null;
  }
}

function _buildPreviewWidget(ratio, barColor, gifPath, previewSize, getThumbPixbuf) {
  ratio = Math.max(0, Math.min(1, ratio));
  const THUMB = 28;
  const BAR_H = 4;
  const W = previewSize || 260;
  const H = THUMB + 12;

  const area = new Gtk.DrawingArea({
    content_width: W,
    content_height: H,
    hexpand: true,
    vexpand: false,
  });

  let thumbPixbuf = null;
  if (getThumbPixbuf) {
    thumbPixbuf = getThumbPixbuf();
  } else if (gifPath) {
    thumbPixbuf = _loadPixbufScaled(gifPath, THUMB);
  }

  area._getThumbPixbuf = getThumbPixbuf || null;
  area._gifPath = gifPath;
  area._thumbSize = THUMB;

  area.set_draw_func((widget, cr, width, height) => {
    const currentPixbuf = widget._getThumbPixbuf
      ? widget._getThumbPixbuf()
      : thumbPixbuf;

    const trackY = height / 2;
    const trackLeft = THUMB / 2;
    const trackRight = width - THUMB / 2;
    const trackLen = trackRight - trackLeft;
    const fillEnd = trackLeft + ratio * trackLen;

    cr.save();
    cr.setLineWidth(BAR_H);
    cr.setLineCap(1);

    cr.setSourceRGBA(0.3, 0.3, 0.3, 0.35);
    cr.moveTo(trackLeft, trackY);
    cr.lineTo(trackRight, trackY);
    cr.stroke();

    let r = 0.2, g = 0.6, b = 1.0;
    if (barColor) {
      try {
        const rgba = new Gdk.RGBA();
        if (rgba.parse(barColor)) {
          r = rgba.red;
          g = rgba.green;
          b = rgba.blue;
        }
      } catch (_) {}
    }
    cr.setSourceRGBA(r, g, b, 0.9);
    cr.moveTo(trackLeft, trackY);
    cr.lineTo(fillEnd, trackY);
    cr.stroke();

    const thumbX = fillEnd;
    const thumbY = trackY;

    if (currentPixbuf) {
      try {
        Gdk.cairo_set_source_pixbuf(cr, currentPixbuf, thumbX - THUMB / 2, thumbY - THUMB / 2);
        cr.arc(thumbX, thumbY, THUMB / 2, 0, 2 * Math.PI);
        cr.clip();
        cr.paint();
        cr.resetClip();
      } catch (_) {
        cr.setSourceRGBA(r, g, b, 1.0);
        cr.arc(thumbX, thumbY, THUMB / 2, 0, 2 * Math.PI);
        cr.fill();
      }
    } else {
      cr.setSourceRGBA(r, g, b, 1.0);
      cr.arc(thumbX, thumbY, THUMB / 2 * 0.55, 0, 2 * Math.PI);
      cr.fill();

      cr.setSourceRGBA(1, 1, 1, 0.8);
      cr.arc(thumbX, thumbY, THUMB / 2 * 0.55, 0, 2 * Math.PI);
      cr.setLineWidth(1.5);
      cr.stroke();
    }

    cr.restore();
  });

  return area;
}

export function buildProgressBarPage(page, settings, extensionDir) {
  const _connIds = [];
  const _sc = (sig, fn) => _connIds.push(settings.connect(sig, fn));

  const getCurrentGifPath = () => {
    try {
      const p = settings.get_string("progress-gif-path");
      return p || "";
    } catch (_) {
      return "";
    }
  };

  const getCurrentColor = () => {
    try {
      const c = settings.get_string("progress-bar-color");
      return c || "#3584e4";
    } catch (_) {
      return "#3584e4";
    }
  };

  let _gifFrameIter = null;
  let _gifCurrentPixbuf = null;
  let _gifFrameTimeout = null;
  const PREVIEW_THUMB = 28;

  const _stopGifPreview = () => {
    if (_gifFrameTimeout) {
      GLib.source_remove(_gifFrameTimeout);
      _gifFrameTimeout = null;
    }
    _gifFrameIter = null;
    _gifCurrentPixbuf = null;
  };

  const _startGifPreview = (gifPath) => {
    _stopGifPreview();
    if (!gifPath) return;

    const iter = _loadAnimationIter(gifPath);
    if (!iter) {
      _gifCurrentPixbuf = _loadPixbufScaled(gifPath, PREVIEW_THUMB);
      return;
    }

    _gifFrameIter = iter;

    const _advanceFrame = () => {
      if (!_gifFrameIter) return;
      const pb = _gifFrameIter.get_pixbuf();
      if (pb) {
        try {
          _gifCurrentPixbuf = pb.scale_simple(
            PREVIEW_THUMB,
            PREVIEW_THUMB,
            GdkPixbuf.InterpType.BILINEAR,
          );
        } catch (_) {
          _gifCurrentPixbuf = pb;
        }
      }
      const delay = Math.max(
        20,
        _gifFrameIter.get_delay_time() > 0
          ? _gifFrameIter.get_delay_time()
          : 80,
      );
      _gifFrameTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
        if (!_gifFrameIter) return GLib.SOURCE_REMOVE;
        try {
          _gifFrameIter.advance(null);
        } catch (_) {}
        _advanceFrame();
        return GLib.SOURCE_REMOVE;
      });
    };
    _advanceFrame();
  };

  const _getPreviewPixbuf = () => _gifCurrentPixbuf;

  page.connect("destroy", () => {
    for (const id of _connIds) {
      try {
        settings.disconnect(id);
      } catch (_) {}
    }
    _connIds.length = 0;
    _stopGifPreview();
    if (_previewAnimTimeout) {
      GLib.source_remove(_previewAnimTimeout);
      _previewAnimTimeout = null;
    }
  });

  const enableGroup = new Adw.PreferencesGroup({
    title: _("Animated GIF Thumb"),
    description: _(
      "Replace the default slider thumb with an animated GIF that rides along the progress bar",
    ),
  });
  page.add(enableGroup);

  const enableRow = _makeSwitchRow({
    title: _("Enable GIF Thumb"),
    subtitle: _(
      "Show an animated GIF image as the slider thumb on the progress bar",
    ),
  });
  settings.bind(
    "progress-gif-enabled",
    enableRow,
    "active",
    Gio.SettingsBindFlags.DEFAULT,
  );
  enableGroup.add(enableRow);

  const livePreviewGroup = new Adw.PreferencesGroup({
    title: _("Live Preview"),
    description: _("See how the progress bar looks with your current settings"),
  });
  page.add(livePreviewGroup);

  const previewRow = new Adw.ActionRow({ activatable: false });

  let previewRatio = 0.45;
  let _previewAnimTimeout = null;

  let _lastGifPath = null;

  const buildPreview = () => {
    const enabled = settings.get_boolean("progress-gif-enabled");
    const gifPath = enabled ? getCurrentGifPath() : null;
    const color = getCurrentColor();

    if (gifPath !== _lastGifPath) {
      _lastGifPath = gifPath;
      _startGifPreview(gifPath || null);
    }

    const getPixbuf = gifPath && enabled ? _getPreviewPixbuf : null;
    return _buildPreviewWidget(previewRatio, color, gifPath, 280, getPixbuf);
  };

  {
    const enabled = settings.get_boolean("progress-gif-enabled");
    const gifPath = enabled ? getCurrentGifPath() : null;
    _lastGifPath = gifPath;
    _startGifPreview(gifPath || null);
  }

  let _currentPreviewWidget = null;
  const _previewBox = new Gtk.Box({
    orientation: Gtk.Orientation.VERTICAL,
    margin_top: 8,
    margin_bottom: 8,
    margin_start: 12,
    margin_end: 12,
  });

  const _refreshPreview = () => {
    if (_currentPreviewWidget) {
      _previewBox.remove(_currentPreviewWidget);
      _currentPreviewWidget = null;
    }
    _currentPreviewWidget = buildPreview();
    _previewBox.append(_currentPreviewWidget);
  };

  _refreshPreview();

  const _animatePreview = () => {
    if (_previewAnimTimeout) {
      GLib.source_remove(_previewAnimTimeout);
      _previewAnimTimeout = null;
    }
    let forward = true;
    _previewAnimTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
      if (forward) {
        previewRatio += 0.008;
        if (previewRatio >= 1.0) {
          previewRatio = 1.0;
          forward = false;
        }
      } else {
        previewRatio -= 0.008;
        if (previewRatio <= 0.0) {
          previewRatio = 0.0;
          forward = true;
        }
      }
      _refreshPreview();
      return GLib.SOURCE_CONTINUE;
    });
  };

  _animatePreview();

  previewRow.set_child(_previewBox);
  livePreviewGroup.add(previewRow);

  _sc("changed::progress-gif-enabled", () => {
    const enabled = settings.get_boolean("progress-gif-enabled");
    const gifPath = enabled ? getCurrentGifPath() : null;
    _lastGifPath = gifPath;
    _startGifPreview(gifPath || null);
    _refreshPreview();
  });
  _sc("changed::progress-gif-path", () => {
    const enabled = settings.get_boolean("progress-gif-enabled");
    const gifPath = enabled ? getCurrentGifPath() : null;
    _lastGifPath = gifPath;
    _startGifPreview(gifPath || null);
    _refreshPreview();
  });
  _sc("changed::progress-bar-color", _refreshPreview);

  const presetsGroup = new Adw.PreferencesGroup({
    title: _("Preset Themes"),
    description: _(
      "Pick a built-in animated theme — applies the GIF and matching bar colour in one click",
    ),
  });
  page.add(presetsGroup);

  for (const preset of PRESET_GIFS) {
    const resolvedPath = extensionDir
      ? _resolveGifPath(extensionDir, preset.file)
      : null;

    const row = new Adw.ActionRow({
      title: preset.label,
      subtitle: resolvedPath
        ? _("GIF: %s  •  Color: %s").format(preset.file, preset.color)
        : _("GIF file not found in extension directory"),
      activatable: !!resolvedPath,
    });

    const previewImg = _buildPreviewWidget(0.5, preset.color, resolvedPath, 120);
    previewImg.valign = Gtk.Align.CENTER;
    previewImg.width_request = 120;

    const previewFrame = new Gtk.Frame({
      valign: Gtk.Align.CENTER,
      css_classes: ["card"],
    });
    previewFrame.set_child(previewImg);
    row.add_suffix(previewFrame);

    if (resolvedPath) {
      const applyBtn = new Gtk.Button({
        label: _("Apply"),
        valign: Gtk.Align.CENTER,
        css_classes: ["suggested-action"],
      });

      applyBtn.connect("clicked", () => {
        settings.set_boolean("progress-gif-enabled", true);
        settings.set_string("progress-gif-path", resolvedPath);
        settings.set_string("progress-bar-color", preset.color);
      });

      row.add_suffix(applyBtn);
    }

    presetsGroup.add(row);
  }

  const customGroup = new Adw.PreferencesGroup({
    title: _("Custom GIF"),
    description: _(
      "Upload your own GIF to use as the progress bar thumb. " +
        "The file is copied into the extension\u2019s media folder.",
    ),
  });
  page.add(customGroup);

  const currentPathRow = new Adw.ActionRow({
    title: _("Current GIF"),
    subtitle: getCurrentGifPath() || _("None \u2014 using default slider thumb"),
    activatable: false,
  });
  currentPathRow.add_prefix(
    new Gtk.Image({
      icon_name: "image-x-generic-symbolic",
      pixel_size: 20,
      valign: Gtk.Align.CENTER,
    }),
  );

  _sc("changed::progress-gif-path", () => {
    const p = getCurrentGifPath();
    currentPathRow.subtitle = p || _("None \u2014 using default slider thumb");
  });

  customGroup.add(currentPathRow);

  const uploadRow = new Adw.ActionRow({
    title: _("Upload a GIF"),
    subtitle: _(
      "Choose a .gif file from your computer to use as the animated thumb",
    ),
    activatable: true,
  });
  uploadRow.add_prefix(
    new Gtk.Image({
      icon_name: "document-open-symbolic",
      pixel_size: 20,
      valign: Gtk.Align.CENTER,
    }),
  );
  uploadRow.add_suffix(
    new Gtk.Image({
      icon_name: "go-next-symbolic",
      pixel_size: 16,
      valign: Gtk.Align.CENTER,
    }),
  );

  uploadRow.connect("activated", () => {
    const dialog = new Gtk.FileDialog({
      title: _("Choose a GIF file"),
      modal: true,
    });

    const filter = new Gtk.FileFilter();
    filter.set_name(_("GIF images"));
    filter.add_mime_type("image/gif");
    filter.add_pattern("*.gif");

    const filterStore = Gio.ListStore.new(Gtk.FileFilter);
    filterStore.append(filter);
    dialog.filters = filterStore;
    dialog.default_filter = filter;

    const root = page.get_root ? page.get_root() : null;

    dialog.open(root, null, (dlg, result) => {
      try {
        const file = dlg.open_finish(result);
        if (!file) return;

        const srcPath = file.get_path();
        if (!srcPath) return;

        if (extensionDir) {
          const mediaDir = GLib.build_filenamev([extensionDir, "media"]);
          GLib.mkdir_with_parents(mediaDir, 0o755);

          const basename = GLib.path_get_basename(srcPath);
          const destPath = GLib.build_filenamev([mediaDir, basename]);

          const srcFile = Gio.File.new_for_path(srcPath);
          const destFile = Gio.File.new_for_path(destPath);
          srcFile.copy(destFile, Gio.FileCopyFlags.OVERWRITE, null, null);
          settings.set_string("progress-gif-path", destPath);
        } else {
          settings.set_string("progress-gif-path", srcPath);
        }

        settings.set_boolean("progress-gif-enabled", true);
      } catch (_) {}
    });
  });

  customGroup.add(uploadRow);

  const clearRow = new Adw.ActionRow({
    title: _("Clear Custom GIF"),
    subtitle: _("Remove the custom GIF and revert to the default slider thumb"),
    activatable: true,
  });
  clearRow.add_prefix(
    new Gtk.Image({
      icon_name: "user-trash-symbolic",
      pixel_size: 20,
      valign: Gtk.Align.CENTER,
      css_classes: ["error"],
    }),
  );
  clearRow.connect("activated", () => {
    settings.set_string("progress-gif-path", "");
    settings.set_boolean("progress-gif-enabled", false);
  });
  customGroup.add(clearRow);

  const colorGroup = new Adw.PreferencesGroup({
    title: _("Progress Bar Colour"),
    description: _("Set the fill colour of the progress track"),
  });
  page.add(colorGroup);

  const colorRow = new Adw.ActionRow({
    title: _("Bar Colour"),
    subtitle: _("Click the swatch to open the colour picker"),
    activatable: false,
  });

  const colorBtn = new Gtk.ColorButton({
    valign: Gtk.Align.CENTER,
    use_alpha: false,
  });

  try {
    const rgba = new Gdk.RGBA();
    rgba.parse(getCurrentColor());
    colorBtn.rgba = rgba;
  } catch (_) {}

  colorBtn.connect("color-set", () => {
    try {
      const rgba = colorBtn.get_rgba();
      const hex = _rgbaToHex(rgba);
      settings.set_string("progress-bar-color", hex);
    } catch (_) {}
  });

  _sc("changed::progress-bar-color", () => {
    try {
      const rgba = new Gdk.RGBA();
      rgba.parse(getCurrentColor());
      colorBtn.rgba = rgba;
    } catch (_) {}
  });

  colorRow.add_suffix(colorBtn);
  colorGroup.add(colorRow);

  const colorPresets = [
    { label: _("GNOME Blue"), hex: "#3584e4" },
    { label: _("Green"), hex: "#33d17a" },
    { label: _("Purple"), hex: "#9141ac" },
    { label: _("Red"), hex: "#e01b24" },
    { label: _("Orange"), hex: "#ff7800" },
    { label: _("Pink"), hex: "#dc8add" },
    { label: _("Teal"), hex: "#2ec27e" },
    { label: _("Sonic Gold"), hex: "#d4920a" },
    { label: _("Nyan Pink"), hex: "#cc6fa8" },
  ];

  const colorPresetsGroup = new Adw.PreferencesGroup({
    title: _("Colour Presets"),
    description: _("Quick-apply a colour to the progress bar"),
  });
  page.add(colorPresetsGroup);

  const colorFlow = new Gtk.FlowBox({
    max_children_per_line: 9,
    min_children_per_line: 3,
    selection_mode: Gtk.SelectionMode.NONE,
    homogeneous: true,
    column_spacing: 6,
    row_spacing: 6,
    margin_top: 6,
    margin_bottom: 6,
    margin_start: 6,
    margin_end: 6,
  });

  for (const cp of colorPresets) {
    const btn = new Gtk.Button({
      tooltip_text: cp.label,
      css_classes: ["flat"],
    });

    const swatch = new Gtk.DrawingArea({
      content_width: 24,
      content_height: 24,
    });

    swatch.set_draw_func((w, cr) => {
      const rgba = new Gdk.RGBA();
      rgba.parse(cp.hex);
      cr.setSourceRGBA(rgba.red, rgba.green, rgba.blue, 1.0);
      cr.arc(12, 12, 11, 0, 2 * Math.PI);
      cr.fill();

      cr.setSourceRGBA(0, 0, 0, 0.15);
      cr.arc(12, 12, 11, 0, 2 * Math.PI);
      cr.setLineWidth(1);
      cr.stroke();
    });

    btn.set_child(swatch);
    btn.connect("clicked", () => {
      settings.set_string("progress-bar-color", cp.hex);
    });

    colorFlow.append(btn);
  }

  const colorFlowRow = new Adw.ActionRow({ activatable: false });
  colorFlowRow.set_child(colorFlow);
  colorPresetsGroup.add(colorFlowRow);

  const resetGroup = new Adw.PreferencesGroup({
    title: _("Reset"),
  });
  page.add(resetGroup);

  const resetRow = new Adw.ActionRow({
    title: _("Reset to Defaults"),
    subtitle: _("Disable GIF thumb and restore the default bar colour"),
    activatable: true,
  });
  resetRow.add_prefix(
    new Gtk.Image({
      icon_name: "edit-clear-symbolic",
      pixel_size: 20,
      valign: Gtk.Align.CENTER,
    }),
  );
  resetRow.connect("activated", () => {
    settings.set_boolean("progress-gif-enabled", false);
    settings.set_string("progress-gif-path", "");
    settings.set_string("progress-bar-color", "#3584e4");
  });
  resetGroup.add(resetRow);
}

function _rgbaToHex(rgba) {
  const to255 = (v) => Math.round(v * 255);
  const hex = (v) => to255(v).toString(16).padStart(2, "0");
  return `#${hex(rgba.red)}${hex(rgba.green)}${hex(rgba.blue)}`;
}