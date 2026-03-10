export default class AssetManager {
    constructor() {
        this.images = {};
        this.loaded = 0;
        this.total = 0;

        // Define globs for Vite to pre-bundle these paths
        this.heroGlob = import.meta.glob('../../Hero/*.png', { eager: true, query: '?url', import: 'default' });
        this.knight1Glob = import.meta.glob('../../Knight_1/*.png', { eager: true, query: '?url', import: 'default' });
        this.knight2Glob = import.meta.glob('../../Knight_2/*.png', { eager: true, query: '?url', import: 'default' });
        this.knight3Glob = import.meta.glob('../../Knight_3/*.png', { eager: true, query: '?url', import: 'default' });
        this.boss1Glob = import.meta.glob('../../Boss 1/*.png', { eager: true, query: '?url', import: 'default' });
        this.boss2Glob = import.meta.glob('../../Boss 2/*.png', { eager: true, query: '?url', import: 'default' });
        this.bgGlob = import.meta.glob('../../bg/**/*.png', { eager: true, query: '?url', import: 'default' });
    }

    async loadAll() {
        const promises = [];

        const loadCategory = (globObj, categoryName) => {
            this.images[categoryName] = {};
            for (const path in globObj) {
                const url = globObj[path];
                // Extract filename without extension
                const filename = path.split('/').pop().replace('.png', '');

                this.total++;
                const p = new Promise((resolve) => {
                    const img = new Image();
                    img.onload = () => {
                        this.images[categoryName][filename] = img;
                        this.loaded++;
                        resolve();
                    };
                    img.onerror = () => {
                        console.error(`Failed to load ${url}`);
                        resolve();
                    }
                    img.src = url;
                });
                promises.push(p);
            }
        };

        loadCategory(this.heroGlob, 'Hero');
        loadCategory(this.knight1Glob, 'Knight_1');
        loadCategory(this.knight2Glob, 'Knight_2');
        loadCategory(this.knight3Glob, 'Knight_3');
        loadCategory(this.boss1Glob, 'Boss_1');
        loadCategory(this.boss2Glob, 'Boss_2');

        // Custom load for BG due to nested Day/Night structure
        this.images['bg'] = {};
        for (const path in this.bgGlob) {
            const url = this.bgGlob[path];
            // path is like '../../bg/1/Day/1.png'
            const parts = path.split('/');
            const numberDir = parts[parts.length - 3]; // '1'
            const timeDir = parts[parts.length - 2];   // 'Day'
            const filename = parts[parts.length - 1].replace('.png', ''); // '1'

            if (!this.images['bg'][numberDir]) this.images['bg'][numberDir] = {};
            if (!this.images['bg'][numberDir][timeDir]) this.images['bg'][numberDir][timeDir] = {};

            this.total++;
            const p = new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                    this.images['bg'][numberDir][timeDir][filename] = img;
                    this.loaded++;
                    resolve();
                };
                img.onerror = () => { console.error(`Failed ${url}`); resolve(); };
                img.src = url;
            });
            promises.push(p);
        }

        await Promise.all(promises);
        console.log(`Loaded ${this.loaded}/${this.total} images.`);
    }

    get(category, name) {
        if (this.images[category] && this.images[category][name]) {
            return this.images[category][name];
        }
        return null;
    }

    getBg(number, time, layer) {
        try {
            return this.images['bg'][number][time][layer];
        } catch (e) {
            return null;
        }
    }
}
