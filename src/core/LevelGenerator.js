/**
 * LevelGenerator – Infinite Streaming Runner
 * ─────────────────────────────────────────────────────────────────────────
 * Chunks are generated on-demand as the hero advances.
 * Old chunks behind the camera are culled to keep memory flat.
 *
 * TOTAL DISTANCE: sector 0 → 1000 (heroX 0 → 100 000 px)
 * BOSS GATES (arenas, ~1 000 px long) added at:
 *   Sector  200  →  x = 20 000   Boss 1 Arena
 *   Sector  400  →  x = 40 000   Boss 2 Arena
 *   Sector  600  →  x = 60 000   Boss 3 Arena
 *   Sector  800  →  x = 80 000   Boss 4 Arena
 *   Sector 1000  →  x = 100 000  Final MegaBoss Arena  → triggers Victory
 */
export default class LevelGenerator {
    constructor() {
        this.platforms = [];
        this.hazards = [];
        this.enemiesToSpawn = [];

        this.GROUND_Y = 460;
        this.LEVEL_END = 100_000;      // sector 1000
        this._builtUpTo = 0;            // rightmost X built
        this._bossGates = new Set([20_000, 40_000, 60_000, 80_000, 100_000]);
        this._bossesSpawned = new Set();

        // Sector theme cycling (5 themes)
        this._chunkCount = 0;

        // Seed intro
        this._addGround(0, 1200);       // safe start
        this._builtUpTo = 1200;
    }

    /* ─── public API ──────────────────────────────────────────────────── */

    /** Call every frame – generates ahead of hero, culls behind. */
    extend(heroX) {
        const lookAhead = 3500;
        while (this._builtUpTo < Math.min(heroX + lookAhead, this.LEVEL_END + 2000)) {
            this._buildChunk();
        }
        this._cull(heroX - 2000);
    }

    /** Boss-arena trigger: returns the boss type string if heroX just crossed
     *  a gate, else null. Marks gate as consumed so it only fires once. */
    checkBossGate(heroX) {
        for (const gx of this._bossGates) {
            if (!this._bossesSpawned.has(gx) && heroX >= gx - 50) {
                this._bossesSpawned.add(gx);

                // Build the boss arena starting at gx
                const saved = this._builtUpTo;
                this._builtUpTo = gx;
                this._addBossArena(gx);
                // Continue building after arena
                if (this._builtUpTo < saved) this._builtUpTo = saved;

                const isFinal = gx === this.LEVEL_END;
                return isFinal ? 'MegaBoss' : ['Boss 1', 'Boss 2', 'EliteGuard', 'Boss 2', 'Boss 1'][
                    [...this._bossesSpawned].indexOf(gx)
                ];
            }
        }
        return null;
    }

    /* ─── chunk builder ───────────────────────────────────────────────── */

    _buildChunk() {
        const theme = this._chunkCount % 5;
        const diff = Math.min(this._builtUpTo / this.LEVEL_END, 0.95);
        this._chunkCount++;

        switch (theme) {
            case 0: this._chunkSlums(diff); break;
            case 1: this._chunkCanal(diff); break;
            case 2: this._chunkTemple(diff); break;
            case 3: this._chunkCanopy(diff); break;
            case 4: this._chunkCitadel(diff); break;
        }
    }

    /* ─── themes ──────────────────────────────────────────────────────── */

    _chunkSlums(diff) {
        const w = 700 + Math.random() * 400;
        const x = this._builtUpTo;
        this._addGround(x, w);
        this._addEnemies(x + w * 0.2, 1 + Math.floor(diff * 3), diff);
        this._addEnemies(x + w * 0.6, 1 + Math.floor(diff * 2), diff);
        if (diff > 0.3) this._addSaw(x + w * 0.45, 0, 110, 2.5);
        if (diff > 0.6) this._addSaw(x + w * 0.75, 0, 80, 3.2);
        this._builtUpTo = x + w;
    }

    _chunkCanal(diff) {
        const x = this._builtUpTo;
        this._addGround(x, 220);

        // Spike strip
        for (let sx = 12; sx < 280; sx += 28) {
            this.hazards.push({ x: x + sx, y: this.GROUND_Y - 18, width: 24, height: 18, type: 'spike' });
        }

        // Walkway
        this.platforms.push({
            x: x + 30, y: this.GROUND_Y - 110, width: 250, height: 14,
            isMoving: false, startX: x + 30, startY: this.GROUND_Y - 110, moveDist: 0, moveSpeed: 0, isVertical: false, moveDir: 1
        });

        // Moving mid-platform
        if (diff > 0.3) {
            const mx = x + 100;
            this.platforms.push({
                x: mx, y: this.GROUND_Y - 165, width: 90, height: 14,
                isMoving: true, startX: mx, startY: this.GROUND_Y - 165, moveDist: 90, moveSpeed: 1.5, isVertical: false, moveDir: 1
            });
        }
        this._addEnemies(x + 130, 1 + Math.floor(diff * 2), diff);
        this._builtUpTo = x + 300;
        this._addGround(this._builtUpTo, 200);
        this._builtUpTo += 200;
    }

    _chunkTemple(diff) {
        const x = this._builtUpTo;
        const steps = 3 + Math.floor(diff * 3);
        this._addGround(x, 180);

        for (let i = 0; i < steps; i++) {
            const px = x + 80 + i * 120;
            const py = this.GROUND_Y - (i + 1) * 85;
            this.platforms.push({
                x: px, y: py, width: 110, height: 14,
                isMoving: false, startX: px, startY: py, moveDist: 0, moveSpeed: 0, isVertical: false, moveDir: 1
            });
            if (i === steps - 1) this._addEnemies(px + 20, 1, diff);
        }

        // Top platform
        const topX = x + 80 + steps * 120;
        const topY = this.GROUND_Y - steps * 85;
        this.platforms.push({
            x: topX, y: topY, width: 300, height: 14,
            isMoving: false, startX: topX, startY: topY, moveDist: 0, moveSpeed: 0, isVertical: false, moveDir: 1
        });
        this._addEnemies(topX + 40, 1 + Math.floor(diff * 2), diff);

        if (diff > 0.4) {
            this.hazards.push({
                x: topX + 150, y: topY - 200, width: 30, height: 30,
                type: 'pendulum', length: 180, angle: Math.PI / 3.5, speed: 0.028, dir: 1,
                hitX: topX + 150, hitY: topY - 20
            });
        }

        this._builtUpTo = topX + 380;
        this._addGround(this._builtUpTo, 240);
        this._builtUpTo += 240;
    }

    _chunkCanopy(diff) {
        const x = this._builtUpTo;
        const cnt = 3 + Math.floor(diff * 4);
        this._addGround(x, 200);

        for (let i = 0; i < cnt; i++) {
            const px = x + 80 + i * 130;
            const py = this.GROUND_Y - 90 - Math.random() * 110;
            const pw = 90 + Math.random() * 60;
            const vert = Math.random() > 0.65 && diff > 0.3;
            const horiz = !vert && Math.random() > 0.7 && diff > 0.4;
            this.platforms.push({
                x: px, y: py, width: pw, height: 14,
                isMoving: vert || horiz, startX: px, startY: py,
                moveDist: 75, moveSpeed: 1.3, isVertical: vert, moveDir: 1
            });
            if (i === 1 && diff > 0.2) this._addEnemies(px + 20, 1, diff);
        }

        this._builtUpTo = x + cnt * 140 + 100;
        this._addGround(this._builtUpTo, 220);
        this._builtUpTo += 220;
    }

    _chunkCitadel(diff) {
        const x = this._builtUpTo;
        const w = 700 + Math.random() * 300;
        this._addGround(x, w);

        // 3 enemy waves
        this._addEnemies(x + w * 0.12, 2 + Math.floor(diff * 2), diff);
        this._addEnemies(x + w * 0.45, 2 + Math.floor(diff * 2), diff);
        this._addEnemies(x + w * 0.78, 2 + Math.floor(diff * 1), diff);

        // Saws
        if (diff > 0.25) this._addSaw(x + w * 0.30, 0, 120, 3);
        if (diff > 0.5) this._addSaw(x + w * 0.65, 0, 90, 3.5);
        if (diff > 0.75) this._addSaw(x + w * 0.50, 0, 60, 4.5);

        // Sniper ledge
        const ledgeX = x + w * 0.55;
        this.platforms.push({
            x: ledgeX, y: this.GROUND_Y - 150, width: 160, height: 14,
            isMoving: false, startX: ledgeX, startY: this.GROUND_Y - 150, moveDist: 0, moveSpeed: 0, isVertical: false, moveDir: 1
        });
        this._addEnemies(ledgeX + 30, 1, diff, 'Knight_2'); // sniper up top

        this._builtUpTo = x + w;
    }

    /* ─── boss arena ──────────────────────────────────────────────────── */

    _addBossArena(atX) {
        const B = this.GROUND_Y;

        // Entrance corridor
        this._addGround(atX, 400);

        // Wide arena
        this._addGround(atX + 400, 1200);

        // 3 elevated ledges
        [[atX + 500, B - 130, 140], [atX + 780, B - 170, 140], [atX + 1060, B - 130, 140]].forEach(([px, py, pw]) => {
            this.platforms.push({
                x: px, y: py, width: pw, height: 14,
                isMoving: false, startX: px, startY: py, moveDist: 0, moveSpeed: 0, isVertical: false, moveDir: 1
            });
        });

        // Moving danger platform
        const mp = atX + 650;
        this.platforms.push({
            x: mp, y: B - 280, width: 100, height: 14,
            isMoving: true, startX: mp, startY: B - 280, moveDist: 180, moveSpeed: 1.8, isVertical: false, moveDir: 1
        });

        // Saws + pendulum
        this._addSaw(atX + 620, 0, 100, 3.0);
        this._addSaw(atX + 970, 0, 80, 3.5);
        this.hazards.push({
            x: atX + 800, y: B - 380, width: 30, height: 30,
            type: 'pendulum', length: 220, angle: Math.PI / 3.5, speed: 0.03, dir: 1,
            hitX: atX + 800, hitY: B - 160
        });

        // Guards (flanking the boss spawn point)
        this.enemiesToSpawn.push({ x: atX + 560, y: B - 70, type: 'EliteGuard' });
        this.enemiesToSpawn.push({ x: atX + 1040, y: B - 70, type: 'EliteGuard' });

        // Boss spawns at arena centre
        const bossTypes = ['Boss 1', 'Boss 2', 'Boss 1', 'Boss 2', 'MegaBoss'];
        const bossIdx = this._bossesSpawned.size - 1;
        const bossType = bossTypes[Math.min(bossIdx, 4)];
        this.enemiesToSpawn.push({ x: atX + 800, y: B - 75, type: bossType });

        // Exit corridor
        this._addGround(atX + 1600, 500);
        this._builtUpTo = atX + 2100;
    }

    /* ─── helpers ─────────────────────────────────────────────────────── */

    _addGround(x, w) {
        this.platforms.push({
            x, y: this.GROUND_Y, width: w, height: 80,
            isMoving: false, startX: x, startY: this.GROUND_Y,
            moveDist: 0, moveSpeed: 0, isVertical: false, moveDir: 1
        });
    }

    _addSaw(x, yOff, patrol, spd) {
        this.hazards.push({
            x, y: this.GROUND_Y + yOff - 20, width: 40, height: 40,
            type: 'saw', startX: x, patrolDist: patrol, speed: spd, dir: 1, angle: 0
        });
    }

    _addEnemies(x, count, diff, forceType = null) {
        const common = ['Knight_1', 'Knight_2', 'Knight_3', 'CorruptCop'];
        const elites = ['EliteGuard', 'Boss 1', 'Boss 2'];
        for (let i = 0; i < count; i++) {
            let type = forceType;
            if (!type) {
                type = Math.random() < 0.15 * diff
                    ? elites[Math.floor(Math.random() * elites.length)]
                    : common[Math.floor(Math.random() * common.length)];
            }
            this.enemiesToSpawn.push({ x: x + i * 70, y: this.GROUND_Y - 82, type });
        }
    }

    /* ─── cull old chunks ─────────────────────────────────────────────── */

    _cull(beforeX) {
        this.platforms = this.platforms.filter(p => p.x + p.width > beforeX);
        this.hazards = this.hazards.filter(h => {
            const hx = h.type === 'pendulum' ? h.x : h.x;
            return hx + (h.width || 50) > beforeX;
        });
    }

    /* ─── update (moving platforms + hazard animations) ──────────────── */

    update(dt) {
        const s = dt / 16.67;
        for (const p of this.platforms) {
            if (!p.isMoving) continue;
            p.prevX = p.x; p.prevY = p.y;
            if (p.isVertical) {
                p.y += p.moveSpeed * p.moveDir * s;
                if (Math.abs(p.y - p.startY) > p.moveDist) p.moveDir *= -1;
                p.vy = p.y - p.prevY; p.vx = 0;
            } else {
                p.x += p.moveSpeed * p.moveDir * s;
                if (Math.abs(p.x - p.startX) > p.moveDist) p.moveDir *= -1;
                p.vx = p.x - p.prevX; p.vy = 0;
            }
        }
        for (const h of this.hazards) {
            if (h.type === 'saw') {
                h.angle = (h.angle || 0) + 0.18 * s;
                if (h.patrolDist > 0) {
                    h.x += h.speed * h.dir * s;
                    if (Math.abs(h.x - h.startX) > h.patrolDist) h.dir *= -1;
                }
            } else if (h.type === 'pendulum') {
                h.angle += h.speed * h.dir * s;
                if (Math.abs(h.angle) > Math.PI / 3.5) h.dir *= -1;
                h.hitX = h.x + Math.sin(h.angle) * h.length;
                h.hitY = h.y + Math.cos(h.angle) * h.length;
            }
        }
    }

    /* ─── draw ─────────────────────────────────────────────────────────── */

    draw(ctx, camX, camY, viewW, viewH) {
        const L = camX - 120, R = camX + viewW + 120, B = camY + viewH + 300;

        // Building silhouettes
        ctx.fillStyle = '#060810';
        for (const p of this.platforms) {
            if (p.x + p.width < L || p.x > R) continue;
            if (p.height >= 30) ctx.fillRect(p.x, p.y, p.width, B - p.y);
            else ctx.fillRect(p.x, p.y, p.width, p.height);
        }

        // Platform surfaces + neon edge (no shadowBlur)
        for (const p of this.platforms) {
            if (p.x + p.width < L || p.x > R) continue;
            const isTall = p.height >= 30;

            ctx.fillStyle = isTall ? '#0d0d1a' : '#0f0f20';
            ctx.fillRect(p.x, p.y, p.width, Math.min(p.height, 12));

            // Two-stroke neon edge — fast, no GPU re-blit
            ctx.strokeStyle = isTall ? 'rgba(200,20,0,0.75)' : 'rgba(0,150,255,0.75)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y + 0.75);
            ctx.lineTo(p.x + p.width, p.y + 0.75);
            ctx.stroke();
            ctx.strokeStyle = isTall ? 'rgba(80,0,0,0.35)' : 'rgba(0,50,140,0.35)';
            ctx.lineWidth = 3;
            ctx.stroke();

            // Window lights on tall buildings
            if (isTall && p.width > 100) {
                const cols = Math.floor(p.width / 55);
                for (let r = 0; r < 3; r++) {
                    for (let c = 0; c < cols; c++) {
                        const seed = r * 17 + c * 31 + (p.x | 0);
                        if (seed % 3 !== 0) continue;
                        ctx.fillStyle = (seed % 2 === 0) ? 'rgba(0,80,255,0.25)' : 'rgba(255,80,20,0.20)';
                        ctx.fillRect(p.x + 10 + c * 55, p.y + 18 + r * 30, 9, 5);
                    }
                }
            }
        }

        // Moving platform gold outline (no shadowBlur)
        for (const p of this.platforms) {
            if (!p.isMoving || p.x + p.width < L || p.x > R) continue;
            ctx.strokeStyle = 'rgba(255,170,0,0.5)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(p.x, p.y, p.width, p.height);
        }

        // Hazards
        for (const h of this.hazards) {
            const hr = h.type === 'pendulum' ? h.x + 20 : h.x + h.width;
            if (hr < L || h.x > R) continue;

            if (h.type === 'spike') {
                ctx.fillStyle = '#aa0000';
                ctx.beginPath();
                ctx.moveTo(h.x, h.y + h.height);
                ctx.lineTo(h.x + h.width / 2, h.y);
                ctx.lineTo(h.x + h.width, h.y + h.height);
                ctx.fill();
                // Cheap red outline instead of shadowBlur
                ctx.strokeStyle = 'rgba(255,0,0,0.5)';
                ctx.lineWidth = 1;
                ctx.stroke();

            } else if (h.type === 'saw') {
                ctx.save(); ctx.translate(h.x + 20, h.y + 20); ctx.rotate(h.angle);
                ctx.fillStyle = '#888'; ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#dd0000';
                for (let i = 0; i < 8; i++) {
                    ctx.rotate(Math.PI / 4);
                    ctx.beginPath(); ctx.moveTo(18, -4); ctx.lineTo(27, 0); ctx.lineTo(18, 4); ctx.fill();
                }
                ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = '#f33'; ctx.lineWidth = 1.2;
                ctx.beginPath(); ctx.arc(0, 0, 25, 0, Math.PI * 2); ctx.stroke();
                ctx.restore();

            } else if (h.type === 'pendulum' && h.hitX !== undefined) {
                ctx.save(); ctx.strokeStyle = '#333'; ctx.lineWidth = 3; ctx.setLineDash([5, 5]);
                ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.hitX, h.hitY); ctx.stroke();
                ctx.setLineDash([]);
                ctx.translate(h.hitX, h.hitY); ctx.rotate(h.angle);
                ctx.fillStyle = '#888';
                ctx.beginPath(); ctx.arc(0, 0, 22, Math.PI, Math.PI * 2); ctx.lineTo(0, 28); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#700'; ctx.fillRect(-16, -2, 32, 4);
                // Cheap ring instead of shadowBlur
                ctx.strokeStyle = 'rgba(200,0,0,0.5)'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
                ctx.restore();
            }
        }
    }
}
