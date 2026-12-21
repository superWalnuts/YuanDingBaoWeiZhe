import { _decorator, Label, Sprite, SpriteFrame, find } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from "../framwork/BaseUI";
import AudioMgr from "../utils/AudioMgr";
import Data from '../manager/Data';
import Utils from '../utils/Utils';
import MsgHints from '../framwork/MsgHints';
import GameConst from '../game/GameConst';
import ListItem from "../framwork/ListItem";
import { MAX_PLANT } from '../game/DB';
import { watchRewardedAd } from '../helper/GameAd';

enum GunBuyType {
    CAN_BUY = 1,
    CAN_AD_BUY = 2,
    ONLY_CHECK = 4,
    GEM_BUY = 16,
}

@ccclass('ShopItem')
export default class ShopItem extends BaseUI {
    private getHallScene(): any {
        return find("Canvas")?.getComponent("HallScene" as any);
    }

    // 观看视频免费获得的枪械等级
    private WatchAdBuy(id: number): boolean {
        var gunlv = Data.user.GetMaxLv();
        if (gunlv < 8) return false;
        return gunlv - 4 == id;
    }

    // 不可指定购买只可查看的区间
    private OnlyCheck(id: number): boolean {
        var gunlv = Data.user.GetMaxLv();
        return gunlv - 2 <= id && id <= gunlv;
    }

    private BuyGem(id: number): boolean {
        var gunlv = Data.user.GetMaxLv();
        return gunlv - 1 == id;
    }

    private getBuyType(gun: any): number {
        var gunlv = Data.user.GetMaxLv();
        var type: number = 0;
        if (gun[0] <= gunlv - 2) type |= GunBuyType.CAN_BUY;
        if (this.WatchAdBuy(gun[0])) type |= GunBuyType.CAN_AD_BUY;
        if (this.BuyGem(gun[0])) type |= GunBuyType.GEM_BUY;
        if (this.OnlyCheck(gun[0])) type |= GunBuyType.ONLY_CHECK;
        return type;
    }

    private cost_coin: number = 0;
    private cost_gem: number = 0;
    gun: any = null;

    async setItemData(plant: any) {
        // ["level", "cd", "power", "skill", "offline", "price", "gem", "prefab", "shootPos", "steakColor", "head"]
        let node = null;
        let bhide = false;
        let buytype = this.getBuyType(plant);
        this.gun = plant;

        const showNode = this.GetGameObject("show");
        const hideNode = this.GetGameObject("hide");
        const btnGem = this.GetGameObject("btn_gem");
        const btnYellow = this.GetGameObject("btn_yellow");
        const btnFree = this.GetGameObject("btn_free");
        const btnGray = this.GetGameObject("btn_gray");

        if (showNode) showNode.active = false;
        if (hideNode) hideNode.active = false;
        if (btnGem) btnGem.active = false;
        if (btnYellow) btnYellow.active = false;
        if (btnFree) btnFree.active = false;
        if (btnGray) btnGray.active = false;

        this.cost_gem = Math.min(plant[6], 5);

        if ((buytype & GunBuyType.GEM_BUY) != 0 && plant[6] > 0) {
            if (showNode) showNode.active = true;
            if (btnGem) btnGem.active = true;
            node = showNode;
        } else if ((buytype & GunBuyType.CAN_AD_BUY) != 0) {
            if (showNode) showNode.active = true;
            if (btnFree) btnFree.active = true;
            node = showNode;
        } else if ((buytype & GunBuyType.CAN_BUY) != 0) {
            if (showNode) showNode.active = true;
            if (btnYellow) btnYellow.active = true;
            node = showNode;
        } else {
            if ((buytype & GunBuyType.ONLY_CHECK) != 0) {
                if (showNode) showNode.active = true;
                if (btnGray) btnGray.active = true;
                node = showNode;
            } else {
                if (hideNode) hideNode.active = true;
                node = hideNode;
                bhide = true;
            }
        }

        if (!node) return;

        const lblLv = this._findInChildren(node, "lbl_lv");
        if (lblLv) lblLv.getComponent(Label).string = "" + plant[0];

        const newLabel = this._findInChildren(node, "New Label");
        if (newLabel) newLabel.getComponent(Label).string = "" + (plant[0] + 2);

        let skill = plant[3].split("|");
        let skilltype = skill[0];
        let value = skill[1];
        let str = "";
        if (bhide) value = "?";
        if (skilltype == 1) {
            str = `青露孢子 · ${value}% 几率减速 1 秒`;
        } else if (skilltype == 2) {
            str = `焰心种子 · ${value}% 几率造成双倍伤害`;
        } else if (skilltype == 3) {
            str = `霜月冰晶 · ${value}% 几率冰冻 1 秒`;
        }

        const lblName = this._findInChildren(node, "lbl_name");
        if (lblName) lblName.getComponent(Label).string = str;

        const lblCd = this._findInChildren(node, "lbl_cd");
        if (lblCd) lblCd.getComponent(Label).string = bhide ? "?" : plant[1] + "";

        const lblPower = this._findInChildren(node, "lbl_power");
        if (lblPower) lblPower.getComponent(Label).string = bhide ? "?" : Utils.formatNumber(plant[2]) + "";

        const gunNode = this._findInChildren(node, "gun");
        if (gunNode) {
            const sp = gunNode.getComponent(Sprite);
            if (sp) sp.spriteFrame = await Utils.loadRes("texture/plants/" + (plant[0] - 1), SpriteFrame) as SpriteFrame;
        }

        const nextNode = this._findInChildren(node, "0");
        if (nextNode) {
            const sp = nextNode.getComponent(Sprite);
            if (sp) {
                const nextLv = plant[0] + 1 < MAX_PLANT ? plant[0] + 1 : MAX_PLANT - 1;
                sp.spriteFrame = await Utils.loadRes("texture/plants/" + nextLv, SpriteFrame) as SpriteFrame;
            }
        }

        this.cost_coin = Data.user.BuyPrice(plant[0]);
        this.SetText("lbl_buy_coin", Utils.formatNumber(this.cost_coin));
        const btn = this.GetButton("btn_yellow");
        if (btn) btn.interactable = Data.user.coin >= this.cost_coin;
        this.SetText("lbl_buy_gem", Utils.formatNumber(this.cost_gem));
    }

    onBtnClicked(event: any, customEventData: any) {
        super.onBtnClicked(event, customEventData);
        var btnName = event.target.name;
        AudioMgr.Instance().playSFX("click");
        switch (btnName) {
            case "btn_free":
                watchRewardedAd(() => {
                    const hallScene = this.getHallScene();
                    if (hallScene && hallScene.tryBuyPlant(this.gun[0], 2)) {
                        MsgHints.show("购买成功");
                        const listItem = this.node.getComponent(ListItem);
                        this.dispatch(GameConst.BUY_PLANT, this.gun, listItem ? listItem.listId : 0);
                    }
                });
                break;
            case "btn_yellow":
                if (Data.user.coin < this.cost_coin) {
                    MsgHints.show("金币不足");
                    return;
                }
                const hallSceneByCoin = this.getHallScene();
                if (hallSceneByCoin && hallSceneByCoin.tryBuyPlant(this.gun[0], 0)) {
                    MsgHints.show("购买成功");
                    const listItem = this.node.getComponent(ListItem);
                    this.dispatch(GameConst.BUY_PLANT, this.gun, listItem ? listItem.listId : 0);
                }
                break;
            case "btn_gem":
                if (Data.user.gem < this.cost_gem) {
                    MsgHints.show("钻石不足");
                    return;
                }
                const hallSceneByGem = this.getHallScene();
                if (hallSceneByGem && hallSceneByGem.tryBuyPlant(this.gun[0], 1)) {
                    MsgHints.show("购买成功");
                    const listItem = this.node.getComponent(ListItem);
                    this.dispatch(GameConst.BUY_PLANT, this.gun, listItem ? listItem.listId : 0);
                }
                break;
        }
    }
}
