import { _decorator } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from "../framwork/BaseUI";
import AudioMgr from "../utils/AudioMgr";
import BigNumber from "../utils/BigNumber";
import Utils from '../utils/Utils';
import Data from '../manager/Data';
import MsgHints from '../framwork/MsgHints';
import { watchRewardedAd } from '../helper/GameAd';

@ccclass('OfflineAwardUI')
export default class OfflineAwardUI extends BaseUI {
    private _data: number = 0;

    public get data(): number {
        return this._data;
    }

    public set data(value: number) {
        this._data = value;
        const lbl = this.GetText('lbl_coin');
        if (lbl) lbl.string = BigNumber.getLargeString(Utils.fixFloat(value));
    }

    start() {
        // Bring to front - handled by scene layer order in Cocos 3.x
    }

    onBtnClicked(event: any, customEventData: any) {
        var btnName = event.target.name;
        switch (btnName) {
            case "btn_close":
                AudioMgr.Instance().playSFX("click");
                const coin = this._data;
                AudioMgr.Instance().playSFX("coin");
                Utils.flyAnim(0, this.node, "icon_coin", Utils.getRandomInt(5, 10), 100, (b: boolean) => {
                    if (b) {
                        Data.user.coin += coin;
                    }
                });
                this.closeUI();
                break;
            case "btn_ad":
                watchRewardedAd(() => {
                    const coinX3 = this._data * 3;
                    AudioMgr.Instance().playSFX("coin");
                    Utils.flyAnim(0, this.node, "icon_coin", Utils.getRandomInt(5, 10), 100, (b: boolean) => {
                        if (b) Data.user.coin += coinX3;
                    });
                    this.closeUI();
                });
                break;
            case "btn_gem":
                if (Data.user.gem < 5) {
                    MsgHints.show("钻石不足");
                    return;
                }
                const coinX3 = this._data * 3;
                AudioMgr.Instance().playSFX("coin");
                Utils.flyAnim(0, this.node, "icon_coin", Utils.getRandomInt(5, 10), 100, (b: boolean) => {
                    if (b) {
                        Data.user.coin += coinX3;
                        Data.user.gem -= 5;
                    }
                });
                this.closeUI();
                break;
        }
    }
}
