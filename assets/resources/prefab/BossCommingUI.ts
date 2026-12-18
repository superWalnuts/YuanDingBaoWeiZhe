import { _decorator } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from '../../script/framwork/BaseUI';
import AudioMgr from '../../script/utils/AudioMgr';

@ccclass('BossCommingUI')
export default class BossCommingUI extends BaseUI {
    start() {
        AudioMgr.Instance().playSFX("Arlam");
        this.scheduleOnce(() => {
            this.closeUI();
        }, 3);
    }
}
