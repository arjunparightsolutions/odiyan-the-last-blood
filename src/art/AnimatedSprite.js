export default class AnimatedSprite {
    constructor(image, frameTime = 0.1, looping = true) {
        this.image = image;
        this.frameTime = frameTime;
        this.looping = looping;
        this.currentFrame = 0;
        this.timer = 0;
        this.finished = false;

        if (image && image.width && image.height) {
            this.frameHeight = image.height;
            this.frameWidth = image.height; // Assume square frames
            this.numFrames = Math.max(1, Math.floor(image.width / this.frameWidth));
        } else {
            this.frameWidth = 0;
            this.frameHeight = 0;
            this.numFrames = 1;
        }

        // Single shared offscreen canvas for tinting (created once, reused)
        this._oc = null;
        this._octx = null;
        this._ocW = 0;
        this._ocH = 0;
    }

    update(dt) {
        if (this.finished || !this.image) return;
        if (this.frameWidth === 0) this._initDims();

        this.timer += dt * 0.001;
        if (this.timer >= this.frameTime) {
            this.timer -= this.frameTime;
            this.currentFrame++;
            if (this.currentFrame >= this.numFrames) {
                this.currentFrame = this.looping ? 0 : this.numFrames - 1;
                if (!this.looping) this.finished = true;
            }
        }
    }

    _initDims() {
        if (!this.image || !this.image.width) return;
        this.frameHeight = this.image.height;
        this.frameWidth = this.image.height;
        this.numFrames = Math.max(1, Math.floor(this.image.width / this.frameWidth));
    }

    reset() {
        this.currentFrame = 0;
        this.timer = 0;
        this.finished = false;
    }

    draw(ctx, x, y, w, h, dir, tint) {
        if (!this.image || this.frameWidth === 0) return;
        const sx = this.currentFrame * this.frameWidth;

        if (tint) {
            // Use offscreen canvas to apply tint without nuking main canvas
            const dw = Math.ceil(w);
            const dh = Math.ceil(h);

            if (!this._oc || this._ocW < dw || this._ocH < dh) {
                this._oc = document.createElement('canvas');
                this._oc.width = dw;
                this._oc.height = dh;
                this._octx = this._oc.getContext('2d', { willReadFrequently: false });
                this._ocW = dw;
                this._ocH = dh;
            }

            const oc = this._octx;
            oc.clearRect(0, 0, dw, dh);

            oc.save();
            if (dir === -1) {
                oc.translate(dw, 0);
                oc.scale(-1, 1);
            }
            oc.drawImage(this.image, sx, 0, this.frameWidth, this.frameHeight, 0, 0, dw, dh);
            oc.restore();

            oc.globalCompositeOperation = 'source-in';
            oc.fillStyle = tint;
            oc.fillRect(0, 0, dw, dh);
            oc.globalCompositeOperation = 'source-over';

            ctx.drawImage(this._oc, Math.round(x), Math.round(y));
        } else {
            ctx.save();
            const cx = x + w / 2;
            const cy = y + h / 2;
            ctx.translate(Math.round(cx), Math.round(cy));
            ctx.scale(dir, 1);
            ctx.drawImage(this.image, sx, 0, this.frameWidth, this.frameHeight, -w / 2, -h / 2, w, h);
            ctx.restore();
        }
    }
}
