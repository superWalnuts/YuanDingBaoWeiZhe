import { _decorator, Component, Node, Sprite, Label, ProgressBar, Button, EditBox, Slider, Vec3, SpriteFrame, find, tween, UIOpacity, js } from 'cc';
const { ccclass, property } = _decorator;

import GameEvent from "../event/GameEvent";
import Utils from '../utils/Utils';

@ccclass('BaseUI')
export default class BaseUI extends Component {
    events: string[] = [];

    onBtnClicked(event: any, customEventData: any) {
        var btnName = event.target.name;
        switch (btnName) {
            case "btn_close":
                this.closeUI();
                break;
        }
    }

    onLoad() {
        this.events = [];
        this._create_time = Utils.getServerTime();
        // 用 Node 事件监听替代 clickEvents 绑定，兼容性更好
        this._addClickEvent(this.node);
    }

    public _create_time: number = 0;

    protected _findInChildren(node: Node, name: string): Node {
        var x = node.getChildByName(name);
        if (x) return x;
        if (node.children.length == 0) return null;

        for (var i = 0; i < node.children.length; ++i) {
            var tmp = this._findInChildren(node.children[i], name);
            if (tmp) return tmp;
        }
        return null;
    }

    private m_objects: Map<string, Node> = new Map<string, Node>();

    public GetGameObject(name: string, refind: boolean = false): Node {
        if (!this.node || !this.node.isValid) return null;
        if (!refind) {
            if (this.m_objects && this.m_objects.has(name)) return this.m_objects.get(name);
            if (name == this.node.name) return this.node;
        }

        if (name.indexOf("/") != -1) {
            var tmp = find(name, this.node);
            if (tmp) this.m_objects.set(name, tmp);
            return tmp;
        } else {
            var tmp = this._findInChildren(this.node, name);
            if (tmp) this.m_objects.set(name, tmp);
            return tmp;
        }
    }

    public GetSkeleton(name: string): any {
        const cached = this.m_objects.get(name);
        const node = cached || this.GetGameObject(name);
        if (!node) return null;

        // 在 Cocos 3.x 中，Spine 组件通过字符串 'sp.Skeleton' 获取
        // 不要用 (window as any).sp，sp 不挂在 window 上
        const comp = node.getComponent('sp.Skeleton') as any;
        if (comp) return comp;

        // 备用：遍历所有组件，找有 skeletonData 和 setAnimation 的组件
        if (node.components) {
            for (const c of node.components) {
                if (c && typeof (c as any).setAnimation === 'function' && 'skeletonData' in c) {
                    return c;
                }
            }
        }
        return null;
    }

    public GetSprite(name: string): Sprite {
        const cached = this.m_objects.get(name);
        if (cached) return cached.getComponent(Sprite);
        var tmp = this.GetGameObject(name);
        if (tmp) return tmp.getComponent(Sprite);
        return null;
    }

    public async SetSprite(name: string, filepath: string) {
        return new Promise<void>((resolve, reject) => {
            var tmp = this.GetSprite(name);
            if (tmp) {
                Utils.loadRes(filepath, SpriteFrame).then((ret: SpriteFrame) => {
                    if (this.node && this.node.isValid) {
                        tmp.spriteFrame = ret;
                        resolve();
                    }
                });
            }
        });
    }

    public GetText(name: string): Label {
        const cached = this.m_objects.get(name);
        if (cached) return cached.getComponent(Label);
        var tmp = this.GetGameObject(name);
        if (tmp) return tmp.getComponent(Label);
        return null;
    }

    public GetProgressBar(name: string): ProgressBar {
        const cached = this.m_objects.get(name);
        if (cached) return cached.getComponent(ProgressBar);
        var tmp = this.GetGameObject(name);
        if (tmp) return tmp.getComponent(ProgressBar);
        return null;
    }

    public GetButton(name: string): Button {
        const cached = this.m_objects.get(name);
        if (cached) return cached.getComponent(Button);
        var tmp = this.GetGameObject(name);
        if (tmp) return tmp.getComponent(Button);
        return null;
    }

    public GetInputField(name: string): EditBox {
        const cached = this.m_objects.get(name);
        if (cached) return cached.getComponent(EditBox);
        var tmp = this.GetGameObject(name);
        if (tmp) return tmp.getComponent(EditBox);
        return null;
    }

    public GetSlider(name: string): Slider {
        const cached = this.m_objects.get(name);
        if (cached) return cached.getComponent(Slider);
        var tmp = this.GetGameObject(name);
        if (tmp) return tmp.getComponent(Slider);
        return null;
    }

    public SetText(TextID: string, content: string) {
        const lbl = this.GetText(TextID);
        if (lbl) lbl.string = content;
    }

    public SetInputText(TextID: string, content: string) {
        const field = this.GetInputField(TextID);
        if (field) field.string = content;
    }

    public SetProgressBar(TextID: string, p: number) {
        const bar = this.GetProgressBar(TextID);
        if (bar) bar.progress = p;
    }

    _isSkipNode(node: Node): boolean {
        if (this.node == node) {
            return false;
        }
        let b = node.getComponent(BaseUI);
        return b != null;
    }

    _addClickEvent(node: Node) {
        if (this._isSkipNode(node)) return;

        const btn = node.getComponent(Button);
        if (btn) {
            node.on(Button.EventType.CLICK, (event: any) => {
                this.onBtnClicked(event, null);
            });
        }

        for (var i = 0; i < node.children.length; ++i) {
            var tmp = node.children[i];
            if (this._isSkipNode(tmp)) continue;
            this._addClickEvent(tmp);
        }
    }

    getChildByName(path: string, node?: Node): Node {
        return find(path, node || this.node);
    }

    startAnim() {
        if (this.node) {
            const uiOpacity = this.node.getComponent(UIOpacity);
            if (uiOpacity) uiOpacity.opacity = 0;
            this.node.active = true;
            this.node.setScale(0.8, 0.8, 1);
            tween(this.node)
                .delay(0.1)
                .parallel(
                    tween(this.node).to(0.1, { scale: new Vec3(1, 1, 1) }),
                    tween(uiOpacity || this.node).to(0.1, uiOpacity ? { opacity: 255 } as any : {})
                )
                .start();
        }
    }

    shutAnim() {
        if (this.node) {
            this.node.active = false;
            this.node.setParent(null);
            this.node.destroy();
        }
    }

    closeUI() {
        this.shutAnim();
    }

    onDestroy() {
        for (var i = 0; i < this.events.length; ++i) {
            GameEvent.Instance().unregister(this, this.events[i]);
        }
    }

    rigester(type: string, callFunc: Function) {
        this.events.push(type);
        GameEvent.Instance().register(this, type, callFunc);
    }

    unregister(type: string) {
        GameEvent.Instance().unregister(this, type);
    }

    dispatch(type: string, ...data: any[]) {
        GameEvent.Instance().dispatch(type, ...data);
    }

    async playSkAni(file: string, name: string, parent: Node, pos: Vec3, removetime: number = -1): Promise<Node> {
        var node = new Node();
        node.setParent(parent);
        node.setPosition(pos);

        // 在 Cocos 3.x 中通过字符串方式添加 sp.Skeleton 组件
        const skd = node.addComponent('sp.Skeleton') as any;
        if (!skd) {
            console.warn("playSkAni: 无法添加 sp.Skeleton 组件，请确认 Spine 插件已启用");
            return node;
        }

        const skData = await Utils.loadSpineData(file);
        if (skData) {
            skd.skeletonData = skData;
            skd.premultipliedAlpha = false;
            skd.setAnimation(0, name, false);
        }

        if (removetime != -1) {
            tween(node).delay(removetime).call(() => {
                node.setParent(null);
            }).start();
        }

        return node;
    }
}
