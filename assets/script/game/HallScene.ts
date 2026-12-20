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
  Label,
  view,
  screen,
  Camera,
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
import { DB_plant, DB_slot, MAX_LEVEL, MAX_PLANT } from "./DB";
import { buildWave, waveCount } from "./Campaign";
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
  private bossMoney = 0;
  private finalGoal: Label | null = null;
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
    this.layoutSideFlowers();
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
      if (this.item_drag?.node.active && this.item_drag.datacopy) return;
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
    const index = this.enemylist.indexOf(node);
    if (index < 0) return;
    this.enemylist.splice(index, 1);
    if (bFail) this.bFail = true;
    const user = Data.user;
    const lastWave = user.wave === waveCount(user.lv);
    if (lastWave) this.bossMoney += node.getComponent(Enemy).getBossMoney();
    if (!this.createcomplete || this.enemylist.length) return;

    if (this.bFail) {
      user.wave = 1;
      if (lastWave) {
        this.openResult("prefab/LoseUI", this.bossMoney);
      } else {
        this.showImage("texture/defeat");
        this.createwave();
      }
      return;
    }
    if (lastWave) {
      if (user.lv === MAX_LEVEL && !this.fullGarden()) {
        // 战斗中合成腾出了空位，保留击杀结果，补种后直接结算。
        user.pendingFinalReward = this.bossMoney;
        Data.save();
        this.updateFinalGoal();
        return;
      }
      this.completeLevel();
      return;
    }
    user.wave++;
    AudioMgr.Instance().playSFX("win_wave");
    this.playSkAni("spine/other/shengjichenggong", "effect", this.node, new Vec3(0, 150, 0), 2);
    this.createwave();
  }

  private completeLevel() {
    const user = Data.user;
    const money = user.pendingFinalReward || this.bossMoney;
    user.pendingFinalReward = 0;
    user.wave = 1;
    if (user.lv === MAX_LEVEL) user.campaignCleared = true;
    else user.lv++;
    Data.save(true);
    tween(this.node)
      .delay(1.2)
      .call(() => this.openResult("prefab/VictoryUI", money))
      .start();
  }

  // 胜利/失败弹窗的倒计时结束或点领取之后，才开下一波。
  private openResult(path: string, coin: number) {
    Utils.createUI(path)
      .then((uiNode: Node) => {
        const ui =
          uiNode?.getComponent(VictoryUI) || uiNode?.getComponent(LoseUI);
        if (!ui) {
          this.createwave();
          return;
        }
        ui.setInfo(coin);
        ui.setOnClose(() => this.createwave());
      })
      .catch(() => this.createwave());
  }
  private createcomplete = false;
  createwave() {
    this.bFail = false;
    this.createcomplete = false;
    this.bossMoney = 0;
    const user = Data.user;
    const total = waveCount(user.lv);
    if (user.campaignCleared) {
      AudioMgr.Instance().playBGM("BGM1");
      this.refreshWaveLabels();
      this.finalGoal.node.once(Node.EventType.TOUCH_END, () => {
        user.campaignCleared = false;
        Data.save();
        this.createwave();
      });
      return;
    }
    if (user.lv === 11 && user.wave === 1 && !user.slots[8]) {
      this.GetGameObject("slots")?.children[8]?.getComponent(SlotItem)?.setIndex(9);
    }
    // 未解锁的玩家留在第四波赚金币，不清空本关进度，也不切到首领音乐。
    if (user.lv === MAX_LEVEL && user.wave === total && !this.finalUnlocked()) {
      user.wave--;
      MsgHints.show(user.GetMaxLv() < MAX_PLANT ? `先合成${MAX_PLANT}级魔菇` : "先解锁全部土地");
    }

    if (user.wave === total) {
      AudioMgr.Instance().playBGM("bgBoss");
      tween(this.node)
        .delay(0.8)
        .call(() => {
          Utils.createUI("prefab/BossCommingUI");
        })
        .start();
    } else if (user.wave === 1) {
      AudioMgr.Instance().playBGM("BGM1");
    }

    const list = buildWave(user.lv, user.wave);
    list.forEach((spawn, index) => {
      tween(this.node)
        .delay(spawn.delay)
        .call(() => {
          const e = instantiate(this.enemy_pre);
          const nodeObj = this.GetGameObject("node_obj");
          if (nodeObj) e.setParent(nodeObj);
          e.getComponent(Enemy).setSpawn(spawn);
          this.enemylist.push(e);
          if (index === list.length - 1) this.createcomplete = true;
        })
        .start();
    });

    this.refreshWaveLabels();
  }

  private refreshWaveLabels() {
    const user = Data.user;
    this.SetText("lbl_level", `第${user.lv}关`);
    this.tuneLevelLabel();
    this.layoutAllWaves(waveCount(user.lv), user.wave);
    if (user.lv !== MAX_LEVEL) return;
    this.waveRow.active = !user.campaignCleared;
    if (!this.finalGoal) {
      const title = this.GetGameObject("lbl_level");
      const hint = instantiate(title);
      hint.name = "final_goal";
      hint.setParent(title.parent);
      this.finalGoal = hint.getComponent(Label);
      this.finalGoal.fontSize = 23;
      this.finalGoal.lineHeight = 30;
    }
    this.finalGoal.node.setPosition(0, user.campaignCleared ? 0 : -46, 0);
    this.updateFinalGoal();
  }

  private finalUnlocked() {
    return Data.user.GetMaxLv() === MAX_PLANT && DB_slot.every((_, i) => Data.user.slots[i] === 1);
  }

  private plantedCount() {
    return this.items.filter(item => item.datacopy && item.droptype === 0).length;
  }

  private fullGarden() {
    return this.finalUnlocked() && this.plantedCount() === DB_slot.length;
  }

  private updateFinalGoal() {
    if (!this.finalGoal) return;
    if (Data.user.campaignCleared) {
      this.finalGoal.string = `已通关 · 点击再打第${MAX_LEVEL}关`;
      return;
    }
    const goal = Data.user.pendingFinalReward ? "种满即可通关" : `魔菇 ${Data.user.GetMaxLv()}/${MAX_PLANT}级`;
    this.finalGoal.string = `${goal} · 已种 ${this.plantedCount()}/${DB_slot.length}`;
  }
  private waveSmalls: Node[] = [];
  private waveLinks: Node[] = [];
  private waveRow: Node | null = null;
  private waveRowReady = false;
  private readonly waveRowScale = 0.7;
  private tuneLevelLabel() {
    const title = this.GetGameObject("lbl_level");
    if (!title) return;
    const label = title.getComponent(Label);
    if (label) {
      label.fontSize = 34;
      label.lineHeight = 42;
      label.outlineWidth = 2;
    }
    const transform = title.getComponent(UITransform);
    if (transform) transform.setContentSize(240, 50);
  }
  private readonly waveLinkKeep = [
    "arrow14",
    "arrow6",
    "arrow13",
    "arrow3",
    "arrow",
    "arrow9",
  ];
  private readonly waveLinkHide = [
    "arrow16",
    "arrow5",
    "arrow15",
    "arrow4",
    "arrow8",
    "arrow10",
    "arrow2",
    "arrow11",
    "arrow7",
    "arrow12",
  ];
  private ensureWaveRow() {
    if (this.waveRowReady) return;
    const root = this.GetGameObject("node_wave");
    const small = this.GetGameObject("lvl_small");
    const small2 = this.GetGameObject("lvl_small copy");
    const arrow = this.GetGameObject("fx_arrow");
    const big = this.GetGameObject("lvl_big");
    if (!root || !small || !small2 || !arrow || !big) return;

    const row = new Node("wave_row");
    row.layer = root.layer;
    row.setParent(root);
    row.setScale(this.waveRowScale, this.waveRowScale, 1);
    this.waveRow = row;
    small.setParent(row);
    small2.setParent(row);
    big.setParent(row);
    arrow.setParent(row);

    this.waveSmalls = [small, small2];
    for (let i = 0; i < 2; i++) {
      const extra = instantiate(small);
      extra.name = `lvl_wave_${i}`;
      extra.parent = row;
      this.waveSmalls.push(extra);
    }
    this.waveLinks = [arrow];
    for (let i = 0; i < 3; i++) {
      const extra = instantiate(arrow);
      extra.name = `fx_wave_link_${i}`;
      extra.parent = row;
      this.waveLinks.push(extra);
    }
    this.waveRowReady = true;
  }
  private layoutAllWaves(total: number, wave: number) {
    this.ensureWaveRow();
    const big = this.GetGameObject("lvl_big");
    if (!big || !this.waveRowReady) return;

    const count = Math.max(1, Math.min(total, this.waveSmalls.length + 1));
    const current = Math.min(Math.max(wave, 1), count);
    const spacing = 77;
    const badges: Node[] = [];
    let smallUsed = 0;
    for (let i = 1; i <= count; i++) {
      const badge = i === current ? big : this.waveSmalls[smallUsed++];
      badge.active = true;
      const passed = i < current;
      const boss = i === count;
      const label = this.badgeLabel(badge);
      if (label) {
        label.string = `${i}`;
        label.node.active = !passed && !boss;
      }
      this.syncPassedWave(badge, passed);
      this.syncBossWave(badge, boss && !passed);
      badges.push(badge);
    }
    for (let i = smallUsed; i < this.waveSmalls.length; i++) {
      this.waveSmalls[i].active = false;
    }

    const mid = (count - 1) / 2;
    for (let i = 0; i < count; i++) {
      badges[i].setPosition((i - mid) * spacing, 0, 0);
    }
    let min = Infinity;
    let max = -Infinity;
    for (const badge of badges) {
      const transform = badge.getComponent(UITransform);
      const half = transform
        ? (transform.contentSize.width * Math.abs(badge.scale.x)) / 2
        : 0;
      min = Math.min(min, badge.position.x - half);
      max = Math.max(max, badge.position.x + half);
    }
    const offset = Number.isFinite(min) ? -(min + max) / 2 : 0;
    for (const badge of badges) {
      badge.setPosition(badge.position.x + offset, 0, 0);
    }

    for (let i = 0; i < this.waveLinks.length; i++) {
      const link = this.waveLinks[i];
      if (i >= count - 1) {
        link.active = false;
        continue;
      }
      link.active = true;
      link.setScale(0.5, 0.5, 0.5);
      const gapMid = (badges[i].position.x + badges[i + 1].position.x) / 2;
      link.setPosition(gapMid + 16.775, 1.05, 0);
      link.setSiblingIndex(0);
      this.trimWaveLink(link);
    }
    const title = this.GetGameObject("lbl_level");
    for (const badge of badges) {
      badge.setSiblingIndex(badge.parent.children.length - 1);
    }
    if (title) title.setSiblingIndex(title.parent.children.length - 1);
  }
  private waveCrossFrame: SpriteFrame | null = null;
  private waveCrossLoading = false;
  private badgeLabel(badge: Node): Label | null {
    for (const child of badge.children) {
      const label = child.getComponent(Label);
      if (label) return label;
    }
    return null;
  }
  private syncPassedWave(badge: Node, passed: boolean) {
    const icon = badge.getComponent(Sprite);
    if (icon) {
      if (icon.customMaterial) icon.customMaterial = null;
      icon.grayscale = passed;
    }
    let mark = badge.getChildByName("wave_cross");
    if (!passed) {
      if (mark) mark.active = false;
      return;
    }
    if (!mark) {
      mark = new Node("wave_cross");
      mark.layer = badge.layer;
      const transform = mark.addComponent(UITransform);
      transform.setContentSize(20, 26);
      const sprite = mark.addComponent(Sprite);
      sprite.sizeMode = Sprite.SizeMode.CUSTOM;
      mark.setParent(badge);
      mark.setPosition(0, 0, 0);
      if (this.waveCrossFrame) sprite.spriteFrame = this.waveCrossFrame;
      else this.loadWaveCross();
    }
    mark.active = true;
    mark.setSiblingIndex(badge.children.length - 1);
  }
  private waveSkullFrame: SpriteFrame | null = null;
  private waveSkullLoading = false;
  private syncBossWave(badge: Node, boss: boolean) {
    let mark = badge.getChildByName("wave_skull");
    if (!boss) {
      if (mark) mark.active = false;
      return;
    }
    const width = 20;
    const height = 26;
    if (!mark) {
      mark = new Node("wave_skull");
      mark.layer = badge.layer;
      mark.addComponent(UITransform);
      const sprite = mark.addComponent(Sprite);
      sprite.sizeMode = Sprite.SizeMode.CUSTOM;
      mark.setParent(badge);
      mark.setPosition(0, 0, 0);
      if (this.waveSkullFrame) sprite.spriteFrame = this.waveSkullFrame;
      else this.loadWaveSkull();
    }
    mark.getComponent(UITransform)?.setContentSize(width, height);
    mark.active = true;
    mark.setSiblingIndex(badge.children.length - 1);
  }
  private loadWaveSkull() {
    if (this.waveSkullFrame || this.waveSkullLoading) return;
    this.waveSkullLoading = true;
    Utils.loadRes("texture/wave_boss_skull", SpriteFrame).then((frame: SpriteFrame) => {
      this.waveSkullLoading = false;
      if (!frame || !this.node?.isValid) return;
      this.waveSkullFrame = frame;
      const row = this.waveRow;
      if (!row) return;
      for (const child of row.children) {
        const sprite = child.getChildByName("wave_skull")?.getComponent(Sprite);
        if (sprite) sprite.spriteFrame = frame;
      }
    });
  }
  private loadWaveCross() {
    if (this.waveCrossFrame || this.waveCrossLoading) return;
    this.waveCrossLoading = true;
    Utils.loadRes("texture/wave_pass_cross", SpriteFrame).then((frame: SpriteFrame) => {
      this.waveCrossLoading = false;
      if (!frame || !this.node?.isValid) return;
      this.waveCrossFrame = frame;
      const row = this.waveRow;
      if (!row) return;
      for (const child of row.children) {
        const sprite = child.getChildByName("wave_cross")?.getComponent(Sprite);
        if (sprite) sprite.spriteFrame = frame;
      }
    });
  }
  private playSpineLoop(name: string, anim: string) {
    const skeleton = this.GetSkeleton(name);
    if (!skeleton || typeof skeleton.setAnimation !== "function") return;
    const entry =
      typeof skeleton.getCurrent === "function" ? skeleton.getCurrent(0) : null;
    const playing = entry && entry.animation ? entry.animation.name : "";
    if (playing === anim) return;
    skeleton.setAnimation(0, anim, true);
  }
  private trimWaveLink(link: Node) {
    const skeleton = link.getComponent("sp.Skeleton") as {
      setAttachment?: (slot: string, name: string) => void;
      setAnimation?: (track: number, name: string, loop: boolean) => void;
      getCurrent?: (track: number) => { animation?: { name?: string } } | null;
    };
    if (!skeleton || typeof skeleton.setAttachment !== "function") return;
    for (const name of this.waveLinkHide) skeleton.setAttachment(name, "");
    for (const name of this.waveLinkKeep) skeleton.setAttachment(name, "arrow");
    const entry =
      typeof skeleton.getCurrent === "function" ? skeleton.getCurrent(0) : null;
    const playing = entry && entry.animation ? entry.animation.name : "";
    if (playing !== "idle" && typeof skeleton.setAnimation === "function") {
      skeleton.setAnimation(0, "idle", true);
    }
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
  private flowerHomeX = new Map<string, number>();
  // 画布和 view 的可见宽度在预览里会停在 720，相机却按窗口比例把两边画出来。
  // 正交相机实际半宽就是 orthoHeight * aspect，花的外沿贴这个边。
  private visibleHalf(): number {
    const cam = this.GetGameObject("Main Camera")?.getComponent(Camera);
    const aspect = cam?.camera?.aspect ?? 0;
    if (cam && aspect > 0.01) return cam.orthoHeight * aspect;
    const frame = screen.windowSize;
    if (cam && frame.height > 0) return cam.orthoHeight * (frame.width / frame.height);
    return Math.max(
      this.node.getComponent(UITransform)?.contentSize.width ?? 0,
      view.getVisibleSize().width,
    ) / 2;
  }
  private layoutSideFlowers = () => {
    const half = this.visibleHalf();
    if (half <= 0) return;
    this.pinSideFlower("front_flowers_left", -1, half);
    this.pinSideFlower("front_flowers_right", 1, half);
  };
  private pinSideFlower(name: string, sign: number, half: number) {
    const node = this.GetGameObject(name);
    if (!node) return;
    if (!this.flowerHomeX.has(name)) this.flowerHomeX.set(name, node.position.x);
    const homeX = this.flowerHomeX.get(name) ?? node.position.x;
    const width = node.getComponent(UITransform)?.contentSize.width ?? 0;
    const edgeX = sign * (half - width / 2);
    const x = sign < 0 ? Math.min(homeX, edgeX) : Math.max(homeX, edgeX);
    node.setPosition(x, node.position.y, node.position.z);
  }
  onDestroy() {
    super.onDestroy();
  }
  async start() {
    this.layoutSideFlowers();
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
      if (this.finalGoal && !Data.user.campaignCleared) {
        this.updateFinalGoal();
        if (Data.user.pendingFinalReward && this.fullGarden()) this.completeLevel();
      }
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

    if (Data.user.campaignCleared) this.createwave();
    else if (!Data.user.pendingFinalReward) this.scheduleOnce(() => this.createwave(), 3);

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

      if (Data.user.auto_com_time - Utils.getServerTime() > 0) {
        this.playSpineLoop("bt_auto_merge", "on");
        this.SetText(
          "auto_time",
          Utils.getTimeStrByS(
            (Data.user.auto_com_time - Utils.getServerTime()) / 1000,
          ),
        );
      } else {
        this.playSpineLoop("bt_auto_merge", "off");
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

      this.playSpineLoop(
        "btn_double_coin",
        Data.user.double_income_time - Utils.getServerTime() > 0 ? "on" : "off",
      );
      this.playSpineLoop(
        "pot2",
        Data.user.drop_plant_time - Utils.getServerTime() > 0
          ? "active_idle"
          : "idle",
      );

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
    const now = Utils.getServerTime();
    this.playSpineLoop(
      "pot2",
      Data.user.drop_plant_time - now > 0 ? "active_idle" : "idle",
    );
    this.playSpineLoop("btn_delete", "idle");
    this.playSpineLoop("fx_bt_angry", "idle");
    this.playSpineLoop("guild_1", "tap");
    this.playSpineLoop(
      "bt_auto_merge",
      Data.user.auto_com_time - now > 0 ? "on" : "off",
    );
    this.playSpineLoop(
      "btn_double_coin",
      Data.user.double_income_time - now > 0 ? "on" : "off",
    );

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
    // 终战留给玩家手动调整，避免自动合成不断消耗刚补上的植物。
    if (Data.user.campaignCleared ||
        (Data.user.lv === MAX_LEVEL && Data.user.wave === waveCount(MAX_LEVEL))) return;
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
    if (!b) return;
    if (Data.user.guideIndex == 1) Data.user.guideIndex++;
    Data.save();
    this.updateBuyButton();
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
