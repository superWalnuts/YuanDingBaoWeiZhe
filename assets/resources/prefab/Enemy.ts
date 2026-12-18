import { _decorator, Prefab, Node, Vec3, instantiate, Label, UIOpacity, tween, Color, Tween, find } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from '../../script/framwork/BaseUI';
import { DB_zombie, DB_plant } from '../../script/game/DB';
import Utils from '../../script/utils/Utils';
import Data from '../../script/manager/Data';
import AudioMgr from '../../script/utils/AudioMgr';

@ccclass('Enemy')
export default class Enemy extends BaseUI {
    @property(Prefab)
    getcoin_pre: Prefab | null = null;

    private maxhp = 0;
    private hp = 0;
    private money = 0;

    private getHallScene(): any {
        return find("Canvas")?.getComponent("HallScene" as any);
    }

    public getBossMoney(): number {
        if (this.type == 2) {
            if (Data.user.double_income_time > Utils.getServerTime()) {
                this.money *= 2;
            }
            return (this.maxhp - this.hp) / this.maxhp * this.money;
        }
        return 0;
    }

    private type = 0; // 0 普通 1 小boss 2 大boss

    async setID(id: number, boss: boolean) {
        this.type = boss ? 1 : 0;
        let info = DB_zombie[id + ""];

        if (id > 100) {
            id -= 100;
            this.type = 2;
        }

        if (id > 52)
            id = Utils.getRandomInt(1, 52);

        this.sped = info[2] * this.base_speed;
        this.maxhp = info[1];
        this.hp = this.maxhp;
        this.money = Math.floor(info[3] * Utils.getRandom(0.8, 1.2));

        // path[0] 是世界坐标，转换为本地坐标
        const hallScene = this.getHallScene();
        if (!hallScene || !hallScene.path || !hallScene.path[0]) return;
        const startWorldPos = hallScene.path[0];
        if (this.node.parent) {
            const localPos = new Vec3();
            this.node.parent.getComponent('UITransform')
                ? (this.node.parent.getComponent('UITransform') as any).convertToNodeSpaceAR(startWorldPos, localPos)
                : this.node.parent.inverseTransformPoint(localPos, startWorldPos);
            this.node.setPosition(localPos);
        } else {
            this.node.setPosition(startWorldPos);
        }
        const scale = this.type == 0 ? 0.8 : 1.1;
        this.node.setScale(new Vec3(scale, scale, 1));
        const spNode = this.GetGameObject("sp");
        // 初始从左下方进入，面朝右（scaleX 正值）
        if (spNode) spNode.setScale(0.5, spNode.scale.y, 1);

        if (id == 25) {
            AudioMgr.Instance().playSFX("dog");
        } else if (id == 13) {
            AudioMgr.Instance().playSFX("pig");
        } else {
            AudioMgr.Instance().playSFX(Utils.getRandom(0, 1) < 0.6 ? "zb1" : "zb2");
        }

        const sk = this.GetSkeleton("sp");
        if (sk) {
            const skData = await Utils.loadSpineData("spine/enemy" + id);
            if (skData && sk) {
                sk.skeletonData = skData;
                sk.setAnimation(0, "run", true);
            }
        }

        // 怪物出生后血条常显，默认满血。
        this.SetProgressBar("New ProgressBar", 1);
        const progressBar = this.GetGameObject("New ProgressBar");
        if (progressBar) {
            progressBar.active = true;
            const uiOpacity = progressBar.getComponent(UIOpacity);
            if (uiOpacity) {
                Tween.stopAllByTarget(uiOpacity);
                uiOpacity.opacity = 255;
            }
        }
    }

    hit(plantlv: number) {
        if (this.hp <= 0) return;

        let info = DB_plant[plantlv - 1];
        let skill = String(info[3]).split("|");
        let skilltype = Number(skill[0]);
        let skillvalue = Number(skill[1]);
        let power = Number(info[2]);

        let bbj = false;
        if (Utils.getRandom(0, 100) < skillvalue) {
            if (skilltype == 1) {
                this.slowdown();
            } else if (skilltype == 2) {
                power *= 2;
                bbj = true;
            } else if (skilltype == 3) {
                this.frozen();
            }
        }

        this.hp -= power;
        this.hp = Math.max(this.hp, 0);

        this.SetProgressBar("New ProgressBar", this.hp / this.maxhp);
        const progressBar = this.GetGameObject("New ProgressBar");
        if (progressBar) {
            progressBar.active = true;
            const uiOpacity = progressBar.getComponent(UIOpacity);
            if (uiOpacity) {
                Tween.stopAllByTarget(uiOpacity);
                uiOpacity.opacity = 255;
            }
        }

        if (bbj) {
            this.showWLBaoji(power, Utils.getRandom(0, 1) > 0.5);
        } else {
            this.showFSHurt(power, Utils.getRandom(0, 1) > 0.5);
        }

        if (this.hp <= 0) {
            const hallScene = this.getHallScene();
            if (hallScene) hallScene.removeenemy(this.node, false);
            const spNode = this.GetGameObject("sp");
            if (spNode) {
                const spOpacity = spNode.getComponent(UIOpacity);
                if (spOpacity) {
                    tween(spOpacity).delay(0.5).to(0.2, { opacity: 0 }).call(() => {
                        this.node.removeFromParent();
                    }).start();
                }
            }

            if (Data.user.double_income_time > Utils.getServerTime()) {
                this.money *= 2;
            }

            // 普通敌人掉金币
            if (this.type != 2 && this.getcoin_pre) {
                let coinNode = instantiate(this.getcoin_pre);
                coinNode.setParent(this.node.parent);
                const lbl = coinNode.getChildByName("lbl_add_coin")?.getComponent(Label);
                if (lbl) lbl.string = Utils.formatNumber(this.money);
                coinNode.setPosition(this.node.position.clone().add(new Vec3(0, 50, 0)));
                Data.user.coin += this.money;
                tween(coinNode)
                    .parallel(
                        tween(coinNode).to(0.2, { scale: new Vec3(1.3, 1.3, 1) }),
                        tween(coinNode).by(0.2, { position: new Vec3(0, 80, 0) })
                    )
                    .delay(0.8)
                    .parallel(
                        tween(coinNode).by(0.5, { position: new Vec3(50, 0, 0) }),
                        tween(coinNode.getComponent(UIOpacity) || coinNode).to(0.5, { opacity: 50 } as any)
                    )
                    .call(() => coinNode.removeFromParent())
                    .start();
            }

            this.playSkAni("spine/other/zhuoshao", "effect", this.node, new Vec3(0, 75, 0), 1).then((node) => {
                node.setScale(2, 2, 1);
            });
        } else {
            this.playSkAni("spine/other/jizhong", "animation", this.node, new Vec3(0, 75, 0), 1);
            this.redendtime = Utils.getServerTime() + 300;
        }
        AudioMgr.Instance().playSFX("hit");
    }

    slowdown() {
        AudioMgr.Instance().playSFX("skill_slow");
        const sk = this.GetSkeleton("sp");
        if (sk) sk.timeScale = 0.5;
        const jiansu = this.GetGameObject("jiansu");
        if (jiansu) jiansu.active = true;
        tween(this.node).delay(1).call(() => {
            const sk2 = this.GetSkeleton("sp");
            if (sk2) sk2.timeScale = 1;
            const jiansu2 = this.GetGameObject("jiansu");
            if (jiansu2) jiansu2.active = false;
        }).start();
    }

    bfrozen = false;

    frozen() {
        AudioMgr.Instance().playSFX("skill_freeze");
        this.bfrozen = true;
        const fxStun = this.GetGameObject("fx_stun");
        if (fxStun) fxStun.active = true;
        this.purpleendtime = Utils.getServerTime() + 1000;
        const sk = this.GetSkeleton("sp");
        if (sk) sk.paused = true;
        tween(this.node).delay(1).call(() => {
            const fxStun2 = this.GetGameObject("fx_stun");
            if (fxStun2) fxStun2.active = false;
            const sk2 = this.GetSkeleton("sp");
            if (sk2) sk2.paused = false;
            this.bfrozen = false;
        }).start();
    }

    private pathindex = 1;
    private sped = 1;
    private base_speed = 50;
    private redendtime = 0;
    private purpleendtime = 0;

    update(dt: number) {
        // 受击变色效果：蓝紫色=#7C82DE（普通受击），红色=#ED7373（冰冻）
        const spNode = this.GetGameObject("sp");
        if (spNode) {
            const sk = this.GetSkeleton("sp");
            const now = Utils.getServerTime();
            if (this.redendtime > now) {
                // 普通受击 - 蓝紫色
                const hitColor = new Color();
                hitColor.fromHEX("#7C82DE");
                if (sk) sk.color = hitColor;
                else {
                    const sp = spNode.getComponent('Sprite' as any) as any;
                    if (sp) sp.color = hitColor;
                }
            } else if (this.purpleendtime > now) {
                // 冰冻受击 - 红色
                const frozenColor = new Color();
                frozenColor.fromHEX("#ED7373");
                if (sk) sk.color = frozenColor;
                else {
                    const sp = spNode.getComponent('Sprite' as any) as any;
                    if (sp) sp.color = frozenColor;
                }
            } else {
                // 恢复白色
                if (sk) sk.color = Color.WHITE;
                else {
                    const sp = spNode.getComponent('Sprite' as any) as any;
                    if (sp) sp.color = Color.WHITE;
                }
            }
        }

        if (this.bfrozen) return;
        const hallScene = this.getHallScene();
        if (!hallScene || !hallScene.path || !hallScene.path[this.pathindex]) return;

        // path 存的是世界坐标，需要转换为本节点父节点的本地坐标来 setPosition
        const targetWorldPos = hallScene.path[this.pathindex];
        const myWorldPos = new Vec3();
        this.node.getWorldPosition(myWorldPos);

        let d = targetWorldPos.clone().subtract(myWorldPos);
        let mag = d.length();

        if (mag < this.sped * dt) {
            // 到达路径点，转换为本地坐标设置位置
            if (this.node.parent) {
                const localPos = new Vec3();
                this.node.parent.getComponent('UITransform')
                    ? (this.node.parent.getComponent('UITransform') as any).convertToNodeSpaceAR(targetWorldPos, localPos)
                    : this.node.parent.inverseTransformPoint(localPos, targetWorldPos);
                this.node.setPosition(localPos);
            }
            this.pathindex++;
            // 到达路径点3时，怪物转向上方区域，面朝左（scaleX 负值）
            if (this.pathindex == 3) {
                const spNode = this.GetGameObject("sp");
                if (spNode) spNode.setScale(-0.5, spNode.scale.y, 1);
            }

            if (this.pathindex >= hallScene.path.length) {
                console.log("逃过");
                hallScene.removeenemy(this.node, true);
                this.node.removeFromParent();
            }
        } else {
            // 按世界坐标方向移动，转换为本地坐标增量
            let v = d.normalize().multiplyScalar(this.sped * dt);
            const newWorldPos = myWorldPos.clone().add(v);
            if (this.node.parent) {
                const localPos = new Vec3();
                this.node.parent.getComponent('UITransform')
                    ? (this.node.parent.getComponent('UITransform') as any).convertToNodeSpaceAR(newWorldPos, localPos)
                    : this.node.parent.inverseTransformPoint(localPos, newWorldPos);
                this.node.setPosition(localPos);
            }
        }
    }

    showFSHurt(num: number, forward: boolean = false) {
        const fsHurtTemplate = this.GetGameObject("fs_hurt");
        if (!fsHurtTemplate) return;
        var node = instantiate(fsHurtTemplate);
        node.setParent(this.node);
        if (forward) node.setPosition(-node.position.x, node.position.y, 0);
        const lbl = node.getComponent(Label);
        if (lbl) lbl.string = Utils.formatCoin(num);
        node.active = true;

        const endX = forward ? -60 : 60;
        tween(node)
            .parallel(
                tween(node).to(1, { scale: new Vec3(0.6, 0.6, 1) }),
                tween(node).to(1, { position: new Vec3(endX, 20, 0) })
            )
            .call(() => node.removeFromParent())
            .start();
    }

    showWLBaoji(num: number, forward: boolean = false) {
        AudioMgr.Instance().playSFX("skill_crit");
        const wlBaojiTemplate = this.GetGameObject("wl_baoji");
        if (!wlBaojiTemplate) return;
        var node = instantiate(wlBaojiTemplate);
        node.setParent(this.node);
        if (forward) node.setPosition(-node.position.x, node.position.y, 0);
        const lbl = node.getComponent(Label);
        if (lbl) lbl.string = Utils.formatCoin(num);
        node.active = true;
        node.setScale(0.2, 0.2, 1);

        const fx = forward ? -1 : 1;
        tween(node)
            .parallel(
                tween(node).to(0.2, { scale: new Vec3(1, 1, 1) }),
                tween(node).to(0.2, { position: new Vec3(fx * 10, 30, 0) })
            )
            .delay(0.5)
            .parallel(
                tween(node).to(0.5, { scale: new Vec3(0.2, 0.2, 1) }),
                tween(node).to(0.5, { position: new Vec3(fx * 10, -30, 0) })
            )
            .call(() => node.removeFromParent())
            .start();
    }
}
