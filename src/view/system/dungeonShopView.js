import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { DUNGEON_SHOP } from '../../data/dungeon_shop.js';
import { ITEM, ITEM_CATEGORY, getItemPropertyLines } from '../../data/item.js';
import { game, TOP_BAR_H } from '../../system/function.js';
import { saveSystem } from '../../system/saveSystem.js';

const DEPTH = 1800;          // 和副本选关界面同一层级（两者不会同时打开）
const BG_COLOR = 0x0d0d1a;
const THEME_COLOR = 0xb8963e;

// 米色卷轴风配色（参考副本选关界面右侧详情面板）
const PANEL_BG = 0xe9dcb8;   // 商品区域底板
const PANEL_STROKE = 0x8a6a2a;
const CARD_BG = 0xf6eedb;   // 商品卡片
const CARD_BG_OFF = 0xe2d9c4;   // 不可兑换（售罄 / 条件不满足）的卡片
const CARD_STROKE = 0xc9b07a;
const TEXT_MAIN = '#3b2a10';  // 主要文字（深棕）
const TEXT_SUB = '#8a6a2a';  // 次要文字
const TEXT_OFF = '#9a8a6a';  // 不可兑换时的文字
const TEXT_RED = '#c0392b';  // 不足 / 售罄
const BTN_BLUE = 0x2b4878;   // 兑换按钮（深蓝）
const BTN_BLUE_EDGE = 0x1a2d50;
const BTN_OFF = 0xa8a090;
const TAB_ON = 0xe6c77a;   // 选中的分类页签（金米色）
const TAB_OFF = 0x2b4878;   // 未选中的分类页签（深蓝）

// 副本积分（远古遗物）的物品编号，右上角常驻显示持有数量
const CURRENCY_ID = '11';

// 素材：背景、关闭按钮和副本选关界面共用同一份纹理 key，已加载过的直接复用
const BG_KEY = 'dungeon_bg';
const BG_PATH = 'assets/background/dungeon.png';
const CLOSE_KEY = 'academy_close';
const CLOSE_PATH = 'assets/ui_academy/close.png';

// ─────────────────────────────────────────────
// 购买记录 / 购买逻辑（商品配置见 data/dungeon_shop.js）
//
// 购买记录：saveData.storage.dungeon.shop = {
//   total:      { [商品编号]: 累计购买次数 },   // 永久限购（limit.type === 'total'）用
//   turn:       记录所属的回合数,
//   turnBought: { [商品编号]: 本回合购买次数 }, // 每回合限购（limit.type === 'turn'）用
// }
// 每回合限购不需要在回合结算里清空：读取时发现 turn 和当前回合不一致，就当作本回合还没买过。
// ─────────────────────────────────────────────

function currentTurn(saveData) {
  return saveData?.process?.turn ?? 0;
}

/** 购买记录（不存在时惰性创建；跨回合时自动重置本回合的购买次数） */
export function getShopRecord(saveData) {
  if (!saveData.storage || typeof saveData.storage !== 'object') saveData.storage = {};
  if (!saveData.storage.dungeon) saveData.storage.dungeon = {};
  const shop = saveData.storage.dungeon.shop ??= {};
  shop.total ??= {};
  shop.turnBought ??= {};
  const turn = currentTurn(saveData);
  if (shop.turn !== turn) {
    shop.turn = turn;
    shop.turnBought = {};
  }
  return shop;
}

/** 某商品在限购口径下已经买了几次（不限购的商品返回累计次数，只用于展示） */
export function getGoodsBoughtCount(saveData, goodsId) {
  const goods = DUNGEON_SHOP[goodsId];
  const shop = getShopRecord(saveData);
  const key = String(goodsId);
  if (goods?.limit?.type === 'turn') return shop.turnBought[key] ?? 0;
  return shop.total[key] ?? 0;
}

/** 背包里某物品的数量 */
function ownedCount(saveData, itemId) {
  return Math.max(0, Number(saveData?.item?.[itemId]) || 0);
}

/**
 * 除价格以外的不能兑换原因（上架条件 / 限购售罄）：没有返回 null。
 * 卡片上只显示这一类原因；价格不够不显示文字，只把不够的那项价格标红。
 */
export function getGoodsLimitReason(saveData, goodsId) {
  const goods = DUNGEON_SHOP[goodsId];
  if (!goods) return '商品不存在';

  if (typeof goods.filter === 'function') {
    let ok = false;
    try { ok = !!goods.filter(saveData); } catch (e) { ok = false; }
    if (!ok) return goods.filter_info ?? '尚未满足兑换条件';
  }

  const limit = goods.limit;
  if (limit && limit.count > 0 && getGoodsBoughtCount(saveData, goodsId) >= limit.count) {
    return limit.type === 'turn' ? '本回合已售罄' : '已售罄';
  }
  return null;
}

/** 现在不能兑换该商品的原因（含价格不足）：可以兑换返回 null，否则返回提示文字 */
export function getGoodsBlockReason(saveData, goodsId) {
  const limitReason = getGoodsLimitReason(saveData, goodsId);
  if (limitReason) return limitReason;

  const goods = DUNGEON_SHOP[goodsId];
  for (const [itemId, need] of Object.entries(goods.price ?? {})) {
    if (!(need > 0)) continue;
    if (ownedCount(saveData, itemId) < need) return `${ITEM[itemId]?.name ?? `物品${itemId}`}不足`;
  }
  return null;
}

/**
 * 兑换一次商品：扣价格、发物品、执行 onBuy、写购买记录（不负责存档，由调用方 save）。
 * @returns {{ ok: boolean, reason?: string, text?: string }} text 为成功时展示的提示文字
 */
export function buyGoods(saveData, goodsId) {
  const reason = getGoodsBlockReason(saveData, goodsId);
  if (reason) return { ok: false, reason };

  const goods = DUNGEON_SHOP[goodsId];
  if (!saveData.item || typeof saveData.item !== 'object') saveData.item = {};

  // 扣价格
  for (const [itemId, need] of Object.entries(goods.price ?? {})) {
    if (!(need > 0)) continue;
    saveData.item[itemId] = ownedCount(saveData, itemId) - need;
    if (saveData.item[itemId] <= 0) delete saveData.item[itemId];
  }

  // 发物品
  const count = goods.count ?? 1;
  if (goods.item != null && count > 0) {
    saveData.item[goods.item] = ownedCount(saveData, goods.item) + count;
  }

  // 非物品类效果
  if (typeof goods.onBuy === 'function') {
    try { goods.onBuy(saveData); } catch (e) { console.error(`副本商店商品 [${goodsId}] onBuy 执行出错:`, e); }
  }

  // 购买记录
  const shop = getShopRecord(saveData);
  const key = String(goodsId);
  shop.total[key] = (shop.total[key] ?? 0) + 1;
  shop.turnBought[key] = (shop.turnBought[key] ?? 0) + 1;

  const name = getGoodsName(goodsId);
  const text = goods.item != null ? `兑换成功：获得${name}×${count}` : `兑换成功：${name}`;
  return { ok: true, text };
}

/** 商品显示名：优先 goods.name，否则用物品名 */
export function getGoodsName(goodsId) {
  const goods = DUNGEON_SHOP[goodsId];
  return goods?.name ?? ITEM[goods?.item]?.name ?? `商品${goodsId}`;
}

/** 价格文字，例如「远古遗物×10、羽蛇之羽×1」；免费返回「免费」 */
function priceText(goods) {
  const parts = Object.entries(goods?.price ?? {})
    .filter(([, n]) => n > 0)
    .map(([itemId, n]) => `${ITEM[itemId]?.name ?? `物品${itemId}`}×${n}`);
  return parts.length > 0 ? parts.join('、') : '免费';
}

/**
 * DungeonShopView —— 副本商店
 *
 * 从副本选关界面右上角的「副本商店」按钮进入，关闭后回到选关界面（由 opts.onClose 负责）。
 * 商品全部来自 data/dungeon_shop.js 的 DUNGEON_SHOP，表为空时显示「商店暂无商品」。
 *
 * 界面（米色卷轴风）：右上角显示当前持有的远古遗物；商品区域上方是分类页签（「全部」+ 商店里有商品的
 * ITEM_CATEGORY 分类）；商品格子显示图标/名称/数量/价格/限购/兑换按钮，超出一屏时可以用滚轮或拖动
 * 右侧滚动条查看。价格不够时只把不够的那项标红、按钮置灰，不额外显示文字；售罄 / 条件不满足才显示红字原因。
 * 点击「兑换」弹出二次确认，确认后立即扣除并发放。
 */
export class DungeonShopView {
  /**
   * @param {object} [opts]
   * @param {Function} [opts.onClose] - 关闭商店后的回调（副本选关界面用它重新打开自己）
   */
  constructor(scene, saveData, opts = {}) {
    this.scene = scene;
    this.saveData = saveData;
    this.onClose = opts?.onClose ?? null;
    this.entries = Object.entries(DUNGEON_SHOP);
    this.scroll = 0;
    this.tab = 'all';           // 当前分类页签：'all' 或 ITEM_CATEGORY 的 key
    this._destroyed = false;
    this._loadAndBuild();
  }

  /** 商品图标纹理 key：自定义 image 用商品专属 key，否则和其他界面共用物品贴图 item_${id} */
  _goodsKey(goodsId) {
    const goods = DUNGEON_SHOP[goodsId];
    if (goods?.image) return `dungeon_shop_${goodsId}`;
    return goods?.item != null ? `item_${goods.item}` : null;
  }

  _itemKey(itemId) {
    return `item_${itemId}`;
  }

  /** 商品所属分类：取引用物品的 ITEM[item].category（非物品类商品没有分类，只出现在「全部」里） */
  _categoryOf(goods) {
    return goods?.item != null ? ITEM[goods.item]?.category ?? null : null;
  }

  /** 页签列表：「全部」+ 商店里实际有商品的分类（按 ITEM_CATEGORY.order 排序） */
  _getTabs() {
    const used = new Set(this.entries.map(([, g]) => this._categoryOf(g)).filter(Boolean));
    const cats = Object.entries(ITEM_CATEGORY)
      .filter(([key]) => used.has(key))
      .sort((a, b) => (a[1].order ?? 0) - (b[1].order ?? 0))
      .map(([key, def]) => ({ key, name: def.name }));
    return [{ key: 'all', name: '全部' }, ...cats];
  }

  /** 当前页签下要显示的商品 */
  _visibleEntries() {
    if (this.tab === 'all') return this.entries;
    return this.entries.filter(([, g]) => this._categoryOf(g) === this.tab);
  }

  /** 运行时按需加载：背景、关闭按钮、商品图标、价格里的物品图标、远古遗物图标 */
  _loadAndBuild() {
    const keysToLoad = [];
    const pathMap = {};
    const need = (key, path) => {
      if (!key || !path || pathMap[key] || this.scene.textures.exists(key)) return;
      keysToLoad.push(key);
      pathMap[key] = path;
    };

    need(BG_KEY, BG_PATH);
    need(CLOSE_KEY, CLOSE_PATH);
    need(this._itemKey(CURRENCY_ID), ITEM[CURRENCY_ID]?.image);
    this.entries.forEach(([id, goods]) => {
      need(this._goodsKey(id), goods.image ?? ITEM[goods.item]?.image);
      Object.keys(goods.price ?? {}).forEach(itemId => need(this._itemKey(itemId), ITEM[itemId]?.image));
    });

    if (keysToLoad.length === 0) {
      this._build();
      return;
    }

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

    // 背景：和副本选关界面一致（cover 铺满 + 半透明遮罩），缺图时纯色底
    this.root.add(this.scene.add.rectangle(width / 2, height / 2, width, height, BG_COLOR, 1));
    if (this.scene.textures.exists(BG_KEY)) {
      const bgImg = this.scene.add.image(width / 2, height / 2, BG_KEY).setOrigin(0.5);
      bgImg.setScale(Math.max(width / bgImg.width, height / bgImg.height));
      this.root.add(bgImg);
      this.root.add(this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.45));
    }

    this.root.add(this.scene.add.text(40, 42 + TOP_BAR_H, '副本商店', {
      fontSize: '30px', color: '#ffcc00', fontStyle: 'bold', fontFamily: 'serif',
      stroke: '#3a2000', strokeThickness: 4, padding: { top: 6 },
    }).setOrigin(0, 0.5));

    const closeW = this._buildCloseButton(width);

    // 右上角：当前持有的远古遗物（兑换后会刷新）
    this.currencyContainer = this.scene.add.container(0, 0);
    this.root.add(this.currencyContainer);
    this._currencyRight = width - closeW - 24;
    this._renderCurrency();

    // 商品区域
    // 页签在上方紧贴商品区域，商品区域是米色底板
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

  /** 关闭按钮（共用学派素材，缺失时文字按钮），返回按钮占用的宽度，供右上角布局用 */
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

  /** 右上角远古遗物持有数：图标 + 「名称 ×N」，右对齐到关闭按钮左侧 */
  _renderCurrency() {
    const c = this.currencyContainer;
    c.removeAll(true);
    const right = this._currencyRight;
    const y = 42 + TOP_BAR_H;
    const name = ITEM[CURRENCY_ID]?.name ?? '远古遗物';
    const txt = this.scene.add.text(right, y, `${name} ×${ownedCount(this.saveData, CURRENCY_ID)}`, {
      fontSize: '20px', color: '#f0e6cc', fontStyle: 'bold', padding: { top: 4 },
      stroke: '#000000', strokeThickness: 3,
    }).setOrigin(1, 0.5);
    c.add(txt);
    const iconKey = this._itemKey(CURRENCY_ID);
    if (this.scene.textures.exists(iconKey)) {
      const icon = game.addFittedImage(this.scene, right - txt.width - 22, y, iconKey, 34, 34);
      if (icon) c.add(icon);
    }
  }

  /** 分类页签：选中的金米色、未选中的深蓝；点击切换分类并回到顶部 */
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

  /** 重绘商品格子（兑换 / 切换页签后调用；兑换后保留当前滚动位置） */
  _renderGoods() {
    this._hideTip();
    this._clearMask();
    this.dynContainer.removeAll(true);
    this.thumb = null;

    const { x, y, w, h } = this._area;
    const c = this.dynContainer;

    const entries = this._visibleEntries();
    if (entries.length === 0) {
      c.add(this.scene.add.text(x + w / 2, y + h / 2, '商店暂无商品', {
        fontSize: '22px', color: TEXT_SUB, padding: { top: 6 },
      }).setOrigin(0.5));
      this._maxScroll = 0;
      return;
    }

    const pad = 16, barW = 8, barGap = 8;
    const cardW = 200, cardH = 268, gap = 20;
    const viewX = x + pad, viewY = y + pad;
    const viewW = w - pad * 2 - barW - barGap;
    const viewH = h - pad * 2;
    const cols = Math.max(1, Math.floor((viewW + gap) / (cardW + gap)));
    const gridW = cols * cardW + (cols - 1) * gap;
    const gridLeft = viewX + (viewW - gridW) / 2;
    const rows = Math.ceil(entries.length / cols);
    const contentH = rows * cardH + (rows - 1) * gap;

    this._view = { x: viewX, y: viewY, w: viewW, h: viewH };
    this._maxScroll = Math.max(0, contentH - viewH);
    this.scroll = Math.min(Math.max(0, this.scroll), this._maxScroll);

    // 遮罩：只显示商品区域内部
    this.maskGfx = this.scene.make.graphics({ x: 0, y: 0, add: false });
    this.maskGfx.fillStyle(0xffffff, 1);
    this.maskGfx.fillRect(viewX, viewY, viewW, viewH);
    this.mask = this.maskGfx.createGeometryMask();

    this.goodsContainer = this.scene.add.container(0, 0);
    this.goodsContainer.setMask(this.mask);
    c.add(this.goodsContainer);

    entries.forEach(([id, goods], i) => {
      const col = i % cols, row = Math.floor(i / cols);
      this._createCard(id, goods, gridLeft + col * (cardW + gap), viewY + row * (cardH + gap), cardW, cardH);
    });

    // 滚动条（内容超出一屏时）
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

  /** 指针是否在商品可视区内（被遮罩藏起来的部分依然能收到点击，需要过滤） */
  _inView(pointer) {
    const v = this._view;
    return !!v && pointer.x >= v.x && pointer.x <= v.x + v.w && pointer.y >= v.y && pointer.y <= v.y + v.h;
  }

  /** 单个商品卡片：图标 + 数量 / 名称 / 价格 / 限购或不可兑换原因 / 兑换按钮 */
  _createCard(id, goods, x, y, w, h) {
    const c = this.goodsContainer;
    const cx = x + w / 2;
    // limitReason：售罄 / 条件不满足（卡片变灰并显示原因）；
    // 价格不够不显示文字，只把不够的那项价格标红，兑换按钮置灰
    const limitReason = getGoodsLimitReason(this.saveData, id);
    const off = !!limitReason;
    const canBuy = !getGoodsBlockReason(this.saveData, id);

    c.add(this.scene.add.rectangle(x, y, w, h, off ? CARD_BG_OFF : CARD_BG, 1).setOrigin(0, 0)
      .setStrokeStyle(2, CARD_STROKE, 1));

    // 图标
    const boxSize = 96;
    const boxY = y + 16;
    c.add(this.scene.add.rectangle(cx, boxY + boxSize / 2, boxSize, boxSize, 0x2a2418, 0.9)
      .setStrokeStyle(2, 0x8a6a2a, 1));
    const key = this._goodsKey(id);
    const name = getGoodsName(id);
    if (key && this.scene.textures.exists(key)) {
      const img = game.addFittedImage(this.scene, cx, boxY + boxSize / 2, key, boxSize - 10, boxSize - 10);
      if (img) {
        if (off) img.setAlpha(0.5);
        c.add(img);
      }
    } else {
      c.add(this.scene.add.text(cx, boxY + boxSize / 2, name, {
        fontSize: '13px', color: '#c8b88a', align: 'center', padding: { top: 4 },
        wordWrap: { width: boxSize - 8, useAdvancedWrap: true },
      }).setOrigin(0.5));
    }
    const count = goods.count ?? 1;
    if (goods.item != null && count > 0) {
      c.add(this.scene.add.text(cx + boxSize / 2 - 4, boxY + boxSize - 2, `×${count}`, {
        fontSize: '15px', color: '#ffffff', fontStyle: 'bold', padding: { top: 2 },
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(1, 1));
    }

    // 图标悬浮浮窗：名称 / 说明 / 价格
    const hit = this.scene.add.rectangle(cx, boxY + boxSize / 2, boxSize, boxSize, 0, 0)
      .setInteractive({ useHandCursor: false });
    hit.on('pointerover', (ptr) => { if (this._inView(ptr)) this._showTip(id, ptr); });
    hit.on('pointermove', (ptr) => this._moveTip(ptr));
    hit.on('pointerout', () => this._hideTip());
    c.add(hit);

    // 名称
    let ty = boxY + boxSize + 18;
    c.add(this.scene.add.text(cx, ty, name, {
      fontSize: '17px', color: off ? TEXT_OFF : TEXT_MAIN, fontStyle: 'bold', padding: { top: 4 },
      align: 'center', wordWrap: { width: w - 16, useAdvancedWrap: true },
    }).setOrigin(0.5));
    ty += 30;

    // 价格：每项一个小图标 + ×数量，不够的显示红色；免费显示「免费」
    this._renderPrice(c, goods, cx, ty, w - 16);
    ty += 28;

    // 售罄 / 条件不满足的原因（红色）优先；否则显示限购进度
    let line = '';
    if (off) line = limitReason;
    else if (goods.limit?.count > 0) {
      const bought = getGoodsBoughtCount(this.saveData, id);
      line = `${goods.limit.type === 'turn' ? '本回合限购' : '限购'} ${bought}/${goods.limit.count}`;
    }
    if (line) {
      c.add(this.scene.add.text(cx, ty, line, {
        fontSize: '13px', color: off ? TEXT_RED : TEXT_SUB, padding: { top: 4 },
        align: 'center', wordWrap: { width: w - 16, useAdvancedWrap: true },
      }).setOrigin(0.5));
    }

    // 兑换按钮
    this._renderBuyButton(c, id, cx, y + h - 30, canBuy);
  }

  /** 价格行：居中排布「图标×n」，没有图标的物品用名称代替 */
  _renderPrice(c, goods, cx, cy, maxW) {
    const price = Object.entries(goods.price ?? {}).filter(([, n]) => n > 0);
    if (price.length === 0) {
      c.add(this.scene.add.text(cx, cy, '免费', {
        fontSize: '15px', color: '#2e7d32', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5));
      return;
    }

    // 先排一遍算总宽度，再整体平移居中
    const row = this.scene.add.container(0, cy);
    let tx = 0;
    for (const [itemId, n] of price) {
      const enough = ownedCount(this.saveData, itemId) >= n;
      const key = this._itemKey(itemId);
      if (this.scene.textures.exists(key)) {
        const icon = game.addFittedImage(this.scene, tx + 11, 0, key, 22, 22);
        if (icon) row.add(icon);
        tx += 25;
      } else {
        const nameTxt = this.scene.add.text(tx, 0, ITEM[itemId]?.name ?? `物品${itemId}`, {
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
      c.add(this.scene.add.text(cx, cy, '兑换', {
        fontSize: '17px', color: '#eeeeee', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5));
      return;
    }

    const btn = this.scene.add.rectangle(cx, cy, BW, BH, BTN_BLUE, 1).setStrokeStyle(2, BTN_BLUE_EDGE, 1);
    btn.setInteractive({ useHandCursor: true });
    const txt = this.scene.add.text(cx, cy, '兑换', {
      fontSize: '17px', color: '#ffffff', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    btn.on('pointerover', () => btn.setAlpha(0.8));
    btn.on('pointerout', () => btn.setAlpha(1));
    btn.on('pointerdown', (p) => { if (this._inView(p)) btn.setAlpha(0.6); });
    btn.on('pointerup', (p) => {
      btn.setAlpha(1);
      if (!this._inView(p)) return; // 按钮被滚出可视区时忽略
      this._showConfirm(id);
    });
    c.add([btn, txt]);
  }

  /** 兑换二次确认弹窗 */
  _showConfirm(id) {
    this._closeConfirm();
    this._hideTip();
    const { width, height } = this.scene.scale;
    const goods = DUNGEON_SHOP[id];
    const count = goods?.count ?? 1;
    const name = getGoodsName(id);
    const what = goods?.item != null ? `${name}×${count}` : name;

    const overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.5)
      .setDepth(DEPTH + 60).setInteractive();
    const modal = this.scene.add.container(width / 2, height / 2).setDepth(DEPTH + 61);
    const W = 400, H = 210;
    modal.add(this.scene.add.rectangle(0, 0, W, H, PANEL_BG, 1).setStrokeStyle(3, PANEL_STROKE, 1));
    modal.add(this.scene.add.text(0, -H / 2 + 26, '兑换确认', {
      fontSize: '18px', color: TEXT_SUB, fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));
    modal.add(this.scene.add.text(0, -14, `是否花费 ${priceText(goods)}\n兑换【${what}】？`, {
      fontSize: '16px', color: TEXT_MAIN, align: 'center', lineSpacing: 6, padding: { top: 4 },
      wordWrap: { width: W - 40, useAdvancedWrap: true },
    }).setOrigin(0.5));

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
    addBtn(-65, true, '确认', () => { this._closeConfirm(); this._doBuy(id); });
    addBtn(65, false, '取消', () => this._closeConfirm());

    this._confirm = { overlay, modal };
  }

  _closeConfirm() {
    if (!this._confirm) return;
    this._confirm.modal.destroy(true);
    this._confirm.overlay.destroy();
    this._confirm = null;
  }

  _doBuy(id) {
    const result = buyGoods(this.saveData, id);
    if (!result.ok) {
      game.showTips(this.scene, result.reason);
      this._renderGoods();
      return;
    }
    saveSystem.save();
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

  // ── 商品浮窗：名称（金色加粗）+ 说明 + 细节参数（商品是道具时，和仓库一致）+ 价格 ──────────────
  _showTip(id, ptr) {
    this._hideTip();
    const goods = DUNGEON_SHOP[id];
    const info = goods?.info ?? ITEM[goods?.item]?.info ?? '';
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
    addLine(getGoodsName(id), { fontSize: '16px', color: '#ffcc44', fontStyle: 'bold' }, 6);
    if (info) addLine(info, { fontSize: '13px', color: '#dddddd' }, 6);
    // 细节参数（ITEM[id].property，如属性 / 类别 / 等级），每项一行，和仓库一致
    const propLines = goods?.item != null ? getItemPropertyLines(goods.item) : [];
    if (propLines.length > 0) addLine(propLines.join('\n'), { fontSize: '13px', color: '#e6c77a' }, 6);
    addLine(`价格：${priceText(goods)}`, { fontSize: '13px', color: '#9ec7ff' }, 6);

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

  /** 关闭商店并执行 onClose（回到副本选关界面） */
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