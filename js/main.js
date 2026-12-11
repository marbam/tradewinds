window.TW = window.TW || {};

(function (TW) {
    'use strict';

    function boot() {
        TW.nav.build();
        TW.game.start(false);
        TW.render.init(document.getElementById('map'));
        TW.ui.init();
        TW.ui.refresh(true);

        let last = performance.now();
        function frame(now) {
            const dt = (now - last) / 1000;
            last = now;
            TW.game.update(dt);
            TW.render.draw(now / 1000);
            TW.ui.refresh(false);
            requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);

        let resizeTimer = null;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => TW.render.resize(), 120);
        });
        window.addEventListener('beforeunload', () => TW.game.save());
        TW.ready = true;
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})(window.TW);
