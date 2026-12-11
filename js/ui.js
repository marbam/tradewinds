window.TW = window.TW || {};

(function (TW) {
    'use strict';

    const game = TW.game, render = TW.render, M = TW.market;
    const $ = (id) => document.getElementById(id);
    const esc = TW.esc;
    const ui = { tab: 'port', lot: 10, lastHtml: {}, lastRefresh: 0 };
    TW.ui = ui;

    // ---- Small helpers ----

    function setHtml(el, html) {
        if (ui.lastHtml[el.id] === html) return;
        ui.lastHtml[el.id] = html;
        const scroll = el.scrollTop;
        el.innerHTML = html;
        el.scrollTop = scroll;
    }
    const btn = (act, label, opts = {}) => '<button type="button" data-act="' + act + '"'
        + (opts.arg !== undefined ? ' data-arg="' + esc(opts.arg) + '"' : '')
        + (opts.cls ? ' class="' + opts.cls + '"' : '')
        + (opts.title ? ' title="' + esc(opts.title) + '"' : '')
        + (opts.disabled ? ' disabled' : '') + '>' + label + '</button>';
    const pct = (v) => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%';
    const arrow = (tr) => (tr > 0 ? '<span class="up">▲</span>' : tr < 0 ? '<span class="down">▼</span>' : '');

    // Colour a price by how cheap or dear it is against the good's base price.
    function heat(ratio) {
        if (ratio < 0.55) return 'cheap2';
        if (ratio < 0.8) return 'cheap1';
        if (ratio > 1.7) return 'dear2';
        if (ratio > 1.3) return 'dear1';
        return '';
    }

    function selectPort(id) {
        const s = game.s;
        if (!id || id === s.at) {
            render.selected = null;
            render.previewRoute = null;
        } else {
            render.selected = id;
            render.previewRoute = game.routeTo(id);
        }
        ui.tab = 'port';
        game.dirty = true;
    }
    ui.selectPort = selectPort;

    // ---- Header ----

    function header() {
        const s = game.s;
        const worth = game.netWorth();
        const t = s.title;
        const next = TW.TITLES[t + 1];
        setHtml($('stats'),
            '<div class="stat"><span class="k">Purse</span><span class="v gold">' + TW.money(s.gold) + '</span></div>'
            + '<div class="stat"><span class="k">Worth</span><span class="v">' + TW.money(worth) + '</span></div>'
            + '<div class="stat" title="' + (next ? 'Next: ' + esc(next[1]) + ' at ' + TW.money(next[0]) : 'The highest rank there is') + '">'
            + '<span class="k">Rank</span><span class="v">' + esc(TW.TITLES[t][1]) + '</span></div>'
            + '<div class="stat"><span class="k">Date</span><span class="v">' + TW.date(s.day) + '</span></div>');
        const speeds = game.speeds.map((sp) => btn('speed', sp + '×', { arg: sp, cls: !game.paused && game.speed === sp ? 'on' : '' })).join('');
        setHtml($('clock'), btn('pause', game.paused ? '▶' : '❚❚', { cls: game.paused ? 'on paused' : '', title: 'Pause (Space)' }) + speeds
            + btn('sound', s.settings.sound ? '♪' : '<s>♪</s>', { title: 'Sound on/off' }));
    }

    // ---- Port tab ----

    function holdBar() {
        const used = game.cargo(), cap = game.capacity();
        return '<div class="holdbar"><div class="fill" style="width:' + Math.min(100, used / cap * 100) + '%"></div>'
            + '<span>Hold ' + TW.int(used) + ' / ' + TW.int(cap) + ' tons</span></div>';
    }

    function sailCard(id) {
        const s = game.s;
        const p = TW.PORT[id];
        const route = render.previewRoute;
        const days = route ? route.total / game.speedNm() : 0;
        const risky = route && route.points.some(([lon, lat]) => TW.PIRATE_ZONES.some((z) => (lon - z.lon) ** 2 + (lat - z.lat) ** 2 < (z.r + 1) ** 2));
        return '<div class="card dest">'
            + '<div class="row"><div><div class="muted small">' + (s.at ? 'Plan a voyage to' : 'Change course for') + '</div>'
            + '<h3>' + esc(p.name) + (p.yard ? ' <span class="badge">shipyard</span>' : '') + '</h3></div>'
            + btn('sail', s.at ? 'Set sail' : 'Change course', { arg: id, cls: 'primary', disabled: !route }) + '</div>'
            + (route ? '<div class="muted small">' + TW.int(route.total) + ' miles · about ' + TW.days(days) + ' at ' + game.speedNm() + ' miles/day'
                + (risky && s.settings.perils ? ' · <span class="warn">passes pirate waters</span>' : '') + '</div>' : '<div class="warn">No sea route.</div>')
            + btn('deselect', 'Cancel', { cls: 'link' })
            + '</div>';
    }

    function marketTable(portId, compareId, live) {
        const s = game.s;
        const cmp = compareId && compareId !== portId;
        let h = '<table class="market"><thead><tr><th>Goods</th><th class="num">Buy</th><th class="num">Sell</th><th class="num">Hold</th>';
        if (cmp) h += '<th class="num" title="What it sells for at ' + esc(TW.PORT[compareId].name) + ' today">at ' + esc(TW.PORT[compareId].name) + '</th>';
        if (live) h += '<th></th>';
        h += '</tr></thead><tbody>';
        for (const g of TW.GOODS) {
            const buy = M.buyPrice(s, portId, g.id), sell = M.sellPrice(s, portId, g.id);
            const mid = M.mid(s, portId, g.id);
            const held = s.hold[g.id];
            const cls = heat(mid / g.base);
            h += '<tr><td class="good"><span class="dot ' + cls + '"></span>' + esc(g.name) + ' ' + arrow(M.trend(s, portId, g.id)) + '</td>'
                + '<td class="num ' + cls + '">' + TW.price(buy) + '</td>'
                + '<td class="num">' + TW.price(sell) + '</td>';
            if (held) {
                const gain = sell / held.cost - 1;
                h += '<td class="num" title="Bought at ' + TW.price(held.cost) + ' a ton on average">' + TW.int(held.q)
                    + '<div class="small ' + (gain >= 0 ? 'pos' : 'neg') + '">' + pct(gain) + '</div></td>';
            } else h += '<td class="num muted">–</td>';
            if (cmp) {
                const there = M.sellPrice(s, compareId, g.id);
                const m = there / buy - 1;
                h += '<td class="num"><b>' + TW.price(there) + '</b><div class="small ' + (m > 0.25 ? 'pos' : m < 0 ? 'neg' : 'muted') + '">' + pct(m) + '</div></td>';
            }
            if (live) {
                const canBuy = s.gold >= buy && game.space() > 0;
                h += '<td class="acts">'
                    + btn('buy', 'Buy', { arg: g.id, disabled: !canBuy, title: 'Buy ' + ui.lot + ' tons' })
                    + btn('buymax', 'Max', { arg: g.id, disabled: !canBuy, title: 'Buy as much as you can afford and carry' })
                    + btn('sell', 'Sell', { arg: g.id, disabled: !held, title: 'Sell ' + ui.lot + ' tons' })
                    + btn('sellall', 'All', { arg: g.id, disabled: !held, title: 'Sell everything you hold' })
                    + '</td>';
            }
            h += '</tr>';
        }
        h += '</tbody></table>';
        return h;
    }

    // What a full lot would cost, so big orders don't surprise.
    function lotPicker() {
        return '<div class="lot">Trade in lots of '
            + [1, 10, 50, 100, 500].map((n) => btn('lot', TW.int(n), { arg: n, cls: ui.lot === n ? 'on' : '' })).join('')
            + '<span class="muted small">Prices rise as you buy and fall as you sell.</span></div>';
    }

    function portTab() {
        const s = game.s;
        const sel = render.selected;
        let h = '';
        if (s.at) {
            const p = TW.PORT[s.at];
            h += '<div class="porthead"><h2>' + esc(p.name) + (p.yard ? ' <span class="badge">shipyard</span>' : '') + '</h2>'
                + '<p class="blurb">' + esc(p.blurb) + '</p></div>';
            h += holdBar();
            h += sel ? sailCard(sel) : '<div class="hint">Click a port on the chart to plan your next voyage and compare its prices.</div>';
            h += lotPicker();
            h += marketTable(s.at, sel, true);
        } else {
            const v = s.voyage;
            const done = v.done / v.total;
            h += '<div class="card voyage"><div class="muted small">At sea, bound for</div><h2>' + esc(TW.PORT[v.to].name) + '</h2>'
                + '<div class="progress"><div style="width:' + (done * 100).toFixed(1) + '%"></div></div>'
                + '<div class="row small"><span>' + TW.int(v.done) + ' of ' + TW.int(v.total) + ' miles</span>'
                + '<span>' + (v.storm > 0 ? '<span class="warn">Riding out a storm</span> · ' : '') + 'about ' + TW.days(game.daysLeft()) + ' to go</span></div></div>';
            h += holdBar();
            h += cargoList(false);
            if (sel && sel !== v.to) {
                h += sailCard(sel);
                h += '<h4>Prices at ' + esc(TW.PORT[sel].name) + ' today</h4>' + marketTable(sel, null, false);
            } else {
                h += '<div class="hint">Click another port on the chart to change course.</div>';
                h += '<h4>Prices at ' + esc(TW.PORT[v.to].name) + ' today</h4>' + marketTable(v.to, null, false);
            }
        }
        return h;
    }

    function cargoList(withDump) {
        const s = game.s;
        const ids = Object.keys(s.hold);
        if (!ids.length) return '<div class="muted small cargo">The hold is empty.</div>';
        return '<table class="cargo"><tbody>' + ids.map((id) => {
            const h = s.hold[id];
            return '<tr><td>' + esc(TW.GOOD[id].name) + '</td><td class="num">' + TW.int(h.q) + ' t</td>'
                + '<td class="num muted">paid ' + TW.price(h.cost) + '/t</td>'
                + (withDump ? '<td>' + btn('dump', 'Dump', { arg: id, cls: 'link', title: 'Throw it overboard' }) + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table>';
    }

    // ---- Ship tab ----

    function shipTab() {
        const s = game.s;
        const yard = s.at && TW.PORT[s.at].yard;
        let h = '<h2>Your ship</h2>';
        h += yard
            ? '<div class="hint good">The shipwrights of ' + esc(TW.PORT[s.at].name) + ' are at your service.</div>'
            : '<div class="hint">Upgrades can be fitted at a shipyard: ' + TW.PORTS.filter((p) => p.yard).map((p) => esc(p.name)).join(', ') + '.</div>';
        for (const kind of ['hold', 'sails', 'guns']) {
            const U = TW.UPGRADES[kind];
            const cur = game.tier(kind), next = game.nextTier(kind);
            h += '<div class="card upgrade"><div class="row"><div><div class="muted small">' + U.name + '</div>'
                + '<b>' + esc(cur.name) + '</b> <span class="muted">(' + U.unit(cur) + ')</span></div></div>';
            if (next) {
                h += '<div class="row"><div class="small">Next: ' + esc(next.name) + ' (' + U.unit(next) + ')'
                    + (kind === 'guns' ? ' · beats off pirates ' + Math.round(TW.repelChance(s.up.guns + 1) * 100) + '% of the time' : '') + '</div>'
                    + btn('upgrade', TW.money(next.cost), { arg: kind, cls: 'primary', disabled: !yard || s.gold < next.cost }) + '</div>';
            } else h += '<div class="small muted">The finest there is.</div>';
            h += '</div>';
        }
        h += '<h4>Cargo</h4>' + holdBar() + cargoList(true);
        const st = s.stats;
        h += '<h4>Record</h4><table class="kv"><tbody>'
            + '<tr><td>Voyages</td><td>' + TW.int(st.voyages) + '</td></tr>'
            + '<tr><td>Trading profit</td><td>' + TW.money(st.profit) + '</td></tr>'
            + (st.best ? '<tr><td>Best single sale</td><td>' + TW.money(st.best.profit) + ' on ' + TW.int(st.best.q) + ' t of '
                + esc(TW.GOOD[st.best.good].name) + ' at ' + esc(TW.PORT[st.best.port].name) + '</td></tr>' : '')
            + '<tr><td>Storms</td><td>' + st.storms + '</td></tr><tr><td>Pirate encounters</td><td>' + st.pirates + '</td></tr>'
            + '<tr><td>Days since setting out</td><td>' + TW.int(s.day) + '</td></tr>'
            + '</tbody></table>';
        h += '<h4>Settings</h4>'
            + '<label class="opt"><input type="checkbox" data-set="perils"' + (s.settings.perils ? ' checked' : '') + '> Perils at sea (storms and pirates)</label>'
            + '<label class="opt"><input type="checkbox" data-set="pauseOnArrival"' + (s.settings.pauseOnArrival ? ' checked' : '') + '> Pause when the ship reaches port</label>'
            + '<label class="opt"><input type="checkbox" data-set="sound"' + (s.settings.sound ? ' checked' : '') + '> Sound</label>'
            + '<p>' + btn('newgame', 'Start a new game', { cls: 'danger' }) + '</p>';
        return h;
    }

    // ---- Prices tab ----

    function pricesTab() {
        const s = game.s;
        let h = '<h2>Price list</h2><p class="muted small">Middle prices in every port today. <span class="cheap1">Green</span> is cheap, '
            + '<span class="dear1">red</span> is dear. Click a port to plan a voyage there.</p>';
        h += '<div class="gridwrap"><table class="grid"><thead><tr><th></th>'
            + TW.GOODS.map((g) => '<th title="' + esc(g.name) + '"><span>' + esc(g.name.replace(' & Nutmeg', '')) + '</span></th>').join('') + '</tr></thead><tbody>';
        for (const p of TW.PORTS) {
            const cls = (p.id === s.at ? 'here' : '') + (p.id === render.selected ? ' sel' : '');
            h += '<tr data-act="pick" data-arg="' + p.id + '" class="' + cls + '"><th>' + esc(p.name) + (p.yard ? ' <span class="anchor" title="Shipyard">⚓</span>' : '') + '</th>';
            for (const g of TW.GOODS) {
                const mid = M.mid(s, p.id, g.id);
                h += '<td class="num ' + heat(mid / g.base) + '">' + TW.price(mid) + '</td>';
            }
            h += '</tr>';
        }
        h += '</tbody></table></div>';
        const news = s.events.filter((e) => e.start <= s.day);
        h += '<h4>News from the ports</h4>' + (news.length
            ? '<ul class="news">' + news.map((e) => '<li><span class="date">' + TW.date(e.start) + '</span> ' + esc(e.text) + '</li>').join('') + '</ul>'
            : '<p class="muted small">All quiet.</p>');
        return h;
    }

    function logTab() {
        const s = game.s;
        return '<h2>Ship\'s log</h2><ul class="log">' + s.log.map((l) => '<li class="' + l.kind + '"><span class="date">' + TW.date(l.day) + '</span> ' + esc(l.text) + '</li>').join('') + '</ul>';
    }

    // ---- Refresh ----

    ui.refresh = function (force) {
        const now = performance.now();
        if (!force && !game.dirty && now - ui.lastRefresh < 1000) return;
        if (!force && now - ui.lastRefresh < 180) return;
        ui.lastRefresh = now;
        game.dirty = false;
        header();
        document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.arg === ui.tab));
        const body = { port: portTab, ship: shipTab, prices: pricesTab, log: logTab }[ui.tab]();
        setHtml($('panel'), body);
    };

    // ---- Toasts ----

    ui.toast = function (text, kind) {
        const el = document.createElement('div');
        el.className = 'toast ' + (kind || '');
        el.textContent = text;
        $('toasts').appendChild(el);
        setTimeout(() => el.classList.add('gone'), 5000);
        setTimeout(() => el.remove(), 5600);
    };

    // ---- Actions ----

    const actions = {
        tab: (a) => { ui.tab = a; game.dirty = true; },
        speed: (a) => game.setSpeed(Number(a)),
        pause: () => game.togglePause(),
        sound: () => { game.s.settings.sound = !game.s.settings.sound; game.save(); game.dirty = true; },
        lot: (a) => { ui.lot = Number(a); game.dirty = true; },
        buy: (a) => game.buy(a, ui.lot),
        buymax: (a) => game.buy(a, 'max'),
        sell: (a) => game.sell(a, ui.lot),
        sellall: (a) => game.sell(a, 'all'),
        dump: (a) => { if (confirm('Throw all your ' + TW.GOOD[a].name + ' overboard?')) game.dump(a); },
        sail: (a) => { if (game.sail(a)) { render.selected = null; render.previewRoute = null; } },
        deselect: () => selectPort(null),
        pick: (a) => selectPort(a),
        upgrade: (a) => game.upgrade(a),
        newgame: () => { if (confirm('Abandon this fortune and start again from London?')) newGame(); },
        begin: () => { closeModal(); },
        fresh: () => newGame(),
    };

    function act(el) {
        const name = el.dataset.act;
        if (!actions[name] || el.disabled) return;
        actions[name](el.dataset.arg);
        ui.refresh(true);
    }

    function newGame() {
        game.wipe();
        game.start(true);
        render.selected = null;
        render.previewRoute = null;
        ui.tab = 'port';
        closeModal();
        ui.refresh(true);
    }

    function closeModal() {
        $('modal').hidden = true;
        game.blocked = false;
    }

    function intro() {
        const saved = game.hasSave();
        $('modal').innerHTML = '<div class="box"><h1>Trade Winds</h1>'
            + '<p class="sub">A merchant\'s voyage, from London to the Spice Islands</p>'
            + '<p>It is the year 1700. You have a small ship, a little money and the whole of the East before you.</p>'
            + '<ul><li>Buy goods where they are cheap and carry them to where they are dear.</li>'
            + '<li>Click a port on the chart, then <b>Set sail</b>. Your ship crosses the chart in real time.</li>'
            + '<li>Prices drift, and news can send them soaring or crashing. Buying pushes a price up; selling pushes it down.</li>'
            + '<li>Spend your profits at a shipyard on a bigger hold, faster sails and guns against pirates.</li></ul>'
            + '<p class="muted small">Space pauses · 1–4 change speed · Esc cancels. The game saves itself in this browser.</p>'
            + '<div class="btns">' + (saved ? btn('begin', 'Continue voyage', { cls: 'primary' }) + btn('fresh', 'New game') : btn('fresh', 'Begin', { cls: 'primary' })) + '</div></div>';
        $('modal').hidden = false;
        game.blocked = true;
    }

    // ---- Wiring ----

    ui.init = function () {
        // pointerdown rather than click: panels redraw while the clock runs, and a redraw
        // between press and release would swallow a click.
        document.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            const el = e.target.closest('[data-act]');
            if (el) { e.preventDefault(); act(el); }
        });
        document.addEventListener('change', (e) => {
            const key = e.target.dataset && e.target.dataset.set;
            if (!key) return;
            game.s.settings[key] = e.target.checked;
            game.save();
            game.dirty = true;
        });

        const canvas = $('map');
        const local = (e) => {
            const b = canvas.getBoundingClientRect();
            return [e.clientX - b.left, e.clientY - b.top];
        };
        canvas.addEventListener('mousemove', (e) => {
            const id = render.portAt(...local(e));
            render.hover = id;
            canvas.style.cursor = id ? 'pointer' : 'default';
            const tip = $('tip');
            if (id && !game.blocked) {
                const p = TW.PORT[id];
                const s = game.s;
                let extra = '';
                if (id === s.at) extra = 'You are here';
                else {
                    const route = s.at ? TW.nav.route(s.at, id) : null;
                    if (route) extra = 'About ' + TW.days(route.total / game.speedNm());
                }
                tip.innerHTML = '<b>' + esc(p.name) + '</b>' + (p.yard ? ' ⚓' : '') + (extra ? '<br><span>' + extra + '</span>' : '');
                tip.style.left = (e.clientX + 14) + 'px';
                tip.style.top = (e.clientY + 10) + 'px';
                tip.hidden = false;
            } else tip.hidden = true;
        });
        canvas.addEventListener('mouseleave', () => { render.hover = null; $('tip').hidden = true; });
        canvas.addEventListener('click', (e) => {
            if (game.blocked) return;
            const id = render.portAt(...local(e));
            if (id) selectPort(id);
            ui.refresh(true);
        });
        canvas.addEventListener('dblclick', (e) => {
            const id = render.portAt(...local(e));
            if (id && id !== game.s.at && game.sail(id)) { render.selected = null; render.previewRoute = null; ui.refresh(true); }
        });

        document.addEventListener('keydown', (e) => {
            if (game.blocked || e.target.tagName === 'INPUT') return;
            if (e.code === 'Space') { e.preventDefault(); game.togglePause(); }
            else if (/^Digit[1-4]$/.test(e.code)) game.setSpeed(game.speeds[Number(e.code.slice(5)) - 1]);
            else if (e.key === 'Escape') selectPort(null);
            else return;
            ui.refresh(true);
        });

        game.hooks.toast = ui.toast;
        game.hooks.sound = (n) => TW.sound.play(n);
        game.hooks.arrive = (port) => {
            ui.tab = 'port';
            ui.toast('Arrived at ' + port.name + '.' + (game.paused ? ' The clock is paused until you set sail.' : ''), 'arrive');
        };
        intro();
    };
})(window.TW);
