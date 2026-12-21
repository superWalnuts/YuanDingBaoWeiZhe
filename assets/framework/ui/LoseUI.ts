import { _decorator, UIOpacity, tween } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from '../framwork/BaseUI';
import Utils from '../utils/Utils';
import Data from '../manager/Data';
import AudioMgr from '../utils/AudioMgr';
import { onResultAdShow } from '../helper/GameAd';

@ccclass('LoseUI')
export default class LoseUI extends BaseUI {
    private coin = 0;
    private left = 5;
    private finished = false;
    private onClose: (() => void) | null = null;

    start() {
        onResultAdShow();
        const lblCoin = this.GetGameObject("lbl_coin");
        if (lblCoin) {
            const uiOpacity = lblCoin.getComponent(UIOpacity);
            if (uiOpacity) {
                uiOpacity.opacity = 0;
                tween(uiOpacity).delay(0.5).to(1, { opacity: 255 }).start();
            }
        }

        AudioMgr.Instance().playSFX("fail");
        this.keepTimerVisible();
        const btnGet = this.GetGameObject("btn_get");
        if (btnGet) btnGet.active = false;
        this.tick();
        this.schedule(this.tick, 1);
    }

    setOnClose(fn: () => void) {
        this.onClose = fn;
    }

    setInfo(coin: number) {
        this.coin = coin;
        this.SetText("lbl_coin", Utils.formatNumber(coin));
    }

    private keepTimerVisible() {
        const timeNode = this.GetGameObject("lbl_time");
        const btnGet = this.GetGameObject("btn_get");
        if (!timeNode || !btnGet || timeNode.parent !== btnGet) return;
        const world = timeNode.worldPosition.clone();
        timeNode.setParent(this.node);
        timeNode.setWorldPosition(world);
    }

    private tick = () => {
        if (this.left <= 0) {
            this.closeUI();
            return;
        }
        this.SetText("lbl_time", Utils.getTimeStrByS(this.left));
        const btnGet = this.GetGameObject("btn_get");
        if (btnGet) btnGet.active = this.left <= 4;
        this.left--;
    };

    closeUI() {
        if (this.finished) return;
        this.finished = true;
        this.unschedule(this.tick);
        const coin = this.coin;
        AudioMgr.Instance().playSFX("coin");
        Utils.flyAnim(0, this.node, "icon_coin", Utils.getRandomInt(5, 10), 100, (b: boolean) => {
            if (b) {
                Data.user.coin += coin;
                Data.save();
            }
        });
        const done = this.onClose;
        this.onClose = null;
        done?.();
        this.shutAnim();
    }

    onBtnClicked(event: any, customEventData: any) {
        var btnName = event.target.name;
        AudioMgr.Instance().playSFX("click");
        switch (btnName) {
            case "btn_get":
                this.closeUI();
                break;
        }
    }
}
