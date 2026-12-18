import { AudioClip, AudioSource, Node, resources, sys, director, isValid } from 'cc';
import Singleton from "../manager/Singleton";
import Utils from "./Utils";

export default class AudioMgr extends Singleton {
    public bgmVolume: number = 1;
    public sfxVolume: number = 1;

    private bgmAudioSource: AudioSource = null;
    private sfxAudioSource: AudioSource = null;
    private _audioNode: Node = null;

    private getAudioNode(): Node {
        if (this._audioNode && isValid(this._audioNode, true)) {
            return this._audioNode;
        }

        this.bgmAudioSource = null;
        this.sfxAudioSource = null;
        this._audioNode = new Node("AudioNode");
        director.addPersistRootNode(this._audioNode);

        if (!this._audioNode.getComponent(AudioSource)) {
            this._audioNode.addComponent(AudioSource);
        }
        return this._audioNode;
    }

    loadSounds() {
        const t = sys.localStorage.getItem("bgmVolume");
        const t1 = sys.localStorage.getItem("sfxVolume");

        this.bgmVolume = (t !== null && t !== "") ? Number(t) : 1;
        this.sfxVolume = (t1 !== null && t1 !== "") ? Number(t1) : 1;
        console.log("loadSounds", this.bgmVolume, this.sfxVolume);

        resources.loadDir("sounds", AudioClip, (err, clips) => {
            if (!err) {
                this.playBGM("BGM1");
            }
        });
    }

    getUrl(url: string): Promise<AudioClip> {
        return new Promise((resolve, reject) => {
            resources.load("sounds/" + url, AudioClip, (err, clip) => {
                if (err) {
                    console.error("AudioMgr getUrl error:", url, err);
                    reject(null);
                } else {
                    resolve(clip);
                }
            });
        });
    }

    private bgm_url: string = "BGM1";

    async playBGM(url: string) {
        this.bgm_url = url;
        const clip = await this.getUrl(url).catch(() => null);
        if (!clip) return;

        const node = this.getAudioNode();
        if (!this.bgmAudioSource) {
            this.bgmAudioSource = node.getComponent(AudioSource) || node.addComponent(AudioSource);
        }

        if (this.bgmVolume > 0) {
            this.bgmAudioSource.clip = clip;
            this.bgmAudioSource.loop = true;
            this.bgmAudioSource.volume = this.bgmVolume;
            this.bgmAudioSource.play();
        }
    }

    stopSFX() {
        if (this.sfxAudioSource && this.sfxAudioSource.playing) {
            this.sfxAudioSource.stop();
        }
    }

    private lastplaysfxtime: { [key: string]: number } = {};
    private sfxcd: { [key: string]: number } = {
        zb1: 1500,
        zb2: 1500,
        hit: 300,
        merge_success: 100,
        skill_freeze: 300,
        skill_slow: 300,
    };

    async playSFX(url: string) {
        if (!this.lastplaysfxtime[url]) this.lastplaysfxtime[url] = 0;
        let cd = this.sfxcd[url] || 0;
        if (Utils.getServerTime() - this.lastplaysfxtime[url] < cd) {
            return;
        }
        this.lastplaysfxtime[url] = Utils.getServerTime();

        const clip = await this.getUrl(url).catch(() => null);
        if (!clip) return;

        // console.log("AudioMgr playSFX:", url, this.sfxVolume);
        if (this.sfxVolume > 0) {
            const node = this.getAudioNode();
            if (!this.sfxAudioSource || !isValid(this.sfxAudioSource, true) || !isValid(this.sfxAudioSource.node, true)) {
                // Use a second AudioSource for SFX, or reuse bgm node
                const sfxNode = new Node("SFXNode");
                sfxNode.setParent(node);
                this.sfxAudioSource = sfxNode.addComponent(AudioSource);
            }
            this.sfxAudioSource.clip = clip;
            this.sfxAudioSource.loop = false;
            this.sfxAudioSource.volume = this.sfxVolume;
            this.sfxAudioSource.play();
        }
    }

    pauseBGM() {
        if (this.bgmAudioSource && this.bgmAudioSource.playing) {
            this.bgmAudioSource.pause();
        }
    }

    resumBGM() {
        if (this.bgmAudioSource) {
            this.bgmAudioSource.play();
        }
    }

    setBGMVolume(v: number, force: boolean = false) {
        if (this.bgmVolume != v || force) {
            sys.localStorage.setItem("bgmVolume", String(v));
            this.bgmVolume = v;
            if (this.bgmAudioSource) {
                this.bgmAudioSource.volume = v;
            }
        }
        if (this.bgmAudioSource) {
            if (v > 0) {
                this.bgmAudioSource.play();
            } else {
                this.bgmAudioSource.pause();
            }
        } else {
            this.playBGM(this.bgm_url);
        }
    }

    setSFXVolume(v: number, force: boolean = false) {
        if (this.sfxVolume != v || force) {
            sys.localStorage.setItem("sfxVolume", String(v));
            this.sfxVolume = v;
            if (this.sfxAudioSource) {
                this.sfxAudioSource.volume = v;
            }
        }
    }
}
