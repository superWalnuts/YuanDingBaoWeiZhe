import { _decorator, UIOpacity, tween } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from '../../script/framwork/BaseUI';
import Utils from '../../script/utils/Utils';
import Data from '../../script/manager/Data';
import AudioMgr from '../../script/utils/AudioMgr';

@ccclass('LoseUI')
export default class LoseUI extends BaseUI {
    start() {
        const lblCoin = this.GetGameObject("lbl_coin");
        if (lblCoin) {
            const uiOpacity = lblCoin.getComponent(UIOpacity);
            if (uiOpacity) {
                uiOpacity.opacity = 0;
                tween(uiOpacity).delay(0.5).to(1, { opacity: 255 }).start();
            }
        }

        const btnGet = this.GetGameObject("btn_get");
        if (btnGet) btnGet.active = false;

        AudioMgr.Instance().playSFX("fail");

        let t = 5;
        const tick = () => {
            if (btnGet) btnGet.active = t <= 4;
            this.SetText("lbl_time", Utils.getTimeStrByS(t));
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
