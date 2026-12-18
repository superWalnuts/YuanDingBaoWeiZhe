import { _decorator } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from '../../script/framwork/BaseUI';
import { DB_droneRewards } from '../../script/game/DB';
import Data from '../../script/manager/Data';
import MsgHints from '../../script/framwork/MsgHints';
import AudioMgr from '../../script/utils/AudioMgr';

@ccclass('FairyBonusUI')
export default class FairyBonusUI extends BaseUI {
    superPot: any[] = [];

    start() {
        var t = Data.user.GetMaxLv();
        var rewards = DB_droneRewards[t + ""];
        if (rewards) {
            var n = rewards[1];
            for (var o = 0; o < 4; o++) {
                this.superPot.push(n);
            }
        }
    }

    onDestroy() {
        super.onDestroy();
    }

    onBtnClicked(event: any, customEventData: any) {
        var btnName = event.target.name;
        AudioMgr.Instance().playSFX("click");
        switch (btnName) {
            case "btn_close":
                this.closeUI();
                break;
            case "btn_ad":
                MsgHints.show("敬请期待");
                break;
            case "btn_gem":
                if (Data.user.gem < 3) {
                    MsgHints.show("钻石不足");
                    return;
                }
                Data.user.gem -= 3;
                Data.user.DropGiftPts = Data.user.DropGiftPts.concat(this.superPot);
                this.closeUI();
                break;
        }
    }
}
