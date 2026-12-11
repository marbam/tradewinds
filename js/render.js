window.TW = window.TW || {};

(function (TW) {
    'use strict';

    // Draws the chart. The sea, land, grid and decorations go on a cached background canvas,
    // rebuilt only when the size changes; ports, routes and the ship are drawn over it every frame.
    const r = { hover: null, selected: null };
    TW.render = r;

    const C = {
        sea: '#9cc2c0', seaDeep: '#7fadb0', seaEdge: '#5f8f96',
        ripple: ['#b4d3cd', '#c4ddd5', '#d3e6dc'],
        land: '#e6d3a3', landShade: '#d8c08a', coast: '#6b4e2a',
        grid: 'rgba(60, 70, 80, 0.18)', ink: '#3b2a17', inkSoft: '#6b5536',
        route: '#8b2a1a', preview: '#24506b', pirate: 'rgba(150, 30, 20, 0.55)', storm: 'rgba(40, 50, 110, 0.45)',
    };
    const SERIF = 'Georgia, "Palatino Linotype", "Book Antiqua", serif';

    r.init = function (canvas) {
        r.canvas = canvas;
        r.ctx = canvas.getContext('2d');
        r.bg = document.createElement('canvas');
        r.resize();
    };

    r.resize = function () {
        const wrap = r.canvas.parentElement;
        const ww = wrap.clientWidth, wh = wrap.clientHeight;
        let w = ww, h = w / TW.ASPECT;
        if (h > wh) { h = wh; w = h * TW.ASPECT; }
        w = Math.floor(w); h = Math.floor(h);
        const dpr = window.devicePixelRatio || 1;
        r.w = w; r.h = h; r.dpr = dpr;
        r.canvas.style.width = w + 'px';
        r.canvas.style.height = h + 'px';
        r.canvas.width = Math.round(w * dpr);
        r.canvas.height = Math.round(h * dpr);
        r.bg.width = r.canvas.width;
        r.bg.height = r.canvas.height;
        drawBackground();
    };

    // Chart pixel position for a longitude/latitude.
    const X = (lon) => TW.fx(lon) * r.w;
    const Y = (lat) => TW.fy(lat) * r.h;
    r.X = X; r.Y = Y;
    // Pixels per degree of longitude, for scaling decorations.
    const S = () => r.w / (TW.VIEW.e - TW.VIEW.w);

    function landPath(ctx) {
        ctx.beginPath();
        for (const poly of TW.LAND) {
            for (const ring of poly) {
                for (let i = 0; i < ring.length; i += 2) {
                    const x = X(ring[i]), y = Y(ring[i + 1]);
                    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                }
                ctx.closePath();
            }
        }
    }

    function drawBackground() {
        const ctx = r.bg.getContext('2d');
        const { w, h } = r;
        ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);

        // Sea.
        const g = ctx.createRadialGradient(w * 0.5, h * 0.55, h * 0.1, w * 0.5, h * 0.5, w * 0.7);
        g.addColorStop(0, C.sea);
        g.addColorStop(1, C.seaDeep);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Graticule every 10 degrees.
        ctx.strokeStyle = C.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let lon = -20; lon <= 150; lon += 10) { ctx.moveTo(X(lon), 0); ctx.lineTo(X(lon), h); }
        for (let lat = -40; lat <= 50; lat += 10) { ctx.moveTo(0, Y(lat)); ctx.lineTo(w, Y(lat)); }
        ctx.stroke();
        // Equator and tropics.
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = 'rgba(120, 40, 30, 0.35)';
        ctx.beginPath();
        for (const lat of [0, 23.44, -23.44]) { ctx.moveTo(0, Y(lat)); ctx.lineTo(w, Y(lat)); }
        ctx.stroke();
        ctx.setLineDash([]);

        // Coast ripples: the land outline stroked wide in paler sea colours, like an old engraved chart.
        landPath(ctx);
        const k = Math.max(0.7, S() / 7);
        [[9, C.ripple[0]], [5.5, C.ripple[1]], [2.5, C.ripple[2]]].forEach(([lw, col]) => {
            ctx.lineWidth = lw * k;
            ctx.strokeStyle = col;
            ctx.lineJoin = 'round';
            ctx.stroke();
        });
        ctx.fillStyle = C.land;
        ctx.fill('evenodd');
        ctx.lineWidth = Math.max(0.8, k);
        ctx.strokeStyle = C.coast;
        ctx.stroke();

        // A light paper grain over everything.
        const grain = TW.makeRng(7);
        ctx.fillStyle = 'rgba(90, 60, 20, 0.05)';
        for (let i = 0; i < w * h / 90; i++) ctx.fillRect(grain() * w, grain() * h, 1.2, 1.2);

        // Sea and region names.
        const label = (text, lon, lat, size, color, spacing, italic) => {
            ctx.save();
            ctx.font = (italic ? 'italic ' : '') + Math.round(size * k) + 'px ' + SERIF;
            ctx.fillStyle = color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            if ('letterSpacing' in ctx) ctx.letterSpacing = (spacing * k) + 'px';
            ctx.fillText(text, X(lon), Y(lat));
            ctx.restore();
        };
        const sea = 'rgba(40, 70, 90, 0.55)', land = 'rgba(110, 80, 40, 0.5)';
        label('INDIAN OCEAN', 75, -18, 16, sea, 6, true);
        label('ATLANTIC', -16, -3, 13, sea, 4, true);
        label('OCEAN', -16, -5.5, 13, sea, 4, true);
        label('Arabian Sea', 62, 13, 11, sea, 2, true);
        label('Bay of Bengal', 89, 8, 11, sea, 2, true);
        label('South China Sea', 113.5, 12.6, 10, sea, 1, true);
        label('Java Sea', 111, -4.8, 9, sea, 1, true);
        label('PACIFIC', 140, 15, 13, sea, 4, true);
        label('AFRICA', 22, 6, 15, land, 6, false);
        label('ARABIA', 46, 22, 11, land, 4, false);
        label('PERSIA', 56, 32, 11, land, 4, false);
        label('HINDOSTAN', 78.5, 25.5, 11, land, 4, false);
        label('CHINA', 108, 31, 14, land, 6, false);
        label('NEW HOLLAND', 133, -24, 12, land, 4, false);
        label('EUROPE', 18, 49, 12, land, 5, false);
        label('MADAGASCAR', 46.8, -20, 7, land, 1, false);

        // Hazard areas.
        for (const z of TW.PIRATE_ZONES) zone(ctx, z, C.pirate, k);
        for (const z of TW.STORM_ZONES) zone(ctx, z, C.storm, k);

        compass(ctx, X(56), Y(-30), 46 * k);
        cartouche(ctx, k);

        // Frame.
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 3;
        ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
        ctx.lineWidth = 1;
        ctx.strokeRect(6.5, 6.5, w - 13, h - 13);
    }

    function zone(ctx, z, color, k) {
        const x = X(z.lon), y = Y(z.lat), rad = z.r * S();
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = color.replace(/[\d.]+\)$/, '0.06)');
        ctx.fill();
        ctx.setLineDash([]);
        ctx.font = 'italic ' + Math.round(9.5 * k) + 'px ' + SERIF;
        ctx.fillStyle = color.replace(/[\d.]+\)$/, '0.9)');
        ctx.textAlign = 'center';
        ctx.fillText(z.name, x, y - rad + 11 * k);
        ctx.restore();
    }

    function compass(ctx, x, y, size) {
        ctx.save();
        ctx.translate(x, y);
        ctx.strokeStyle = 'rgba(59, 42, 23, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.72, 0, Math.PI * 2);
        ctx.arc(0, 0, size * 0.66, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
            const long = i % 2 === 0;
            const len = long ? size : size * 0.55;
            ctx.save();
            ctx.rotate(i * Math.PI / 4);
            for (const side of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(0, -len);
                ctx.lineTo(side * size * (long ? 0.13 : 0.09), -size * 0.13);
                ctx.lineTo(0, 0);
                ctx.closePath();
                ctx.fillStyle = side < 0 ? 'rgba(59, 42, 23, 0.7)' : 'rgba(240, 228, 200, 0.85)';
                ctx.fill();
                ctx.stroke();
            }
            ctx.restore();
        }
        ctx.fillStyle = 'rgba(59, 42, 23, 0.8)';
        ctx.font = 'bold ' + Math.round(size * 0.3) + 'px ' + SERIF;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('N', 0, -size - 2);
        ctx.restore();
    }

    function cartouche(ctx, k) {
        const x = X(-11), y = Y(-24);
        const w = 150 * k, h = 62 * k;
        ctx.save();
        ctx.fillStyle = 'rgba(244, 233, 205, 0.9)';
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x - w / 2, y - h / 2, w, h, 8 * k) : ctx.rect(x - w / 2, y - h / 2, w, h);
        ctx.fill();
        ctx.stroke();
        ctx.strokeRect(x - w / 2 + 4, y - h / 2 + 4, w - 8, h - 8);
        ctx.fillStyle = C.ink;
        ctx.textAlign = 'center';
        ctx.font = 'italic ' + Math.round(11 * k) + 'px ' + SERIF;
        ctx.fillText('A New Chart of the', x, y - 12 * k);
        ctx.font = 'bold ' + Math.round(19 * k) + 'px ' + SERIF;
        ctx.fillText('TRADE WINDS', x, y + 8 * k);
        ctx.font = 'italic ' + Math.round(9 * k) + 'px ' + SERIF;
        ctx.fillText('from Albion to Japan', x, y + 22 * k);
        ctx.restore();
    }

    // ---- Per-frame layer ----

    function pathOf(ctx, pts) {
        ctx.beginPath();
        pts.forEach(([lon, lat], i) => (i ? ctx.lineTo(X(lon), Y(lat)) : ctx.moveTo(X(lon), Y(lat))));
    }

    r.draw = function (t) {
        const ctx = r.ctx;
        const game = TW.game, s = game.s;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(r.bg, 0, 0);
        ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
        const k = Math.max(0.75, S() / 7);
        const place = game.place();

        // Planned route to the selected port.
        if (r.selected && r.selected !== s.at && (!s.voyage || s.voyage.to !== r.selected)) {
            const route = r.previewRoute;
            if (route) {
                ctx.save();
                ctx.strokeStyle = C.preview;
                ctx.lineWidth = 1.6;
                ctx.setLineDash([2, 5]);
                ctx.lineCap = 'round';
                pathOf(ctx, route.points);
                ctx.stroke();
                ctx.restore();
            }
        }

        // Current voyage: the rest of the way, dashed.
        if (s.voyage) {
            const v = s.voyage;
            ctx.save();
            ctx.strokeStyle = C.route;
            ctx.lineWidth = 1.8;
            ctx.setLineDash([7, 5]);
            ctx.lineDashOffset = -t * 12;
            pathOf(ctx, [[place.lon, place.lat]].concat(v.points.slice(place.leg + 1)));
            ctx.stroke();
            ctx.restore();
        }

        // Ports.
        for (const p of TW.PORTS) {
            const x = X(p.lon), y = Y(p.lat);
            const here = s.at === p.id, sel = r.selected === p.id, hov = r.hover === p.id;
            const dest = s.voyage && s.voyage.to === p.id;
            if (sel || dest) {
                ctx.beginPath();
                ctx.arc(x, y, (9 + Math.sin(t * 4) * 1.5) * k, 0, Math.PI * 2);
                ctx.strokeStyle = dest ? C.route : C.preview;
                ctx.lineWidth = 2;
                ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(x, y, (hov ? 5.5 : 4.5) * k, 0, Math.PI * 2);
            ctx.fillStyle = here ? '#c23b22' : p.yard ? '#2f2416' : '#fdf6e3';
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = '#2f2416';
            ctx.stroke();
            if (p.yard) {
                ctx.beginPath();
                ctx.arc(x, y, 1.6 * k, 0, Math.PI * 2);
                ctx.fillStyle = here ? '#fdf6e3' : '#e6d3a3';
                ctx.fill();
            }

            ctx.font = (sel || hov || here ? 'bold ' : '') + Math.round(12 * k) + 'px ' + SERIF;
            const off = 8 * k;
            let lx = x, ly = y;
            ctx.textBaseline = 'middle';
            if (p.label === 'l') { ctx.textAlign = 'right'; lx -= off; }
            else if (p.label === 'r') { ctx.textAlign = 'left'; lx += off; }
            else if (p.label === 't') { ctx.textAlign = 'center'; ly -= off + 3; }
            else { ctx.textAlign = 'center'; ly += off + 4; }
            ctx.lineWidth = 3.5;
            ctx.strokeStyle = 'rgba(245, 236, 212, 0.9)';
            ctx.lineJoin = 'round';
            ctx.strokeText(p.name, lx, ly);
            ctx.fillStyle = C.ink;
            ctx.fillText(p.name, lx, ly);
        }

        // The ship.
        let heading = r.heading || 0;
        if (s.voyage && place.leg >= 0) {
            const a = s.voyage.points[place.leg], b = s.voyage.points[place.leg + 1];
            const want = Math.atan2(Y(b[1]) - Y(a[1]), X(b[0]) - X(a[0]));
            let diff = want - heading;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            heading += diff * 0.15;
        }
        r.heading = heading;
        const stormy = s.voyage && s.voyage.storm > 0;
        drawShip(ctx, X(place.lon), Y(place.lat), heading, k * 1.45, t, !!s.voyage, stormy);
    };

    function drawShip(ctx, x, y, heading, k, t, moving, stormy) {
        ctx.save();
        ctx.translate(x, y);
        // A pale halo so the ship stands out against land and sea alike.
        const halo = ctx.createRadialGradient(0, -3 * k, 0, 0, -3 * k, 17 * k);
        halo.addColorStop(0, 'rgba(255, 250, 235, 0.85)');
        halo.addColorStop(0.6, 'rgba(255, 250, 235, 0.35)');
        halo.addColorStop(1, 'rgba(255, 250, 235, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, -3 * k, 17 * k, 0, Math.PI * 2);
        ctx.fill();
        // Wake.
        if (moving && !stormy) {
            ctx.save();
            ctx.rotate(heading);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
            ctx.lineWidth = 1.2;
            for (const side of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(-6 * k, side * 2 * k);
                ctx.quadraticCurveTo(-14 * k, side * 4 * k, -22 * k, side * 7 * k);
                ctx.stroke();
            }
            ctx.restore();
        }
        if (stormy) {
            ctx.rotate(Math.sin(t * 9) * 0.25);
            ctx.strokeStyle = 'rgba(40, 50, 110, 0.6)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, 16 * k + Math.sin(t * 6) * 2, 0, Math.PI * 2);
            ctx.stroke();
        }
        const bob = moving ? Math.sin(t * 3) * 0.06 : 0;
        // Hull, seen from above, pointing along the heading.
        ctx.save();
        ctx.rotate(heading + bob);
        ctx.beginPath();
        ctx.moveTo(10 * k, 0);
        ctx.quadraticCurveTo(4 * k, -4.5 * k, -7 * k, -3.8 * k);
        ctx.lineTo(-8 * k, 3.8 * k);
        ctx.quadraticCurveTo(4 * k, 4.5 * k, 10 * k, 0);
        ctx.closePath();
        ctx.fillStyle = '#5a3517';
        ctx.fill();
        ctx.strokeStyle = '#2a170a';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        // Sails stay upright so the ship reads as a ship.
        ctx.fillStyle = '#fbf5e6';
        ctx.strokeStyle = '#2a170a';
        ctx.lineWidth = 0.8;
        for (const [sx, sw, sh] of [[-3, 4.5, 9], [3, 5.5, 11]]) {
            ctx.beginPath();
            ctx.moveTo(sx * k, -sh * k);
            ctx.quadraticCurveTo((sx + sw) * k, -sh * 0.55 * k, sx * k, -1 * k);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }
        ctx.fillStyle = '#c23b22';
        ctx.fillRect(3 * k, -14 * k, 4 * k, 2.5 * k);
        ctx.restore();
    }

    // Port under a canvas pixel, or null.
    r.portAt = function (px, py) {
        let best = null, bestD = (14 * Math.max(0.75, S() / 7)) ** 2;
        for (const p of TW.PORTS) {
            const d = (X(p.lon) - px) ** 2 + (Y(p.lat) - py) ** 2;
            if (d < bestD) { best = p.id; bestD = d; }
        }
        return best;
    };
})(window.TW);
