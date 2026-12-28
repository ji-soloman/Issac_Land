import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { MILITARY_UNIT } from '../../data/military_unit.js';
import { game, TOP_BAR_H } from '../../system/function.js';
import { MAPS } from '../../data/map/EWland/map.js';
import { terrain as TERRAIN } from '../../data/terrain.js';
import { saveSystem } from '../../system/saveSystem.js';
import { ITEM, getItemPropertyLines } from '../../data/item.js';
import { get } from '../../system/i18n.js';
import {
  REGION,
  REGION_UPGRADE_GROUP,
  getRegionUpgradeOptions,
} from '../../data/region.js';

const DEPTH = 1100;
const BG_COLOR = 0x12111e;
const THEME_COLOR = 0xffd700;
const PANEL_COLOR = 0x1e1d2e;

/**
 * MainOtherFunctions — 主城"其他功能"全屏界面
 *
 * 点击主城 gridPanel 里的"其他功能"按钮后打开。
 * 点击某个功能后：关闭本界面，进入对应功能面板。
 *
 * @param {Phaser.Scene} scene
 * @param {Object}       saveData
 * @param {string}       gridId   — 触发的主城格点 id
 */
export class GridMainOtherFunctions {
  constructor(scene, saveData, gridId) {
    this.scene = scene;
    this.saveData = saveData;
    this.gridId = gridId;

    this._build();
  }

  _build() {
    const { width, height } = this.scene.scale;

    // 全屏遮罩
    this.overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.82)
      .setDepth(DEPTH).setInteractive();

    this.root = this.scene.add.container(0, 0).setDepth(DEPTH + 1);

    // 全屏背景
    const bg = this.scene.add.rectangle(width / 2, height / 2, width, height, BG_COLOR, 0.96);
    this.root.add(bg);

    // 标题
    const title = this.scene.add.text(width / 2, 36 + TOP_BAR_H, '其他功能', {
      fontSize: '28px', color: '#ffd700', fontFamily: 'serif', fontStyle: 'bold',
      stroke: '#3a2000', strokeThickness: 4, padding: { top: 4 },
    }).setOrigin(0.5, 0.5);
    this.root.add(title);

    // 关闭按钮（右上角）
    const closeHit = this.scene.add.circle(width - 44, 36 + TOP_BAR_H, 22, 0, 0)
      .setInteractive({ useHandCursor: true });
    const closeTxt = this.scene.add.text(width - 44, 36 + TOP_BAR_H, '✕', {
      fontSize: '28px', color: '#ff4444', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    closeHit.on('pointerover', () => closeTxt.setColor('#ffaaaa'));
    closeHit.on('pointerout', () => closeTxt.setColor('#ff4444'));
    closeHit.on('pointerdown', () => this.destroy());
    this.root.add([closeHit, closeTxt]);

    // 功能列表
    this._buildFunctionList(width, height);

    // 淡入
    this.root.setAlpha(0); this.overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [this.root, this.overlay], alpha: 1, duration: 180 });
  }

  // ── 功能列表 ───────────────────────────────────
  _buildFunctionList(width, height) {
    const CARD_W = Math.min(320, width * 0.38);
    const CARD_H = 90;
    const COLS = Math.floor(width / (CARD_W + 24));
    const START_X = (width - (COLS * CARD_W + (COLS - 1) * 24)) / 2 + CARD_W / 2;
    const START_Y = 100 + TOP_BAR_H;
    const SPACING = CARD_H + 20;

    // 功能定义列表——后续在此追加
    const funcs = [
      {
        key: 'explore_near',
        name: '探索周边',
        desc: '派遣斥候探索主城附近',
        // 可用条件：主城第一圈全部解锁、第二圈还有未解锁的格子，且有闲置斥候、军事行动条充足
        available: () => this._exploreNearCandidates().length > 0 && this._hasIdleScout() && game.hasAvailableAction('military'),
        locked_tip: () => this._exploreNearLockedTip(),
        action: () => this._openExploreNear(),
      },
      {
        key: 'explore_far',
        name: '开拓远方',
        desc: '派遣移民星舟，开拓未知的远方地域',
        // 可用条件：存在闲置的移民星舟（训练完成且无 currentStatus）
        available: () => this._hasIdleMigrationUnit() && game.hasAvailableAction('military'),
        locked_tip: '需要闲置的开拓兵组且军事行动条充足',
        action: () => this._openExploreFar(),
      },
      {
        key: 'upgrade_region',
        name: '升级区域',
        desc: '将主城区升级为王城等更高级的区域',
        // 功能本身常驻开启，不需要任何科技；具体能升级成哪些区域由各区域/升级组自己的条件决定
        // （例如王城需要科技【中央集权】且永久限1次，见 region.js 的 REGION_UPGRADE_GROUP）。
        // 可用条件：存在可升级方案、且有民生行动条
        available: () => this._canUpgradeRegion(),
        locked_tip: () => this._upgradeRegionLockedTip(),
        action: () => this._openUpgradeRegion(),
      },
      // 【驻扎管理】建成过首都（王城）之后才出现；手动开关本城区域 / 建筑的驻扎，不占用任何行动
      ...(game.hasCapitalBuilt(this.saveData, this.gridId) ? [{
        key: 'garrison_manage',
        name: '驻扎管理',
        desc: '管理区域内的驻扎情况',
        available: () => true,
        action: () => new GarrisonManagePanel(this.scene, this.saveData, this.gridId),
      }] : []),
    ];

    funcs.forEach((fn, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const cx = START_X + col * (CARD_W + 24);
      const cy = START_Y + row * SPACING + CARD_H / 2;
      this._createFuncCard(cx, cy, CARD_W, CARD_H, fn);
    });
  }

  _createFuncCard(cx, cy, W, H, fn) {
    const avail = fn.available();

    const cardBg = this.scene.add.rectangle(cx, cy, W, H, avail ? PANEL_COLOR : 0x111111, 0.95)
      .setStrokeStyle(1.5, avail ? THEME_COLOR : 0x333333, avail ? 0.7 : 0.4);
    if (avail) cardBg.setInteractive({ useHandCursor: true });

    const nameText = this.scene.add.text(cx, cy - 16, fn.name, {
      fontSize: '20px', fontStyle: 'bold',
      color: avail ? '#ffffff' : '#555555',
      padding: { top: 4 },
    }).setOrigin(0.5);

    const descText = this.scene.add.text(cx, cy + 14, avail ? fn.desc : (typeof fn.locked_tip === 'function' ? fn.locked_tip() : fn.locked_tip), {
      fontSize: '13px',
      color: avail ? '#aaaaaa' : '#444444',
      padding: { top: 4 },
    }).setOrigin(0.5);

    this.root.add([cardBg, nameText, descText]);

    if (avail) {
      cardBg.on('pointerover', () => { cardBg.setFillStyle(0x2a2960, 0.95); cardBg.setStrokeStyle(2, THEME_COLOR, 1); });
      cardBg.on('pointerout', () => { cardBg.setFillStyle(PANEL_COLOR, 0.95); cardBg.setStrokeStyle(1.5, THEME_COLOR, 0.7); });
      cardBg.on('pointerdown', () => {
        // 点击功能时关闭本界面，再打开对应功能面板
        this.destroy();
        fn.action();
      });
    }
  }

  // ── 条件判断 ───────────────────────────────────

  /**
   * 判断是否存在拥有 migration 技能标签的闲置兵组
   * 闲置 = 已训练（在 saveData.military 中）且 currentStatus 为空或不存在
   */
  _hasIdleMigrationUnit() {
    const military = this.saveData.military ?? {};
    return Object.values(military).some(soldier => {
      if (soldier.currentStatus || soldier.dead) return false;
      const template = MILITARY_UNIT[soldier.name];
      return !!template?.special_ability?.migration;
    });
  }

  // ── 探索周边 ─────────────────────────────────────
  //
  // 主城外相邻的一圈（6 格）是第一圈，和第一圈相邻、再往外的一圈（12 格）是第二圈（地图边缘会少一些）。
  // 解锁要求：第一圈全部解锁（存档 map.grids 里都有这一格）、且第二圈还没有全部解锁。
  // 选一个闲置斥候 → 在地图上点选第二圈里一个未解锁的格子 → 占用 1 次军事行动，斥候本回合行动中；
  // 回合结算时投 1D6（解锁【信仰】后 +1）触发 data/explore_event.js 里的事件并发放奖励，
  // 这一格视为已解锁（写成和移民星舟开拓出来的一样的野地），见 gameScene 第 2 步。

  /** 主城第一圈 / 第二圈的格子（只算地图范围内的格子） */
  _getCityRings() {
    const mapView = this.scene.mapView;
    if (!mapView) return { ring1: [], ring2: [] };
    const inMap = (gn) => !!gn && !!MAPS.grids?.[gn];
    const ring1 = [...new Set(mapView.getGridNeighbors(this.gridId).filter(inMap))];
    const ring1Set = new Set(ring1);
    const ring2 = new Set();
    for (const gn of ring1) {
      for (const n of mapView.getGridNeighbors(gn)) {
        if (!inMap(n) || n === this.gridId || ring1Set.has(n)) continue;
        ring2.add(n);
      }
    }
    return { ring1, ring2: [...ring2] };
  }

  /** 第一圈是否全部解锁 */
  _isRing1Unlocked() {
    const grids = this.saveData.map?.grids ?? {};
    const { ring1 } = this._getCityRings();
    return ring1.length > 0 && ring1.every(gn => !!grids[gn]);
  }

  /** 第二圈里还能选的格子：未解锁、且本回合没有别的斥候正要去探索 */
  _exploreNearCandidates() {
    if (!this._isRing1Unlocked()) return [];
    const grids = this.saveData.map?.grids ?? {};
    const pending = new Set(Object.values(this.saveData.actionList?.military ?? {})
      .filter(a => a?.type === 'explore_near').map(a => a.gridId));
    return this._getCityRings().ring2.filter(gn => !grids[gn] && !pending.has(gn));
  }

  /** 闲置的斥候（兵种类型 scout，且没有 currentStatus） */
  _getIdleScouts() {
    return Object.entries(this.saveData.military ?? {}).filter(([, s]) =>
      !s.currentStatus && !s.dead && MILITARY_UNIT[s.name]?.type === 'scout');
  }

  _hasIdleScout() {
    return this._getIdleScouts().length > 0;
  }

  _exploreNearLockedTip() {
    if (!this._isRing1Unlocked()) return '需要主城周边第一圈全部解锁';
    if (this._exploreNearCandidates().length === 0) return '主城周边第二圈已全部解锁';
    if (!this._hasIdleScout()) return '需要闲置的斥候';
    return '军事行动数量超过上限';
  }

  _openExploreNear() {
    // Step 1：选择一个闲置斥候
    this._showUnitPicker('选择探索的斥候', this._getIdleScouts(), (soldierId) => {
      // Step 2：关闭当前 gridPanel（如果打开着）
      if (this.scene.currentGridPanel) {
        this.scene.currentGridPanel.destroy();
        this.scene.currentGridPanel = null;
        this.scene.mapView?.clearSelectedGrid?.();
      }

      // Step 3：进入选点模式，只点亮第二圈里未解锁的格子
      const mapView = this.scene.mapView;
      const savedOnGridClick = mapView.onGridClick;
      mapView.onGridClick = null;
      const exit = () => {
        if (this._terrainCard) { this._terrainCard.destroy(true); this._terrainCard = null; }
        mapView.editMode.closeChoosePanel();
        mapView.onGridClick = savedOnGridClick;
        this._hideExploreHint();
      };

      mapView.editMode.choosePanel((selectedGn) => {
        this._showExploreNearCard(selectedGn, soldierId, exit);
      }, { devMode: false, allowedGridIds: this._exploreNearCandidates() });

      // Step 4：屏幕上方提示
      this._showExploreHint('请选择主城周边第二圈的一格进行探索');
    });
  }

  /** 选中格子后的地形浮窗：确认 → 加入军事行动；取消 → 退出选点 */
  _showExploreNearCard(gridId, soldierId, exit) {
    if (this._terrainCard) { this._terrainCard.destroy(true); this._terrainCard = null; }

    const { width, height } = this.scene.scale;
    const W = 340, H = 140;
    const terrainKey = MAPS.grids?.[gridId]?.type;
    const info = (terrainKey && typeof terrainKey === 'string') ? TERRAIN[terrainKey] : null;
    const terrainName = info?.name ?? (typeof terrainKey === 'string' ? terrainKey : '未知地形');

    const card = this.scene.add.container(width / 2, height - H / 2 - 16).setDepth(1300);
    this._terrainCard = card;
    card.add(this.scene.add.rectangle(0, 0, W, H, 0x0d0d1a, 0.92).setStrokeStyle(1.5, 0x5a4a3a, 0.9));

    const imgKey = `terrain_${terrainKey}`;
    if (typeof terrainKey === 'string' && this.scene.textures.exists(imgKey)) {
      const img = this.scene.add.image(-W / 2 + 60, 0, imgKey);
      img.setScale(Math.min(80 / img.width, 80 / img.height)).setOrigin(0.5);
      card.add(img);
    }
    card.add(this.scene.add.text(-W / 2 + 120, -30, terrainName, {
      fontFamily: 'serif', fontSize: '22px', color: '#f5e6c8', padding: { top: 4 },
    }).setOrigin(0, 0.5));

    const addBtn = (x, key, label, onClick) => {
      const bg = this.scene.add.image(x, 24, key).setDisplaySize(96, 36).setInteractive({ useHandCursor: true });
      const txt = this.scene.add.text(x, 24, label, {
        fontSize: '16px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      bg.on('pointerover', () => bg.setAlpha(0.8));
      bg.on('pointerout', () => bg.setAlpha(1));
      bg.on('pointerdown', () => bg.setAlpha(0.6));
      bg.on('pointerup', () => { bg.setAlpha(1); onClick(); });
      card.add([bg, txt]);
    };

    addBtn(-W / 2 + 175, 'common_btn_green', '探索', () => {
      exit();
      const actionKey = `explore_near_${soldierId}_${Date.now()}`;
      game.addAction('military', actionKey, {
        type: 'explore_near',
        soldier: soldierId,
        gridId,
        mainGridId: this.gridId,
      }, {
        onFail: (fail) => {
          if (fail.reason === 'limit') game.showTips(this.scene, '军事行动数量超过上限');
        },
        onComplete: (ok) => {
          if (!ok) return;
          // 斥候本回合行动中，回合结算时清除
          const soldier = this.saveData.military?.[soldierId];
          if (soldier) soldier.currentStatus = `explore_near_${gridId}`;
          saveSystem.save();
          game.showTips(this.scene, `斥候出发探索【${terrainName}】，回合结束时揭晓结果`);
        },
      });
    });
    addBtn(-W / 2 + 280, 'common_btn', '取消', () => exit());

    card.setAlpha(0);
    this.scene.tweens.add({ targets: card, alpha: 1, duration: 180 });
  }

  /** 通用的选兵组小窗：candidates = [[soldierId, soldier], ...] */
  _showUnitPicker(title, candidates, onSelect) {
    const { width, height } = this.scene.scale;
    const W = 320, ITEM_H = 52;
    const H = Math.max(160, 70 + candidates.length * (ITEM_H + 10) + 56);
    const cx = width / 2, cy = height / 2;
    const DEPTH = 1300;

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.6).setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);
    modal.add(this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97).setStrokeStyle(1.5, 0xffd700, 0.7));
    modal.add(this.scene.add.text(0, -H / 2 + 22, title, {
      fontSize: '17px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));

    const destroy = () => { modal.destroy(true); overlay.destroy(); };

    candidates.forEach(([id, s], i) => {
      const unitName = MILITARY_UNIT[s.name]?.name ?? s.name;
      const iy = -H / 2 + 60 + i * (ITEM_H + 10);
      const itemBg = this.scene.add.rectangle(0, iy + ITEM_H / 2, W - 24, ITEM_H, 0x1e1d2e, 0.9)
        .setStrokeStyle(1, 0x44aa44, 0.8).setInteractive({ useHandCursor: true });
      const itemTxt = this.scene.add.text(0, iy + ITEM_H / 2, `${unitName}  Lv.${s.level ?? 1}`, {
        fontSize: '16px', color: '#dddddd', padding: { top: 4 },
      }).setOrigin(0.5);
      itemBg.on('pointerover', () => itemBg.setFillStyle(0x2a2960, 0.9));
      itemBg.on('pointerout', () => itemBg.setFillStyle(0x1e1d2e, 0.9));
      itemBg.on('pointerdown', () => { destroy(); onSelect(id); });
      modal.add([itemBg, itemTxt]);
    });

    const btnY = H / 2 - 28;
    const cancelBg = this.scene.add.image(0, btnY, 'common_btn').setDisplaySize(110, 34).setInteractive({ useHandCursor: true });
    const cancelTxt = this.scene.add.text(0, btnY, '取消', {
      fontSize: '15px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    cancelBg.on('pointerover', () => cancelBg.setAlpha(0.8));
    cancelBg.on('pointerout', () => cancelBg.setAlpha(1));
    cancelBg.on('pointerdown', () => cancelBg.setAlpha(0.6));
    cancelBg.on('pointerup', () => { cancelBg.setAlpha(1); destroy(); });
    modal.add([cancelBg, cancelTxt]);

    modal.setAlpha(0); overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [modal, overlay], alpha: 1, duration: 160 });
  }

  /** 【升级区域】当前所有可用方案（王城：仅主城区、需 gov_2、永久限1次，由 region.js 判定） */
  _getUpgradeOptions() {
    const options = getRegionUpgradeOptions(this.saveData, this.gridId);
    // 从某个格点面板的【升级区域】进来时，只列这一格的升级方案
    return this._onlyGridId ? options.filter(o => o.gridId === this._onlyGridId) : options;
  }

  /** 升级消耗的道具文字，例如"【神庙图纸】×1"；没有道具消耗返回空字符串 */
  _upgradeItemsText(region) {
    return Object.entries(region?.upgrade_items ?? {})
      .map(([id, n]) => `【${ITEM[id]?.name ?? id}】×${n}`).join('、');
  }

  /**
   * 格点面板（gridPanel）里的【升级区域】按钮入口：不打开"其他功能"界面，
   * 直接弹出这一格的升级区域列表（规则和主城【其他功能】→【升级区域】完全一致）
   */
  static openUpgradeRegionFor(scene, saveData, gridId) {
    const g = saveData?.map?.grids?.[gridId];
    const mainId = g?.isMain ? gridId : g?.hasMain;
    if (!mainId) return;
    const inst = Object.create(GridMainOtherFunctions.prototype);
    inst.scene = scene;
    inst.saveData = saveData;
    inst.gridId = mainId;
    inst._onlyGridId = gridId;
    if (inst._getUpgradeOptions().length === 0) { game.showTips(scene, '暂无可升级的区域'); return; }
    if (!game.hasAvailableAction('civil')) { game.showTips(scene, '民生行动条不足'); return; }
    inst._openUpgradeRegion();
  }

  _canUpgradeRegion() {
    return this._getUpgradeOptions().length > 0 && game.hasAvailableAction('civil');
  }

  /** 【升级区域】不可用时的提示：有可升级方案但无行动条 → 行动条不足；否则 → 暂无可升级的区域 */
  _upgradeRegionLockedTip() {
    return this._getUpgradeOptions().length > 0 ? '民生行动条不足' : '暂无可升级的区域';
  }

  // ── 功能入口 ───────────────────────────────────

  // ═══════════════════════════════════════════════
  // 升级区域
  // ═══════════════════════════════════════════════

  /** 简易中文换行：按像素宽度逐字折行（Phaser 的 wordWrap 不会折断中文） */
  _wrapText(str, maxW, style) {
    const probe = this.scene.add.text(0, 0, '', style).setVisible(false);
    const lines = [];
    let cur = '';
    for (const ch of String(str)) {
      probe.setText(cur + ch);
      if (probe.width > maxW && cur) { lines.push(cur); cur = ch; }
      else cur += ch;
    }
    if (cur) lines.push(cur);
    probe.destroy();
    return lines.join('\n');
  }

  /**
   * 驻扎人口说明（升级 / 建造弹窗用）。没有驻扎需求返回 null。
   * @returns {{ count: number, free: number, block: string|null, upkeepText: string }|null}
   */
  _garrisonInfo(gridId, cfg) {
    const count = game.getGarrisonCount(cfg);
    if (!count) return null;
    const free = game.getCityFreePopulation(this.saveData, gridId);
    const block = game.getGarrisonBlockReason(this.saveData, gridId, cfg);
    const upkeep = game.getGarrisonUpkeep(this.saveData, gridId, cfg);
    const upkeepText = Object.entries(upkeep).map(([r, v]) => `${get.translation(r)}×${v}`).join('、') || '无';
    return { count, free, block, upkeepText };
  }

  _openUpgradeRegion() {
    const options = this._getUpgradeOptions();
    if (!options.length) return;

    const { width, height } = this.scene.scale;
    const DEPTH = 1300;
    const W = Math.min(620, width - 40);
    const ROW_GAP = 10;
    const PAD = 14;
    const INFO_STYLE = { fontSize: '13px', color: '#aaaaaa', padding: { top: 4 } };

    // 先排版每一行（高度随效果文字行数变化）
    const rows = options.map(o => {
      const r = REGION[o.toKey];
      const itemCost = this._upgradeItemsText(r);
      const text = this._wrapText(
        `${r.terrainInfo ? r.terrainInfo + '\n' : ''}${r.effect_info ?? ''}${itemCost ? '\n升级消耗：' + itemCost : ''}`.replace(/\n+$/, ''),
        W - PAD * 4 - 6, INFO_STYLE);
      const lineCnt = text.split('\n').length;
      // 驻扎人口：单独一行（空闲人口不足时整行置灰，不能选）
      const gar = this._garrisonInfo(o.gridId, r);
      const garText = gar
        ? this._wrapText(
          `驻扎${gar.count}人口（每回合消耗：${gar.upkeepText}）；需空闲人口多于${gar.count}，当前空闲${gar.free}`,
          W - PAD * 4 - 6, INFO_STYLE)
        : '';
      const garLines = garText ? garText.split('\n').length : 0;
      return { o, r, text, gar, garText, h: 40 + lineCnt * 18 + (garLines ? garLines * 18 + 6 : 0) + 14 };
    });
    const contentH = rows.reduce((a, r) => a + r.h + ROW_GAP, 0) - ROW_GAP;
    const HEAD_H = 56, FOOT_H = 64;
    const viewH = Math.min(contentH, height - 80 - HEAD_H - FOOT_H);
    const H = HEAD_H + viewH + FOOT_H;
    const cx = width / 2, cy = height / 2;

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.6)
      .setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);
    modal.add(this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97).setStrokeStyle(1.5, 0xffd700, 0.7));
    modal.add(this.scene.add.text(0, -H / 2 + 26, '选择要升级的区域', {
      fontSize: '18px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));

    // 列表区（超出时用遮罩 + 滚轮滚动）
    const listTop = -H / 2 + HEAD_H;
    const list = this.scene.add.container(0, listTop);
    modal.add(list);

    const colorOf = (r) => ({ living: 0x66bb6a, academy: 0x42a5f5, military: 0xef5350, holy: 0xffd54f })[r.color] ?? 0xffd700;

    let y = 0;
    rows.forEach(({ o, r, text, gar, garText, h }) => {
      const blocked = !!gar?.block;   // 空闲人口不足：整行置灰，点击只提示原因
      const rowBg = this.scene.add.rectangle(0, y + h / 2, W - PAD * 2, h, blocked ? 0x14131c : 0x1e1d2e, blocked ? 0.7 : 0.95)
        .setStrokeStyle(1.5, blocked ? 0x555555 : colorOf(r), 0.8).setInteractive({ useHandCursor: !blocked });
      const fromName = REGION[o.fromKey]?.name ?? o.fromKey;
      const gridName = this._gridName(o.gridId);
      const title = this.scene.add.text(-W / 2 + PAD * 2, y + 22,
        `${gridName ? gridName + '　' : ''}${fromName}  →  ${r.name}`, {
          fontSize: '17px', color: '#ffffff', fontStyle: 'bold', padding: { top: 4 },
        }).setOrigin(0, 0.5);
      const roundTxt = this.scene.add.text(W / 2 - PAD * 2, y + 22, `${r.round ?? 1} 回合`, {
        fontSize: '14px', color: '#ffd700', padding: { top: 4 },
      }).setOrigin(1, 0.5);
      const info = this.scene.add.text(-W / 2 + PAD * 2, y + 40, text, {
        ...INFO_STYLE, lineSpacing: 4,
      }).setOrigin(0, 0);
      const baseFill = blocked ? 0x14131c : 0x1e1d2e;
      const baseAlpha = blocked ? 0.7 : 0.95;
      if (!blocked) {
        rowBg.on('pointerover', () => rowBg.setFillStyle(0x2a2960, 0.95));
        rowBg.on('pointerout', () => rowBg.setFillStyle(baseFill, baseAlpha));
      }
      rowBg.on('pointerdown', () => {
        if (blocked) { game.showTips(this.scene, gar.block); return; }
        this._confirmUpgradeRegion(o, () => closeAll());
      });
      list.add([rowBg, title, roundTxt, info]);
      if (garText) {
        const infoLines = text ? text.split('\n').length : 0;
        list.add(this.scene.add.text(-W / 2 + PAD * 2, y + 40 + infoLines * 18 + 4, garText, {
          ...INFO_STYLE, color: blocked ? '#ff6b6b' : '#ffb74d', lineSpacing: 4,
        }).setOrigin(0, 0));
      }
      y += h + ROW_GAP;
    });

    // 遮罩与滚动
    let wheelFn = null;
    let maskGfx = null;
    if (contentH > viewH) {
      maskGfx = this.scene.make.graphics({ x: 0, y: 0, add: false });
      maskGfx.fillStyle(0xffffff).fillRect(cx - W / 2, cy + listTop, W, viewH);
      list.setMask(maskGfx.createGeometryMask());
      let scrollY = 0;
      const maxScroll = contentH - viewH;
      wheelFn = (pointer, objs, dx, dy) => {
        scrollY = Phaser.Math.Clamp(scrollY + dy * 0.5, 0, maxScroll);
        list.y = listTop - scrollY;
      };
      this.scene.input.on('wheel', wheelFn);
    }

    // 取消
    const btnY = H / 2 - 30;
    const cancelBg = this.scene.add.image(0, btnY, 'common_btn').setDisplaySize(110, 34)
      .setInteractive({ useHandCursor: true });
    const cancelTxt = this.scene.add.text(0, btnY, '取消', {
      fontSize: '15px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    cancelBg.on('pointerover', () => cancelBg.setAlpha(0.8));
    cancelBg.on('pointerout', () => cancelBg.setAlpha(1));
    cancelBg.on('pointerdown', () => cancelBg.setAlpha(0.6));
    cancelBg.on('pointerup', () => { cancelBg.setAlpha(1); closeAll(); });
    modal.add([cancelBg, cancelTxt]);

    const closeAll = () => {
      if (wheelFn) this.scene.input.off('wheel', wheelFn);
      if (maskGfx) { list.clearMask(true); }
      modal.destroy(true); overlay.destroy();
    };

    modal.setAlpha(0); overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [modal, overlay], alpha: 1, duration: 160 });
  }

  /** 格点显示名：主城取城名，附属格点取 gridId */
  _gridName(gridId) {
    const g = this.saveData.map?.grids?.[gridId];
    if (g?.isMain) return g.name || this.saveData.capital || '主城';
    return ''; // 非主城格点不显示"格点gx"这种编号
  }

  /** 升级确认弹窗；确认后写入民生行动 upgrade_region_<gridId> */
  _confirmUpgradeRegion(opt, onDone) {
    const { width, height } = this.scene.scale;
    const DEPTH = 1400;
    const to = REGION[opt.toKey];
    const from = REGION[opt.fromKey];
    const group = to.upgrade_group;
    const gCfg = group ? REGION_UPGRADE_GROUP[group] : null;
    const gar = this._garrisonInfo(opt.gridId, to);   // 驻扎人口说明（没有则 null）
    // 有驻扎说明时弹窗加高，内容整体上移，给底部腾出空间
    const W = 420, H = 260 + (gar ? 90 : 0), oy = gar ? -45 : 0;
    const cx = width / 2, cy = height / 2;

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.6)
      .setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);
    modal.add(this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97).setStrokeStyle(1.5, 0xffd700, 0.7));
    modal.add(this.scene.add.text(0, -H / 2 + 24, '升级确认', {
      fontSize: '16px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));
    modal.add(this.scene.add.text(0, -40 + oy,
      `将${this._gridName(opt.gridId) ? this._gridName(opt.gridId) + '的' : ''}【${from?.name ?? opt.fromKey}】\n升级为【${to.name}】？`, {
        fontSize: '17px', color: '#f5e6c8', align: 'center', lineSpacing: 6, padding: { top: 4 },
      }).setOrigin(0.5));
    modal.add(this.scene.add.text(0, 8 + oy,
      `需要 ${to.round ?? 1} 回合，升级期间原区域继续生效${this._upgradeItemsText(to) ? '\n消耗：' + this._upgradeItemsText(to) : ''}`, {
        align: 'center', lineSpacing: 4,
        fontSize: '13px', color: '#aaaaaa', padding: { top: 4 },
      }).setOrigin(0.5));
    if (gCfg?.limit) {
      modal.add(this.scene.add.text(0, 36 + oy,
        this._wrapText(`注意：${gCfg.name}升级永久限 ${gCfg.limit} 次，回合结算开始升级后不可再选择`, W - 90, {
          fontSize: '13px', color: '#ff8a65', padding: { top: 4 },
        }), { fontSize: '13px', color: '#ff8a65', align: 'center', lineSpacing: 4, padding: { top: 4 } }).setOrigin(0.5, 0));
    }

    if (gar) {
      // 驻扎人口：确认后这部分人口立即锁定（不能训练士兵 / 给别的驻扎用 / 产生人头税），每回合还要付驻扎消耗
      const garY = 36 + oy + (gCfg?.limit ? 52 : 0);
      modal.add(this.scene.add.text(0, garY,
        this._wrapText(
          `驻扎${gar.count}人口：确认后对应人口将变更为驻扎人口，每回合消耗 ${gar.upkeepText}；资源不足时该区域本回合增益失效`,
          W - 60, { fontSize: '13px', color: '#ffb74d', padding: { top: 4 } }),
        { fontSize: '13px', color: '#ffb74d', align: 'center', lineSpacing: 4, padding: { top: 4 } }).setOrigin(0.5, 0));
      if (gar.block) {
        modal.add(this.scene.add.text(0, garY + 62, gar.block, {
          fontSize: '13px', color: '#ff6b6b', fontStyle: 'bold', padding: { top: 4 },
        }).setOrigin(0.5, 0));
      }
    }

    const destroy = () => { modal.destroy(true); overlay.destroy(); };
    const addBtn = (x, key, label, onClick) => {
      const bg = this.scene.add.image(x, H / 2 - 30, key).setDisplaySize(110, 36)
        .setInteractive({ useHandCursor: true });
      const txt = this.scene.add.text(x, H / 2 - 30, label, {
        fontSize: '16px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      bg.on('pointerover', () => bg.setAlpha(0.8));
      bg.on('pointerout', () => bg.setAlpha(1));
      bg.on('pointerdown', () => bg.setAlpha(0.6));
      bg.on('pointerup', () => { bg.setAlpha(1); onClick(); });
      modal.add([bg, txt]);
    };

    addBtn(-65, 'common_btn_green', '确认', () => {
      // 再校验一次驻扎人口（弹窗期间状态可能变化）
      const block = game.getGarrisonBlockReason(this.saveData, opt.gridId, to);
      if (block) { game.showTips(this.scene, block); return; }
      // 升级消耗的道具（如羽蛇神庙的【神庙图纸】）不够时不能升级
      for (const [itemId, n] of Object.entries(to.upgrade_items ?? {})) {
        if ((Number(this.saveData.item?.[itemId]) || 0) < n) {
          game.showTips(this.scene, `缺少【${ITEM[itemId]?.name ?? itemId}】`);
          return;
        }
      }
      destroy();
      game.addAction('civil', 'upgrade_region_' + opt.gridId, {
        gridId: opt.gridId,
        regionKey: opt.toKey,
        fromRegion: opt.fromKey,
        group: group ?? null,
      }, {
        onFail: (info) => {
          if (info.reason === 'limit') game.showTips(this.scene, '民生行动数量超过上限');
        },
        onComplete: (ok) => {
          if (!ok) return;
          // 确认升级时扣除升级道具
          const bag = this.saveData.item ?? (this.saveData.item = {});
          for (const [itemId, n] of Object.entries(to.upgrade_items ?? {})) {
            bag[itemId] = (Number(bag[itemId]) || 0) - n;
            if (bag[itemId] <= 0) delete bag[itemId];
          }
          if (to.upgrade_items) saveSystem.save();
          // 关闭可能已过期的格点面板，避免显示旧状态
          if (this.scene.currentGridPanel) {
            this.scene.currentGridPanel.destroy();
            this.scene.currentGridPanel = null;
            this.scene.mapView?.clearSelectedGrid?.();
          }
          onDone?.();
        },
      });
    });
    addBtn(65, 'common_btn', '取消', () => { destroy(); });

    modal.setAlpha(0); overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [modal, overlay], alpha: 1, duration: 160 });
  }

  _openExploreFar() {
    // Step 1：选择一个有 migration 技能的闲置兵组
    this._showMigrationUnitSelector((soldierId) => {
      // Step 2：关闭当前 gridPanel（如果打开着）
      if (this.scene.currentGridPanel) {
        this.scene.currentGridPanel.destroy();
        this.scene.currentGridPanel = null;
        this.scene.mapView?.clearSelectedGrid?.();
      }

      // Step 3：计算城池（主城 + 所有分城）周边的未知格点集合
      const grids = this.saveData.map?.grids ?? {};
      const mapView = this.scene.mapView;
      const unknownSet = new Set();

      // 收集本城池所有格点 id
      const cityGridIds = [this.gridId, ...Object.keys(grids).filter(
        gn => grids[gn]?.hasMain === this.gridId
      )];

      for (const gn of cityGridIds) {
        const neighbors = mapView.getGridNeighbors(gn);
        for (const neighborGn of neighbors) {
          if (!neighborGn) continue;
          if (grids[neighborGn]) continue;          // 已发现，跳过
          unknownSet.add(neighborGn);
        }
      }

      // Step 4：进入选点模式，只点亮未知邻格
      const savedOnGridClick = mapView.onGridClick;
      mapView.onGridClick = null;

      mapView.editMode.choosePanel((selectedGn) => {
        // 地形浮窗（任意格点均可选）
        this._showExploreTerrainCard(selectedGn, soldierId, () => {
          mapView.editMode.closeChoosePanel();
          mapView.onGridClick = savedOnGridClick;
          this._hideExploreHint();
        });
      }, { devMode: false, allowedGridIds: [...unknownSet] });

      // Step 5：屏幕上方提示
      this._showExploreHint();
    });
  }

  // ── 选择开拓兵组的小窗 ────────────────────────
  _showMigrationUnitSelector(onSelect) {
    const { width, height } = this.scene.scale;
    const military = this.saveData.military ?? {};
    const candidates = Object.entries(military).filter(([, s]) => {
      if (s.currentStatus || s.dead) return false;
      return !!MILITARY_UNIT[s.name]?.special_ability?.migration;
    });

    const W = 320;
    const ITEM_H = 52;
    const H = Math.max(160, 70 + candidates.length * (ITEM_H + 10) + 56);
    const cx = width / 2, cy = height / 2;
    const DEPTH = 1300;

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.6)
      .setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);

    modal.add(this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97)
      .setStrokeStyle(1.5, 0xffd700, 0.7));
    modal.add(this.scene.add.text(0, -H / 2 + 22, '选择开拓兵组', {
      fontSize: '17px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));

    const destroy = () => { modal.destroy(true); overlay.destroy(); };

    candidates.forEach(([id, s], i) => {
      const unitName = MILITARY_UNIT[s.name]?.name ?? s.name;
      const iy = -H / 2 + 60 + i * (ITEM_H + 10);

      const itemBg = this.scene.add.rectangle(0, iy + ITEM_H / 2, W - 24, ITEM_H, 0x1e1d2e, 0.9)
        .setStrokeStyle(1, 0x44aa44, 0.8).setInteractive({ useHandCursor: true });
      const itemTxt = this.scene.add.text(0, iy + ITEM_H / 2, unitName, {
        fontSize: '16px', color: '#dddddd', padding: { top: 4 },
      }).setOrigin(0.5);

      itemBg.on('pointerover', () => { itemBg.setFillStyle(0x2a2960, 0.9); });
      itemBg.on('pointerout', () => { itemBg.setFillStyle(0x1e1d2e, 0.9); });
      itemBg.on('pointerdown', () => { destroy(); onSelect(id); });
      modal.add([itemBg, itemTxt]);
    });

    // 取消
    const btnY = H / 2 - 28;
    const cancelBg = this.scene.add.image(0, btnY, 'common_btn').setDisplaySize(110, 34)
      .setInteractive({ useHandCursor: true });
    const cancelTxt = this.scene.add.text(0, btnY, '取消', {
      fontSize: '15px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    cancelBg.on('pointerover', () => cancelBg.setAlpha(0.8));
    cancelBg.on('pointerout', () => cancelBg.setAlpha(1));
    cancelBg.on('pointerdown', () => cancelBg.setAlpha(0.6));
    cancelBg.on('pointerup', () => { cancelBg.setAlpha(1); destroy(); });
    modal.add([cancelBg, cancelTxt]);

    modal.setAlpha(0); overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [modal, overlay], alpha: 1, duration: 160 });
  }

  // ── 屏幕提示文字 ─────────────────────────────────
  _showExploreHint(text = '请选择一个未知领域开始探索') {
    this._setUiVisible(false);
    const { width } = this.scene.scale;
    this._exploreHint = this.scene.add.text(width / 2, 60, text, {
      fontSize: '20px', color: '#ffd700', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4, padding: { top: 4 },
    }).setOrigin(0.5).setDepth(2000).setScrollFactor(0);
  }

  _hideExploreHint() {
    this._setUiVisible(true);
    if (this._exploreHint) { this._exploreHint.destroy(); this._exploreHint = null; }
  }

  /**
   * 隐藏或还原 leftSideBar / bottomBar（复用 initGame 的同名逻辑）
   */
  _setUiVisible(visible) {
    for (const key of ['leftSideBar', 'bottomBar']) {
      const bar = this.scene[key];
      if (!bar) continue;
      if (typeof bar.setVisible === 'function') bar.setVisible(visible);
      if (bar.container && typeof bar.container.setVisible === 'function') {
        bar.container.setVisible(visible);
      }
      if (!visible) bar.isDisabled = true;
      else delete bar.isDisabled;
    }
  }

  // ── 格点详情浮窗（任意格点均可选） ───────────────
  _showExploreTerrainCard(gridId, soldierId, onClose) {
    // 销毁上一张卡
    if (this._terrainCard) { this._terrainCard.destroy(true); this._terrainCard = null; }

    const { width, height } = this.scene.scale;
    const W = 320, H = 140;
    const cx = width / 2;
    const cy = height - H / 2 - 16;

    const mapGridMeta = MAPS.grids?.[gridId];
    const terrainKey = mapGridMeta?.type;
    const info = (terrainKey && typeof terrainKey === 'string') ? TERRAIN[terrainKey] : null;
    const terrainName = info?.name ?? terrainKey ?? '未知地形';

    this._terrainCard = this.scene.add.container(cx, cy).setDepth(1300);

    const bg = this.scene.add.rectangle(0, 0, W, H, 0x0d0d1a, 0.92)
      .setStrokeStyle(1.5, 0x5a4a3a, 0.9);
    this._terrainCard.add(bg);

    // 地形图片
    const imgKey = `terrain_${terrainKey}`;
    if (terrainKey && this.scene.textures.exists(imgKey)) {
      const img = this.scene.add.image(-W / 2 + 60, -10, imgKey);
      const scale = Math.min(80 / img.width, 80 / img.height);
      img.setScale(scale).setOrigin(0.5);
      this._terrainCard.add(img);
    }

    // 地形名
    this._terrainCard.add(this.scene.add.text(-W / 2 + 128, -26, terrainName, {
      fontFamily: 'serif', fontSize: '22px', color: '#f5e6c8', padding: { top: 4 },
    }).setOrigin(0, 0.5));

    // 确认按钮
    const BW = 120, BH = 38;
    const btnBg = this.scene.add.image(-W / 2 + 200, 22, 'common_btn_green').setDisplaySize(BW, BH)
      .setInteractive({ useHandCursor: true });
    const btnTxt = this.scene.add.text(-W / 2 + 200, 22, '确认', {
      fontFamily: 'sans-serif', fontSize: '17px', color: '#1a1200', padding: { top: 4 },
    }).setOrigin(0.5);
    btnBg.on('pointerover', () => btnBg.setAlpha(0.8));
    btnBg.on('pointerout', () => btnBg.setAlpha(1));
    btnBg.on('pointerdown', () => btnBg.setAlpha(0.6));
    btnBg.on('pointerup', () => {
      btnBg.setAlpha(1);
      if (this._terrainCard) { this._terrainCard.destroy(true); this._terrainCard = null; }
      this._doExploreConfirm(gridId, soldierId, terrainName, onClose);
    });
    this._terrainCard.add([btnBg, btnTxt]);

    this._terrainCard.setAlpha(0);
    this.scene.tweens.add({ targets: this._terrainCard, alpha: 1, duration: 180 });
  }

  // ── 确认选定格点，写入数据 ──────────────────────
  _doExploreConfirm(gridId, soldierId, terrainName, onClose) {
    const { width, height } = this.scene.scale;
    const W = 340, H = 180;
    const cx = width / 2, cy = height / 2;
    const DEPTH = 1300;

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.6)
      .setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);

    modal.add(this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97)
      .setStrokeStyle(1.5, 0xffd700, 0.7));
    modal.add(this.scene.add.text(0, -H / 2 + 22, '开拓确认', {
      fontSize: '16px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));
    modal.add(this.scene.add.text(0, -10, `是否前往（${terrainName}）领域开拓？`, {
      fontSize: '16px', color: '#f5e6c8', align: 'center',
      wordWrap: { width: W - 40 }, padding: { top: 4 },
    }).setOrigin(0.5));

    const destroy = () => { modal.destroy(true); overlay.destroy(); };

    const addBtn = (x, key, label, onClick) => {
      const BW = 110, BH = 36;
      const bg = this.scene.add.image(x, H / 2 - 30, key).setDisplaySize(BW, BH)
        .setInteractive({ useHandCursor: true });
      const txt = this.scene.add.text(x, H / 2 - 30, label, {
        fontSize: '16px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      bg.on('pointerover', () => bg.setAlpha(0.8));
      bg.on('pointerout', () => bg.setAlpha(1));
      bg.on('pointerdown', () => bg.setAlpha(0.6));
      bg.on('pointerup', () => { bg.setAlpha(1); onClick(); });
      modal.add([bg, txt]);
    };

    addBtn(-65, 'common_btn_green', '确认', () => {
      destroy();
      onClose();

      // 写入格点（野地：有存档记录，无 isMain 也无 hasMain）
      const grids = this.saveData.map.grids;
      grids[gridId] = {
        region: null,
        buildings: {},
        products: {},
        soldier: soldierId,  // 兵组驻扎于此格点
      };

      // 兵组状态标记为行动中，初始化行驶记录
      const soldier = this.saveData.military[soldierId];
      if (soldier) {
        soldier.currentStatus = `explore_far_${gridId}`;
        soldier.visitedGrids = [gridId];   // 记录已经过的格点（含当前驻扎格）
      }

      // 加入军事行动（仅占位，回合结算时跳过）
      const actionKey = `explore_far_${soldierId}_${Date.now()}`;
      game.addAction('military', actionKey, {
        type: 'explore_far',
        soldier: soldierId,
        gridId,
        placeholder: true,
      });

      // 保存并刷新地图
      saveSystem.save().then(() => {
        this.scene.mapView?.refreshMap(this.saveData.map);
      });
    });

    addBtn(65, 'common_btn', '取消', () => { destroy(); });

    modal.setAlpha(0); overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [modal, overlay], alpha: 1, duration: 160 });
  }

  // ── 销毁 ───────────────────────────────────────
  destroy() {
    this.scene.tweens.add({
      targets: [this.root, this.overlay],
      alpha: 0, duration: 140,
      onComplete: () => {
        this.root.destroy(true);
        this.overlay.destroy();
      },
    });
  }
}

// ═══════════════════════════════════════════════════════════════
// 驻扎管理面板
//
// 入口：主城 gridPanel →“其他功能”→“驻扎管理”；非主城格点 gridPanel →“其他”页签 →“驻扎管理”
// （建成过首都 / 王城之后才会出现，见 game.hasCapitalBuilt）。
// 列出【当前这个格点自己】区域里所有已建成、需要驻扎人口的区域 / 建筑（同属一个主城的其它格点不管，
// 主城也只管主城格点自己），每项一个开关：
//   · 关闭后：不再消耗驻扎资源，每回合收益 / buff 等效果同样关闭（和“消耗不足”一样的失效规则，
//     永久效果如住房、槽位、兵种人口上限不受影响）；驻扎的人口仍然锁定。
//   · 开关不占用任何行动，立即生效（收入会马上重算）。
//   · 关闭的区域 / 建筑在 gridPanel 里会显示圆圈“关”字，悬浮详情第一行右侧显示红色“已关闭”。
// ═══════════════════════════════════════════════════════════════
export class GarrisonManagePanel {
  constructor(scene, saveData, gridId) {
    this.scene = scene;
    this.saveData = saveData;
    this.gridId = gridId;
    this._build();
  }

  _gridName(gridId) {
    const g = this.saveData.map?.grids?.[gridId];
    if (g?.isMain) return g.name || this.saveData.capital || '主城';
    return ''; // 非主城格点不显示"格点gx"这种编号
  }

  /** { food:4, culture:1 } → “食物×4　文化×1” */
  _costText(cost) {
    const parts = Object.entries(cost ?? {}).map(([r, v]) => `${get.translation(r)}×${v}`);
    return parts.length ? parts.join('　') : '无';
  }

  _build() {
    const { width, height } = this.scene.scale;
    const DEPTH = 1300;
    const W = Math.min(600, width - 40);
    const PAD = 14, ROW_H = 70, ROW_GAP = 10;
    const HEAD_H = 76, FOOT_H = 64;
    this._W = W; this._PAD = PAD; this._ROW_H = ROW_H; this._ROW_GAP = ROW_GAP;

    const count = Math.max(1, game.getGridGarrisonObjects(this.saveData, this.gridId).length);
    const contentH = count * (ROW_H + ROW_GAP) - ROW_GAP;
    const viewH = Math.min(contentH, height - 80 - HEAD_H - FOOT_H);
    const H = HEAD_H + viewH + FOOT_H;
    const cx = width / 2, cy = height / 2;
    this._cx = cx; this._cy = cy; this._H = H;
    this._listTop = -H / 2 + HEAD_H;

    this.overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.6)
      .setDepth(DEPTH).setInteractive();
    this.modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);
    this.modal.add(this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97).setStrokeStyle(1.5, 0xffd700, 0.7));
    this.modal.add(this.scene.add.text(0, -H / 2 + 24, '驻扎管理', {
      fontSize: '18px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));
    // 合计行（随开关刷新）
    this.sumText = this.scene.add.text(0, -H / 2 + 52, '', {
      fontSize: '13px', color: '#aaaaaa', padding: { top: 4 },
    }).setOrigin(0.5);
    this.modal.add(this.sumText);

    this.list = this.scene.add.container(0, this._listTop);
    this.modal.add(this.list);

    // 超出时用遮罩 + 滚轮滚动（和“升级区域”弹窗同一套做法）
    this._wheelFn = null;
    this._maskGfx = null;
    this._scrollY = 0;
    if (contentH > viewH) {
      this._maskGfx = this.scene.make.graphics({ x: 0, y: 0, add: false });
      this._maskGfx.fillStyle(0xffffff).fillRect(cx - W / 2, cy + this._listTop, W, viewH);
      this.list.setMask(this._maskGfx.createGeometryMask());
      const maxScroll = contentH - viewH;
      this._wheelFn = (pointer, objs, dx, dy) => {
        this._scrollY = Phaser.Math.Clamp(this._scrollY + dy * 0.5, 0, maxScroll);
        this.list.y = this._listTop - this._scrollY;
      };
      this.scene.input.on('wheel', this._wheelFn);
    }

    // 关闭
    const btnY = H / 2 - 30;
    const closeBg = this.scene.add.image(0, btnY, 'common_btn').setDisplaySize(110, 34)
      .setInteractive({ useHandCursor: true });
    const closeTxt = this.scene.add.text(0, btnY, '关闭', {
      fontSize: '15px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    closeBg.on('pointerover', () => closeBg.setAlpha(0.8));
    closeBg.on('pointerout', () => closeBg.setAlpha(1));
    closeBg.on('pointerdown', () => closeBg.setAlpha(0.6));
    closeBg.on('pointerup', () => { closeBg.setAlpha(1); this.destroy(); });
    this.modal.add([closeBg, closeTxt]);

    this._render();

    this.modal.setAlpha(0); this.overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [this.modal, this.overlay], alpha: 1, duration: 160 });
  }

  /** 按当前存档重画列表（切换开关后也走这里） */
  _render() {
    const { _W: W, _PAD: PAD, _ROW_H: ROW_H, _ROW_GAP: ROW_GAP } = this;
    this.list.removeAll(true);
    const objs = game.getGridGarrisonObjects(this.saveData, this.gridId);

    // 合计：当前开着的项每回合的总消耗
    const sum = {};
    for (const o of objs) if (!o.off) for (const [r, v] of Object.entries(o.cost)) sum[r] = (sum[r] ?? 0) + v;
    this.sumText.setText(objs.length ? `每回合驻扎消耗合计：${this._costText(sum)}` : '');

    if (!objs.length) {
      this.list.add(this.scene.add.text(0, ROW_H / 2, '暂无需要驻扎的区域 / 建筑', {
        fontSize: '15px', color: '#888888', padding: { top: 4 },
      }).setOrigin(0.5));
      return;
    }

    objs.forEach((o, i) => {
      const y = i * (ROW_H + ROW_GAP);
      const status = this.saveData.garrison_status?.[o.gridId];
      const failed = !o.off && (o.kind === 'region' ? status?.region === false : status?.buildings?.[o.key] === false);

      const rowBg = this.scene.add.rectangle(0, y + ROW_H / 2, W - PAD * 2, ROW_H, 0x1e1d2e, 0.95)
        .setStrokeStyle(1.5, o.off ? 0x555555 : 0xffd700, o.off ? 0.6 : 0.5);
      const name = this.scene.add.text(-W / 2 + PAD * 2, y + 8, `${o.cfg.name}`, {
        fontSize: '17px', color: o.off ? '#888888' : '#ffffff', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0, 0);
      let detail, detailColor = '#aaaaaa';
      if (o.off) { detail = `驻扎 ${o.count} 人　已关闭：不消耗资源，收益效果关闭`; detailColor = '#cc6666'; }
      else {
        detail = `驻扎 ${o.count} 人　每回合消耗：${this._costText(o.cost)}`;
        if (failed) { detail += '　（上回合资源不足，已失效）'; detailColor = '#ff8a65'; }
      }
      const info = this.scene.add.text(-W / 2 + PAD * 2, y + 40, detail, {
        fontSize: '13px', color: detailColor, padding: { top: 4 },
      }).setOrigin(0, 0);

      // 开关按钮
      const BW = 72, BH = 32;
      const bx = W / 2 - PAD * 2 - BW / 2, by = y + ROW_H / 2;
      const btn = this.scene.add.rectangle(bx, by, BW, BH, o.off ? 0x3a2222 : 0x1f3a22, 1)
        .setStrokeStyle(2, o.off ? 0xc62828 : 0x4caf50, 1)
        .setInteractive({ useHandCursor: true });
      const btnTxt = this.scene.add.text(bx, by, o.off ? '已关闭' : '已开启', {
        fontSize: '14px', color: o.off ? '#ef5350' : '#81c784', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      btn.on('pointerover', () => btn.setAlpha(0.8));
      btn.on('pointerout', () => btn.setAlpha(1));
      btn.on('pointerup', () => this._toggle(o));

      this.list.add([rowBg, name, info, btn, btnTxt]);
    });
  }

  _toggle(o) {
    const sd = this.saveData;
    game.setGarrisonManualOff(sd, o.gridId, o.kind, o.key, !o.off);
    game.refreshTurnIncome(sd);          // 收益立刻按新的开关状态重算
    saveSystem.save();
    this.scene.topInfoBar?.refresh();
    // 刷新正在显示的 gridPanel，让“关”标记立即出现 / 消失
    const gp = this.scene.currentGridPanel;
    if (gp?.switchTab && gp.currentTab) gp.switchTab(gp.currentTab);
    this._render();
  }

  destroy() {
    if (this._wheelFn) { this.scene.input.off('wheel', this._wheelFn); this._wheelFn = null; }
    if (this._maskGfx) { this.list.clearMask(true); this._maskGfx = null; }
    this.modal.destroy(true);
    this.overlay.destroy();
  }
}
// ═══════════════════════════════════════════════════════════════
// 【探索周边】回合结算后的结果弹窗（gameScene 回合结算第 14 步调用）
// reports: [{ terrainName, unitName, roll, event, rewardText, items }]
//   items：事件奖励里的物品 { [物品编号]: 数量 }，在描述和确定按钮之间显示物品图标（样式同副本的通关奖励）
// ═══════════════════════════════════════════════════════════════
export function showExploreNearResults(scene, reports) {
  if (!reports?.length) return;

  // 先把还没加载的物品图标加载好（纹理 key 和其他界面共用：item_<编号>）
  const toLoad = new Set();
  for (const r of reports) {
    for (const id of Object.keys(r.items ?? {})) {
      const key = `item_${id}`;
      if (!scene.textures.exists(key) && ITEM[id]?.image) toLoad.add(id);
    }
  }
  if (toLoad.size === 0) { _buildExploreNearResults(scene, reports); return; }
  let left = toLoad.size;
  const onDone = () => {
    if (--left > 0) return;
    scene.load.off('filecomplete', onDone);
    scene.load.off('loaderror', onDone);
    _buildExploreNearResults(scene, reports);
  };
  scene.load.on('filecomplete', onDone);
  scene.load.on('loaderror', onDone); // 加载失败也照常弹窗，只是没有图标
  toLoad.forEach(id => scene.load.image(`item_${id}`, ITEM[id].image));
  scene.load.start();
}

function _buildExploreNearResults(scene, reports) {
  const { width, height } = scene.scale;
  const W = 460, pad = 20;
  const DEPTH = 2100;
  const tip = _createItemTip(scene, DEPTH + 50);

  const overlay = scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.6)
    .setDepth(DEPTH).setInteractive();
  const modal = scene.add.container(width / 2, height / 2).setDepth(DEPTH + 1);
  const bg = scene.add.rectangle(0, 0, W, 10, 0x12111e, 0.97).setStrokeStyle(1.5, 0xffd700, 0.7);
  modal.add(bg);

  // ── 1. 事件文字（可滚动）：先在 textBox 里从 y = 0 往下排 ──
  const textBox = scene.add.container(0, 0);
  let ty = 0;
  const addText = (text, style, gap = 6) => {
    const t = scene.add.text(-W / 2 + pad, ty, text, {
      padding: { top: 3 }, wordWrap: { width: W - pad * 2 - 10, useAdvancedWrap: true }, lineSpacing: 4, ...style,
    }).setOrigin(0, 0);
    textBox.add(t);
    ty += t.height + gap;
  };
  reports.forEach((r, i) => {
    if (i > 0) ty += 10;
    addText(`${r.unitName}探索了【${r.terrainName}】`, { fontSize: '15px', color: '#f5e6c8', fontStyle: 'bold' }, 4);
    addText(`事件：${r.event?.name ?? `结果${r.roll?.total ?? ''}`}`, { fontSize: '14px', color: '#ffffff' }, 2);
    if (r.event?.des) addText(r.event.des, { fontSize: '13px', color: '#bbbbbb' }, 6);
    addText(r.rewardText ? `获得：${r.rewardText}` : '没有获得奖励', { fontSize: '13px', color: r.rewardText ? '#7ddc7d' : '#888888' }, 4);
  });
  const textH = Math.max(0, ty - 4);

  // ── 2. 所有获得的材料（同一种合并数量），统一放在最下面、确定按钮上方，不滚动 ──
  const itemTotals = {};
  for (const r of reports) {
    for (const [id, n] of Object.entries(r.items ?? {})) {
      if (n > 0) itemTotals[id] = (itemTotals[id] ?? 0) + n;
    }
  }
  const items = Object.entries(itemTotals);
  const boxSize = 60, boxGap = 14, boxRowH = boxSize + 34;
  const perRow = Math.max(1, Math.floor((W - pad * 2 + boxGap) / (boxSize + boxGap)));
  const itemRows = Math.ceil(items.length / perRow);
  const itemsH = items.length > 0 ? itemRows * boxRowH : 0;

  // ── 3. 计算整体高度：超过屏幕可用高度时，只有文字区域缩短并可滚动 ──
  const title = scene.add.text(0, 0, '探索周边', {
    fontSize: '20px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
  }).setOrigin(0.5, 0);
  const titleH = title.height + 14;
  const BTN_H = 36;
  const fixedH = pad + titleH + (items.length > 0 ? 12 + itemsH : 0) + 14 + BTN_H + pad;
  const maxH = height - 40;
  const viewH = Math.min(textH, Math.max(60, maxH - fixedH));
  const H = fixedH + viewH;
  bg.setSize(W, H);

  const top = -H / 2;
  title.setY(top + pad - 4);
  modal.add(title);

  const viewTop = top + pad + titleH;
  textBox.setY(viewTop);
  modal.add(textBox);

  // 文字超出可视区域：遮罩 + 滚轮 / 拖动滚动，右侧显示滚动条
  const maxScroll = Math.max(0, textH - viewH);
  let wheelHandler = null;
  let maskGfx = null;
  if (maxScroll > 0) {
    const cx = width / 2, cy = height / 2;
    maskGfx = scene.make.graphics({ x: 0, y: 0, add: false });
    maskGfx.fillStyle(0xffffff);
    maskGfx.fillRect(cx - W / 2 + 4, cy + viewTop, W - 8, viewH);
    textBox.setMask(maskGfx.createGeometryMask());

    const trackX = W / 2 - 10;
    const track = scene.add.rectangle(trackX, viewTop + viewH / 2, 4, viewH, 0x000000, 0.4);
    const thumbH = Math.max(24, viewH * viewH / textH);
    const thumb = scene.add.rectangle(trackX, viewTop + thumbH / 2, 4, thumbH, 0xb8963e, 0.9);
    modal.add([track, thumb]);

    let scrollY = 0;
    const setScroll = (v) => {
      scrollY = Math.max(0, Math.min(maxScroll, v));
      textBox.setY(viewTop - scrollY);
      thumb.setY(viewTop + thumbH / 2 + (viewH - thumbH) * (scrollY / maxScroll));
    };
    const inView = (ptr) => Math.abs(ptr.x - cx) <= W / 2 && ptr.y >= cy + viewTop && ptr.y <= cy + viewTop + viewH;
    wheelHandler = (ptr, objs, dx, dy) => { if (inView(ptr)) setScroll(scrollY + dy * 0.5); };
    scene.input.on('wheel', wheelHandler);

    // 拖动文字区域滚动
    const dragZone = scene.add.rectangle(0, viewTop + viewH / 2, W - 24, viewH, 0, 0).setInteractive();
    let dragFrom = null;
    dragZone.on('pointerdown', (ptr) => { dragFrom = { y: ptr.y, s: scrollY }; });
    dragZone.on('pointermove', (ptr) => { if (dragFrom && ptr.isDown) setScroll(dragFrom.s - (ptr.y - dragFrom.y)); });
    dragZone.on('pointerup', () => { dragFrom = null; });
    dragZone.on('pointerout', () => { dragFrom = null; });
    modal.addAt(dragZone, 1);
  }

  // 材料图标：方框 + 图标，右下角数量，下方物品名（样式同副本通关奖励），每行居中；鼠标悬浮显示物品浮窗
  if (items.length > 0) {
    const itemsTop = viewTop + viewH + 12;
    items.forEach(([itemId, count], k) => {
      const row = Math.floor(k / perRow);
      const inRow = Math.min(perRow, items.length - row * perRow);
      const rowW = inRow * boxSize + (inRow - 1) * boxGap;
      const bx = -rowW / 2 + (k % perRow) * (boxSize + boxGap);
      const by = itemsTop + row * boxRowH;
      modal.add(scene.add.rectangle(bx, by, boxSize, boxSize, 0x2a2418, 0.9).setOrigin(0, 0)
        .setStrokeStyle(2, 0x8a6a2a, 1));
      const key = `item_${itemId}`;
      if (scene.textures.exists(key)) {
        const img = game.addFittedImage(scene, bx + boxSize / 2, by + boxSize / 2, key, boxSize - 8, boxSize - 8);
        if (img) modal.add(img);
      }
      modal.add(scene.add.text(bx + boxSize - 4, by + boxSize - 2, `×${count}`, {
        fontSize: '14px', color: '#ffffff', fontStyle: 'bold', padding: { top: 2 },
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(1, 1));
      modal.add(scene.add.text(bx + boxSize / 2, by + boxSize + 12, ITEM[itemId]?.name ?? `物品${itemId}`, {
        fontSize: '13px', color: '#e8e2d0', align: 'center', padding: { top: 4 },
      }).setOrigin(0.5));
      const hit = scene.add.rectangle(bx, by, boxSize, boxSize, 0, 0).setOrigin(0, 0).setInteractive();
      hit.on('pointerover', (ptr) => tip.show(itemId, ptr));
      hit.on('pointermove', (ptr) => tip.move(ptr));
      hit.on('pointerout', () => tip.hide());
      modal.add(hit);
    });
  }

  // 确定按钮
  const btnY = H / 2 - pad - BTN_H / 2 + 4;
  const okBg = scene.add.image(0, btnY, 'common_btn_green').setDisplaySize(110, BTN_H).setInteractive({ useHandCursor: true });
  const okTxt = scene.add.text(0, btnY, '确定', {
    fontSize: '16px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
  }).setOrigin(0.5);
  const close = () => {
    tip.hide();
    if (wheelHandler) scene.input.off('wheel', wheelHandler);
    modal.destroy(true);
    overlay.destroy();
    maskGfx?.destroy();
  };
  okBg.on('pointerover', () => okBg.setAlpha(0.8));
  okBg.on('pointerout', () => okBg.setAlpha(1));
  okBg.on('pointerdown', () => okBg.setAlpha(0.6));
  okBg.on('pointerup', () => { okBg.setAlpha(1); close(); });
  modal.add([okBg, okTxt]);

  modal.setAlpha(0); overlay.setAlpha(0);
  scene.tweens.add({ targets: [modal, overlay], alpha: 1, duration: 160 });
}

/**
 * 物品浮窗（和副本通关奖励 dungeonListView / 仓库 packageView 的物品浮窗显示相同）：
 * 第一行物品名（金色加粗），其下依次是 info、细节参数（ITEM[id].property）和 ref，空字段不显示；
 * 跟随鼠标，贴近屏幕边缘时翻到指针另一侧。
 */
function _createItemTip(scene, depth) {
  let tip = null;
  const api = {
    show(itemId, ptr) {
      api.hide();
      const def = ITEM[itemId];
      const W = 240, pad = 10;
      tip = scene.add.container(0, 0).setDepth(depth);
      const bg = scene.add.rectangle(0, 0, W, 10, 0x111122, 0.95).setOrigin(0, 0).setStrokeStyle(1, 0xb8963e, 1);
      tip.add(bg);
      let ty = pad;
      const addLine = (text, style, gap) => {
        const t = scene.add.text(pad, ty, text, {
          padding: { top: 2 }, wordWrap: { width: W - pad * 2, useAdvancedWrap: true }, lineSpacing: 3, ...style,
        }).setOrigin(0, 0);
        tip.add(t);
        ty += t.height + gap;
      };
      addLine(def?.name ?? `物品${itemId}`, { fontSize: '16px', color: '#ffcc44', fontStyle: 'bold' }, 6);
      if (def?.info) addLine(def.info, { fontSize: '13px', color: '#dddddd' }, 6);
      const propLines = getItemPropertyLines(itemId);
      if (propLines.length > 0) addLine(propLines.join('\n'), { fontSize: '13px', color: '#e6c77a' }, 6);
      if (def?.ref) addLine(def.ref, { fontSize: '13px', color: '#9ec7ff' }, 6);
      const H = ty - 6 + pad;
      bg.setSize(W, H);
      tip._w = W; tip._h = H;
      api.move(ptr);
    },
    move(ptr) {
      if (!tip || !ptr) return;
      const { width, height } = scene.scale;
      let tx = ptr.x + 16, ty = ptr.y + 16;
      if (tx + tip._w > width - 8) tx = ptr.x - 16 - tip._w;
      if (ty + tip._h > height - 8) ty = ptr.y - 16 - tip._h;
      tip.setPosition(Math.max(8, tx), Math.max(8, ty));
    },
    hide() {
      if (tip) { tip.destroy(true); tip = null; }
    },
  };
  return api;
}
