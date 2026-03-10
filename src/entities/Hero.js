import AnimatedSprite from '../art/AnimatedSprite.js';

/* =========================================================================
   ODIYAN HERO  –  Kerala's last shapeshifter
   ─────────────────────────────────────────────────────────────────────────
   Controls
   ────────
   A / D  ←/→        Move
   Space / ↑ / W     Jump  (hold longer = higher, wall-jump supported)
   Shift             Dash  (kills on contact, no limit in Rage)
   F / J             Slash attack
   Q                 ODIYAN RAGE  –  8 s berserker mode
   E                 SHADOW STEP  –  teleport 380 px forward (no limit in Rage)
   ========================================================================= */

export default class Hero {
    constructor(x, y, assetManager) {
        this.x = x;
        this.y = y;
        this.width = 36;
        this.height = 60;

        // ── Physics ─────────────────────────────────────────────────────
        this.vx = 0; this.vy = 0;
        this.maxSpeed = 6;
        this.accel = 0.8;
        this.friction = 0.82;
        this.gravity = 0.55;
        this.jumpForce = -11;
        this.terminalVel = 12;

        // ── Coyote / buffer ──────────────────────────────────────────────
        this.coyoteTime = 0;
        this.jumpBuffer = 0;
        this.isGrounded = false;
        this.wasGrounded = false;

        // ── Wall slide ───────────────────────────────────────────────────
        this.wallSlide = false;
        this.wallDir = 0;

        // ── Dash ─────────────────────────────────────────────────────────
        this.dashActive = false;
        this.dashTimer = 0;
        this.dashCooldown = 0;
        this.dashDirX = 0;
        this.dashDirY = 0;
        this.dashSpeed = 18;

        // ── Attack ───────────────────────────────────────────────────────
        this.isAttacking = false;
        this.attackTimer = 0;
        this.attackBox = null;
        this.lastAttackKey = false;
        this.lastJumpKey = false;
        this.lastDashKey = false;
        this.lastRageKey = false;
        this.lastTeleKey = false;

        this.direction = 1;
        this.markedForDeletion = false;
        this.invulnerable = 0;

        // ── ODIYAN RAGE ──────────────────────────────────────────────────
        this.rageActive = false;
        this.rageTimer = 0;          // ms remaining
        this.rageCooldown = 0;          // cooldown ms
        this.RAGE_DURATION = 8000;
        this.RAGE_COOLDOWN = 5000;   // 5 seconds

        // Rage visual state
        this._rageFlicker = 0;          // red-eye flicker timer
        this._rageAura = 0;          // aura pulse 0-1
        this._rageParticle = 0;          // emission timer

        // ── SHADOW STEP ──────────────────────────────────────────────────
        this.teleCooldown = 0;
        this.teleFlash = 0;
        this.TELE_DIST = 380;
        this.TELE_COOLDOWN = 3000;

        // ── Sprites ──────────────────────────────────────────────────────
        const g = (name, spd = 0.1, loop = true) => {
            const img = assetManager.get('Hero', name);
            return img ? new AnimatedSprite(img, spd, loop) : null;
        };
        this.sprites = {
            idle: g('Idle', 0.12),
            run: g('Run', 0.08),
            jump: g('Jump', 0.12, false),
            attack: g('Attack_1', 0.04, false),
            hurt: g('Hurt', 0.10, false),
            dead: g('Dead', 0.12, false),
        };
        this.currentState = 'idle';
    }

    /* ─── helpers ────────────────────────────────────────────────────── */

    setState(s) {
        if (this.currentState !== s && this.sprites[s]) {
            this.currentState = s;
            this.sprites[s].reset();
        }
    }

    takeDamage(game) {
        if (this.rageActive) return;  // RAGE = immortal
        if (this.invulnerable > 0 || this.dashActive) return;
        game.effects[0].emit(this.x + this.width / 2, this.y + this.height / 2, 'enemy_gib', 8);
        game.shakeIntensity = 14;
        game.gameOver(this);
    }

    /* ─── update ─────────────────────────────────────────────────────── */

    update(dt, game) {
        const s = dt / 16.67;

        // ── Timer ticks ─────────────────────────────────────────────────
        if (this.coyoteTime > 0) this.coyoteTime -= dt;
        if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
        if (this.dashCooldown > 0) this.dashCooldown -= dt;
        if (this.invulnerable > 0) this.invulnerable -= dt;
        if (this.rageCooldown > 0) this.rageCooldown -= dt;
        if (this.teleCooldown > 0) this.teleCooldown -= dt;
        if (this.teleFlash > 0) this.teleFlash -= dt;
        if (this._rageFlicker > 0) this._rageFlicker -= dt;
        if (this._rageParticle > 0) this._rageParticle -= dt;

        if (this.attackTimer > 0) {
            this.attackTimer -= dt;
            if (this.attackTimer <= 0) { this.isAttacking = false; this.attackBox = null; }
        }

        // ── Rage countdown ───────────────────────────────────────────────
        if (this.rageActive) {
            this.rageTimer -= dt;
            if (this.rageTimer <= 0) {
                this.rageActive = false;
                this.rageTimer = 0;
                this.rageCooldown = this.RAGE_COOLDOWN;
                this.maxSpeed = 6;
                this.jumpForce = -11;
                this.dashSpeed = 18;
                game.effects[0].emit(this.x + this.width / 2, this.y + this.height, 'dust', 4);
                game.shakeIntensity = 7;
                game.hitFlash = 0.2;
            }
        }

        // ── Inputs ───────────────────────────────────────────────────────
        const inp = game.input;
        const left = inp.isDown('ArrowLeft') || inp.isDown('KeyA');
        const right = inp.isDown('ArrowRight') || inp.isDown('KeyD');
        const jumpKey = inp.isDown('Space') || inp.isDown('ArrowUp') || inp.isDown('KeyW');
        const dashKey = inp.isDown('ShiftLeft') || inp.isDown('ShiftRight') || inp.isDown('KeyK');
        const attackKey = inp.isDown('KeyF') || inp.isDown('KeyJ');
        const rageKey = inp.isDown('KeyQ');
        const teleKey = inp.isDown('KeyE');

        // ── ACTIVATE ODIYAN RAGE ─────────────────────────────────────────
        if (rageKey && !this.lastRageKey && !this.rageActive && this.rageCooldown <= 0) {
            this.rageActive = true;
            this.rageTimer = this.RAGE_DURATION;
            this.maxSpeed = 10;
            this.jumpForce = -15;
            this.dashSpeed = 22;
            game.hitFlash = 0.4;
            game.shakeIntensity = 9;
            game.effects[0].emit(this.x + this.width / 2, this.y + this.height, 'dust', 4);
        }
        this.lastRageKey = rageKey;

        // ── SHADOW STEP  ─────────────────────────────────────────────────
        const canTele = this.teleCooldown <= 0 || this.rageActive; // unlimited in rage
        if (teleKey && !this.lastTeleKey && canTele) {
            this._doTeleport(game);
        }
        this.lastTeleKey = teleKey;

        // ── DASH ─────────────────────────────────────────────────────────
        if (this.dashActive) {
            this.dashTimer -= dt;
            this.vx = this.dashDirX * this.dashSpeed;
            this.vy = this.dashDirY * this.dashSpeed;
            this.attackBox = { x: this.x - 5, y: this.y - 5, width: this.width + 10, height: this.height + 10 };

            if (this.dashTimer <= 0) {
                this.dashActive = false;
                this.attackBox = null;
                this.vx *= this.rageActive ? 0.6 : 0.3;
                this.vy *= 0.3;
            }

            if (Math.random() > 0.45) {
                game.effects[0].emit(this.x + this.width / 2, this.y + this.height / 2, 'dash_trail');
            }

            this.x += this.vx * s;
            this.y += this.vy * s;
            this._resolveCollisions(game);
            this._checkEnemies(game);
            this.updateAnim();
            this.updateSprite(dt);
            return;
        }

        // ── MOVEMENT ─────────────────────────────────────────────────────
        const topSpeed = this.rageActive ? this.maxSpeed : 6;

        if (!this.isAttacking) {
            const a = this.rageActive ? this.accel * 1.6 : this.accel;
            if (right) { this.vx += a; this.direction = 1; }
            else if (left) { this.vx -= a; this.direction = -1; }
            else { this.vx *= this.friction; }
            if (Math.abs(this.vx) < 0.1) this.vx = 0;
        } else {
            this.vx *= 0.7;
        }
        if (Math.abs(this.vx) > topSpeed) this.vx = Math.sign(this.vx) * topSpeed;

        // Wall slide
        this.wallSlide = false; this.wallDir = 0;
        if (!this.isGrounded && game.level) {
            if (this._checkWall(game, 1)) { this.wallSlide = true; this.wallDir = 1; }
            else if (this._checkWall(game, -1)) { this.wallSlide = true; this.wallDir = -1; }
        }

        // Gravity – rage makes you heavier for more authority
        const grav = this.rageActive ? this.gravity * 1.1 : this.gravity;
        if (this.wallSlide && this.vy > 0) {
            this.vy += grav * 0.15;
            if (this.vy > 2.5) this.vy = 2.5;
        } else {
            this.vy += grav;
        }
        const tv = this.rageActive ? 18 : this.terminalVel;
        if (this.vy > tv) this.vy = tv;

        // Jump
        if (jumpKey && !this.lastJumpKey) this.jumpBuffer = 180; // longer buffer for touch
        this.lastJumpKey = jumpKey;

        if (this.jumpBuffer > 0) {
            if (this.isGrounded || this.coyoteTime > 0) {
                this.vy = this.rageActive ? -16 : this.jumpForce;
                this.isGrounded = false;
                this.coyoteTime = 0;
                this.jumpBuffer = 0;
                game.effects[0].emit(this.x + this.width / 2, this.y + this.height, 'dust', 3);
            } else if (this.wallSlide) {
                this.vx = -this.wallDir * 7;
                this.vy = (this.rageActive ? -16 : this.jumpForce) * 0.85;
                this.wallSlide = false;
                this.jumpBuffer = 0;
                this.coyoteTime = 0;
                game.effects[0].emit(this.x + (this.wallDir === 1 ? this.width : 0), this.y + this.height / 2, 'dust', 3);
            }
        }

        if (!jumpKey && this.vy < -3) this.vy *= 0.85;

        this.x += this.vx * s;
        this.y += this.vy * s;

        // Dash trigger – no cooldown in rage
        const canDash = this.dashCooldown <= 0 || this.rageActive;
        if (dashKey && !this.lastDashKey && canDash) {
            this._startDash(left, right);
            if (!this.rageActive) game.hitStop(80, 0.3);
        }
        this.lastDashKey = dashKey;

        // Melee attack
        if (attackKey && !this.lastAttackKey && !this.isAttacking) {
            this.isAttacking = true;
            this.attackTimer = this.rageActive ? 150 : 250;
            this.setState('attack');
            const aw = this.rageActive ? 55 : 35;
            const ax = this.direction === 1 ? this.x + this.width : this.x - aw;
            this.attackBox = { x: ax, y: this.y + 5, width: aw, height: 55 };
            game.effects[0].emit(ax + aw / 2, this.y + 30, 'slash');
        }
        this.lastAttackKey = attackKey;

        if (this.isAttacking && this.attackBox) {
            const aw = this.rageActive ? 55 : 35;
            this.attackBox.x = this.direction === 1 ? this.x + this.width : this.x - aw;
            this.attackBox.y = this.y + 5;
        }

        // Rage: NO contact-kill (was too OP and slow) — melee + dash kills still work
        // if (this.rageActive) this._checkRageContact(game);

        this._resolveCollisions(game);
        this._checkHazards(game);
        this._checkEnemies(game);

        this.updateAnim();
        this.updateSprite(dt);
    }

    /* ─── powers ─────────────────────────────────────────────────────── */

    _doTeleport(game) {
        const dist = this.TELE_DIST * this.direction;
        const newX = this.x + dist;

        // Ghost trail
        for (let f = 1; f <= 6; f++) {
            game.effects[0].emit(
                this.x + (dist / 6) * f,
                this.y + this.height / 2,
                'dash_trail'
            );
        }

        // Wipe enemies along path
        const minX = Math.min(this.x, newX);
        const maxX = Math.max(this.x, newX) + this.width;
        for (let i = game.entities.length - 1; i >= 1; i--) {
            const e = game.entities[i];
            if (e.died || e.markedForDeletion) continue;
            if (e.x + e.width >= minX && e.x <= maxX && Math.abs(e.y - this.y) < 110) {
                e.explode(game);
                game.addKill();
            }
        }

        this.x = newX;
        if (!this.rageActive) this.teleCooldown = this.TELE_COOLDOWN;
        this.teleFlash = 180;
        this.invulnerable = 300;

        game.shakeIntensity = 5;
        game.effects[0].emit(this.x + this.width / 2, this.y + this.height / 2, 'slash');
        game.effects[0].emit(this.x + this.width / 2, this.y + this.height, 'dust', 4);
    }

    _startDash(left, right) {
        this.dashActive = true;
        this.dashTimer = 150;
        if (!this.rageActive) this.dashCooldown = 500;
        this.dashDirX = left ? -1 : (right ? 1 : this.direction);
        this.dashDirY = 0;
    }

    _checkRageContact(game) {
        for (let i = game.entities.length - 1; i >= 1; i--) {
            const e = game.entities[i];
            if (e.died || e.markedForDeletion) continue;
            if (game.physics.checkCollision(this, e)) {
                e.explode(game);
                game.hitStop(60, 0.25);
                game.addKill();
            }
        }
    }

    _checkWall(game, dir) {
        const probe = { x: this.x + (dir === 1 ? this.width : -4), y: this.y + 8, width: 4, height: this.height - 16 };
        for (const p of game.level.platforms) {
            if (Math.abs(p.x - this.x) > p.width + 100) continue;
            if (game.physics.checkCollision(probe, p)) return true;
        }
        return false;
    }

    _resolveCollisions(game) {
        if (!game.level) return;
        this.wasGrounded = this.isGrounded;
        this.isGrounded = false;

        for (const p of game.level.platforms) {
            if (this.x + this.width < p.x - 10 || this.x > p.x + p.width + 10) continue;
            if (this.y + this.height < p.y - 10 || this.y > p.y + p.height + 10) continue;
            if (!game.physics.checkCollision(this, p)) continue;

            const ox = Math.min(this.x + this.width, p.x + p.width) - Math.max(this.x, p.x);
            const oy = Math.min(this.y + this.height, p.y + p.height) - Math.max(this.y, p.y);
            if (ox <= 0 || oy <= 0) continue;

            if (ox < oy) {
                if (this.x + this.width / 2 < p.x + p.width / 2) this.x -= ox;
                else this.x += ox;
                this.vx = 0;
            } else {
                if (this.y + this.height / 2 < p.y + p.height / 2) {
                    this.y = p.y - this.height;
                    this.vy = 0;
                    this.isGrounded = true;
                    this.coyoteTime = 130;  // Better coyote time for touch screens
                    if (p.isMoving) this.x += p.vx || 0;
                    if (!this.wasGrounded) {
                        game.effects[0].emit(this.x + this.width / 2, this.y + this.height, 'dust', 2);
                    }
                } else {
                    this.y = p.y + p.height;
                    this.vy = 0;
                }
            }
        }
    }

    _checkHazards(game) {
        if (!game.level || this.rageActive) return; // rage = full immunity
        for (const h of game.level.hazards) {
            if (h.type === 'pendulum') {
                if (!h.hitX || Math.abs(h.hitX - this.x) > 200) continue;
                if (game.physics.checkCollision(this, { x: h.hitX - 25, y: h.hitY, width: 50, height: 35 })) {
                    this.takeDamage(game); return;
                }
            } else {
                if (Math.abs(h.x - this.x) > 200) continue;
                if (game.physics.checkCollision(this, h)) { this.takeDamage(game); return; }
            }
        }
    }

    _checkEnemies(game) {
        for (let i = 1; i < game.entities.length; i++) {
            const e = game.entities[i];
            if (e.markedForDeletion || e.died) continue;

            if (this.attackBox && game.physics.checkCollision(this.attackBox, e)) {
                e.explode(game);
                this.attackBox = null;
                game.hitStop(this.rageActive ? 80 : 150, this.rageActive ? 0.2 : 0.12);
                game.addKill();
                return;
            }

            if (!this.dashActive && !this.rageActive && this.invulnerable <= 0 && game.physics.checkCollision(this, e)) {
                this.takeDamage(game);
                return;
            }
        }
    }

    /* ─── animation ──────────────────────────────────────────────────── */

    updateAnim() {
        if (this.isAttacking) this.setState('attack');
        else if (this.wallSlide) this.setState('jump');
        else if (!this.isGrounded) this.setState('jump');
        else if (Math.abs(this.vx) > 0.3) this.setState('run');
        else this.setState('idle');
    }

    updateSprite(dt) {
        const sp = this.sprites[this.currentState];
        if (sp) sp.update(dt);
    }

    /* ─── draw ───────────────────────────────────────────────────────── */

    draw(ctx) {
        const sp = this.sprites[this.currentState];
        if (!sp) return;
        if (this.invulnerable > 0 && Math.floor(this.invulnerable / 50) % 2 === 0) return;

        const dw = this.rageActive ? 112 : 100;
        const dh = this.rageActive ? 112 : 100;
        const dx = this.x + this.width / 2 - dw / 2;
        const dy = this.y + this.height - dh + 8;

        ctx.save();

        if (this.rageActive) {
            // ── FAST RAGE DRAW (no shadowBlur, no createRadialGradient) ──
            const t = Date.now();
            const glow = 6 + ((Math.sin(t / 80) + 1) * 5) | 0;  // integer 6-16px

            // Single sprite draw with drop-shadow via filter (GPU-cheap vs shadowBlur)
            ctx.filter = `brightness(0.6) saturate(5) hue-rotate(340deg) drop-shadow(0 0 ${glow}px rgba(255,0,0,0.95))`;
            sp.draw(ctx, dx, dy, dw, dh, this.direction, null);
            ctx.filter = 'none';

            // ── RED EYES  (flat arcs — zero gradient allocations) ─────────
            const eyeY = dy + dh * 0.29;
            const offA = this.direction === 1 ? 0.53 : 0.28;
            const offB = this.direction === 1 ? 0.65 : 0.40;
            const a = 0.8 + 0.2 * Math.sin(t / 45);  // flicker

            ctx.globalAlpha = a;
            // Soft halo (single slightly-larger arc)
            ctx.fillStyle = `rgba(200,0,0,0.4)`;
            ctx.beginPath(); ctx.arc(dx + dw * offA, eyeY, 7, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(dx + dw * offB, eyeY, 7, 0, Math.PI * 2); ctx.fill();
            // Bright core
            ctx.fillStyle = '#ff2200';
            ctx.beginPath(); ctx.arc(dx + dw * offA, eyeY, 3.5, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(dx + dw * offB, eyeY, 3.5, 0, Math.PI * 2); ctx.fill();
            // Hot white centre
            ctx.fillStyle = '#ffcccc';
            ctx.beginPath(); ctx.arc(dx + dw * offA, eyeY, 1.2, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(dx + dw * offB, eyeY, 1.2, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = 1;

        } else if (this.teleFlash > 0) {
            // Cyan after-image on arrival (one extra draw, fading out)
            ctx.globalAlpha = this.teleFlash / 180;
            ctx.filter = 'brightness(0) invert(1) sepia(1) saturate(5) hue-rotate(160deg)';
            sp.draw(ctx, dx - 20 * this.direction, dy, dw, dh, this.direction, null);
            ctx.globalAlpha = 1;
            ctx.filter = 'none';
            sp.draw(ctx, dx, dy, dw, dh, this.direction, '#000000');
        } else {
            sp.draw(ctx, dx, dy, dw, dh, this.direction, '#000000');
        }

        ctx.restore();
    }

    /* ── HUD bars (called by GameEngine in screen-space) ──────────────── */

    drawHUD(ctx, W, H) {
        const by = H - 24;

        ctx.save();
        ctx.font = '10px "Courier New", monospace';
        ctx.textAlign = 'left';

        // Rage bar
        const ragePct = this.rageActive
            ? this.rageTimer / this.RAGE_DURATION
            : (this.rageCooldown > 0 ? 0 : 1);

        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(W / 2 - 125, by, 105, 10);
        ctx.fillStyle = this.rageActive
            ? `rgba(${220 + Math.sin(Date.now() / 80) * 35 | 0},20,20,0.95)`
            : (this.rageCooldown > 0 ? '#3a0000' : '#880000');
        ctx.fillRect(W / 2 - 125, by, 105 * ragePct, 10);
        ctx.strokeStyle = this.rageActive ? '#f00' : '#440000';
        ctx.lineWidth = 1;
        ctx.strokeRect(W / 2 - 125, by, 105, 10);
        ctx.fillStyle = '#ccc';
        ctx.fillText('RAGE [Q]', W / 2 - 125, by - 3);

        // Shadow Step bar
        const telePct = this.rageActive ? 1 : (1 - this.teleCooldown / this.TELE_COOLDOWN);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(W / 2 + 20, by, 105, 10);
        ctx.fillStyle = this.rageActive ? '#00aaff' : (this.teleCooldown <= 0 ? '#0066aa' : '#001830');
        ctx.fillRect(W / 2 + 20, by, 105 * Math.max(0, telePct), 10);
        ctx.strokeStyle = this.rageActive ? '#0cf' : (this.teleCooldown <= 0 ? '#0099cc' : '#003355');
        ctx.strokeRect(W / 2 + 20, by, 105, 10);
        ctx.fillStyle = '#ccc';
        ctx.fillText('SHADOW [E]', W / 2 + 20, by - 3);

        ctx.restore();
    }
}
