const _sin = Math.sin;
const _cos = Math.cos;
const _PI = Math.PI;
const _TAU = _PI * 2;

function _roundedRect(cr, x, y, w, h, r) {
    cr.newPath();
    cr.arc(x + r,     y + r,     r, _PI,         3 * _PI / 2);
    cr.arc(x + w - r, y + r,     r, 3 * _PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0,            _PI / 2);
    cr.arc(x + r,     y + h - r, r, _PI / 2,     _PI);
    cr.closePath();
}

const theme = {
    id: "zenitsu",
    label: "Zenitsu Thunder",
    author: "Advanced Media Controller",
    version: "1.0",

    drawTrack(ctx) {
        const { cr, margin, trackY, trackW, fillEnd, offset, ratio } = ctx;
        const pulse = _sin(offset * 0.18) * 0.5 + 0.5;
        const pulse2 = _sin(offset * 0.11 + 1.2) * 0.5 + 0.5;
        const th = 4 + pulse * 2;
        const r = th / 2;
        const ty = trackY - th / 2;

        cr.save();
        cr.setSourceRGBA(0.05, 0.04, 0.0, 0.7);
        _roundedRect(cr, margin, ty, trackW, th, r);
        cr.fill();

        if (ratio > 0) {
            const fillW = Math.max(th, fillEnd - margin);

            const outerGlow = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
            outerGlow.addColorStopRGBA(0.0,  0.6, 0.45, 0.0, 0.0);
            outerGlow.addColorStopRGBA(0.15, 0.9, 0.7,  0.0, 0.5);
            outerGlow.addColorStopRGBA(0.5,  1.0, 0.82, 0.0, 0.8);
            outerGlow.addColorStopRGBA(0.85, 0.9, 0.55, 0.0, 0.9);
            outerGlow.addColorStopRGBA(1.0,  1.0, 0.9,  0.1, 1.0);
            cr.setSource(outerGlow);
            _roundedRect(cr, margin, ty, fillW, th, r);
            cr.fill();

            const coreGrad = new Cairo.LinearGradient(margin, 0, fillEnd, 0);
            coreGrad.addColorStopRGBA(0.0, 1.0, 0.95, 0.6, 0.6);
            coreGrad.addColorStopRGBA(0.5, 1.0, 1.0,  0.9, 0.9);
            coreGrad.addColorStopRGBA(1.0, 1.0, 1.0,  1.0, 1.0);
            cr.setSource(coreGrad);
            _roundedRect(cr, margin, ty + th * 0.3, fillW, th * 0.4, th * 0.2);
            cr.fill();

            const STRIPE = 14;
            const sPhase = offset % (STRIPE * 2);
            cr.save();
            _roundedRect(cr, margin, ty, fillW, th, r);
            cr.clip();
            for (let sx = margin - sPhase; sx < fillEnd + STRIPE; sx += STRIPE * 2) {
                cr.setSourceRGBA(0.05, 0.02, 0.0, 0.18 + 0.1 * pulse);
                cr.moveTo(sx,        ty);
                cr.lineTo(sx + STRIPE * 0.6,     ty);
                cr.lineTo(sx + STRIPE * 0.6 - 3, ty + th);
                cr.lineTo(sx - 3,    ty + th);
                cr.closePath();
                cr.fill();
            }
            cr.restore();

            for (const seed of [0, 1, 2]) {
                const boltPhase = (offset + seed * 23) % 60;
                if (boltPhase > 30) continue;
                const ba = boltPhase < 5 ? boltPhase / 5 : boltPhase < 20 ? 1.0 : (30 - boltPhase) / 10;
                if (ba <= 0) continue;
                const rng = (n) => _sin(seed * 17.3 + n * 5.7 + Math.floor(offset / 30) * 3.1) * 0.5 + 0.5;
                const bx = margin + rng(0) * (fillEnd - margin - 20) + 10;
                if (bx > fillEnd - 4 || bx < margin + 4) continue;
                const bh = 10 + rng(1) * 8;
                const bmid = trackY - bh * 0.3 + rng(2) * bh * 0.3;
                const boff = -3 + rng(3) * 6;
                cr.save();
                cr.setLineWidth(1.2 + pulse * 0.6);
                cr.setLineCap(Cairo.LineCap.ROUND);
                cr.setLineJoin(Cairo.LineJoin.ROUND);
                cr.setSourceRGBA(1.0, 1.0, 0.5, ba * 0.55);
                cr.moveTo(bx + 2, trackY - bh);
                cr.lineTo(bx + boff, bmid);
                cr.lineTo(bx + 3 + boff, bmid);
                cr.lineTo(bx + 1, trackY + bh * 0.7);
                cr.stroke();
                cr.setLineWidth(0.6);
                cr.setSourceRGBA(1.0, 1.0, 1.0, ba * 0.8);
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
                cr.arc(fillEnd, trackY, auraR + 8, 0, _TAU);
                cr.fill();

                for (let i = 0; i < 6; i++) {
                    const st = (offset * 0.12 + i * (_PI * 2 / 6)) % _TAU;
                    const sparkR = 6 + pulse2 * 8 + i * 1.5;
                    const sparkAngle = st + i * 1.05;
                    const sx2 = fillEnd + _cos(sparkAngle) * sparkR;
                    const sy2 = trackY  + _sin(sparkAngle) * sparkR * 0.5;
                    cr.save();
                    cr.setLineWidth(1.0);
                    cr.setLineCap(Cairo.LineCap.ROUND);
                    cr.setSourceRGBA(1.0, 0.95, 0.3, 0.4 + 0.55 * Math.abs(_sin(st + i)));
                    cr.moveTo(sx2, sy2);
                    cr.lineTo(
                        sx2 + _cos(sparkAngle + 0.5) * (2.5 + pulse * 2),
                        sy2 + _sin(sparkAngle + 0.5) * (2.5 + pulse * 2) * 0.5
                    );
                    cr.stroke();
                    cr.restore();
                }
            }
        }
        cr.restore();
    },

    drawThumb(ctx) {
        const { cr, cx, cy, r, offset, pixbuf } = ctx;
        if (pixbuf) {
            try {
                const { Gdk } = globalThis._themeGdk ?? {};
                if (Gdk) {
                    cr.save();
                    cr.arc(cx, cy, r, 0, _TAU);
                    cr.clip();
                    Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0);
                    cr.paint();
                    cr.restore();
                    return;
                }
            } catch (_) {}
        }
        const pulse = _sin(offset * 0.18) * 0.5 + 0.5;
        cr.save();
        const glowR = new Cairo.RadialGradient(cx, cy, r * 0.3, cx, cy, r + 6 + pulse * 4);
        glowR.addColorStopRGBA(0,   1.0, 0.95, 0.3, 0.9);
        glowR.addColorStopRGBA(0.5, 1.0, 0.75, 0.0, 0.5);
        glowR.addColorStopRGBA(1,   1.0, 0.6,  0.0, 0.0);
        cr.setSource(glowR);
        cr.arc(cx, cy, r + 6 + pulse * 4, 0, _TAU);
        cr.fill();
        const bg = new Cairo.RadialGradient(cx - r * 0.25, cy - r * 0.25, 0, cx, cy, r);
        bg.addColorStopRGBA(0,   1.0, 0.98, 0.6, 1);
        bg.addColorStopRGBA(0.6, 1.0, 0.82, 0.0, 1);
        bg.addColorStopRGBA(1,   0.8, 0.55, 0.0, 1);
        cr.setSource(bg);
        cr.arc(cx, cy, r, 0, _TAU);
        cr.fill();
        cr.setSourceRGBA(1, 1, 0.6, 0.5);
        cr.setLineWidth(1.5);
        cr.arc(cx, cy, r - 0.75, 0, _TAU);
        cr.stroke();
        const boltH = r * 0.65;
        cr.setSourceRGBA(0.05, 0.02, 0.0, 0.7);
        cr.setLineWidth(2);
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setLineJoin(Cairo.LineJoin.ROUND);
        cr.moveTo(cx + 2, cy - boltH);
        cr.lineTo(cx - 2, cy - 1);
        cr.lineTo(cx + 3, cy - 1);
        cr.lineTo(cx + 1, cy + boltH);
        cr.stroke();
        cr.setSourceRGBA(1, 1, 0.9, 0.9);
        cr.setLineWidth(1.2);
        cr.moveTo(cx + 2, cy - boltH);
        cr.lineTo(cx - 2, cy - 1);
        cr.lineTo(cx + 3, cy - 1);
        cr.lineTo(cx + 1, cy + boltH);
        cr.stroke();
        cr.restore();
    },
};