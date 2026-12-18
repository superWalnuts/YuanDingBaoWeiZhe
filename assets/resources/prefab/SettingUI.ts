import { _decorator, Node } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from "../../script/framwork/BaseUI";
import AudioMgr from "../../script/utils/AudioMgr";

@ccclass('SettingUI')
export default class SettingUI extends BaseUI {
    btn_music: Node | null = null;
    btn_music_close: Node | null = null;
    btn_sound: Node | null = null;
    btn_sound_close: Node | null = null;

    async start() {
        this.btn_music = this.GetGameObject("btn_music_on");
        this.btn_music_close = this.GetGameObject("btn_music_off");
        this.btn_sound = this.GetGameObject("btn_sound_on");
        this.btn_sound_close = this.GetGameObject("btn_sound_off");

        if (this.btn_music) this.btn_music.active = AudioMgr.Instance().bgmVolume == 1;
        if (this.btn_music_close) this.btn_music_close.active = AudioMgr.Instance().bgmVolume == 0;
        if (this.btn_sound) this.btn_sound.active = AudioMgr.Instance().sfxVolume == 1;
        if (this.btn_sound_close) this.btn_sound_close.active = AudioMgr.Instance().sfxVolume == 0;
    }

    onBtnClicked(event: any, customEventData: any) {
        var btnName = event.target.name;
        AudioMgr.Instance().playSFX("click");
        switch (btnName) {
            case "btn_back":
                this.closeUI();
                break;
            case "btn_music_on":
            case "btn_music_off":
                if (this.btn_music) this.btn_music.active = !this.btn_music.active;
                if (this.btn_music_close) this.btn_music_close.active = !this.btn_music_close.active;
                AudioMgr.Instance().setBGMVolume(this.btn_music && this.btn_music.active ? 1 : 0, true);
                break;
            case "btn_sound_on":
            case "btn_sound_off":
                if (this.btn_sound) this.btn_sound.active = !this.btn_sound.active;
                if (this.btn_sound_close) this.btn_sound_close.active = !this.btn_sound_close.active;
                AudioMgr.Instance().setSFXVolume(this.btn_sound && this.btn_sound.active ? 1 : 0, true);
                break;
        }
    }
}
