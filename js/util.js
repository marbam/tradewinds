window.TW = window.TW || {};

(function (TW) {
    'use strict';

    const params = new URLSearchParams(location.search);

    // Seeded random numbers (mulberry32). ?seed=123 in the URL gives a repeatable game.
    TW.makeRng = function (seed) {
        let a = seed >>> 0;
        const next = function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        next.range = (lo, hi) => lo + next() * (hi - lo);
        next.int = (lo, hi) => Math.floor(lo + next() * (hi - lo + 1));
        next.pick = (arr) => arr[Math.floor(next() * arr.length)];
        next.chance = (p) => next() < p;
        // Roughly normal, mean 0, sd 1.
        next.gauss = () => (next() + next() + next() + next() - 2) * 1.732;
        return next;
    };
    TW.seeded = params.has('seed');
    TW.rng = TW.makeRng(TW.seeded ? Number(params.get('seed')) : (Date.now() ^ (Math.random() * 1e9)));

    // localStorage that can never break the game (private windows, blocked storage).
    TW.store = {
        get(key) {
            try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
        },
        set(key, value) {
            try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
        },
        remove(key) {
            try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
        },
    };

    // ---- Chart projection: Mercator, like a real sea chart. ----
    const RAD = Math.PI / 180;
    const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2));
    const unmerc = (m) => (2 * Math.atan(Math.exp(m)) - Math.PI / 2) / RAD;
    const VIEW = { w: -28, e: 150, n: 58, s: -40 };
    const mN = merc(VIEW.n);
    const mS = merc(VIEW.s);
    TW.VIEW = VIEW;
    TW.ASPECT = ((VIEW.e - VIEW.w) * RAD) / (mN - mS); // width / height

    // Longitude/latitude to 0..1 fractions of the chart's width/height, and back.
    TW.fx = (lon) => (lon - VIEW.w) / (VIEW.e - VIEW.w);
    TW.fy = (lat) => (mN - merc(lat)) / (mN - mS);
    TW.lonAt = (fx) => VIEW.w + fx * (VIEW.e - VIEW.w);
    TW.latAt = (fy) => unmerc(mN - fy * (mN - mS));

    // A point part way along a straight line on the chart (straight in Mercator, as drawn).
    TW.along = (a, b, t) => [a[0] + (b[0] - a[0]) * t, TW.latAt(TW.fy(a[1]) + (TW.fy(b[1]) - TW.fy(a[1])) * t)];

    // Great-circle distance in nautical miles.
    TW.nm = function (lon1, lat1, lon2, lat2) {
        const p1 = lat1 * RAD, p2 = lat2 * RAD;
        const dp = p2 - p1, dl = (lon2 - lon1) * RAD;
        const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
        return 2 * 3440.07 * Math.asin(Math.min(1, Math.sqrt(h)));
    };

    // ---- Formatting ----
    TW.money = function (v) {
        const neg = v < 0;
        v = Math.abs(v);
        let s;
        if (v >= 1e12) s = (v / 1e12).toFixed(2) + 'T';
        else if (v >= 1e9) s = (v / 1e9).toFixed(2) + 'B';
        else if (v >= 1e7) s = (v / 1e6).toFixed(2) + 'M';
        else s = Math.round(v).toLocaleString('en-GB');
        return (neg ? '-£' : '£') + s;
    };
    TW.price = (v) => (v >= 1e5 ? TW.money(v) : '£' + (v < 10 ? v.toFixed(2) : Math.round(v).toLocaleString('en-GB')));
    TW.int = (v) => Math.round(v).toLocaleString('en-GB');

    const START = Date.UTC(1700, 2, 1); // 1 March 1700
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    TW.date = function (day) {
        const d = new Date(START + Math.floor(day) * 86400000);
        return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
    };
    TW.days = (n) => {
        n = Math.max(1, Math.round(n));
        return n + (n === 1 ? ' day' : ' days');
    };

    TW.esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    TW.clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
})(window.TW);
