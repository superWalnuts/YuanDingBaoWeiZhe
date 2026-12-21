import { _decorator, director, sys, game, assetManager, instantiate, Prefab, Widget, Node } from 'cc';
const { ccclass, property } = _decorator;

import ConfigManager from "../manager/ConfigManager";
import AudioMgr from "../utils/AudioMgr";
import BaseUI from "../framwork/BaseUI";
import Data from '../manager/Data';
import PoolMgr from "../manager/PoolMgr";
import Http from "../utils/HTTP";
import Utils from "../utils/Utils";
import Bundles from "../manager/Bundles";
import { initAdSdk } from "../helper/GameAd";
import { GAME_NAME } from "../game/GameConst";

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
        this.ensureCertification();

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

    private ensureCertification() {
        const nodes = this.collectCertification(this.node);
        if (nodes.length > 0) {
            for (let i = 1; i < nodes.length; i++) nodes[i].destroy();
            this.layoutCertification(nodes[0]);
            return;
        }
        void this.loadCertification();
    }

    private async loadCertification() {
        try {
            await Bundles.loadBundle('adbundle');
        } catch (e) {
            console.warn(e);
            return;
        }
        if (!this.node.isValid) return;
        assetManager.loadAny({ uuid: "cba02f1c-30a0-44c4-a3c3-a4472aa818f9" }, (err, prefab: Prefab) => {
            if (err || !prefab || !this.node.isValid) return;
            const already = this.collectCertification(this.node);
            if (already.length > 0) {
                for (let i = 1; i < already.length; i++) already[i].destroy();
                this.layoutCertification(already[0]);
                return;
            }
            const node = instantiate(prefab);
            node.setParent(this.node);
            this.layoutCertification(node);
        });
    }

    private collectCertification(node: Node, out: Node[] = []): Node[] {
        if (node.name === "CertificationMessageNode") out.push(node);
        for (const child of node.children) this.collectCertification(child, out);
        return out;
    }

    // 进度条底边大约在 -454，屏幕底边在 -640。0.85 能放进这条缝，又比原来的 0.5 大一截。
    private layoutCertification(node: Node) {
        const widget = node.getComponent(Widget);
        if (widget) widget.enabled = false;
        node.setScale(0.85, 0.85, 1);
        node.setPosition(0, -537, 0);
    }

    async startLoginAction() {
        await initAdSdk();
        await Bundles.loadAll();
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
                    Bundles.runHall();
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
