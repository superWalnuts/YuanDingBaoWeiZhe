import { _decorator, tween } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from '../../script/framwork/BaseUI';
import Data from '../../script/manager/Data';
import AudioMgr from '../../script/utils/AudioMgr';
import Utils from '../../script/utils/Utils';

@ccclass('VictoryUI')
export default class VictoryUI extends BaseUI {
    start() {
        AudioMgr.Instance().playSFX("win_stage");
        const fxVictory = this.GetSkeleton("fx_victory");
        if (fxVictory) {
            fxVictory.setAnimation(0, "start", false);
            fxVictory.setAnimation(1, "idle", true);
        }

        const btnGet = this.GetGameObject("btn_get");
        if (btnGet) btnGet.active = false;

        let t = 5;
        const tick = () => {
            this.SetText("lbl_time", Utils.getTimeStrByS(t));
            if (btnGet) btnGet.active = t <= 4;
            if (t < 0) {
                this.closeUI();
                return;
            }
            t--;
            this.scheduleOnce(tick, 1);
        };
        tick();
    }

    private coin = 0;

    setInfo(coin: number) {
        this.coin = coin;
        this.SetText("lbl_coin", Utils.formatNumber(coin));
    }

    closeUI() {
        const coin = this.coin;
        AudioMgr.Instance().playSFX("coin");
        Utils.flyAnim(0, this.node, "icon_coin", Utils.getRandomInt(5, 10), 100, (b: boolean) => {
            if (b) {
                Data.user.coin += coin;
            }
        });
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
