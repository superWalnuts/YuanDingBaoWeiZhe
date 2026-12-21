import { AudioClip, AudioSource, Node, sys, director, isValid } from 'cc';
import Singleton from "../manager/Singleton";
import Bundles from "../manager/Bundles";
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

        Bundles.get('sounds').loadDir('sounds', AudioClip, (err) => {
            if (!err) {
                this.playBGM("BGM1");
            }
        });
    }

    getUrl(url: string): Promise<AudioClip> {
        return new Promise((resolve, reject) => {
            Bundles.get('sounds').load("sounds/" + url, AudioClip, (err, clip) => {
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
    private playingBgm = "";
    private bgmToken = 0;

    private ensureBgmSource(): AudioSource {
        const node = this.getAudioNode();
        if (!this.bgmAudioSource || !isValid(this.bgmAudioSource, true)) {
            this.bgmAudioSource = node.getComponent(AudioSource) || node.addComponent(AudioSource);
            this.bgmAudioSource.playOnAwake = false;
        }
        return this.bgmAudioSource;
    }

    // 换 clip 时引擎会丢掉旧播放器，但不会停掉已经在响的声音。先 stop 再换。
    private stopBgm() {
        const source = this.bgmAudioSource;
        if (!source || !isValid(source, true)) return;
        source.volume = 0;
        source.stop();
        this.playingBgm = "";
    }

    async playBGM(url: string) {
        this.bgm_url = url;
        const token = ++this.bgmToken;
        if (this.bgmVolume <= 0) {
            this.stopBgm();
            return;
        }
        if (this.playingBgm === url && this.bgmAudioSource && this.bgmAudioSource.playing) {
            return;
        }

        const clip = await this.getUrl(url).catch(() => null);
        if (token !== this.bgmToken || this.bgmVolume <= 0 || !clip) {
            if (this.bgmVolume <= 0) this.stopBgm();
            return;
        }

        const source = this.ensureBgmSource();
        source.stop();
        source.loop = true;
        source.volume = this.bgmVolume;
        if (source.clip !== clip) source.clip = clip;
        source.play();
        this.playingBgm = url;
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
                const sfxNode = new Node("SFXNode");
                sfxNode.setParent(node);
                this.sfxAudioSource = sfxNode.addComponent(AudioSource);
                this.sfxAudioSource.playOnAwake = false;
            }
            this.sfxAudioSource.stop();
            this.sfxAudioSource.loop = false;
            this.sfxAudioSource.volume = this.sfxVolume;
            if (this.sfxAudioSource.clip !== clip) this.sfxAudioSource.clip = clip;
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
        }
        if (v > 0) {
            if (this.bgmAudioSource && isValid(this.bgmAudioSource, true)) {
                this.bgmAudioSource.volume = v;
            }
            if (!this.bgmAudioSource || !this.bgmAudioSource.playing) {
                this.playBGM(this.bgm_url);
            }
        } else {
            this.bgmToken++;
            this.stopBgm();
        }
    }

    setSFXVolume(v: number, force: boolean = false) {
        if (this.sfxVolume != v || force) {
            sys.localStorage.setItem("sfxVolume", String(v));
            this.sfxVolume = v;
        }
        if (!this.sfxAudioSource || !isValid(this.sfxAudioSource, true)) return;
        this.sfxAudioSource.volume = v;
        if (v <= 0) this.sfxAudioSource.stop();
    }
}
