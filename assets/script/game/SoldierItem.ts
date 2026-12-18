import { _decorator, Prefab, view, tween, Vec3, instantiate, find } from 'cc';
const { ccclass, property } = _decorator;

import Utils from '../utils/Utils';
import BaseUI from '../framwork/BaseUI';
import { DB_plant, MAX_PLANT } from './DB';
import Data from '../manager/Data';
import { PlantInfo } from './UserModel';

@ccclass('SoldierItem')
export default class SoldierItem extends BaseUI {
    @property(Prefab)
    bullet_pre: Prefab | null = null;

    index: number = -1;
    linkItem: SoldierItem = null;
    datacopy: PlantInfo = null;
    bDrag: boolean = false;
    droptype: number = 0;
    droptype0endtime = 0;

    private getHallScene(): any {
        return find("Canvas")?.getComponent("HallScene" as any);
    }

    setItemData(d: PlantInfo, droptype: number = -1) { // 3普通掉落 4小精灵掉落
        if (droptype != -1)
            this.droptype = droptype;

        if (this.droptype != 0 && this.droptype0endtime < Utils.getServerTime()) {
            this.droptype0endtime = Utils.getServerTime() + 10000;
        }

        // 减少重绘制
        if (this.datacopy && d) {
            if (this.datacopy.index == d.index &&
                this.datacopy.lv == d.lv &&
                this.datacopy.open == d.open) {
                return;
            }
        }

        this.datacopy = d ? JSON.parse(JSON.stringify(d)) : null;
        if (this.datacopy)
            this.datacopy.index = this.index;
        this.updateItem();
    }

    private curplayani = "";
    private spineLoadSeq = 0;

    async updateItem() {
        const level1 = this.GetGameObject("level_1");
        const flower1 = this.GetGameObject("flower1");
        if (level1) level1.active = this.datacopy != null;
        if (flower1) flower1.active = this.datacopy != null;

        if (!this.datacopy) {
            this.curplayani = "";
            this.spineLoadSeq++;
            return;
        }

        if (this.datacopy) {
            const lblLv = this.GetGameObject("lbl_lv");
            if (lblLv) {
                const label = lblLv.getComponent('Label') as any;
                if (label) label.string = "lv." + this.datacopy.lv;
            }

            if (this.droptype == 0) {
                if (lblLv) lblLv.active = true;

                let info = DB_plant[Math.min(this.datacopy.lv - 1, MAX_PLANT - 1)];
                this.cd = Number(info[1]);

                const targetAni = this.datacopy.lv + "_idleL";
                if (this.curplayani != targetAni) {
                    const spineLevel = Math.min(this.datacopy.lv, MAX_PLANT);
                    const loadSeq = ++this.spineLoadSeq;
                    let skData = null;
                    try {
                        skData = await Utils.loadSpineData("spine/flower" + spineLevel);
                    } catch (e) {
                        console.warn("SoldierItem: 加载 spine/flower" + spineLevel + " 失败", e);
                    }
                    if (loadSeq != this.spineLoadSeq || !this.datacopy || Math.min(this.datacopy.lv, MAX_PLANT) != spineLevel || this.droptype != 0) return;
                    if (skData) {
                        // 加载完成后重新获取组件（异步期间节点可能已变化）
                        const sk = this.GetSkeleton("flower1");
                        if (sk) {
                            this.curplayani = targetAni;
                            sk.skeletonData = skData;
                            sk.clearTracks();
                            sk.setAnimation(0, "idleL", true);
                        } else {
                            console.warn("SoldierItem: flower1 节点上找不到 Spine Skeleton 组件");
                        }
                    } else {
                        console.warn("SoldierItem: 加载 spine/flower" + spineLevel + " 失败");
                    }
                }
            } else {
                if (lblLv) lblLv.active = false;

                if (this.droptype == 4) {
                    if (this.curplayani != "pot1_idle") {
                        const loadSeq = ++this.spineLoadSeq;
                        let skData = null;
                        try {
                            skData = await Utils.loadSpineData("spine/pot1");
                        } catch (e) {
                            console.warn("SoldierItem: 加载 spine/pot1 失败", e);
                        }
                        if (loadSeq != this.spineLoadSeq || !this.datacopy || this.droptype != 4) return;
                        if (skData) {
                            const sk = this.GetSkeleton("flower1");
                            if (sk) {
                                this.curplayani = "pot1_idle";
                                sk.skeletonData = skData;
                                sk.clearTracks();
                                sk.setAnimation(0, "fall", false);
                                tween(this.node).delay(0.8).call(() => {
                                    const sk2 = this.GetSkeleton("flower1");
                                    if (sk2) sk2.setAnimation(1, "idle", true);
                                }).start();
                            }
                        }
                    }
                } else {
                    if (this.curplayani != "pot3_idle") {
                        const loadSeq = ++this.spineLoadSeq;
                        let skData = null;
                        try {
                            skData = await Utils.loadSpineData("spine/pot3");
                        } catch (e) {
                            console.warn("SoldierItem: 加载 spine/pot3 失败", e);
                        }
                        if (loadSeq != this.spineLoadSeq || !this.datacopy || this.droptype == 4 || this.droptype == 0) return;
                        if (skData) {
                            const sk = this.GetSkeleton("flower1");
                            if (sk) {
                                this.curplayani = "pot3_idle";
                                sk.skeletonData = skData;
                                sk.clearTracks();
                                sk.setAnimation(0, "fall", false);
                                tween(this.node).delay(0.8).call(() => {
                                    const sk2 = this.GetSkeleton("flower1");
                                    if (sk2) sk2.setAnimation(1, "idle", true);
                                }).start();
                            }
                        }
                    }
                }
            }
        }
    }

    private getTarget() {
        const hallScene = this.getHallScene();
        if (!hallScene) return null;
        let enemylist = hallScene.enemylist;
        let target = null;
        let mindis = 400;
        for (var i = 0; i < enemylist.length; ++i) {
            if (enemylist[i].position.x < -view.getVisibleSize().width / 2) continue;
            let dis = enemylist[i].position.subtract(this.node.position).length();
            if (dis < mindis) {
                target = enemylist[i];
                mindis = dis;
            }
        }
        return target;
    }

    private cd = 0;
    private lastfire = 0;

    update(dt) {
        const sk = this.GetSkeleton("flower1");
        const kb = this.GetGameObject("kb");

        if (this.datacopy && this.droptype == 0 && Data.user.double_att_time > Utils.getServerTime()) {
            if (sk) sk.timeScale = 1.5;
            if (kb) kb.active = true;
        } else {
            if (sk) sk.timeScale = 1;
            if (kb) kb.active = false;
        }

        if (this.droptype != 0) {
            if (Utils.getServerTime() > this.droptype0endtime) {
                this.droptype = 0;
                this.updateItem();
            }
        }

        if (this.bDrag) return;
        if (!this.datacopy) return;
        if (this.droptype != 0) return;

        this.lastfire += dt;

        if (this.lastfire >= this.cd / ((Data.user.double_att_time > Utils.getServerTime()) ? 2 : 1)) {
            this.lastfire = 0;
            let target = this.getTarget();
            if (target) {
                const targetNode = target;
                tween(this.node).delay(0.5).call(() => {
                    if (this.bDrag) return;
                    if (!this.datacopy) return;

                    const hallScene = this.getHallScene();
                    const hallBulletNode = hallScene ? hallScene.GetGameObject("node_bullet") : null;
                    if (this.bullet_pre && hallBulletNode) {
                        let b = instantiate(this.bullet_pre);
                        const offset = targetNode.position.x > this.node.position.x
                            ? new Vec3(15, 35, 0)
                            : new Vec3(-15, 35, 0);
                        b.setPosition(this.node.position.clone().add(offset));
                        b.setParent(hallBulletNode);
                        const bullet = b.getComponent('Bullet') as any;
                        if (bullet) bullet.setInfo(targetNode, this.datacopy.lv);
                    }
                }).start();

                if (target.position.x > this.node.position.x) {
                    if (sk) {
                        sk.setAnimation(0, "atkR", false);
                        sk.setAnimation(1, "idleR", true);
                    }
                    this.curplayani = "idleR";
                } else {
                    if (sk) {
                        sk.setAnimation(0, "atkL", false);
                        sk.setAnimation(1, "idleL", true);
                    }
                    this.curplayani = "idleL";
                }
            }
        }
    }
}
