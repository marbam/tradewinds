window.TW = window.TW || {};

(function (TW) {
    'use strict';

    // Small Web Audio sound effects. No files.
    let ac = null;
    const ctx = () => {
        if (!ac) {
            try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
        }
        if (ac.state === 'suspended') ac.resume();
        return ac;
    };

    function tone(freq, start, dur, type, vol, slideTo) {
        const a = ctx();
        if (!a) return;
        const t0 = a.currentTime + start;
        const o = a.createOscillator(), g = a.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t0);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g).connect(a.destination);
        o.start(t0);
        o.stop(t0 + dur + 0.05);
    }

    function noise(start, dur, vol, lowpass) {
        const a = ctx();
        if (!a) return;
        const t0 = a.currentTime + start;
        const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
        const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
        src.buffer = buf;
        f.type = 'lowpass';
        f.frequency.value = lowpass;
        g.gain.value = vol;
        src.connect(f).connect(g).connect(a.destination);
        src.start(t0);
    }

    const SOUNDS = {
        buy() { tone(1400, 0, 0.08, 'triangle', 0.08); tone(1900, 0.05, 0.1, 'triangle', 0.06); },
        sell() { tone(1800, 0, 0.08, 'triangle', 0.08); tone(2400, 0.06, 0.08, 'triangle', 0.07); tone(3000, 0.12, 0.12, 'triangle', 0.05); },
        sail() { noise(0, 0.6, 0.12, 700); },
        arrive() { tone(880, 0, 0.9, 'sine', 0.12); tone(880, 0.35, 0.9, 'sine', 0.1); },
        upgrade() { for (let i = 0; i < 3; i++) noise(i * 0.12, 0.08, 0.25, 2500); },
        storm() { noise(0, 1.6, 0.25, 400); tone(60, 0, 1.2, 'sine', 0.15, 40); },
        pirates() { noise(0, 0.5, 0.5, 300); tone(90, 0, 0.4, 'sine', 0.3, 40); noise(0.35, 0.5, 0.35, 300); },
        title() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.35, 'triangle', 0.09)); },
    };

    TW.sound = {
        play(name) {
            if (!TW.game.s || !TW.game.s.settings.sound || !SOUNDS[name]) return;
            try { SOUNDS[name](); } catch (e) { /* never break the game over a sound */ }
        },
    };
})(window.TW);
