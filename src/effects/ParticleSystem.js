export default class ParticleSystem {
    constructor() {
        this.particles = [];
        this.maxParticles = 200; // Hard cap for performance
    }

    emit(x, y, type, count = 5) {
        if (type === 'slash' || type === 'dash_trail') count = 1;
        if (type === 'dust') count = 3;

        for (let i = 0; i < count; i++) {
            if (this.particles.length >= this.maxParticles) break;
            this.particles.push(this.createParticle(x, y, type));
        }
    }

    createParticle(x, y, type, extra = {}) {
        switch (type) {
            case 'blood':
                return { x, y, vx: (Math.random() - 0.5) * 12, vy: (Math.random() - 0.8) * 12, life: 0.8, color: '#f00', gravity: 0.4, size: 2 + Math.random() * 3, type: 'blood' };
            case 'enemy_gib':
                return { x, y, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 1) * 18, life: 1.2, color: '#d00', gravity: 0.6, size: 4 + Math.random() * 6, type: 'gib', rot: Math.random() * 6.28 };
            case 'dash_trail':
                return { x, y, vx: extra.vx || 0, vy: extra.vy || 0, life: 0.5, color: '#0ff', gravity: 0, size: 20 + Math.random() * 15, type: 'dash_trail', rot: Math.atan2(extra.vy || 0, extra.vx || 1) };
            case 'slash':
                return { x, y, vx: 0, vy: 0, life: 0.2, color: '#fff', gravity: 0, size: 45, type: 'slash', rot: extra.rot || (Math.random() * 6.28) };
            case 'dust':
                return { x, y, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 3, life: 0.5, color: '#888', gravity: -0.05, size: 2 + Math.random() * 3, type: 'dust' };
            default:
                return { x, y, vx: 0, vy: 0, life: 0.5, color: '#fff', gravity: 0, size: 2, type: 'default' };
        }
    }

    update(dt, game) {
        const s = dt / 16.67; // Scale to 60fps baseline

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * s;
            p.y += p.vy * s;
            p.vy += p.gravity * s;
            p.life -= 0.02 * s; // Slightly longer life

            if (p.type === 'gib' && p.y > 600) {
                p.y = 600;
                p.vy *= -0.4;
                p.vx *= 0.6;
            }

            if (p.life <= 0) {
                // Swap-remove for speed (no splice)
                this.particles[i] = this.particles[this.particles.length - 1];
                this.particles.pop();
            }
        }
    }

    draw(ctx) {
        if (this.particles.length === 0) return;
        ctx.save();

        for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];
            const alpha = Math.max(0, p.life);
            if (alpha < 0.01) continue;

            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;

            if (p.type === 'gib') {
                const hs = p.size / 2;
                ctx.fillRect(p.x - hs, p.y - hs, p.size, p.size);
            } else if (p.type === 'slash') {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot || 0);

                // Add inner glow to slash
                ctx.shadowBlur = 15;
                ctx.shadowColor = '#fff';

                ctx.beginPath();
                ctx.moveTo(-p.size, 0);
                ctx.quadraticCurveTo(0, -p.size * 0.8, p.size, 0); // Deeper curve
                ctx.quadraticCurveTo(0, p.size * 0.2, -p.size, 0);
                ctx.fill();
                ctx.restore();
            } else if (p.type === 'dash_trail') {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.beginPath();
                // Draw an elongated speed line
                ctx.ellipse(0, 0, p.size * alpha, p.size * alpha * 0.2, 0, 0, 6.28);
                ctx.fill();
                ctx.restore();
            } else {
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size, 0, 6.28);
                ctx.fill();
            }
        }

        ctx.restore();
    }
}
