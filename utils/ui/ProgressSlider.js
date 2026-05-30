import St from "gi://St";
import GObject from "gi://GObject";
import GLib from "gi://GLib";
import Gio from "gi://Gio";
import Clutter from "gi://Clutter";
import GdkPixbuf from "gi://GdkPixbuf";
import Gdk from "gi://Gdk";
import Cairo from "gi://cairo";
import * as Slider from "resource:///org/gnome/shell/ui/slider.js";
import { ThemeEngine, ThemeContext, ThumbContext } from "../ThemeEngine.js";

const THUMB_SIZE = 32;
const THUMB_R = THUMB_SIZE / 2;
const ANIM_INTERVAL_MS = 33;
const TRACK_H = 4;
const TRACK_R = TRACK_H / 2;

function _roundedRect(cr, x, y, w, h, r) {
    const PI = Math.PI;
    cr.newPath();
    cr.arc(x + r,     y + r,     r, PI,       3 * PI / 2);
    cr.arc(x + w - r, y + r,     r, 3 * PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0,         PI / 2);
    cr.arc(x + r,     y + h - r, r, PI / 2,    PI);
    cr.closePath();
}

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
        _init(settings, extensionDir) {
            super._init({ vertical: true, style: "spacing: 10px; margin-bottom: 20px;" });

            this._settings = settings ?? null;
            this._extensionDir = extensionDir ?? null;
            this._isDestroyed = false;

            this._updateInterval = null;
            this._resumeTimeout = null;
            this._animTimeout = null;

            this._sliderDragging = false;
            this._thumbDragging = false;
            this._thumbPressX = 0;
            this._thumbPressRatio = 0;
            this._pointerGrab = null;

            this._currentPosition = 0;
            this._trackLength = 0;
            this._isPlaying = false;
            this._playerName = null;
            this._trackId = null;
            this._canSeek = true;
            this._playerCache = new Map();

            this._animOffset = 0;
            this._currentThumbPixbuf = null;
            this._gifAnimation = null;
            this._gifFrameIter = null;
            this._gifFrameTimeout = null;

            this._settingsChangedIds = [];

            this._themeEngine = new ThemeEngine(this._extensionDir);
            globalThis._themeGdk = { Gdk };

            this._readSettings();
            this._connectSettings();
            this._buildUI();
            this._loadGif();
            this._startAnim();
        }

        _readSettings() {
            const safe = (fn, fb) => { try { return fn(); } catch (_) { return fb; } };
            if (!this._settings) {
                this._gifEnabled = false;
                this._trackColor = null;
                this._useSystemColor = false;
                this._activeThemeId = "default";
                this._useNativeSlider = false;
                return;
            }
            this._gifEnabled = safe(() => this._settings.get_boolean("progress-gif-enabled"), false);
            this._trackColor = safe(() => this._settings.get_string("progress-bar-color"), null);
            this._useSystemColor = safe(() => this._settings.get_boolean("progress-bar-use-system-color"), false);
            this._activeThemeId = safe(() => this._settings.get_string("progress-theme-id"), "default");
            this._useNativeSlider = safe(() => this._settings.get_boolean("progress-use-native-slider"), false);
            this._themeEngine.setActiveTheme(this._activeThemeId);
        }

        _connectSettings() {
            if (!this._settings) return;
            const watch = (key, fn) => {
                const id = this._settings.connect(`changed::${key}`, fn);
                this._settingsChangedIds.push(id);
            };
            watch("progress-gif-enabled", () => {
                this._gifEnabled = this._settings.get_boolean("progress-gif-enabled");
                this._loadGif();
                this._syncSliderVisibility();
            });
            watch("progress-gif-path", () => { this._loadGif(); });
            watch("progress-bar-color", () => {
                this._trackColor = this._settings.get_string("progress-bar-color");
                this._applyBarStyle();
            });
            watch("progress-bar-use-system-color", () => {
                this._useSystemColor = this._settings.get_boolean("progress-bar-use-system-color");
                this._applyBarStyle();
            });
            watch("progress-theme-id", () => {
                this._activeThemeId = this._settings.get_string("progress-theme-id");
                this._themeEngine.setActiveTheme(this._activeThemeId);
                this._autoLoadThemeGif();
                this._syncSliderVisibility();
            });
            watch("progress-use-native-slider", () => {
                this._useNativeSlider = this._settings.get_boolean("progress-use-native-slider");
                this._syncSliderVisibility();
                this._applyBarStyle();
            });
        }

        _buildUI() {
            this._sliderWrapper = new St.Widget({
                layout_manager: new Clutter.BinLayout(),
                x_expand: true,
                y_expand: false,
                style: `min-height: ${THUMB_SIZE + 8}px;`,
            });

            const sliderContainer = new St.BoxLayout({
                style: `margin: 0 ${THUMB_R}px;`,
                x_expand: true,
            });

            this._positionSlider = new Slider.Slider(0);
            this._positionSlider.accessible_name = "Position";
            this._positionSlider.x_expand = true;

            this._sliderChangedId = this._positionSlider.connect("notify::value", () => {
                if (this._sliderDragging) this._onDragMove();
            });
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
                this._scheduleResume();
            });

            sliderContainer.add_child(this._positionSlider);

            this._canvasArea = new St.DrawingArea({
                x_expand: true,
                y_expand: true,
                reactive: true,
                can_focus: false,
                visible: false,
                style: `margin: 0 0px;`,
            });
            this._canvasArea.connect("repaint", (area) => this._drawCanvas(area));
            this._canvasArea.connect("button-press-event", (_a, e) => this._onCanvasPress(e));
            this._canvasArea.connect("motion-event", (_a, e) => this._onCanvasMotion(e));
            this._canvasArea.connect("button-release-event", (_a, e) => this._onCanvasRelease(e));

            this._sliderWrapper.add_child(sliderContainer);
            this._sliderWrapper.add_child(this._canvasArea);

            this._thumbUpdateId = this._positionSlider.connect("notify::value", () => {
                if (this._canvasArea.visible) this._canvasArea.queue_repaint();
            });
            this._allocationChangedId = this._sliderWrapper.connect("notify::allocation", () => {
                if (this._canvasArea.visible) this._canvasArea.queue_repaint();
            });

            this.add_child(this._sliderWrapper);

            const timeBox = new St.BoxLayout({ style: "margin: 0 8px;" });
            this._currentTimeLabel = new St.Label({
                text: "0:00",
                style: "font-size:12px;font-weight:600;color:color-mix(in srgb,currentColor 70%,transparent);",
            });
            this._totalTimeLabel = new St.Label({
                text: "0:00",
                style: "font-size:12px;font-weight:600;color:color-mix(in srgb,currentColor 50%,transparent);",
                x_align: Clutter.ActorAlign.END,
                x_expand: true,
            });
            timeBox.add_child(this._currentTimeLabel);
            timeBox.add_child(this._totalTimeLabel);
            this.add_child(timeBox);

            this._syncSliderVisibility();
            this._applyBarStyle();
        }

        _syncSliderVisibility() {
            if (this._useNativeSlider) {
                this._positionSlider.visible = true;
                this._canvasArea.visible = false;
                return;
            }
            const useCanvas = this._activeThemeId !== "default" || this._gifEnabled;
            this._positionSlider.visible = !useCanvas;
            this._canvasArea.visible = useCanvas;
        }

        _applyBarStyle() {
            if (!this._positionSlider) return;
            if (this._useNativeSlider) {
                this._positionSlider.style = null;
                return;
            }
            const useCanvas = this._activeThemeId !== "default" || this._gifEnabled;
            if (useCanvas) {
                this._positionSlider.style = "-slider-handle-radius: 0px; opacity: 0;";
                return;
            }
            if (this._useSystemColor) { this._positionSlider.style = null; return; }
            const color = this._trackColor?.trim();
            this._positionSlider.style = color
                ? `-barlevel-active-background-color: ${color}; -barlevel-active-border-color: ${color};`
                : null;
        }

        _startAnim() {
            if (this._animTimeout) return;
            this._animTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ANIM_INTERVAL_MS, () => {
                if (this._isDestroyed) return GLib.SOURCE_REMOVE;
                this._animOffset = (this._animOffset + 2) % 10000;
                if (this._canvasArea?.visible) this._canvasArea.queue_repaint();
                return GLib.SOURCE_CONTINUE;
            });
        }

        _stopAnim() {
            if (this._animTimeout) { GLib.source_remove(this._animTimeout); this._animTimeout = null; }
        }

        _drawCanvas(area) {
            const cr = area.get_context();
            if (!cr) return;
            try {
                const alloc = area.allocation;
                const W = alloc.get_width();
                const H = alloc.get_height();
                const ratio = this._positionSlider.value;

                const margin = THUMB_R + 2;
                const trackW = W - margin * 2;
                const trackY = H / 2;

                const theme = this._themeEngine.getActiveTheme();
                if (!theme) { cr.$dispose(); return; }

                const tctx = new ThemeContext(
                    cr, W, H, ratio, this._animOffset, this._isPlaying, trackY, margin
                );
                theme.drawTrack(tctx);

                if (typeof theme.drawThumb === "function") {
                    const thumbX = margin + Math.max(0, Math.min(1, ratio)) * trackW;
                    const thumbY = trackY;
                    cr.save();
                    cr.translate(thumbX - THUMB_R, thumbY - THUMB_R);
                    const tctx2 = new ThumbContext(
                        cr, THUMB_SIZE, ratio, this._animOffset, this._isPlaying, this._currentThumbPixbuf
                    );
                    theme.drawThumb(tctx2);
                    cr.restore();
                }
            } catch (_) {}
            cr.$dispose();
        }

        _onCanvasPress(event) {
            if (!this._canSeek || this._isDestroyed) return Clutter.EVENT_PROPAGATE;
            const [ax] = event.get_coords();
            const [wx] = this._canvasArea.get_transformed_position();
            const W = this._canvasArea.allocation.get_width();
            const margin = THUMB_R + 2;
            const trackW = W - margin * 2;
            const thumbX = wx + margin + this._positionSlider.value * trackW;

            if (Math.abs(ax - thumbX) <= THUMB_R + 6) {
                this._thumbDragging = true;
                this._thumbPressX = ax;
                this._thumbPressRatio = this._positionSlider.value;
                this._sliderDragging = true;
                this.stopPositionUpdate();
                this.emit("drag-begin");
                this._pointerGrab = Clutter.grab_pointer(this._canvasArea);
                return Clutter.EVENT_STOP;
            }

            const ratio = Math.max(0, Math.min(1, (ax - wx - margin) / trackW));
            this._sliderDragging = false;
            this._applyRatio(ratio);
            this.emit("seek", (ratio * this._trackLength) / 1_000_000);
            this._saveCacheForCurrentPlayer();
            return Clutter.EVENT_STOP;
        }

        _onCanvasMotion(event) {
            if (!this._thumbDragging || this._isDestroyed) return Clutter.EVENT_PROPAGATE;
            const [ax] = event.get_coords();
            const [wx] = this._canvasArea.get_transformed_position();
            const W = this._canvasArea.allocation.get_width();
            const margin = THUMB_R + 2;
            const trackW = W - margin * 2;
            const ratio = Math.max(0, Math.min(1, this._thumbPressRatio + (ax - this._thumbPressX) / trackW));
            this._applyRatio(ratio);
            this._currentTimeLabel.text = this._formatTime((ratio * this._trackLength) / 1_000_000);
            this._emitRatio(ratio);
            return Clutter.EVENT_STOP;
        }

        _onCanvasRelease(_event) {
            if (!this._thumbDragging) return Clutter.EVENT_PROPAGATE;
            if (this._pointerGrab) { try { this._pointerGrab.dismiss(); } catch (_) {} this._pointerGrab = null; }
            this._thumbDragging = false;
            this._sliderDragging = false;
            this.emit("seek", (this._positionSlider.value * this._trackLength) / 1_000_000);
            this.emit("drag-end");
            this._saveCacheForCurrentPlayer();
            this._scheduleResume();
            return Clutter.EVENT_STOP;
        }

        _applyRatio(ratio) {
            this._positionSlider.block_signal_handler(this._sliderChangedId);
            this._positionSlider.value = ratio;
            this._positionSlider.unblock_signal_handler(this._sliderChangedId);
            this._currentPosition = ratio * this._trackLength;
            this._currentTimeLabel.text = this._formatTime(this._currentPosition / 1_000_000);
            this._emitRatio(ratio);
            if (this._canvasArea?.visible) this._canvasArea.queue_repaint();
        }

        _autoLoadThemeGif() {
            if (!this._settings || !this._extensionDir) return;
            const entry = this._themeEngine.getThemeEntry(this._activeThemeId);
            if (!entry || entry.builtin) return;
            if (!entry.thumbFile) return;
            const current = this._settings.get_string("progress-gif-path");
            if (current === entry.thumbFile) return;
            this._settings.set_string("progress-gif-path", entry.thumbFile);
            this._settings.set_boolean("progress-gif-enabled", true);
        }

        _loadGif() {
            this._stopGifFrames();
            this._gifAnimation = null;
            this._gifFrameIter = null;
            this._currentThumbPixbuf = null;

            if (!this._gifEnabled || !this._settings) return;

            let gifPath = null;
            try { gifPath = this._settings.get_string("progress-gif-path"); } catch (_) {}
            if (!gifPath) return;

            try {
                const file = Gio.File.new_for_path(gifPath);
                const stream = file.read(null);
                if (!stream) return;
                GdkPixbuf.PixbufAnimation.new_from_stream_async(stream, null, (src, res) => {
                    if (this._isDestroyed) return;
                    try {
                        const anim = GdkPixbuf.PixbufAnimation.new_from_stream_finish(res);
                        if (!anim) return;
                        if (anim.is_static_image()) {
                            this._currentThumbPixbuf =
                                anim.get_static_image()?.scale_simple(THUMB_SIZE, THUMB_SIZE, GdkPixbuf.InterpType.BILINEAR) ?? null;
                        } else {
                            this._gifAnimation = anim;
                            try { this._gifFrameIter = anim.get_iter(null); } catch (_) {}
                            if (this._gifFrameIter) this._advanceGifFrame();
                        }
                    } catch (_) {
                        this._tryLoadGifSync(gifPath);
                    }
                });
            } catch (_) {
                this._tryLoadGifSync(gifPath);
            }
        }

        _tryLoadGifSync(path) {
            if (this._isDestroyed) return;
            try {
                const anim = GdkPixbuf.PixbufAnimation.new_from_file(path);
                if (!anim) return;
                if (anim.is_static_image()) {
                    this._currentThumbPixbuf =
                        anim.get_static_image()?.scale_simple(THUMB_SIZE, THUMB_SIZE, GdkPixbuf.InterpType.BILINEAR) ?? null;
                } else {
                    this._gifAnimation = anim;
                    try { this._gifFrameIter = anim.get_iter(null); } catch (_) {}
                    if (this._gifFrameIter) this._advanceGifFrame();
                }
            } catch (_) {}
        }

        _advanceGifFrame() {
            if (this._isDestroyed || !this._gifFrameIter) return;
            const pb = this._gifFrameIter.get_pixbuf();
            if (pb) {
                try {
                    this._currentThumbPixbuf = pb.scale_simple(THUMB_SIZE, THUMB_SIZE, GdkPixbuf.InterpType.BILINEAR);
                } catch (_) {}
            }
            const delay = Math.max(20, this._gifFrameIter.get_delay_time() > 0
                ? this._gifFrameIter.get_delay_time() : 80);
            this._gifFrameTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
                if (this._isDestroyed || !this._gifFrameIter) return GLib.SOURCE_REMOVE;
                try { this._gifFrameIter.advance(null); } catch (_) {}
                this._advanceGifFrame();
                return GLib.SOURCE_REMOVE;
            });
        }

        _stopGifFrames() {
            if (this._gifFrameTimeout) { GLib.source_remove(this._gifFrameTimeout); this._gifFrameTimeout = null; }
        }

        _scheduleResume() {
            if (this._resumeTimeout) { GLib.source_remove(this._resumeTimeout); this._resumeTimeout = null; }
            this._resumeTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
                this._resumeTimeout = null;
                if (!this._isDestroyed && this._isPlaying) this.startPositionUpdate();
                return GLib.SOURCE_REMOVE;
            });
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
                this._totalTimeLabel.text = this._formatTime(this._trackLength / 1_000_000);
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
            this._updateInterval = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
                if (this._isDestroyed) return GLib.SOURCE_REMOVE;
                if (!this._sliderDragging && this._isPlaying) this._updateSliderPosition();
                return GLib.SOURCE_CONTINUE;
            });
        }

        stopPositionUpdate() {
            if (this._updateInterval) { GLib.source_remove(this._updateInterval); this._updateInterval = null; }
        }

        onSeeked(position) {
            if (this._isDestroyed) return;
            this._currentPosition = position;
            if (!this._sliderDragging) { this._applyPosition(position); this._saveCacheForCurrentPlayer(); }
        }

        _updateSliderPosition() {
            if (this._isDestroyed || this._sliderDragging || !this._playerName || !this._trackLength) return;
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
            this._emitRatio(ratio);
            if (this._canvasArea?.visible) this._canvasArea.queue_repaint();
        }

        _syncGetProperty(busName, property) {
            if (!busName) return null;
            try {
                const res = Gio.DBus.session.call_sync(
                    busName, "/org/mpris/MediaPlayer2", "org.freedesktop.DBus.Properties",
                    "Get", new GLib.Variant("(ss)", ["org.mpris.MediaPlayer2.Player", property]),
                    null, Gio.DBusCallFlags.NONE, 50, null,
                );
                return res.recursiveUnpack()[0];
            } catch (_) { return null; }
        }

        _onDragMove() {
            if (!this._trackLength) return;
            const ratio = this._positionSlider.value;
            this._currentTimeLabel.text = this._formatTime((ratio * this._trackLength) / 1_000_000);
            this._emitRatio(ratio);
        }

        _emitRatio(ratio) {
            if (this._isDestroyed) return;
            try { this.emit("slider-ratio-changed", ratio); } catch (_) {}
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

        _formatTime(seconds) {
            if (!seconds || isNaN(seconds) || seconds < 0) return "0:00";
            seconds = Math.floor(seconds);
            const h = Math.floor(seconds / 3600);
            const m = Math.floor((seconds % 3600) / 60);
            const s = seconds % 60;
            if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
            return `${m}:${String(s).padStart(2, "0")}`;
        }

        get currentPosition() { return this._currentPosition; }
        get trackLength() { return this._trackLength; }
        set trackLength(v) { this._trackLength = v; }
        get sliderValue() { return this._positionSlider.value; }

        destroy() {
            this._isDestroyed = true;

            if (this._pointerGrab) { try { this._pointerGrab.dismiss(); } catch (_) {} this._pointerGrab = null; }

            this.stopPositionUpdate();
            this._stopGifFrames();
            this._stopAnim();

            if (this._resumeTimeout) { GLib.source_remove(this._resumeTimeout); this._resumeTimeout = null; }

            for (const [id, obj] of [
                [this._sliderChangedId, this._positionSlider],
                [this._allocationChangedId, this._sliderWrapper],
                [this._thumbUpdateId, this._positionSlider],
            ]) {
                if (id && obj) { try { obj.disconnect(id); } catch (_) {} }
            }
            this._sliderChangedId = 0;
            this._allocationChangedId = 0;
            this._thumbUpdateId = 0;

            if (this._settings) {
                for (const id of this._settingsChangedIds) { try { this._settings.disconnect(id); } catch (_) {} }
                this._settingsChangedIds = [];
            }

            if (this._themeEngine) { this._themeEngine.destroy(); this._themeEngine = null; }

            this._gifAnimation = null;
            this._gifFrameIter = null;
            this._currentThumbPixbuf = null;
            this._playerCache.clear();

            delete globalThis._themeGdk;

            super.destroy();
        }
    },
);