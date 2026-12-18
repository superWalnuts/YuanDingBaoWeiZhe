import {
  _decorator,
  Prefab,
  Node,
  Vec3,
  Vec2,
  EventTouch,
  instantiate,
  tween,
  UIOpacity,
  Sprite,
  SpriteFrame,
  UITransform,
} from "cc";
const { ccclass, property } = _decorator;

import BaseUI from "../framwork/BaseUI";
import Utils from "../utils/Utils";
import Data from "../manager/Data";
import SlotItem from "./SlotItem";
import SoldierItem from "./SoldierItem";
import MsgHints from "../framwork/MsgHints";
import AudioMgr from "../utils/AudioMgr";
import AdLayer, {
  EADLAYER,
  max_auto_com,
  max_auto_double_att,
  max_auto_double_income,
} from "../../resources/prefab/AdLayer";
import { max_drop_plant } from "../../resources/prefab/AdLayer";
import { DB_plant, DB_level, MAX_LEVEL, MAX_PLANT } from "./DB";
import Enemy from "../../resources/prefab/Enemy";
import VictoryUI from "../../resources/prefab/VictoryUI";
import LoseUI from "../../resources/prefab/LoseUI";
import OfflineAwardUI from "../../resources/prefab/OfflineAwardUI";
import ShopLayer from "../../resources/prefab/ShopLayer";
import Http from "../utils/HTTP";
import { PlantInfo } from "./UserModel";
import GameConst from "./GameConst";
import GameEvent from "../event/GameEvent";
import PoolMgr from "../manager/PoolMgr";

@ccclass("HallScene")
export default class HallScene extends BaseUI {
  @property(Prefab)
  enemy_pre: Prefab | null = null;
  static _instance = null;
  static get Instance(): HallScene {
    return HallScene._instance;
  }
  private _lastdroptime = 0;
  public enemylist: Node[] = [];
  private wave_info: any = null;
  private getSlotLocalPosition(slotNode: Node): Vec3 {
    const slots = this.GetGameObject("slots");
    if (!slots) return slotNode.position.clone();

    return new Vec3(
      slots.position.x + slotNode.position.x,
      slots.position.y + slotNode.position.y,
      slotNode.position.z,
    );
  }
  private syncItemsToSlots() {
    const slots = this.GetGameObject("slots");
    if (!slots) return;

    const count = Math.min(this.items.length, slots.children.length);
    for (let i = 0; i < count; ++i) {
      const itemNode = this.items[i]?.node;
      const slotNode = slots.children[i];
      if (!itemNode || !slotNode) continue;

      const itemPos = itemNode.position;
      const slotPos = this.getSlotLocalPosition(slotNode);
      if (
        itemPos.x !== slotPos.x ||
        itemPos.y !== slotPos.y ||
        itemPos.z !== slotPos.z
      ) {
        itemNode.setPosition(slotPos);
      }
    }
  }
  hidemergetips() {
    const slots = this.GetGameObject("slots");
    if (!slots) return;
    for (var slot of slots.children) {
      const fx = slot.getChildByName("fx_ground_merge");
      if (fx) fx.active = false;
    }
  }
  showmergetips(lv: number) {
    let indexs: number[] = [];
    for (var item of this.items) {
      if (
        item.datacopy &&
        item.datacopy.lv == lv &&
        item.droptype == 0 &&
        item.datacopy.lv < MAX_PLANT
      ) {
        indexs.push(item.index);
      }
    }
    const slots = this.GetGameObject("slots");
    if (!slots) return;
    for (var i = 0; i < slots.children.length; ++i) {
      const fx = slots.children[i].getChildByName("fx_ground_merge");
      if (fx) fx.active = indexs.indexOf(i) >= 0;
    }
  }
  update(dt: number) {
    this.syncItemsToSlots();
    this.SetText("lbl_coin", Utils.formatNumber(Data.user.coin) + "");
    this.SetText("lbl_gem", Utils.formatNumber(Data.user.gem) + "");

    // y排序 - use layer/siblingIndex in Cocos 3.x instead of zIndex
    this.enemylist.sort((a, b) => b.position.y - a.position.y);
    for (var i = 0; i < this.enemylist.length; ++i) {
      this.enemylist[i].setSiblingIndex(i);
    }

    this._lastdroptime += dt;
    if (
      this._lastdroptime >
      25 * (Data.user.drop_plant_time > Utils.getServerTime() ? 0.3 : 1)
    ) {
      // 普通花盆掉落
      if (this.item_drag && this.item_drag.datacopy) return;
      let lv = Math.max(1, Data.user.GetMaxLv() - Utils.getRandomInt(6, 9));
      this.tryBuyPlant(lv, 3);
      this._lastdroptime = 0;
    }

    // 一段时间不操作，提示可以合成
    if (
      this.touchendtime != 0 &&
      Utils.getServerTime() - this.touchendtime > 5000
    ) {
      this.mergetip();
    }
  }
  public async showImage(imgpath: string) {
    let node = new Node();
    const sprite = node.addComponent(Sprite);
    sprite.spriteFrame = (await Utils.loadRes(imgpath, SpriteFrame)) as any;
    node.setParent(this.node);
    node.setPosition(0, 200, 0);
    node.setScale(1.2, 1.2, 1);
    const uiOpacity = node.addComponent(UIOpacity);
    tween(node)
      .delay(2)
      .parallel(
        tween(node).by(0.5, { position: new Vec3(0, 100, 0) }),
        tween(uiOpacity).to(0.5, { opacity: 0 }),
      )
      .call(() => node.removeFromParent())
      .start();
  }
  private bFail = false;
  removeenemy(node: Node, bFail: boolean) {
    if (bFail) this.bFail = true;
    for (var i = this.enemylist.length - 1; i >= 0; --i) {
      if (node == this.enemylist[i]) {
        this.enemylist.splice(i, 1);
        break;
      }
    }
    if (this.createcomplete && this.enemylist.length == 0) {
      if (this.bFail) {
        if (Data.user.wave >= this.wave_info[2]) {
          Data.user.wave = 1;
          const enemy = node.getComponent(Enemy);
          Utils.createUI("prefab/LoseUI").then((uiNode: Node) => {
            uiNode.getComponent(LoseUI).setInfo(enemy.getBossMoney());
          });
        } else {
          Data.user.wave = 1;
          this.showImage("texture/defeat");
        }
      } else {
        Data.user.wave++;
        if (Data.user.wave > this.wave_info[2]) {
          const enemy = node.getComponent(Enemy);
          const money = enemy.getBossMoney();
          tween(this.node)
            .delay(1.2)
            .call(() => {
              Utils.createUI("prefab/VictoryUI").then((uiNode: Node) => {
                uiNode.getComponent(VictoryUI).setInfo(money);
              });
            })
            .start();
          Data.user.wave = 1;
          Data.user.lv++;
          Data.save(true);
          let key = Data.user.lv + "_" + Data.user.wave;
          this.wave_info = DB_level[key];
        } else {
          AudioMgr.Instance().playSFX("win_wave");
          this.playSkAni(
            "spine/other/shengjichenggong",
            "effect",
            this.node,
            new Vec3(0, 150, 0),
            2,
          );
        }
      }
      this.createwave();
    }
  }
  private createcomplete = false;
  createwave() {
    this.bFail = false;
    this.createcomplete = false;

    let key = Data.user.lv + "_" + Data.user.wave;
    this.wave_info = DB_level[key];

    // 通关后就一直读最后一关
    if (!this.wave_info) {
      let key2 = MAX_LEVEL + "_" + Data.user.wave;
      this.wave_info = DB_level[key2];
    }

    if (Data.user.wave == this.wave_info[2]) {
      AudioMgr.Instance().playBGM("bgBoss");
      tween(this.node)
        .delay(0.8)
        .call(() => {
          Utils.createUI("prefab/BossCommingUI");
        })
        .start();
    } else if (Data.user.wave == 1) {
      AudioMgr.Instance().playBGM("BGM1");
    }

    // 创建怪物
    let list: number[] = [];
    let num = 0;

    for (let i = 0; i < this.wave_info[4]; ++i) list.push(this.wave_info[3]);
    num = list.length;
    for (let i = 0; i < this.wave_info[6]; ++i) list.push(this.wave_info[5]);

    for (let i = 0; i < list.length; ++i) {
      const id = list[i];
      const idx = i;
      const isLast = i === list.length - 1;
      const isBoss = i >= num;
      tween(this.node)
        .delay(2.2 * idx)
        .call(() => {
          let e = instantiate(this.enemy_pre);
          const nodeObj = this.GetGameObject("node_obj");
          if (nodeObj) e.setParent(nodeObj);
          e.getComponent(Enemy).setID(id, isBoss);
          this.enemylist.push(e);
          if (isLast) this.createcomplete = true;
        })
        .start();
    }

    this.refreshWaveLabels();
  }

  private refreshWaveLabels() {
    const level = Math.min(Data.user.lv, MAX_LEVEL);
    const wave = DB_level[`${level}_${Data.user.wave}`];
    this.SetText("lbl_cur_lv", Data.user.lv + "");
    this.SetText("lbl_waves", wave ? `${Data.user.wave}/${wave[2]}` : "");
    this.SetText("lbl_pre_lv", Data.user.lv > 1 ? String(Data.user.lv - 1) : "");
    this.SetText("lbl_nex_lv", Data.user.lv + 1 + "");
  }
  public path: Vec3[] = [];
  item_drag: SoldierItem = null;
  autocomindexs: number[] = [-1, -1];
  private items: Array<SoldierItem> = [];
  initComposeItems() {
    var list = Data.user.ComPlants;
    let m: any = {};
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].lv > MAX_PLANT) list[i].lv = MAX_PLANT;
      if (m[list[i].index] == 1) {
        list.splice(i, 1);
        console.warn("错误...修正");
        continue;
      }
      m[list[i].index] = 1;
    }
    for (var i = list.length - 1; i >= 0; i--) {
      if (this.items[list[i].index])
        this.items[list[i].index].setItemData(list[i]);
    }
  }
  bPauseAutoCom: boolean = false; //是否暂停自动合成
  bInAutoCom: boolean = false; //是否正在自动合成动画
  getItemByPos(pos: Vec2): SoldierItem {
    for (var i = 0; i < this.items.length; ++i) {
      const transform = this.items[i].node.getComponent(UITransform);
      if (transform.getBoundingBox().contains(pos)) {
        return this.items[i].node.getComponent(SoldierItem);
      }
    }

    const slots = this.GetGameObject("slots");
    if (slots) {
      for (var i = 0; i < slots.children.length; ++i) {
        const slot = slots.children[i];
        const transform = slot.getComponent(UITransform);
        if (!transform || !this.items[i]) continue;

        const halfWidth = transform.contentSize.width / 2 + 8;
        const halfHeight = transform.contentSize.height / 2 + 6;
        const slotPos = this.getSlotLocalPosition(slot);
        const offsetX = Math.abs(pos.x - slotPos.x);
        const offsetY = Math.abs(pos.y - slotPos.y);
        if (offsetX / halfWidth + offsetY / halfHeight <= 1) {
          return this.items[i].node.getComponent(SoldierItem);
        }
      }
    }

    /** 另外中ai帮忙写的检测点击位置是否在对应土地块中 
    const nodeCom = this.GetGameObject("node_com");
    if (!nodeCom) return null;

    const nodeComUIT = nodeCom.getComponent(UITransform);
    if (!nodeComUIT) return null;

    // 尝试两种检测方式：原坐标和 Y 轴取反
    const posNormal = new Vec2(pos.x, pos.y);
    const posFlipped = new Vec2(pos.x, -pos.y);

    // 遍历所有植物项，检查触摸点是否在节点范围内
    for (var i = 0; i < this.items.length; ++i) {
      const item = this.items[i];
      if (!item || !item.node || !item.node.active) continue;

      const itemUIT = item.node.getComponent(UITransform);
      if (!itemUIT) continue;

      const itemLocalPos = item.node.position;
      const contentSize = itemUIT.contentSize;
      const scaleX = item.node.scale.x;
      const scaleY = item.node.scale.y;
      const halfWidth = (contentSize.width * scaleX) / 2;
      const halfHeight = (contentSize.height * scaleY) / 2;

      const checkPos = (p: Vec2): boolean => {
        return (
          p.x >= itemLocalPos.x - halfWidth &&
          p.x <= itemLocalPos.x + halfWidth &&
          p.y >= itemLocalPos.y - halfHeight &&
          p.y <= itemLocalPos.y + halfHeight
        );
      };

      if (checkPos(posNormal) || checkPos(posFlipped)) {
        return item;
      }
    }
    */
    return null;
  }
  setdragitempos(pos: any) {
    const nodeCom = this.GetGameObject("node_com");
    const itemDrag = this.GetGameObject("item_drag");
    if (!nodeCom || !itemDrag || !itemDrag.parent) return;
    const uiTransformCom = nodeCom.getComponent(UITransform);
    const uiTransformDrag = itemDrag.parent.getComponent(UITransform);
    if (!uiTransformCom || !uiTransformDrag) return;
    const worldPos = new Vec3();
    uiTransformCom.convertToWorldSpaceAR(
      pos instanceof Vec3 ? pos : new Vec3(pos.x, pos.y, 0),
      worldPos,
    );
    const localPos = new Vec3();
    uiTransformDrag.convertToNodeSpaceAR(worldPos, localPos);
    itemDrag.setPosition(localPos);
  }
  async start() {
    this.refreshWaveLabels();
    await PoolMgr.Instance().loadPrefabs();

    this.hidemergetips();
    HallScene._instance = this;

    const slots = this.GetGameObject("slots");
    if (slots) {
      let i = 0;
      for (var slot of slots.children) {
        const slotItem = slot.getComponent(SlotItem);
        if (slotItem) slotItem.setIndex(++i);

        // 只为未解锁的格子添加触摸事件
        if (Data.user.slots[i - 1] == 0) {
          slot.off(Node.EventType.TOUCH_START);
          slot.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            const slotNode = e.currentTarget as Node;
            const slotItemComp = slotNode.getComponent(SlotItem);
            if (slotItemComp) {
              slotItemComp.onBtnClicked(
                { target: slotNode, name: slotNode.name },
                null,
              );
            }
          });
        }
      }
    }

    // 监听格子解锁事件
    GameEvent.Instance().register(
      this,
      GameConst.OPEN_SLOT,
      (index: number) => {
        const slotsNode = this.GetGameObject("slots");
        if (slotsNode && slotsNode.children[index]) {
          const slotNode = slotsNode.children[index];
          const slotItem = slotNode.getComponent(SlotItem);
          if (slotItem) slotItem.setIndex(index + 1);
          // 解锁后移除触摸事件
          slotNode.off(Node.EventType.TOUCH_START);
        }
        this.updateBuyButton();
      },
    );

    await this.initView();

    // 定时自动合成和掉落检查
    this.schedule(() => {
      this.tryAutocom();
      if (this.item_drag && this.item_drag.node.active) return;
      if (Data.user.DropGiftPts.length > 0) {
        let b = this.tryBuyPlant(Data.user.DropGiftPts[0], 4);
        if (b) Data.user.DropGiftPts.shift();
      }
      if (Data.user.AdBuyNotDrop.length > 0) {
        let b = this.tryBuyPlant(Data.user.AdBuyNotDrop[0], 2);
        if (b) Data.user.AdBuyNotDrop.shift();
      }
    }, 0.5);

    Data.user.auto_com_time = Math.max(0, Data.user.auto_com_time);
    Data.user.double_income_time = Math.max(0, Data.user.double_income_time);
    Data.user.drop_plant_time = Math.max(0, Data.user.drop_plant_time);
    Data.user.double_att_time = Math.max(0, Data.user.double_att_time);
    this.updateBuyButton();

    // 离线奖励，最多给6小时的
    var offlineT = (Utils.getServerTime() - Data.user.serverTime) / 1000;
    if (Data.user.serverTime != 0 && offlineT > 3 * 60) {
      var clampedT = Math.min(7200 * 3, offlineT);
      var money = Data.user.getOfflineEarning(clampedT / 60);
      Utils.createUI("prefab/OfflineAwardUI", null, (ui: Node) => {
        ui.getComponent(OfflineAwardUI).data = money;
      });
    }

    const nodePath = this.GetGameObject("node_path");
    if (nodePath) {
      for (var c of nodePath.children) {
        // 转换为世界坐标，让 Enemy 可以直接用世界坐标移动
        const worldPos = new Vec3();
        nodePath.getComponent(UITransform)
          ? (
              nodePath.getComponent(UITransform) as UITransform
            ).convertToWorldSpaceAR(c.position, worldPos)
          : c.getWorldPosition(worldPos);
        this.path.push(worldPos.clone());
      }
    }

    this.scheduleOnce(() => {
      this.createwave();
    }, 3);

    // 更新各种时间（每秒刷新）
    this.schedule(() => {
      const att_x2_time = this.GetGameObject("att_x2_time");
      const lvl_number = this.GetGameObject("lvl_number");
      const lbl_drop_plant = this.GetGameObject("lbl_drop_plant");
      if (att_x2_time)
        att_x2_time.active =
          Data.user.double_att_time - Utils.getServerTime() > 0;
      if (lvl_number)
        lvl_number.active =
          Data.user.double_income_time - Utils.getServerTime() > 0;
      if (lbl_drop_plant)
        lbl_drop_plant.active =
          Data.user.drop_plant_time - Utils.getServerTime() > 0;

      // 校验时间
      if (
        Data.user.double_att_time - Utils.getServerTime() >
        max_auto_double_att * 60 * 1000
      )
        Data.user.double_att_time = Utils.getServerTime();
      if (
        Data.user.double_income_time - Utils.getServerTime() >
        max_auto_double_income * 60 * 1000
      )
        Data.user.double_income_time = Utils.getServerTime();
      if (
        Data.user.auto_com_time - Utils.getServerTime() >
        max_auto_com * 60 * 1000
      )
        Data.user.auto_com_time = Utils.getServerTime();
      if (
        Data.user.drop_plant_time - Utils.getServerTime() >
        max_drop_plant * 60 * 1000
      )
        Data.user.drop_plant_time = Utils.getServerTime();

      this.SetText(
        "att_x2_time",
        Utils.getTimeStrByS(
          (Data.user.double_att_time - Utils.getServerTime()) / 1000,
        ),
      );
      this.SetText(
        "rewardx2_time",
        Utils.getTimeStrByS(
          (Data.user.double_income_time - Utils.getServerTime()) / 1000,
        ),
      );

      const skAutoMerge = this.GetSkeleton("bt_auto_merge");
      if (Data.user.auto_com_time - Utils.getServerTime() > 0) {
        if (skAutoMerge) skAutoMerge.setAnimation(0, "on", true);
        this.SetText(
          "auto_time",
          Utils.getTimeStrByS(
            (Data.user.auto_com_time - Utils.getServerTime()) / 1000,
          ),
        );
      } else {
        if (skAutoMerge) skAutoMerge.setAnimation(0, "off", true);
        this.SetText("auto_time", "自动合成");
      }

      this.SetText(
        "lbl_drop_plant",
        Utils.getTimeStrByS(
          (Data.user.drop_plant_time - Utils.getServerTime()) / 1000,
        ),
      );

      const txAngry = this.GetGameObject("tx_angry");
      const fxBtAngry = this.GetGameObject("fx_bt_angry");
      if (txAngry) txAngry.active = !att_x2_time?.active;
      if (fxBtAngry) fxBtAngry.active = !txAngry?.active;

      const skDoubleCoin = this.GetSkeleton("btn_double_coin");
      if (skDoubleCoin) {
        skDoubleCoin.setAnimation(
          0,
          Data.user.double_income_time - Utils.getServerTime() > 0
            ? "on"
            : "off",
          true,
        );
      }

      const fastGenSprite = this.GetSprite("bt_fast_gen_process_item");
      if (fastGenSprite) {
        if (Data.user.drop_plant_time - Utils.getServerTime() < 0) {
          fastGenSprite.fillRange = 0;
        } else {
          fastGenSprite.fillRange =
            (Data.user.drop_plant_time - Utils.getServerTime()) /
            1000 /
            60 /
            max_drop_plant;
        }
      }
    }, 1);

    const btnDelete = this.GetGameObject("btn_delete");
    if (btnDelete) {
      const uiOpacity = btnDelete.getComponent(UIOpacity);
      if (uiOpacity) uiOpacity.opacity = 0;
    }
    const guild0 = this.GetGameObject("guild_0");
    if (guild0) guild0.active = Data.user.guideIndex == 0;
  }
  @property(Prefab)
  pre_soldier: Prefab | null = null;

  async initView() {
    const node_com = this.GetGameObject("node_com");
    if (!node_com) return;
    const slotsNode = this.GetGameObject("slots");

    var index = 0;
    for (var i = 0; i < 12; ++i) {
      var node: Node = instantiate(this.pre_soldier);
      node.setParent(node_com);
      if (slotsNode && slotsNode.children[i]) {
        node.setPosition(this.getSlotLocalPosition(slotsNode.children[i]));
      }
      node.name = "itme" + index;
      var plant: SoldierItem = node.getComponent(SoldierItem);
      plant.index = index;
      this.items.push(plant);
      ++index;
    }
    this.syncItemsToSlots();

    var node_drag = instantiate(this.pre_soldier);
    node_drag.setParent(node_com.parent);
    node_drag.name = "item_drag";
    node_drag.setPosition(-1000, 0, 0);

    this.item_drag = this.GetGameObject("item_drag").getComponent(SoldierItem);
    this.item_drag.node.active = false;
    this.item_drag.bDrag = true;

    this.initComposeItems();

    node_com.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
      this.bPauseAutoCom = true;
      // 如果在自动合成中，取消当前合成
      if (this.item_drag.node.active && this.item_drag.datacopy) {
        tween(this.item_drag.node).stop();
        this.item_drag.linkItem.setItemData(this.item_drag.datacopy);
        this.item_drag.node.active = false;
        this.autocomindexs[0] = -1;
        this.autocomindexs[1] = -1;
        this.item_drag.linkItem = null;
      }

      this.item_drag.datacopy = null;
      const uiLoc = e.getUILocation();

      const nodeComUIT = node_com.getComponent(UITransform);
      const localPos = nodeComUIT
        ? nodeComUIT.convertToNodeSpaceAR(new Vec3(uiLoc.x, uiLoc.y, 0))
        : new Vec3(uiLoc.x, uiLoc.y, 0);
      const pos2d = new Vec2(localPos.x, localPos.y);
      var item = this.getItemByPos(pos2d);
      if (item && item.droptype != 0) {
        item.droptype = 0;
        item.updateItem();
      }

      if (item && item.datacopy && item.droptype == 0) {
        this.touchPos = pos2d;
        this.bChoosed = true;
        this.setdragitempos(item.node.position);
        this.item_drag.index = item.index;
        this.item_drag.setItemData(item.datacopy);
        this.item_drag.linkItem = item;
        this.showmergetips(item.datacopy.lv);
      } else {
        this.item_drag.node.active = false;
        this.autocomindexs[0] = -1;
        this.autocomindexs[1] = -1;
      }
    });

    node_com.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
      const uiLoc = e.getUILocation();
      const nodeComUIT = node_com.getComponent(UITransform);
      const localPos = nodeComUIT
        ? nodeComUIT.convertToNodeSpaceAR(new Vec3(uiLoc.x, uiLoc.y, 0))
        : new Vec3(uiLoc.x, uiLoc.y, 0);
      const pos2d = new Vec2(localPos.x, localPos.y);

      if (this.bChoosed && pos2d.subtract(this.touchPos).length() > 15) {
        if (this.item_drag.datacopy == null) return;
        const btnDelete = this.GetGameObject("btn_delete");
        if (btnDelete) {
          const uiOp = btnDelete.getComponent(UIOpacity);
          if (uiOp) uiOp.opacity = 255;
        }

        this.item_drag.node.active = true;
        if (this.item_drag.linkItem) this.item_drag.linkItem.setItemData(null);
        this.setdragitempos(new Vec3(localPos.x, localPos.y, 0));

        if (btnDelete && btnDelete.parent) {
          const btnDeleteUIT = btnDelete.parent.getComponent(UITransform);
          const btnDeleteWorld = new Vec3();
          if (btnDeleteUIT)
            btnDeleteUIT.convertToWorldSpaceAR(
              btnDelete.position,
              btnDeleteWorld,
            );
          const dist = Math.sqrt(
            Math.pow(uiLoc.x - btnDeleteWorld.x, 2) +
              Math.pow(uiLoc.y - btnDeleteWorld.y, 2),
          );
          btnDelete.setScale(
            dist < 100 ? 0.55 : 0.5,
            dist < 100 ? 0.55 : 0.5,
            1,
          );
        }
      }
    });

    node_com.on(Node.EventType.TOUCH_END, this.docomp, this);
    node_com.on(Node.EventType.TOUCH_CANCEL, this.docomp, this);
  }
  bChoosed: boolean = false;
  touchPos: Vec2 = Vec2.ZERO;
  tryAutocom() {
    if (this.bPauseAutoCom || this.bInAutoCom) return;
    if (Utils.getServerTime() < Data.user.auto_com_time && !this.bInAutoCom) {
      this.initComposeItems();
      for (let i = 0; i < this.items.length; ++i) {
        if (!this.items[i] || !this.items[i].datacopy) continue;
        for (let j = i + 1; j < this.items.length; ++j) {
          if (!this.items[j] || !this.items[j].datacopy) continue;
          if (this.bInAutoCom) return;
          if (
            this.items[i].datacopy.lv == this.items[j].datacopy.lv &&
            this.items[i].droptype == 0 &&
            this.items[j].droptype == 0 &&
            this.items[i].datacopy.lv < MAX_PLANT
          ) {
            this.autocomindexs[0] = this.items[i].index;
            this.autocomindexs[1] = this.items[j].index;

            this.item_drag.linkItem = this.items[j];
            this.item_drag.index = this.items[j].index;
            this.item_drag.setItemData(this.items[j].datacopy);
            this.item_drag.node.active = true;
            this.items[j].setItemData(null);
            this.item_drag.node.setPosition(
              this.items[j].node.position.clone(),
            );
            this.setdragitempos(this.items[j].node.position);

            const nodeCom = this.GetGameObject("node_com");
            const itemDragNode = this.GetGameObject("item_drag");
            if (nodeCom && itemDragNode && itemDragNode.parent) {
              const uitCom = nodeCom.getComponent(UITransform);
              const uitDrag = itemDragNode.parent.getComponent(UITransform);
              if (uitCom && uitDrag) {
                const worldPos = new Vec3();
                uitCom.convertToWorldSpaceAR(
                  this.items[i].node.position,
                  worldPos,
                );
                const targetpos = new Vec3();
                uitDrag.convertToNodeSpaceAR(worldPos, targetpos);

                this.bInAutoCom = true;
                tween(this.item_drag.node).stop();
                const capturedItem = this.items[i];
                tween(this.item_drag.node)
                  .to(0.13, { position: targetpos })
                  .call(() => {
                    this.comani(capturedItem);
                    this.bInAutoCom = false;
                  })
                  .start();
              }
            }
            return;
          }
        }
      }
    }
  }
  private touchendtime = 0;
  docomp(e: EventTouch | null) {
    this.touchendtime = Utils.getServerTime();
    this.hidemergetips();

    const btnDelete = this.GetGameObject("btn_delete");
    if (btnDelete) {
      tween(btnDelete).stop();
      const uiOp = btnDelete.getComponent(UIOpacity);
      if (uiOp) tween(uiOp).delay(2).to(1, { opacity: 0 }).start();
    }

    tween(this.node)
      .delay(1)
      .call(() => {
        this.bPauseAutoCom = false;
        this.bInAutoCom = false;
        console.log("恢复自动合成");
      })
      .start();

    this.bChoosed = false;
    const touchUILoc = e ? e.getUILocation() : null;
    const touchPos2d = touchUILoc
      ? new Vec2(touchUILoc.x, touchUILoc.y)
      : Vec2.ZERO;

    if (this.item_drag && this.item_drag.node.active) {
      if (!this.item_drag.datacopy) return;

      // 删除检测
      if (btnDelete && btnDelete.parent) {
        const btnDeleteUIT = btnDelete.parent.getComponent(UITransform);
        const btnDeleteWorld = new Vec3();
        if (btnDeleteUIT)
          btnDeleteUIT.convertToWorldSpaceAR(
            btnDelete.position,
            btnDeleteWorld,
          );
        const dist = Math.sqrt(
          Math.pow(touchPos2d.x - btnDeleteWorld.x, 2) +
            Math.pow(touchPos2d.y - btnDeleteWorld.y, 2),
        );
        if (dist < 100) {
          this.item_drag.node.active = false;
          this.autocomindexs[0] = -1;
          this.autocomindexs[1] = -1;
          btnDelete.setScale(0.5, 0.5, 1);

          var tmp: number = 0;
          for (var i = 0; i < this.items.length; ++i) {
            if (this.items[i].datacopy) tmp++;
          }
          if (tmp <= 2) {
            MsgHints.show("魔菇太少，暂时不能回收");
            if (this.item_drag.linkItem)
              this.item_drag.linkItem.setItemData(this.item_drag.datacopy);
            this.item_drag.linkItem = null;
            this.item_drag.node.active = false;
            return;
          }
          if (this.item_drag.datacopy.lv >= Data.user.GetMaxLv()) {
            MsgHints.show("不能回收最高等级的魔菇");
            if (this.item_drag.linkItem)
              this.item_drag.linkItem.setItemData(this.item_drag.datacopy);
            this.item_drag.linkItem = null;
            this.item_drag.node.active = false;
            return;
          }
          Data.user.DropPlant(this.item_drag.datacopy.index);
          if (this.item_drag.linkItem)
            this.item_drag.linkItem.setItemData(null);
          this.item_drag.linkItem = null;
        }
      }

      // 合成 移动 交换
      const nodeCom = this.GetGameObject("node_com");
      if (!nodeCom) return;
      const uiTransformCom = nodeCom.getComponent(UITransform);
      const localPos3d = uiTransformCom
        ? uiTransformCom.convertToNodeSpaceAR(
            new Vec3(touchPos2d.x, touchPos2d.y, 0),
          )
        : new Vec3(touchPos2d.x, touchPos2d.y, 0);
      const localPos2d = new Vec2(localPos3d.x, localPos3d.y);
      var item: SoldierItem = this.getItemByPos(localPos2d);

      if (
        item == null ||
        Data.user.slots[item.index] == 0 ||
        item == this.item_drag.linkItem ||
        (item && item.droptype != 0)
      ) {
        // 取消
        if (this.item_drag.linkItem)
          this.item_drag.linkItem.setItemData(this.item_drag.datacopy);
        this.item_drag.linkItem = null;
        tween(this.item_drag.node).stop();
        this.item_drag.node.active = false;
        this.autocomindexs[0] = -1;
        this.autocomindexs[1] = -1;
        return;
      }

      if (!item.datacopy) {
        this.item_drag.node.active = false;
        this.autocomindexs[0] = -1;
        this.autocomindexs[1] = -1;
        // 移动
        Data.user.CompMove(this.item_drag.linkItem.index, item.index);
        item.setItemData(this.item_drag.datacopy);
        if (this.item_drag.linkItem) this.item_drag.linkItem.setItemData(null);
        this.item_drag.linkItem = null;
        return;
      }

      if (
        item.datacopy.open == this.item_drag.datacopy.open &&
        item.datacopy.lv == this.item_drag.datacopy.lv &&
        item.datacopy.index != this.item_drag.datacopy.index &&
        item.droptype == 0 &&
        item.datacopy.lv < MAX_PLANT
      ) {
        this.comani(item);
      } else {
        this.item_drag.node.active = false;
        this.autocomindexs[0] = -1;
        this.autocomindexs[1] = -1;
        // 交换
        Data.user.CompMove(this.item_drag.linkItem.index, item.index);
        var _tmp: PlantInfo = JSON.parse(JSON.stringify(item.datacopy));
        item.setItemData(this.item_drag.datacopy);
        if (this.item_drag.linkItem) this.item_drag.linkItem.setItemData(_tmp);
      }
    } else {
      if (!e) return;
      if (this.item_drag) this.item_drag.linkItem = null;
    }
  }
  comani(item: SoldierItem) {
    AudioMgr.Instance().playSFX("merge_success");

    let b = Data.user.ComposePlant(item.index, this.item_drag.datacopy.index);
    const guild1 = this.GetGameObject("guild_1");
    if (guild1) guild1.active = false;
    if (Data.user.guideIndex == 1) {
      Data.user.guideIndex++;
      Data.save();
    }
    if (!b) return;

    let nextGun = Data.user.getPlantInfo(item.index);
    item.droptype = 0; // 合成后可以直接操作
    item.setItemData(nextGun);
    const itemDragNode = this.GetGameObject("item_drag");
    if (itemDragNode) itemDragNode.active = false;

    this.item_drag.datacopy = null;
    this.item_drag.linkItem = null;
    this.autocomindexs = [-1, -1];

    const nodeCom = this.GetGameObject("node_com");
    if (nodeCom && itemDragNode && itemDragNode.parent) {
      const uitCom = nodeCom.getComponent(UITransform);
      const uitDrag = itemDragNode.parent.getComponent(UITransform);
      if (uitCom && uitDrag) {
        const worldPos = new Vec3();
        uitCom.convertToWorldSpaceAR(item.node.position, worldPos);
        const targetpos = new Vec3();
        uitDrag.convertToNodeSpaceAR(worldPos, targetpos);
        this.playSkAni(
          "spine/other/effect_hecheng",
          "effect",
          itemDragNode.parent,
          targetpos.clone().add(new Vec3(0, 20, 0)),
          1,
        );
      }
    }
  }
  updateBuyButton() {
    let lv = Data.user.GetMaxLv() - 3;
    if (lv < 1) lv = 1;
    this.SetText("lbl_buy_cost", Utils.formatNumber(Data.user.BuyPrice(lv)));
    this.SetSprite("icon_buy", "texture/plants/" + (lv - 1));
  }
  public tryBuyPlant(lv: number, buytype: number): boolean {
    // 0 coin 1 gem 2 ad 3普通掉落 4小精灵掉落
    var item: SoldierItem = null;
    for (var i = 0; i < 12; ++i) {
      if (Data.user.slots[i] == 0) continue;
      if (
        !this.items[i].datacopy &&
        this.autocomindexs[0] != i &&
        this.autocomindexs[1] != i
      ) {
        item = this.items[i];
        break;
      }
    }
    if (!lv) {
      lv = Data.user.GetMaxLv() - 3;
      if (lv < 1) lv = 1;
    }

    if (item) {
      if (buytype == 0) {
        let cost = Data.user.BuyPrice(lv);
        if (cost > Data.user.coin) {
          MsgHints.show("金币不足");
          return false;
        }
        Data.user.coin -= cost;
      } else if (buytype == 1) {
        let gem = Math.min(5, Number(DB_plant[lv - 1][6]));
        if (gem > Data.user.gem) {
          MsgHints.show("钻石不足");
          return false;
        }
        Data.user.gem -= gem;
      }
      if (buytype >= 3) {
        console.log("花盆掉落");
      }

      AudioMgr.Instance().playSFX("flower_pot_land");
      this.docomp(null);
      item.setItemData(
        Data.user.BuyPlant(item.index, lv) as PlantInfo,
        buytype,
      );
      Data.save();
      this.updateBuyButton();
      return true;
    } else {
      if (buytype <= 2) {
        MsgHints.show("位置不够啦！");
        const btnDelete = this.GetGameObject("btn_delete");
        if (btnDelete) {
          tween(btnDelete).stop();
          const uiOp = btnDelete.getComponent(UIOpacity);
          if (uiOp) {
            uiOp.opacity = 255;
            tween(uiOp).delay(2).to(1, { opacity: 0 }).start();
          }
        }
      }
      return false;
    }
  }
  private mergetip() {
    this.touchendtime = Utils.getServerTime();
    if (this.bPauseAutoCom || this.bInAutoCom) return;
    if (!this.bInAutoCom) {
      for (let i = 0; i < this.items.length; ++i) {
        if (!this.items[i] || !this.items[i].datacopy) continue;
        for (let j = i + 1; j < this.items.length; ++j) {
          if (!this.items[j] || !this.items[j].datacopy) continue;
          if (this.bInAutoCom) return;
          if (
            this.items[i].datacopy.lv == this.items[j].datacopy.lv &&
            this.items[i].droptype == 0 &&
            this.items[j].droptype == 0 &&
            this.items[i].datacopy.lv < MAX_PLANT
          ) {
            let index1 = this.items[i].index;
            let index2 = this.items[j].index;

            const guild1 = this.GetGameObject("guild_1");
            const slotsNode = this.GetGameObject("slots");
            if (guild1 && slotsNode) {
              guild1.active = true;
              guild1.setSiblingIndex(999);
              tween(guild1).stop();
              const p0 = this.getSlotLocalPosition(slotsNode.children[index1]);
              const p1 = this.getSlotLocalPosition(slotsNode.children[index2]);
              guild1.setPosition(p0);
              tween(guild1)
                .to(1, { position: p1 })
                .to(0.1, { position: p0 })
                .union()
                .repeatForever()
                .start();
            }
            return;
          }
        }
      }
    }
  }
  onBtnClicked(event: any, customEventData: any) {
    var btnName = event.target.name;
    AudioMgr.Instance().playSFX("click");

    switch (btnName) {
      case "btn_setting":
        Utils.createUI("prefab/SettingUI");
        break;
      case "btn_buy":
        this.tryBuyPlant(null, 0);
        const guild0 = this.GetGameObject("guild_0");
        if (guild0) guild0.active = false;
        if (Data.user.guideIndex == 0) {
          Data.user.guideIndex++;
          Data.save();
        }
        if (Data.user.guideIndex == 1) {
          this.mergetip();
        }
        break;
      case "bt_fast_gen":
        Utils.createUI("prefab/AdLayer").then((node: Node) => {
          node.getComponent(AdLayer).setType(EADLAYER.DROP_PLANT);
        });
        break;
      case "btn_angry":
        Utils.createUI("prefab/AdLayer").then((node: Node) => {
          node.getComponent(AdLayer).setType(EADLAYER.DOUBLE_ATT);
        });
        break;
      case "btn_double_coin":
        Utils.createUI("prefab/AdLayer").then((node: Node) => {
          node.getComponent(AdLayer).setType(EADLAYER.DOUBLE_INCOME);
        });
        break;
      case "bt_auto_merge":
        Utils.createUI("prefab/AdLayer").then((node: Node) => {
          node.getComponent(AdLayer).setType(EADLAYER.AUTO_COM);
        });
        break;
      case "btn_shop":
        ShopLayer.show();
        break;
      case "btn_delete":
        const btnDelete = this.GetGameObject("btn_delete");
        if (btnDelete) {
          const uiOp = btnDelete.getComponent(UIOpacity);
          if (uiOp && uiOp.opacity == 255) MsgHints.show("拖到这里回收魔菇，换取金币");
        }
        break;
    }
  }
}
