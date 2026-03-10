export default class Terrain {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.groundLevel = 500;
        this.points = [];
        this.generateTerrain();
    }

    generateTerrain() {
        // Simple 1D noise simulation: superposition of sine waves
        for (let x = 0; x <= this.width; x += 10) {
            const y = this.getNoise(x);
            this.points.push({ x, y: this.groundLevel + y });
        }
    }

    getNoise(x) {
        // Combining frequencies
        return Math.sin(x * 0.01) * 20 +
            Math.sin(x * 0.05) * 5 +
            Math.sin(x * 0.1) * 2;
    }

    // Determine ground height at specific X for collisions
    getHeightAt(x) {
        const normalizedX = Math.max(0, Math.min(x, this.width));
        return this.groundLevel + this.getNoise(normalizedX);
    }

    draw(ctx) {
        ctx.fillStyle = '#000000';
        ctx.beginPath();

        // Start bottom-left
        ctx.moveTo(0, this.height);

        // Draw entire world terrain
        // Since we are translating the context, we draw continuously.
        for (let x = 0; x <= this.width; x += 20) {
            const groundY = this.getHeightAt(x);
            if (x === 0) ctx.lineTo(x, this.height);
            ctx.lineTo(x, groundY);
        }

        ctx.lineTo(this.width, this.height);
        ctx.closePath();
        ctx.fill();
    }
}
