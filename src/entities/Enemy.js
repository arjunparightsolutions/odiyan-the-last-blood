import AnimatedSprite from '../art/AnimatedSprite.js';

/* =========================================================================
   ODIYAN ENEMIES – 8 distinct villain archetypes
   ─────────────────────────────────────────────────────────────────────────
   Knight_1   — Standard melee soldier (red glow)
   Knight_2   — Ranged gunner, holds position (blue glow)
   Knight_3   — Berserker: screams and charges at full sprint (orange glow)
   Boss 1     — Elite heavy: 4 HP, melee + ranged, knockback slam (crimson)
   Boss 2     — Shaman: 4 HP, teleports every 2s, ranged burst (purple)
   CorruptCop — Rapid-fires 3-bullet burst, high mobility (yellow)
   EliteGuard — 5 HP, blocks first hit with shield, counter-attacks (steel)
   MegaBoss   — 10 HP, 3-phase legendary fight (white → red → black aura)
   ========================================================================= */

const PI2 = Math.PI * 2;

const CONFIGS = {
    Knight_1: { speed: 2.8, chase: 340, atk: 65, cd: 1100, hp: 1, shoots: false, teleports: false, burst: false, shield: false, glowColor: '#c44' },
    Knight_2: { speed: 2.0, chase: 420, atk: 210, cd: 2000, hp: 1, shoots: true, teleports: false, burst: false, shield: false, glowColor: '#44c' },
    Knight_3: { speed: 4.5, chase: 320, atk: 65, cd: 700, hp: 1, shoots: false, teleports: false, burst: false, shield: false, glowColor: '#f80' },
    'Boss 1': { speed: 1.8, chase: 600, atk: 85, cd: 850, hp: 4, shoots: true, teleports: false, burst: false, shield: false, glowColor: '#c00' },
    'Boss 2': { speed: 1.5, chase: 600, atk: 300, cd: 1600, hp: 4, shoots: true, teleports: true, burst: false, shield: false, glowColor: '#a0c' },
    CorruptCop: { speed: 3.0, chase: 480, atk: 220, cd: 1200, hp: 2, shoots: true, teleports: false, burst: true, shield: false, glowColor: '#cc0' },
    EliteGuard: { speed: 2.2, chase: 380, atk: 75, cd: 900, hp: 5, shoots: false, teleports: false, burst: false, shield: true, glowColor: '#8af' },
    MegaBoss: { speed: 2.0, chase: 800, atk: 120, cd: 600, hp: 10, shoots: true, teleports: true, burst: true, shield: false, glowColor: '#fff' },
};

export default class Enemy {
    constructor(x, y, assetManager, enemyType = 'Knight_1') {
        this.x = x;
        this.y = y;
        this.width = enemyType === 'MegaBoss' ? 60 : (enemyType.startsWith('Boss') || enemyType === 'EliteGuard') ? 44 : 36;
        this.height = enemyType === 'MegaBoss' ? 80 : (enemyType.startsWith('Boss') || enemyType === 'EliteGuard') ? 70 : 60;
        this.enemyType = enemyType;

        this.markedForDeletion = false;
        this.died = false;
        this.deathTimer = 0;

        const cfg = CONFIGS[enemyType] || CONFIGS.Knight_1;
        this.speed = cfg.speed;
        this.chaseRange = cfg.chase;
        this.attackRange = cfg.atk;
        this.cooldownMax = cfg.cd;
        this.hp = cfg.hp;
        this.maxHp = cfg.hp;
        this.shoots = cfg.shoots;
        this.teleports = cfg.teleports;
        this.burst = cfg.burst;
        this.hasShield = cfg.shield;
        this.glowColor = cfg.glowColor;

        // Derived from HP: phase tracking (for MegaBoss / multi-HP bosses)
        this.phase = 1;

        this.state = 'patrol';
        this.direction = Math.random() > 0.5 ? 1 : -1;
        this.patrolStart = x;
        this.patrolRange = 200;
        this.attackCooldown = Math.random() * 500;
        this.shootCooldown = Math.random() * 1000;
        this.teleportCooldown = 0;
        this.shieldBroken = false;
        this.hurtTimer = 0;
        this.warningTimer = 0;  // Berserker roar warning

        // Berserker rage charge
        this.isCharging = false;
        this.chargeTimer = 0;

        // Physics
        this.vy = 0;
        this.isGrounded = false;

        // Sprite setup (fallback chain: own type → Knight_1)
        const g = (name, spd, loop = true) => {
            const img = assetManager.get(enemyType, name)
                || assetManager.get('Boss 1', name)
                || assetManager.get('Knight_1', name);
            return img ? new AnimatedSprite(img, spd, loop) : null;
        };
        this.sprites = {
            idle: g('Idle', 0.12),
            run: g('Run', 0.08),
            attack: g('Attack 1', 0.05, false) || g('Attack_1', 0.05, false),
            hurt: g('Hurt', 0.10, false),
            dead: g('Dead', 0.12, false),
        };
        this.currentState = 'idle';
    }

    setState(s) {
        if (this.currentState !== s && this.sprites[s]) {
            this.currentState = s;
            this.sprites[s].reset();
        }
    }

    /* ── main update ──────────────────────────────────────────────────── */

    update(dt, game) {
        if (this.died) {
            this.deathTimer += dt;
            if (this.deathTimer > 1200) this.markedForDeletion = true;
            this.sprites[this.currentState]?.update(dt);
            return;
        }

        const hero = game.entities[0];
        if (!hero) return;

        const s = dt / 16.67;
        const dx = hero.x - this.x;
        const dy = hero.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const dir = Math.sign(dx) || 1;

        // Timers
        if (this.attackCooldown > 0) this.attackCooldown -= dt;
        if (this.shootCooldown > 0) this.shootCooldown -= dt;
        if (this.teleportCooldown > 0) this.teleportCooldown -= dt;
        if (this.hurtTimer > 0) this.hurtTimer -= dt;
        if (this.warningTimer > 0) this.warningTimer -= dt;
        if (this.chargeTimer > 0) { this.chargeTimer -= dt; if (this.chargeTimer <= 0) this.isCharging = false; }

        // ── MegaBoss phase transitions ──────────────────────────────────
        if (this.enemyType === 'MegaBoss') {
            const pct = this.hp / this.maxHp;
            if (pct > 0.66) this.phase = 1;
            else if (pct > 0.33) this.phase = 2;
            else this.phase = 3;

            // Phase 2+: gets faster and more aggressive
            this.speed = 2.0 + (3 - this.phase) * 0.5 + (1 - pct) * 1.5;
            this.cooldownMax = 600 - (3 - this.phase) * 100;
        }

        // ── Gravity & Y movement ────────────────────────────────────────
        this.vy = Math.min(this.vy + 0.5, 14);
        this.y += this.vy * s;

        // Ground collision
        this.isGrounded = false;
        if (game.level) {
            for (const p of game.level.platforms) {
                if (this.x + this.width < p.x || this.x > p.x + p.width) continue;
                if (this.vy >= 0 && this.y + this.height >= p.y && this.y + this.height <= p.y + p.height + 14) {
                    this.y = p.y - this.height;
                    this.vy = 0;
                    this.isGrounded = true;
                    if (p.isMoving) this.x += p.vx || 0;
                    break;
                }
            }
        }

        // Hazard death
        if (game.level && !hero.rageActive) {
            for (const h of game.level.hazards) {
                const hb = h.type === 'pendulum' && h.hitX != null
                    ? { x: h.hitX - 25, y: h.hitY, width: 50, height: 35 } : h;
                if (Math.abs(h.x - this.x) > 200) continue;
                if (game.physics.checkCollision(this, hb)) { this.explode(game); return; }
            }
        }

        // ── AI ─────────────────────────────────────────────────────────
        if (dist < this.chaseRange) {
            this.direction = dir;

            // ── BERSERKER CHARGE (Knight_3) ──────────────────────────
            if (this.enemyType === 'Knight_3') {
                if (!this.isCharging && dist < 300 && this.attackCooldown <= 0 && this.warningTimer <= 0) {
                    this.warningTimer = 600;   // roar warning
                }
                if (this.warningTimer > 0 && this.warningTimer < 200 && !this.isCharging) {
                    this.isCharging = true;
                    this.chargeTimer = 500;
                    this.attackCooldown = 1400;
                }
                if (this.isCharging) {
                    this.setState('run');
                    this.x += dir * this.speed * 2.5 * s;
                    // Slam hero if in range
                    if (dist < this.attackRange && hero.invulnerable <= 0 && !hero.rageActive) {
                        hero.takeDamage(game);
                        this.isCharging = false;
                    }
                } else if (dist > this.attackRange) {
                    if (!this._edgeAhead(game, dir)) {
                        this.setState('run');
                        this.x += dir * this.speed * s;
                    }
                } else {
                    this.setState('idle');
                }
            }

            // ── SHAMAN TELEPORT (Boss 2) ────────────────────────────
            else if (this.enemyType === 'Boss 2' && this.teleportCooldown <= 0 && dist < 400) {
                // Pick a spot 200-350px from hero on either side
                const side = Math.random() > 0.5 ? 1 : -1;
                this.x = hero.x + side * (200 + Math.random() * 150);
                this.y = hero.y - 20;
                this.teleportCooldown = 2200;
                game.effects[0].emit(this.x + this.width / 2, this.y + this.height / 2, 'slash');
            }

            // ── SHIELD GUARD (EliteGuard) ────────────────────────────
            else if (this.enemyType === 'EliteGuard') {
                if (dist < this.attackRange && this.attackCooldown <= 0) {
                    this.setState('attack');
                    this.attackCooldown = this.cooldownMax;
                    if (!hero.rageActive && hero.invulnerable <= 0) {
                        const hb = { x: dir === 1 ? this.x + this.width : this.x - 45, y: this.y, width: 45, height: this.height };
                        if (game.physics.checkCollision(hb, hero)) hero.takeDamage(game);
                    }
                } else if (dist > this.attackRange) {
                    if (!this._edgeAhead(game, dir)) {
                        this.setState('run');
                        this.x += dir * this.speed * s;
                    }
                }
            }

            // ── STANDARD AI (all others) ─────────────────────────────
            else {
                // Melee
                if (dist < this.attackRange && this.attackCooldown <= 0) {
                    this.setState('attack');
                    this.attackCooldown = this.cooldownMax;
                    if (!hero.rageActive && hero.invulnerable <= 0) {
                        const hb = { x: dir === 1 ? this.x + this.width : this.x - 45, y: this.y, width: 45, height: this.height };
                        if (game.physics.checkCollision(hb, hero)) hero.takeDamage(game);
                    }
                }
                // Ranged burst (CorruptCop)
                else if (this.burst && dist > this.attackRange && this.shootCooldown <= 0) {
                    this._burst(game, dx, hero.y - this.y, dist);
                    this.shootCooldown = this.cooldownMax;
                }
                // Single shot
                else if (this.shoots && !this.burst && dist > this.attackRange && this.shootCooldown <= 0) {
                    this._shoot(game, dx, hero.y - this.y, dist);
                    this.shootCooldown = this.cooldownMax * 0.85;
                }
                // Chase
                else if (dist > this.attackRange) {
                    if (!this._edgeAhead(game, dir)) {
                        this.setState('run');
                        this.x += dir * this.speed * s;

                        // MegaBoss: jump to platform if player above
                        if (this.enemyType === 'MegaBoss' && hero.y < this.y - 80 && this.isGrounded) {
                            this.vy = -13;
                        }
                    }
                } else {
                    this.setState('idle');
                }
            }

            // Shared ranged logic for Boss 2 after teleport
            if (this.enemyType === 'Boss 2' && this.shootCooldown <= 0 && dist < this.chaseRange) {
                this._burst(game, dx, hero.y - this.y, dist);
                this.shootCooldown = this.cooldownMax;
            }
        } else {
            // Patrol
            if (!this._edgeAhead(game, this.direction)) {
                this.x += this.direction * this.speed * 0.4 * s;
            } else {
                this.direction *= -1;
            }
            if (Math.abs(this.x - this.patrolStart) > this.patrolRange) this.direction *= -1;
            this.setState('run');
        }

        // Reset attack anim
        if (this.state === 'attack' && this.sprites.attack?.finished) {
            this.state = 'patrol';
            this.setState('idle');
        }

        this.sprites[this.currentState]?.update(dt);
    }

    /* ── shooting helpers ─────────────────────────────────────────────── */

    _shoot(game, dxR, dyR, dist) {
        const n = dist || 1;
        game.projectiles.push({ x: this.x + this.width / 2, y: this.y + 20, vx: (dxR / n) * 6, vy: (dyR / n) * 3, life: 3, color: this.glowColor, isHostile: true });
    }

    _burst(game, dxR, dyR, dist) {
        const n = dist || 1;
        for (let i = 0; i < 3; i++) {
            setTimeout(() => {
                if (!this.died) {
                    const spread = (Math.random() - 0.5) * 0.04;
                    game.projectiles.push({ x: this.x + this.width / 2, y: this.y + 20, vx: (dxR / n) * 7 + spread, vy: (dyR / n) * 4, life: 3, color: this.glowColor, isHostile: true });
                }
            }, i * 100);
        }
    }

    /* ── edge detection ───────────────────────────────────────────────── */

    _edgeAhead(game, dir) {
        if (!this.isGrounded || !game.level) return false;
        const probeX = this.x + dir * (this.width + 8);
        const probeY = this.y + this.height + 4;
        for (const p of game.level.platforms) {
            // Skip platforms that are far away
            if (Math.abs(p.x - probeX) > 300) continue;
            if (probeX >= p.x && probeX <= p.x + p.width && probeY >= p.y && probeY <= p.y + p.height + 30) return false;
        }
        return true;
    }

    /* ── damage & death ───────────────────────────────────────────────── */

    explode(game) {
        if (this.died) return;

        // EliteGuard: first hit breaks shield
        if (this.hasShield && !this.shieldBroken && this.hp === this.maxHp) {
            this.shieldBroken = true;
            this.hurtTimer = 300;
            game.shakeIntensity = 5;
            return;
        }

        if (this.hp > 1) {
            this.hp--;
            this.hurtTimer = 220;
            this.setState('hurt');
            game.shakeIntensity = 6;

            // MegaBoss phase transition announcement
            if (this.enemyType === 'MegaBoss') {
                const pct = this.hp / this.maxHp;
                if (Math.abs(pct - 0.66) < 0.07 || Math.abs(pct - 0.33) < 0.07) {
                    game.triggerBossPhase && game.triggerBossPhase(this);
                }
            }
            return;
        }

        this.died = true;
        this.setState('dead');
        game.effects[0].emit(this.x + this.width / 2, this.y + this.height / 2, 'enemy_gib', this.enemyType === 'MegaBoss' ? 25 : 14);
        game.shakeIntensity = this.enemyType === 'MegaBoss' ? 22 : 10;
        if (this.enemyType === 'MegaBoss') game.triggerVictory && game.triggerVictory();
    }

    /* ── draw ──────────────────────────────────────────────────────── */

    draw(ctx) {
        const sp = this.sprites[this.currentState];
        if (!sp) return;

        const isBig = this.enemyType === 'MegaBoss';
        const dw = isBig ? 160 : (this.maxHp > 3 ? 130 : 110);
        const dh = dw;
        const dx = this.x + this.width / 2 - dw / 2;
        const dy = this.y + this.height - dh + 8;

        // ── HURT BLINK (no filter — just globalAlpha flash) ────────────
        if (this.hurtTimer > 0 && Math.floor(this.hurtTimer / 40) % 2 === 0) {
            ctx.globalAlpha = 0.25;    // nearly invisible = cheap white-flash feel
        }
        sp.draw(ctx, dx, dy, dw, dh, this.direction, null);
        ctx.globalAlpha = 1;

        // ── CHEAP GLOW INDICATOR (colored underline, no shadowBlur/filter) ──
        if (!this.died) {
            if (isBig) {
                // MegaBoss: phase-colored border rect — one fillRect call
                const phaseColors = ['rgba(255,255,255,0.55)', 'rgba(220,30,30,0.7)', 'rgba(160,0,220,0.7)'];
                ctx.fillStyle = phaseColors[this.phase - 1] || phaseColors[0];
                // Top bar
                ctx.fillRect(dx, dy, dw, 3);
                // Bottom bar
                ctx.fillRect(dx, dy + dh - 3, dw, 3);
            } else {
                // Normal enemy: 3px underline strip in their glow colour
                ctx.fillStyle = this.glowColor || '#f00';
                ctx.globalAlpha = 0.6;
                ctx.fillRect(dx + dw * 0.1, dy + dh - 4, dw * 0.8, 3);
                ctx.globalAlpha = 1;
            }
        }

        // ── BERSERKER WARNING ─────────────────────────────────────
        if (this.warningTimer > 400) {
            ctx.fillStyle = `rgba(255,80,0,${Math.min(1, (this.warningTimer - 400) / 200)})`;
            ctx.fillRect(dx, dy - 26, dw, 20);
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 12px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('!!', dx + dw / 2, dy - 11);
        }

        // ── ELITE GUARD SHIELD ────────────────────────────────
        if (this.hasShield && !this.shieldBroken) {
            ctx.fillStyle = 'rgba(120,180,255,0.45)';
            ctx.fillRect(this.x - 4, this.y, 6, this.height);
            ctx.fillStyle = '#8af';
            ctx.fillRect(this.x - 5, this.y + 5, 8, this.height - 10);
        }

        // ── HP BAR (multi-HP enemies only) ────────────────────────
        if (this.maxHp > 1 && !this.died) {
            const bw = isBig ? 120 : 60;
            const bx = this.x + this.width / 2 - bw / 2;
            const by = this.y - 16;
            const ht = isBig ? 7 : 4;
            const pct = this.hp / this.maxHp;

            ctx.fillStyle = '#200';
            ctx.fillRect(bx, by, bw, ht);

            ctx.fillStyle = isBig
                ? (pct > 0.66 ? '#eee' : pct > 0.33 ? '#f44' : '#f0f')
                : '#d00';
            ctx.fillRect(bx, by, bw * pct, ht);

            // Highlight shimmer
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            ctx.fillRect(bx, by, bw * pct, 1);

            // MegaBoss phase dividers
            if (isBig) {
                ctx.fillStyle = '#444';
                ctx.fillRect(bx + bw * 0.33, by, 1, ht);
                ctx.fillRect(bx + bw * 0.66, by, 1, ht);
            }
        }
    }
}
