import St from "gi://St";
import GObject from "gi://GObject";
import GLib from "gi://GLib";
import Gio from "gi://Gio";
import Clutter from "gi://Clutter";
import GdkPixbuf from "gi://GdkPixbuf";
import Gdk from "gi://Gdk";
import Cairo from "gi://cairo";
import * as Slider from "resource:///org/gnome/shell/ui/slider.js";

const THUMB_SIZE = 32;
const TRACK_STYLE_NONE = "none";
const TRACK_STYLE_ZENITSU = "zenitsu";
const TRACK_STYLE_SONIC = "sonic";
const TRACK_STYLE_NYANCAT = "nyancat";

function _gifIdFromPath(path) {
    if (!path) return TRACK_STYLE_NONE;
    const base = path.toLowerCase().replace(/\\/g, "/").split("/").pop();
    if (base.includes("zenitsu")) return TRACK_STYLE_ZENITSU;
    if (base.includes("sonic")) return TRACK_STYLE_SONIC;
    if (base.includes("cat") || base.includes("nyan")) return TRACK_STYLE_NYANCAT;
    return TRACK_STYLE_NONE;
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
            this._useSystemColor = false;
            this._settingsChangedIds = [];

            this._trackStyle = TRACK_STYLE_NONE;
            this._trackAnimOffset = 0;
            this._trackAnimTimeout = null;

            this._thumbDragging = false;
            this._thumbPressX = 0;
            this._thumbPressRatio = 0;
            this._pointerGrab = null;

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

            try { this._gifEnabled = this._settings.get_boolean("progress-gif-enabled"); } catch (_) { this._gifEnabled = false; }
            try { this._trackColor = this._settings.get_string("progress-bar-color"); } catch (_) { this._trackColor = null; }
            try { this._useSystemColor = this._settings.get_boolean("progress-bar-use-system-color"); } catch (_) { this._useSystemColor = false; }

            watch("progress-gif-path", () => {
                this._updateTrackStyle();
                this._loadGifThumb();
            });
            watch("progress-gif-enabled", () => {
                this._gifEnabled = this._settings.get_boolean("progress-gif-enabled");
                this._updateTrackStyle();
                this._loadGifThumb();
                this._applyBarColor();
                this._syncThumbVisibility();
            });
            watch("progress-bar-color", () => {
                this._trackColor = this._settings.get_string("progress-bar-color");
                this._applyBarColor();
            });
            watch("progress-bar-use-system-color", () => {
                this._useSystemColor = this._settings.get_boolean("progress-bar-use-system-color");
                this._applyBarColor();
            });

            this._updateTrackStyle();
        }

        _updateTrackStyle() {
            const wasStyle = this._trackStyle;

            if (!this._settings || !this._gifEnabled) {
                this._trackStyle = TRACK_STYLE_NONE;
            } else {
                let path = "";
                try { path = this._settings.get_string("progress-gif-path") || ""; } catch (_) {}
                this._trackStyle = _gifIdFromPath(path);
            }

            if (this._trackStyle !== wasStyle) {
                this._stopTrackAnim();
                if (this._trackStyle !== TRACK_STYLE_NONE) {
                    this._startTrackAnim();
                } else if (this._customTrackArea) {
                    this._customTrackArea.visible = false;
                    this._positionSlider.visible = true;
                }
                this._applyBarColor();
            }
        }

        _startTrackAnim() {
            if (!this._customTrackArea) return;
            this._customTrackArea.visible = true;
            this._positionSlider.visible = false;

            if (this._trackAnimTimeout) return;
            this._trackAnimTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
                if (this._isDestroyed) return GLib.SOURCE_REMOVE;
                this._trackAnimOffset = (this._trackAnimOffset + 2) % 80;
                if (this._customTrackArea && this._customTrackArea.visible)
                    this._customTrackArea.queue_repaint();
                return GLib.SOURCE_CONTINUE;
            });
        }

        _stopTrackAnim() {
            if (this._trackAnimTimeout) {
                GLib.source_remove(this._trackAnimTimeout);
                this._trackAnimTimeout = null;
            }
        }

        _buildUI() {
            this._sliderWrapper = new St.Widget({
                layout_manager: new Clutter.BinLayout(),
                x_expand: true,
                y_expand: false,
                style: "min-height: 40px;",
            });

            const sliderContainer = new St.BoxLayout({
                style: "margin: 0 8px;",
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
                if (this._resumeTimeout) { GLib.source_remove(this._resumeTimeout); this._resumeTimeout = null; }
                this._resumeTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
                    this._resumeTimeout = null;
                    if (!this._isDestroyed && this._isPlaying) this.startPositionUpdate();
                    return GLib.SOURCE_REMOVE;
                });
            });

            sliderContainer.add_child(this._positionSlider);

            this._customTrackArea = new St.DrawingArea({
                x_expand: true,
                y_expand: true,
                reactive: true,
                can_focus: false,
                visible: false,
                style: "margin: 0 8px;",
            });

            this._customTrackArea.connect("repaint", (area) => {
                this._drawCustomTrack(area);
            });

            this._customTrackArea.connect("button-press-event", (_actor, event) => {
                if (!this._canSeek || this._isDestroyed) return Clutter.EVENT_PROPAGATE;

                const [ax] = event.get_coords();
                const [wx] = this._customTrackArea.get_transformed_position();
                const alloc = this._customTrackArea.allocation;
                const w = alloc.get_width();
                const margin = 8;
                const trackW = w - margin * 2;
                const thumbX = wx + margin + this._positionSlider.value * trackW;
                const halfThumb = THUMB_SIZE / 2 + 4;

                if (Math.abs(ax - thumbX) <= halfThumb) {
                    this._thumbDragging = true;
                    this._thumbPressX = ax;
                    this._thumbPressRatio = this._positionSlider.value;
                    this._sliderDragging = true;
                    this.stopPositionUpdate();
                    this.emit("drag-begin");

                    this._pointerGrab = Clutter.grab_pointer(this._customTrackArea);

                    return Clutter.EVENT_STOP;
                }

                const rawRatio = (ax - wx - margin) / trackW;
                const ratio = Math.max(0, Math.min(1, rawRatio));
                this._sliderDragging = false;
                this._applyRatio(ratio);
                this.emit("seek", (ratio * this._trackLength) / 1_000_000);
                this._saveCacheForCurrentPlayer();
                return Clutter.EVENT_STOP;
            });

            this._customTrackArea.connect("motion-event", (_actor, event) => {
                if (!this._thumbDragging || this._isDestroyed) return Clutter.EVENT_PROPAGATE;

                const [ax] = event.get_coords();
                const [wx] = this._customTrackArea.get_transformed_position();
                const alloc = this._customTrackArea.allocation;
                const w = alloc.get_width();
                const margin = 8;
                const trackW = w - margin * 2;
                const delta = ax - this._thumbPressX;
                const ratio = Math.max(0, Math.min(1, this._thumbPressRatio + delta / trackW));

                this._applyRatio(ratio);
                this._currentTimeLabel.text = this._formatTime((ratio * this._trackLength) / 1_000_000);
                this._emitRatio(ratio);

                return Clutter.EVENT_STOP;
            });

            this._customTrackArea.connect("button-release-event", (_actor, _event) => {
                if (!this._thumbDragging) return Clutter.EVENT_PROPAGATE;

                if (this._pointerGrab) {
                    try { this._pointerGrab.dismiss(); } catch (_) {}
                    this._pointerGrab = null;
                }

                this._thumbDragging = false;
                this._sliderDragging = false;
                const pos = this._positionSlider.value * this._trackLength;
                this.emit("seek", pos / 1_000_000);
                this.emit("drag-end");
                this._saveCacheForCurrentPlayer();
                if (this._resumeTimeout) { GLib.source_remove(this._resumeTimeout); this._resumeTimeout = null; }
                this._resumeTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
                    this._resumeTimeout = null;
                    if (!this._isDestroyed && this._isPlaying) this.startPositionUpdate();
                    return GLib.SOURCE_REMOVE;
                });
                return Clutter.EVENT_STOP;
            });

            this._thumbOverlay = new St.Widget({
                width: THUMB_SIZE,
                height: THUMB_SIZE,
                reactive: false,
                can_focus: false,
                visible: false,
            });

            this._sliderWrapper.add_child(sliderContainer);
            this._sliderWrapper.add_child(this._customTrackArea);
            this._sliderWrapper.add_child(this._thumbOverlay);

            this._thumbUpdateId = this._positionSlider.connect("notify::value", () => this._repositionThumb());
            this._allocationChangedId = this._sliderWrapper.connect("notify::allocation", () => {
                this._repositionThumb();
                if (this._customTrackArea && this._customTrackArea.visible)
                    this._customTrackArea.queue_repaint();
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

            this._applyBarColor();
        }

        _applyRatio(ratio) {
            this._positionSlider.block_signal_handler(this._sliderChangedId);
            this._positionSlider.value = ratio;
            this._positionSlider.unblock_signal_handler(this._sliderChangedId);
            this._currentPosition = ratio * this._trackLength;
            this._currentTimeLabel.text = this._formatTime(this._currentPosition / 1_000_000);
            this._repositionThumb();
            this._emitRatio(ratio);
            if (this._customTrackArea && this._customTrackArea.visible)
                this._customTrackArea.queue_repaint();
        }

        _drawCustomTrack(area) {
            const cr = area.get_context();
            if (!cr) return;

            try {
                const alloc = area.allocation;
                const W = alloc.get_width();
                const H = alloc.get_height();
                const ratio = this._positionSlider.value;
                const margin = 8;
                const trackW = W - margin * 2;
                const trackY = H / 2;
                const fillEnd = margin + ratio * trackW;
                const offset = this._trackAnimOffset;

                if (this._trackStyle === TRACK_STYLE_ZENITSU) {
                    this._drawZenitsuTrack(cr, margin, trackY, trackW, W, fillEnd, offset, ratio);
                } else if (this._trackStyle === TRACK_STYLE_SONIC) {
                    this._drawSonicTrack(cr, margin, trackY, trackW, W, fillEnd, offset, ratio);
                } else if (this._trackStyle === TRACK_STYLE_NYANCAT) {
                    this._drawNyanTrack(cr, margin, trackY, trackW, W, fillEnd, offset, ratio);
                }

                if (this._gifEnabled && this._currentFramePixbuf) {
                    const thumbX = fillEnd;
                    const thumbY = trackY;
                    try {
                        const scaled = this._currentFramePixbuf.scale_simple(THUMB_SIZE, THUMB_SIZE, GdkPixbuf.InterpType.BILINEAR);
                        if (scaled) {
                            cr.save();
                            cr.arc(thumbX, thumbY, THUMB_SIZE / 2, 0, 2 * Math.PI);
                            cr.clip();
                            Gdk.cairo_set_source_pixbuf(cr, scaled, thumbX - THUMB_SIZE / 2, thumbY - THUMB_SIZE / 2);
                            cr.paint();
                            cr.restore();
                        }
                    } catch (_) {}
                }
            } catch (_e) {}

            cr.$dispose();
        }

        _drawZenitsuTrack(cr, margin, trackY, trackW, W, fillEnd, offset, ratio) {
            const t = offset * 0.08;
            const pulse = 0.5 + 0.5 * Math.sin(t * 3.1);
            const pulse2 = 0.5 + 0.5 * Math.sin(t * 5.3 + 1.2);

            cr.save();

            cr.setLineWidth(6);
            cr.setLineCap(Cairo.LineCap.ROUND);
            cr.setSourceRGBA(0.05, 0.04, 0.0, 0.7);
            cr.moveTo(margin, trackY);
            cr.lineTo(margin + trackW, trackY);
            cr.stroke();

            const stripeW = 12;
            const stripePhase = offset % (stripeW * 2);
            cr.save();
            cr.rectangle(margin, trackY - 4, trackW, 8);
            cr.clip();
            for (let sx = margin - stripePhase; sx < margin + trackW + stripeW; sx += stripeW * 2) {
                cr.setSourceRGBA(1.0, 0.82, 0.0, 0.07);
                cr.moveTo(sx, trackY - 4);
                cr.lineTo(sx + stripeW, trackY - 4);
                cr.lineTo(sx + stripeW - 4, trackY + 4);
                cr.lineTo(sx - 4, trackY + 4);
                cr.closePath();
                cr.fill();
            }
            cr.restore();

            if (ratio > 0.001) {
                cr.save();
                cr.rectangle(margin, 0, fillEnd - margin, W);
                cr.clip();

                const outerGlow = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
                outerGlow.addColorStopRGBA(0.0,  0.6,  0.45, 0.0,  0.0);
                outerGlow.addColorStopRGBA(0.15, 0.9,  0.7,  0.0,  0.5);
                outerGlow.addColorStopRGBA(0.5,  1.0,  0.82, 0.0,  0.8);
                outerGlow.addColorStopRGBA(0.85, 0.9,  0.55, 0.0,  0.9);
                outerGlow.addColorStopRGBA(1.0,  1.0,  0.9,  0.1,  1.0);
                cr.setSource(outerGlow);
                cr.setLineWidth(7 + pulse * 2);
                cr.moveTo(margin, trackY);
                cr.lineTo(fillEnd, trackY);
                cr.stroke();

                const coreGrad = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
                coreGrad.addColorStopRGBA(0.0,  1.0, 0.95, 0.6, 0.6);
                coreGrad.addColorStopRGBA(0.5,  1.0, 1.0,  0.9, 0.9);
                coreGrad.addColorStopRGBA(1.0,  1.0, 1.0,  1.0, 1.0);
                cr.setSource(coreGrad);
                cr.setLineWidth(2.5);
                cr.moveTo(margin, trackY);
                cr.lineTo(fillEnd, trackY);
                cr.stroke();

                const STRIPE2 = 14;
                const sPhase2 = offset % (STRIPE2 * 2);
                cr.setLineWidth(1);
                for (let sx = margin - sPhase2; sx < fillEnd + STRIPE2; sx += STRIPE2 * 2) {
                    const alpha = 0.18 + 0.10 * pulse;
                    cr.setSourceRGBA(0.05, 0.02, 0.0, alpha);
                    cr.moveTo(sx, trackY - 3);
                    cr.lineTo(sx + STRIPE2 * 0.6, trackY - 3);
                    cr.lineTo(sx + STRIPE2 * 0.6 - 3, trackY + 3);
                    cr.lineTo(sx - 3, trackY + 3);
                    cr.closePath();
                    cr.fill();
                }

                cr.restore();
            }

            const boltSeeds = [0, 1, 2];
            for (const seed of boltSeeds) {
                const boltPhase = (offset + seed * 23) % 60;
                if (boltPhase > 30) continue;
                const boltAlpha = boltPhase < 5 ? boltPhase / 5 : boltPhase < 20 ? 1.0 : (30 - boltPhase) / 10;
                if (boltAlpha <= 0) continue;

                const rng = (n) => Math.sin(seed * 17.3 + n * 5.7 + Math.floor(offset / 30) * 3.1) * 0.5 + 0.5;
                const bx = margin + rng(0) * (fillEnd - margin - 20) + 10;
                if (bx > fillEnd - 4 || bx < margin + 4) continue;

                const bh = 10 + rng(1) * 8;
                const bmid = trackY - bh * 0.3 + rng(2) * bh * 0.3;
                const boff = -3 + rng(3) * 6;

                cr.save();
                cr.setLineWidth(1.2 + pulse * 0.6);
                cr.setLineCap(Cairo.LineCap.ROUND);
                cr.setLineJoin(Cairo.LineJoin.ROUND);
                cr.setSourceRGBA(1.0, 1.0, 0.5, boltAlpha * 0.55);
                cr.moveTo(bx + 2, trackY - bh);
                cr.lineTo(bx + boff, bmid);
                cr.lineTo(bx + 3 + boff, bmid);
                cr.lineTo(bx + 1, trackY + bh * 0.7);
                cr.stroke();
                cr.setLineWidth(0.6);
                cr.setSourceRGBA(1.0, 1.0, 1.0, boltAlpha * 0.8);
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
                auraGrad.addColorStopRGBA(0.0,  1.0, 1.0,  0.8, 0.95);
                auraGrad.addColorStopRGBA(0.25, 1.0, 0.88, 0.0, 0.7 + pulse * 0.2);
                auraGrad.addColorStopRGBA(0.6,  1.0, 0.65, 0.0, 0.3);
                auraGrad.addColorStopRGBA(1.0,  1.0, 0.5,  0.0, 0.0);
                cr.setSource(auraGrad);
                cr.arc(fillEnd, trackY, auraR + 8, 0, 2 * Math.PI);
                cr.fill();

                const sparkCount = 6;
                for (let i = 0; i < sparkCount; i++) {
                    const sparkT = (offset * 0.12 + i * (Math.PI * 2 / sparkCount)) % (Math.PI * 2);
                    const sparkR = 6 + pulse2 * 8 + i * 1.5;
                    const sparkAngle = sparkT + i * 1.05;
                    const sx = fillEnd + Math.cos(sparkAngle) * sparkR;
                    const sy = trackY + Math.sin(sparkAngle) * sparkR * 0.5;
                    const sparkAlpha = 0.4 + 0.55 * Math.abs(Math.sin(sparkT + i));
                    const sparkLen = 2.5 + pulse * 2;
                    cr.save();
                    cr.setLineWidth(1.0);
                    cr.setLineCap(Cairo.LineCap.ROUND);
                    cr.setSourceRGBA(1.0, 0.95, 0.3, sparkAlpha);
                    cr.moveTo(sx, sy);
                    cr.lineTo(sx + Math.cos(sparkAngle + 0.5) * sparkLen, sy + Math.sin(sparkAngle + 0.5) * sparkLen * 0.5);
                    cr.stroke();
                    cr.restore();
                }

                const headBolt = new Cairo.LinearGradient(fillEnd - 6, 0, fillEnd + 6, 0);
                headBolt.addColorStopRGBA(0.0, 1.0, 0.9, 0.0, 0.0);
                headBolt.addColorStopRGBA(0.5, 1.0, 1.0, 0.6, 0.9 + pulse * 0.1);
                headBolt.addColorStopRGBA(1.0, 1.0, 0.9, 0.0, 0.0);
                cr.setSource(headBolt);
                cr.setLineWidth(1.5);
                cr.setLineCap(Cairo.LineCap.ROUND);
                cr.setLineJoin(Cairo.LineJoin.ROUND);
                const hbH = 9 + pulse * 3;
                cr.moveTo(fillEnd + 2, trackY - hbH);
                cr.lineTo(fillEnd - 1, trackY - 1);
                cr.lineTo(fillEnd + 3, trackY - 1);
                cr.lineTo(fillEnd + 1, trackY + hbH);
                cr.stroke();
            }

            cr.restore();
        }

        _drawSonicTrack(cr, margin, trackY, trackW, W, fillEnd, offset, ratio) {
            const DASH_LEN = 18;
            const GAP = 10;
            const TOTAL = DASH_LEN + GAP;

            cr.save();
            cr.setLineWidth(4);
            cr.setLineCap(Cairo.LineCap.ROUND);

            cr.setSourceRGBA(0.15, 0.15, 0.15, 0.3);
            cr.moveTo(margin, trackY);
            cr.lineTo(margin + trackW, trackY);
            cr.stroke();

            cr.newPath();
            cr.rectangle(margin, 0, fillEnd - margin, W);
            cr.clip();

            const speedGrad = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
            speedGrad.addColorStopRGBA(0.0, 0.0, 0.3, 1.0, 1.0);
            speedGrad.addColorStopRGBA(0.5, 0.15, 0.55, 1.0, 1.0);
            speedGrad.addColorStopRGBA(1.0, 0.8, 0.9, 1.0, 1.0);
            cr.setSource(speedGrad);
            cr.setLineWidth(4);
            cr.moveTo(margin, trackY);
            cr.lineTo(fillEnd, trackY);
            cr.stroke();
            cr.restore();

            cr.save();
            const numLines = 6;
            const phase = offset % TOTAL;
            for (let i = 0; i < numLines; i++) {
                const baseX = fillEnd - 10 - i * 12 - phase * 0.5;
                if (baseX < margin || baseX > fillEnd) continue;
                const alpha = (1.0 - i / numLines) * 0.7;
                const thickness = Math.max(1, 3 - i * 0.4);
                const spread = i * 2.5;
                cr.setSourceRGBA(0.6, 0.8, 1.0, alpha);
                cr.setLineWidth(thickness);
                cr.moveTo(baseX - DASH_LEN * 0.6, trackY - spread * 0.5);
                cr.lineTo(baseX, trackY - spread * 0.5);
                cr.stroke();
                if (i > 0) {
                    cr.moveTo(baseX - DASH_LEN * 0.4, trackY + spread * 0.5);
                    cr.lineTo(baseX, trackY + spread * 0.5);
                    cr.stroke();
                }
            }
            cr.restore();
        }

        _drawNyanTrack(cr, margin, trackY, trackW, W, fillEnd, offset, ratio) {
            const RAINBOW = [
                [1.0, 0.0, 0.0],
                [1.0, 0.5, 0.0],
                [1.0, 1.0, 0.0],
                [0.0, 0.85, 0.0],
                [0.0, 0.45, 1.0],
                [0.55, 0.0, 0.85],
            ];
            const NUM = RAINBOW.length;
            const BAND_H = 3;
            const totalH = NUM * BAND_H;
            const startY = trackY - totalH / 2;

            cr.save();
            cr.setLineWidth(BAND_H);
            cr.setLineCap(Cairo.LineCap.BUTT);

            for (let i = 0; i < NUM; i++) {
                const [r, g, b] = RAINBOW[i];
                const y = startY + i * BAND_H + BAND_H / 2;

                cr.setSourceRGBA(r * 0.2, g * 0.2, b * 0.2, 0.2);
                cr.moveTo(margin, y);
                cr.lineTo(margin + trackW, y);
                cr.stroke();

                cr.newPath();
                cr.rectangle(margin, startY, fillEnd - margin, totalH);
                cr.clip();

                const WAVE_AMP = 0.6;
                const WAVE_LEN = 40;
                cr.setSourceRGBA(r, g, b, 0.95);
                cr.moveTo(margin, y);
                const steps = Math.ceil(fillEnd - margin);
                for (let px = 0; px <= steps; px++) {
                    const wx = margin + px;
                    const wy = y + Math.sin((px + offset * 1.5 + i * 7) / WAVE_LEN * Math.PI * 2) * WAVE_AMP;
                    if (px === 0) cr.moveTo(wx, wy);
                    else cr.lineTo(wx, wy);
                }
                cr.stroke();
                cr.resetClip();
            }

            const STAR_PHASE = offset * 0.1;
            const starPositions = [0.15, 0.35, 0.55, 0.7, 0.85];
            for (const sp of starPositions) {
                const sx = margin + sp * trackW;
                if (sx > fillEnd) continue;
                const sy = trackY + Math.sin(STAR_PHASE + sp * 6) * 8;
                const starAlpha = 0.4 + 0.4 * Math.abs(Math.sin(STAR_PHASE + sp * 3));
                cr.setSourceRGBA(1, 1, 1, starAlpha);
                cr.arc(sx, sy, 1.2, 0, 2 * Math.PI);
                cr.fill();
            }

            cr.restore();
        }

        _applyBarColor() {
            if (!this._positionSlider) return;

            const useCustomTrack = this._trackStyle !== TRACK_STYLE_NONE;

            if (useCustomTrack) {
                this._positionSlider.style = "-slider-handle-radius: 0px; opacity: 0;";
                return;
            }

            if (this._useSystemColor) {
                this._positionSlider.style = this._gifEnabled ? "-slider-handle-radius: 0px;" : null;
                return;
            }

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
                try { gifPath = this._settings.get_string("progress-gif-path"); } catch (_) {}
            }

            if (!gifPath || gifPath === "") {
                this._syncThumbVisibility();
                return;
            }

            try {
                const file = Gio.File.new_for_path(gifPath);
                const stream = file.read(null);
                if (!stream) { this._syncThumbVisibility(); return; }

                GdkPixbuf.PixbufAnimation.new_from_stream_async(stream, null, (source, res) => {
                    if (this._isDestroyed) return;
                    try {
                        const anim = GdkPixbuf.PixbufAnimation.new_from_stream_finish(res);
                        if (!anim) { this._syncThumbVisibility(); return; }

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
                        try { this._gifFrameIter = anim.get_iter(null); } catch (_) { this._gifFrameIter = null; }
                        if (this._gifFrameIter) this._advanceGifFrame();
                        this._syncThumbVisibility();
                    } catch (_e) {
                        this._tryLoadGifSync(gifPath);
                    }
                });
            } catch (_e) {
                this._tryLoadGifSync(gifPath);
            }
        }

        _tryLoadGifSync(gifPath) {
            if (this._isDestroyed) return;
            try {
                const anim = GdkPixbuf.PixbufAnimation.new_from_file(gifPath);
                if (!anim) { this._syncThumbVisibility(); return; }

                if (anim.is_static_image()) {
                    const pixbuf = anim.get_static_image();
                    if (pixbuf) { this._currentFramePixbuf = pixbuf; this._applyPixbufToThumb(pixbuf); }
                    this._syncThumbVisibility();
                    return;
                }

                this._gifAnimation = anim;
                try { this._gifFrameIter = anim.get_iter(null); } catch (_) { this._gifFrameIter = null; }
                if (this._gifFrameIter) this._advanceGifFrame();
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
                const style = this._trackStyle;
                if (style !== TRACK_STYLE_NONE) {
                    if (this._customTrackArea && this._customTrackArea.visible)
                        this._customTrackArea.queue_repaint();
                } else {
                    this._applyPixbufToThumb(pixbuf);
                }
            }

            const delay = Math.max(20, this._gifFrameIter.get_delay_time() > 0 ? this._gifFrameIter.get_delay_time() : 80);
            this._gifFrameTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
                if (this._isDestroyed || !this._gifFrameIter) return GLib.SOURCE_REMOVE;
                try { this._gifFrameIter.advance(null); } catch (_) {}
                this._advanceGifFrame();
                return GLib.SOURCE_REMOVE;
            });
        }

        _applyPixbufToThumb(pixbuf) {
            if (!pixbuf || this._isDestroyed) return;
            if (this._trackStyle !== TRACK_STYLE_NONE) return;

            try {
                const scaled = pixbuf.scale_simple(THUMB_SIZE, THUMB_SIZE, GdkPixbuf.InterpType.BILINEAR);
                if (!scaled) return;
                this._currentFramePixbuf = scaled;

                if (!this._thumbActor) {
                    this._thumbActor = new St.DrawingArea({
                        width: THUMB_SIZE,
                        height: THUMB_SIZE,
                        reactive: false,
                        can_focus: false,
                    });
                    this._repaintId = this._thumbActor.connect("repaint", (area) => {
                        const cr = area.get_context();
                        if (!cr) return;
                        try {
                            const pb = this._currentFramePixbuf;
                            if (pb) {
                                cr.arc(THUMB_SIZE / 2, THUMB_SIZE / 2, THUMB_SIZE / 2, 0, 2 * Math.PI);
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

            if (this._trackStyle !== TRACK_STYLE_NONE) {
                this._thumbOverlay.visible = false;
                if (this._customTrackArea) {
                    this._customTrackArea.visible = true;
                    this._positionSlider.visible = false;
                }
                return;
            }

            const show = this._gifEnabled && (this._gifAnimation !== null || this._currentFramePixbuf !== null);
            this._thumbOverlay.visible = show;
            if (this._customTrackArea) {
                this._customTrackArea.visible = false;
                this._positionSlider.visible = true;
            }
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

        get currentPosition() { return this._currentPosition; }
        get trackLength() { return this._trackLength; }
        set trackLength(v) { this._trackLength = v; }
        get sliderValue() { return this._positionSlider.value; }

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

        _syncGetProperty(busName, property) {
            if (!busName) return null;
            try {
                const res = Gio.DBus.session.call_sync(
                    busName, "/org/mpris/MediaPlayer2", "org.freedesktop.DBus.Properties",
                    "Get", new GLib.Variant("(ss)", ["org.mpris.MediaPlayer2.Player", property]),
                    null, Gio.DBusCallFlags.NONE, 50, null,
                );
                return res.recursiveUnpack()[0];
            } catch (_e) { return null; }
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
            this._repositionThumb();
            this._emitRatio(ratio);

            if (this._customTrackArea && this._customTrackArea.visible)
                this._customTrackArea.queue_repaint();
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

        destroy() {
            this._isDestroyed = true;

            if (this._pointerGrab) {
                try { this._pointerGrab.dismiss(); } catch (_) {}
                this._pointerGrab = null;
            }

            this.stopPositionUpdate();
            this._stopGifFrames();
            this._stopTrackAnim();

            if (this._resumeTimeout) { GLib.source_remove(this._resumeTimeout); this._resumeTimeout = null; }
            if (this._repaintId && this._thumbActor) {
                try { this._thumbActor.disconnect(this._repaintId); } catch (_) {}
                this._repaintId = 0;
            }
            if (this._sliderChangedId) {
                try { this._positionSlider.disconnect(this._sliderChangedId); } catch (_) {}
                this._sliderChangedId = 0;
            }
            if (this._allocationChangedId) {
                try { this._sliderWrapper.disconnect(this._allocationChangedId); } catch (_) {}
                this._allocationChangedId = 0;
            }
            if (this._thumbUpdateId) {
                try { this._positionSlider.disconnect(this._thumbUpdateId); } catch (_) {}
                this._thumbUpdateId = 0;
            }

            if (this._settings) {
                for (const id of this._settingsChangedIds) {
                    try { this._settings.disconnect(id); } catch (_) {}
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