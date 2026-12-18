import { _decorator, Node, SpriteFrame, Color, Vec3, UIOpacity, tween } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from '../../script/framwork/BaseUI';
import Utils from '../../script/utils/Utils';
import { DB_plant, MAX_PLANT } from '../../script/game/DB';
import Enemy from './Enemy';

@ccclass('Bullet')
export default class Bullet extends BaseUI {
    start() {
        const trail2 = this.GetGameObject("trail2");
        if (trail2) {
            const uiOpacity = trail2.getComponent(UIOpacity);
            if (uiOpacity) {
                uiOpacity.opacity = 0;
                tween(uiOpacity).to(0.4, { opacity: 255 }).start();
            }
        }
        this.node.setScale(1.2, 1.2, 1);
    }

    update(dt: number) {
        if (this.target && this.target.isValid) {
            const targetPos = this.target.position.clone().add(new Vec3(0, 80, 0));
            const d = targetPos.subtract(this.node.position);
            const mag = d.length();

            if (mag < this.sped * dt * 2) {
                const enemy = this.target.getComponent(Enemy);
                if (enemy) enemy.hit(this.plantlv);
                this.node.destroy();
                return;
            }

            const v = d.normalize().multiplyScalar(this.sped * dt);
            this.node.setPosition(this.node.position.clone().add(v));

            // Rotate bullet toward target (Cocos 3.x: angle is CCW from X-axis)
            // +180 so the trail (which points in the local +X direction) faces backward
            const angle = Math.atan2(d.y, d.x) * 180 / Math.PI + 180;
            this.node.angle = angle;
        } else {
            this.node.removeFromParent();
        }
    }

    private target: Node | null = null;
    private sped: number = 700;
    private plantlv = 0;

    async setInfo(target: Node, plantlv: number) {
        plantlv = Math.min(plantlv, MAX_PLANT);
        this.plantlv = plantlv;
        this.target = target;

        if (!DB_plant[plantlv - 1]) {
            console.error("Bullet: no DB_plant entry for lv", plantlv);
            return;
        }

        const spriteFrame = await Utils.loadRes("texture/bullets/" + (plantlv - 1), SpriteFrame) as SpriteFrame;

        // 异步加载期间子弹节点可能已被销毁，必须检查有效性
        if (!this.node || !this.node.isValid) return;

        const sp = this.GetSprite("sp");
        if (sp && sp.isValid) {
            sp.spriteFrame = spriteFrame;
        }

        const trail2 = this.GetGameObject("trail2");
        if (trail2 && trail2.isValid) {
            const colorHex = String(DB_plant[plantlv - 1][9]);
            trail2.getComponent('UIRenderer' as any) && ((trail2.getComponent('UIRenderer' as any) as any).color = new Color().fromHEX(colorHex));
            const spComp = trail2.getComponent('Sprite' as any) as any;
            if (spComp) spComp.color = new Color().fromHEX(colorHex);
        }
    }
}
