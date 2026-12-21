import { _decorator, Node } from 'cc';
const { ccclass, property } = _decorator;

import BaseUI from "../framwork/BaseUI";
import List from "../framwork/List";
import ShopItem from "./ShopItem";
import { DB_plant } from '../game/DB';
import GameConst from "../game/GameConst";
import Data from '../manager/Data';
import Utils from "../utils/Utils";
import AudioMgr from "../utils/AudioMgr";

@ccclass('ShopLayer')
export default class ShopLayer extends BaseUI {
    private static _instance: Node | null = null;

    static show() {
        if (!ShopLayer._instance) {
            Utils.createUI("prefab/ShopLayer");
        } else {
            ShopLayer._instance.active = true;
            ShopLayer._instance.getComponent(ShopLayer).reLoad();
        }
    }

    list: any = null;

    start() {
        ShopLayer._instance = this.node;
        this.list = DB_plant;
        this.reLoad();
        this.rigester(GameConst.BUY_PLANT, (gun: any, listid: number) => {
            const scrollView = this.GetGameObject("ScrollView");
            if (scrollView) {
                const list = scrollView.getComponent(List);
                if (list) list.updateAppointed(listid);
            }
        });
        this.rigester(GameConst.NEW_PLANT, () => {
            this.reLoad();
        });
    }

    reLoad() {
        this.list = DB_plant;
        const scrollView = this.GetGameObject("ScrollView");
        if (scrollView) {
            const list = scrollView.getComponent(List);
            if (list) {
                list.numItems = this.list.length;
                var index = Math.max(0, Data.user.GetMaxLv() - 5);
                list.scrollTo(index, 0.2);
            }
        }
    }

    onBtnClicked(event: any, c: any) {
        AudioMgr.Instance().playSFX("click");
        this.node.active = false;
    }

    onListRender(item: Node, idx: number) {
        const shopItem = item.getComponent(ShopItem);
        if (shopItem) shopItem.setItemData(this.list[idx]);
    }
}
