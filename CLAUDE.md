# CLAUDE.md

Guidance for Claude Code (and anyone else) working on this repo.

## Project

**Trade Winds** is the owner's own real-time trading game. It's inspired by a half-remembered flash game from their school days about East India trading: a map of ports, one ship sailing between them in real time, buy/sell prices that fluctuate, and ship upgrades. It's an original game in that style with its own ports, goods and art (all drawn in code). It runs locally on Windows by opening `index.html`, and is also hosted on GitHub Pages at https://marbam.github.io/tradewinds/ (served from `main`, so pushing updates it). The player is an adult. There's no win state; the fun is watching the fortune grow.

## Running and testing

- **Play:** double-click `index.html`. No server, build step or install.
- **Test:** `npm install` once, then `npm test`. This runs `tests/smoke.js` with puppeteer-core and the installed Chrome, using `?seed=1`. It checks that all port-to-port routes exist and never cross land, then trading, voyages, upgrades, changing course, long-run price bounds, perils and save/restore. Screenshots go to `tests/shots/` (gitignored). Look at them after visual changes.
- `package.json` exists only for dev tooling (tests and the map build). The game must keep working with no npm install.

## Architecture

Plain scripts loaded with `<script>` tags (no modules, so `file://` works), all on the global `TW` namespace. `TW.game` is exposed for the console and the test.

- `js/util.js`: seeded RNG, safe `localStorage`, Mercator chart projection (`TW.fx`/`TW.fy`, `TW.along` for points on a drawn line), nautical-mile distance, formatting.
- `js/mapdata.js`: **generated** by `tools/build-map.js` from Natural Earth 1:50m land. Don't edit by hand. Eurasia crosses the date line, so the build shifts far-west points by +360°.
- `js/data.js`: goods, ports (price factors, market depth, shipyards, label side), upgrade tiers, pirate/storm zones, titles, and `CHANNELS`, straits kept open in the nav grid.
- `js/nav.js`: rasterises land into a quarter-degree sea grid, floods from the Indian Ocean (so lakes and the Caspian don't count), runs Dijkstra with a coast penalty, then straightens the path with an exact grid walk. Routes from each port are cached.
- `js/market.js`: price model. Middle price = base × port factor × e^(mood + pressure) × news events. Buying/selling moves pressure by q/depth, so trade cost is the integral (closed form). Daily tick drifts mood, eases pressure and sometimes starts news.
- `js/game.js`: state, trading, shipyard, voyages, perils, titles, save. `advance(days)` steps through day boundaries exactly; 1 real second = 2 days at 1×.
- `js/render.js`: chart drawing. Background (sea, land with coast ripples, labels, zones, compass, cartouche) is cached; ports, routes and the ship are drawn each frame.
- `js/ui.js`: header, side panel tabs (Port, Ship, Prices, Log), toasts, intro. Panels re-render from HTML strings only when they change, and actions fire on `pointerdown` so a redraw can't swallow a click.
- `js/sound.js`: Web Audio effects.

## Design decisions

- One ship, upgraded, as in the original. No fleets.
- Live prices for every port are visible (the Prices tab). The risk is that they move while you sail.
- The clock pauses when the ship reaches port (on by default, the owner asked for it; switchable in the Ship tab). Setting sail restarts it.
- Perils are on by default but can be switched off. Pirates take a share of the cargo, never money; storms delay and sometimes spoil one good.
- No Suez (it's 1700): Europe to Asia goes round the Cape, which makes London the big, slow, lucrative market.

## Git

Don't add a `Co-Authored-By` or other Claude attribution lines to commits.
