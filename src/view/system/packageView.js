import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { ITEM, ITEM_ORDER, ITEM_CATEGORY, ITEM_MATERIAL_TYPE, getItemPropertyLines, getItemMaterialType } from '../../data/item.js';
import { game, TOP_BAR_H } from '../../system/function.js';
import { get } from '../../system/i18n.js';
import { saveSystem } from '../../system/saveSystem.js';

const DEPTH = 1000;          // 和其它系统面板（InfoSystem 等）同一层级
const TIP_DEPTH = 1100;      // 物品浮窗，盖在面板之上
const MODAL_DEPTH = 1200;    // 使用道具弹窗，盖在面板和浮窗之上
const THEME_COLOR = 0xb8963e;

// 使用道具弹窗的米色卷轴风配色（和副本商店 dungeonShopView.js 保持一致；仓库面板本身仍是黑金配色）
const PANEL_BG      = 0xe9dcb8;   // 弹窗底板
const PANEL_STROKE  = 0x8a6a2a;   // 弹窗描边 / 图标框描边
const CARD_STROKE   = 0xc9b07a;   // 拉条轨道描边
const ICON_BG       = 0x2a2418;   // 图标方框底色（深色，保证图标清晰）
const TEXT_MAIN     = '#3b2a10';  // 主要文字（深棕）
const TEXT_SUB      = '#8a6a2a';  // 次要文字
const BTN_BLUE      = 0x2b4878;   // 主按钮（深蓝）
const BTN_BLUE_EDGE = 0x1a2d50;
const BTN_OFF       = 0xa8a090;   // 次按钮（灰）
// 右侧分类页签（配色和副本商店 dungeonShopView.js 的分类页签一致）
const TAB_ON        = 0xe6c77a;   // 选中的分类页签（金米色）
const TAB_OFF       = 0x2b4878;   // 未选中的分类页签（深蓝）
const TAB_HOVER     = 0x3a5c94;

/**
 * PackageSystem — 仓库（点击底部栏「仓库」打开）
 *
 * 显示物品格子：图标 + 名称，右下角是当前拥有数量；鼠标悬浮显示物品名称 / info / ref。
 *   - GM 模式（saveData.gm === true）：显示 ITEM 里的全部物品，没有拥有的数量显示 0；
 *   - 普通玩家：只显示 saveData.item 里数量 > 0 的物品。
 * 物品定义见 data/item.js，背包存档格式：saveData.item = { [物品编号]: 数量 }。
 *
 * 可在仓库使用的道具（ITEM[id].usableInPackage === true，且拥有数量 > 0）：鼠标放在道具图标所在的方框里
 * （不含下方名称文字）显示 pointer 手型，点击弹出使用窗口——拉条选择使用数量
 * （最左 1 个，拖到最右 = 全部），确认后扣除道具并按 ITEM[id].use 获得对应资源。
 *
 * 右侧竖排一列分类页签（「全部」+ 全部 ITEM_CATEGORY 分类，常驻显示，没有物品的分类也显示；配色同副本商店），点击切换分类。
 * 选中「物产资源」时，物品区域上方额外有一排具体类别按钮（全部 / 动物类 / 农作物类 / 矿物类 / 晶石类 / 文物类，见 ITEM_MATERIAL_TYPE）。
 *
 * 和 InfoSystem 保持同样的接口：构造即打开，close() 播放收起动画后关闭，destroy() 清理显示对象。
 */
export class PackageSystem {
  constructor(scene, saveData) {
    this.scene = scene;
    this.saveData = saveData;
    this._destroyed = false;
    this.tab = 'all';   // 当前分类页签：'all' 或 ITEM_CATEGORY 的 key（重建面板时保留）
    this.matType = 'all'; // 「物产资源」页签里的具体类别：'all' 或 ITEM_MATERIAL_TYPE 的 key
    this._loadAndCreate();
  }

  /** 当前要显示的物品列表：[{ id, def, count }]，按 item.js 配置表的书写顺序（ITEM_ORDER），不按编号大小 */
  _getEntries() {
    const isGm = this.saveData?.gm === true;
    const bag = this.saveData?.item ?? {};
    return ITEM_ORDER
      .map(id => ({ id, def: ITEM[id], count: Math.max(0, Number(bag[id]) || 0) }))
      .filter(e => isGm || e.count > 0);
  }

  /** 右侧页签列表：「全部」+ 全部分类（常驻，按 ITEM_CATEGORY.order 排序）；没写 category 的物品只出现在「全部」里 */
  _getTabs() {
    const cats = Object.entries(ITEM_CATEGORY)
      .sort((a, b) => (a[1].order ?? 0) - (b[1].order ?? 0))
      .map(([key, def]) => ({ key, name: def.name }));
    return [{ key: 'all', name: '全部' }, ...cats];
  }

  /** 切换分类页签：重建面板并回到顶部 */
  _switchTab(key) {
    if (key === this.tab) return;
    this.tab = key;
    this.matType = 'all';
    this._rebuild({ resetScroll: true });
  }

  /** 切换「物产资源」里的具体类别 */
  _switchMatType(key) {
    if (key === this.matType) return;
    this.matType = key;
    this._rebuild({ resetScroll: true });
  }

  _itemKey(id) {
    return `item_${id}`;
  }

  /** 先按需加载要显示的物品图标（和副本选关界面共用 item_${id} 纹理缓存），加载完（或失败）再创建界面 */
  _loadAndCreate() {
    const entries = this._getEntries();
    const toLoad = entries.filter(e => e.def?.image && !this.scene.textures.exists(this._itemKey(e.id)));
    if (toLoad.length === 0) {
      this.create(entries);
      return;
    }

    let loaded = 0;
    const onDone = () => {
      loaded++;
      if (loaded >= toLoad.length) {
        this.scene.load.off('filecomplete', onDone);
        this.scene.load.off('loaderror', onDone);
        if (!this._destroyed) this.create(entries);
      }
    };
    this.scene.load.on('filecomplete', onDone);
    this.scene.load.on('loaderror', onDone); // 素材缺失也继续，用文字兜底
    toLoad.forEach(e => this.scene.load.image(this._itemKey(e.id), e.def.image));
    this.scene.load.start();
  }

  create(allEntries, opts = {}) {
    const { animate = true, scrollY = 0 } = opts;
    // 分类页签常驻；「物产资源」再按具体类别（ITEM_MATERIAL_TYPE）筛选
    const tabs = this._getTabs();
    if (!tabs.some(t => t.key === this.tab)) this.tab = 'all';
    const showMatTypes = this.tab === 'material';
    let entries = this.tab === 'all' ? allEntries : allEntries.filter(e => e.def?.category === this.tab);
    if (showMatTypes && this.matType !== 'all') entries = entries.filter(e => getItemMaterialType(e.id) === this.matType);
    const { width, height } = this.scene.scale;
    const centerX = width / 2;
    const centerY = height / 2;
    const isGm = this.saveData?.gm === true;

    // ====== 主容器 ======
    this.container = this.scene.add.container(centerX, centerY);
    this.container.setScale(0);
    this.container.setDepth(DEPTH);

    // 面板尺寸：避开底部栏（和 InfoSystem 同样的留白算法）
    const bottomMargin = Math.max(120, height / 6) + 5;
    const topMargin = TOP_BAR_H + 10; // 顶部让给常驻的资源条
    const panelH = height - topMargin - bottomMargin;
    const panelW = Math.min(width * 0.8, 920);
    // InfoSystem 的图片是以屏幕中心为基准整体居中的，这里面板中心也取可用区域的中心
    const offsetY = (topMargin - bottomMargin) / 2;
    this.container.y = centerY + offsetY;
    const panelCenterY = centerY + offsetY;

    const bg = this.scene.add.rectangle(0, 0, panelW, panelH, 0x12111e, 0.97)
      .setStrokeStyle(3, THEME_COLOR, 1);
    this.container.add(bg);

    // 标题
    this.container.add(this.scene.add.text(0, -panelH / 2 + 34, '仓库', {
      fontSize: '28px', color: '#ffcc00', fontStyle: 'bold', fontFamily: 'serif',
      stroke: '#3a2000', strokeThickness: 4, padding: { top: 6 },
    }).setOrigin(0.5));

    // 分隔线
    this.container.add(this.scene.add.rectangle(0, -panelH / 2 + 66, panelW - 48, 2, THEME_COLOR, 0.6));

    // ====== 物品格子区域（可滚动）======
    const pad = 24;
    const areaLeft = -panelW / 2 + pad;
    const MAT_ROW_H = 44;   // 「物产资源」的具体类别按钮行高度
    const matRowTop = -panelH / 2 + 80;
    const areaTop = matRowTop + (showMatTypes ? MAT_ROW_H : 0);
    const areaBottom = panelH / 2 - 20;
    const areaH = areaBottom - areaTop;
    const scrollbarW = 8;
    // 右侧竖排的分类页签占一列，物品区域和滚动条整体让出这一列
    const tabW = 110, tabH = 40, tabGap = 6, tabMargin = 14;
    const tabColW = tabW + tabMargin;
    const areaW = panelW - pad * 2 - scrollbarW - 6 - tabColW;

    const boxSize = 76, cellW = 100, cellH = 124;
    const cols = Math.max(1, Math.floor(areaW / cellW));
    const gridW = cols * cellW;
    const gridLeft = areaLeft + (areaW - gridW) / 2; // 格子整体在可用宽度内居中

    this.contentContainer = this.scene.add.container(0, 0);
    this.container.add(this.contentContainer);

    // 「物产资源」：物品区域上方的具体类别按钮（全部 / 动物类 / 农作物类 / …），选中的金米色、其余深蓝
    if (showMatTypes) {
      const types = [['all', '全部'], ...Object.entries(ITEM_MATERIAL_TYPE).map(([k, m]) => [k, m.name])];
      const bw = 84, bh = 32, bg2 = 8;
      const rowW = types.length * bw + (types.length - 1) * bg2;
      let bx = areaLeft + (areaW - rowW) / 2 + bw / 2;
      const by = matRowTop + bh / 2;
      types.forEach(([key, name]) => {
        const on = key === this.matType;
        const r = this.scene.add.rectangle(bx, by, bw, bh, on ? TAB_ON : TAB_OFF, 1)
          .setStrokeStyle(2, on ? PANEL_STROKE : BTN_BLUE_EDGE, 1);
        const t = this.scene.add.text(bx, by, name, {
          fontSize: '14px', color: on ? TEXT_MAIN : '#f0e6cc', fontStyle: 'bold', padding: { top: 3 },
        }).setOrigin(0.5);
        this.container.add([r, t]);
        if (!on) {
          r.setInteractive({ useHandCursor: true });
          r.on('pointerover', () => r.setFillStyle(TAB_HOVER, 1));
          r.on('pointerout', () => r.setFillStyle(TAB_OFF, 1));
          r.on('pointerdown', () => this._switchMatType(key));
        }
        bx += bw + bg2;
      });
    }

    if (entries.length === 0) {
      this.contentContainer.add(this.scene.add.text(areaLeft + areaW / 2, areaTop + areaH / 2 - 20, this.tab === 'all' ? '仓库空空如也' : '暂无物品', {
        fontSize: '20px', color: '#888888', padding: { top: 6 },
      }).setOrigin(0.5));
    }

    entries.forEach((e, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const cx = gridLeft + col * cellW + cellW / 2;
      const top = areaTop + row * cellH + 6;
      this._createCell(e, cx, top, boxSize, cellW, cellH, isGm);
    });

    const rows = Math.ceil(entries.length / cols);
    const contentH = rows * cellH + 6;

    // ====== 遮罩 + 滚动 ======
    this.scrollY = 0;
    this.maxScrollY = Math.max(0, contentH - areaH);
    // 遮罩用世界坐标（面板弹出动画结束后和容器位置一致）
    const maskShape = this.scene.make.graphics();
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(
      centerX + areaLeft - 4,
      panelCenterY + areaTop - 2,
      areaW + 8,
      areaH + 4,
    );
    this.contentContainer.setMask(maskShape.createGeometryMask());
    this._maskShape = maskShape;
    // 可视区域（世界坐标）：被遮罩藏起来的格子依然能收到点击，点击时要判断指针是否在这里面
    this._viewRect = {
      x: centerX + areaLeft - 4, y: panelCenterY + areaTop - 2, w: areaW + 8, h: areaH + 4,
    };

    if (this.maxScrollY > 0) {
      this._scrollbar = {
        x: panelW / 2 - pad - tabColW - scrollbarW / 2 + 2,
        top: areaTop,
        h: areaH,
        w: scrollbarW,
        thumbH: Math.max(30, areaH * (areaH / contentH)),
      };
      this._scrollGfx = this.scene.add.graphics();
      this.container.add(this._scrollGfx);
      this._drawScrollbar();

      this._wheelHandler = (pointer, objs, dx, dy) => {
        if (this._destroyed || !this.container) return;
        // 只有指针在面板范围内才滚动
        const inPanel = Math.abs(pointer.x - centerX) <= panelW / 2
          && Math.abs(pointer.y - panelCenterY) <= panelH / 2;
        if (!inPanel) return;
        this.scrollY = Phaser.Math.Clamp(this.scrollY + (dy > 0 ? 1 : -1) * 48, 0, this.maxScrollY);
        this.contentContainer.y = -this.scrollY;
        this._drawScrollbar();
      };
      this.scene.input.on('wheel', this._wheelHandler);
    }

    // ====== 右侧分类页签（竖着一列）======
    // 选中的金米色、未选中的深蓝（和副本商店一致）；点击切换分类，回到顶部
    const tabX = panelW / 2 - pad - tabW / 2;
    tabs.forEach((tab, i) => {
      const ty = matRowTop + i * (tabH + tabGap) + tabH / 2; // 页签位置固定，不随「物产资源」的类别按钮行下移
      const on = tab.key === this.tab;
      const tbg = this.scene.add.rectangle(tabX, ty, tabW, tabH, on ? TAB_ON : TAB_OFF, 1)
        .setStrokeStyle(2, on ? PANEL_STROKE : BTN_BLUE_EDGE, 1);
      const ttxt = this.scene.add.text(tabX, ty, tab.name, {
        fontSize: '17px', color: on ? TEXT_MAIN : '#f0e6cc', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      this.container.add([tbg, ttxt]);
      if (on) return;
      tbg.setInteractive({ useHandCursor: true });
      tbg.on('pointerover', () => tbg.setFillStyle(TAB_HOVER, 1));
      tbg.on('pointerout', () => tbg.setFillStyle(TAB_OFF, 1));
      tbg.on('pointerdown', () => this._switchTab(tab.key));
    });

    // ====== 关闭按钮 ======
    const closeBtn = this.scene.add.container(panelW / 2 - 30, -panelH / 2 + 30);
    const closeBg = this.scene.add.circle(0, 0, 20, 0xff0000, 0.8);
    const closeIcon = this.scene.add.text(0, 0, '×', { fontSize: '32px', color: '#fff' }).setOrigin(0.5, 0.5);
    closeBtn.add([closeBg, closeIcon]);
    closeBg.setInteractive({ useHandCursor: true });
    closeBg.on('pointerdown', () => this.close());
    this.container.add(closeBtn);

    // 恢复滚动位置（使用道具后刷新时）
    if (scrollY > 0 && this.maxScrollY > 0) {
      this.scrollY = Math.min(scrollY, this.maxScrollY);
      this.contentContainer.y = -this.scrollY;
      this._drawScrollbar();
    }

    // ====== 弹出动画 ======
    if (!animate) {
      this.container.setScale(1);
      return;
    }
    this.scene.tweens.add({
      targets: this.container,
      scale: 1,
      duration: 500,
      ease: 'Back.out',
    });
  }

  /** 重建面板（使用道具后数量变化 / 道具用完消失），不播放弹出动画，保留滚动位置 */
  _rebuild(opts = {}) {
    const scrollY = opts.resetScroll ? 0 : (this.scrollY ?? 0);
    this._hideItemTip();
    if (this._wheelHandler) {
      this.scene.input.off('wheel', this._wheelHandler);
      this._wheelHandler = null;
    }
    this._maskShape?.destroy();
    this._maskShape = null;
    this.container?.destroy();
    this.container = null;
    this._scrollGfx = null;
    this._scrollbar = null;
    this.create(this._getEntries(), { animate: false, scrollY });
  }

  _inView(ptr) {
    const v = this._viewRect;
    return !!v && ptr.x >= v.x && ptr.x <= v.x + v.w && ptr.y >= v.y && ptr.y <= v.y + v.h;
  }

  /** 单个物品格：底框 + 图标 + 右下角数量 + 下方名称 + 悬浮浮窗 */
  _createCell(entry, cx, top, boxSize, cellW, cellH, isGm) {
    const { id, def, count } = entry;
    const c = this.contentContainer;
    const owned = count > 0;
    const boxCy = top + boxSize / 2;

    c.add(this.scene.add.rectangle(cx, boxCy, boxSize, boxSize, 0x1e1d2e, 0.95)
      .setStrokeStyle(2, owned ? 0xb8963e : 0x555544, owned ? 0.9 : 0.7));

    const key = this._itemKey(id);
    if (this.scene.textures.exists(key)) {
      const img = game.addFittedImage(this.scene, cx, boxCy, key, boxSize - 10, boxSize - 10);
      if (img) c.add(img);
    } else {
      c.add(this.scene.add.text(cx, boxCy, def?.name ?? `物品${id}`, {
        fontSize: '12px', color: '#8a7a5a', align: 'center', padding: { top: 4 },
        wordWrap: { width: boxSize - 8 },
      }).setOrigin(0.5));
    }

    // 数量：图标右下角，黑底白边描边保证看得清
    c.add(this.scene.add.text(cx + boxSize / 2 - 4, boxCy + boxSize / 2 - 2, `${count}`, {
      fontSize: '15px', color: owned ? '#ffffff' : '#999999', fontStyle: 'bold', padding: { top: 2 },
      stroke: '#000000', strokeThickness: 3,
    }).setOrigin(1, 1));

    // 名称
    c.add(this.scene.add.text(cx, top + boxSize + 16, def?.name ?? `物品${id}`, {
      fontSize: '13px', color: owned ? '#f0e6cc' : '#888888', align: 'center', padding: { top: 4 },
      wordWrap: { width: cellW - 8 },
    }).setOrigin(0.5, 0));

    // 透明命中区域：只覆盖道具图标所在的方框（不含下方名称文字），悬浮显示名称 / info / ref；
    // 可在仓库使用的道具（拥有时）在方框里显示 pointer 手型，点击弹出使用窗口
    const usable = owned && def?.usableInPackage === true;
    const hit = this.scene.add.rectangle(cx, boxCy, boxSize, boxSize, 0, 0)
      .setInteractive({ useHandCursor: usable });
    hit.on('pointerover', (ptr) => { if (this._inView(ptr)) this._showItemTip(def, id, ptr); });
    hit.on('pointermove', (ptr) => this._moveItemTip(ptr));
    hit.on('pointerout', () => this._hideItemTip());
    if (usable) {
      hit.on('pointerup', (ptr) => {
        if (!this._inView(ptr)) return; // 被滚出可视区（遮罩藏起来）的格子不响应
        this._showUseModal(id);
      });
    }
    c.add(hit);
  }

  // ── 使用道具 ──────────────────────────────────

  /** 使用一个道具获得的资源文字，例如「财富×10」 */
  _useEffectText(def, n) {
    const res = def?.use?.resource ?? {};
    const parts = Object.entries(res).map(([k, v]) => `${get.translation(k)}×${v * n}`);
    return parts.length > 0 ? parts.join('、') : '无';
  }

  /**
   * 使用道具弹窗：图标 + 名称、拉条选择数量（最左 1 个，最右 = 拥有的全部）、获得资源预览、确认 / 取消。
   */
  _showUseModal(id) {
    this._closeUseModal();
    this._hideItemTip();
    const def = ITEM[id];
    const owned = Math.max(0, Number(this.saveData?.item?.[id]) || 0);
    if (!def || owned <= 0) return;

    const { width, height } = this.scene.scale;
    const W = 420, H = 300;
    const overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.3)
      .setDepth(MODAL_DEPTH).setInteractive();
    const modal = this.scene.add.container(width / 2, height / 2).setDepth(MODAL_DEPTH + 1);
    modal.add(this.scene.add.rectangle(0, 0, W, H, PANEL_BG, 1).setStrokeStyle(3, PANEL_STROKE, 1));

    modal.add(this.scene.add.text(0, -H / 2 + 26, '使用道具', {
      fontSize: '20px', color: TEXT_SUB, fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));

    // 图标 + 名称 + 拥有数量
    const iconSize = 56, iconX = -W / 2 + 40 + iconSize / 2, iconY = -H / 2 + 88;
    modal.add(this.scene.add.rectangle(iconX, iconY, iconSize, iconSize, ICON_BG, 0.95)
      .setStrokeStyle(2, PANEL_STROKE, 1));
    const key = this._itemKey(id);
    if (this.scene.textures.exists(key)) {
      const img = game.addFittedImage(this.scene, iconX, iconY, key, iconSize - 8, iconSize - 8);
      if (img) modal.add(img);
    }
    modal.add(this.scene.add.text(iconX + iconSize / 2 + 16, iconY - 12, def.name, {
      fontSize: '18px', color: TEXT_MAIN, fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0, 0.5));
    modal.add(this.scene.add.text(iconX + iconSize / 2 + 16, iconY + 14, `拥有 ${owned} 个`, {
      fontSize: '14px', color: TEXT_SUB, padding: { top: 4 },
    }).setOrigin(0, 0.5));

    // 使用数量 + 获得预览（随拉条刷新）
    const countText = this.scene.add.text(0, -2, '', {
      fontSize: '17px', color: TEXT_MAIN, fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    const gainText = this.scene.add.text(0, 24, '', {
      fontSize: '14px', color: '#2b4878', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    modal.add([countText, gainText]);

    // 拉条：最左 = 1 个，最右 = 全部（owned 个）
    const trackW = 300, trackY = 62, trackX0 = -trackW / 2;
    const track = this.scene.add.rectangle(0, trackY, trackW, 8, 0xd6c79e, 1).setStrokeStyle(1, CARD_STROKE, 1);
    const fill = this.scene.add.rectangle(trackX0, trackY, 0, 8, BTN_BLUE, 1).setOrigin(0, 0.5);
    const thumb = this.scene.add.circle(trackX0, trackY, 11, 0xf6eedb, 1).setStrokeStyle(3, BTN_BLUE, 1);
    modal.add(this.scene.add.text(trackX0, trackY + 20, '1', {
      fontSize: '12px', color: TEXT_SUB, padding: { top: 2 },
    }).setOrigin(0.5, 0));
    modal.add(this.scene.add.text(trackX0 + trackW, trackY + 20, `${owned}`, {
      fontSize: '12px', color: TEXT_SUB, padding: { top: 2 },
    }).setOrigin(0.5, 0));
    modal.add([track, fill, thumb]);

    let amount = 1;
    const setAmount = (n) => {
      amount = Phaser.Math.Clamp(Math.round(n), 1, owned);
      const ratio = owned > 1 ? (amount - 1) / (owned - 1) : 0;
      thumb.x = trackX0 + trackW * ratio;
      fill.width = trackW * ratio;
      countText.setText(`使用数量：${amount}`);
      gainText.setText(`将获得：${this._useEffectText(def, amount)}`);
    };
    // 把指针的世界 x 换算成数量
    const amountAtPointer = (ptr) => {
      const localX = ptr.x - modal.x - trackX0;
      const ratio = Phaser.Math.Clamp(localX / trackW, 0, 1);
      return 1 + ratio * (owned - 1);
    };
    setAmount(1);

    if (owned > 1) {
      thumb.setInteractive({ useHandCursor: true, draggable: true });
      this.scene.input.setDraggable(thumb);
      thumb.on('drag', (ptr) => setAmount(amountAtPointer(ptr)));
      // 点击拉条轨道也可以直接跳到对应数量
      const trackHit = this.scene.add.rectangle(0, trackY, trackW + 22, 26, 0, 0)
        .setInteractive({ useHandCursor: true });
      trackHit.on('pointerdown', (ptr) => setAmount(amountAtPointer(ptr)));
      modal.addAt(trackHit, modal.list.indexOf(track));
    }

    // 确认 / 取消
    // 按钮和副本商店一致：主按钮深蓝底白字，次按钮灰底
    const addBtn = (x, primary, label, onClick) => {
      const by = H / 2 - 34, BW = 120, BH = 38;
      const btn = this.scene.add.rectangle(x, by, BW, BH, primary ? BTN_BLUE : BTN_OFF, 1)
        .setStrokeStyle(2, primary ? BTN_BLUE_EDGE : 0x8a826e, 1);
      btn.setInteractive({ useHandCursor: true });
      btn.on('pointerover', () => btn.setAlpha(0.8));
      btn.on('pointerout', () => btn.setAlpha(1));
      btn.on('pointerdown', () => btn.setAlpha(0.6));
      btn.on('pointerup', () => { btn.setAlpha(1); onClick(); });
      modal.add([btn, this.scene.add.text(x, by, label, {
        fontSize: '16px', color: '#ffffff', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5)]);
    };
    addBtn(-70, true, '确认', () => {
      const n = amount;
      this._closeUseModal();
      this._useItem(id, n);
    });
    addBtn(70, false, '取消', () => this._closeUseModal());

    this._useModal = { overlay, modal };
  }

  _closeUseModal() {
    if (!this._useModal) return;
    this._useModal.modal.destroy(true);
    this._useModal.overlay.destroy();
    this._useModal = null;
  }

  /** 使用 n 个道具：扣除数量、按 ITEM[id].use 获得资源、存档、刷新顶栏和仓库 */
  _useItem(id, n) {
    const def = ITEM[id];
    const bag = this.saveData.item ?? (this.saveData.item = {});
    const owned = Math.max(0, Number(bag[id]) || 0);
    n = Math.min(Math.max(1, Math.floor(n)), owned);
    if (!def?.usableInPackage || n <= 0) return;

    bag[id] = owned - n;
    if (bag[id] <= 0) delete bag[id];

    const res = this.saveData.resource ?? (this.saveData.resource = {});
    for (const [k, v] of Object.entries(def.use?.resource ?? {})) {
      res[k] = (res[k] ?? 0) + v * n;
    }

    saveSystem.save();
    this.scene.topInfoBar?.refresh?.();
    game.showTips?.(this.scene, `使用了${def.name}×${n}，获得${this._useEffectText(def, n)}`);
    this._rebuild();
  }

  _drawScrollbar() {
    const g = this._scrollGfx, s = this._scrollbar;
    if (!g || !s) return;
    g.clear();
    g.fillStyle(0xffffff, 0.12);
    g.fillRoundedRect(s.x - s.w / 2, s.top, s.w, s.h, s.w / 2);
    const ratio = this.maxScrollY > 0 ? this.scrollY / this.maxScrollY : 0;
    const thumbY = s.top + (s.h - s.thumbH) * ratio;
    g.fillStyle(THEME_COLOR, 0.85);
    g.fillRoundedRect(s.x - s.w / 2, thumbY, s.w, s.thumbH, s.w / 2);
  }

  // ── 物品浮窗：名称（金色加粗）+ info + 细节参数（属性 / 类别等）+ ref，空字段不显示 ──────────────
  _showItemTip(def, id, ptr) {
    this._hideItemTip();
    const W = 240, pad = 10;
    const tip = this.scene.add.container(0, 0).setDepth(TIP_DEPTH);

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
    // 细节参数（ITEM[id].property，如属性 / 类别），每项一行
    const propLines = getItemPropertyLines(id);
    if (propLines.length > 0) addLine(propLines.join('\n'), { fontSize: '13px', color: '#e6c77a' }, 6);
    if (def?.ref) addLine(def.ref, { fontSize: '13px', color: '#9ec7ff' }, 6);

    const H = ty - 6 + pad;
    bg.setSize(W, H);
    tip._w = W; tip._h = H;
    this._itemTip = tip;
    this._moveItemTip(ptr);
  }

  _moveItemTip(ptr) {
    const tip = this._itemTip;
    if (!tip) return;
    const { width, height } = this.scene.scale;
    let tx = ptr.x + 16, ty = ptr.y + 16;
    if (tx + tip._w > width - 8) tx = ptr.x - 16 - tip._w;
    if (ty + tip._h > height - 8) ty = ptr.y - 16 - tip._h;
    tip.setPosition(Math.max(8, tx), Math.max(8, ty));
  }

  _hideItemTip() {
    if (this._itemTip) { this._itemTip.destroy(true); this._itemTip = null; }
  }

  close() {
    this._closeUseModal();
    this._hideItemTip();
    if (this.container) {
      this.scene.tweens.add({
        targets: this.container,
        scale: 0,
        duration: 200,
        onComplete: () => {
          this.destroy();
          if (this.scene.closeCurrentSystem) this.scene.closeCurrentSystem();
        },
      });
    }
  }

  destroy() {
    this._destroyed = true;
    this._closeUseModal();
    this._hideItemTip();
    if (this._wheelHandler) {
      this.scene.input.off('wheel', this._wheelHandler);
      this._wheelHandler = null;
    }
    this._maskShape?.destroy();
    this._maskShape = null;
    if (this.container) {
      this.container.destroy();
      this.container = null;
    }
  }
}