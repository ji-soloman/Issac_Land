import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { CARTHAGE_SHOP, CARTHAGE_LEVEL_ERA } from '../../data/carthage_shop.js';
import { ITEM, ITEM_ORDER, ITEM_MATERIAL_TYPE, getItemPropertyLines, getItemLevel, getItemMaterialType } from '../../data/item.js';
import { ERA } from '../../data/era.js';
import { get } from '../../system/i18n.js';
import { game, TOP_BAR_H } from '../../system/function.js';
import { saveSystem } from '../../system/saveSystem.js';

const DEPTH = 1800;          // 和副本选关 / 副本商店同一层级（几个界面不会同时打开）
const BG_COLOR = 0x0d0d1a;
const THEME_COLOR = 0xb8963e;

// 米色卷轴风配色（和副本商店一致）
const PANEL_BG = 0xe9dcb8;
const PANEL_STROKE = 0x8a6a2a;
const CARD_BG = 0xf6eedb;
const CARD_STROKE = 0xc9b07a;
const TEXT_MAIN = '#3b2a10';
const TEXT_SUB = '#8a6a2a';
const TEXT_RED = '#c0392b';
const BTN_BLUE = 0x2b4878;
const BTN_BLUE_EDGE = 0x1a2d50;
const BTN_OFF = 0xa8a090;
const TAB_ON = 0xe6c77a;
const TAB_OFF = 0x2b4878;

// 资源图标：gameScene 预加载的 icon_<资源key>（culture / food / magic / mine / wealth）
const resIconKey = (res) => `icon_${res}`;

// 背景：优先用商会自己的背景图，没有就用副本的背景图
const BG_KEY = 'carthage_bg';
const BG_PATH = 'assets/background/carthage.png';
const FALLBACK_BG_KEY = 'dungeon_bg';
const FALLBACK_BG_PATH = 'assets/background/dungeon.png';
const CLOSE_KEY = 'academy_close';
const CLOSE_PATH = 'assets/ui_academy/close.png';

const MAX_QTY = 99; // 一次最多买多少个

// ─────────────────────────────────────────────
// 上架判定 / 购买逻辑（商品配置见 data/carthage_shop.js）
// 价格是资源（saveData.resource），购买时立即扣除、物品立即进仓库，不占行动、不等回合结算。
// ─────────────────────────────────────────────

/** 资源名（文化 / 食物 / 魔石 / 矿石 / 财富） */
const RES_NAME = { culture: '文化', food: '食物', magic: '魔石', mine: '矿石', wealth: '财富' };
function resName(res) {
  return RES_NAME[res] ?? get.translation?.(res) ?? res;
}

/** 当前时代的 order（原始时代 1、奴隶时代 2……） */
function eraOrder(saveData) {
  return ERA[saveData?.process?.era ?? 'primitive']?.order ?? 1;
}

/** 某商品当前时代是否上架（按物品等级，见 CARTHAGE_LEVEL_ERA；GM 不受限制） */
export function isCarthageGoodsVisible(saveData, itemId) {
  if (!CARTHAGE_SHOP[itemId] || !ITEM[itemId]) return false;
  if (saveData?.gm === true) return true;
  const level = getItemLevel(itemId) ?? 1;
  const eraKey = CARTHAGE_LEVEL_ERA[level];
  if (!eraKey) return false;
  return eraOrder(saveData) >= (ERA[eraKey]?.order ?? Infinity);
}

/** 当前上架的商品编号（按 item.js 的书写顺序） */
export function getCarthageGoodsIds(saveData) {
  return ITEM_ORDER.filter(id => isCarthageGoodsVisible(saveData, id));
}

/** 买 qty 份需要的价格 { 资源key: 数量 } */
function totalPrice(itemId, qty) {
  const out = {};
  for (const [res, n] of Object.entries(CARTHAGE_SHOP[itemId]?.price ?? {})) {
    if (n > 0) out[res] = n * qty;
  }
  return out;
}

/** 价格文字，如「财富×10」 */
function priceText(price) {
  const parts = Object.entries(price).filter(([, n]) => n > 0).map(([res, n]) => `${resName(res)}×${n}`);
  return parts.length > 0 ? parts.join('、') : '免费';
}

function resOwned(saveData, res) {
  return Math.floor(Number(saveData?.resource?.[res]) || 0);
}

/** 当前资源最多能买几份（不超过 MAX_QTY） */
export function getCarthageMaxAffordable(saveData, itemId) {
  const price = CARTHAGE_SHOP[itemId]?.price ?? {};
  let max = MAX_QTY;
  for (const [res, n] of Object.entries(price)) {
    if (n > 0) max = Math.min(max, Math.floor(resOwned(saveData, res) / n));
  }
  return Math.max(0, max);
}

/**
 * 购买 qty 份：扣资源、物品加进仓库（不负责存档，由调用方 save）。
 * @returns {{ ok: boolean, reason?: string, text?: string }}
 */
export function buyCarthageGoods(saveData, itemId, qty = 1) {
  qty = Math.floor(Number(qty) || 0);
  if (qty <= 0) return { ok: false, reason: '数量不正确' };
  if (!isCarthageGoodsVisible(saveData, itemId)) return { ok: false, reason: '该商品尚未上架' };
  const price = totalPrice(itemId, qty);
  for (const [res, n] of Object.entries(price)) {
    if (resOwned(saveData, res) < n) return { ok: false, reason: `${resName(res)}不足` };
  }

  saveData.resource ??= {};
  for (const [res, n] of Object.entries(price)) {
    saveData.resource[res] = (Number(saveData.resource[res]) || 0) - n;
  }
  if (!saveData.item || typeof saveData.item !== 'object') saveData.item = {};
  const count = (CARTHAGE_SHOP[itemId]?.count ?? 1) * qty;
  saveData.item[itemId] = (Number(saveData.item[itemId]) || 0) + count;

  return { ok: true, text: `购买成功：获得${ITEM[itemId]?.name ?? `物品${itemId}`}×${count}` };
}

/**
 * CarthageShopView —— 迦太基商会
 *
 * 从军事界面的「迦太基商会」卡片进入，覆盖在军事界面上，关闭后回到军事界面。
 * 界面和副本商店一致（米色卷轴风）：右上角显示当前财富；分类页签按材料大类（全部 / 动物类 / 农作物类 / 矿物类 / 晶石类）；
 * 商品卡片显示图标、名称、等级、价格和【购买】按钮。点【购买】弹出确认框，可以选数量（−10 / −1 / +1 / +10 / 最大），
 * 确认后立即扣财富、物品立即进仓库。
 */
export class CarthageShopView {
  /**
   * @param {object} [opts]
   * @param {Function} [opts.onClose] - 关闭后的回调
   */
  constructor(scene, saveData, opts = {}) {
    this.scene = scene;
    this.saveData = saveData;
    this.onClose = opts?.onClose ?? null;
    this.ids = getCarthageGoodsIds(saveData);
    this.scroll = 0;
    this.tab = 'all';
    this._destroyed = false;
    this._loadAndBuild();
  }

  _itemKey(itemId) {
    return `item_${itemId}`;
  }

  /** 页签列表：「全部」+ 当前有商品的材料大类（按 ITEM_MATERIAL_TYPE 的书写顺序） */
  _getTabs() {
    const used = new Set(this.ids.map(id => getItemMaterialType(id)).filter(Boolean));
    const cats = Object.entries(ITEM_MATERIAL_TYPE)
      .filter(([key]) => used.has(key))
      .map(([key, def]) => ({ key, name: def.name }));
    return [{ key: 'all', name: '全部' }, ...cats];
  }

  _visibleIds() {
    if (this.tab === 'all') return this.ids;
    return this.ids.filter(id => getItemMaterialType(id) === this.tab);
  }

  /** 资源里用到的价格种类（右上角显示持有量用），默认只有财富 */
  _priceResources() {
    const set = new Set();
    for (const id of this.ids) Object.keys(CARTHAGE_SHOP[id]?.price ?? {}).forEach(r => set.add(r));
    if (set.size === 0) set.add('wealth');
    return [...set];
  }

  _loadAndBuild() {
    const keysToLoad = [];
    const pathMap = {};
    const need = (key, path) => {
      if (!key || !path || pathMap[key] || this.scene.textures.exists(key)) return;
      keysToLoad.push(key);
      pathMap[key] = path;
    };
    need(BG_KEY, BG_PATH);
    need(FALLBACK_BG_KEY, FALLBACK_BG_PATH);
    need(CLOSE_KEY, CLOSE_PATH);
    this.ids.forEach(id => need(this._itemKey(id), ITEM[id]?.image));

    if (keysToLoad.length === 0) { this._build(); return; }

    let loaded = 0;
    const onDone = () => {
      loaded++;
      if (loaded >= keysToLoad.length) {
        this.scene.load.off('filecomplete', onDone);
        this.scene.load.off('loaderror', onDone);
        if (!this._destroyed) this._build();
      }
    };
    this.scene.load.on('filecomplete', onDone);
    this.scene.load.on('loaderror', onDone); // 素材缺失也继续，用文字兜底
    keysToLoad.forEach(k => this.scene.load.image(k, pathMap[k]));
    this.scene.load.start();
  }

  _build() {
    const { width, height } = this.scene.scale;

    this.overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.85)
      .setDepth(DEPTH).setInteractive();
    this.root = this.scene.add.container(0, 0).setDepth(DEPTH + 1);

    this.root.add(this.scene.add.rectangle(width / 2, height / 2, width, height, BG_COLOR, 1));
    const bgKey = this.scene.textures.exists(BG_KEY) ? BG_KEY
      : (this.scene.textures.exists(FALLBACK_BG_KEY) ? FALLBACK_BG_KEY : null);
    if (bgKey) {
      const bgImg = this.scene.add.image(width / 2, height / 2, bgKey).setOrigin(0.5);
      bgImg.setScale(Math.max(width / bgImg.width, height / bgImg.height));
      this.root.add(bgImg);
      this.root.add(this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.45));
    }

    this.root.add(this.scene.add.text(40, 42 + TOP_BAR_H, '迦太基商会', {
      fontSize: '30px', color: '#ffcc00', fontStyle: 'bold', fontFamily: 'serif',
      stroke: '#3a2000', strokeThickness: 4, padding: { top: 6 },
    }).setOrigin(0, 0.5));

    const closeW = this._buildCloseButton(width);

    this.currencyContainer = this.scene.add.container(0, 0);
    this.root.add(this.currencyContainer);
    this._currencyRight = width - closeW - 24;
    this._renderCurrency();

    const tabH = 44;
    const top = 96 + TOP_BAR_H + tabH, bottom = height - 30, marginX = 60;
    this._area = { x: marginX, y: top, w: width - marginX * 2, h: bottom - top };
    this.root.add(this.scene.add.rectangle(this._area.x, this._area.y, this._area.w, this._area.h, PANEL_BG, 0.97)
      .setOrigin(0, 0).setStrokeStyle(3, PANEL_STROKE, 1));

    this.tabContainer = this.scene.add.container(0, 0);
    this.root.add(this.tabContainer);
    this._tabGeom = { x: marginX + 16, y: top - tabH, h: tabH };
    this._renderTabs();

    this.dynContainer = this.scene.add.container(0, 0);
    this.root.add(this.dynContainer);
    this._renderGoods();

    this._wheelHandler = (pointer, objs, dx, dy) => this._onWheel(pointer, dy);
    this.scene.input.on('wheel', this._wheelHandler);
  }

  _buildCloseButton(width) {
    if (this.scene.textures.exists(CLOSE_KEY)) {
      const closeBtn = this.scene.add.image(width, TOP_BAR_H, CLOSE_KEY).setOrigin(1, 0);
      closeBtn.setScale(60 / closeBtn.height);
      closeBtn.setInteractive({ useHandCursor: true });
      closeBtn.on('pointerover', () => closeBtn.setAlpha(0.85));
      closeBtn.on('pointerout', () => closeBtn.setAlpha(1));
      closeBtn.on('pointerdown', () => this.close());
      this.root.add(closeBtn);
      return closeBtn.displayWidth;
    }
    const closeBtn = this.scene.add.text(width - 50, 40 + TOP_BAR_H, '退出', {
      fontSize: '20px', backgroundColor: '#cc0000', color: '#ffffff', padding: { x: 10, y: 5, top: 4 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.close());
    this.root.add(closeBtn);
    return 100;
  }

  /** 右上角：当前持有的价格资源（一般就是财富），图标 + 「财富 ×N」，右对齐 */
  _renderCurrency() {
    const c = this.currencyContainer;
    c.removeAll(true);
    let right = this._currencyRight;
    const y = 42 + TOP_BAR_H;
    for (const res of this._priceResources().reverse()) {
      const txt = this.scene.add.text(right, y, `${resName(res)} ×${resOwned(this.saveData, res)}`, {
        fontSize: '20px', color: '#f0e6cc', fontStyle: 'bold', padding: { top: 4 },
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(1, 0.5);
      c.add(txt);
      let used = txt.width;
      if (this.scene.textures.exists(resIconKey(res))) {
        const icon = game.addFittedImage(this.scene, right - txt.width - 20, y, resIconKey(res), 30, 30);
        if (icon) { c.add(icon); used += 40; }
      }
      right -= used + 24;
    }
  }

  _renderTabs() {
    const c = this.tabContainer;
    c.removeAll(true);
    const { x, y, h } = this._tabGeom;
    const tabW = 140, gap = 4;
    this._getTabs().forEach((tab, i) => {
      const tx = x + i * (tabW + gap);
      const on = tab.key === this.tab;
      const bg = this.scene.add.rectangle(tx, y + 4, tabW, h - 4, on ? TAB_ON : TAB_OFF, 1).setOrigin(0, 0)
        .setStrokeStyle(2, on ? PANEL_STROKE : BTN_BLUE_EDGE, 1);
      const txt = this.scene.add.text(tx + tabW / 2, y + 4 + (h - 4) / 2, tab.name, {
        fontSize: '18px', color: on ? TEXT_MAIN : '#f0e6cc', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      c.add([bg, txt]);
      if (on) return;
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => bg.setFillStyle(0x3a5c94, 1));
      bg.on('pointerout', () => bg.setFillStyle(TAB_OFF, 1));
      bg.on('pointerdown', () => {
        this.tab = tab.key;
        this.scroll = 0;
        this._renderTabs();
        this._renderGoods();
      });
    });
  }

  _renderGoods() {
    this._hideTip();
    this._clearMask();
    this.dynContainer.removeAll(true);
    this.thumb = null;

    const { x, y, w, h } = this._area;
    const c = this.dynContainer;

    const ids = this._visibleIds();
    if (ids.length === 0) {
      c.add(this.scene.add.text(x + w / 2, y + h / 2, '商会暂无商品', {
        fontSize: '22px', color: TEXT_SUB, padding: { top: 6 },
      }).setOrigin(0.5));
      this._maxScroll = 0;
      return;
    }

    const pad = 16, barW = 8, barGap = 8;
    const cardW = 200, cardH = 256, gap = 20;
    const viewX = x + pad, viewY = y + pad;
    const viewW = w - pad * 2 - barW - barGap;
    const viewH = h - pad * 2;
    const cols = Math.max(1, Math.floor((viewW + gap) / (cardW + gap)));
    const gridW = cols * cardW + (cols - 1) * gap;
    const gridLeft = viewX + (viewW - gridW) / 2;
    const rows = Math.ceil(ids.length / cols);
    const contentH = rows * cardH + (rows - 1) * gap;

    this._view = { x: viewX, y: viewY, w: viewW, h: viewH };
    this._maxScroll = Math.max(0, contentH - viewH);
    this.scroll = Math.min(Math.max(0, this.scroll), this._maxScroll);

    this.maskGfx = this.scene.make.graphics({ x: 0, y: 0, add: false });
    this.maskGfx.fillStyle(0xffffff, 1);
    this.maskGfx.fillRect(viewX, viewY, viewW, viewH);
    this.mask = this.maskGfx.createGeometryMask();

    this.goodsContainer = this.scene.add.container(0, 0);
    this.goodsContainer.setMask(this.mask);
    c.add(this.goodsContainer);

    ids.forEach((id, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      this._createCard(id, gridLeft + col * (cardW + gap), viewY + row * (cardH + gap), cardW, cardH);
    });

    if (this._maxScroll > 0) {
      const trackX = x + w - pad - barW;
      c.add(this.scene.add.rectangle(trackX, viewY, barW, viewH, 0x000000, 0.15).setOrigin(0, 0)
        .setStrokeStyle(1, PANEL_STROKE, 0.8));
      const thumbH = Math.max(32, viewH * viewH / contentH);
      this._thumbH = thumbH;
      this.thumb = this.scene.add.rectangle(trackX, viewY, barW, thumbH, PANEL_STROKE, 1).setOrigin(0, 0)
        .setInteractive({ useHandCursor: true, draggable: true });
      this.thumb.on('pointerover', () => this.thumb.setFillStyle(THEME_COLOR, 1));
      this.thumb.on('pointerout', () => this.thumb.setFillStyle(PANEL_STROKE, 1));
      this.thumb.on('drag', (pointer, dragX, dragY) => {
        const range = viewH - thumbH;
        const ratio = range > 0 ? Math.min(1, Math.max(0, (dragY - viewY) / range)) : 0;
        this._setScroll(ratio * this._maxScroll);
      });
      c.add(this.thumb);
      if (this.scene.input.setDraggable) this.scene.input.setDraggable(this.thumb);
    }

    this._setScroll(this.scroll);
  }

  _inView(pointer) {
    const v = this._view;
    return !!v && pointer.x >= v.x && pointer.x <= v.x + v.w && pointer.y >= v.y && pointer.y <= v.y + v.h;
  }

  /** 商品卡片：图标 / 名称 / 等级 / 单价 / 购买按钮 */
  _createCard(id, x, y, w, h) {
    const c = this.goodsContainer;
    const cx = x + w / 2;
    const def = ITEM[id];
    const canBuy = getCarthageMaxAffordable(this.saveData, id) > 0;

    c.add(this.scene.add.rectangle(x, y, w, h, CARD_BG, 1).setOrigin(0, 0).setStrokeStyle(2, CARD_STROKE, 1));

    const boxSize = 96;
    const boxY = y + 16;
    c.add(this.scene.add.rectangle(cx, boxY + boxSize / 2, boxSize, boxSize, 0x2a2418, 0.9)
      .setStrokeStyle(2, 0x8a6a2a, 1));
    const key = this._itemKey(id);
    const name = def?.name ?? `物品${id}`;
    if (this.scene.textures.exists(key)) {
      const img = game.addFittedImage(this.scene, cx, boxY + boxSize / 2, key, boxSize - 10, boxSize - 10);
      if (img) c.add(img);
    } else {
      c.add(this.scene.add.text(cx, boxY + boxSize / 2, name, {
        fontSize: '13px', color: '#c8b88a', align: 'center', padding: { top: 4 },
        wordWrap: { width: boxSize - 8, useAdvancedWrap: true },
      }).setOrigin(0.5));
    }
    const level = getItemLevel(id);
    if (level != null) {
      c.add(this.scene.add.text(cx + boxSize / 2 - 4, boxY + boxSize - 2, `Lv${level}`, {
        fontSize: '14px', color: '#ffffff', fontStyle: 'bold', padding: { top: 2 },
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(1, 1));
    }

    // 图标悬浮浮窗
    const hit = this.scene.add.rectangle(cx, boxY + boxSize / 2, boxSize, boxSize, 0, 0)
      .setInteractive({ useHandCursor: false });
    hit.on('pointerover', (ptr) => { if (this._inView(ptr)) this._showTip(id, ptr); });
    hit.on('pointermove', (ptr) => this._moveTip(ptr));
    hit.on('pointerout', () => this._hideTip());
    c.add(hit);

    let ty = boxY + boxSize + 18;
    c.add(this.scene.add.text(cx, ty, name, {
      fontSize: '17px', color: TEXT_MAIN, fontStyle: 'bold', padding: { top: 4 },
      align: 'center', wordWrap: { width: w - 16, useAdvancedWrap: true },
    }).setOrigin(0.5));
    ty += 32;

    this._renderPrice(c, totalPrice(id, 1), cx, ty, w - 16);

    this._renderBuyButton(c, id, cx, y + h - 30, canBuy);
  }

  /** 价格行：「资源图标×n」，不够的标红；没有图标时用资源名代替 */
  _renderPrice(c, price, cx, cy, maxW) {
    const row = this.scene.add.container(0, cy);
    let tx = 0;
    for (const [res, n] of Object.entries(price)) {
      const enough = resOwned(this.saveData, res) >= n;
      if (this.scene.textures.exists(resIconKey(res))) {
        const icon = game.addFittedImage(this.scene, tx + 11, 0, resIconKey(res), 22, 22);
        if (icon) row.add(icon);
        tx += 25;
      } else {
        const nameTxt = this.scene.add.text(tx, 0, resName(res), {
          fontSize: '13px', color: enough ? TEXT_SUB : TEXT_RED, padding: { top: 4 },
        }).setOrigin(0, 0.5);
        row.add(nameTxt);
        tx += nameTxt.width + 2;
      }
      const numTxt = this.scene.add.text(tx, 0, `×${n}`, {
        fontSize: '16px', color: enough ? TEXT_MAIN : TEXT_RED, fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0, 0.5);
      row.add(numTxt);
      tx += numTxt.width + 12;
    }
    const totalW = Math.max(0, tx - 12);
    row.x = cx - Math.min(totalW, maxW) / 2;
    if (totalW > maxW) row.setScale(maxW / totalW);
    c.add(row);
  }

  _renderBuyButton(c, id, cx, cy, enabled) {
    const BW = 120, BH = 36;
    if (!enabled) {
      c.add(this.scene.add.rectangle(cx, cy, BW, BH, BTN_OFF, 1).setStrokeStyle(2, 0x8a826e, 1));
      c.add(this.scene.add.text(cx, cy, '购买', {
        fontSize: '17px', color: '#eeeeee', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5));
      return;
    }
    const btn = this.scene.add.rectangle(cx, cy, BW, BH, BTN_BLUE, 1).setStrokeStyle(2, BTN_BLUE_EDGE, 1);
    btn.setInteractive({ useHandCursor: true });
    const txt = this.scene.add.text(cx, cy, '购买', {
      fontSize: '17px', color: '#ffffff', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    btn.on('pointerover', () => btn.setAlpha(0.8));
    btn.on('pointerout', () => btn.setAlpha(1));
    btn.on('pointerdown', (p) => { if (this._inView(p)) btn.setAlpha(0.6); });
    btn.on('pointerup', (p) => {
      btn.setAlpha(1);
      if (!this._inView(p)) return;
      this._showConfirm(id);
    });
    c.add([btn, txt]);
  }

  /** 购买确认：选数量（−10 / −1 / +1 / +10 / 最大），显示总价，确认后立即扣资源、发物品 */
  _showConfirm(id) {
    this._closeConfirm();
    this._hideTip();
    const { width, height } = this.scene.scale;
    const name = ITEM[id]?.name ?? `物品${id}`;
    const maxQty = Math.max(1, getCarthageMaxAffordable(this.saveData, id));
    let qty = 1;

    const overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.5)
      .setDepth(DEPTH + 60).setInteractive();
    const modal = this.scene.add.container(width / 2, height / 2).setDepth(DEPTH + 61);
    const W = 440, H = 250;
    modal.add(this.scene.add.rectangle(0, 0, W, H, PANEL_BG, 1).setStrokeStyle(3, PANEL_STROKE, 1));
    modal.add(this.scene.add.text(0, -H / 2 + 26, '购买确认', {
      fontSize: '18px', color: TEXT_SUB, fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));
    const msg = this.scene.add.text(0, -50, '', {
      fontSize: '16px', color: TEXT_MAIN, align: 'center', lineSpacing: 6, padding: { top: 4 },
      wordWrap: { width: W - 40, useAdvancedWrap: true },
    }).setOrigin(0.5);
    modal.add(msg);

    const qtyTxt = this.scene.add.text(0, 10, '', {
      fontSize: '20px', color: TEXT_MAIN, fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    modal.add(qtyTxt);

    const refresh = () => {
      msg.setText(`是否花费 ${priceText(totalPrice(id, qty))}\n购买【${name}×${qty}】？`);
      qtyTxt.setText(`${qty}`);
    };
    const setQty = (n) => { qty = Math.max(1, Math.min(maxQty, n)); refresh(); };

    const smallBtn = (x, label, onClick) => {
      const b = this.scene.add.rectangle(x, 10, 52, 30, BTN_BLUE, 1).setStrokeStyle(2, BTN_BLUE_EDGE, 1)
        .setInteractive({ useHandCursor: true });
      b.on('pointerover', () => b.setAlpha(0.8));
      b.on('pointerout', () => b.setAlpha(1));
      b.on('pointerup', () => onClick());
      modal.add([b, this.scene.add.text(x, 10, label, {
        fontSize: '14px', color: '#ffffff', fontStyle: 'bold', padding: { top: 3 },
      }).setOrigin(0.5)]);
    };
    smallBtn(-160, '−10', () => setQty(qty - 10));
    smallBtn(-100, '−1', () => setQty(qty - 1));
    smallBtn(100, '+1', () => setQty(qty + 1));
    smallBtn(160, '+10', () => setQty(qty + 10));

    const addBtn = (x, primary, label, onClick) => {
      const BW = 110, BH = 36, by = H / 2 - 32;
      const b = this.scene.add.rectangle(x, by, BW, BH, primary ? BTN_BLUE : BTN_OFF, 1)
        .setStrokeStyle(2, primary ? BTN_BLUE_EDGE : 0x8a826e, 1);
      b.setInteractive({ useHandCursor: true });
      b.on('pointerover', () => b.setAlpha(0.8));
      b.on('pointerout', () => b.setAlpha(1));
      b.on('pointerdown', () => b.setAlpha(0.6));
      b.on('pointerup', () => { b.setAlpha(1); onClick(); });
      modal.add([b, this.scene.add.text(x, by, label, {
        fontSize: '16px', color: '#ffffff', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5)]);
    };
    addBtn(-125, false, `最大(${maxQty})`, () => setQty(maxQty));
    addBtn(0, true, '确认', () => { this._closeConfirm(); this._doBuy(id, qty); });
    addBtn(125, false, '取消', () => this._closeConfirm());

    refresh();
    this._confirm = { overlay, modal };
  }

  _closeConfirm() {
    if (!this._confirm) return;
    this._confirm.modal.destroy(true);
    this._confirm.overlay.destroy();
    this._confirm = null;
  }

  _doBuy(id, qty) {
    const result = buyCarthageGoods(this.saveData, id, qty);
    if (!result.ok) {
      game.showTips(this.scene, result.reason);
      this._renderGoods();
      return;
    }
    saveSystem.save();
    this.scene.topInfoBar?.refresh?.(); // 顶部资源栏立即刷新
    game.showTips(this.scene, result.text);
    this._renderCurrency();
    this._renderGoods();
  }

  // ── 滚动 ──────────────────────────────────────
  _setScroll(v) {
    if (!this.goodsContainer || !this._view) return;
    this.scroll = Math.min(Math.max(0, v), this._maxScroll);
    this.goodsContainer.y = -this.scroll;
    if (this.thumb) {
      const range = this._view.h - this._thumbH;
      this.thumb.y = this._view.y + (this._maxScroll > 0 ? (this.scroll / this._maxScroll) * range : 0);
    }
  }

  _onWheel(pointer, dy) {
    if (this._confirm || this._maxScroll <= 0) return;
    const a = this._area;
    if (!a || pointer.x < a.x || pointer.x > a.x + a.w || pointer.y < a.y || pointer.y > a.y + a.h) return;
    this._hideTip();
    this._setScroll(this.scroll + (dy > 0 ? 1 : -1) * 60);
  }

  _clearMask() {
    this.mask?.destroy?.();
    this.maskGfx?.destroy();
    this.mask = null;
    this.maskGfx = null;
  }

  // ── 商品浮窗：名称 + 说明 + 细节参数（和仓库一致）+ 价格 ──────────────
  _showTip(id, ptr) {
    this._hideTip();
    const def = ITEM[id];
    const W = 240, pad = 10;
    const tip = this.scene.add.container(0, 0).setDepth(DEPTH + 50);
    const bg = this.scene.add.rectangle(0, 0, W, 10, 0x111122, 0.95).setOrigin(0, 0)
      .setStrokeStyle(1, THEME_COLOR, 1);
    tip.add(bg);

    let ty = pad;
    const addLine = (text, style, gap) => {
      const t = this.scene.add.text(pad, ty, text, {
        padding: { top: 2 }, wordWrap: { width: W - pad * 2, useAdvancedWrap: true }, lineSpacing: 3, ...style,
      }).setOrigin(0, 0);
      tip.add(t);
      ty += t.height + gap;
    };
    addLine(def?.name ?? `物品${id}`, { fontSize: '16px', color: '#ffcc44', fontStyle: 'bold' }, 6);
    if (def?.info) addLine(def.info, { fontSize: '13px', color: '#dddddd' }, 6);
    const propLines = getItemPropertyLines(id);
    if (propLines.length > 0) addLine(propLines.join('\n'), { fontSize: '13px', color: '#e6c77a' }, 6);
    addLine(`价格：${priceText(totalPrice(id, 1))}`, { fontSize: '13px', color: '#9ec7ff' }, 6);

    const H = ty - 6 + pad;
    bg.setSize(W, H);
    tip._w = W; tip._h = H;
    this._tip = tip;
    this._moveTip(ptr);
  }

  _moveTip(ptr) {
    const tip = this._tip;
    if (!tip) return;
    const { width, height } = this.scene.scale;
    let tx = ptr.x + 16, ty = ptr.y + 16;
    if (tx + tip._w > width - 8) tx = ptr.x - 16 - tip._w;
    if (ty + tip._h > height - 8) ty = ptr.y - 16 - tip._h;
    tip.setPosition(Math.max(8, tx), Math.max(8, ty));
  }

  _hideTip() {
    if (this._tip) { this._tip.destroy(true); this._tip = null; }
  }

  close() {
    this.destroy();
    this.onClose?.();
  }

  destroy() {
    this._destroyed = true;
    this._hideTip();
    this._closeConfirm();
    if (this._wheelHandler) { this.scene.input.off('wheel', this._wheelHandler); this._wheelHandler = null; }
    this._clearMask();
    this.root?.destroy(true);
    this.overlay?.destroy();
    this.root = null;
    this.overlay = null;
  }
}
