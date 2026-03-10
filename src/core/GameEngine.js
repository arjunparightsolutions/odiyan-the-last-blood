import Input from './Input.js';
import Physics from './Physics.js';
import Hero from '../entities/Hero.js';
import Enemy from '../entities/Enemy.js';
import LevelGenerator from './LevelGenerator.js';
import ParticleSystem from '../effects/ParticleSystem.js';
import SoundManager from './SoundManager.js';

export default class GameEngine {
    constructor(canvas, assetManager) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.width = canvas.width;
        this.height = canvas.height;
        this.assetManager = assetManager;

        this.input = new Input();
        this.physics = new Physics();
        this.sound = new SoundManager();
        this._soundReady = false;

        // Game State
        this.cameraX = 0;
        this.cameraY = 0;
        this.shakeIntensity = 0;
        this.timeScale = 1.0;
        this.hitFlash = 0; // New visual juice
        this.isRunning = false;
        this.projectiles = [];

        this.kills = 0;
        this.combo = 0;
        this.comboTimer = 0;
        this.maxSector = parseInt(localStorage.getItem('odiyan_max_sector')) || 0;

        // Visual FX
        this.isRageMode = false;
        this.rageKillStreak = 0;

        // Pre-cache the vignette gradient
        this._vignetteCanvas = null;
        this._vignetteW = 0;
        this._vignetteH = 0;

        // BG set cycles based on distance
        this.bgSets = ['1', '2', '3', '4', '5', '6', '7', '8'];
        this.bgSetIndex = 0;
        this.bgTimeOfDay = 'Night';
    }

    init() {
        this.level = new LevelGenerator();
        this.effects = [new ParticleSystem()];
        this.entities = [new Hero(100, 350, this.assetManager)];
        this.projectiles = [];
        this.cameraX = 0;
        this.cameraY = 0;
        this.kills = 0;
        this.rageKillStreak = 0;
        this.isRageMode = false;
        this.bgSetIndex = 0;
        this.bgTimeOfDay = 'Night';
        this.combo = 0;
        this.comboTimer = 0;
        this.hitFlash = 0;
        this._spawnEnemies();
        this.updateHUD();
        this.victoryActive = false;
        this.victoryTimer = 0;
    }

    _spawnEnemies() {
        if (this.level.enemiesToSpawn && this.level.enemiesToSpawn.length > 0) {
            for (const e of this.level.enemiesToSpawn) {
                this.entities.push(new Enemy(e.x, e.y, this.assetManager, e.type));
            }
            this.level.enemiesToSpawn = [];
        }
    }

    start() {
        this.init();
        this.isRunning = true;
        this.lastTime = performance.now();

        if (!this._soundReady) {
            this._soundReady = true;
            this.sound.init().then(() => {
                this.sound.playBGM();
            });
        } else {
            this.sound.resume();
            this.sound.playBGM();
        }

        this._raf = requestAnimationFrame((t) => this.loop(t));
    }

    restart() {
        this.init();
        this.isRunning = true;
        this.lastTime = performance.now();
        this.sound.resume();
        this.sound.playBGM();
        this._raf = requestAnimationFrame((t) => this.loop(t));
    }

    loop(timestamp) {
        if (!this.isRunning) return;

        let dt = timestamp - this.lastTime;
        if (dt > 50) dt = 16.67; // Cap at ~60fps equivalent
        this.lastTime = timestamp;

        dt *= this.timeScale;

        this.update(dt);
        this.draw();

        this._raf = requestAnimationFrame((t) => this.loop(t));
    }

    update(dt) {
        if (this.shakeIntensity > 0) this.shakeIntensity *= 0.9;
        if (this.shakeIntensity < 0.5) this.shakeIntensity = 0;
        if (this.hitFlash > 0) this.hitFlash -= dt * 0.005;

        if (this.comboTimer > 0) {
            this.comboTimer -= dt;
            if (this.comboTimer <= 0) this.combo = 0; // Reset combo
        }

        this.level.update(dt);
        this.effects[0].update(dt, this);

        // Update projectiles
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const b = this.projectiles[i];
            b.x += b.vx;
            b.y += b.vy;
            b.life -= dt * 0.001;
            if (b.life <= 0) { this.projectiles.splice(i, 1); continue; }

            // Check hit on hero
            const hero = this.entities[0];
            if (hero && b.isHostile && !hero.rageActive && this.physics.checkCollision(
                { x: b.x - 3, y: b.y - 3, width: 6, height: 6 }, hero
            )) {
                if (!hero.dashActive) {
                    hero.takeDamage(this);
                    this.projectiles.splice(i, 1);
                }
            }
        }

        // Update entities
        for (let i = this.entities.length - 1; i >= 0; i--) {
            const entity = this.entities[i];
            entity.update(dt, this);
            if (entity.markedForDeletion) {
                this.entities.splice(i, 1);
            }
        }

        // Camera
        const hero = this.entities[0];
        if (hero) {
            const targetX = hero.x - this.width * 0.35 + (hero.vx * 15);
            const targetY = hero.y - this.height * 0.5;
            this.cameraX += (targetX - this.cameraX) * 0.08;
            this.cameraY += (targetY - this.cameraY) * 0.05;
            if (this.cameraX < 0) this.cameraX = 0;

            // Fix for mobile: if screen height is shorter than the world floor (y=460),
            // we MUST allow the camera to pan downwards (positive Y) to see the action.
            const maxCamY = Math.max(0, 560 - this.height);
            if (this.cameraY > maxCamY) this.cameraY = maxCamY;

            this.updateHUD(hero);

            // ── Infinite level streaming ─────────────────────────────
            this.level.extend(hero.x);

            // Spawn any newly generated enemies
            if (this.level.enemiesToSpawn.length > 0) {
                this._spawnEnemies();
            }

            // ── Boss gate check ──────────────────────────────────────
            // Returns boss type string when hero enters an arena, null otherwise
            const bossAlert = this.level.checkBossGate(hero.x);
            if (bossAlert) {
                // Dramatic boss-entry effect
                this.hitFlash = 0.8;
                this.shakeIntensity = 20;
                this.timeScale = 0.2;
                setTimeout(() => { this.timeScale = 1.0; }, 700);
                this._bossAnnounce = {
                    type: bossAlert,
                    timer: 3000,   // ms to show announcement
                    isFinal: bossAlert === 'MegaBoss',
                };
            }

            if (this._bossAnnounce && this._bossAnnounce.timer > 0) {
                this._bossAnnounce.timer -= dt;
            }

            // ── Run sound ────────────────────────────────────────────
            const isRunning = this.isRunning && Math.abs(hero.vx) > 0.5 && hero.isGrounded;
            if (isRunning) this.sound.startRun();
            else this.sound.stopRun();

            // ── BG environment cycle (every 5 000 px) ────────────────
            const newBgIdx = Math.floor(hero.x / 5000) % this.bgSets.length;
            if (newBgIdx !== this.bgSetIndex) this.bgSetIndex = newBgIdx;

            this.isRageMode = this.rageKillStreak >= 5;

            // ── Victory – ONLY at sector 1000 (x ≥ 100 000) ────────
            if (hero.x >= 100_000 && !this.victoryActive) {
                this.triggerVictory();
            }

            // Fall-off-world death
            if (hero.y > this.cameraY + this.height + 500) {
                this.gameOver(hero);
            }
        }
    }

    draw() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.width, this.height);

        ctx.save();

        // Shake
        if (this.shakeIntensity > 0) {
            const sx = (Math.random() - 0.5) * this.shakeIntensity;
            const sy = (Math.random() - 0.5) * this.shakeIntensity;
            ctx.translate(sx, sy);
        }

        // Parallax BG
        this.drawBackground(ctx);

        // World space
        ctx.translate(-Math.round(this.cameraX), -Math.round(this.cameraY));

        // Level
        this.level.draw(ctx, this.cameraX, this.cameraY, this.width, this.height);

        // Entities: enemies first, hero on top
        for (let i = this.entities.length - 1; i > 0; i--) {
            const e = this.entities[i];
            if (e.x > this.cameraX - 200 && e.x < this.cameraX + this.width + 200) {
                e.draw(ctx);
            }
        }
        if (this.entities[0]) this.entities[0].draw(ctx);

        // Projectiles
        for (const b of this.projectiles) {
            ctx.fillStyle = b.color || '#f00';
            ctx.fillRect(b.x - 4, b.y - 1, 8, 2);
        }

        // Effects
        this.effects[0].draw(ctx);

        ctx.restore();

        // Hit flash overlay
        if (this.hitFlash > 0) {
            ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(this.hitFlash, 1.0)})`;
            ctx.fillRect(0, 0, this.width, this.height);
        }

        // Vignette overlay
        this.drawVignette(ctx);

        // Rage Mode –  animated crimson aura overlay
        const hero = this.entities[0];
        const inRage = hero && hero.rageActive;
        if (inRage) {
            const t = Date.now();
            const pulse = 0.5 + 0.5 * Math.sin(t / 70);

            // Pulsing blood-red vignette border
            const rv = ctx.createRadialGradient(
                this.width / 2, this.height / 2, this.height * 0.25,
                this.width / 2, this.height / 2, this.height * 0.85
            );
            rv.addColorStop(0, 'rgba(0,0,0,0)');
            rv.addColorStop(0.7, `rgba(${160 + pulse * 60 | 0},0,0,${0.22 * pulse})`);
            rv.addColorStop(1, `rgba(${200 + pulse * 55 | 0},0,0,${0.55 * pulse})`);
            ctx.fillStyle = rv;
            ctx.fillRect(0, 0, this.width, this.height);

            // Screen-edge blood seep
            const edgeAlpha = 0.18 + 0.18 * pulse;
            ctx.fillStyle = `rgba(140,0,0,${edgeAlpha})`;
            ctx.fillRect(0, 0, this.width, 6);
            ctx.fillRect(0, this.height - 6, this.width, 6);
            ctx.fillRect(0, 0, 6, this.height);
            ctx.fillRect(this.width - 6, 0, 6, this.height);

            // ODIYAN RAGE text
            const fade = Math.min(1, (hero.RAGE_DURATION - hero.rageTimer + 300) / 300);
            const textFade = Math.min(1, hero.rageTimer / 500); // fade out near end
            ctx.save();
            ctx.globalAlpha = Math.min(fade, textFade);
            ctx.fillStyle = `rgba(255,${20 + pulse * 40 | 0},20,0.95)`;
            ctx.font = `900 ${28 + pulse * 4 | 0}px Cinzel, Arial`;
            ctx.textAlign = 'center';
            ctx.shadowBlur = 20;
            ctx.shadowColor = '#f00';
            ctx.fillText('— ODIYAN RAGE —', this.width / 2, 56);
            ctx.restore();
        }

        // Draw Combo Text
        if (this.combo > 1) {
            ctx.fillStyle = '#ff3333';
            ctx.font = '900 48px Cinzel, Arial';
            ctx.textAlign = 'center';
            ctx.shadowColor = '#000';
            ctx.shadowBlur = 10;
            ctx.fillText(`${this.combo} HITS!`, this.width / 2, this.height * 0.3 - (this.comboTimer / 2000) * 20);
            ctx.shadowBlur = 0;
        }

        // Boss entry announcement banner
        if (this._bossAnnounce && this._bossAnnounce.timer > 0) {
            const ba = this._bossAnnounce;
            const alpha = Math.min(1, ba.timer / 400) * Math.min(1, (3000 - (3000 - ba.timer)) / 400);
            const pulse = 0.6 + 0.4 * Math.sin(Date.now() / 80);
            const isFinal = ba.isFinal;

            ctx.save();
            ctx.globalAlpha = Math.max(0, alpha);

            // Dark strip background
            ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(0, this.height * 0.38, this.width, this.height * 0.24);

            // Left + right red borders
            ctx.fillStyle = isFinal ? `rgba(255,170,0,${0.8 * pulse})` : `rgba(200,0,0,${0.8 * pulse})`;
            ctx.fillRect(0, this.height * 0.38, this.width, 3);
            ctx.fillRect(0, this.height * 0.38 + this.height * 0.24 - 3, this.width, 3);

            // Title
            ctx.fillStyle = isFinal ? '#ffcc00' : '#ff2200';
            ctx.font = `900 ${this.height * 0.07 | 0}px Cinzel, serif`;
            ctx.textAlign = 'center';
            ctx.shadowBlur = 24 * pulse;
            ctx.shadowColor = isFinal ? '#ffaa00' : '#ff0000';
            const label = isFinal ? '— FINAL BOSS —' : '— BOSS ENCOUNTER —';
            ctx.fillText(label, this.width / 2, this.height * 0.47);

            ctx.fillStyle = '#ccc';
            ctx.font = `${this.height * 0.035 | 0}px "Courier New", monospace`;
            ctx.shadowBlur = 0;
            ctx.fillText(ba.type.toUpperCase(), this.width / 2, this.height * 0.555);
            ctx.restore();
        }

        // Draw Hero HUD (power bars)
        if (this.entities[0] && this.entities[0].drawHUD) {
            this.entities[0].drawHUD(ctx, this.width, this.height);
        }

        // Victory cinematic (full-screen, drawn last, in screen space)
        this.drawVictoryCinematic(ctx);
    }

    drawBackground(ctx) {
        // Try sprite-sheet BG layers first
        const envSet = this.bgSets[this.bgSetIndex] || '1';
        const tod = this.bgTimeOfDay;
        const speeds = [0, 0.04, 0.12, 0.28, 0.55];
        let anyDrawn = false;

        for (let i = 1; i <= 5; i++) {
            const img = this.assetManager.getBg(envSet, tod, i.toString());
            if (img && img.width > 0) {
                const sc = this.height / img.height;
                const sw = img.width * sc;
                const off = (this.cameraX * speeds[i - 1]) % sw;
                ctx.drawImage(img, -off, 0, sw, this.height);
                ctx.drawImage(img, -off + sw, 0, sw, this.height);
                if (-off + sw * 2 < this.width) ctx.drawImage(img, -off + sw * 2, 0, sw, this.height);
                anyDrawn = true;
            }
        }

        if (!anyDrawn) this._drawProceduralCity(ctx);
    }

    _drawProceduralCity(ctx) {
        const W = this.width, H = this.height;
        const cx = this.cameraX;

        // ── Sky gradient ────────────────────────────────────────────
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#00000a');
        sky.addColorStop(0.55, '#0a000f');
        sky.addColorStop(1, '#1a0008');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // ── Blood-red moon ──────────────────────────────────────────
        const moonX = (W * 0.82 - cx * 0.01 + 10000) % W;
        ctx.save();
        const mg = ctx.createRadialGradient(moonX, 80, 10, moonX, 80, 55);
        mg.addColorStop(0, 'rgba(255,60,40,0.9)');
        mg.addColorStop(0.6, 'rgba(180,10,10,0.4)');
        mg.addColorStop(1, 'rgba(100,0,0,0)');
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(moonX, 80, 55, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        // ── City layers (3-pass parallax) ───────────────────────────
        const layers = [
            { spd: 0.05, minH: 160, maxH: 280, color: '#050508', count: 12 },
            { spd: 0.15, minH: 90, maxH: 170, color: '#08080e', count: 18 },
            { spd: 0.30, minH: 40, maxH: 100, color: '#0d0d16', count: 26 },
        ];

        for (const layer of layers) {
            const off = (cx * layer.spd) % (W / layer.count * 2);
            ctx.fillStyle = layer.color;
            // Seed buildings deterministically so they don't shimmer
            for (let b = -2; b < layer.count + 2; b++) {
                const seed = b * 137.5 + layer.spd * 1000;
                const bw = 40 + (seed % 80);
                const bh = layer.minH + (seed % (layer.maxH - layer.minH));
                const bx = b * (W / layer.count) - off;
                const by = H - bh - 40;
                ctx.fillRect(bx, by, bw - 4, bh);

                // Window lights
                if (layer.spd > 0.1) {
                    const rows = Math.floor(bh / 22), cols = Math.floor((bw - 10) / 14);
                    for (let r = 0; r < rows; r++) {
                        for (let c = 0; c < cols; c++) {
                            const on = (Math.floor(seed + r * 7 + c * 13)) % 3 === 0;
                            if (!on) continue;
                            const wc = ((r + c) % 2 === 0) ? 'rgba(0,80,255,0.35)' : 'rgba(255,80,20,0.25)';
                            ctx.fillStyle = wc;
                            ctx.fillRect(bx + 6 + c * 14, by + 8 + r * 22, 8, 5);
                        }
                    }
                    ctx.fillStyle = layer.color;
                }
            }
        }

        // ── Ground glow strip ───────────────────────────────────────
        const gg = ctx.createLinearGradient(0, H - 60, 0, H);
        gg.addColorStop(0, 'rgba(180,0,0,0.0)');
        gg.addColorStop(1, 'rgba(180,0,0,0.25)');
        ctx.fillStyle = gg;
        ctx.fillRect(0, H - 60, W, 60);
    }

    drawVignette(ctx) {
        if (this._vignetteW !== this.width || this._vignetteH !== this.height) {
            this._vignetteCanvas = document.createElement('canvas');
            this._vignetteCanvas.width = this.width;
            this._vignetteCanvas.height = this.height;
            const vc = this._vignetteCanvas.getContext('2d');
            const g = vc.createRadialGradient(
                this.width / 2, this.height / 2, this.height * 0.35,
                this.width / 2, this.height / 2, this.height * 0.9
            );
            g.addColorStop(0, 'rgba(0,0,0,0)');
            g.addColorStop(1, 'rgba(0,0,0,0.7)');
            vc.fillStyle = g;
            vc.fillRect(0, 0, this.width, this.height);
            this._vignetteW = this.width;
            this._vignetteH = this.height;
        }
        ctx.drawImage(this._vignetteCanvas, 0, 0);
    }

    updateHUD(hero) {
        const h = hero || this.entities[0];
        if (!h) return;
        const sector = Math.floor(h.x / 100);
        const sEl = document.getElementById('hud-sector');
        const kEl = document.getElementById('hud-kills');

        // Next boss gate distance
        const gates = [200, 400, 600, 800, 1000];
        const nextGate = gates.find(g => sector < g) || 1000;
        const pct = Math.min(100, Math.floor((sector / nextGate) * 100));
        const label = sector >= 1000 ? 'COMPLETE' : `SECTOR ${sector} / 1000  ▶ BOSS @ ${nextGate}`;

        if (sEl) sEl.textContent = label;
        if (kEl) kEl.textContent = `KILLS: ${this.kills}`;
    }

    addKill() {
        this.kills++;
        this.rageKillStreak++;
        this.combo++;
        this.comboTimer = 2000;
        this.sound.playKill();
        this.updateHUD();
    }

    hitStop(duration = 150, scale = 0.15) {
        this.timeScale = scale;
        this.shakeIntensity = 15 + this.combo * 2; // Shake scales with combo
        this.hitFlash = 0.5; // Trigger screen flash
        setTimeout(() => { this.timeScale = 1.0; }, duration);
    }

    gameOver(hero) {
        this.isRunning = false;
        this.sound.stopBGM();
        this.sound.stopRun();
        const sector = Math.floor(hero.x / 100);
        if (sector > this.maxSector) {
            this.maxSector = sector;
            localStorage.setItem('odiyan_max_sector', this.maxSector);
        }
        localStorage.setItem('odiyan_kills', (parseInt(localStorage.getItem('odiyan_kills')) || 0) + this.kills);
        if (this.onGameOver) this.onGameOver(sector, this.kills);
    }

    triggerBossPhase(boss) {
        // Called when a MegaBoss crosses a phase threshold (66% or 33% HP)
        this.hitFlash = 0.7;
        this.shakeIntensity = 18;
        this.timeScale = 0.25;
        setTimeout(() => { this.timeScale = 1.0; }, 600);
        // Brief blinding white flash on canvas
        setTimeout(() => { this.hitFlash = 0; }, 700);
    }

    triggerVictory() {
        // Called when MegaBoss dies
        if (this.victoryActive) return;
        this.victoryActive = true;
        this.victoryTimer = 0;
        this.victoryPhase = 0;

        // Stop normal game sounds, stop game loop after cinematic
        this.sound.stopRun();
        this.sound.stopBGM();

        // Save best
        const hero = this.entities[0];
        if (hero) {
            const sector = Math.floor(hero.x / 100);
            if (sector > this.maxSector) {
                this.maxSector = sector;
                localStorage.setItem('odiyan_max_sector', this.maxSector);
            }
        }
        localStorage.setItem('odiyan_kills', (parseInt(localStorage.getItem('odiyan_kills')) || 0) + this.kills);
    }

    drawVictoryCinematic(ctx) {
        if (!this.victoryActive) return;
        this.victoryTimer += 16.67;
        const t = this.victoryTimer;
        const W = this.width, H = this.height;
        const PI2 = Math.PI * 2;

        // ── Phase 0 – 800ms: Flash white then fade to black ─────────────
        if (t < 800) {
            ctx.fillStyle = `rgba(255,255,255,${Math.max(0, 1 - t / 400)})`;
            ctx.fillRect(0, 0, W, H);
            if (t > 400) {
                ctx.fillStyle = `rgba(0,0,0,${(t - 400) / 400})`;
                ctx.fillRect(0, 0, W, H);
            }
            return;
        }

        // Black base for all subsequent phases
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);

        // ── Phase 1 – 800-2400ms: "HUMANITY HAS BEEN FREED" ────────────
        if (t >= 800 && t < 2400) {
            const a = Math.min(1, (t - 800) / 500);
            ctx.save();
            ctx.globalAlpha = a;
            ctx.fillStyle = '#fff';
            ctx.font = `900 ${H * 0.05 | 0}px Cinzel, serif`;
            ctx.textAlign = 'center';
            ctx.shadowBlur = 30; ctx.shadowColor = '#fff';
            ctx.fillText('HUMANITY HAS BEEN FREED', W / 2, H * 0.4);
            ctx.restore();
            return;
        }

        // ── Phase 2 – 2400-5000ms: Ghost Odiyans spiral in ─────────────
        if (t < 5000) {
            const prog = (t - 2400) / 2600;
            // Draw 8 ghost silhouettes orbiting
            ctx.save();
            ctx.fillStyle = 'rgba(180,230,255,0.15)';
            ctx.shadowColor = '#adf'; ctx.shadowBlur = 14;
            for (let i = 0; i < 8; i++) {
                const ang = (i / 8) * PI2 + prog * PI2 * 1.5;
                const rad = 130 + Math.sin(prog * PI2 + i) * 30;
                const gx = W / 2 + Math.cos(ang) * rad;
                const gy = H / 2 + Math.sin(ang) * rad * 0.4;
                const scale = 0.6 + 0.4 * prog;
                ctx.save();
                ctx.translate(gx, gy);
                ctx.scale(scale, scale);
                // Simple humanoid silhouette
                ctx.beginPath();
                ctx.arc(0, -30, 12, 0, PI2); ctx.fill(); // head
                ctx.fillRect(-12, -18, 24, 40);           // body
                ctx.fillRect(-20, 22, 12, 30);            // left leg
                ctx.fillRect(8, 22, 12, 30);             // right leg
                ctx.restore();
            }
            ctx.restore();

            // Text: "The Odiyans live on..."
            const ta = Math.min(1, (t - 3000) / 700);
            ctx.save();
            ctx.globalAlpha = ta;
            ctx.fillStyle = 'rgba(160,220,255,0.9)';
            ctx.font = `italic ${H * 0.035 | 0}px Cinzel, serif`;
            ctx.textAlign = 'center';
            ctx.fillText('The Odiyans live on...', W / 2, H * 0.75);
            ctx.restore();
            return;
        }

        // ── Phase 3 – 5000-7500ms: Ajay closes his eyes — narration ────
        if (t < 7500) {
            const prog = (t - 5000) / 2500;
            // Faint ghost ring still visible
            ctx.save();
            ctx.globalAlpha = 0.07;
            ctx.fillStyle = '#adf';
            for (let i = 0; i < 8; i++) {
                const ang = (i / 8) * PI2 + prog * PI2 * 0.3;
                ctx.beginPath();
                ctx.arc(W / 2 + Math.cos(ang) * 130, H / 2 + Math.sin(ang) * 52, 20, 0, PI2);
                ctx.fill();
            }
            ctx.restore();

            const lines = [
                '"The darkness is gone…"',
                '"…but darkness never truly sleeps."',
            ];
            lines.forEach((line, i) => {
                const la = Math.min(1, Math.max(0, (prog - i * 0.4) * 2.5));
                ctx.save();
                ctx.globalAlpha = la;
                ctx.fillStyle = '#ddd';
                ctx.font = `${H * 0.03 | 0}px "Courier New", monospace`;
                ctx.textAlign = 'center';
                ctx.fillText(line, W / 2, H * 0.4 + i * H * 0.1);
                ctx.restore();
            });
            return;
        }

        // ── Phase 4 – 7500ms+: "ODIYAN WILL RETURN" ────────────────────
        const oa = Math.min(1, (t - 7500) / 800);
        const pulse = 0.75 + 0.25 * Math.sin(t / 200);

        // Gold radial glow
        ctx.save();
        const grad = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W * 0.5);
        grad.addColorStop(0, `rgba(200,150,0,${0.12 * oa})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = oa;
        ctx.fillStyle = `rgba(${220 + pulse * 35 | 0},${170 + pulse * 40 | 0},0,1)`;
        ctx.font = `900 ${H * 0.09 | 0}px Cinzel, serif`;
        ctx.textAlign = 'center';
        ctx.shadowBlur = 35 * pulse;
        ctx.shadowColor = '#ffaa00';
        ctx.fillText('ODIYAN WILL RETURN', W / 2, H * 0.42);
        ctx.restore();

        // Subtitle
        if (t > 8800) {
            const sa = Math.min(1, (t - 8800) / 600);
            ctx.save();
            ctx.globalAlpha = sa;
            ctx.fillStyle = 'rgba(140,120,80,0.9)';
            ctx.font = `${H * 0.028 | 0}px "Courier New", monospace`;
            ctx.textAlign = 'center';
            ctx.fillText('—  PART  II  COMING  —', W / 2, H * 0.58);
            ctx.restore();
        }

        // Play Again prompt
        if (t > 10000) {
            const ba = 0.5 + 0.5 * Math.sin(t / 500);
            ctx.save();
            ctx.globalAlpha = ba * Math.min(1, (t - 10000) / 800);
            ctx.fillStyle = '#888';
            ctx.font = `${H * 0.022 | 0}px "Courier New", monospace`;
            ctx.textAlign = 'center';
            ctx.fillText('Press  SPACE  to play again', W / 2, H * 0.82);
            ctx.restore();

            // Watch for space key
            if (this.input.isDown('Space')) {
                this.victoryActive = false;
                this.victoryTimer = 0;
                this.restart();
            }
        }
    }

    resize(w, h) {
        this.width = w;
        this.height = h;
        this._vignetteW = 0; // Force rebuild
    }
}
