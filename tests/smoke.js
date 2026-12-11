// Smoke test: drives the real game in headless Chrome and saves screenshots to tests/shots/.
// Run with `npm test`. Uses ?seed=1 so the run is repeatable.
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const out = (n) => path.join(__dirname, 'shots', n + '.png');
const indexUrl = require('url').pathToFileURL(path.join(__dirname, '..', 'index.html')).href + '?seed=1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function check(ok, label, detail) {
    console.log((ok ? 'PASS ' : 'FAIL ') + label + (detail !== undefined ? ' (' + detail + ')' : ''));
    if (!ok) failures++;
}

(async () => {
    fs.mkdirSync(path.join(__dirname, 'shots'), { recursive: true });
    const browser = await puppeteer.launch({
        executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
        headless: true,
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 900 });
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

    await page.goto(indexUrl);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.TW && TW.ready);
    await sleep(300);
    await page.screenshot({ path: out('01-intro') });

    const run = (fn, arg) => page.evaluate(fn, arg);

    // Begin.
    await page.click('[data-act="fresh"]');
    await sleep(300);
    check(await run(() => TW.game.s.at === 'london' && !TW.game.blocked), 'new game starts docked in London');
    await page.screenshot({ path: out('02-london') });

    // Every port can reach every other port, and no route crosses land.
    const routes = await run(() => {
        const bad = [];
        let count = 0, longest = 0;
        const t0 = performance.now();
        for (const a of TW.PORTS) {
            for (const b of TW.PORTS) {
                if (a === b) continue;
                const r = TW.nav.route(a.id, b.id);
                if (!r) { bad.push(a.id + '->' + b.id + ' none'); continue; }
                count++;
                longest = Math.max(longest, r.total);
                // Sample each leg, skipping the harbour ends.
                for (let i = 1; i < r.points.length - 2; i++) {
                    for (let t = 0; t <= 1; t += 0.02) {
                        const [x, y] = TW.along(r.points[i], r.points[i + 1], t);
                        if (!TW.nav.isSea(x, y)) { bad.push(a.id + '->' + b.id + ' at ' + x.toFixed(2) + ',' + y.toFixed(2)); break; }
                    }
                }
            }
        }
        return { bad, count, longest: Math.round(longest), ms: Math.round(performance.now() - t0) };
    });
    check(routes.bad.length === 0, 'all ' + routes.count + ' routes exist and stay at sea', routes.bad.slice(0, 8).join(', '));
    console.log('     longest route ' + routes.longest + ' miles; all routes computed in ' + routes.ms + 'ms');
    const ldnCanton = await run(() => Math.round(TW.nav.route('london', 'canton').total));
    check(ldnCanton > 11000 && ldnCanton < 15500, 'London to Canton goes round the Cape', ldnCanton + ' miles');

    // Trading.
    const trade = await run(() => {
        const g = TW.game, s = g.s;
        const gold0 = s.gold;
        const p0 = TW.market.buyPrice(s, 'london', 'woollens');
        const q = g.buy('woollens', 'max');
        const p1 = TW.market.buyPrice(s, 'london', 'woollens');
        return { q, gold0, gold1: s.gold, p0, p1, cap: g.capacity(), held: s.hold.woollens && s.hold.woollens.q };
    });
    check(trade.q === trade.cap || trade.gold1 < trade.p1, 'Max buys until the hold is full or the money runs out', trade.q + ' tons');
    check(trade.gold1 >= 0 && trade.gold1 < trade.gold0, 'buying costs money and never goes below zero', Math.round(trade.gold1));
    check(trade.p1 > trade.p0, 'buying pushes the price up', trade.p0.toFixed(2) + ' -> ' + trade.p1.toFixed(2));

    // Plan a voyage by clicking Bombay on the chart.
    const bombayXY = await run(() => {
        const b = document.getElementById('map').getBoundingClientRect();
        const p = TW.PORT.bombay;
        return [b.left + TW.render.X(p.lon), b.top + TW.render.Y(p.lat)];
    });
    await page.mouse.click(bombayXY[0], bombayXY[1]);
    await sleep(250);
    check(await run(() => TW.render.selected === 'bombay'), 'clicking a port on the chart selects it');
    await page.screenshot({ path: out('03-plan-bombay') });
    await page.click('[data-act="sail"]');
    await sleep(200);
    check(await run(() => TW.game.s.voyage && TW.game.s.voyage.to === 'bombay'), 'Set sail starts the voyage');

    // Real time passes: ship moves.
    await run(() => TW.game.setSpeed(8));
    await sleep(1500);
    const moved = await run(() => TW.game.s.voyage ? TW.game.s.voyage.done : -1);
    check(moved > 50, 'the ship moves in real time', Math.round(moved) + ' miles');
    await page.screenshot({ path: out('04-at-sea') });

    // Fast-forward to arrival, perils off so the cargo arrives intact.
    const arrived = await run(() => {
        const g = TW.game;
        g.s.settings.perils = false;
        let guard = 0;
        while (g.s.voyage && guard++ < 2000) g.advance(0.5);
        return { at: g.s.at, day: g.s.day, paused: g.paused };
    });
    check(arrived.at === 'bombay', 'the voyage ends in Bombay', 'day ' + Math.round(arrived.day));
    check(arrived.paused, 'the clock pauses on reaching port');
    const unpause = await run(() => { TW.game.sail('madras'); const p = TW.game.paused; TW.game.sail('bombay'); return p; });
    check(unpause === false, 'setting sail starts the clock again');
    await run(() => { const g = TW.game; while (g.s.voyage) g.advance(0.5); });
    const sold = await run(() => {
        const g = TW.game;
        const before = g.s.gold;
        g.sell('woollens', 'all');
        return { gain: g.s.gold - before, left: !!g.s.hold.woollens, profit: g.s.stats.profit };
    });
    check(sold.gain > 0 && !sold.left && sold.profit > 0, 'selling woollens in Bombay makes a profit', Math.round(sold.profit));
    await page.screenshot({ path: out('05-bombay') });

    // Upgrades at a shipyard.
    const up = await run(() => {
        const g = TW.game;
        g.s.gold += 10000;
        const ok = g.upgrade('hold') && g.upgrade('sails') && g.upgrade('guns');
        return { ok, cap: g.capacity(), speed: g.speedNm() };
    });
    check(up.ok && up.cap === 80 && up.speed === 120, 'shipyard upgrades the hold, sails and guns', up.cap + ' tons, ' + up.speed + ' mi/day');
    await page.click('[data-act="tab"][data-arg="ship"]');
    await sleep(250);
    await page.screenshot({ path: out('06-ship') });

    // Changing course mid-voyage.
    const reroute = await run(() => {
        const g = TW.game;
        g.sail('canton');
        g.advance(15);
        const ok = g.sail('madras');
        return { ok, to: g.s.voyage && g.s.voyage.to, pts: g.s.voyage && g.s.voyage.points.length };
    });
    check(reroute.ok && reroute.to === 'madras', 'can change course at sea', reroute.pts + ' points');

    // A long time passes: prices stay sensible and news happens.
    const drift = await run(() => {
        const g = TW.game;
        g.s.voyage = null;
        g.s.at = 'madras';
        g.advance(2000);
        let lo = Infinity, hi = 0;
        for (const p of TW.PORTS) for (const good of TW.GOODS) {
            const r = TW.market.mid(g.s, p.id, good.id) / good.base;
            lo = Math.min(lo, r); hi = Math.max(hi, r);
        }
        return { lo, hi, news: g.s.log.filter((l) => l.kind === 'news').length };
    });
    check(drift.lo > 0.08 && drift.hi < 6, 'prices stay within sensible bounds over years', drift.lo.toFixed(2) + '..' + drift.hi.toFixed(2));
    check(drift.news > 10, 'market news happens', drift.news + ' items');

    // Perils happen on long voyages when switched on.
    const perils = await run(() => {
        const g = TW.game;
        g.s.settings.perils = true;
        g.s.gold = 1e6;
        g.buy('calico', 'max');
        for (let i = 0; i < 12; i++) {
            g.sail(i % 2 ? 'madras' : 'canton');
            let guard = 0;
            while (g.s.voyage && guard++ < 5000) g.advance(0.5);
        }
        return { storms: g.s.stats.storms, pirates: g.s.stats.pirates };
    });
    check(perils.storms + perils.pirates > 0, 'storms and pirates turn up', perils.storms + ' storms, ' + perils.pirates + ' pirates');

    // Save and reload.
    await run(() => { TW.game.paused = true; });
    const before = await run(() => ({ gold: Math.round(TW.game.s.gold), day: Math.floor(TW.game.s.day) }));
    await run(() => TW.game.save());
    await page.reload();
    await page.waitForFunction(() => window.TW && TW.ready);
    await page.click('[data-act="begin"]');
    const after = await run(() => ({ gold: Math.round(TW.game.s.gold), day: Math.floor(TW.game.s.day) }));
    check(after.gold === before.gold && after.day === before.day, 'the game is saved and restored', JSON.stringify(after));

    await page.click('[data-act="tab"][data-arg="prices"]');
    await sleep(250);
    await page.screenshot({ path: out('07-prices') });
    await page.click('[data-act="tab"][data-arg="log"]');
    await sleep(250);
    await page.screenshot({ path: out('08-log') });

    // Smaller window.
    await page.setViewport({ width: 1280, height: 720 });
    await sleep(400);
    await page.click('[data-act="tab"][data-arg="port"]');
    await sleep(250);
    await page.screenshot({ path: out('09-small') });
    await run(() => { TW.ui.selectPort('canton'); TW.ui.refresh(true); });
    await sleep(250);
    await page.screenshot({ path: out('10-small-plan') });
    const fits = await run(() => {
        const panel = document.getElementById('panel');
        return panel.scrollWidth <= panel.clientWidth + 1;
    });
    check(fits, 'the market table fits the side panel on a small screen');

    check(errors.length === 0, 'no errors in the page', errors.join(' | '));
    await browser.close();
    console.log(failures ? failures + ' FAILED' : 'All passed');
    process.exit(failures ? 1 : 0);
})();
