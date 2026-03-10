import GameEngine from './core/GameEngine.js';
import AssetManager from './core/AssetManager.js';

window.addEventListener('DOMContentLoaded', async () => {
    try {
        const canvas = document.getElementById('gameCanvas');
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;

        const INTRO_DURATION = 4200;
        const introEl = document.getElementById('studio-intro');
        const loadingSc = document.getElementById('loadingScreen');
        const mainMenu = document.getElementById('mainMenu');

        const assetManager = new AssetManager();
        const assetPromise = assetManager.loadAll();

        const introDonePromise = new Promise(resolve => setTimeout(resolve, INTRO_DURATION));

        // Timeout fallback: if assets take more than 10 seconds, force start to bypass hangs
        const timeoutPromise = new Promise(resolve => setTimeout(resolve, 10000));

        await Promise.race([
            Promise.all([assetPromise, introDonePromise]),
            timeoutPromise
        ]);

        // Dismiss intro
        if (introEl) {
            introEl.classList.add('fade-out');
            await new Promise(r => setTimeout(r, 900));  // fade-out duration
            introEl.style.display = 'none';
        }

        // Show main menu (loadingScreen stays hidden — we skip it entirely)
        if (loadingSc) loadingSc.style.display = 'none';
        mainMenu.classList.remove('hidden');

        // ── Game setup ───────────────────────────────────────────────────
        const game = new GameEngine(canvas, assetManager);
        const uiMenu = mainMenu;
        const uiStory = document.getElementById('storyScreen');
        const uiGameover = document.getElementById('gameOverScreen');

        document.getElementById('btn-play').addEventListener('click', () => {
            uiMenu.classList.add('hidden');
            uiStory.classList.remove('hidden');
        });

        // Robust check for touch-enabled devices
        const isTouchDevice = () => 'ontouchstart' in window || navigator.maxTouchPoints > 0;

        const requestLandscapeFullscreen = async () => {
            try {
                if (document.documentElement.requestFullscreen) {
                    await document.documentElement.requestFullscreen();
                }
                if (screen.orientation && screen.orientation.lock) {
                    await screen.orientation.lock("landscape");
                }
            } catch (e) {
                console.warn("Fullscreen/Orientation lock failed:", e);
            }
        };

        document.getElementById('btn-start').addEventListener('click', () => {
            uiStory.classList.add('hidden');
            if (isTouchDevice()) {
                document.getElementById('touch-controls').style.display = 'block';
                requestLandscapeFullscreen();
            }
            game.start();
        });

        document.getElementById('btn-restart').addEventListener('click', () => {
            uiGameover.classList.add('hidden');
            if (isTouchDevice()) {
                document.getElementById('touch-controls').style.display = 'block';
            }
            game.restart();
        });

        window.addEventListener('resize', () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            game.resize(window.innerWidth, window.innerHeight);
        });

        game.onGameOver = (sector, kills) => {
            const el = document.getElementById('end-stats');
            if (el) el.textContent = `SECTOR: ${sector} · KILLS: ${kills}`;
            uiGameover.classList.remove('hidden');
            document.getElementById('touch-controls').style.display = 'none';
        };
    } catch (err) {
        const loadingSc = document.getElementById('loadingScreen');
        if (loadingSc) {
            loadingSc.style.display = 'flex';
            loadingSc.innerHTML = `<div style="color:red; padding:20px; text-transform:none; font-family:sans-serif;">
                <b>CRITICAL ERROR:</b><br>${err.message}<br><br>
                <button onclick="localStorage.clear(); location.reload();" style="font-size:12px; padding:10px;">Clear Data & Reload</button>
            </div>`;
        }
        console.error(err);
    }
});
