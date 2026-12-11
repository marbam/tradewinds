window.TW = window.TW || {};

(function (TW) {
    'use strict';

    // Prices. Each port/good has a middle price:
    //   base x port factor x e^(mood + pressure) x any news event
    // mood wanders day to day; pressure is pushed up by buying and down by selling, and eases back.
    // You buy a little above the middle and sell a little below it.
    const SPREAD = 0.04;
    const MOOD_KEEP = 0.97, MOOD_NOISE = 0.03, MOOD_MAX = 0.45;
    const PRESSURE_KEEP = 0.96;
    const m = {};
    TW.market = m;

    function hash(str) {
        let h = 2166136261;
        for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
        return (h >>> 0) / 4294967296;
    }

    m.factor = function (portId, goodId) {
        const f = TW.PORT[portId].f[goodId];
        return f !== undefined ? f : 0.92 + hash(portId + goodId) * 0.2;
    };

    m.create = function (rng) {
        const markets = {};
        for (const p of TW.PORTS) {
            markets[p.id] = {};
            for (const g of TW.GOODS) markets[p.id][g.id] = { d: rng.gauss() * 0.08, p: 0, w: 0 };
        }
        return markets;
    };

    function eventMult(s, portId, goodId) {
        let mult = 1;
        for (const e of s.events) {
            if (e.port !== portId || e.good !== goodId) continue;
            const ramp = TW.clamp(Math.min((s.day - e.start) / 6, (e.end - s.day) / 10), 0, 1);
            mult *= Math.exp(Math.log(e.mult) * ramp);
        }
        return mult;
    }

    m.mid = function (s, portId, goodId) {
        const k = s.markets[portId][goodId];
        return TW.GOOD[goodId].base * m.factor(portId, goodId) * Math.exp(k.d + k.p) * eventMult(s, portId, goodId);
    };
    m.buyPrice = (s, portId, goodId) => m.mid(s, portId, goodId) * (1 + SPREAD);
    m.sellPrice = (s, portId, goodId) => m.mid(s, portId, goodId) * (1 - SPREAD);
    m.depth = (portId) => TW.PORT[portId].depth;

    // Total cost of buying q tons in one go (the price rises as you buy).
    m.buyCost = function (s, portId, goodId, q) {
        const D = m.depth(portId);
        return m.buyPrice(s, portId, goodId) * D * (Math.exp(q / D) - 1);
    };
    // Total takings from selling q tons in one go (the price falls as you sell).
    m.sellValue = function (s, portId, goodId, q) {
        const D = m.depth(portId);
        return m.sellPrice(s, portId, goodId) * D * (1 - Math.exp(-q / D));
    };
    // Most tons you can afford with this much money.
    m.affordable = function (s, portId, goodId, gold) {
        const D = m.depth(portId);
        let q = Math.floor(D * Math.log(1 + gold / (m.buyPrice(s, portId, goodId) * D)));
        while (q > 0 && m.buyCost(s, portId, goodId, q) > gold) q--;
        return Math.max(0, q);
    };
    m.pushBuy = (s, portId, goodId, q) => { s.markets[portId][goodId].p += q / m.depth(portId); };
    m.pushSell = (s, portId, goodId, q) => { s.markets[portId][goodId].p -= q / m.depth(portId); };

    // Price movement compared with a week ago: -1, 0 or 1.
    m.trend = function (s, portId, goodId) {
        const w = s.markets[portId][goodId].w;
        if (!w) return 0;
        const r = m.mid(s, portId, goodId) / w;
        return r > 1.04 ? 1 : r < 0.96 ? -1 : 0;
    };

    // One day passes everywhere.
    m.tick = function (s, rng) {
        const weekly = Math.floor(s.day) % 7 === 0;
        for (const p of TW.PORTS) {
            for (const g of TW.GOODS) {
                const k = s.markets[p.id][g.id];
                if (weekly) k.w = m.mid(s, p.id, g.id);
                k.d = TW.clamp(k.d * MOOD_KEEP + rng.gauss() * MOOD_NOISE, -MOOD_MAX, MOOD_MAX);
                k.p *= PRESSURE_KEEP;
            }
        }
        s.events = s.events.filter((e) => e.end > s.day);
        if (s.events.length < 5 && rng.chance(1 / 20)) return m.newEvent(s, rng);
        return null;
    };

    const NEWS = {
        glut: [
            'Warehouses at {port} are overflowing with {good}. Prices are tumbling.',
            'A bumper season for {good} around {port}. Prices are falling.',
        ],
        shortage: [
            '{good} is scarce at {port} this season. Prices have soared.',
            'Floods have ruined the {good} trade around {port}. Prices are up sharply.',
        ],
        craze: [
            '{good} is all the rage in {port}. Merchants are paying over the odds.',
            'The great houses of {port} cannot get enough {good}.',
        ],
        flood: [
            'A rival fleet has flooded {port} with {good}. Prices have collapsed.',
            'Nobody in {port} wants {good} this season. Prices are down.',
        ],
    };

    m.newEvent = function (s, rng) {
        const port = rng.pick(TW.PORTS);
        const good = rng.pick(TW.GOODS);
        if (s.events.some((e) => e.port === port.id && e.good === good.id)) return null;
        const f = m.factor(port.id, good.id);
        let kind;
        if (f < 0.9) kind = rng.chance(0.6) ? 'glut' : 'shortage';
        else if (f > 1.15) kind = rng.chance(0.6) ? 'craze' : 'flood';
        else kind = rng.pick(['craze', 'flood', 'glut']);
        const mult = { glut: 0.55, shortage: 1.8, craze: 1.7, flood: 0.6 }[kind] * rng.range(0.9, 1.1);
        const text = rng.pick(NEWS[kind]).replace('{port}', port.name).replace('{good}', good.name);
        const e = {
            port: port.id, good: good.id, mult, kind,
            start: s.day, end: s.day + rng.int(45, 110),
            text: text.charAt(0).toUpperCase() + text.slice(1),
        };
        s.events.push(e);
        return e;
    };
})(window.TW);
