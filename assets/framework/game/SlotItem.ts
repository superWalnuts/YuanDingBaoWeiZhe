import { _decorator, Button } from "cc";
const { ccclass, property } = _decorator;

import BaseUI from "../framwork/BaseUI";
import Data from "../manager/Data";
import { DB_slot } from "./DB";
import Utils from "../utils/Utils";
import MsgHints from "../framwork/MsgHints";
import GameConst from "./GameConst";

@ccclass("SlotItem")
export default class SlotItem extends BaseUI {
  static getCurOpen() {
    let curopen = -1;
    for (var i = 1; i < 12; ++i) {
      if (Data.user.slots[i] == 0) {
        curopen = i;
        break;
      }
    }
    return curopen;
  }

  // 后段要求种满全场，不能让花完钻石的玩家卡在第九格。
  private getCost(index: number) {
    if (index === 8 && Data.user.lv > 10) return { type: 0, price: 100000 };
    return DB_slot[index];
  }

  // 点击未解锁的地块执行逻辑
  onBtnClicked(event, customEventData) {
    let curopen = SlotItem.getCurOpen();
    if (curopen == -1) return;
    if (this.index - 1 > curopen) {
      MsgHints.show("需要先解锁" + (curopen + 1));
      return;
    }

    const { type, price } = this.getCost(curopen);
    if (type == 0) {
      if (Data.user.coin < price) {
        MsgHints.show("金币不足");
        return;
      }
    } else {
      if (Data.user.gem < price) {
        MsgHints.show("钻石不足");
        return;
      }
    }

    Data.user.slots[curopen] = 1;
    if (type == 0) {
      Data.user.coin -= price;
    } else {
      Data.user.gem -= price;
    }
    console.log("解锁土地", curopen);
    Data.save();
    this.dispatch(GameConst.OPEN_SLOT, curopen);
    this.setIndex(this.index);
  }
  private index = 0;
  setIndex(i) {
    this.index = i;
    this.SetText("lbl_index", i + "");
    //        // console.log(i,Data.user.slots[i])
    let curopen = SlotItem.getCurOpen();
    this.node.getComponent(Button).interactable =
      this.index - 1 >= curopen && curopen != -1;
    //        // this.GetSkeleton("fx_slot").setAnimation(0,"buy",true)
    //        // this.GetGameObject("fx_slot").active = false;
    let info = Data.user.slots[i - 1];
    this.GetGameObject("lock").active = info == 0;
    this.GetGameObject("lbl_index").active = info == 0;
    this.GetGameObject("node_cost").active = info == 0;
    const { type, price } = this.getCost(i - 1);
    this.GetGameObject("2btcoin").active = type == 0;
    this.GetGameObject("2btdiamond").active = type == 1;
    this.SetText("lbl_open_cost", Utils.formatNumber(price));
  }
}

/**
 * 注意：已把原脚本注释，由于脚本变动过大，转换的时候可能有遗落，需要自行手动转换
 */
// import BaseUI from '../framwork/BaseUI';
// import Data from '../manager/Data';
// import { DB_slot } from './DB';
// import Utils from '../utils/Utils';
// import MsgHints from '../framwork/MsgHints';
// import GameConst from './GameConst';
//
// const {ccclass, property} = cc._decorator;
//
// @ccclass
// export default class SlotItem extends BaseUI {
//
//     static getCurOpen()
//     {
//         let curopen = -1
//         for(var i= 1;i<12;++i)
//         {
//             if(Data.user.slots[i] == 0)
//             {
//                 curopen = i;
//                 break;
//             }
//         }
//         return curopen;
//     }
//
//     onBtnClicked(event, customEventData) {
//         let curopen = SlotItem.getCurOpen();
//         if(curopen == -1)return;
//         if(this.index-1 > curopen )
//         {
//             MsgHints.show("需要先解锁"+(curopen+1));
//             return;
//         }
//
//         let type = DB_slot[curopen].type;
//         if(type == 0)
//         {
//             if(Data.user.coin < DB_slot[curopen].price)
//             {
//                 MsgHints.show("金币不足");
//                 return
//             }
//         }
//         else
//         {
//             if(Data.user.gem < DB_slot[curopen].price)
//             {
//                 MsgHints.show("钻石不足");
//                 return
//             }
//         }
//
//         Data.user.slots[curopen] = 1;
//         if(type == 0)
//         {
//             Data.user.coin -= DB_slot[curopen].price
//         }
//         else
//         {
//             Data.user.gem -= DB_slot[curopen].price
//         }
//         console.log("解锁土地",curopen)
//         Data.save();
//         this.dispatch(GameConst.OPEN_SLOT,curopen);
//         this.setIndex(this.index);
//     }
//
//
//     private index = 0;
//     setIndex(i)
//     {
//         this.index = i;
//         this.SetText("lbl_index",i+"");
//         // console.log(i,Data.user.slots[i])
//         let curopen = SlotItem.getCurOpen();
//         this.node.getComponent(cc.Button).interactable = this.index-1>=curopen && curopen !=-1;
//
//         // this.GetSkeleton("fx_slot").setAnimation(0,"buy",true)
//         // this.GetGameObject("fx_slot").active = false;
//         let info = Data.user.slots[i-1];
//
//         this.GetGameObject("lock").active = info == 0;
//         this.GetGameObject("lbl_index").active = info == 0;
//         this.GetGameObject("node_cost").active = info == 0;
//
//         this.GetGameObject("2btcoin").active = DB_slot[i-1].type == 0;
//         this.GetGameObject("2btdiamond").active = DB_slot[i-1].type == 1;
//         this.SetText("lbl_open_cost",Utils.formatNumber( DB_slot[i-1].price))
//     }
// }
