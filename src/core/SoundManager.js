/**
 * SoundManager – handles BGM looping and one-shot SFX.
 * Sounds are loaded from the project root at runtime.
 */
export default class SoundManager {
    constructor() {
        this.ctx = null;
        this._buffers = {};
        this._bgmSource = null;
        this._bgmBuffer = null;
        this._sfxVol = 0.8;
        this._bgmVol = 0.35;
        this._runSource = null;
        this._running = false;
        this._muted = false;
    }

    async init() {
        // Create AudioContext on first user gesture
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this._masterGain = this.ctx.createGain();
        this._masterGain.gain.value = 1.0;
        this._masterGain.connect(this.ctx.destination);

        const files = [
            ['bgm', '/bgm.mp3'],
            ['kill', '/kill.mp3'],
            ['run', '/run.mp3'],
        ];

        await Promise.all(files.map(async ([key, url]) => {
            try {
                const res = await fetch(url);
                const ab = await res.arrayBuffer();
                this._buffers[key] = await this.ctx.decodeAudioData(ab);
            } catch (e) {
                console.warn(`Sound "${key}" failed to load:`, e);
            }
        }));
    }

    _play(key, loop = false, vol = 1.0) {
        if (!this.ctx || !this._buffers[key] || this._muted) return null;
        if (this.ctx.state === 'suspended') this.ctx.resume();

        const source = this.ctx.createBufferSource();
        source.buffer = this._buffers[key];
        source.loop = loop;

        const gain = this.ctx.createGain();
        gain.gain.value = vol;
        source.connect(gain);
        gain.connect(this._masterGain);
        source.start(0);
        return source;
    }

    playBGM() {
        if (this._bgmSource) { this._bgmSource.stop(); this._bgmSource = null; }
        this._bgmSource = this._play('bgm', true, this._bgmVol);
    }

    stopBGM() {
        if (this._bgmSource) {
            try { this._bgmSource.stop(); } catch (_) { }
            this._bgmSource = null;
        }
    }

    playKill() {
        this._play('kill', false, this._sfxVol);
    }

    startRun() {
        if (this._running) return;
        this._running = true;
        this._runSource = this._play('run', true, 0.4);
    }

    stopRun() {
        if (!this._running) return;
        this._running = false;
        try { if (this._runSource) this._runSource.stop(); } catch (_) { }
        this._runSource = null;
    }

    mute(val) {
        this._muted = val;
        if (this._masterGain) this._masterGain.gain.value = val ? 0 : 1;
    }

    /** Resume AudioContext after user gesture */
    resume() {
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }
}
