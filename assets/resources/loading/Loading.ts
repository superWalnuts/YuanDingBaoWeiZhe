import { _decorator, director, sys, game } from 'cc';
const { ccclass, property } = _decorator;

import ConfigManager from "../../script/manager/ConfigManager";
import AudioMgr from "../../script/utils/AudioMgr";
import BaseUI from "../../script/framwork/BaseUI";
import Data from '../../script/manager/Data';
import PoolMgr from "../../script/manager/PoolMgr";
import Http from "../../script/utils/HTTP";
import Utils from "../../script/utils/Utils";
import { GAME_NAME } from "../../script/game/GameConst";

@ccclass('Loading')
export default class Loading extends BaseUI {
    onBtnClicked(event: any, customEventData: any) {
        var btnName = event.target.name;
        switch (btnName) {
            case "btn_rstart":
                director.loadScene("loading");
                break;
        }
    }

    async onLoad() {
        if (sys.isBrowser && typeof document !== 'undefined') {
            document.title = GAME_NAME;
        }
        Http.sendRequest("get_server_time", {}, (ret: any) => {
            console.log("get_server_time:", ret, ret.time);
            Utils.setServerTime(ret.time);
        }, null, () => {});

        game.setFrameRate(60);
        game.frameRate = 60;

        let savedatatime = sys.localStorage.getItem("savedatatime");
        if (savedatatime) {
            savedatatime = String(Number(savedatatime));
        }

        super.onLoad();

        await ConfigManager.Instance().loadConfig();
        this.startLoginAction();

        let descs = [
            "正在点亮花园里的月灯……",
            "夜行怪正沿着石路，向花园大门靠近。",
            "拖动两株同级魔菇，合成更强的守卫！"
        ];
        let index = 0;
        const btnRestart = this.GetGameObject("btn_rstart");
        if (btnRestart) btnRestart.active = false;

        // Rotate description text every 2 seconds
        const updateDesc = () => {
            this.SetText("desp", descs[index]);
            index++;
            if (index > descs.length - 1) index = 0;
        };
        this.schedule(updateDesc, 2);
    }

    startLoginAction() {
        AudioMgr.Instance().loadSounds();

        this.scheduleOnce(async () => {
            Data.loadData();

            var p: number = 0;
            const updateProgress = async () => {
                p += 0.018;
                this.SetProgressBar("ProgressBar", p);
                if (p >= 1) {
                    this.unschedule(updateProgress);
                    await PoolMgr.Instance().loadPrefabs();
                    director.loadScene("hall");
                }
            };
            this.schedule(updateProgress, 0.01);
        }, 0.5);
    }

    progress: number = 0;

    async subpackagecomplete() {
        console.log("子包加载完成");
        await ConfigManager.Instance().loadConfig();
        this.startLoginAction();
    }
}
