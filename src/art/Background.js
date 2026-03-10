export default class Background {
    constructor(width, height) {
        this.width = width;
        this.height = height;

        this.staticCanvas = document.createElement('canvas');
        this.staticCanvas.width = width + 400;
        this.staticCanvas.height = height;
        this.staticCtx = this.staticCanvas.getContext('2d');

        this.generateStaticLayer();
        this.drones = [];
    }

    generateStaticLayer() {
        const ctx = this.staticCtx;
        const w = this.staticCanvas.width;
        const h = this.staticCanvas.height;

        // Twilight Gradient: Deep Purple -> Burning Orange
        const gradient = ctx.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, '#2d1b4e'); // Deep Purple
        gradient.addColorStop(0.6, '#a62968'); // Mid tone
        gradient.addColorStop(1, '#ff7b00'); // Burning Orange
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, w, h);

        // Distant Cyber-Pillars (Parallax layer 1 baked)
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        for (let i = 0; i < w; i += 100) {
            const H = Math.random() * 300;
            ctx.fillRect(i, h - H, 40, H);
        }

        // Fractal Trees
        ctx.strokeStyle = '#050505'; // Near black
        ctx.lineWidth = 3;
        for (let x = 0; x < w; x += Math.random() * 200 + 150) {
            this.drawFractalTree(ctx, x, h, 120 + Math.random() * 80, -Math.PI / 2, 6);
        }
    }

    drawFractalTree(ctx, x, y, len, angle, width) {
        if (len < 10) return;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(len / 2, (Math.random() - 0.5) * 10, 0, -len);
        ctx.lineWidth = width;
        ctx.stroke();

        ctx.translate(0, -len);

        const subLen = len * 0.75;
        const subW = width * 0.7;

        if (Math.random() > 0.3) {
            ctx.save();
            ctx.rotate(0.3);
            this.drawFractalTree(ctx, 0, 0, subLen, 0, subW);
            ctx.restore();
        }
        ctx.save();
        ctx.rotate(-0.3);
        this.drawFractalTree(ctx, 0, 0, subLen, 0, subW);
        ctx.restore();

        ctx.restore();
    }

    update(dt) { }

    draw(ctx, game) {
        // Simple parallax
        // Assume game has viewport X
        const cameraX = game.cameraX || 0;
        const scrollX = -cameraX * 0.1;

        const layerW = this.staticCanvas.width;
        const offsetX = scrollX % layerW;

        ctx.drawImage(this.staticCanvas, offsetX, 0);
        ctx.drawImage(this.staticCanvas, offsetX + layerW, 0);
        ctx.drawImage(this.staticCanvas, offsetX - layerW, 0);
    }
}
