window.TW = window.TW || {};

(function (TW) {
    'use strict';

    const SAVE_KEY = 'tradewinds.save.v1';
    const DAYS_PER_SECOND = 2; // at 1x speed
    const SPEEDS = [1, 2, 4, 8];
    const START_GOLD = 1500;

    const game = {
        s: null,
        paused: false,
        speed: 1,
        speeds: SPEEDS,
        dirty: true, // the side panel needs redrawing
        hooks: { log() {}, toast() {}, sound() {} },
    };
    TW.game = game;
    const rng = TW.rng;

    // ---- State ----

    game.newState = function () {
        const london = TW.PORT.london;
        return {
            v: 1,
            day: 0,
            gold: START_GOLD,
            at: 'london',
            voyage: null,
            pos: [london.lon, london.lat],
            hold: {},
            up: { hold: 0, sails: 0, guns: 0 },
            markets: TW.market.create(rng),
            events: [],
            log: [],
            stats: { voyages: 0, profit: 0, best: null, pirates: 0, storms: 0 },
            title: 0,
            settings: { perils: true, pauseOnArrival: true, sound: true },
            pauseDefaulted: true,
        };
    };

    game.start = function (fresh) {
        const saved = fresh ? null : TW.store.get(SAVE_KEY);
        game.s = saved && saved.v === 1 ? saved : game.newState();
        // Older saves had pausing on arrival off; turn it on once, then leave it to the player.
        if (!game.s.pauseDefaulted) {
            game.s.settings.pauseOnArrival = true;
            game.s.pauseDefaulted = true;
        }
        if (!saved || fresh) {
            game.log('You have a small ship, a hold of 50 tons and ' + TW.money(START_GOLD) + ' to your name. Buy cheap, sail far, sell dear.', 'info');
        }
        game.paused = false;
        game.speed = 1;
        game.dirty = true;
        game.save();
    };

    game.hasSave = () => !!TW.store.get(SAVE_KEY);
    game.save = () => TW.store.set(SAVE_KEY, game.s);
    game.wipe = () => TW.store.remove(SAVE_KEY);

    game.log = function (text, kind) {
        const s = game.s;
        s.log.unshift({ day: Math.floor(s.day), text, kind: kind || 'info' });
        if (s.log.length > 150) s.log.length = 150;
        game.dirty = true;
        game.hooks.log(text, kind);
    };

    // ---- Ship ----

    game.tier = (kind) => TW.UPGRADES[kind].tiers[game.s.up[kind]];
    game.capacity = () => game.tier('hold').cap;
    game.speedNm = () => game.tier('sails').speed;
    game.cargo = () => Object.values(game.s.hold).reduce((t, h) => t + h.q, 0);
    game.space = () => game.capacity() - game.cargo();
    game.cargoValue = () => Object.values(game.s.hold).reduce((t, h) => t + h.q * h.cost, 0);
    game.netWorth = () => game.s.gold + game.cargoValue();
    game.titleFor = (worth) => {
        let i = 0;
        while (i + 1 < TW.TITLES.length && worth >= TW.TITLES[i + 1][0]) i++;
        return i;
    };

    // ---- Trading (only when docked) ----

    game.buy = function (goodId, want) {
        const s = game.s;
        if (!s.at) return 0;
        const afford = TW.market.affordable(s, s.at, goodId, s.gold);
        let q = Math.min(want === 'max' ? Infinity : want, afford, game.space());
        q = Math.floor(q);
        if (q <= 0) return 0;
        const cost = TW.market.buyCost(s, s.at, goodId, q);
        TW.market.pushBuy(s, s.at, goodId, q);
        s.gold -= cost;
        const h = s.hold[goodId] || (s.hold[goodId] = { q: 0, cost: 0 });
        h.cost = (h.cost * h.q + cost) / (h.q + q);
        h.q += q;
        game.dirty = true;
        game.hooks.sound('buy');
        game.save();
        return q;
    };

    game.sell = function (goodId, want) {
        const s = game.s;
        const h = s.hold[goodId];
        if (!s.at || !h) return 0;
        const q = Math.floor(Math.min(want === 'all' ? h.q : want, h.q));
        if (q <= 0) return 0;
        const value = TW.market.sellValue(s, s.at, goodId, q);
        TW.market.pushSell(s, s.at, goodId, q);
        s.gold += value;
        const profit = value - h.cost * q;
        s.stats.profit += profit;
        if (!s.stats.best || profit > s.stats.best.profit) {
            s.stats.best = { profit, q, good: goodId, port: s.at, day: Math.floor(s.day) };
        }
        h.q -= q;
        if (h.q <= 0) delete s.hold[goodId];
        if (q >= 10 || want === 'all') {
            game.log('Sold ' + TW.int(q) + ' tons of ' + TW.GOOD[goodId].name + ' at ' + TW.PORT[s.at].name + ' for ' + TW.money(value)
                + (profit >= 0 ? ' (' + TW.money(profit) + ' profit).' : ' (a loss of ' + TW.money(-profit) + ').'), profit >= 0 ? 'good' : 'bad');
        }
        game.dirty = true;
        game.hooks.sound('sell');
        game.checkTitle();
        game.save();
        return q;
    };

    // Throw cargo overboard (for when you need the space and the price is hopeless).
    game.dump = function (goodId) {
        const s = game.s;
        if (!s.hold[goodId]) return;
        game.log('Dumped ' + TW.int(s.hold[goodId].q) + ' tons of ' + TW.GOOD[goodId].name + ' over the side.', 'bad');
        delete s.hold[goodId];
        game.dirty = true;
        game.save();
    };

    // ---- Shipyard ----

    game.nextTier = (kind) => TW.UPGRADES[kind].tiers[game.s.up[kind] + 1] || null;

    game.upgrade = function (kind) {
        const s = game.s;
        const next = game.nextTier(kind);
        if (!s.at || !TW.PORT[s.at].yard || !next || s.gold < next.cost) return false;
        s.gold -= next.cost;
        s.up[kind]++;
        game.log('The shipwrights at ' + TW.PORT[s.at].name + ' have fitted ' + next.name + ' (' + TW.UPGRADES[kind].unit(next) + ').', 'good');
        game.hooks.sound('upgrade');
        game.dirty = true;
        game.save();
        return true;
    };

    // ---- Sailing ----

    game.routeTo = function (toId) {
        const s = game.s;
        if (s.at === toId) return null;
        if (s.at) return TW.nav.route(s.at, toId);
        return TW.nav.fromPoint(s.pos[0], s.pos[1], toId);
    };

    game.sail = function (toId) {
        const s = game.s;
        if (s.voyage && s.voyage.to === toId) return false;
        const route = game.routeTo(toId);
        if (!route) return false;
        const from = s.at || (s.voyage && s.voyage.from);
        s.voyage = {
            from, to: toId,
            points: route.points, legs: route.legs, total: route.total,
            done: 0, storm: 0,
            started: s.voyage ? s.voyage.started : s.day,
        };
        if (s.at) {
            game.log('Weighed anchor at ' + TW.PORT[s.at].name + ', bound for ' + TW.PORT[toId].name
                + ' (about ' + TW.days(route.total / game.speedNm()) + ').', 'info');
        } else {
            game.log('Changed course for ' + TW.PORT[toId].name + '.', 'info');
        }
        s.at = null;
        game.paused = false;
        game.dirty = true;
        game.hooks.sound('sail');
        game.save();
        return true;
    };

    // Where the ship is along the current route, and which way it is heading.
    game.place = function () {
        const s = game.s;
        const v = s.voyage;
        if (!v) return { lon: s.pos[0], lat: s.pos[1], leg: -1 };
        let d = v.done;
        for (let i = 0; i < v.legs.length; i++) {
            if (d <= v.legs[i] || i === v.legs.length - 1) {
                const t = v.legs[i] ? TW.clamp(d / v.legs[i], 0, 1) : 1;
                const [lon, lat] = TW.along(v.points[i], v.points[i + 1], t);
                return { lon, lat, leg: i };
            }
            d -= v.legs[i];
        }
        return { lon: s.pos[0], lat: s.pos[1], leg: -1 };
    };

    game.daysLeft = function () {
        const v = game.s.voyage;
        return v ? (v.total - v.done) / game.speedNm() + v.storm : 0;
    };

    function arrive() {
        const s = game.s;
        const v = s.voyage;
        const port = TW.PORT[v.to];
        s.at = v.to;
        s.pos = [port.lon, port.lat];
        s.voyage = null;
        s.stats.voyages++;
        game.log('Dropped anchor at ' + port.name + ' after ' + TW.days(s.day - v.started) + ' at sea.', 'arrive');
        game.hooks.sound('arrive');
        game.hooks.arrive && game.hooks.arrive(port);
        if (s.settings.pauseOnArrival) game.paused = true;
        game.dirty = true;
        game.save();
    }

    const inZone = (z, lon, lat) => (lon - z.lon) ** 2 + (lat - z.lat) ** 2 < z.r * z.r;

    function perils() {
        const s = game.s;
        const v = s.voyage;
        if (!v || !s.settings.perils || v.storm > 0) return;
        const p = game.place();

        const stormy = TW.STORM_ZONES.some((z) => inZone(z, p.lon, p.lat));
        if (rng.chance(stormy ? 0.03 : 0.002)) {
            v.storm = rng.int(2, 6);
            s.stats.storms++;
            let msg = 'A storm! The ship is hove to for ' + TW.days(v.storm) + '.';
            const goods = Object.keys(s.hold);
            if (goods.length && rng.chance(0.4)) {
                const g = rng.pick(goods);
                const lost = Math.max(1, Math.round(s.hold[g].q * rng.range(0.05, 0.15)));
                s.hold[g].q -= lost;
                if (s.hold[g].q <= 0) delete s.hold[g];
                msg += ' Seawater ruined ' + TW.int(lost) + ' tons of ' + TW.GOOD[g].name + '.';
            }
            game.log(msg, 'bad');
            game.hooks.sound('storm');
            game.hooks.toast(msg, 'bad');
            return;
        }

        if (TW.PIRATE_ZONES.some((z) => inZone(z, p.lon, p.lat)) && rng.chance(0.03)) {
            s.stats.pirates++;
            game.hooks.sound('pirates');
            let msg;
            if (!game.cargo()) {
                msg = 'Pirates came alongside, found your hold empty and sheered off in disgust.';
            } else if (rng.chance(TW.repelChance(s.up.guns))) {
                msg = s.up.guns ? 'Pirates attacked! Your gunners drove them off.' : 'Pirates gave chase, but you outran them.';
            } else {
                const share = rng.range(0.15, 0.35);
                let lost = 0;
                for (const g of Object.keys(s.hold)) {
                    const q = Math.round(s.hold[g].q * share);
                    s.hold[g].q -= q;
                    lost += q;
                    if (s.hold[g].q <= 0) delete s.hold[g];
                }
                msg = 'Pirates boarded and carried off ' + TW.int(lost) + ' tons of cargo.'
                    + (s.up.guns < 3 ? ' More guns would help.' : '');
            }
            game.log(msg, msg.includes('carried off') ? 'bad' : 'info');
            game.hooks.toast(msg, msg.includes('carried off') ? 'bad' : 'info');
        }
    }

    game.checkTitle = function () {
        const s = game.s;
        const t = game.titleFor(game.netWorth());
        if (t > s.title) {
            s.title = t;
            const msg = 'Your fortune has grown to ' + TW.money(game.netWorth()) + '. They call you ' + TW.TITLES[t][1] + ' now.';
            game.log(msg, 'title');
            game.hooks.toast(msg, 'title');
            game.hooks.sound('title');
        }
    };

    function newDay() {
        const s = game.s;
        const news = TW.market.tick(s, rng);
        if (news) game.log(news.text, 'news');
        if (s.voyage) perils();
        game.checkTitle();
        game.dirty = true;
        if (Math.floor(s.day) % 5 === 0) game.save();
    }

    // Advance the world by a number of days.
    game.advance = function (days) {
        const s = game.s;
        while (days > 1e-9) {
            const midnight = Math.floor(s.day + 1e-9) + 1;
            const crosses = days >= midnight - s.day;
            const step = crosses ? midnight - s.day : days;
            const v = s.voyage;
            if (v) {
                if (v.storm > 0) v.storm = Math.max(0, v.storm - step);
                else v.done += game.speedNm() * step;
                const p = game.place();
                s.pos = [p.lon, p.lat];
            }
            s.day = crosses ? midnight : s.day + step;
            days -= step;
            const arrived = v && v.done >= v.total;
            if (arrived) arrive();
            if (crosses) newDay();
            // Stop the clock in port if the player wants that; the rest of this frame's time is dropped.
            if (arrived && game.paused) return;
        }
    };

    game.update = function (realDt) {
        if (game.paused || !game.s || game.blocked) return;
        game.advance(Math.min(realDt, 0.25) * DAYS_PER_SECOND * game.speed);
    };

    game.setSpeed = function (sp) {
        game.speed = sp;
        game.paused = false;
        game.dirty = true;
    };
    game.togglePause = function () {
        game.paused = !game.paused;
        game.dirty = true;
    };
})(window.TW);
