import { assetManager, Asset, AssetManager, director } from 'cc';

const HOME_PREFAB = new Set([
    'prefab/SettingUI',
    'prefab/ShopLayer',
    'prefab/ShopItem',
    'prefab/AdLayer',
    'prefab/OfflineAwardUI',
    'prefab/NewPlantUI',
    'prefab/FairyBonusUI',
]);

export default class Bundles {
    static async loadAll(): Promise<void> {
        // Home 依赖 Common 和 adbundle，Game 再依赖 Home。被依赖的包必须先加载，否则取资源会报 Please load bundle adbundle first。
        for (const name of ['adbundle', 'Common', 'Home', 'Game']) {
            await this.loadBundle(name);
        }
    }

    static loadBundle(name: string): Promise<AssetManager.Bundle> {
        return new Promise((resolve, reject) => {
            const existing = assetManager.getBundle(name);
            if (existing) {
                resolve(existing);
                return;
            }
            assetManager.loadBundle(name, (err, bundle) => {
                if (err || !bundle) reject(err || new Error(name));
                else resolve(bundle);
            });
        });
    }

    static nameOf(path: string): string {
        if (path.startsWith('sounds') || path.startsWith('texture') || path.startsWith('spine')) return 'Common';
        if (path === 'prefab/Coin' || path === 'prefab/Gem' || path.startsWith('prefab/common/')) return 'Common';
        if (HOME_PREFAB.has(path)) return 'Home';
        return 'Game';
    }

    static get(path: string): AssetManager.Bundle {
        const bundle = assetManager.getBundle(this.nameOf(path));
        if (!bundle) throw new Error('分包还没加载: ' + path);
        return bundle;
    }

    static load<T extends Asset>(path: string, type?: any): Promise<T> {
        return new Promise((resolve, reject) => {
            const bundle = this.get(path);
            const done = (err: Error | null, asset: T) => err || !asset ? reject(err) : resolve(asset);
            if (type) bundle.load(path, type, done);
            else bundle.load(path, done);
        });
    }

    static runHall(): void {
        const bundle = assetManager.getBundle('Game');
        bundle?.loadScene('hall', (err, scene) => {
            if (err || !scene) {
                console.error(err);
                return;
            }
            director.runScene(scene);
        });
    }
}
