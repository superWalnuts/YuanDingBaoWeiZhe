/**
 * 游戏内提示消息
 */

import { _decorator, Component, Node, Label, Animation, Prefab, find } from 'cc';
import Bundles from "../manager/Bundles";
const { ccclass, property } = _decorator;

import PoolMgr from "../manager/PoolMgr";

@ccclass('MsgHints')
export default class MsgHints extends Component {
    private static _prefab: Prefab = null;

    public static show(msg: string) {
        if (msg == "") return;
        if (MsgHints._prefab == null) {
            Bundles.get("prefab/common/msg_hints").load("prefab/common/msg_hints", Prefab, (err, prefab) => {
                if (err) {
                    console.error("MsgHints load error:", err);
                    return;
                }
                MsgHints._prefab = prefab;
                PoolMgr.Instance().initPool("msg_hints", MsgHints._prefab, 20);
                MsgHints.show(msg);
            });
            return;
        }

        // 对象池没有对象就不显示了
        if (!PoolMgr.Instance().pools["msg_hints"] || PoolMgr.Instance().pools["msg_hints"].size() == 0) return;

        var node: Node = PoolMgr.Instance().get("msg_hints");
        node.setScale(1, 0, 1);
        node.setParent(find("Canvas"));
        const label = node.getChildByName("label");
        if (label) {
            const lbl = label.getComponent(Label);
            if (lbl) lbl.string = msg;
        }
        const anim = node.getComponent(Animation);
        if (anim) {
            anim.play("msghints");
            anim.once(Animation.EventType.FINISHED, () => {
                PoolMgr.Instance().put("msg_hints", node);
            });
        }
    }
}
