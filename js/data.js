window.TW = window.TW || {};

(function (TW) {
    'use strict';

    // Goods: base price in pounds per ton. Local prices are base x the port's factor x the market's mood.
    TW.GOODS = [
        { id: 'pepper', name: 'Pepper', base: 40 },
        { id: 'spices', name: 'Cloves & Nutmeg', base: 110 },
        { id: 'tea', name: 'Tea', base: 70 },
        { id: 'silk', name: 'Silk', base: 140 },
        { id: 'porcelain', name: 'Porcelain', base: 90 },
        { id: 'calico', name: 'Calico', base: 45 },
        { id: 'coffee', name: 'Coffee', base: 55 },
        { id: 'indigo', name: 'Indigo', base: 80 },
        { id: 'sugar', name: 'Sugar', base: 25 },
        { id: 'saltpetre', name: 'Saltpetre', base: 30 },
        { id: 'woollens', name: 'Woollens', base: 40 },
    ];
    TW.GOOD = Object.fromEntries(TW.GOODS.map((g) => [g.id, g]));

    // Ports. factors < 1: made here, cheap. factors > 1: wanted here, dear. Anything unlisted trades near base.
    // depth: how much the market can absorb; buying `depth` tons pushes the price up by a factor of e.
    // label: which side of the dot the name goes (l, r, t, b).
    TW.PORTS = [
        {
            id: 'london', name: 'London', lon: 0.3, lat: 51.45, label: 'l', depth: 420, yard: true,
            blurb: 'The Thames is crowded with masts. Every luxury of the East fetches a fortune here, and the looms of England turn out woollens by the bale.',
            f: { woollens: 0.55, pepper: 1.7, spices: 2.3, tea: 2.1, silk: 1.8, porcelain: 1.9, calico: 1.7, coffee: 1.8, indigo: 1.7, sugar: 1.5, saltpetre: 1.9 },
        },
        {
            id: 'lisbon', name: 'Lisbon', lon: -9.3, lat: 38.65, label: 'l', depth: 260,
            blurb: 'Sugar from Brazil fills the warehouses of the Tagus, and the old spice merchants still pay handsomely for the produce of the Indies.',
            f: { sugar: 0.7, woollens: 0.85, spices: 2.0, pepper: 1.7, porcelain: 1.6, silk: 1.6, tea: 1.4, coffee: 1.4, calico: 1.3 },
        },
        {
            id: 'cape', name: 'Cape Town', lon: 18.3, lat: -33.9, label: 'l', depth: 150, yard: true,
            blurb: 'A victualling station beneath Table Mountain. Small market, but every ship rounding the Cape puts in here.',
            f: { woollens: 1.3, sugar: 1.3, tea: 1.3, calico: 1.25, coffee: 1.2, porcelain: 1.15, saltpetre: 1.1 },
        },
        {
            id: 'zanzibar', name: 'Zanzibar', lon: 39.3, lat: -6.15, label: 'r', depth: 160,
            blurb: 'Clove plantations scent the whole island. The Swahili traders want Indian cloth above all else.',
            f: { spices: 0.6, calico: 1.6, porcelain: 1.3, indigo: 1.25, sugar: 1.2 },
        },
        {
            id: 'mocha', name: 'Mocha', lon: 43.15, lat: 13.3, label: 'l', depth: 160,
            blurb: 'The coffee port of Yemen. Beans come down from the highlands by camel; cloth and spices go back up.',
            f: { coffee: 0.35, calico: 1.5, spices: 1.4, indigo: 1.3, sugar: 1.3, porcelain: 1.3 },
        },
        {
            id: 'muscat', name: 'Muscat', lon: 58.7, lat: 23.65, label: 'r', depth: 190,
            blurb: 'Gateway to the Gulf. Persian silk arrives overland; the coffee houses of Persia and Arabia are never full enough.',
            f: { silk: 0.75, coffee: 1.5, sugar: 1.5, pepper: 1.4, porcelain: 1.4, calico: 1.3 },
        },
        {
            id: 'bombay', name: 'Bombay', lon: 72.75, lat: 18.9, label: 'l', depth: 360, yard: true,
            blurb: 'A fine natural harbour with a growing dockyard. Gujarat\'s weavers and dyers send calico and indigo down to the quays.',
            f: { calico: 0.6, indigo: 0.7, saltpetre: 0.85, pepper: 1.2, sugar: 1.4, porcelain: 1.4, tea: 1.3, spices: 1.5, woollens: 1.3, coffee: 1.3 },
        },
        {
            id: 'calicut', name: 'Calicut', lon: 75.7, lat: 11.25, label: 'l', depth: 200,
            blurb: 'The pepper coast of Malabar. Black pepper by the shipload, and ginger and cardamom besides.',
            f: { pepper: 0.4, spices: 0.9, calico: 1.2, sugar: 1.4, woollens: 1.2, porcelain: 1.3, silk: 1.3 },
        },
        {
            id: 'colombo', name: 'Colombo', lon: 79.8, lat: 6.95, label: 'l', depth: 200,
            blurb: 'Cinnamon gardens line the shore of Ceylon. Pepper is cheap and cloth is wanted.',
            f: { spices: 0.6, pepper: 0.75, coffee: 0.85, calico: 1.4, sugar: 1.3, porcelain: 1.3, woollens: 1.2 },
        },
        {
            id: 'madras', name: 'Madras', lon: 80.35, lat: 13.1, label: 'r', depth: 300, yard: true,
            blurb: 'Fort St George and the Coromandel coast, home of the finest painted chintz and calico in the world.',
            f: { calico: 0.5, indigo: 0.8, spices: 1.5, pepper: 1.2, porcelain: 1.4, sugar: 1.3, silk: 1.3 },
        },
        {
            id: 'calcutta', name: 'Calcutta', lon: 88.1, lat: 21.75, label: 't', depth: 360, yard: true,
            blurb: 'Up the Hooghly lies the wealth of Bengal: indigo, saltpetre for the world\'s gunpowder, sugar, raw silk and cloth.',
            f: { indigo: 0.5, saltpetre: 0.4, sugar: 0.6, silk: 0.8, calico: 0.7, spices: 1.5, porcelain: 1.5, tea: 1.4, woollens: 1.2, pepper: 1.3, coffee: 1.3 },
        },
        {
            id: 'malacca', name: 'Malacca', lon: 102.2, lat: 2.15, label: 'r', depth: 250,
            blurb: 'Every ship between India and China passes through the strait. Pepper and spices change hands here for Indian cloth.',
            f: { pepper: 0.75, spices: 0.8, calico: 1.6, porcelain: 1.3, indigo: 1.2, silk: 1.3, saltpetre: 1.2 },
        },
        {
            id: 'batavia', name: 'Batavia', lon: 106.8, lat: -6.05, label: 'b', depth: 300, yard: true,
            blurb: 'Canals and warehouses in the Dutch style. Java\'s sugar, coffee and pepper are shipped out by the ton.',
            f: { sugar: 0.45, coffee: 0.6, pepper: 0.65, calico: 1.6, woollens: 1.4, silk: 1.3, porcelain: 1.3, indigo: 1.3, tea: 1.2 },
        },
        {
            id: 'banda', name: 'Banda', lon: 129.9, lat: -4.55, label: 'r', depth: 120,
            blurb: 'Tiny volcanic islands at the end of the world, and the only place on earth where nutmeg grows. They will pay well for anything.',
            f: { spices: 0.25, calico: 1.9, porcelain: 1.6, sugar: 1.5, silk: 1.5, woollens: 1.4, indigo: 1.4, saltpetre: 1.3, tea: 1.3, coffee: 1.3, pepper: 1.2 },
        },
        {
            id: 'manila', name: 'Manila', lon: 120.85, lat: 14.55, label: 'r', depth: 200,
            blurb: 'The galleons sail from here to Acapulco laden with Chinese goods, so silk and porcelain are always in demand.',
            f: { sugar: 0.6, silk: 1.7, porcelain: 1.6, spices: 1.4, calico: 1.4, tea: 1.3 },
        },
        {
            id: 'canton', name: 'Canton', lon: 113.55, lat: 22.6, label: 'l', depth: 420, yard: true,
            blurb: 'The great market of China, through the Hong merchants. Tea, silk and porcelain without end, if you can pay.',
            f: { tea: 0.35, silk: 0.5, porcelain: 0.35, sugar: 0.9, pepper: 1.6, spices: 1.6, calico: 1.5, indigo: 1.3, saltpetre: 1.4, woollens: 1.15, coffee: 1.2 },
        },
        {
            id: 'nagasaki', name: 'Nagasaki', lon: 129.8, lat: 32.7, label: 'l', depth: 150,
            blurb: 'The one door into Japan, a tiny trading island in the bay. Fine Imari porcelain out; silk and sugar wanted desperately.',
            f: { porcelain: 0.65, tea: 0.75, silk: 1.8, sugar: 1.8, spices: 1.5, indigo: 1.4, calico: 1.4, pepper: 1.4, woollens: 1.4, saltpetre: 1.3 },
        },
    ];
    TW.PORT = Object.fromEntries(TW.PORTS.map((p) => [p.id, p]));

    // Ship upgrades. Each list is the tiers in order; tier 0 is what you start with.
    TW.UPGRADES = {
        hold: {
            name: 'Cargo hold',
            unit: (t) => TW.int(t.cap) + ' tons',
            tiers: [
                { name: 'Pinnace hold', cap: 50, cost: 0 },
                { name: 'Deepened hold', cap: 80, cost: 2500 },
                { name: 'Lengthened keel', cap: 120, cost: 6000 },
                { name: 'Second deck', cap: 180, cost: 15000 },
                { name: 'Merchantman hull', cap: 260, cost: 40000 },
                { name: 'East Indiaman hull', cap: 380, cost: 100000 },
                { name: 'Great ship hull', cap: 550, cost: 250000 },
                { name: 'Three-decker', cap: 800, cost: 650000 },
                { name: 'Leviathan', cap: 1200, cost: 1600000 },
                { name: 'Floating warehouse', cap: 1800, cost: 4000000 },
                { name: 'Wonder of the Seas', cap: 2600, cost: 10000000 },
            ],
        },
        sails: {
            name: 'Sails & rigging',
            unit: (t) => t.speed + ' miles/day',
            tiers: [
                { name: 'Patched canvas', speed: 100, cost: 0 },
                { name: 'New canvas', speed: 120, cost: 2000 },
                { name: 'Topsails', speed: 140, cost: 5000 },
                { name: 'Topgallants', speed: 165, cost: 12000 },
                { name: 'Royals', speed: 190, cost: 30000 },
                { name: 'Studding sails', speed: 220, cost: 75000 },
                { name: 'Copper-sheathed hull', speed: 255, cost: 180000 },
                { name: 'Skysails', speed: 295, cost: 450000 },
                { name: 'Clipper lines', speed: 340, cost: 1100000 },
            ],
        },
        guns: {
            name: 'Guns',
            unit: (t) => (t.guns ? t.guns + ' guns' : 'unarmed'),
            tiers: [
                { name: 'Unarmed', guns: 0, cost: 0 },
                { name: 'Swivel guns', guns: 2, cost: 800 },
                { name: 'Light battery', guns: 6, cost: 2500 },
                { name: 'Six-pounders', guns: 12, cost: 7000 },
                { name: 'Nine-pounders', guns: 20, cost: 20000 },
                { name: 'Twelve-pounders', guns: 28, cost: 55000 },
                { name: 'Gun deck', guns: 40, cost: 150000 },
                { name: 'Ship of force', guns: 56, cost: 400000 },
            ],
        },
    };
    // Chance of beating off pirates at each guns tier.
    TW.repelChance = (tier) => Math.min(0.95, 0.12 + tier * 0.12);

    // Waters where trouble is more likely. Radius in degrees.
    TW.PIRATE_ZONES = [
        { name: 'Pirates', lon: 48, lat: 12.8, r: 3.5 },
        { name: 'Pirates', lon: 72.5, lat: 14, r: 3.5 },
        { name: 'Pirates', lon: 100.5, lat: 3.5, r: 3.2 },
        { name: 'Pirates', lon: 118.5, lat: 8.5, r: 3.5 },
        { name: 'Pirates', lon: 113, lat: 17, r: 3.2 },
    ];
    TW.STORM_ZONES = [
        { name: 'Cape of Storms', lon: 21, lat: -37, r: 7 },
        { name: 'Bay of Bengal cyclones', lon: 88, lat: 15, r: 5 },
    ];

    // Titles by net worth.
    TW.TITLES = [
        [0, 'Pedlar'],
        [5e3, 'Petty Trader'],
        [2e4, 'Trader'],
        [1e5, 'Merchant'],
        [5e5, 'Master Merchant'],
        [2e6, 'Merchant Adventurer'],
        [1e7, 'Nabob'],
        [5e7, 'Merchant Prince'],
        [2.5e8, 'Magnate of the Indies'],
        [1e9, 'Lord of the Seven Seas'],
        [1e10, 'Owner of Half the World'],
    ];

    // Narrow straits the land mask can close up at our grid size. Kept open for ships.
    TW.CHANNELS = [
        [[-6.5, 35.95], [-4.5, 36.0]], // Gibraltar
        [[0.8, 50.3], [2.2, 51.2]], // Dover
        [[42.9, 12.0], [43.6, 13.0]], // Bab-el-Mandeb
        [[56.2, 26.0], [56.8, 26.7]], // Hormuz
        [[101.5, 2.6], [103.6, 1.2], [104.6, 1.2]], // Malacca / Singapore Strait
        [[105.8, -6.3], [105.6, -5.7]], // Sunda Strait
        [[119.8, 21.5], [121.5, 20.0]], // Luzon Strait
        [[121.3, 14.5], [120.6, 14.55]], // Manila Bay
        [[113.55, 22.6], [113.6, 22.1]], // Pearl River mouth
        [[88.1, 21.75], [88.1, 21.3]], // Hooghly mouth
        [[129.75, 32.7], [129.6, 32.6]], // Nagasaki bay
        [[0.3, 51.45], [1.3, 51.45]], // Thames
    ];
})(window.TW);
