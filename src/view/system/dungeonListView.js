import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { DUNGEON } from '../../data/dungeon.js';
import { ITEM, getItemPropertyLines } from '../../data/item.js';
import {
  DungeonSelector, getDungeonLockReason, getDungeonChallengeBlockReason, getDungeonTurnLimit, getDungeonChallengedThisTurn,
} from './dungeonSelector.js';
import { DungeonShopView } from './dungeonShopView.js';
import { game, TOP_BAR_H } from '../../system/function.js';

const DEPTH = 1800;
const BG_COLOR = 0x0d0d1a;
const THEME_COLOR = 0xb8963e;

// UI 素材纹理 key
// - 标题牌：assets/ui_dungeon/header.png（副本专用，运行时按需加载）
// - 关闭按钮：和学派界面共用 assets/ui_academy/close.png，key 与 academyView.js 保持一致，
//   这样学派界面已经加载过的话这里直接复用，不会重复加载
// 关卡列表外框里一次显示的关卡数，超出部分通过滚动条查看
const LIST_VISIBLE_ROWS = 5;
// 详情面板里 intro 剧情介绍固定显示的行数，超出时出现滚动条
const INTRO_VISIBLE_LINES = 3;

const HEADER_KEY = 'dungeon_header';
const HEADER_PATH = 'assets/ui_dungeon/header.png';
const CLOSE_KEY = 'academy_close';
const CLOSE_PATH = 'assets/ui_academy/close.png';
// 整屏背景图：assets/background/dungeon.png（运行时按需加载，缺失时退回纯色底）
const BG_KEY = 'dungeon_bg';
const BG_PATH = 'assets/background/dungeon.png';

/**
 * DungeonListView —— 副本选关界面
 *
 * 版式参考"选关 + 详情"的经典三栏布局：
 *   左栏：当前选中关卡的大图（固定宽3:高4）+ 关卡名
 *   中栏：关卡列表（外框内固定显示5个，超出时右侧滚动条/滚轮滚动；点击切换选中的关卡）
 *   右栏：关卡详情（名称/等级/简介/敌方阵容/通关奖励）+ "开始挑战"按钮
 * 右上角（关闭按钮左侧）是「副本商店」入口，进入 DungeonShopView，关闭商店后回到本界面并保持选中的关卡。
 *
 * 暂时没有素材/功能的部分一律不做：队伍配置（点"开始挑战"后直接进入选兵出战面板
 * DungeonSelector，不再单独配置队伍）、掉落物。
 *
 * 关卡数据全部来自 data/dungeon.js 的 DUNGEON，以后往里加关卡会自动出现在列表里：
 *   - level（可选）：关卡等级，缺省时用在列表里的序号
 *   - des（可选）：关卡简介文字，缺省时不显示简介
 *   - reward（可选）：通关奖励 { [物品编号]: 数量 }，物品定义见 data/item.js，缺省时不显示奖励栏
 */
export class DungeonListView {
  /**
   * @param {string|number} [selectedId] - 初始选中的关卡（从战斗返回时用来恢复到刚才的关卡），缺省选第一关
   */
  constructor(scene, saveData, selectedId = null) {
    this.scene = scene;
    this.saveData = saveData;
    this.entries = Object.entries(DUNGEON);
    const wanted = selectedId != null ? String(selectedId) : null;
    // 初始选中的关卡必须存在且已解锁（未解锁的关卡不能被选中），否则退回第一关
    this.selectedId = this.entries.some(([k]) => k === wanted) && !getDungeonLockReason(saveData, wanted)
      ? wanted
      : (this.entries.length > 0 ? this.entries[0][0] : null);
    this.listScroll = 0; // 关卡列表当前滚动位置（像素）
    this._loadAndBuild();
  }

  /** 关卡 id 对应的"等级"：优先取 data.level，否则用列表序号（从1开始） */
  _levelOf(id) {
    const idx = this.entries.findIndex(([k]) => k === id);
    return DUNGEON[id]?.level ?? (idx + 1);
  }

  /** 奖励物品图标的纹理 key（和其他界面共用同一份物品贴图缓存） */
  _itemKey(itemId) {
    return `item_${itemId}`;
  }

  /** 敌方单位头像的纹理 key——和 DungeonSelector/BattleSystem 里 boss 的 soldier_${name} 完全一致，可共用缓存 */
  _bossKey(id, unitKey) {
    return `soldier_dungeon_${id}_${unitKey}`;
  }

  /**
   * 运行时按需加载本界面用到的所有贴图（比照 battleSystem.js 的 _loadAssetsAndBuild）：
   * 标题牌、关闭按钮（共用学派素材）、各关卡缩略图 dungeon_select_${id}、各关卡敌方单位头像。
   * 全部已存在则跳过加载直接构建；加载失败（素材缺失）也继续构建，由各处的兜底样式处理。
   */
  _loadAndBuild() {
    const keysToLoad = [];
    const pathMap = {};
    const need = (key, path) => {
      if (!path || pathMap[key] || this.scene.textures.exists(key)) return;
      keysToLoad.push(key);
      pathMap[key] = path;
    };

    need(BG_KEY, BG_PATH);
    need(HEADER_KEY, HEADER_PATH);
    need(CLOSE_KEY, CLOSE_PATH);
    this.entries.forEach(([id, data]) => {
      need(`dungeon_select_${id}`, data.image);
      Object.entries(data.units ?? {}).forEach(([unitKey, u]) => need(this._bossKey(id, unitKey), u.image));
    });
    // 通关奖励物品图标（物品定义见 data/item.js 的 ITEM[id].image）
    this.entries.forEach(([, data]) => {
      Object.keys(data.reward ?? {}).forEach(itemId => need(this._itemKey(itemId), ITEM[itemId]?.image));
    });

    if (keysToLoad.length === 0) {
      this._build();
      return;
    }

    const { width, height } = this.scene.scale;
    const overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.75)
      .setDepth(DEPTH + 100).setInteractive();
    const barW = 320, barH = 16;
    const barBg = this.scene.add.rectangle(width / 2, height / 2 + 20, barW, barH, 0x333333, 1).setDepth(DEPTH + 101);
    const barFg = this.scene.add.rectangle(width / 2 - barW / 2, height / 2 + 20, 0, barH, THEME_COLOR, 1)
      .setOrigin(0, 0.5).setDepth(DEPTH + 102);
    const loadTxt = this.scene.add.text(width / 2, height / 2 - 10, '加载中...', {
      fontSize: '18px', color: '#f0e6cc', padding: { top: 4 },
    }).setOrigin(0.5).setDepth(DEPTH + 101);
    const destroyLoader = () => { overlay.destroy(); barBg.destroy(); barFg.destroy(); loadTxt.destroy(); };

    let loaded = 0;
    const onDone = () => {
      loaded++;
      barFg.setDisplaySize(Math.max(1, barW * (loaded / keysToLoad.length)), barH);
      if (loaded >= keysToLoad.length) {
        this.scene.load.off('filecomplete', onDone);
        this.scene.load.off('loaderror', onDone);
        destroyLoader();
        this._build();
      }
    };
    this.scene.load.on('filecomplete', onDone);
    this.scene.load.on('loaderror', onDone); // 加载失败也继续，不卡死

    keysToLoad.forEach(k => this.scene.load.image(k, pathMap[k]));
    this.scene.load.start();
  }

  _build() {
    const { width, height } = this.scene.scale;

    this.overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.85)
      .setDepth(DEPTH).setInteractive();
    this.root = this.scene.add.container(0, 0).setDepth(DEPTH + 1);

    // 背景：有背景图时按"cover"等比缩放铺满全屏（不拉伸变形，超出部分被屏幕裁掉），
    // 再叠一层半透明黑色遮罩保证上面的文字清晰；没有背景图时退回纯色底
    this.root.add(this.scene.add.rectangle(width / 2, height / 2, width, height, BG_COLOR, 1));
    if (this.scene.textures.exists(BG_KEY)) {
      const bgImg = this.scene.add.image(width / 2, height / 2, BG_KEY).setOrigin(0.5);
      bgImg.setScale(Math.max(width / bgImg.width, height / bgImg.height));
      this.root.add(bgImg);
      this.root.add(this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.3));
    }

    this._buildHeader();
    const closeW = this._buildCloseButton(width);
    this._buildShopButton(width - closeW - 24);

    // 会随选中关卡变化而重建的部分（左栏大图、列表高亮、右栏详情）放进这个子容器
    this.dynContainer = this.scene.add.container(0, 0);
    this.root.add(this.dynContainer);

    this._renderAll();

    // 鼠标滚轮滚动关卡列表
    this._wheelHandler = (pointer, objs, dx, dy) => this._onWheel(pointer, objs, dx, dy);
    this.scene.input.on('wheel', this._wheelHandler);
  }

  /** 标题牌（assets/ui_dungeon/header.png）：纯装饰，只按目标高度等比缩放，素材缺失则退回文字标题 */
  _buildHeader() {
    if (this.scene.textures.exists(HEADER_KEY)) {
      const header = this.scene.add.image(0, TOP_BAR_H, HEADER_KEY).setOrigin(0, 0);
      header.setScale(84 / header.height);
      this.root.add(header);
      return;
    }
    this.root.add(this.scene.add.text(24, 30 + TOP_BAR_H, '副本', {
      fontSize: '28px', color: '#f0e6cc', fontStyle: 'bold', fontFamily: 'serif', padding: { top: 4 },
    }));
  }

  /**
   * 关闭按钮：和学派界面共用 assets/ui_academy/close.png，素材缺失时退回文字按钮"退出"。
   * 返回按钮占用的宽度，供右上角「副本商店」按钮排在它左侧。
   */
  _buildCloseButton(width) {
    if (this.scene.textures.exists(CLOSE_KEY)) {
      const closeBtn = this.scene.add.image(width, TOP_BAR_H, CLOSE_KEY).setOrigin(1, 0);
      closeBtn.setScale(60 / closeBtn.height);
      closeBtn.setInteractive({ useHandCursor: true });
      closeBtn.on('pointerover', () => closeBtn.setAlpha(0.85));
      closeBtn.on('pointerout', () => closeBtn.setAlpha(1));
      closeBtn.on('pointerdown', () => this.destroy());
      this.root.add(closeBtn);
      return closeBtn.displayWidth;
    }
    const closeBtn = this.scene.add.text(width - 50, 40 + TOP_BAR_H, '退出', {
      fontSize: '20px', backgroundColor: '#cc0000', color: '#ffffff', padding: { x: 10, y: 5, top: 4 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.destroy());
    this.root.add(closeBtn);
    return 100;
  }

  /** 右上角「副本商店」按钮（右边缘对齐到 right），点击进入副本商店 */
  _buildShopButton(right) {
    const BW = 140, BH = 40, cx = right - BW / 2, cy = 34 + TOP_BAR_H;
    let btn;
    if (this.scene.textures.exists('common_btn')) {
      btn = this.scene.add.image(cx, cy, 'common_btn').setDisplaySize(BW, BH);
    } else {
      btn = this.scene.add.rectangle(cx, cy, BW, BH, THEME_COLOR, 1).setStrokeStyle(2, 0x6a4a10, 1);
    }
    btn.setInteractive({ useHandCursor: true });
    const txt = this.scene.add.text(cx, cy, '副本商店', {
      fontSize: '18px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    btn.on('pointerover', () => btn.setAlpha(0.8));
    btn.on('pointerout', () => btn.setAlpha(1));
    btn.on('pointerdown', () => btn.setAlpha(0.6));
    btn.on('pointerup', () => { btn.setAlpha(1); this._openShop(); });
    this.root.add([btn, txt]);
  }

  /** 打开副本商店：先关闭本界面，商店关闭后重新打开并保持当前选中的关卡 */
  _openShop() {
    const { scene, saveData } = this;
    const selectedId = this.selectedId;
    this.destroy();
    new DungeonShopView(scene, saveData, {
      onClose: () => new DungeonListView(scene, saveData, selectedId),
    });
  }

  /** 整体重绘：切换选中关卡时调用（销毁动态子容器的全部内容后按 this.selectedId 重建） */
  _renderAll() {
    this._hideItemTip();
    this.dynContainer.removeAll(true);
    const { width, height } = this.scene.scale;

    // 三栏布局：左栏大图 | 中栏列表 | 右栏详情
    const top = 110 + TOP_BAR_H;
    const bottom = height - 30;
    const margin = 40, gap = 24;

    const leftW = 210;                         // 左栏：宽3:高4 → 高 280
    const leftX = margin;
    const listW = 240;
    const listX = leftX + leftW + gap;
    const panelX = listX + listW + gap;
    const panelW = width - margin - panelX;

    this._renderBigCard(leftX, top, leftW);
    this._renderLevelList(listX, top, listW);
    this._renderDetailPanel(panelX, top, panelW, bottom - top);
  }

  /** 左栏：选中关卡的大图（固定3:4）+ 顶部等级徽标 + 底部名称横幅 */
  _renderBigCard(x, y, w) {
    const id = this.selectedId;
    if (id == null) return;
    const data = DUNGEON[id];
    const h = w / 3 * 4;
    const c = this.dynContainer;

    c.add(this.scene.add.rectangle(x + w / 2, y + h / 2, w + 8, h + 8, 0x1e1d2e, 0.95)
      .setStrokeStyle(2, 0xb8963e, 1));

    const imgKey = `dungeon_select_${id}`;
    if (this.scene.textures.exists(imgKey)) {
      // 大图缩小显示：走 mip 纹理去锯齿（见 function.js addFittedImage）
      c.add(game.addFittedImage(this.scene, x + w / 2, y + h / 2, imgKey, w, h));
    } else {
      c.add(this.scene.add.rectangle(x + w / 2, y + h / 2, w, h, 0x333333, 1));
      c.add(this.scene.add.text(x + w / 2, y + h / 2, data.name, {
        fontSize: '16px', color: '#8a7a5a', align: 'center', padding: { top: 4 },
        wordWrap: { width: w - 16 },
      }).setOrigin(0.5));
    }

    // 等级徽标（左上角）
    c.add(this.scene.add.rectangle(x + 6, y + 6, 64, 24, 0x000000, 0.65).setOrigin(0, 0)
      .setStrokeStyle(1, 0xb8963e, 0.9));
    c.add(this.scene.add.text(x + 38, y + 18, `Lv.${this._levelOf(id)}`, {
      fontSize: '14px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));

    // 名称横幅（底部）
    c.add(this.scene.add.rectangle(x, y + h - 40, w, 40, 0x000000, 0.7).setOrigin(0, 0));
    c.add(this.scene.add.text(x + w / 2, y + h - 20, data.name, {
      fontSize: '18px', color: '#f0e6cc', fontStyle: 'bold', fontFamily: 'serif', padding: { top: 4 },
      wordWrap: { width: w - 12 },
    }).setOrigin(0.5));
  }

  /**
   * 中栏：关卡列表。固定用一个外框包住，框内一次只显示 LIST_VISIBLE_ROWS（5）个关卡，
   * 超出时框内右侧出现滚动条，可以拖动滚动条滑块或用鼠标滚轮上下滚动查看其余关卡。
   * 每行"名称 + Lv.n"，选中行金色高亮，点击切换选中。
   *
   * 实现要点：
   *  - 所有关卡行放进 listContainer，用几何遮罩只显示外框内的区域（遮罩图形不加入显示列表）；
   *  - 滚动位置存在 this.listScroll 里，切换选中关卡触发整体重绘后会沿用，列表不会跳回顶部；
   *  - 被遮罩藏起来的行依然会收到点击，所以行的点击/悬停里要判断指针是否在可视区内。
   */
  _renderLevelList(x, y, w) {
    const c = this.dynContainer;
    const rowH = 72, rowGap = 10;
    const padV = 8, padH = 8;
    const barW = 8, barGap = 6;                       // 滚动条宽度、与行之间的间距

    const n = this.entries.length;
    const viewH = LIST_VISIBLE_ROWS * rowH + (LIST_VISIBLE_ROWS - 1) * rowGap; // 可视区高度（固定 5 行）
    const contentH = n > 0 ? n * rowH + (n - 1) * rowGap : 0;
    const maxScroll = Math.max(0, contentH - viewH);
    const needBar = maxScroll > 0;

    const viewX = x + padH, viewY = y + padV;
    const rowW = w - padH * 2 - (needBar ? barW + barGap : 0);
    this._listView = { x: x, y: y, w: w, viewY, viewH };
    this._listMaxScroll = maxScroll;
    this.listScroll = Math.min(Math.max(0, this.listScroll), maxScroll);

    // 外框
    c.add(this.scene.add.rectangle(x, y, w, viewH + padV * 2, 0x000000, 0.35).setOrigin(0, 0)
      .setStrokeStyle(2, 0xb8963e, 1));

    // 遮罩：只显示外框内部的可视区
    this._clearListMask();
    this.listMaskGfx = this.scene.make.graphics({ x: 0, y: 0, add: false });
    this.listMaskGfx.fillStyle(0xffffff, 1);
    this.listMaskGfx.fillRect(viewX, viewY, w - padH * 2, viewH);
    this.listMask = this.listMaskGfx.createGeometryMask();

    this.listContainer = this.scene.add.container(0, 0);
    this.listContainer.setMask(this.listMask);
    c.add(this.listContainer);

    const inView = (pointer) => pointer.y >= viewY && pointer.y <= viewY + viewH;

    this.entries.forEach(([id, data], i) => {
      const ry = viewY + i * (rowH + rowGap);
      const selected = id === this.selectedId;
      // 未解锁（没通关上一关等）：灰显，不可点击，第二行显示解锁条件
      const lockReason = getDungeonLockReason(this.saveData, id);
      const locked = !!lockReason;

      const bg = this.scene.add.rectangle(viewX, ry, rowW, rowH, selected ? 0x3a3320 : 0x1e1d2e, locked ? 0.6 : 0.95)
        .setOrigin(0, 0)
        .setStrokeStyle(2, selected ? 0xffd700 : 0x555544, selected ? 1 : 0.8);
      if (!locked) bg.setInteractive({ useHandCursor: true });
      this.listContainer.add(bg);

      this.listContainer.add(this.scene.add.text(viewX + 16, ry + rowH / 2 - 11, data.name, {
        fontSize: '18px', color: locked ? '#6a6a60' : (selected ? '#ffd700' : '#f0e6cc'), fontStyle: 'bold', padding: { top: 4 },
        wordWrap: { width: rowW - 32 },
      }).setOrigin(0, 0.5));
      this.listContainer.add(this.scene.add.text(viewX + 16, ry + rowH / 2 + 15, locked ? lockReason : `Lv.${this._levelOf(id)}`, {
        fontSize: '13px', color: locked ? '#9a6a4a' : '#b8963e', padding: { top: 4 },
        wordWrap: { width: rowW - 32 },
      }).setOrigin(0, 0.5));

      if (locked) return; // 未解锁的关卡没有任何交互

      if (!selected) {
        bg.on('pointerover', (p) => { if (inView(p)) bg.setStrokeStyle(2, 0xffd700, 1); });
        bg.on('pointerout', () => bg.setStrokeStyle(2, 0x555544, 0.8));
      }
      bg.on('pointerdown', (p) => {
        if (!inView(p)) return; // 行被滚出可视区（遮罩藏起来了）时忽略点击
        if (this.selectedId === id) return;
        this.selectedId = id;
        this._renderAll();
      });
    });

    // 滚动条（只有关卡数超过可视行数时才出现）：轨道 + 可拖拽滑块，位于外框内部右侧
    this.listThumb = null;
    if (needBar) {
      const trackX = x + w - padH - barW;
      c.add(this.scene.add.rectangle(trackX, viewY, barW, viewH, 0x000000, 0.5).setOrigin(0, 0)
        .setStrokeStyle(1, 0x555544, 0.8));

      const thumbH = Math.max(32, viewH * viewH / contentH);
      this._thumbH = thumbH;
      this._thumbX = trackX;
      this.listThumb = this.scene.add.rectangle(trackX, viewY, barW, thumbH, 0xb8963e, 1).setOrigin(0, 0)
        .setInteractive({ useHandCursor: true, draggable: true });
      this.listThumb.on('pointerover', () => this.listThumb.setFillStyle(0xffd700, 1));
      this.listThumb.on('pointerout', () => this.listThumb.setFillStyle(0xb8963e, 1));
      // 拖动：滑块在轨道内的位置比例 → 列表滚动位置
      this.listThumb.on('drag', (pointer, dragX, dragY) => {
        const range = viewH - thumbH;
        const ratio = range > 0 ? Math.min(1, Math.max(0, (dragY - viewY) / range)) : 0;
        this._setListScroll(ratio * maxScroll);
      });
      c.add(this.listThumb);
      if (this.scene.input.setDraggable) this.scene.input.setDraggable(this.listThumb);
    }

    // 应用沿用下来的滚动位置
    this._setListScroll(this.listScroll);
  }

  /** 设置列表滚动位置（像素，0 ~ 最大滚动量）：同步移动列表内容和滚动条滑块 */
  _setListScroll(v) {
    if (!this.listContainer || !this._listView) return;
    const { viewY, viewH } = this._listView;
    const maxScroll = this._listMaxScroll;
    this.listScroll = Math.min(Math.max(0, v), maxScroll);
    this.listContainer.y = -this.listScroll;
    if (this.listThumb) {
      const range = viewH - this._thumbH;
      this.listThumb.y = viewY + (maxScroll > 0 ? (this.listScroll / maxScroll) * range : 0);
    }
  }

  /** 鼠标滚轮：指针在列表外框内时滚动列表 */
  _onWheel(pointer, objs, dx, dy) {
    // 指针在 intro 区域内（含右侧滚动条）时，滚动 intro 文字
    const iv = this._introView;
    if (iv && pointer.x >= iv.x && pointer.x <= iv.x + iv.w + 20 && pointer.y >= iv.y && pointer.y <= iv.y + iv.h) {
      this._setIntroScroll(iv.scroll + (dy > 0 ? 1 : -1) * 24);
      return;
    }
    const lv = this._listView;
    if (!lv || this._listMaxScroll <= 0) return;
    if (pointer.x < lv.x || pointer.x > lv.x + lv.w) return;
    if (pointer.y < lv.y || pointer.y > lv.viewY + lv.viewH + (lv.viewY - lv.y)) return;
    this._setListScroll(this.listScroll + (dy > 0 ? 1 : -1) * 48);
  }

  /** 设置 intro 滚动位置（像素）：同步移动文字和滚动条滑块 */
  _setIntroScroll(v) {
    const iv = this._introView;
    if (!iv) return;
    iv.scroll = Math.min(Math.max(0, v), iv.maxScroll);
    iv.txt.y = iv.y - iv.scroll;
    const range = iv.h - iv.thumbH;
    iv.thumb.y = iv.y + (iv.maxScroll > 0 ? (iv.scroll / iv.maxScroll) * range : 0);
  }

  /** 销毁 intro 的遮罩（重绘详情前、关闭界面时调用，避免遮罩图形泄漏） */
  _clearIntroMask() {
    this.introMask?.destroy?.();
    this.introMaskGfx?.destroy();
    this.introMask = null;
    this.introMaskGfx = null;
  }

  /** 销毁列表的遮罩（重绘列表前、关闭界面时调用，避免遮罩图形泄漏） */
  _clearListMask() {
    this.listMask?.destroy?.();
    this.listMaskGfx?.destroy();
    this.listMask = null;
    this.listMaskGfx = null;
  }

  /** 右栏：详情面板（浅色卷轴风底板）——名称/等级、简介、敌方阵容、"开始挑战"按钮 */
  _renderDetailPanel(x, y, w, h) {
    const id = this.selectedId;
    if (id == null) return;
    const data = DUNGEON[id];
    const c = this.dynContainer;

    c.add(this.scene.add.rectangle(x, y, w, h, 0xe9dcb8, 0.96).setOrigin(0, 0)
      .setStrokeStyle(3, 0x8a6a2a, 1));

    const pad = 24;
    let cy = y + pad;

    c.add(this.scene.add.text(x + pad, cy, data.name, {
      fontSize: '26px', color: '#3b2a10', fontStyle: 'bold', fontFamily: 'serif', padding: { top: 4 },
    }).setOrigin(0, 0));
    c.add(this.scene.add.text(x + w - pad, cy + 4, `Lv.${this._levelOf(id)}`, {
      fontSize: '18px', color: '#8a4a10', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(1, 0));
    cy += 44;

    c.add(this.scene.add.rectangle(x + pad, cy, w - pad * 2, 2, 0x8a6a2a, 0.6).setOrigin(0, 0));
    cy += 14;

    // 剧情介绍（可选字段 intro）：显示在最上方
    // 固定占 INTRO_VISIBLE_LINES（3）行的高度：不足三行也留三行的位置；
    // 超出三行时只显示前三行，右侧出现滚动条，可拖动滑块或在 intro 区域内用滚轮查看其余内容
    this._clearIntroMask();
    this._introView = null;
    if (data.intro) {
      const introStyle = {
        fontSize: '15px', color: '#4a3a20', fontStyle: 'italic', padding: { top: 4 },
        wordWrap: { width: w - pad * 2, useAdvancedWrap: true }, lineSpacing: 6,
      };
      // 用同样样式排出恰好 3 行文字，量出"三行"的实际高度（含行距/内边距），不写死像素
      const probe = this.scene.add.text(0, 0, Array(INTRO_VISIBLE_LINES).fill('字').join('\n'), introStyle);
      const viewH = probe.height;
      probe.destroy();

      const introTxt = this.scene.add.text(x + pad, cy, data.intro, introStyle).setOrigin(0, 0);
      c.add(introTxt);

      const maxScroll = Math.max(0, introTxt.height - viewH);
      if (maxScroll > 0) {
        const viewW = w - pad * 2;
        this.introMaskGfx = this.scene.make.graphics({ x: 0, y: 0, add: false });
        this.introMaskGfx.fillStyle(0xffffff, 1);
        this.introMaskGfx.fillRect(x + pad, cy, viewW, viewH);
        this.introMask = this.introMaskGfx.createGeometryMask();
        introTxt.setMask(this.introMask);

        // 滚动条：放在文字区右侧的留白里（不占用文字宽度）
        const barW = 6;
        const trackX = x + w - pad + 8;
        c.add(this.scene.add.rectangle(trackX, cy, barW, viewH, 0x000000, 0.25).setOrigin(0, 0)
          .setStrokeStyle(1, 0x8a6a2a, 0.8));
        const thumbH = Math.max(20, viewH * viewH / introTxt.height);
        const thumb = this.scene.add.rectangle(trackX, cy, barW, thumbH, 0x8a6a2a, 1).setOrigin(0, 0)
          .setInteractive({ useHandCursor: true, draggable: true });
        thumb.on('pointerover', () => thumb.setFillStyle(0xb8963e, 1));
        thumb.on('pointerout', () => thumb.setFillStyle(0x8a6a2a, 1));
        c.add(thumb);
        if (this.scene.input.setDraggable) this.scene.input.setDraggable(thumb);

        const view = { x: x + pad, y: cy, w: viewW, h: viewH, txt: introTxt, thumb, thumbH, maxScroll, scroll: 0 };
        this._introView = view;
        thumb.on('drag', (pointer, dragX, dragY) => {
          const range = viewH - thumbH;
          const ratio = range > 0 ? Math.min(1, Math.max(0, (dragY - view.y) / range)) : 0;
          this._setIntroScroll(ratio * maxScroll);
        });
      }
      cy += viewH + 18;
    }

    // 简介（可选字段 des）
    if (data.des) {
      const desTxt = this.scene.add.text(x + pad, cy, data.des, {
        fontSize: '16px', color: '#4a3a20', padding: { top: 4 },
        wordWrap: { width: w - pad * 2, useAdvancedWrap: true }, lineSpacing: 6,
      }).setOrigin(0, 0);
      c.add(desTxt);
      cy += desTxt.height + 18;
    }

    // 敌方阵容：按 team 站位顺序展示头像+名称（同一单位出场多次就显示多次）
    c.add(this.scene.add.text(x + pad, cy, '敌方阵容', {
      fontSize: '17px', color: '#8a4a10', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0, 0));
    cy += 32;

    const team = data.team ?? [];
    const iconSize = 76, iconGap = 14;
    const perRow = Math.max(1, Math.floor((w - pad * 2 + iconGap) / (iconSize + iconGap)));
    team.forEach((unitKey, i) => {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      const ix = x + pad + col * (iconSize + iconGap);
      const iy = cy + row * (iconSize + 40);
      const unitDef = data.units?.[unitKey];

      c.add(this.scene.add.rectangle(ix, iy, iconSize, iconSize, 0x2a2418, 0.9).setOrigin(0, 0)
        .setStrokeStyle(2, 0x8a6a2a, 1));

      const key = this._bossKey(id, unitKey);
      if (this.scene.textures.exists(key)) {
        c.add(game.addFittedImage(this.scene, ix + iconSize / 2, iy + iconSize / 2, key, iconSize - 6, iconSize - 6));
      }
      c.add(this.scene.add.text(ix + iconSize / 2, iy + iconSize + 14, unitDef?.name ?? '', {
        fontSize: '13px', color: '#3b2a10', align: 'center', padding: { top: 4 },
        wordWrap: { width: iconSize + iconGap },
      }).setOrigin(0.5));
    });

    // 通关奖励：data.reward = { [物品编号]: 数量 }，在敌方阵容下方展示物品图标+名称，右下角是数量
    const rewards = Object.entries(data.reward ?? {});
    if (rewards.length > 0) {
      const teamRows = Math.max(1, Math.ceil(team.length / perRow));
      cy += teamRows * (iconSize + 40) + 6;

      c.add(this.scene.add.text(x + pad, cy, '通关奖励', {
        fontSize: '17px', color: '#8a4a10', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0, 0));
      cy += 32;

      const boxSize = 60, boxGap = 14;
      rewards.forEach(([itemId, count], i) => {
        const def = ITEM[itemId];
        const bx = x + pad + i * (boxSize + boxGap);

        c.add(this.scene.add.rectangle(bx, cy, boxSize, boxSize, 0x2a2418, 0.9).setOrigin(0, 0)
          .setStrokeStyle(2, 0x8a6a2a, 1));

        const key = this._itemKey(itemId);
        if (this.scene.textures.exists(key)) {
          c.add(game.addFittedImage(this.scene, bx + boxSize / 2, cy + boxSize / 2, key, boxSize - 8, boxSize - 8));
        }
        // 数量：图标右下角，黑字白边保证在任何图标上都看得清
        c.add(this.scene.add.text(bx + boxSize - 4, cy + boxSize - 2, `×${count}`, {
          fontSize: '14px', color: '#ffffff', fontStyle: 'bold', padding: { top: 2 },
          stroke: '#000000', strokeThickness: 3,
        }).setOrigin(1, 1));
        // 物品名称：图标下方
        c.add(this.scene.add.text(bx + boxSize / 2, cy + boxSize + 14, def?.name ?? `物品${itemId}`, {
          fontSize: '13px', color: '#3b2a10', align: 'center', padding: { top: 4 },
          wordWrap: { width: boxSize + boxGap },
        }).setOrigin(0.5));

        // 透明命中区域：鼠标悬浮时显示物品浮窗（名称 + info + ref）
        const hit = this.scene.add.rectangle(bx, cy, boxSize, boxSize, 0, 0).setOrigin(0, 0)
          .setInteractive({ useHandCursor: false });
        hit.on('pointerover', (ptr) => this._showItemTip(def, itemId, ptr));
        hit.on('pointermove', (ptr) => this._moveItemTip(ptr));
        hit.on('pointerout', () => this._hideItemTip());
        c.add(hit);
      });
    }

    // "开始挑战"按钮（面板右下角）：直接进入选兵出战面板
    // 关卡还没有配置敌方队伍（team）时，按钮显示「敬请期待」，不能进入
    this._renderStartButton(x + w - pad - 90, y + h - pad - 23, (data.team?.length ?? 0) > 0, x + pad);
  }

  /** 开始挑战按钮：优先用通用绿色按钮底板（和 DungeonSelector 的"确认出征"一致），缺失时退回矩形 */
  _renderStartButton(cx, cy, enabled = true, hintX = null) {
    const c = this.dynContainer;
    const BW = 180, BH = 46;
    let hit;

    // 按钮左侧的挑战说明：平时提示"当前回合剩余可挑战N次"；
    // 当前不能挑战（本回合已挑战/军事行动已满）时改成红色的原因提示，按钮置灰不可点
    const blockReason = enabled ? getDungeonChallengeBlockReason(this.saveData) : null;
    if (enabled && hintX != null) {
      const remain = Math.max(0, getDungeonTurnLimit(this.saveData) - getDungeonChallengedThisTurn(this.saveData));
      c.add(this.scene.add.text(hintX, cy, blockReason ?? `当前回合剩余可挑战 ${remain} 次`, {
        fontSize: '14px', color: blockReason ? '#a02010' : '#8a4a10', padding: { top: 4 },
      }).setOrigin(0, 0.5));
    }
    if (blockReason) {
      const bg = this.scene.add.rectangle(cx, cy, BW, BH, 0x777770, 0.8).setStrokeStyle(2, 0x555550, 1);
      const t = this.scene.add.text(cx, cy, '开始挑战', {
        fontSize: '20px', color: '#dddddd', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      c.add([bg, t]);
      return;
    }

    if (!enabled) {
      const bg = this.scene.add.rectangle(cx, cy, BW, BH, 0x777770, 0.8).setStrokeStyle(2, 0x555550, 1);
      const t = this.scene.add.text(cx, cy, '敬请期待', {
        fontSize: '20px', color: '#dddddd', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      c.add([bg, t]);
      return;
    }

    if (this.scene.textures.exists('common_btn_green')) {
      hit = this.scene.add.image(cx, cy, 'common_btn_green').setDisplaySize(BW, BH);
    } else {
      hit = this.scene.add.rectangle(cx, cy, BW, BH, 0xb8963e, 1).setStrokeStyle(2, 0x6a4a10, 1);
    }
    hit.setInteractive({ useHandCursor: true });
    const txt = this.scene.add.text(cx, cy, '开始挑战', {
      fontSize: '20px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);

    hit.on('pointerover', () => hit.setAlpha(0.8));
    hit.on('pointerout', () => hit.setAlpha(1));
    hit.on('pointerdown', () => hit.setAlpha(0.6));
    hit.on('pointerup', () => { hit.setAlpha(1); this._enterLevel(this.selectedId); });
    c.add([hit, txt]);
  }

  /**
   * 物品浮窗（和仓库 packageView 的物品浮窗显示相同）：第一行物品名（金色加粗），
   * 其下依次是 info（说明）、细节参数（ITEM[id].property，如属性 / 类别 / 等级）和 ref（获取途径），
   * 空字段不显示。浮窗跟随鼠标，贴近屏幕边缘时自动翻到指针另一侧。
   */
  _showItemTip(def, itemId, ptr) {
    this._hideItemTip();
    const W = 240, pad = 10;
    const tip = this.scene.add.container(0, 0).setDepth(DEPTH + 50);

    const bg = this.scene.add.rectangle(0, 0, W, 10, 0x111122, 0.95).setOrigin(0, 0)
      .setStrokeStyle(1, 0xb8963e, 1);
    tip.add(bg);

    let ty = pad;
    const addLine = (text, style, gap) => {
      const t = this.scene.add.text(pad, ty, text, {
        padding: { top: 2 }, wordWrap: { width: W - pad * 2, useAdvancedWrap: true }, lineSpacing: 3, ...style,
      }).setOrigin(0, 0);
      tip.add(t);
      ty += t.height + gap;
    };

    addLine(def?.name ?? `物品${itemId}`, { fontSize: '16px', color: '#ffcc44', fontStyle: 'bold' }, 6);
    if (def?.info) addLine(def.info, { fontSize: '13px', color: '#dddddd' }, 6);
    // 细节参数（ITEM[id].property，如属性 / 类别），每项一行，和仓库一致
    const propLines = getItemPropertyLines(itemId);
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

  _enterLevel(dungeonId) {
    const { scene, saveData } = this;
    if (getDungeonLockReason(saveData, dungeonId)) return; // 兜底：未解锁的关卡不能进入
    const blockReason = getDungeonChallengeBlockReason(saveData);
    if (blockReason) { game.showTips(scene, blockReason); return; } // 兜底：本回合已挑战/没有军事行动条
    this.destroy();
    // 从选兵/战斗退出（含战斗结束）后回到副本选关界面，并保持刚才选中的关卡
    new DungeonSelector(scene, saveData, dungeonId, {
      onExit: () => new DungeonListView(scene, saveData, dungeonId),
    });
  }

  destroy() {
    this._hideItemTip();
    if (this._wheelHandler) { this.scene.input.off('wheel', this._wheelHandler); this._wheelHandler = null; }
    this._clearListMask();
    this._clearIntroMask();
    this.root?.destroy(true);
    this.overlay?.destroy();
  }
}