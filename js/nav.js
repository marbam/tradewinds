window.TW = window.TW || {};

(function (TW) {
    'use strict';

    // A grid of sea cells over the chart (a quarter of a degree of longitude wide), built once by
    // drawing the land onto a small canvas. Routes are shortest sea paths through it, kept a little
    // off the coast, then straightened.
    const STEP = 0.25;
    const nav = {};
    TW.nav = nav;

    const LAND = 0, SEA = 1;

    nav.build = function () {
        const V = TW.VIEW;
        const cols = Math.round((V.e - V.w) / STEP);
        const rows = Math.round(cols / TW.ASPECT);
        nav.cols = cols;
        nav.rows = rows;

        const cv = document.createElement('canvas');
        cv.width = cols;
        cv.height = rows;
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#000';
        ctx.beginPath();
        for (const poly of TW.LAND) {
            for (const ring of poly) {
                for (let i = 0; i < ring.length; i += 2) {
                    const x = TW.fx(ring[i]) * cols, y = TW.fy(ring[i + 1]) * rows;
                    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                }
                ctx.closePath();
            }
        }
        ctx.fill('evenodd');
        // Keep the narrow straits open.
        ctx.globalCompositeOperation = 'destination-out';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        for (const line of TW.CHANNELS) {
            ctx.beginPath();
            line.forEach(([lon, lat], i) => {
                const x = TW.fx(lon) * cols, y = TW.fy(lat) * rows;
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            });
            ctx.stroke();
        }
        const px = ctx.getImageData(0, 0, cols, rows).data;

        const n = cols * rows;
        const raw = new Uint8Array(n);
        for (let i = 0; i < n; i++) raw[i] = px[i * 4 + 3] > 110 ? LAND : SEA;

        // Only sea joined to the open ocean counts (lakes and inland seas don't).
        const cell = new Uint8Array(n);
        const queue = new Int32Array(n);
        let head = 0, tail = 0;
        const seed = nav.index(70, -20);
        cell[seed] = SEA;
        queue[tail++] = seed;
        while (head < tail) {
            const i = queue[head++];
            const c = i % cols, r = (i / cols) | 0;
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    const cc = c + dc, rr = r + dr;
                    if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
                    const j = rr * cols + cc;
                    if (raw[j] === SEA && cell[j] === LAND) { cell[j] = SEA; queue[tail++] = j; }
                }
            }
        }
        nav.cell = cell;

        // Distance to the nearest land in cells (capped at 3), to keep routes off the coast.
        const coast = new Uint8Array(n).fill(9);
        head = tail = 0;
        for (let i = 0; i < n; i++) if (!cell[i]) { coast[i] = 0; queue[tail++] = i; }
        while (head < tail) {
            const i = queue[head++];
            if (coast[i] >= 3) continue;
            const c = i % cols, r = (i / cols) | 0;
            for (let k = 0; k < 4; k++) {
                const cc = c + (k === 0 ? 1 : k === 1 ? -1 : 0), rr = r + (k === 2 ? 1 : k === 3 ? -1 : 0);
                if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
                const j = rr * cols + cc;
                if (coast[j] > coast[i] + 1) { coast[j] = coast[i] + 1; queue[tail++] = j; }
            }
        }
        nav.coast = coast;

        // Real size of a cell side in nautical miles, by row (Mercator cells are square on the globe).
        nav.side = new Float32Array(rows);
        for (let r = 0; r < rows; r++) nav.side[r] = STEP * 60 * Math.cos(nav.latOf(r) * Math.PI / 180);

        // Each port's harbour cell: the nearest open sea.
        nav.portCell = {};
        for (const p of TW.PORTS) nav.portCell[p.id] = nav.nearestSea(p.lon, p.lat);
        nav.cache = {};
    };

    nav.index = (lon, lat) => {
        const c = TW.clamp(Math.floor(TW.fx(lon) * nav.cols), 0, nav.cols - 1);
        const r = TW.clamp(Math.floor(TW.fy(lat) * nav.rows), 0, nav.rows - 1);
        return r * nav.cols + c;
    };
    nav.lonOf = (c) => TW.lonAt((c + 0.5) / nav.cols);
    nav.latOf = (r) => TW.latAt((r + 0.5) / nav.rows);
    nav.isSea = (lon, lat) => nav.cell[nav.index(lon, lat)] === SEA;

    nav.nearestSea = function (lon, lat) {
        const start = nav.index(lon, lat);
        const c0 = start % nav.cols, r0 = (start / nav.cols) | 0;
        for (let rad = 0; rad < 40; rad++) {
            let best = -1, bestD = Infinity;
            for (let dr = -rad; dr <= rad; dr++) {
                for (let dc = -rad; dc <= rad; dc++) {
                    if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
                    const c = c0 + dc, r = r0 + dr;
                    if (c < 0 || r < 0 || c >= nav.cols || r >= nav.rows) continue;
                    const i = r * nav.cols + c;
                    const d = dr * dr + dc * dc;
                    if (nav.cell[i] === SEA && d < bestD) { best = i; bestD = d; }
                }
            }
            if (best >= 0) return best;
        }
        return start;
    };

    // Dijkstra from one cell to every cell. Returns the predecessor array.
    function search(start) {
        const { cols, rows, cell, coast, side } = nav;
        const n = cols * rows;
        const dist = new Float64Array(n).fill(Infinity);
        const prev = new Int32Array(n).fill(-1);
        if (!nav.heapI || nav.heapI.length < n * 8) {
            nav.heapI = new Int32Array(n * 8);
            nav.heapD = new Float64Array(n * 8);
        }
        const heapI = nav.heapI, heapD = nav.heapD;
        let size = 0;
        const push = (i, d) => {
            let k = size++;
            while (k > 0) {
                const p = (k - 1) >> 1;
                if (heapD[p] <= d) break;
                heapI[k] = heapI[p]; heapD[k] = heapD[p]; k = p;
            }
            heapI[k] = i; heapD[k] = d;
        };
        const pop = () => {
            const top = heapI[0];
            const lastI = heapI[--size], lastD = heapD[size];
            let k = 0;
            for (;;) {
                let c = 2 * k + 1;
                if (c >= size) break;
                if (c + 1 < size && heapD[c + 1] < heapD[c]) c++;
                if (heapD[c] >= lastD) break;
                heapI[k] = heapI[c]; heapD[k] = heapD[c]; k = c;
            }
            heapI[k] = lastI; heapD[k] = lastD;
            return top;
        };
        const penalty = [3, 1.6, 1.15, 1, 1, 1, 1, 1, 1, 1];
        dist[start] = 0;
        push(start, 0);
        while (size > 0) {
            const d0 = heapD[0];
            const i = pop();
            if (d0 > dist[i]) continue;
            const c = i % cols, r = (i / cols) | 0;
            for (let dr = -1; dr <= 1; dr++) {
                const rr = r + dr;
                if (rr < 0 || rr >= rows) continue;
                for (let dc = -1; dc <= 1; dc++) {
                    if (!dr && !dc) continue;
                    const cc = c + dc;
                    if (cc < 0 || cc >= cols) continue;
                    const j = rr * cols + cc;
                    if (!cell[j]) continue;
                    // No cutting diagonally between two land cells.
                    if (dr && dc && (!cell[r * cols + cc] || !cell[rr * cols + c])) continue;
                    const step = (dr && dc ? 1.4142 : 1) * (side[r] + side[rr]) / 2 * penalty[coast[j]];
                    const nd = d0 + step;
                    if (nd < dist[j]) { dist[j] = nd; prev[j] = i; push(j, nd); }
                }
            }
        }
        return prev;
    }

    // Can a ship sail straight between two cells without touching land or scraping the coast?
    function clear(a, b, minCoast) {
        const cols = nav.cols;
        let x0 = a % cols, y0 = (a / cols) | 0;
        const x1 = b % cols, y1 = (b / cols) | 0;
        // Walk every cell the line between the two cell centres touches (Amanatides & Woo).
        const ok = (x, y) => { const i = y * cols + x; return nav.cell[i] && nav.coast[i] >= minCoast; };
        const dx = x1 - x0, dy = y1 - y0;
        const sx = Math.sign(dx), sy = Math.sign(dy);
        const tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity;
        let tx = dx ? tdx / 2 : Infinity, ty = dy ? tdy / 2 : Infinity; // centres are half a cell from each edge
        let x = x0, y = y0;
        if (!ok(x, y)) return false;
        while (x !== x1 || y !== y1) {
            if (Math.abs(tx - ty) < 1e-9) {
                // Passing exactly through a corner: both neighbours must be clear too.
                if (!ok(x + sx, y) || !ok(x, y + sy)) return false;
                x += sx; y += sy; tx += tdx; ty += tdy;
            } else if (tx < ty) { x += sx; tx += tdx; }
            else { y += sy; ty += tdy; }
            if (!ok(x, y)) return false;
        }
        return true;
    }

    function cellPoint(i) {
        return [nav.lonOf(i % nav.cols), nav.latOf((i / nav.cols) | 0)];
    }

    // Turn a chain of cells into a few straight legs.
    function straighten(cells) {
        const keep = [cells[0]];
        let i = 0;
        while (i < cells.length - 1) {
            let j = cells.length - 1;
            // Near the ends we are in harbour, so allow hugging the coast there.
            while (j > i + 1) {
                const minCoast = (i < 4 || j > cells.length - 5) ? 1 : 2;
                if (clear(cells[i], cells[j], Math.min(minCoast, nav.coast[cells[i]], nav.coast[cells[j]]))) break;
                j--;
            }
            keep.push(cells[j]);
            i = j;
        }
        return keep;
    }

    function trace(prev, from, to) {
        const cells = [];
        for (let i = to; i !== -1; i = prev[i]) {
            cells.push(i);
            if (i === from) break;
        }
        if (cells[cells.length - 1] !== from) return null;
        return cells.reverse();
    }

    function makeRoute(points) {
        const legs = [];
        let total = 0;
        for (let k = 1; k < points.length; k++) {
            const d = TW.nm(points[k - 1][0], points[k - 1][1], points[k][0], points[k][1]);
            legs.push(d);
            total += d;
        }
        return { points, legs, total };
    }

    // Route from a port to every other port, cached.
    nav.fromPort = function (portId) {
        if (nav.cache[portId]) return nav.cache[portId];
        const start = nav.portCell[portId];
        const prev = search(start);
        const routes = {};
        const port = TW.PORT[portId];
        for (const p of TW.PORTS) {
            if (p.id === portId) continue;
            const cells = trace(prev, start, nav.portCell[p.id]);
            if (!cells) continue;
            const pts = straighten(cells).map(cellPoint);
            pts.unshift([port.lon, port.lat]);
            pts.push([p.lon, p.lat]);
            routes[p.id] = makeRoute(pts);
        }
        nav.cache[portId] = routes;
        return routes;
    };

    nav.route = (fromId, toId) => nav.fromPort(fromId)[toId] || null;

    // Route from a point at sea (for changing course mid-voyage).
    nav.fromPoint = function (lon, lat, toId) {
        const start = nav.nearestSea(lon, lat);
        const prev = search(start);
        const cells = trace(prev, start, nav.portCell[toId]);
        if (!cells) return null;
        const pts = straighten(cells).map(cellPoint);
        pts.unshift([lon, lat]);
        const p = TW.PORT[toId];
        pts.push([p.lon, p.lat]);
        return makeRoute(pts);
    };
})(window.TW);
