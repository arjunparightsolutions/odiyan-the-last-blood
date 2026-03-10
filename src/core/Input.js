export default class Input {
    constructor() {
        this.keys = {};

        window.addEventListener('keydown', (e) => {
            this.keys[e.code] = true;
            // Prevent browser scroll on space/arrows
            if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
                e.preventDefault();
            }
        });

        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });

        // Touch controls mapping
        this._setupTouch('tb-left', 'ArrowLeft');
        this._setupTouch('tb-right', 'ArrowRight');
        this._setupTouch('tb-jump', 'Space');
        this._setupTouch('tb-attack', 'KeyF');
        this._setupTouch('tb-dash', 'ShiftLeft');
        this._setupTouch('tb-bull', 'KeyQ');
        this._setupTouch('tb-tele', 'KeyE');
    }

    _setupTouch(id, code) {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.keys[code] = true;
        }, { passive: false });
        el.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.keys[code] = false;
        }, { passive: false });
        el.addEventListener('touchcancel', () => {
            this.keys[code] = false;
        });
    }

    isDown(code) {
        return !!this.keys[code];
    }
}
