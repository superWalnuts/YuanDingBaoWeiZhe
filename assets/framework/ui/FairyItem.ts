import { _decorator, view, Vec3, tween, Tween, UITransform } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from '../framwork/BaseUI';
import AudioMgr from '../utils/AudioMgr';
import Utils from '../utils/Utils';

const FAIRY_TRAVEL_DURATION = 8;
const FAIRY_WAIT = 10;
const OFFSCREEN_PADDING = 80;

@ccclass('FairyItem')
export default class FairyItem extends BaseUI {
    start() {
        console.log("FairyItem start - node active:", this.node.active, "parent:", this.node.parent?.name);
        this.moveOffscreen();
        this.scheduleOnce(() => {
            this.ChuXian();
        }, 10);
    }

    private getTravelPosition() {
        const visibleSize = view.getVisibleSize();
        const width = this.node.getComponent(UITransform)?.contentSize.width ?? 0;
        const halfWidth = width * Math.abs(this.node.scale.x) / 2;
        const offscreenOffset = halfWidth + OFFSCREEN_PADDING;
        const y = visibleSize.height / 4 - 100;
        return {
            start: new Vec3(-visibleSize.width / 2 - offscreenOffset, y, 0),
            end: new Vec3(visibleSize.width / 2 + offscreenOffset, y, 0),
        };
    }

    private moveOffscreen() {
        this.node.setPosition(this.getTravelPosition().start);
    }

    ChuXian() {
        const travel = this.getTravelPosition();

        this.node.setPosition(travel.start);
        tween(this.node)
            .to(FAIRY_TRAVEL_DURATION, { position: travel.end })
            .delay(FAIRY_WAIT)
            .call(() => {
                this.ChuXian();
            })
            .start();
    }

    onBtnClicked(event: any, customEventData: any) {
        var btnName = event.target.name;
        console.log("FairyItem onBtnClicked - btnName:", btnName);
        console.log("FairyItem onBtnClicked - node active:", this.node.active, "parent:", this.node.parent?.name, "position:", this.node.position);
        AudioMgr.Instance().playSFX("click");
        switch (btnName) {
            case "FairyItem":
                // Stop current animation - use Tween.stopAllByTarget for Cocos 3.x
                Tween.stopAllByTarget(this.node);
                this.moveOffscreen();
                console.log("FairyItem after reset position:", this.node.position);
                this.scheduleOnce(() => {
                    this.ChuXian();
                }, 40);
                Utils.createUI("prefab/FairyBonusUI");
                console.log("FairyItem after createUI - node active:", this.node.active, "parent:", this.node.parent?.name, "position:", this.node.position);
                break;
        }
    }
}
