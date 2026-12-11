# Trade Winds

A real-time merchant trading game in plain HTML and JavaScript. It's 1700, and you have a small ship, £1,500 and a chart running from London round the Cape of Good Hope to Canton, Nagasaki and the Spice Islands. Buy cheap, sail far, sell dear.

## Play

**Play online at [marbam.github.io/tradewinds](https://marbam.github.io/tradewinds/).**

Or double-click `index.html` to play locally. No server, build step or install. The game saves itself in the browser (localStorage), separately for the online and local copies.

| Control | Action |
| --- | --- |
| Click a port | Plan a voyage there and compare its prices with where you are |
| Set sail (or double-click a port) | Go |
| Space | Pause / resume |
| 1 to 4 | Speed 1×, 2×, 4×, 8× |
| Esc | Cancel the planned voyage |

## How it works

- **17 ports**, each with its own goods. Each port makes some goods cheaply (pepper in Calicut, tea and porcelain in Canton, nutmeg in Banda, woollens in London) and pays well for others.
- **11 goods.** Prices drift every day, and news ("A bumper season for sugar around Batavia...") can push a price up or down for a couple of months.
- **Markets push back.** Buying raises the price as you go and selling lowers it, and both ease back over a few weeks. A big hold dumped into one small market won't fetch much, so spread a big cargo across several goods or ports.
- **Real-time voyages.** The ship sails round the coasts on the chart, and the time a voyage takes depends on your sails. You can change course mid-voyage by clicking another port.
- **Shipyards** (⚓ in the price list, filled dots on the chart) at London, Cape Town, Bombay, Madras, Calcutta, Batavia and Canton sell a bigger hold (50 up to 2,600 tons), faster sails (100 up to 340 miles a day) and guns.
- **Perils at sea** (can be turned off in the Ship tab): storms, worst round the Cape, can delay you and spoil some cargo. Pirates lurk in the marked waters, and the more guns you carry, the more often you beat them off.
- **Ranks** run from Pedlar to Owner of Half the World as your fortune grows. There's no end; play until the numbers get silly.

## Tests

```
npm install
npm test
```

Runs a headless-Chrome smoke test (needs Chrome at the default path). It checks every route between ports stays at sea, then trading, a voyage, upgrades, changing course, years of price drift, perils and save/restore. Screenshots go to `tests/shots/`.

## Map data

Coastlines come from Natural Earth (public domain) via the `world-atlas` npm package. `npm run build-map` regenerates `js/mapdata.js`. The game itself only reads that generated file.
