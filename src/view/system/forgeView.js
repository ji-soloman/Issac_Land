import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { FORGE_RECIPE } from '../../data/forge_recipe.js';
import { ITEM, ITEM_ORDER, ITEM_MATERIAL_TYPE, getItemPropertyLines, getItemLevel, getItemMaterialType } from '../../data/item.js';
import { game, TOP_BAR_H } from '../../system/function.js';
import { saveSystem } from '../../system/saveSystem.js';
import { ERA } from '../../data/era.js';
import { isCityFallen } from '../../system/barbarian.js';

const DEPTH = 1800;          // 和副本 / 商店界面同一层级（几个界面不会同时打开）
const BG_COLOR = 0x0d0d1a;
const THEME_COLOR = 0xb8963e;

// 米色卷轴风配色（和副本商店、迦太基商会一致）
const PANEL_BG = 0xe9dcb8;
const PANEL_STROKE = 0x8a6a2a;
const CARD_BG = 0xf6eedb;
const CARD_BG_ON = 0xf1d98f;   // 选中的配方 / 已选的材料
const CARD_STROKE = 0xc9b07a;
const TEXT_MAIN = '#3b2a10';
const TEXT_SUB = '#8a6a2a';
const TEXT_RED = '#c0392b';
const TEXT_GREEN = '#2e7d32';
const BTN_BLUE = 0x2b4878;
const BTN_BLUE_EDGE = 0x1a2d50;
const BTN_OFF = 0xa8a090;
const TAB_ON = 0xe6c77a;
const TAB_OFF = 0x2b4878;

const BG_KEY = 'forge_bg';
const BG_PATH = 'assets/background/forge.png';
const FALLBACK_BG_KEY = 'dungeon_bg';
const FALLBACK_BG_PATH = 'assets/background/dungeon.png';
const CLOSE_KEY = 'academy_close';
const CLOSE_PATH = 'assets/ui_academy/close.png';

const RES_NAME = { culture: '文化', food: '食物', magic: '魔石', mine: '矿石', wealth: '财富' };
const resName = (res) => RES_NAME[res] ?? res;
const resIconKey = (res) => `icon_${res}`;   // gameScene 预加载的资源图标

/** 打造界面的页签：按配方结果的等级分 */
const TABS = [
  { key: 1, name: '一级魔法石' },
  { key: 2, name: '二级魔法石' },
];

// 各等级魔法石开放的时代（ERA 的 key）：没写的等级不受时代限制；GM 不受限制
const FORGE_LEVEL_ERA = {
  2: 'empire', // 二级魔法石：帝国时代开放
};

/** 某个等级的魔法石当前时代是否开放打造 */
export function isForgeLevelOpen(saveData, level) {
  if (saveData?.gm === true) return true;
  const eraKey = FORGE_LEVEL_ERA[level];
  if (!eraKey) return true;
  const cur = ERA[saveData?.process?.era ?? 'primitive']?.order ?? 1;
  return cur >= (ERA[eraKey]?.order ?? Infinity);
}

/** 某个等级未开放时的提示文字，例如"帝国时代开放" */
function forgeLevelLockText(level) {
  return `${ERA[FORGE_LEVEL_ERA[level]]?.name ?? ''}开放`;
}

// ─────────────────────────────────────────────
// 解锁判定 / 打造逻辑（配方见 data/forge_recipe.js）
// 打造立即完成：扣资源、扣材料，魔法石立即进仓库，不占行动条。
// ─────────────────────────────────────────────

/** 是否已解锁打造：任意未沦陷城池的格点有已建成的【熔炉】（建造中的不算）；GM 不受限制 */
export function hasForgeUnlocked(saveData) {
  if (saveData?.gm === true) return true;
  const grids = saveData?.map?.grids ?? {};
  return Object.entries(grids).some(([gid, g]) => !!g?.buildings?.furnace && !isCityFallen(grids, gid));
}

function owned(saveData, itemId) {
  return Math.max(0, Math.floor(Number(saveData?.item?.[itemId]) || 0));
}

function resOwned(saveData, res) {
  return Math.floor(Number(saveData?.resource?.[res]) || 0);
}

/** 配方结果的等级（看结果物品的 property.level，缺省 1） */
export function getRecipeLevel(recipeKey) {
  return getItemLevel(FORGE_RECIPE[recipeKey]?.result) ?? 1;
}

/** 某物品能否作为这条配方的材料：大类相同、等级 ≥ minLevel */
export function isForgeMaterial(recipe, itemId) {
  const m = recipe?.material;
  if (!m || !ITEM[itemId]) return false;
  if (getItemMaterialType(itemId) !== m.type) return false;
  return (getItemLevel(itemId) ?? 1) >= (m.minLevel ?? 1);
}

/** 仓库里能用在这条配方上的材料（按 item.js 的书写顺序），[{ id, owned }] */
export function getEligibleMaterials(saveData, recipeKey) {
  const recipe = FORGE_RECIPE[recipeKey];
  return ITEM_ORDER
    .filter(id => isForgeMaterial(recipe, id) && owned(saveData, id) > 0)
    .map(id => ({ id, owned: owned(saveData, id) }));
}

/**
 * 自动选材料：优先用等级低的（同等级按 item.js 的书写顺序），尽量不浪费高级材料；
 * 返回 { 物品编号: 数量 }，凑不够时返回能凑到的部分。
 */
export function autoPickMaterials(saveData, recipeKey) {
  const recipe = FORGE_RECIPE[recipeKey];
  const need = recipe?.material?.count ?? 0;
  const list = getEligibleMaterials(saveData, recipeKey)
    .map((m, i) => ({ ...m, level: getItemLevel(m.id) ?? 1, i }))
    .sort((a, b) => (a.level - b.level) || (a.i - b.i));
  const picks = {};
  let left = need;
  for (const m of list) {
    if (left <= 0) break;
    const n = Math.min(left, m.owned);
    picks[m.id] = n;
    left -= n;
  }
  return picks;
}

function pickedTotal(picks) {
  return Object.values(picks ?? {}).reduce((s, n) => s + (Number(n) || 0), 0);
}

/** 不能打造的原因（可以打造返回 null）。picks = 玩家选的材料 { 物品编号: 数量 } */
export function getForgeBlockReason(saveData, recipeKey, picks) {
  const recipe = FORGE_RECIPE[recipeKey];
  if (!recipe || !ITEM[recipe.result]) return '配方不存在';
  if (!hasForgeUnlocked(saveData)) return '需要先建成【熔炉】';
  const level = getRecipeLevel(recipeKey);
  if (!isForgeLevelOpen(saveData, level)) return forgeLevelLockText(level);
  for (const [res, n] of Object.entries(recipe.resource ?? {})) {
    if (resOwned(saveData, res) < n) return `${resName(res)}不足`;
  }
  for (const [id, n] of Object.entries(recipe.items ?? {})) {
    if (owned(saveData, id) < n) return `${ITEM[id]?.name ?? `物品${id}`}不足`;
  }
  const need = recipe.material?.count ?? 0;
  for (const [id, n] of Object.entries(picks ?? {})) {
    if (!(n > 0)) continue;
    if (!isForgeMaterial(recipe, id)) return `${ITEM[id]?.name ?? `物品${id}`}不能用于这个配方`;
    if (owned(saveData, id) < n) return `${ITEM[id]?.name ?? `物品${id}`}不足`;
  }
  if (pickedTotal(picks) !== need) return `请放入 ${need} 份材料`;
  return null;
}

/**
 * 打造一次：扣资源、扣指定物品、扣选中的材料，结果物品 +1（不负责存档，由调用方 save）。
 * @returns {{ ok: boolean, reason?: string, text?: string }}
 */
export function forgeItem(saveData, recipeKey, picks) {
  const reason = getForgeBlockReason(saveData, recipeKey, picks);
  if (reason) return { ok: false, reason };
  const recipe = FORGE_RECIPE[recipeKey];

  saveData.resource ??= {};
  for (const [res, n] of Object.entries(recipe.resource ?? {})) {
    saveData.resource[res] = (Number(saveData.resource[res]) || 0) - n;
  }
  if (!saveData.item || typeof saveData.item !== 'object') saveData.item = {};
  const take = (id, n) => {
    saveData.item[id] = owned(saveData, id) - n;
    if (saveData.item[id] <= 0) delete saveData.item[id];
  };
  for (const [id, n] of Object.entries(recipe.items ?? {})) take(id, n);
  for (const [id, n] of Object.entries(picks ?? {})) if (n > 0) take(id, n);
  saveData.item[recipe.result] = owned(saveData, recipe.result) + 1;

  return { ok: true, text: `打造成功：获得${ITEM[recipe.result]?.name ?? `物品${recipe.result}`}×1` };
}

/**
 * ForgeView —— 打造
 *
 * 从军事界面的「打造」卡片进入（拥有已建成的【熔炉】时解锁），覆盖在军事界面上，关闭后回到军事界面。
 * 上方页签切换一级 / 二级魔法石；左边是配方列表，右边是选中配方的详情：
 *   需要的资源（不够的标红）、需要的前置魔法石，以及材料方格（配方要几份材料就有几个格子，默认全空）——
 *   点「自动选择」才会按"优先低等级"把空着的格子填满（已放的格子不动）；也可以点某一个方格，在弹出的列表里选材料放进这一格
 *   （已放的格子可以换成别的材料，或者移出）；格子放满且资源足够时【打造】可点，
 *   打造立即完成，魔法石立即进仓库，之后方格重新清空。
 */
export class ForgeView {
  constructor(scene, saveData, opts = {}) {
    this.scene = scene;
    this.saveData = saveData;
    this.onClose = opts?.onClose ?? null;
    this.tab = 1;
    this.recipeKey = this._recipesOfTab(1)[0] ?? null;
    this.slots = this._emptySlots(this.recipeKey); // 材料方格：每格放一个物品编号，null = 空
    this._destroyed = false;
    this._loadAndBuild();
  }

  _recipesOfTab(level) {
    return Object.keys(FORGE_RECIPE).filter(k => getRecipeLevel(k) === level);
  }

  _itemKey(id) { return `item_${id}`; }

  /** 这条配方的空材料方格（配方要几份材料就有几格） */
  _emptySlots(recipeKey) {
    return new Array(FORGE_RECIPE[recipeKey]?.material?.count ?? 0).fill(null);
  }

  /** 材料方格 → { 物品编号: 数量 }（打造判定 / 扣除用） */
  _slotPicks() {
    const picks = {};
    for (const id of this.slots ?? []) if (id != null) picks[id] = (picks[id] ?? 0) + 1;
    return picks;
  }

  /**
   * 「自动选择」：只填空着的格子，已经放了材料的格子保持不动。
   * 填的顺序和 autoPickMaterials 一样优先低等级（同等级按 item.js 的书写顺序），
   * 每种材料能用的数量 = 持有数 − 已经放在格子里的数量；凑不够的格子留空。
   */
  _autoFillSlots() {
    const slots = [...this.slots];
    const used = {};
    for (const id of slots) if (id != null) used[id] = (used[id] ?? 0) + 1;
    const list = getEligibleMaterials(this.saveData, this.recipeKey)
      .map((m, i) => ({ ...m, level: getItemLevel(m.id) ?? 1, i, free: m.owned - (used[m.id] ?? 0) }))
      .filter(m => m.free > 0)
      .sort((a, b) => (a.level - b.level) || (a.i - b.i));
    let li = 0;
    for (let s = 0; s < slots.length; s++) {
      if (slots[s] != null) continue;
      while (li < list.length && list[li].free <= 0) li++;
      if (li >= list.length) break;
      slots[s] = list[li].id;
      list[li].free--;
    }
    this.slots = slots;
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
    // 配方结果、前置魔法石，以及所有可能用到的材料图标
    for (const recipe of Object.values(FORGE_RECIPE)) {
      need(this._itemKey(recipe.result), ITEM[recipe.result]?.image);
      Object.keys(recipe.items ?? {}).forEach(id => need(this._itemKey(id), ITEM[id]?.image));
      ITEM_ORDER.filter(id => isForgeMaterial(recipe, id)).forEach(id => need(this._itemKey(id), ITEM[id]?.image));
    }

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

    this.root.add(this.scene.add.text(40, 42 + TOP_BAR_H, '打造', {
      fontSize: '30px', color: '#ffcc00', fontStyle: 'bold', fontFamily: 'serif',
      stroke: '#3a2000', strokeThickness: 4, padding: { top: 6 },
    }).setOrigin(0, 0.5));

    const closeW = this._buildCloseButton(width);
    this.resContainer = this.scene.add.container(0, 0);
    this.root.add(this.resContainer);
    this._resRight = width - closeW - 24;
    this._renderResources();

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
    // 从军事界面点卡片进来时，同一次点击的松开（pointerup）可能正好落在材料方格上，
    // 刚打开的一小段时间里忽略方格点击，避免一进来就弹出材料选择窗
    this._readyAt = (this.scene.time?.now ?? 0) + 250;
    this._render();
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

  /** 右上角：配方里会用到的资源的持有量（图标 + 数量），右对齐 */
  _renderResources() {
    const c = this.resContainer;
    c.removeAll(true);
    const used = new Set();
    for (const r of Object.values(FORGE_RECIPE)) Object.keys(r.resource ?? {}).forEach(k => used.add(k));
    const order = ['food', 'mine', 'culture', 'magic', 'wealth'].filter(k => used.has(k));
    let right = this._resRight;
    const y = 42 + TOP_BAR_H;
    for (const res of order.reverse()) {
      const txt = this.scene.add.text(right, y, `${resOwned(this.saveData, res)}`, {
        fontSize: '20px', color: '#f0e6cc', fontStyle: 'bold', padding: { top: 4 },
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(1, 0.5);
      c.add(txt);
      let w = txt.width;
      if (this.scene.textures.exists(resIconKey(res))) {
        const icon = game.addFittedImage(this.scene, right - txt.width - 18, y, resIconKey(res), 28, 28);
        if (icon) { c.add(icon); w += 36; }
      } else {
        const nameTxt = this.scene.add.text(right - txt.width - 4, y, resName(res), {
          fontSize: '16px', color: '#f0e6cc', padding: { top: 4 }, stroke: '#000000', strokeThickness: 3,
        }).setOrigin(1, 0.5);
        c.add(nameTxt);
        w += nameTxt.width + 4;
      }
      right -= w + 22;
    }
  }

  _renderTabs() {
    const c = this.tabContainer;
    c.removeAll(true);
    const { x, y, h } = this._tabGeom;
    const tabW = 160, gap = 4;
    TABS.forEach((tab, i) => {
      const tx = x + i * (tabW + gap);
      const on = tab.key === this.tab;
      const open = isForgeLevelOpen(this.saveData, tab.key);
      const bg = this.scene.add.rectangle(tx, y + 4, tabW, h - 4, on ? TAB_ON : TAB_OFF, 1).setOrigin(0, 0)
        .setStrokeStyle(2, on ? PANEL_STROKE : BTN_BLUE_EDGE, 1);
      const txt = this.scene.add.text(tx + tabW / 2, y + 4 + (h - 4) / 2, tab.name, {
        fontSize: '18px', color: on ? TEXT_MAIN : '#f0e6cc', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      c.add([bg, txt]);
      if (on) return;
      // 当前时代还没开放的等级：页签置灰，点击只提示"XX时代开放"
      if (!open) {
        bg.setAlpha(0.45); txt.setAlpha(0.6);
        bg.setInteractive({ useHandCursor: false });
        bg.on('pointerdown', () => game.showTips(this.scene, forgeLevelLockText(tab.key)));
        return;
      }
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => bg.setFillStyle(0x3a5c94, 1));
      bg.on('pointerout', () => bg.setFillStyle(TAB_OFF, 1));
      bg.on('pointerdown', () => {
        this.tab = tab.key;
        this._selectRecipe(this._recipesOfTab(tab.key)[0] ?? null);
        this._renderTabs();
      });
    });
  }

  _selectRecipe(key) {
    this.recipeKey = key;
    this.slots = this._emptySlots(key);
    this._render();
  }

  /** 重绘左侧配方列表 + 右侧详情 */
  _render() {
    this._hideTip();
    this.dynContainer.removeAll(true);
    const { x, y, w, h } = this._area;
    const listW = 300;
    this._renderRecipeList(x + 16, y + 16, listW, h - 32);
    this._renderDetail(x + 16 + listW + 20, y + 16, w - 32 - listW - 20, h - 32);
  }

  /** 左侧：当前页签的配方，每行 图标 + 名称 + 持有数量；点击切换 */
  _renderRecipeList(x, y, w, h) {
    const c = this.dynContainer;
    const rowH = 72, gap = 10;
    this._recipesOfTab(this.tab).forEach((key, i) => {
      const recipe = FORGE_RECIPE[key];
      const ry = y + i * (rowH + gap);
      if (ry + rowH > y + h) return;
      const on = key === this.recipeKey;
      const bg = this.scene.add.rectangle(x, ry, w, rowH, on ? CARD_BG_ON : CARD_BG, 1).setOrigin(0, 0)
        .setStrokeStyle(on ? 3 : 2, on ? PANEL_STROKE : CARD_STROKE, 1);
      c.add(bg);
      this._addItemIcon(c, recipe.result, x + 12 + 26, ry + rowH / 2, 52);
      c.add(this.scene.add.text(x + 80, ry + rowH / 2 - 12, ITEM[recipe.result]?.name ?? `物品${recipe.result}`, {
        fontSize: '17px', color: TEXT_MAIN, fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0, 0.5));
      const ok = !getForgeBlockReason(this.saveData, key, autoPickMaterials(this.saveData, key));
      c.add(this.scene.add.text(x + 80, ry + rowH / 2 + 14, `持有 ${owned(this.saveData, recipe.result)}${ok ? '　可打造' : ''}`, {
        fontSize: '13px', color: ok ? TEXT_GREEN : TEXT_SUB, padding: { top: 3 },
      }).setOrigin(0, 0.5));
      if (on) return;
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => bg.setFillStyle(0xfbf3de, 1));
      bg.on('pointerout', () => bg.setFillStyle(CARD_BG, 1));
      bg.on('pointerup', () => this._selectRecipe(key));
    });
  }

  /** 物品图标（深色底框 + 贴图，缺贴图时显示名称）；hover 显示物品浮窗 */
  _addItemIcon(c, id, cx, cy, size, withTip = true) {
    c.add(this.scene.add.rectangle(cx, cy, size, size, 0x2a2418, 0.9).setStrokeStyle(2, PANEL_STROKE, 1));
    const key = this._itemKey(id);
    if (this.scene.textures.exists(key)) {
      const img = game.addFittedImage(this.scene, cx, cy, key, size - 8, size - 8);
      if (img) c.add(img);
    } else {
      c.add(this.scene.add.text(cx, cy, ITEM[id]?.name ?? `物品${id}`, {
        fontSize: '11px', color: '#c8b88a', align: 'center', padding: { top: 3 },
        wordWrap: { width: size - 6, useAdvancedWrap: true },
      }).setOrigin(0.5));
    }
    if (!withTip) return null;
    const hit = this.scene.add.rectangle(cx, cy, size, size, 0, 0).setInteractive();
    hit.on('pointerover', (ptr) => this._showTip(id, ptr));
    hit.on('pointermove', (ptr) => this._moveTip(ptr));
    hit.on('pointerout', () => this._hideTip());
    c.add(hit);
    return hit;
  }

  /** 右侧：选中配方的详情（结果 / 消耗 / 材料选择 / 打造按钮） */
  _renderDetail(x, y, w, h) {
    const c = this.dynContainer;
    c.add(this.scene.add.rectangle(x, y, w, h, CARD_BG, 1).setOrigin(0, 0).setStrokeStyle(2, CARD_STROKE, 1));
    const key = this.recipeKey;
    const recipe = FORGE_RECIPE[key];
    if (!recipe) {
      c.add(this.scene.add.text(x + w / 2, y + h / 2, '没有配方', {
        fontSize: '20px', color: TEXT_SUB, padding: { top: 4 },
      }).setOrigin(0.5));
      return;
    }
    const pad = 20;
    const result = recipe.result;
    const def = ITEM[result];

    // ── 结果 ──
    this._addItemIcon(c, result, x + pad + 48, y + pad + 48, 96);
    c.add(this.scene.add.text(x + pad + 116, y + pad + 8, def?.name ?? `物品${result}`, {
      fontSize: '22px', color: TEXT_MAIN, fontStyle: 'bold', padding: { top: 4 },
    }));
    c.add(this.scene.add.text(x + pad + 116, y + pad + 44, def?.info || '', {
      fontSize: '14px', color: TEXT_SUB, padding: { top: 3 },
      wordWrap: { width: w - pad * 2 - 116, useAdvancedWrap: true },
    }));
    c.add(this.scene.add.text(x + pad + 116, y + pad + 76, `持有 ${owned(this.saveData, result)}`, {
      fontSize: '14px', color: TEXT_SUB, padding: { top: 3 },
    }));

    // ── 消耗：资源 + 前置魔法石 ──
    let ty = y + pad + 120;
    c.add(this.scene.add.text(x + pad, ty, '消耗', {
      fontSize: '17px', color: TEXT_MAIN, fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0, 0.5));
    let tx = x + pad + 56;
    for (const [res, n] of Object.entries(recipe.resource ?? {})) {
      const enough = resOwned(this.saveData, res) >= n;
      if (this.scene.textures.exists(resIconKey(res))) {
        const icon = game.addFittedImage(this.scene, tx + 12, ty, resIconKey(res), 24, 24);
        if (icon) c.add(icon);
        tx += 28;
      } else {
        const t = this.scene.add.text(tx, ty, resName(res), {
          fontSize: '15px', color: enough ? TEXT_SUB : TEXT_RED, padding: { top: 4 },
        }).setOrigin(0, 0.5);
        c.add(t);
        tx += t.width + 2;
      }
      const t = this.scene.add.text(tx, ty, `×${n}`, {
        fontSize: '17px', color: enough ? TEXT_MAIN : TEXT_RED, fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0, 0.5);
      c.add(t);
      tx += t.width + 18;
    }
    for (const [id, n] of Object.entries(recipe.items ?? {})) {
      const have = owned(this.saveData, id);
      const enough = have >= n;
      this._addItemIcon(c, id, tx + 14, ty, 28);
      tx += 32;
      const t = this.scene.add.text(tx, ty, `${ITEM[id]?.name ?? `物品${id}`}×${n}（持有 ${have}）`, {
        fontSize: '15px', color: enough ? TEXT_MAIN : TEXT_RED, fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0, 0.5);
      c.add(t);
      tx += t.width + 18;
    }

    // ── 材料方格：默认全空；「自动选择」填满，或点某一格手动选 ──
    ty += 40;
    const need = recipe.material?.count ?? 0;
    const total = this.slots.filter(id => id != null).length;
    const typeName = ITEM_MATERIAL_TYPE[recipe.material?.type]?.name ?? recipe.material?.type ?? '';
    c.add(this.scene.add.text(x + pad, ty,
      `材料：${typeName}材料（Lv${recipe.material?.minLevel ?? 1}及以上）×${need}　已放 ${total}/${need}`, {
        fontSize: '17px', color: total === need ? TEXT_MAIN : TEXT_RED, fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0, 0.5));
    this._smallButton(c, x + w - pad - 60 - 100, ty, 96, '自动选择', true, () => {
      this._autoFillSlots();
      this._render();
    });
    this._smallButton(c, x + w - pad - 50, ty, 96, '清空', false, () => {
      this.slots = this._emptySlots(key);
      this._render();
    });

    ty += 30;
    const slotSize = 104, slotGap = 24;
    this.slots.forEach((id, i) => {
      this._renderSlot(c, i, x + pad + i * (slotSize + slotGap), ty, slotSize);
    });
    if (getEligibleMaterials(this.saveData, key).length === 0) {
      c.add(this.scene.add.text(x + pad, ty + slotSize + 40, '仓库里没有符合条件的材料', {
        fontSize: '15px', color: TEXT_RED, padding: { top: 4 },
      }));
    }

    // ── 打造按钮 ──
    const btnY = y + h - 36;
    const reason = getForgeBlockReason(this.saveData, key, this._slotPicks());
    if (reason) {
      c.add(this.scene.add.text(x + w / 2, btnY - 30, reason, {
        fontSize: '14px', color: TEXT_RED, padding: { top: 3 },
      }).setOrigin(0.5));
    }
    this._bigButton(c, x + w / 2, btnY, '打造', !reason, () => this._doForge());
  }

  /**
   * 一个材料方格（左上角 x, y）：空的显示「＋」，放了材料显示图标 / 等级 / 名称；
   * 点击打开材料选择弹窗，选中的材料放进这一格。
   */
  _renderSlot(c, index, x, y, size) {
    const id = this.slots[index];
    const cx = x + size / 2, cy = y + size / 2;
    const bg = this.scene.add.rectangle(cx, cy, size, size, id != null ? 0x2a2418 : 0xfbf6ea, 1)
      .setStrokeStyle(3, id != null ? PANEL_STROKE : CARD_STROKE, 1)
      .setInteractive({ useHandCursor: true });
    c.add(bg);
    if (id == null) {
      c.add(this.scene.add.text(cx, cy - 8, '＋', {
        fontSize: '34px', color: TEXT_SUB, fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5));
      c.add(this.scene.add.text(cx, cy + 28, '点击选择', {
        fontSize: '12px', color: TEXT_SUB, padding: { top: 3 },
      }).setOrigin(0.5));
    } else {
      const key = this._itemKey(id);
      if (this.scene.textures.exists(key)) {
        const img = game.addFittedImage(this.scene, cx, cy, key, size - 12, size - 12);
        if (img) c.add(img);
      } else {
        c.add(this.scene.add.text(cx, cy, ITEM[id]?.name ?? `物品${id}`, {
          fontSize: '13px', color: '#c8b88a', align: 'center', padding: { top: 3 },
          wordWrap: { width: size - 8, useAdvancedWrap: true },
        }).setOrigin(0.5));
      }
      const lv = getItemLevel(id);
      if (lv != null) {
        c.add(this.scene.add.text(x + size - 4, y + size - 2, `Lv${lv}`, {
          fontSize: '13px', color: '#ffffff', fontStyle: 'bold', padding: { top: 2 },
          stroke: '#000000', strokeThickness: 3,
        }).setOrigin(1, 1));
      }
    }
    c.add(this.scene.add.text(cx, y + size + 14, id != null ? (ITEM[id]?.name ?? `物品${id}`) : `第${index + 1}格`, {
      fontSize: '13px', color: id != null ? TEXT_MAIN : TEXT_SUB, fontStyle: id != null ? 'bold' : 'normal', padding: { top: 3 },
    }).setOrigin(0.5));

    bg.on('pointerover', (ptr) => { bg.setStrokeStyle(3, THEME_COLOR, 1); if (id != null) this._showTip(id, ptr); });
    bg.on('pointermove', (ptr) => this._moveTip(ptr));
    bg.on('pointerout', () => { bg.setStrokeStyle(3, id != null ? PANEL_STROKE : CARD_STROKE, 1); this._hideTip(); });
    bg.on('pointerup', () => {
      if ((this.scene.time?.now ?? 0) < (this._readyAt ?? 0)) return;
      this._openSlotPicker(index);
    });
  }

  /**
   * 材料选择弹窗：列出仓库里所有能用在这条配方上的材料，每种显示「可用」数量
   * （持有数减去其他格子已经放了的数量），点一下放进第 index 格；已放材料的格子可以「移出此格」。
   */
  _openSlotPicker(index) {
    this._closeSlotPicker();
    this._hideTip();
    const { width, height } = this.scene.scale;
    const key = this.recipeKey;
    const recipe = FORGE_RECIPE[key];
    const current = this.slots[index];
    const usedElsewhere = {};
    this.slots.forEach((id, i) => { if (i !== index && id != null) usedElsewhere[id] = (usedElsewhere[id] ?? 0) + 1; });
    const mats = getEligibleMaterials(this.saveData, key)
      .map(m => ({ ...m, free: m.owned - (usedElsewhere[m.id] ?? 0) }));

    const cardW = 96, cardH = 128, gap = 12, pad = 24;
    const cols = Math.max(1, Math.min(6, mats.length));
    const rows = Math.max(1, Math.ceil(mats.length / cols));
    const W = Math.max(420, cols * cardW + (cols - 1) * gap + pad * 2);
    const H = Math.min(height - 60, 70 + rows * cardH + (rows - 1) * gap + 80);

    const overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.5)
      .setDepth(DEPTH + 60).setInteractive();
    overlay.on('pointerup', () => this._closeSlotPicker());
    const modal = this.scene.add.container(width / 2, height / 2).setDepth(DEPTH + 61);
    modal.add(this.scene.add.rectangle(0, 0, W, H, PANEL_BG, 1).setStrokeStyle(3, PANEL_STROKE, 1).setInteractive());
    const typeName = ITEM_MATERIAL_TYPE[recipe?.material?.type]?.name ?? '';
    modal.add(this.scene.add.text(0, -H / 2 + 28,
      `选择材料（第${index + 1}格）　${typeName}材料 Lv${recipe?.material?.minLevel ?? 1}及以上`, {
        fontSize: '17px', color: TEXT_MAIN, fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5));

    if (mats.length === 0) {
      modal.add(this.scene.add.text(0, -10, '仓库里没有符合条件的材料', {
        fontSize: '16px', color: TEXT_RED, padding: { top: 4 },
      }).setOrigin(0.5));
    }
    const gridW = cols * cardW + (cols - 1) * gap;
    mats.forEach((m, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x0 = -gridW / 2 + col * (cardW + gap), y0 = -H / 2 + 56 + row * (cardH + gap);
      if (y0 + cardH > H / 2 - 60) return; // 放不下就不画（一类材料一般不会这么多）
      const on = m.id === current;
      const ok = m.free > 0;
      const bg = this.scene.add.rectangle(x0, y0, cardW, cardH, on ? CARD_BG_ON : (ok ? 0xfbf6ea : 0xe2d9c4), 1)
        .setOrigin(0, 0).setStrokeStyle(on ? 3 : 2, on ? PANEL_STROKE : CARD_STROKE, 1);
      modal.add(bg);
      const icx = x0 + cardW / 2, icy = y0 + 38;
      modal.add(this.scene.add.rectangle(icx, icy, 60, 60, 0x2a2418, 0.9).setStrokeStyle(2, PANEL_STROKE, 1));
      const tex = this._itemKey(m.id);
      if (this.scene.textures.exists(tex)) {
        const img = game.addFittedImage(this.scene, icx, icy, tex, 52, 52);
        if (img) { if (!ok) img.setAlpha(0.45); modal.add(img); }
      }
      const lv = getItemLevel(m.id);
      if (lv != null) {
        modal.add(this.scene.add.text(icx + 28, icy + 28, `Lv${lv}`, {
          fontSize: '12px', color: '#ffffff', fontStyle: 'bold', padding: { top: 2 },
          stroke: '#000000', strokeThickness: 3,
        }).setOrigin(1, 1));
      }
      modal.add(this.scene.add.text(icx, y0 + 86, ITEM[m.id]?.name ?? `物品${m.id}`, {
        fontSize: '13px', color: ok ? TEXT_MAIN : TEXT_SUB, fontStyle: 'bold', padding: { top: 3 },
        align: 'center', wordWrap: { width: cardW - 6, useAdvancedWrap: true },
      }).setOrigin(0.5));
      modal.add(this.scene.add.text(icx, y0 + 110, `可用 ${Math.max(0, m.free)}`, {
        fontSize: '12px', color: ok ? TEXT_GREEN : TEXT_RED, padding: { top: 3 },
      }).setOrigin(0.5));
      if (!ok) return;
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => bg.setStrokeStyle(3, THEME_COLOR, 1));
      bg.on('pointerout', () => bg.setStrokeStyle(on ? 3 : 2, on ? PANEL_STROKE : CARD_STROKE, 1));
      bg.on('pointerup', () => {
        this.slots[index] = m.id;
        this._closeSlotPicker();
        this._render();
      });
    });

    const by = H / 2 - 32;
    const addBtn = (bx, primary, label, onClick) => {
      const b = this.scene.add.rectangle(bx, by, 120, 36, primary ? BTN_BLUE : BTN_OFF, 1)
        .setStrokeStyle(2, primary ? BTN_BLUE_EDGE : 0x8a826e, 1).setInteractive({ useHandCursor: true });
      b.on('pointerover', () => b.setAlpha(0.8));
      b.on('pointerout', () => b.setAlpha(1));
      b.on('pointerup', () => onClick());
      modal.add([b, this.scene.add.text(bx, by, label, {
        fontSize: '15px', color: '#ffffff', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5)]);
    };
    if (current != null) {
      addBtn(-70, true, '移出此格', () => {
        this.slots[index] = null;
        this._closeSlotPicker();
        this._render();
      });
      addBtn(70, false, '取消', () => this._closeSlotPicker());
    } else {
      addBtn(0, false, '取消', () => this._closeSlotPicker());
    }

    this._picker = { overlay, modal };
  }

  _closeSlotPicker() {
    if (!this._picker) return;
    this._picker.modal.destroy(true);
    this._picker.overlay.destroy();
    this._picker = null;
  }

  _smallButton(c, cx, cy, w, label, primary, onClick) {
    const b = this.scene.add.rectangle(cx, cy, w, 30, primary ? BTN_BLUE : BTN_OFF, 1)
      .setStrokeStyle(2, primary ? BTN_BLUE_EDGE : 0x8a826e, 1).setInteractive({ useHandCursor: true });
    b.on('pointerover', () => b.setAlpha(0.8));
    b.on('pointerout', () => b.setAlpha(1));
    b.on('pointerup', () => onClick());
    c.add([b, this.scene.add.text(cx, cy, label, {
      fontSize: '14px', color: '#ffffff', fontStyle: 'bold', padding: { top: 3 },
    }).setOrigin(0.5)]);
  }

  _bigButton(c, cx, cy, label, enabled, onClick) {
    const BW = 160, BH = 42;
    const b = this.scene.add.rectangle(cx, cy, BW, BH, enabled ? BTN_BLUE : BTN_OFF, 1)
      .setStrokeStyle(2, enabled ? BTN_BLUE_EDGE : 0x8a826e, 1);
    c.add([b, this.scene.add.text(cx, cy, label, {
      fontSize: '19px', color: enabled ? '#ffffff' : '#eeeeee', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5)]);
    if (!enabled) return;
    b.setInteractive({ useHandCursor: true });
    b.on('pointerover', () => b.setAlpha(0.8));
    b.on('pointerout', () => b.setAlpha(1));
    b.on('pointerdown', () => b.setAlpha(0.6));
    b.on('pointerup', () => { b.setAlpha(1); onClick(); });
  }

  _doForge() {
    const key = this.recipeKey;
    const result = forgeItem(this.saveData, key, this._slotPicks());
    if (!result.ok) {
      game.showTips(this.scene, result.reason);
      this._render();
      return;
    }
    saveSystem.save();
    this.scene.topInfoBar?.refresh?.(); // 顶部资源栏立即刷新
    game.showTips(this.scene, result.text);
    this.slots = this._emptySlots(key); // 打造完方格清空，需要再点「自动选择」或手动放
    this._renderResources();
    this._render();
  }

  // ── 物品浮窗：名称 + 说明 + 细节参数（和仓库一致）──────────────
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
    addLine(`持有：${owned(this.saveData, id)}`, { fontSize: '13px', color: '#9ec7ff' }, 6);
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
    this._closeSlotPicker();
    this.root?.destroy(true);
    this.overlay?.destroy();
    this.root = null;
    this.overlay = null;
  }
}
