import { Node, Vec3, Vec2, Asset, Prefab, instantiate, find, tween, UIOpacity, EventHandler, UITransform, SpriteFrame, js } from 'cc';
import { Shake } from "./Shake";
import BigNumber from "./BigNumber";
import PoolMgr from "../manager/PoolMgr";
import Bundles from "../manager/Bundles";

export enum EFLY_TYPE {
    金币,
    体力,
    钻石
}

export default class Utils {
    private static findChildRecursive(node: Node, name: string): Node | null {
        if (node.name === name) return node;
        for (let i = 0; i < node.children.length; i++) {
            const result = Utils.findChildRecursive(node.children[i], name);
            if (result) return result;
        }
        return null;
    }

    static createUI(filepath: string, parent: Node | null = null, callback: Function = null): Promise<Node> {
        return new Promise((resolve, reject) => {
            Bundles.get(filepath).load(filepath, Prefab, (err, ret) => {
                if (err) {
                    console.error(err);
                    reject();
                    return;
                }

                if (parent == null) {
                    parent = find("Canvas");
                }

                let index = filepath.lastIndexOf("/");
                let name = filepath.substr(index + 1, filepath.length - index);
                if (parent.getComponentInChildren(name)) {
                    console.log("重复UI跳过");
                    return;
                }

                var tmp: Node = instantiate(ret);
                const uiOpacity = tmp.getComponent(UIOpacity);
                if (uiOpacity) uiOpacity.opacity = 0;
                tween(tmp).delay(0.01).call(() => {
                    const op = tmp.getComponent(UIOpacity);
                    if (op) op.opacity = 255;
                }).start();
                tmp.setParent(parent);
                if (callback) callback(tmp);
                resolve(tmp);
            });
        });
    }

    static createPrefab(filepath: string, parent: Node | null = null, callback: Function = null, pos: Vec3 | null = null): Promise<Node> {
        return new Promise((resolve, reject) => {
            Bundles.get(filepath).load(filepath, Prefab, (err, ret) => {
                if (err) {
                    console.error(err);
                    reject();
                    return;
                }

                if (parent == null) {
                    parent = find("Canvas");
                }

                var tmp: Node = instantiate(ret);
                const uiOpacity = tmp.getComponent(UIOpacity);
                if (uiOpacity) uiOpacity.opacity = 0;
                tween(tmp).delay(0.01).call(() => {
                    const op = tmp.getComponent(UIOpacity);
                    if (op) op.opacity = 255;
                }).start();
                tmp.setParent(parent);
                if (pos) {
                    tmp.setPosition(pos);
                }
                if (callback) callback(tmp);
                resolve(tmp);
            });
        });
    }

    static closeAllUI() {
        var ui = find("Canvas");
        if (!ui) return;
        for (var i = 0; i < ui.children.length; ++i) {
            for (const comp of ui.children[i].components) {
                const closeUI = (comp as any).closeUI;
                if (typeof closeUI === "function") {
                    closeUI.call(comp);
                    break;
                }
            }
        }
    }

    public static getRandom(lower: number, upper: number): number {
        return Math.random() * (upper - lower) + lower;
    }

    public static getRandomInt(lower: number, upper: number): number {
        return Math.floor(Math.random() * (upper - lower)) + lower;
    }

    public static seedRandomInt(lower: number, upper: number): number {
        return Utils.getRandomInt(lower, upper);
    }

    public static getPowNum(p: number): number {
        return Math.pow(10, p);
    }

    public static formatNumber(num: number, afterdot: number = 1): string {
        num = Math.floor(num);
        return BigNumber.getLargeString(num);
    }

    public static setServerTime(time: number) {
        Utils.timeOffset = time - new Date().getTime();
        console.log("timeOffset:", Utils.timeOffset);
    }

    public static timeOffset: number = 0;
    public static getServerTime(): number {
        return new Date().getTime() + Utils.timeOffset;
    }

    public static Shake(duration: number, strength_x: number, strength_y: number) {
        let camera = find("Canvas/Main Camera");
        if (!camera) return;
        camera.setPosition(0, 0, camera.position.z);
        camera.getComponent('Animation') && (camera.getComponent('Animation') as any).stop();
        // Shake action via tween workaround
        const shake = Shake.create(duration, strength_x, strength_y);
        // Note: ActionInterval-based Shake is used directly
    }

    public static addClickEvent(node: Node, target: Node, component: string, handler: string, customEventData: any) {
        var eventHandler = new EventHandler();
        eventHandler.target = target;
        eventHandler.component = component;
        eventHandler.handler = handler;
        if (customEventData) eventHandler.customEventData = customEventData;

        const btn = node.getComponent('Button') as any;
        if (!btn) return;
        var clickEvents = btn.clickEvents;
        if (clickEvents.length > 0) {
            console.warn("按钮已经存在绑定，跳过自动绑定", node.name);
            return;
        }
        console.log(node.name, target.name, component);
        clickEvents.push(eventHandler);
    }

    public static getTimeStrByS(second: number): string {
        second = Math.floor(second);
        if (second < 0) second = 0;
        var d = Math.floor(second / 3600 / 24);
        second -= d * 3600 * 24;
        var h = Math.floor(second / 3600);
        second -= h * 3600;
        var m = Math.floor(second / 60);
        second -= m * 60;
        var front = h > 9 ? "" + h : "0" + h;
        var mid = m > 9 ? "" + m : "0" + m;
        var back = second > 9 ? "" + second : "0" + second;

        if (d > 0) {
            return d + "天" + h + "时" + m + "分";
        } else {
            var longTime = h > 0;
            if (longTime) {
                return front + ":" + mid;
            } else {
                return mid + ":" + back;
            }
        }
    }

    public static formatCoin(num: number): string {
        num = Math.floor(num);
        return BigNumber.getLargeString(num);
    }

    public static loadRes(path: string, type: any): Promise<any> {
        return new Promise((resolve, reject) => {
            // 如果没有指定类型，对 spine 路径自动推断
            if (type === null || type === undefined) {
                if (path.indexOf('spine/') >= 0 || path.endsWith('.skel') || path.endsWith('.json')) {
                    // Spine 资源：不传类型，让 resources.load 自动识别
                    Bundles.get(path).load(path, (err, ret) => {
                        if (err) { console.error('loadRes spine error:', path, err); reject(null); }
                        else resolve(ret);
                    });
                    return;
                }
            }
            if (!type) {
                Bundles.get(path).load(path, (err, ret) => {
                    if (err) { console.error(path, err); reject(null); }
                    else resolve(ret);
                });
                return;
            }
            Bundles.get(path).load(path, type, (err, ret) => {
                if (err) {
                    if (type === SpriteFrame && !path.endsWith("/spriteFrame")) {
                        Bundles.get(path).load(path + "/spriteFrame", SpriteFrame, (spriteFrameErr, spriteFrame) => {
                            if (spriteFrameErr) {
                                console.error(path, spriteFrameErr);
                                reject(null);
                            } else {
                                resolve(spriteFrame);
                            }
                        });
                        return;
                    }
                    console.error(path, err);
                    reject(null);
                } else {
                    resolve(ret);
                }
            });
        });
    }

    public static loadSpineData(path: string): Promise<any> {
        return new Promise((resolve, reject) => {
            const skeletonDataType = js.getClassByName('sp.SkeletonData') as any;
            if (!skeletonDataType) {
                console.warn("loadSpineData: sp.SkeletonData 类型不存在，回退到普通加载", path);
                Utils.loadRes(path, null).then(resolve).catch(reject);
                return;
            }

            Bundles.get(path).load(path, skeletonDataType, (err, ret) => {
                if (err) {
                    console.error("loadSpineData error:", path, err);
                    reject(null);
                    return;
                }
                resolve(ret);
            });
        });
    }

    public static weight(v: number[]): number {
        var mTotalWeight = 0;
        for (var i = 0; i < v.length; ++i) {
            mTotalWeight += v[i];
        }
        if (mTotalWeight <= 0) return -1;
        var randnum = Math.round(Math.random() * Number.MAX_VALUE) % mTotalWeight;
        for (var i = 0; i < v.length; ++i) {
            if (randnum < v[i]) {
                return i;
            } else {
                randnum -= v[i];
            }
        }
        return -1;
    }

    // 定点数
    public static fixFloat(val: number, count: number = 2): number {
        var a = count * 100;
        return Math.floor(val * a) / a;
    }

    public static flyAnim(type: number, startNode: Node, targetNodeName: string, count: number, radius: number, callback: Function) {
        let getPoint = (r: number, ox: number, oy: number, cnt: number) => {
            var point: Vec2[] = [];
            var radians = (Math.PI / 180) * Math.round(360 / cnt);
            for (var i = 0; i < cnt; i++) {
                var x = ox + r * Math.sin(radians * i);
                var y = oy + r * Math.cos(radians * i);
                point.unshift(new Vec2(x, y));
            }
            return point;
        };

        let createNode = (t: number): Node => {
            if (t == 0) return PoolMgr.Instance().get("Coin");
            if (t == 1) return PoolMgr.Instance().get("Gem");
            return null;
        };

        const canvas = find("Canvas");
        if (!canvas || !startNode.parent) return;

        // Convert world positions using Cocos 3.x API
        let startWorld = new Vec3();
        startNode.parent.getComponent(UITransform)?.convertToWorldSpaceAR(startNode.position, startWorld);
        let startLocal = new Vec3();
        canvas.getComponent(UITransform)?.convertToNodeSpaceAR(startWorld, startLocal);

        var array = getPoint(radius, startLocal.x, startLocal.y, count);
        var nodeArray: Array<{ gold: Node, randPos: Vec2 }> = [];

        for (var i = 0; i < array.length; i++) {
            var gold = createNode(type);
            if (!gold) continue;
            gold.setParent(canvas);
            var randPos = new Vec2(
                array[i].x + Utils.getRandomInt(0, 50),
                array[i].y + Utils.getRandomInt(0, 50)
            );
            gold.setPosition(startLocal.x, startLocal.y, 0);
            nodeArray.push({ gold, randPos });
        }

        var notPlay = false;
        let srcNode = Utils.findChildRecursive(canvas, targetNodeName);
        if (!srcNode || !srcNode.parent) return;

        let dstWorld = new Vec3();
        srcNode.parent.getComponent(UITransform)?.convertToWorldSpaceAR(srcNode.position, dstWorld);
        let dstLocal = new Vec3();
        canvas.getComponent(UITransform)?.convertToNodeSpaceAR(dstWorld, dstLocal);

        var targetGoldNode = srcNode;
        for (var i = 0; i < nodeArray.length; i++) {
            const pos = nodeArray[i].randPos;
            const node = nodeArray[i].gold;
            const nodeId = i;
            const isLast = i === nodeArray.length - 1;

            tween(node)
                .to(0.2, { position: new Vec3(pos.x, pos.y, 0) })
                .delay(nodeId * 0.03)
                .to(0.5, { position: new Vec3(dstLocal.x, dstLocal.y, 0) })
                .call(() => {
                    if (!notPlay) {
                        notPlay = true;
                        tween(targetGoldNode)
                            .to(0.1, { scale: new Vec3(2, 2, 1) })
                            .to(0.1, { scale: new Vec3(1, 1, 1) })
                            .call(() => { notPlay = false; })
                            .start();
                    }
                    callback(isLast);
                    PoolMgr.Instance().put(node.name, node);
                })
                .start();
        }
    }
}
