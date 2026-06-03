import Gdk from "gi://Gdk";
import GLib from "gi://GLib";
import { buildPreviewArea, roundedRectCr } from "../helpers/previewHelpers.js";
import { PREVIEW_W, PREVIEW_H, PREVIEW_MARGIN, THUMB_SIZE, TAU } from "../constants.js";

export function buildPreview(themeEngine, getUseNativeSlider, getCurrentColor, getUseSystemColor, cleanups, destroyedRef) {
    let previewRatio = 0.48;
    let previewOffset = 0;
    let previewGifPixbuf = null;

    const previewArea = buildPreviewArea(PREVIEW_W, PREVIEW_H);

    previewArea.set_draw_func((_widget, cr, W, H) => {
        if (getUseNativeSlider()) {
            const styleCtx = previewArea.get_style_context();
            const color = styleCtx.get_color();
            const fillColor = { r: 0.208, g: 0.518, b: 0.894 };

            if (!getUseSystemColor()) {
                const hex = getCurrentColor();
                try {
                    const rgba = new Gdk.RGBA();
                    if (rgba.parse(hex)) {
                        fillColor.r = rgba.red;
                        fillColor.g = rgba.green;
                        fillColor.b = rgba.blue;
                    }
                } catch (_) {}
            }

            const th = 4;
            const r = 2;
            const margin = PREVIEW_MARGIN;
            const trackW = W - margin * 2;
            const trackY = H / 2;
            const ty = trackY - th / 2;
            const fillEnd = margin + Math.max(0, Math.min(1, previewRatio)) * trackW;

            cr.save();
            cr.setSourceRGBA(color.red, color.green, color.blue, 0.15);
            roundedRectCr(cr, margin, ty, trackW, th, r);
            cr.fill();

            if (previewRatio > 0) {
                const fillW = Math.max(th, fillEnd - margin);
                cr.setSourceRGBA(fillColor.r, fillColor.g, fillColor.b, 1.0);
                roundedRectCr(cr, margin, ty, fillW, th, r);
                cr.fill();
            }

            const thumbR = 7;
            cr.setSourceRGBA(fillColor.r, fillColor.g, fillColor.b, 1.0);
            cr.arc(fillEnd, trackY, thumbR, 0, TAU);
            cr.fill();
            cr.setSourceRGBA(1, 1, 1, 0.4);
            cr.setLineWidth(1.5);
            cr.arc(fillEnd, trackY, thumbR - 0.75, 0, TAU);
            cr.stroke();
            cr.restore();
            return;
        }

        const theme = themeEngine.getActiveTheme();
        if (!theme) { cr.$dispose?.(); return; }

        const trackY = H / 2;
        const margin = PREVIEW_MARGIN;
        const trackW = W - margin * 2;
        const fillEnd = margin + Math.max(0, Math.min(1, previewRatio)) * trackW;

        const tctx = {
            cr, W, H,
            ratio: previewRatio,
            offset: previewOffset,
            isPlaying: true,
            trackY, margin, trackW, fillEnd, fillStart: margin,
        };
        try { theme.drawTrack(tctx); } catch (_) {}

        if (typeof theme.drawThumb === "function") {
            const size = THUMB_SIZE;
            const thumbX = margin + Math.max(0, Math.min(1, previewRatio)) * trackW;
            cr.save();
            cr.translate(thumbX - size / 2, trackY - size / 2);
            const tctx2 = {
                cr, size,
                ratio: previewRatio,
                offset: previewOffset,
                isPlaying: true,
                cx: size / 2, cy: size / 2, r: size / 2 - 1,
                pixbuf: previewGifPixbuf,
            };
            try { theme.drawThumb(tctx2); } catch (_) {}
            cr.restore();
        }
    });

    let previewAnimId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
        if (destroyedRef.value) return GLib.SOURCE_REMOVE;
        previewOffset = (previewOffset + 2) % 10000;
        previewArea.queue_draw();
        return GLib.SOURCE_CONTINUE;
    });
    cleanups.push(() => { if (previewAnimId) { GLib.source_remove(previewAnimId); previewAnimId = null; } });

    const setPreviewRatio = (v) => { previewRatio = v; };
    const setPreviewGifPixbuf = (pb) => { previewGifPixbuf = pb; };
    const getPreviewGifPixbuf = () => previewGifPixbuf;

    return { previewArea, setPreviewRatio, setPreviewGifPixbuf, getPreviewGifPixbuf };
}