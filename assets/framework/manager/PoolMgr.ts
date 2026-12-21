import { _decorator, Prefab, Node, NodePool, instantiate } from 'cc';
import Bundles from "./Bundles";
const { ccclass, property } = _decorator;

@ccclass('PoolMgr')
export default class PoolMgr {
    pools: { [key: string]: NodePool } = {};
    prefabs: { [key: string]: Prefab } = {};
    pre_bullets: Prefab[] = [];

    private static _instance: PoolMgr = null;
    public static Instance(): PoolMgr {
        if (PoolMgr._instance == null)
            PoolMgr._instance = new PoolMgr();
        return PoolMgr._instance;
    }

    private _loadedPromise: Promise<void> | null = null;

    loadPrefabs(): Promise<void> {
        // 已经加载过，直接返回
        if (this._loadedPromise) return this._loadedPromise;

        this._loadedPromise = new Promise<void>((resolve) => {
            let loadedCount = 0;
            const totalCount = 2;

            const onComplete = () => {
                loadedCount++;
                if (loadedCount >= totalCount) {
                    resolve();
                }
            };

            Bundles.get("prefab/Coin").load("prefab/Coin", Prefab, (err, ret) => {
                if (err) {
                    console.error(err);
                    onComplete();
                    return;
                }
                this.initPool("Coin", ret, 11);
                onComplete();
            });

            Bundles.get("prefab/Gem").load("prefab/Gem", Prefab, (err, ret) => {
                if (err) {
                    console.error(err);
                    onComplete();
                    return;
                }
                this.initPool("Gem", ret, 11);
                onComplete();
            });
        });

        return this._loadedPromise;
    }

    initPool(key: string, prefab: Prefab, count: number) {
        this.prefabs[key] = prefab;
        this.pools[key] = new NodePool();
        for (var i = 0; i < count; ++i) {
            this.pools[key].put(instantiate(prefab));
        }
    }

    get(key: string): Node {
        if (this.pools[key] == null) {
            console.error("没有" + key);
            return null;
        }
        if (this.pools[key].size() > 0) {
            var node = this.pools[key].get();
            var spine = node.getChildByName("spine");
            if (spine) {
                const sk = spine.getComponent('sp.Skeleton') as any;
                if (sk) sk.paused = false;
            }
            return node;
        } else {
            return instantiate(this.prefabs[key]);
        }
    }

    put(key: string, node: Node) {
        if (this.pools[key]) {
            this.pools[key].put(node);
        }
    }
}
