import { _decorator, director, sys, game } from 'cc';
const { ccclass, property } = _decorator;

import ConfigManager from "../../script/manager/ConfigManager";
import AudioMgr from "../../script/utils/AudioMgr";
import BaseUI from "../../script/framwork/BaseUI";
import Data from '../../script/manager/Data';
import PoolMgr from "../../script/manager/PoolMgr";
import Http from "../../script/utils/HTTP";
import Utils from "../../script/utils/Utils";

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
            "初次加载时间可能会较长，请耐心等待....",
            "有一天，花朵王国里来了一群僵尸...",
            "花园保卫战即将打响，快去帮助花朵们抵御入侵！"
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
