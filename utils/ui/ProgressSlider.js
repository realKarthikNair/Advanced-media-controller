import St from "gi://St";
import GObject from "gi://GObject";
import GLib from "gi://GLib";
import Gio from "gi://Gio";
import Clutter from "gi://Clutter";
import GdkPixbuf from "gi://GdkPixbuf";
import Gdk from "gi://Gdk";
import * as Slider from "resource:///org/gnome/shell/ui/slider.js";

const THUMB_SIZE = 32;

export const ProgressSlider = GObject.registerClass(
  {
    Signals: {
      seek: { param_types: [GObject.TYPE_DOUBLE] },
      "drag-begin": {},
      "drag-end": {},
      "slider-ratio-changed": { param_types: [GObject.TYPE_DOUBLE] },
    },
  },
  class ProgressSlider extends St.BoxLayout {
    _init(settings) {
      super._init({
        vertical: true,
        style: "spacing: 10px; margin-bottom: 20px;",
      });

      this._settings = settings || null;
      this._updateInterval = null;
      this._resumeTimeout = null;
      this._sliderDragging = false;
      this._currentPosition = 0;
      this._trackLength = 0;
      this._isPlaying = false;
      this._playerName = null;
      this._trackId = null;
      this._canSeek = true;
      this._isDestroyed = false;
      this._playerCache = new Map();

      this._gifAnimation = null;
      this._gifFrameIter = null;
      this._gifFrameTimeout = null;
      this._currentFramePixbuf = null;
      this._thumbActor = null;
      this._gifEnabled = false;

      this._trackColor = null;
      this._settingsChangedIds = [];

      this._connectSettings();
      this._buildUI();
      this._loadGifThumb();
    }

    _connectSettings() {
      if (!this._settings) return;

      const watch = (key, fn) => {
        const id = this._settings.connect(`changed::${key}`, fn);
        this._settingsChangedIds.push(id);
      };

      try {
        this._gifEnabled = this._settings.get_boolean("progress-gif-enabled");
      } catch (_) {
        this._gifEnabled = false;
      }
      try {
        this._trackColor = this._settings.get_string("progress-bar-color");
      } catch (_) {
        this._trackColor = null;
      }

      watch("progress-gif-path", () => this._loadGifThumb());
      watch("progress-gif-enabled", () => {
        this._gifEnabled = this._settings.get_boolean("progress-gif-enabled");
        this._loadGifThumb();
        this._applyBarColor();
        this._syncThumbVisibility();
      });
      watch("progress-bar-color", () => {
        this._trackColor = this._settings.get_string("progress-bar-color");
        this._applyBarColor();
      });
    }

    _buildUI() {
      const sliderContainer = new St.BoxLayout({
        style: "margin: 0 8px;",
        x_expand: true,
      });

      this._positionSlider = new Slider.Slider(0);
      this._positionSlider.accessible_name = "Position";
      this._positionSlider.x_expand = true;

      this._sliderChangedId = this._positionSlider.connect(
        "notify::value",
        () => {
          if (this._sliderDragging) this._onDragMove();
        },
      );

      this._positionSlider.connect("drag-begin", () => {
        this._sliderDragging = true;
        this.stopPositionUpdate();
        this.emit("drag-begin");
      });

      this._positionSlider.connect("drag-end", () => {
        if (!this._sliderDragging) return;
        this._sliderDragging = false;
        const pos = this._positionSlider.value * this._trackLength;
        this.emit("seek", pos / 1_000_000);
        this.emit("drag-end");
        this._saveCacheForCurrentPlayer();

        if (this._resumeTimeout) {
          GLib.source_remove(this._resumeTimeout);
          this._resumeTimeout = null;
        }
        this._resumeTimeout = GLib.timeout_add(
          GLib.PRIORITY_DEFAULT,
          200,
          () => {
            this._resumeTimeout = null;
            if (!this._isDestroyed && this._isPlaying)
              this.startPositionUpdate();
            return GLib.SOURCE_REMOVE;
          },
        );
      });

      sliderContainer.add_child(this._positionSlider);

      this._thumbOverlay = new St.Widget({
        width: THUMB_SIZE,
        height: THUMB_SIZE,
        reactive: false,
        visible: false,
      });

      this._sliderWrapper = new St.Widget({
        layout_manager: new Clutter.BinLayout(),
        x_expand: true,
        y_expand: false,
        style: "min-height: 32px;",
      });

      this._sliderWrapper.add_child(sliderContainer);
      this._sliderWrapper.add_child(this._thumbOverlay);

      this._thumbUpdateId = this._positionSlider.connect(
        "notify::value",
        () => this._repositionThumb(),
      );

      this._allocationChangedId = this._sliderWrapper.connect(
        "notify::allocation",
        () => this._repositionThumb(),
      );

      this.add_child(this._sliderWrapper);

      const timeBox = new St.BoxLayout({ style: "margin: 0 8px;" });

      this._currentTimeLabel = new St.Label({
        text: "0:00",
        style:
          "font-size:12px;font-weight:600;color:color-mix(in srgb,currentColor 70%,transparent);",
      });
      this._totalTimeLabel = new St.Label({
        text: "0:00",
        style:
          "font-size:12px;font-weight:600;color:color-mix(in srgb,currentColor 50%,transparent);",
        x_align: Clutter.ActorAlign.END,
        x_expand: true,
      });

      timeBox.add_child(this._currentTimeLabel);
      timeBox.add_child(this._totalTimeLabel);
      this.add_child(timeBox);

      this._applyBarColor();
    }

    _applyBarColor() {
      if (!this._positionSlider) return;
      const color = this._trackColor ? this._trackColor.trim() : null;
      let styleStr = "";

      if (color) {
        styleStr += `-barlevel-active-background-color: ${color}; -barlevel-active-border-color: ${color}; `;
      }

      if (this._gifEnabled) {
        styleStr += "-slider-handle-radius: 0px; ";
      }

      this._positionSlider.style = styleStr.trim() || null;
    }

    _loadGifThumb() {
      this._stopGifFrames();
      this._gifAnimation = null;
      this._gifFrameIter = null;
      this._currentFramePixbuf = null;

      if (!this._gifEnabled) {
        this._syncThumbVisibility();
        return;
      }

      let gifPath = null;
      if (this._settings) {
        try {
          gifPath = this._settings.get_string("progress-gif-path");
        } catch (_) {}
      }

      if (!gifPath || gifPath === "") {
        this._syncThumbVisibility();
        return;
      }

      try {
        const file = Gio.File.new_for_path(gifPath);
        const stream = file.read(null);
        if (!stream) {
          this._syncThumbVisibility();
          return;
        }

        GdkPixbuf.PixbufAnimation.new_from_stream_async(
          stream,
          null,
          (source, res) => {
            if (this._isDestroyed) return;
            try {
              const anim =
                GdkPixbuf.PixbufAnimation.new_from_stream_finish(res);
              if (!anim) {
                this._syncThumbVisibility();
                return;
              }

              if (anim.is_static_image()) {
                const pixbuf = anim.get_static_image();
                if (pixbuf) {
                  this._currentFramePixbuf = pixbuf;
                  this._applyPixbufToThumb(pixbuf);
                }
                this._syncThumbVisibility();
                return;
              }

              this._gifAnimation = anim;
              try {
                this._gifFrameIter = anim.get_iter(null);
              } catch (_) {
                this._gifFrameIter = null;
              }

              if (this._gifFrameIter) {
                this._advanceGifFrame();
              }
              this._syncThumbVisibility();
            } catch (_e) {
              this._tryLoadGifSync(gifPath);
            }
          },
        );
      } catch (_e) {
        this._tryLoadGifSync(gifPath);
      }
    }

    _tryLoadGifSync(gifPath) {
      if (this._isDestroyed) return;
      try {
        const anim = GdkPixbuf.PixbufAnimation.new_from_file(gifPath);
        if (!anim) {
          this._syncThumbVisibility();
          return;
        }

        if (anim.is_static_image()) {
          const pixbuf = anim.get_static_image();
          if (pixbuf) {
            this._currentFramePixbuf = pixbuf;
            this._applyPixbufToThumb(pixbuf);
          }
          this._syncThumbVisibility();
          return;
        }

        this._gifAnimation = anim;
        try {
          this._gifFrameIter = anim.get_iter(null);
        } catch (_) {
          this._gifFrameIter = null;
        }

        if (this._gifFrameIter) {
          this._advanceGifFrame();
        }
        this._syncThumbVisibility();
      } catch (_e) {
        this._syncThumbVisibility();
      }
    }

    _advanceGifFrame() {
      if (this._isDestroyed || !this._gifFrameIter) return;

      const pixbuf = this._gifFrameIter.get_pixbuf();
      if (pixbuf) {
        this._currentFramePixbuf = pixbuf;
        this._applyPixbufToThumb(pixbuf);
      }

      const delay = Math.max(
        20,
        this._gifFrameIter.get_delay_time() > 0
          ? this._gifFrameIter.get_delay_time()
          : 80,
      );

      this._gifFrameTimeout = GLib.timeout_add(
        GLib.PRIORITY_DEFAULT,
        delay,
        () => {
          if (this._isDestroyed || !this._gifFrameIter)
            return GLib.SOURCE_REMOVE;
          try {
            this._gifFrameIter.advance(null);
          } catch (_) {}
          this._advanceGifFrame();
          return GLib.SOURCE_REMOVE;
        },
      );
    }

    _applyPixbufToThumb(pixbuf) {
      if (!pixbuf || this._isDestroyed) return;
      try {
        const scaled = pixbuf.scale_simple(
          THUMB_SIZE,
          THUMB_SIZE,
          GdkPixbuf.InterpType.BILINEAR,
        );
        if (!scaled) return;

        this._currentFramePixbuf = scaled;

        if (!this._thumbActor) {
          this._thumbActor = new St.DrawingArea({
            width: THUMB_SIZE,
            height: THUMB_SIZE,
            reactive: false,
          });
          this._thumbActor.connect("repaint", (area) => {
            const cr = area.get_context();
            if (!cr) return;
            try {
              const pb = this._currentFramePixbuf;
              if (pb) {
                cr.arc(
                  THUMB_SIZE / 2,
                  THUMB_SIZE / 2,
                  THUMB_SIZE / 2,
                  0,
                  2 * Math.PI,
                );
                cr.clip();
                Gdk.cairo_set_source_pixbuf(cr, pb, 0, 0);
                cr.paint();
              }
            } catch (_) {}
            cr.$dispose();
          });
          this._thumbOverlay.add_child(this._thumbActor);
        }

        this._thumbActor.queue_repaint();
      } catch (_e) {}
    }

    _stopGifFrames() {
      if (this._gifFrameTimeout) {
        GLib.source_remove(this._gifFrameTimeout);
        this._gifFrameTimeout = null;
      }
    }

    _syncThumbVisibility() {
      if (!this._thumbOverlay) return;
      const show =
        this._gifEnabled &&
        (this._gifAnimation !== null || this._currentFramePixbuf !== null);
      this._thumbOverlay.visible = show;
      if (show) this._repositionThumb();
    }

    _repositionThumb() {
      if (!this._thumbOverlay || !this._thumbOverlay.visible) return;
      if (!this._sliderWrapper) return;

      try {
        const alloc = this._sliderWrapper.allocation;
        const wrapperWidth = alloc.get_width();
        if (!wrapperWidth || wrapperWidth <= 0) return;

        const ratio = this._positionSlider.value;
        const margin = 8;
        const trackWidth = wrapperWidth - margin * 2;
        const x = margin + ratio * trackWidth - THUMB_SIZE / 2;
        const wrapperHeight = alloc.get_height();
        const y = wrapperHeight > 0 ? (wrapperHeight - THUMB_SIZE) / 2 : 0;

        this._thumbOverlay.set_position(Math.round(x), Math.round(y));
      } catch (_) {}
    }

    setPlayerName(name) {
      if (this._playerName === name) return;
      this._saveCacheForCurrentPlayer();
      this._playerName = name;
      this._restoreCacheForCurrentPlayer();
    }

    updatePlaybackState(isPlaying, metadata, _status) {
      if (this._isDestroyed) return;
      this._isPlaying = isPlaying;

      if (metadata) {
        this._trackLength = metadata["mpris:length"] || 0;
        this._trackId = metadata["mpris:trackid"] || null;
        this._totalTimeLabel.text = this._formatTime(
          this._trackLength / 1_000_000,
        );

        if (!this._trackId || !this._trackLength) {
          this._canSeek = false;
          this._positionSlider.reactive = false;
          this.visible = false;
          return;
        }
        this._canSeek = true;
        this._positionSlider.reactive = true;
        this.visible = true;
      }

      if (isPlaying) this.startPositionUpdate();
      else this.stopPositionUpdate();
    }

    startPositionUpdate() {
      if (this._isDestroyed) return;
      this.stopPositionUpdate();
      this._updateSliderPosition();

      this._updateInterval = GLib.timeout_add(
        GLib.PRIORITY_DEFAULT,
        1000,
        () => {
          if (this._isDestroyed) return GLib.SOURCE_REMOVE;
          if (!this._sliderDragging && this._isPlaying)
            this._updateSliderPosition();
          return GLib.SOURCE_CONTINUE;
        },
      );
    }

    stopPositionUpdate() {
      if (this._updateInterval) {
        GLib.source_remove(this._updateInterval);
        this._updateInterval = null;
      }
    }

    onSeeked(position) {
      if (this._isDestroyed) return;
      this._currentPosition = position;
      if (!this._sliderDragging) {
        this._applyPosition(position);
        this._saveCacheForCurrentPlayer();
      }
    }

    _hardReset() {
      this.stopPositionUpdate();
      this._currentPosition = 0;
      this._sliderDragging = false;

      this._positionSlider.block_signal_handler(this._sliderChangedId);
      this._positionSlider.value = 0;
      this._positionSlider.unblock_signal_handler(this._sliderChangedId);

      this._currentTimeLabel.text = "0:00";
      this._totalTimeLabel.text = "0:00";
    }

    get currentPosition() {
      return this._currentPosition;
    }
    get trackLength() {
      return this._trackLength;
    }
    set trackLength(v) {
      this._trackLength = v;
    }
    get sliderValue() {
      return this._positionSlider.value;
    }

    _onDragMove() {
      if (!this._trackLength) return;
      const ratio = this._positionSlider.value;
      this._currentTimeLabel.text = this._formatTime(
        (ratio * this._trackLength) / 1_000_000,
      );
      this._emitRatio(ratio);
    }

    _emitRatio(ratio) {
      if (this._isDestroyed) return;
      try {
        this.emit("slider-ratio-changed", ratio);
      } catch (_) {}
    }

    _saveCacheForCurrentPlayer() {
      if (!this._playerName) return;
      this._playerCache.set(this._playerName, {
        position: this._currentPosition,
        length: this._trackLength,
        sliderValue: this._positionSlider.value,
        currentTimeText: this._currentTimeLabel.text,
        totalTimeText: this._totalTimeLabel.text,
      });
    }

    _restoreCacheForCurrentPlayer() {
      const c = this._playerCache.get(this._playerName);
      if (c) {
        this._currentPosition = c.position;
        this._trackLength = c.length;
        this._positionSlider.block_signal_handler(this._sliderChangedId);
        this._positionSlider.value = c.sliderValue;
        this._positionSlider.unblock_signal_handler(this._sliderChangedId);
        this._currentTimeLabel.text = c.currentTimeText;
        this._totalTimeLabel.text = c.totalTimeText;
        this._emitRatio(c.sliderValue);
      } else {
        this._hardReset();
      }
    }

    _syncGetProperty(busName, property) {
      if (!busName) return null;
      try {
        const res = Gio.DBus.session.call_sync(
          busName,
          "/org/mpris/MediaPlayer2",
          "org.freedesktop.DBus.Properties",
          "Get",
          new GLib.Variant("(ss)", ["org.mpris.MediaPlayer2.Player", property]),
          null,
          Gio.DBusCallFlags.NONE,
          50,
          null,
        );
        return res.recursiveUnpack()[0];
      } catch (_e) {
        return null;
      }
    }

    _updateSliderPosition() {
      if (
        this._isDestroyed ||
        this._sliderDragging ||
        !this._playerName ||
        !this._trackLength
      )
        return;

      let pos = this._syncGetProperty(this._playerName, "Position");
      if (pos === null || pos === 0) pos = this._currentPosition;
      else this._currentPosition = pos;

      this._applyPosition(pos);
      this._saveCacheForCurrentPlayer();
    }

    _applyPosition(position) {
      position = Math.max(0, Math.min(position, this._trackLength));
      const ratio = this._trackLength > 0 ? position / this._trackLength : 0;

      this._positionSlider.block_signal_handler(this._sliderChangedId);
      this._positionSlider.value = ratio;
      this._positionSlider.unblock_signal_handler(this._sliderChangedId);

      this._currentTimeLabel.text = this._formatTime(position / 1_000_000);
      this._repositionThumb();
      this._emitRatio(ratio);
    }

    _formatTime(seconds) {
      if (!seconds || isNaN(seconds) || seconds < 0) return "0:00";
      seconds = Math.floor(seconds);
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      if (h > 0)
        return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      return `${m}:${String(s).padStart(2, "0")}`;
    }

    destroy() {
      this._isDestroyed = true;
      this.stopPositionUpdate();
      this._stopGifFrames();

      if (this._resumeTimeout) {
        GLib.source_remove(this._resumeTimeout);
        this._resumeTimeout = null;
      }
      if (this._sliderChangedId) {
        try {
          this._positionSlider.disconnect(this._sliderChangedId);
        } catch (_) {}
        this._sliderChangedId = 0;
      }
      if (this._allocationChangedId) {
        try {
          this._sliderWrapper.disconnect(this._allocationChangedId);
        } catch (_) {}
        this._allocationChangedId = 0;
      }
      if (this._thumbUpdateId) {
        try {
          this._positionSlider.disconnect(this._thumbUpdateId);
        } catch (_) {}
        this._thumbUpdateId = 0;
      }

      if (this._settings) {
        for (const id of this._settingsChangedIds) {
          try {
            this._settings.disconnect(id);
          } catch (_) {}
        }
        this._settingsChangedIds = [];
      }

      this._gifAnimation = null;
      this._gifFrameIter = null;
      this._currentFramePixbuf = null;
      this._thumbActor = null;
      this._playerCache.clear();
      super.destroy();
    }
  },
);