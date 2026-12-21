import { _decorator } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from '../framwork/BaseUI';
import Data from '../manager/Data';
import AudioMgr from '../utils/AudioMgr';
import Utils from '../utils/Utils';
import { onResultAdShow } from '../helper/GameAd';

@ccclass('VictoryUI')
export default class VictoryUI extends BaseUI {
    private coin = 0;
    private left = 5;
    private finished = false;
    private onClose: (() => void) | null = null;

    start() {
        onResultAdShow();
        AudioMgr.Instance().playSFX("win_stage");
        const fxVictory = this.GetSkeleton("fx_victory");
        if (fxVictory) {
            fxVictory.setAnimation(0, "start", false);
            fxVictory.setAnimation(1, "idle", true);
        }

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

    // 倒计时原来挂在领取按钮上，按钮隐藏时数字一起被关掉。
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
