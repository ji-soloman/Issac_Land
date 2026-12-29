// src/view/system/GridPanel.js
import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { get } from '../../system/i18n.js';
import { terrain } from '../../data/terrain.js';
import { REGION, getRegionUpgradeBlockReason } from '../../data/region.js';
import { MAPS } from '../../data/map/EWland/map.js';
import { game, TOP_BAR_H } from '../../system/function.js';
import { BUILDING } from '../../data/building.js';
import { RACES, canFoundCityOn, getCityTerrainText, applyRaceCostModsDetailed, getRaceRegionIncome, getRaceBuildingIncome } from '../../data/race.js';
import { MILITARY_UNIT } from '../../data/military_unit.js';
import { saveSystem } from '../../system/saveSystem.js';
import { GRID_BTN_IMG } from '../../data/gridButtonImages.js';
import { GarrisonManagePanel } from './gridMainOtherFunctions.js';
import { DungeonSelector } from './dungeonSelector.js';
import {
  BARBARIAN_CONFIG, getBarbarianAt, isCityFallen, hasActiveMainCity, defeatBarbarian, grantBarbarianReward,
} from '../../system/barbarian.js';

const colorMap = {
  living: 0xF2D8A7,
  farm: 0x6DBE45,
  mine: 0x2A9D8F, // 矿区：青绿色，和没建区域的灰色格子区分开
  harbor: 0x2E86C1,
  pasture: 0xA3B83A,
  military: 0xB03A2E,
  academy: 0x4B6CB7,
  holy: 0xE8C547,
  trade: 0xE67E22,
  entertainment: 0xC65DFF,
  industry: 0xA04000,
  special: 0x7D3C98
};

export class GridPanel {
  constructor(scene, gridId, data) {
    this.scene = scene;
    this.gridId = gridId;
    this.gridData = data.map.grids[gridId];
    this.data = data;
    this.isAnimating = false;
    // 地形信息统一来自 MAP 配置表（MAPS.grids），而不是存档格点自己存储的字段，
    // 保证和 InitGame / MapView 里对同一张地图地形的读取方式一致
    this.terrainInfo = MAPS.grids?.[gridId];

    this.currentTab = null;

    this.create();
  }

  create() {
    const { width, height } = this.scene.scale;

    this.container = this.scene.add.container(0, 0);
    this.container.setDepth(1000);

    // ====== 面板参数 ======
    this.panelWidth = width * 0.25;
    this.panelHeight = height;
    this.rightX = width;
    this.panelStartX = this.rightX - this.panelWidth;

    // ====== 地形背景图片 ======
    const terrainType = this.terrainInfo?.type || 'land';
    const terrainConfig = terrain[terrainType];
    const terrainImageKey = `terrain_${terrainType}`;

    const terrainBg = this.scene.add.image(this.panelStartX + this.panelWidth / 2, this.panelHeight / 2, terrainImageKey);
    terrainBg.setOrigin(0.5);

    const coverScale = Math.max(
      this.panelWidth / terrainBg.width,
      this.panelHeight / terrainBg.height
    );
    terrainBg.setScale(coverScale);

    const bgMaskShape = this.scene.make.graphics();
    bgMaskShape.fillStyle(0xffffff);
    bgMaskShape.fillRect(this.panelStartX, 0, this.panelWidth, this.panelHeight);
    const bgMask = bgMaskShape.createGeometryMask();
    terrainBg.setMask(bgMask);

    this.container.add(terrainBg);

    // ====== 背景矩形 ======
    let bgOpacity = 0.9;
    if (this.data && this.data.settings && typeof this.data.settings.grid_opacity === 'number') {
      const op = this.data.settings.grid_opacity;
      if (op > 0 && op < 1) {
        bgOpacity = op;
      }
    }
    const bg = this.scene.add.rectangle(this.panelStartX, 0, this.panelWidth, this.panelHeight, 0xf4f0e6, bgOpacity);
    bg.setOrigin(0, 0);
    bg.setInteractive();

    bg.on('wheel', (pointer, dx, dy, dz, event) => {
      this.scrollContent(dy);
    });
    this.container.add(bg);

    // ====== 标题 ======
    const titleY = 25 + TOP_BAR_H; // 顶部让给常驻的资源条
    const titleText = this.scene.add.text(this.panelStartX + this.panelWidth / 2, titleY, this.getGridName(this.gridId, this.data), {
      fontSize: '32px',
      color: '#2c3e50',
      fontStyle: 'bold',
      padding: { top: 5 },
      shadow: { offsetX: 1, offsetY: 1, color: '#ffffff', fill: true }
    }).setOrigin(0.5, 0);
    this.container.add(titleText);

    // ====== 地形文字 ======
    let terrainName = '';
    if (this.terrainInfo && this.terrainInfo.type && terrain && terrain[this.terrainInfo.type]) {
      const tInfo = terrain[this.terrainInfo.type];
      terrainName = tInfo.name ? tInfo.name : (typeof tInfo === 'string' ? tInfo : '');
    }
    const terrainY = titleY + 45; // 放在区名下方，给区名留出足够空间
    const terrainText = this.scene.add.text(this.panelStartX + this.panelWidth / 2, terrainY, terrainName, {
      fontSize: '18px',
      color: '#555555',
      fontStyle: 'bold',
      padding: { top: 5 },
      shadow: { offsetX: 1, offsetY: 1, color: '#ffffff', fill: true }
    }).setOrigin(0.5, 0);
    this.container.add(terrainText);

    // ====== 关闭按钮 ======
    const closeBtnX = this.rightX - 25;
    const closeBtnY = 25 + TOP_BAR_H;

    const closeBg = this.scene.add.circle(closeBtnX, closeBtnY, 18, 0xd32f2f, 0.9);
    closeBg.setInteractive({ useHandCursor: true });
    const closeText = this.scene.add.text(closeBtnX, closeBtnY, '×', {
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'bold',
      padding: { top: 5 },
    }).setOrigin(0.5);

    this.container.add([closeBg, closeText]);

    closeBg.on('pointerover', () => {
      closeBg.setFillStyle(0xff5252, 1);
      this.scene.input.setDefaultCursor('pointer');
    });
    closeBg.on('pointerout', () => {
      closeBg.setFillStyle(0xd32f2f, 0.9);
      this.scene.input.setDefaultCursor('default');
    });
    closeBg.on('pointerdown', () => {
      if (this.isAnimating) return;
      this.close();
    });

    // ====== 顶部标签页 ======
    this.tabsStartY = terrainY + 50; // 向下平移，完全避开上方地形文字的范围
    this.createTabs();

    // ====== 滚动内容区域 ======
    this.contentStartY = this.tabsStartY + 35; // 避开标签按钮的下边缘
    this.contentHeightArea = this.panelHeight - this.contentStartY;

    this.contentContainer = this.scene.add.container(0, 0);
    this.container.add(this.contentContainer);

    const maskShape = this.scene.make.graphics();
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(this.panelStartX, this.contentStartY, this.panelWidth, this.contentHeightArea);
    const mask = maskShape.createGeometryMask();
    this.contentContainer.setMask(mask);

    // ====== Tooltip 悬浮窗 ======
    // 背景透明度修改为 0.8
    this.ttBg = this.scene.add.rectangle(0, 0, 100, 30, 0xffffff, 0.8);
    this.ttBg.setStrokeStyle(2, 0x1976D2);
    this.ttText = this.scene.add.text(0, 0, '', {
      fontSize: '14px',
      color: '#1976D2',
      fontStyle: 'bold',
      align: 'left', // 左对齐以便加成列表显示美观
      lineSpacing: 4,
      padding: { top: 5 },
    }).setOrigin(0.5);

    // 第一行最右侧的红色“已关闭”标签（驻扎被手动关闭的区域 / 建筑才显示）；ttMeasure 只用来量第一行名字的宽度
    this.ttTag = this.scene.add.text(0, 0, '已关闭', {
      fontSize: '14px', color: '#e53935', fontStyle: 'bold', padding: { top: 5 },
    }).setOrigin(1, 0).setVisible(false);
    this.ttMeasure = this.scene.add.text(0, 0, '', {
      fontSize: '14px', fontStyle: 'bold', padding: { top: 5 },
    }).setVisible(false);

    this.tooltipContainer = this.scene.add.container(0, 0, [this.ttBg, this.ttText, this.ttTag, this.ttMeasure]);
    this.tooltipContainer.setDepth(2000);
    this.tooltipContainer.setVisible(false);
    this.container.add(this.tooltipContainer);

    // ====== 进入动画 ======
    this.playEnterAnimation();

    // 默认打开“建设”页签
    this.switchTab('build');
  }

  createTabs() {
    const isWilderness = !this.gridData?.isMain && !this.gridData?.hasMain;

    // 【野蛮人入侵】野蛮人在这一格：整个面板换成【迎击蛮族】；所属主城已沦陷（且野蛮人不在这一格）：面板锁住
    if (getBarbarianAt(this.data, this.gridId)) {
      this.tabButtons = {};
      this._panelMode = 'barbarian';
      return;
    }
    if (isCityFallen(this.data.map?.grids, this.gridId)) {
      this.tabButtons = {};
      this._panelMode = 'fallen';
      return;
    }

    if (isWilderness) {
      // 野地：不显示 tab，内容在 switchTab 里渲染（此时 contentContainer 已创建）
      this.tabButtons = {};
      this._isWilderness = true;
      return;
    }

    // 第三个页签：主城是"奇迹"（创建奇迹），非主城的附属格点没有奇迹功能，改为"其他"
    const isMain = !!this.gridData?.isMain;
    const tabNames = [
      { id: 'build', name: '建设' },
      { id: 'product', name: '物产' },
      isMain ? { id: 'wonder', name: '奇迹' } : { id: 'other', name: '其他' },
    ];

    const tabWidth = (this.panelWidth - 40) / 3;
    const tabHeight = 40;
    let startX = this.panelStartX + 20;

    this.tabButtons = {};

    tabNames.forEach((tab, index) => {
      const tabX = startX + index * tabWidth + tabWidth / 2;

      const bg = this.scene.add.rectangle(tabX, this.tabsStartY, tabWidth - 5, tabHeight, 0xbdc3c7, 1);
      bg.setInteractive({ useHandCursor: true });
      bg.setStrokeStyle(2, 0x95a5a6);

      const text = this.scene.add.text(tabX, this.tabsStartY, tab.name, {
        fontSize: '18px',
        color: '#333333',
        fontStyle: 'bold',
        padding: { top: 5 },
      }).setOrigin(0.5);

      bg.on('pointerdown', () => {
        if (this.currentTab === tab.id) return;
        this.switchTab(tab.id);
      });

      this.tabButtons[tab.id] = { bg, text };
      this.container.add([bg, text]);
    });
  }

  // 野地内容区
  _renderWildernessTab(startY = null) {
    // startY：从这个位置接着往下画（野蛮人面板里，迎击按钮下面再接移民星舟的按钮），不清空内容
    if (startY == null) this.contentContainer.removeAll(true);
    let y = startY ?? this.contentStartY + 20;
    const centerX = this.panelStartX + this.panelWidth / 2;
    const btnWidth = this.panelWidth * 0.8;
    const btnHeight = 45;

    // 实时读取当前格点数据（建城后 gridData 缓存已失效，需要重新获取）
    const gridData = this.data.map.grids[this.gridId];
    const soldierId = gridData?.soldier;
    const soldier = soldierId ? this.data.military?.[soldierId] : null;
    const template = soldier ? MILITARY_UNIT[soldier.name] : null;
    const hasMigration = !!template?.special_ability?.migration && !soldier?.dead; // 阵亡的星舟不能再动

    // 本回合是否已使用继续开拓行动
    const actionKey = `explore_continue_${soldierId}`;
    const alreadyUsed = !!(this.data.actionList?.others?.[actionKey]);

    // 行驶总格点数（visitedGrids 记录所有经过格点，含起始格，≥12 不可继续）
    const visited = soldier?.visitedGrids ?? [];
    const travelCount = visited.length;
    const maxTravel = 12;
    const travelFull = travelCount >= maxTravel;

    // 移民星舟只能开往完全没探索过的格点；相邻格点都已探索（空地 / 城区）时，按钮换成【星船靠岸】（解散，不消耗行动）。
    // 每回合只能行动一次：本回合已经开拓过的星舟，要到下回合才能靠岸。
    // 行驶满 12 格的星舟回合结算时会自动解散，不提供靠岸（走下面"无法继续移动"的提示）
    const noWayOut = hasMigration && !travelFull && !this._hasUnknownNeighbor();
    if (hasMigration && noWayOut) {
      this.createActionButton(
        '星船靠岸', centerX, y, btnWidth, btnHeight,
        0x5d4037, !alreadyUsed,
        () => this._showShipLandConfirm(soldierId),
        '#ffffff', GRID_BTN_IMG.migration,
      );
      y += btnHeight + 15;
      if (alreadyUsed) {
        this.contentContainer.add(this.scene.add.text(centerX, y, '本回合已行动', {
          fontSize: '14px', color: '#666666', padding: { top: 4 },
        }).setOrigin(0.5, 0.5));
        y += 24;
      }
      y += 15;
    }
    else if (hasMigration) {
      const canExplore = !alreadyUsed && !travelFull;
      this.createActionButton(
        '继续开拓', centerX, y, btnWidth, btnHeight,
        0x2e7d32, canExplore,
        () => this._startContinueExplore(soldierId, actionKey),
        '#ffffff', GRID_BTN_IMG.migration,
      );
      y += btnHeight + 15;

      if (alreadyUsed) {
        this.contentContainer.add(this.scene.add.text(centerX, y, '本回合已行动', {
          fontSize: '14px', color: '#666666', padding: { top: 4 },
        }).setOrigin(0.5, 0.5));
        y += 24;
      } else if (travelFull) {
        this.contentContainer.add(this.scene.add.text(centerX, y, `已行驶 ${travelCount}/${maxTravel} 格，无法继续移动`, {
          fontSize: '13px', color: '#884444', padding: { top: 4 },
          wordWrap: { width: btnWidth },
        }).setOrigin(0.5, 0.5));
        y += 28;
      } else {
        this.contentContainer.add(this.scene.add.text(centerX, y, `已行驶 ${travelCount}/${maxTravel} 格`, {
          fontSize: '13px', color: '#666666', padding: { top: 4 },
        }).setOrigin(0.5, 0.5));
        y += 24;
      }
      y += 15;
    }

    // 空地开发：只有某个主城第二圈的野地才有这个按钮；消耗 1 民生行动 + 财富，回合结算后并入该主城
    // 停着移民星舟的空地不能开发（不显示按钮）
    const devMain = hasMigration ? null : this._findDevelopMainCity();
    if (devMain) {
      const pending = !!this.data.actionList?.civil?.['develop_wild_' + this.gridId];
      const canDev = !pending && game.hasAvailableAction('civil');
      // 已经下达开发（等回合结算）的空地，按钮显示"空地开发中"并变灰
      this.createActionButton(pending ? '空地开发中' : '空地开发', centerX, y, btnWidth, btnHeight, 0x6d4c41, canDev,
        () => this._showDevelopWildConfirm(devMain));
      y += btnHeight + 15;
    }

    // 建设新城：与所有已存在主城的最短格点距离都 > 8，且该种族允许在这种地形上建城（见 race.js 的 found_terrain）
    const farEnough = this._isFarFromAllCities();
    const terrainOk = this._canFoundCityHere();
    if (farEnough && !terrainOk) {
      const raceName = RACES[this.data.race]?.name ?? '该种族';
      const terrainName = terrain[this.terrainInfo?.type]?.name ?? '此地形';
      this.contentContainer.add(this.scene.add.text(centerX, y + 10,
        `${raceName}无法在【${terrainName}】建城\n可建城地形：${getCityTerrainText(this.data.race, this.data.subRace)}`, {
          fontSize: '13px', color: '#884444', padding: { top: 4 }, align: 'center',
          wordWrap: { width: btnWidth },
        }).setOrigin(0.5, 0));
      y += 60;
    }
    if (farEnough && terrainOk) {
      this.createActionButton(
        '建设新城', centerX, y, btnWidth, btnHeight,
        0x1565c0, true,
        () => this._onBuildNewCity(),
        '#ffffff', GRID_BTN_IMG.build_new_city,
      );
      y += btnHeight + 10;
    }

    if (!hasMigration && !this._isFarFromAllCities()) {
      this.contentContainer.add(this.scene.add.text(centerX, y + 20, '空地', {
        fontSize: '18px', color: '#666666', padding: { top: 4 },
      }).setOrigin(0.5, 0));
    }
  }

  // ════════════════════════════════════════════════
  // 【野蛮人入侵】迎击蛮族 / 沦陷城池（规则见 system/barbarian.js）
  // ════════════════════════════════════════════════

  /**
   * 能出战迎击蛮族的兵组：没阵亡、没在执行任务（斥候探索等有 currentStatus），且不是移民星舟（行驶中）。
   * 迎击占用的"其他行动"没有上限：只要还有这样的兵组，就能一直迎击，直到全部阵亡。
   */
  _getBarbarianFighters() {
    return Object.entries(this.data.military ?? {}).filter(([, s]) =>
      !s.dead && !s.currentStatus && !MILITARY_UNIT[s.name]?.special_ability?.migration);
  }

  /** 不能迎击的原因（可以返回 null） */
  _getBarbarianFightBlockReason() {
    if (!hasActiveMainCity(this.data)) return '没有未沦陷的主城，无法迎击';
    if (this._getBarbarianFighters().length === 0) return '没有可以出战的兵组';
    return null;
  }

  _renderBarbarianTab() {
    this.contentContainer.removeAll(true);
    let y = this.contentStartY + 20;
    const centerX = this.panelStartX + this.panelWidth / 2;
    const btnWidth = this.panelWidth * 0.8;
    const btnHeight = 45;
    const g = this.data.map.grids[this.gridId];
    const bar = getBarbarianAt(this.data, this.gridId);
    if (!bar) return;

    let desc;
    if (g?.isMain && g.fallen) desc = `【${g.name || '主城'}】已被野蛮人占领\n击败野蛮人即可夺回主城`;
    else if (g?.isMain) desc = '野蛮人兵临城下！\n回合结束时若没有击败，主城将沦陷';
    else if (g?.region) desc = '野蛮人入侵了这里！\n本回合没有击败的话，这一格收益归0';
    else desc = '野蛮人出现在这里！';
    this.contentContainer.add(this.scene.add.text(centerX, y, desc, {
      fontSize: '15px', color: '#8b4513', fontStyle: 'bold', align: 'center', padding: { top: 4 },
      wordWrap: { width: btnWidth },
    }).setOrigin(0.5, 0));
    y += 60;

    const reason = this._getBarbarianFightBlockReason();
    this.createActionButton('迎击蛮族', centerX, y, btnWidth, btnHeight, 0x8b4513, !reason,
      () => this._startBarbarianFight(bar.id));
    y += btnHeight + 15;
    if (reason) {
      this.contentContainer.add(this.scene.add.text(centerX, y, reason, {
        fontSize: '13px', color: '#884444', padding: { top: 4 },
      }).setOrigin(0.5, 0.5));
      y += 24;
    }

    // 空地上还停着移民星舟：迎击按钮下面照常显示星舟的按钮
    if (!g?.isMain && !g?.hasMain) this._renderWildernessTab(y + 15);
  }

  /** 所属主城已沦陷（野蛮人不在这一格）：夺回主城之前不能操作 */
  _renderFallenTab() {
    this.contentContainer.removeAll(true);
    const centerX = this.panelStartX + this.panelWidth / 2;
    const grids = this.data.map.grids;
    const g = grids[this.gridId];
    const main = g?.isMain ? g : grids[g?.hasMain];
    this.contentContainer.add(this.scene.add.text(centerX, this.contentStartY + 40,
      `【${main?.name || '主城'}】已沦陷\n夺回主城之前无法操作`, {
        fontSize: '16px', color: '#8b4513', fontStyle: 'bold', align: 'center', padding: { top: 4 },
        wordWrap: { width: this.panelWidth * 0.8 },
      }).setOrigin(0.5, 0));
  }

  /**
   * 迎击蛮族：记 1 条其他行动（不受上限限制），选兵组进战斗（复用副本的 DungeonSelector）。
   * 打赢：这组野蛮人消失；它驻守的是沦陷主城的话夺回主城。打输：野蛮人留在原地。
   * 不论输赢，战斗里被打倒的己方兵组都标记为【阵亡】（soldier.dead = true）：不消失，但之后任何战斗 / 行动都不能用。
   * 蛮族兵组还没配置（BARBARIAN_CONFIG.battle.team 为空）时，消耗行动后直接判定胜利。
   */
  _startBarbarianFight(groupId) {
    const scene = this.scene;
    const data = this.data;
    const gridId = this.gridId;
    const actionKey = `barbarian_fight_${groupId}_${Date.now()}`;
    const actionParams = { type: 'barbarian_fight', groupId, gridId };

    const onWin = () => {
      const r = defeatBarbarian(data, groupId);
      const recoveredName = r?.recovered ? (data.map.grids[r.recovered]?.name || '主城') : null;
      const head = recoveredName ? `击败野蛮人，夺回了【${recoveredName}】` : '击败野蛮人，野蛮人已被击退';
      // 击退奖励直接进仓库（见 system/barbarian.js 的 BARBARIAN_CONFIG.reward）；夺回沦陷主城的不给
      const rewardText = r && !r.recovered ? grantBarbarianReward(data) : '';
      return rewardText ? `${head}\n${rewardText}` : head;
    };
    // 战斗结束时，己方被打倒的兵组标记阵亡（召唤物等不在存档里的单位跳过）
    const markDead = (battle) => {
      const names = [];
      for (const p of [...(battle?.attackers ?? []), ...(battle?.defenders ?? [])]) {
        if (!p?.isPlayer) continue;
        for (const t of p.troops ?? []) {
          if ((t?.currentHp ?? 0) > 0) continue;
          const s = data.military?.[t.instanceId];
          if (!s || s.dead) continue;
          s.dead = true;
          names.push(t.displayName ?? s.name);
        }
      }
      return names.length ? `${names.join('、')}阵亡` : '';
    };
    // 战斗结束 / 离开选兵后：刷新地图、事件面板、收入，重新打开这一格的面板（模式可能变了）
    const refresh = () => {
      game.refreshTurnIncome(data);
      saveSystem.save();
      scene.mapView?.refreshMap(data.map);
      scene.topInfoBar?.refreshEventPanel?.();
      scene.topInfoBar?.refresh();
      if (scene.currentGridPanel) scene.currentGridPanel.destroy();
      scene.currentGridPanel = new GridPanel(scene, gridId, data);
    };

    const reason = this._getBarbarianFightBlockReason();
    if (reason) { game.showTips(scene, reason); return; }

    if (!(BARBARIAN_CONFIG.battle?.team?.length > 0)) {
      // 其他行动没有上限：直接记进行动列表
      data.actionList ??= {};
      (data.actionList.others ??= {})[actionKey] = { ...actionParams, result: 'win' };
      const text = onWin();
      refresh();
      game.showTips(scene, `${text}（蛮族兵组尚未配置，直接判定胜利）`);
      return;
    }

    new DungeonSelector(scene, data, 'barbarian', {
      dungeonData: BARBARIAN_CONFIG.battle,
      title: '迎击蛮族 · 选择出战兵组',
      getBlockReason: () => this._getBarbarianFightBlockReason(),
      actionKey,
      actionParams,
      actionType: 'others',
      noActionLimit: true,
      // 移民星舟在行驶中，不能出战
      disabledLabel: (s) => (MILITARY_UNIT[s.name]?.special_ability?.migration ? '行驶中' : null),
      closeConfirm: '离开战斗会消耗本次行动，是否继续？',
      onBattleEnd: ({ battle, playerWon }) => {
        const deadText = markDead(battle);
        const text = playerWon ? onWin() : '迎击失败，野蛮人仍在原地';
        return deadText ? `${text}\n${deadText}` : text;
      },
      onExit: refresh,
    });
  }

  /** 当前格点相邻是否还有完全没探索过的格点（移民星舟【继续开拓】的可选目标，同 _startContinueExplore） */
  _hasUnknownNeighbor() {
    const mapGrids = MAPS.grids ?? {};
    const saveGrids = this.data.map?.grids ?? {};
    const neighbors = this.scene.mapView?.getGridNeighbors(this.gridId) ?? [];
    return neighbors.some(nId => nId && mapGrids[nId] && !saveGrids[nId]);
  }

  /** 【星船靠岸】二级确认：确认后解散移民星舟并返还 财富×5、魔石×10，不消耗行动条；所在格点保留为已发现的空地 */
  _showShipLandConfirm(soldierId) {
    const { width, height } = this.scene.scale;
    const W = 440, H = 190;
    const cx = width / 2, cy = height / 2;
    const DEPTH = 3000;
    const soldier = this.data.military?.[soldierId];
    const shipName = MILITARY_UNIT[soldier?.name]?.name ?? '移民星舟';

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.55).setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);
    modal.add(this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97).setStrokeStyle(1.5, 0x7a6050, 1));
    modal.add(this.scene.add.text(0, -H / 2 + 22, '星船靠岸', {
      fontFamily: 'sans-serif', fontSize: '18px', color: '#ffeb3b', fontStyle: 'bold', align: 'center',
    }).setOrigin(0.5));

    // 正文"是否解散【兵组名】并获得财富×5，魔石×10？"，兵组名高亮（三段文字横向拼接居中）
    const REFUND = { wealth: 5, magic: 10 };
    const style = { fontFamily: 'sans-serif', fontSize: '17px', color: '#f5e6c8' };
    const t1 = this.scene.add.text(0, -12, '是否解散', style).setOrigin(0, 0.5);
    const t2 = this.scene.add.text(0, -12, shipName, { ...style, color: '#ffd54f' }).setOrigin(0, 0.5);
    const t3 = this.scene.add.text(0, -12, `并获得财富×${REFUND.wealth}，魔石×${REFUND.magic}？`, style).setOrigin(0, 0.5);
    const total = t1.width + t2.width + t3.width;
    t1.x = -total / 2; t2.x = t1.x + t1.width; t3.x = t2.x + t2.width;
    modal.add([t1, t2, t3]);

    const destroy = () => { modal.destroy(true); overlay.destroy(); };
    const addBtn = (x, label, textureKey, onClick) => {
      const BW = 120, BH = 38, by = H / 2 - 34;
      const btnBg = this.scene.add.image(x, by, textureKey).setDisplaySize(BW, BH).setInteractive({ useHandCursor: true });
      const btnTxt = this.scene.add.text(x, by, label, {
        fontFamily: 'sans-serif', fontSize: '17px', color: '#ffffff', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5);
      btnBg.on('pointerover', () => btnBg.setAlpha(0.8));
      btnBg.on('pointerout', () => btnBg.setAlpha(1));
      btnBg.on('pointerdown', () => btnBg.setAlpha(0.6));
      btnBg.on('pointerup', () => { btnBg.setAlpha(1); onClick(); });
      modal.add([btnBg, btnTxt]);
    };
    addBtn(-70, '确认', 'common_btn_green', () => {
      destroy();
      if (this.data.military) delete this.data.military[soldierId];
      for (const g of Object.values(this.data.map?.grids ?? {})) {
        if (g?.soldier === soldierId) delete g.soldier;
      }
      for (const [res, val] of Object.entries(REFUND)) {
        this.data.resource[res] = (Number(this.data.resource[res]) || 0) + val;
      }
      saveSystem.save();
      this.scene.topInfoBar?.refresh();
      this.scene.mapView?.refreshMap(this.data.map);
      game.showTips(this.scene, `${shipName}已解散`);
      this._renderWildernessTab();
      // 主城全部沦陷时解散了最后一艘移民星舟 → 游戏结束
      this.scene.checkBarbarianGameOver?.();
    });
    addBtn(70, '取消', 'common_btn', destroy);
  }

  /**
   * 【空地开发】当前野地属于哪个主城的第二圈（主城相邻一圈的再外面一圈），返回主城格点 id；都不是返回 null。
   * 只针对野地（已发现但不属于任何城池的格点）。
   */
  _findDevelopMainCity() {
    const grids = this.data.map?.grids ?? {};
    const g = grids[this.gridId];
    if (!g || g.isMain || g.hasMain) return null;
    if (getBarbarianAt(this.data, this.gridId)) return null; // 野蛮人在这一格，不能开发
    const mv = this.scene.mapView;
    if (!mv) return null;
    for (const [mainId, mg] of Object.entries(grids)) {
      if (!mg?.isMain || mg.fallen) continue; // 沦陷的主城不能开发空地
      const ring1 = new Set(mv.getGridNeighbors(mainId).filter(Boolean));
      if (ring1.has(this.gridId)) continue;
      for (const n of ring1) {
        if (mv.getGridNeighbors(n).includes(this.gridId)) return mainId;
      }
    }
    return null;
  }

  /** 【空地开发】这次开发要花的财富：每个主城第 N 次开发 = 10 × N（已开发次数记在 saveData.storage.wild_develop） */
  _getDevelopCost(mainId) {
    const done = Number(this.data.storage?.wild_develop?.[mainId]) || 0;
    return 10 * (done + 1);
  }

  /** 【空地开发】二级确认：显示消耗的财富，确认后占用 1 民生行动、扣财富，回合结算时并入主城 */
  _showDevelopWildConfirm(mainId) {
    const { width, height } = this.scene.scale;
    const W = 360, H = 200;
    const cx = width / 2, cy = height / 2;
    const DEPTH = 3000;
    const cost = this._getDevelopCost(mainId);

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.55).setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);
    modal.add(this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97).setStrokeStyle(1.5, 0x7a6050, 1));
    modal.add(this.scene.add.text(0, -H / 2 + 22, '空地开发', {
      fontFamily: 'sans-serif', fontSize: '18px', color: '#ffeb3b', fontStyle: 'bold', align: 'center',
    }).setOrigin(0.5));
    modal.add(this.scene.add.text(0, -12, `是否消耗财富×${cost}开发这块空地？`, {
      fontFamily: 'sans-serif', fontSize: '17px', color: '#f5e6c8', align: 'center', wordWrap: { width: W - 40 },
    }).setOrigin(0.5));

    const destroy = () => { modal.destroy(true); overlay.destroy(); };
    const addBtn = (x, label, textureKey, onClick) => {
      const BW = 120, BH = 38, by = H / 2 - 34;
      const btnBg = this.scene.add.image(x, by, textureKey).setDisplaySize(BW, BH).setInteractive({ useHandCursor: true });
      const btnTxt = this.scene.add.text(x, by, label, {
        fontFamily: 'sans-serif', fontSize: '17px', color: '#ffffff', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5);
      btnBg.on('pointerover', () => btnBg.setAlpha(0.8));
      btnBg.on('pointerout', () => btnBg.setAlpha(1));
      btnBg.on('pointerdown', () => btnBg.setAlpha(0.6));
      btnBg.on('pointerup', () => { btnBg.setAlpha(1); onClick(); });
      modal.add([btnBg, btnTxt]);
    };
    addBtn(-70, '确认', 'common_btn_green', () => {
      if ((Number(this.data.resource?.wealth) || 0) < cost) { game.showTips(this.scene, '财富不足'); return; }
      destroy();
      game.addAction('civil', 'develop_wild_' + this.gridId, { type: 'develop_wild', gridId: this.gridId, mainGridId: mainId, cost }, {
        onFail: (info) => { if (info.reason === 'limit') game.showTips(this.scene, '民生行动数量超过上限'); },
        onComplete: (ok) => {
          if (!ok) return;
          // 确认时扣财富，并记一次开发次数（下一块按次数算价格）
          this.data.resource.wealth = (Number(this.data.resource.wealth) || 0) - cost;
          this.data.storage ??= {};
          this.data.storage.wild_develop ??= {};
          this.data.storage.wild_develop[mainId] = (Number(this.data.storage.wild_develop[mainId]) || 0) + 1;
          saveSystem.save();
          this.scene.topInfoBar?.refresh();
          this._renderWildernessTab();
        },
      });
    });
    addBtn(70, '取消', 'common_btn', destroy);
  }

  /**
   * BFS 计算当前格点到指定目标格点的最短步数（不限于已发现格点，遍历地图拓扑）。
   * 返回步数（中间经过的格点数量，直接相邻 = 1）。
   */
  _bfsDistance(fromId, toId) {
    if (fromId === toId) return 0;
    const mapView = this.scene.mapView;
    const visited = new Set([fromId]);
    const queue = [[fromId, 0]];
    while (queue.length > 0) {
      const [cur, dist] = queue.shift();
      const neighbors = mapView.getGridNeighbors(cur);
      for (const nId of neighbors) {
        if (!nId || visited.has(nId)) continue;
        if (nId === toId) return dist + 1;
        visited.add(nId);
        queue.push([nId, dist + 1]);
      }
    }
    return Infinity;
  }

  /**
   * 判断当前格点与所有主城的最短路径距离是否都 > 8。
   * 距离定义：两格点之间经过的格子数（直接相邻 = 1，中间隔 8 个格子 = 9）。
   */
  _isFarFromAllCities() {
    const grids = this.data.map?.grids ?? {};
    const mainCities = Object.keys(grids).filter(id => grids[id]?.isMain);
    if (mainCities.length === 0) return true;
    // 只要有一个主城距离 ≤ 8，就不满足条件
    for (const cityId of mainCities) {
      const dist = this._bfsDistance(this.gridId, cityId);
      if (dist <= 8) return false;
    }
    return true;
  }

  /** 该种族（及子种族）能否在当前格点的地形上建城 */
  _canFoundCityHere() {
    const terrainKey = MAPS.grids?.[this.gridId]?.type;
    return canFoundCityOn(terrainKey, this.data.race, this.data.subRace);
  }

  _onBuildNewCity() {
    // 兜底校验：地形不允许建城时直接拒绝（正常情况下按钮不会出现）
    if (!this._canFoundCityHere()) {
      game.showTips(this.scene, '该种族无法在此地形建城');
      return;
    }
    const { width, height } = this.scene.scale;
    const W = 360, H = 280;
    const cx = width / 2, cy = height / 2;
    const DEPTH = 3000;
    const pad = 16;

    const resource = this.data.resource ?? {};
    const soldierId = this.data.map.grids[this.gridId]?.soldier;
    const soldier = soldierId ? this.data.military?.[soldierId] : null;

    // 消耗定义
    // 基础消耗 + 种族修正（钩子 new_city）；显示、判断够不够、真正扣除（_doFoundCity）都用同一份 COST
    const BASE_COST = { culture: 100, food: 100 };
    const costInfo = applyRaceCostModsDetailed(
      'new_city', BASE_COST, this.data.race, this.data.subRace,
      { data: this.data, gridId: this.gridId }
    );
    const COST = { culture: 0, food: 0, ...costInfo.cost };

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.6)
      .setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);

    const bg = this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97)
      .setStrokeStyle(1.5, 0xffd700, 0.7);
    modal.add(bg);

    // 标题
    modal.add(this.scene.add.text(0, -H / 2 + 22, '建设新城', {
      fontSize: '18px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));

    let y = -H / 2 + 54;

    // 资源消耗行（图标 + 数字）
    const resRow = (resKey, amount, rowY) => {
      const have = resource[resKey] ?? 0;
      const baseAmount = BASE_COST[resKey];
      const amountStr = (baseAmount != null && baseAmount !== amount) ? `×${amount}（原 ${baseAmount}）` : `×${amount}`;
      const enough = have >= amount && have >= 0;
      const iconKey = `icon_${resKey}`;
      let rx = -W / 2 + pad + 12;
      if (this.scene.textures.exists(iconKey)) {
        modal.add(this.scene.add.image(rx, rowY, iconKey).setDisplaySize(24, 24));
        rx += 20;
      }
      modal.add(this.scene.add.text(rx, rowY, amountStr, {
        fontSize: '16px', color: enough ? '#dddddd' : '#ff5555',
        fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0, 0.5));
    };

    modal.add(this.scene.add.text(-W / 2 + pad, y, '建造消耗：', {
      fontSize: '14px', color: '#aaaaaa', padding: { top: 4 },
    }).setOrigin(0, 0.5));
    y += 28;
    resRow('culture', COST.culture, y);
    y += 28;
    resRow('food', COST.food, y);
    y += 28;
    if (costInfo.applied.length > 0) {
      modal.add(this.scene.add.text(-W / 2 + pad, y, `种族修正：${costInfo.applied.map(a => a.label).join('、')}`, {
        fontSize: '13px', color: '#88ccff', padding: { top: 4 },
      }).setOrigin(0, 0.5));
      y += 24;
    }
    y += 8;

    // 移民星舟条件：找所有 visitedGrids 包含当前格点的 migration 兵组
    const military = this.data.military ?? {};
    const linkedShips = Object.entries(military).filter(([, s]) => {
      const tmpl = MILITARY_UNIT[s.name];
      return tmpl?.special_ability?.migration && s.visitedGrids?.includes(this.gridId);
    });

    let shipLabel, shipMet;
    if (linkedShips.length === 0) {
      shipLabel = '兵组：无';
      shipMet = true;
    } else {
      const names = linkedShips.map(([, s]) => MILITARY_UNIT[s.name]?.name ?? s.name).join('、');
      shipLabel = `兵组：${names}`;
      shipMet = true;
    }
    modal.add(this.scene.add.text(-W / 2 + pad, y, shipLabel, {
      fontSize: '14px', color: '#88cc88', padding: { top: 4 },
      wordWrap: { width: W - pad * 2 },
    }).setOrigin(0, 0.5));
    y += 32;

    const destroy = () => { modal.destroy(true); overlay.destroy(); };

    // 确认/取消按钮
    const addBtn = (x, btnY, key, label, onClick) => {
      const BW = 120, BH = 36;
      const bb = this.scene.add.image(x, btnY, key).setDisplaySize(BW, BH)
        .setInteractive({ useHandCursor: true });
      const bt = this.scene.add.text(x, btnY, label, {
        fontSize: '16px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      bb.on('pointerover', () => bb.setAlpha(0.8));
      bb.on('pointerout', () => bb.setAlpha(1));
      bb.on('pointerdown', () => bb.setAlpha(0.6));
      bb.on('pointerup', () => { bb.setAlpha(1); onClick(); });
      modal.add([bb, bt]);
    };

    addBtn(-70, H / 2 - 30, 'common_btn_green', '建造', () => {
      // 检查民生行动条目
      if (!game.hasAvailableAction('civil')) {
        game.showTips(this.scene, '民生行动数量超过上限');
        return;
      }
      // 检查资源
      const cultureOk = (resource.culture ?? 0) >= COST.culture && (resource.culture ?? 0) >= 0;
      const foodOk = (resource.food ?? 0) >= COST.food && (resource.food ?? 0) >= 0;
      if (!cultureOk || !foodOk) {
        game.showTips(this.scene, '资源不足，无法建城');
        return;
      }

      // 关闭消耗面板，打开城市命名输入框
      destroy();
      this._showCityNameInput((cityName) => {
        this._doFoundCity(cityName, soldierId, resource, COST);
      });
    });

    addBtn(70, H / 2 - 30, 'common_btn', '取消', () => destroy());

    modal.setAlpha(0); overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [modal, overlay], alpha: 1, duration: 160 });
  }

  // 选择相邻未知格点并继续开拓
  /**
  /**
   * 城市命名输入框
   * 使用透明 HTML input 叠加在 Canvas 上，确保中文 IME 正常弹出候选框。
   * @param {Function} onConfirm
   */
  _showCityNameInput(onConfirm) {
    const { width, height } = this.scene.scale;
    const W = 360, H = 200;
    const cx = width / 2, cy = height / 2;
    const DEPTH = 3100;

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.65)
      .setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);

    const bg = this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97)
      .setStrokeStyle(1.5, 0xffd700, 0.7);
    modal.add(bg);

    modal.add(this.scene.add.text(0, -H / 2 + 22, '为新城命名', {
      fontSize: '18px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));

    modal.add(this.scene.add.text(0, -H / 2 + 54, '输入后不可更改，请慎重选择', {
      fontSize: '13px', color: '#888888', padding: { top: 4 },
    }).setOrigin(0.5));

    const inputBg = this.scene.add.rectangle(0, -H / 2 + 100, W - 40, 40, 0x1e1d2e, 1)
      .setStrokeStyle(1.5, 0x888888, 1);
    modal.add(inputBg);

    // Phaser 文字：同步显示 HTML input 内容
    const inputText = this.scene.add.text(-(W - 40) / 2 + 10, -H / 2 + 100, '', {
      fontSize: '18px', color: '#ffffff', padding: { top: 4 },
    }).setOrigin(0, 0.5);
    const cursor = this.scene.add.text(-(W - 40) / 2 + 10, -H / 2 + 100, '|', {
      fontSize: '18px', color: '#ffd700', padding: { top: 4 },
    }).setOrigin(0, 0.5);
    modal.add([inputText, cursor]);
    const cursorTween = this.scene.tweens.add({
      targets: cursor, alpha: 0, duration: 500, yoyo: true, repeat: -1,
    });

    const errText = this.scene.add.text(0, -H / 2 + 145, '', {
      fontSize: '13px', color: '#ff5555', padding: { top: 4 },
    }).setOrigin(0.5);
    modal.add(errText);

    // 创建透明 HTML input，定位到 Phaser 输入框背景的屏幕坐标
    const canvasRect = this.scene.game.canvas.getBoundingClientRect();
    const htmlInput = document.createElement('input');
    htmlInput.type = 'text';
    htmlInput.maxLength = 16;
    htmlInput.style.cssText = [
      'position:fixed',
      `left:${canvasRect.left + cx - (W - 40) / 2}px`,
      `top:${canvasRect.top + cy - H / 2 + 80}px`,
      `width:${W - 40}px`,
      'height:40px',
      'background:transparent',
      'border:none',
      'outline:none',
      'color:transparent',
      'caret-color:transparent',
      'font-size:18px',
      'padding:0 8px',
      'z-index:9999',
      'box-sizing:border-box',
    ].join(';');
    document.body.appendChild(htmlInput);
    setTimeout(() => htmlInput.focus(), 50);

    // input 变化时同步 Phaser 文字和光标位置
    const syncDisplay = () => {
      inputText.setText(htmlInput.value);
      cursor.setX(-(W - 40) / 2 + 10 + inputText.width);
      errText.setText('');
    };
    htmlInput.addEventListener('input', syncDisplay);

    const sanitise = (raw) => {
      const trimmed = raw.trim();
      if (trimmed === '') return { ok: true, value: '新城' };
      const cleaned = trimmed.replace(/[^\p{L}\p{N}\s]/gu, '');
      if (cleaned.length === 0) return { ok: false, reason: '名字包含不合法字符，请重新输入' };
      return { ok: true, value: cleaned };
    };

    const destroyInput = () => {
      cursorTween.stop();
      htmlInput.removeEventListener('input', syncDisplay);
      document.body.removeChild(htmlInput);
      modal.destroy(true);
      overlay.destroy();
    };

    const btnY = H / 2 - 30;
    const addBtn = (x, key, label, onClick) => {
      const BW = 120, BH = 36;
      const bb = this.scene.add.image(x, btnY, key).setDisplaySize(BW, BH)
        .setInteractive({ useHandCursor: true });
      const bt = this.scene.add.text(x, btnY, label, {
        fontSize: '16px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      bb.on('pointerover', () => bb.setAlpha(0.8));
      bb.on('pointerout', () => bb.setAlpha(1));
      bb.on('pointerdown', () => bb.setAlpha(0.6));
      bb.on('pointerup', () => { bb.setAlpha(1); onClick(); });
      modal.add([bb, bt]);
    };

    // Enter 键确认
    htmlInput.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const result = sanitise(htmlInput.value);
      if (!result.ok) { errText.setText(result.reason); return; }
      destroyInput();
      onConfirm(result.value);
    });

    addBtn(-70, 'common_btn_green', '确认', () => {
      const result = sanitise(htmlInput.value);
      if (!result.ok) { errText.setText(result.reason); htmlInput.focus(); return; }
      destroyInput();
      onConfirm(result.value);
    });
    addBtn(70, 'common_btn', '取消', () => destroyInput());

    modal.setAlpha(0); overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [modal, overlay], alpha: 1, duration: 160 });
  }

  /**
   * 执行建城：消耗资源、加民生条目、销毁移民星舟、写入主城数据
   */
  _doFoundCity(cityName, soldierId, resource, COST) {
    // 消耗资源
    resource.culture = (resource.culture ?? 0) - COST.culture;
    resource.food = (resource.food ?? 0) - COST.food;
    this.scene.topInfoBar?.refresh();

    // 加入民生行动条目
    const actionKey = `build_new_city_${this.gridId}_${Date.now()}`;
    game.addAction('civil', actionKey, {
      type: 'build_new_city',
      gridId: this.gridId,
      placeholder: true,
    });

    // 销毁所有曾经经过当前格点的移民星舟（visitedGrids 中包含 this.gridId）
    // 注意：兵组可能已经不在当前格点驻扎（移走后 soldier 字段已从格点删除），
    // 但 visitedGrids 仍记录它曾经过这里，因此需要遍历全部 military 来反查
    const military = this.data.military ?? {};
    for (const [sid, s] of Object.entries(military)) {
      if (!s.visitedGrids) continue;
      const template = MILITARY_UNIT[s.name];
      if (!template?.special_ability?.migration) continue;
      if (s.visitedGrids.includes(this.gridId)) {
        delete military[sid];
        console.log(`建城销毁移民星舟 ${sid}，曾经过 ${this.gridId}`);
      }
    }

    // 将当前格点转为主城
    const grids = this.data.map.grids;
    grids[this.gridId] = {
      isMain: true,
      name: cityName,
      region: 'main',
      buildings: {},
      products: {},
      population: 2,
    };

    saveSystem.save();
    this.scene.mapView?.refreshMap(this.data.map);

    // 若 gridPanel 正在显示该格点，关闭（格点已变主城）
    if (this.scene.currentGridPanel?.gridId === this.gridId) {
      this.scene.currentGridPanel.destroy();
      this.scene.currentGridPanel = null;
      this.scene.mapView?.clearSelectedGrid?.();
    }
  }

  _startContinueExplore(soldierId, actionKey) {
    const mapGrids = MAPS.grids ?? {};
    const saveGrids = this.data.map?.grids ?? {};
    const mapView = this.scene.mapView;

    // 找当前格点相邻的未知格点
    const neighbors = mapView.getGridNeighbors(this.gridId);
    const unknownNeighbors = neighbors.filter(nId =>
      nId && mapGrids[nId] && !saveGrids[nId]
    );

    if (unknownNeighbors.length === 0) {
      game.showTips(this.scene, '周围没有未知格点可供探索');
      return;
    }

    // 关闭 gridPanel，进入格点选择模式
    if (this.scene.currentGridPanel) {
      this.scene.currentGridPanel.destroy();
      this.scene.currentGridPanel = null;
      this.scene.mapView?.clearSelectedGrid?.();
    }

    // 屏蔽左侧栏和底部栏，选点期间不可操作
    this._setUiVisible(false);

    const currentGridId = this.gridId;

    mapView.editMode.choosePanel((chosenId) => {
      // 退出选点模式并恢复 bar
      mapView.editMode.closeChoosePanel();
      this._setUiVisible(true);

      // 解锁目标格点（作为野地存入，移民星舟移动到此）
      saveGrids[chosenId] = {
        region: null,
        buildings: {},
        products: {},
        soldier: soldierId,
      };

      // 移民星舟从当前格点移走：只清除 soldier 字段，保留格点记录（已发现的野地）
      const currentGn = saveGrids[currentGridId];
      if (currentGn) {
        delete currentGn.soldier;
        // 不删除格点本身，该格点已被发现，保持野地状态
      }

      const soldier = this.data.military?.[soldierId];
      if (soldier) {
        soldier.currentStatus = `explore_far_${chosenId}`;
        // 追加本次到达的格点，记录完整行驶路径
        if (!soldier.visitedGrids) soldier.visitedGrids = [];
        soldier.visitedGrids.push(chosenId);
      }

      // 消耗一个"其他行动"条目（每回合每辆移民星舟限1次，key 固定）
      game.addAction('others', actionKey, {
        type: 'explore_continue',
        soldier: soldierId,
        fromGrid: currentGridId,
        toGrid: chosenId,
        placeholder: true,
      }, {
        onFail: (info) => {
          if (info.reason === 'limit') game.showTips(this.scene, '其他行动数量超过上限');
        },
      });

      // 保存并刷新地图
      saveSystem.save();
      this.scene.mapView?.refreshMap(this.data.map);

    }, { devMode: false, allowedGridIds: unknownNeighbors });
  }

  /**
   * 当前格点是否有符合条件的升级区域（规则见 region.js 的 getRegionUpgradeBlockReason：
   * 目标等级更高、类别包含原区域、白名单、升级组科技 / 次数、种族限制）；
   * 区域建造中、已有待结算的升级行动时也视为没有
   */
  _hasRegionUpgradeOption() {
    const g = this.data.map?.grids?.[this.gridId];
    if (!g?.region || g.createRegion) return false;
    if (this.data.actionList?.civil?.['upgrade_region_' + this.gridId]) return false;
    return Object.keys(REGION).some(toKey => getRegionUpgradeBlockReason(g.region, toKey, this.data) === null);
  }

  /**
   * 隐藏或还原 leftSideBar / bottomBar（复用 initGame / gridMainOtherFunctions 的同名逻辑）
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

  switchTab(tabId) {
    // 野蛮人 / 沦陷城池：没有 tab 系统
    if (this._panelMode === 'barbarian') {
      this._renderBarbarianTab();
      return;
    }
    if (this._panelMode === 'fallen') {
      this._renderFallenTab();
      return;
    }
    // 野地格点没有 tab 系统，渲染野地内容
    if (this._isWilderness) {
      this._renderWildernessTab();
      return;
    }

    this.currentTab = tabId;
    this.contentContainer.y = 0;
    this.tooltipContainer.setVisible(false);

    Object.keys(this.tabButtons).forEach(key => {
      const btn = this.tabButtons[key];
      if (key === tabId) {
        btn.bg.setFillStyle(0x3498db, 1);
        btn.bg.setStrokeStyle(2, 0x2980b9);
        btn.text.setColor('#ffffff');
      } else {
        btn.bg.setFillStyle(0xbdc3c7, 1);
        btn.bg.setStrokeStyle(2, 0x95a5a6);
        btn.text.setColor('#333333');
      }
    });

    this.contentContainer.removeAll(true);
    this.contentMaxHeight = 0;

    if (tabId === 'build') {
      this.renderBuildTab();
    } else if (tabId === 'wonder') {
      this.renderWonderTab();
    } else if (tabId === 'other') {
      this.renderOtherTab();
    } else if (tabId === 'product') {
      this.renderProductTab();
    }
  }

  renderBuildTab() {
    let currentY = this.contentStartY + 20;
    const centerX = this.panelStartX + this.panelWidth / 2;
    const btnWidth = this.panelWidth * 0.8;
    const btnHeight = 45;

    const rData = this.gridData.region;
    const hasBuiltRegion = rData !== undefined && rData !== null && rData !== '';
    const isMain = !!this.gridData.isMain;

    // 检查是否存在"移除区域"待处理行动
    const isPendingRemove = !!(this.data.actionList?.civil?.['remove_region_' + this.gridId]);

    // --- 1. 主城：繁衍人口按钮；非主城：创建区域 / 移除区域 ---
    if (isMain) {
      // 检查本回合该主城是否已繁育过：key格式为"{cityName}繁育了x个人口_{gridId}"
      const breedTag = '_breed_' + this.gridId;
      const hasBreed = Object.keys(this.data.actionList?.others ?? {}).some(k => k.endsWith(breedTag));

      this.createActionButton('繁衍人口', centerX, currentY, btnWidth, btnHeight, 0x7b5ea7, !hasBreed, () => {
        this._showBreedPanel();
      });
      currentY += btnHeight + 15;

      this.createActionButton('创建建筑', centerX, currentY, btnWidth, btnHeight, 0x9c27b0, true, () => {
        this.scene.events.emit('create_building_btn', this.gridId);
      });
      currentY += btnHeight + 15;

      this.createActionButton('其他功能', centerX, currentY, btnWidth, btnHeight, 0x607d8b, true, () => {
        this.scene.events.emit('main_other_func_btn', this.gridId);
      });
      currentY += btnHeight + 30;
    } else {
      if (hasBuiltRegion) {
        this.createActionButton('移除区域', centerX, currentY, btnWidth, btnHeight, 0xc62828, !isPendingRemove, () => {
          this._showRemoveRegionConfirm();
        }, '#ffeb3b');
      } else {
        this.createActionButton('创建区域', centerX, currentY, btnWidth, btnHeight, 0x4caf50, true, () => {
          this.scene.events.emit('create_region_btn', this.gridId);
        });
      }
      currentY += btnHeight + 15;

      // --- 2. 升级区域按钮（待移除时 / 没有符合条件的升级区域时置灰）---
      this.createActionButton('升级区域', centerX, currentY, btnWidth, btnHeight, 0x2196f3, hasBuiltRegion && !isPendingRemove && this._hasRegionUpgradeOption(), () => {
        this.scene.events.emit('upgrade_region_btn', this.gridId);
      });
      currentY += btnHeight + 15;

      // --- 3. 创建建筑按钮（待移除时同步置灰）---
      this.createActionButton('创建建筑', centerX, currentY, btnWidth, btnHeight, 0x9c27b0, hasBuiltRegion && !isPendingRemove, () => {
        this.scene.events.emit('create_building_btn', this.gridId);
      });
      currentY += btnHeight + 30;
    }

    // --- 4. 展示区域 ---
    if (hasBuiltRegion) {
      const rId = this.gridData.region;
      const rObj = REGION[rId];
      const bColor = rObj ? colorMap[rObj.color] : 0xcccccc;
      // 待移除时显示"被拆除"标签 + 灰色蒙版
      this.createListItem(rObj ? rObj.name : rId, null, currentY, bColor, rObj, isPendingRemove ? 'removing' : null,
        { off: game.isGarrisonManualOff(this.data, this.gridId, 'region'), raceBonus: this._raceRegionBonusText(rId) });
      currentY += 40;

      // 升级中（createRegion.upgrade）或已加入行动列表尚未结算的区域升级
      const upCreate = this.gridData.createRegion;
      const upPending = this.data.actionList?.civil?.['upgrade_region_' + this.gridId];
      const upKey = upCreate?.upgrade ? upCreate.targetRegion : upPending?.regionKey;
      if (upKey) {
        const upObj = REGION[upKey];
        this.createListItem('升级为' + (upObj?.name ?? upKey), upCreate?.upgrade ? upCreate.num : 'pending',
          currentY, upObj ? colorMap[upObj.color] : 0xcccccc, upObj);
        currentY += 40;
      }
    } else if (this.gridData.createRegion) {
      const rId = this.gridData.createRegion.targetRegion;
      const rObj = REGION[rId];
      const bColor = rObj ? colorMap[rObj.color] : 0xcccccc;
      this.createListItem(rObj ? rObj.name : rId, this.gridData.createRegion.num, currentY, bColor, rObj);
      currentY += 40;
    } else if (this.data.actionList?.civil?.['build_region_' + this.gridId]?.regionKey) {
      const rId = this.data.actionList.civil['build_region_' + this.gridId].regionKey;
      const rObj = REGION[rId];
      const bColor = rObj ? colorMap[rObj.color] : 0xcccccc;
      this.createListItem(rObj ? rObj.name : rId, 'pending', currentY, bColor, rObj);
      currentY += 40;
    }

    // 分隔线
    if (currentY > this.contentStartY + 200) {
      const line = this.scene.add.rectangle(centerX, currentY - 10, this.panelWidth * 0.9, 2, 0xcccccc);
      this.contentContainer.add(line);
      currentY += 10;
    }

    // --- 5. 展示建筑（显示逻辑和区域完全相同，包括建造中和待处理状态）---
    const buildings = this.gridData.buildings;
    if (buildings && typeof buildings === 'object') {
      for (const bKey of Object.keys(buildings)) {
        const bObj = BUILDING?.[bKey];
        this.createListItem(bObj?.name ?? bKey, null, currentY, null, bObj, isPendingRemove ? 'removing' : null,
          { off: game.isGarrisonManualOff(this.data, this.gridId, 'building', bKey), raceBonus: this._raceBuildingBonusText(bKey) });
        currentY += 40;
      }
    }

    // 建造中的建筑（createBuilding 是 {key: {num}} 对象）
    if (this.gridData.createBuilding) {
      for (const [bKey, bInfo] of Object.entries(this.gridData.createBuilding)) {
        const bObj = BUILDING?.[bKey];
        this.createListItem(bObj?.name ?? bKey, bInfo.num, currentY, null, bObj, isPendingRemove ? 'removing' : null);
        currentY += 40;
      }
    }

    // 已加入行动列表但尚未开始建造的建筑（pending 状态，和区域的 pending 逻辑完全一致）
    const civilActions = this.data.actionList?.civil ?? {};
    const prefix = 'build_building_' + this.gridId + '_';
    for (const [key, param] of Object.entries(civilActions)) {
      if (!key.startsWith(prefix)) continue;
      const bKey = param.buildingKey;
      const bObj = BUILDING?.[bKey];
      this.createListItem(bObj?.name ?? bKey, 'pending', currentY, null, bObj, isPendingRemove ? 'removing' : null);
      currentY += 40;
    }

    this.contentMaxHeight = currentY - this.contentStartY + 20;
  }

  renderWonderTab() {
    let currentY = this.contentStartY + 20;
    const centerX = this.panelStartX + this.panelWidth / 2;
    const btnWidth = this.panelWidth * 0.8;
    const btnHeight = 45;

    // 奇迹暂未对所有玩家开放：存档里有 gm 字段（不论 true / false，即带 GM 功能的玩家）才可用，
    // 没有 gm 字段的普通玩家按钮置灰、不能点
    const canWonder = this.data?.gm !== undefined;
    this.createActionButton('创建奇迹', centerX, currentY, btnWidth, btnHeight, 0xffa500, canWonder, () => {
      this.scene.events.emit('create_wonder_btn', this.gridId);
    });

    this.contentMaxHeight = btnHeight + 40;
  }

  /**
   * "其他"页签（仅非主城的附属格点显示，代替主城的"奇迹"页签）。
   * 目前还没有具体功能，先显示"暂无"占位，以后往这里加按钮即可。
   */
  renderOtherTab() {
    const currentY = this.contentStartY + 20;
    const centerX = this.panelStartX + this.panelWidth / 2;
    const btnWidth = this.panelWidth * 0.8;
    const btnHeight = 45;

    // 本城建成过首都（王城）后出现【驻扎管理】：手动开关本城区域 / 建筑的驻扎，不占用行动
    if (game.hasCapitalBuilt(this.data, this.gridId)) {
      this.createActionButton('驻扎管理', centerX, currentY, btnWidth, btnHeight, 0x607d8b, true, () => {
        new GarrisonManagePanel(this.scene, this.data, this.gridId);
      });
      this.contentMaxHeight = btnHeight + 40;
      return;
    }

    const text = this.scene.add.text(centerX, currentY, get.translation('none'), {
      fontSize: '18px', color: '#666666', padding: { top: 5 },
    }).setOrigin(0.5);
    this.contentContainer.add(text);

    this.contentMaxHeight = 40;
  }

  renderProductTab() {
    let currentY = this.contentStartY + 20;
    const centerX = this.panelStartX + this.panelWidth / 2;

    if (this.gridData.products && this.gridData.products.length > 0) {
      this.gridData.products.forEach(pId => {
        this.createListItem(get.translation(pId), null, currentY);
        currentY += 40;
      });
    } else {
      const text = this.scene.add.text(centerX, currentY, get.translation('none'), {
        fontSize: '18px', color: '#666666', padding: { top: 5 },
      }).setOrigin(0.5);
      this.contentContainer.add(text);
      currentY += 40;
    }
    this.contentMaxHeight = currentY - this.contentStartY + 20;
  }

  createActionButton(textStr, x, y, width, height, color, isEnabled, callback, textColor = '#ffffff', imageKey = null) {
    // 背景：有图片纹理则用图片（cover效果：保持比例缩放，裁剪超出部分），否则用纯色矩形
    const useImage = imageKey && this.scene.textures.exists(imageKey);
    let bg;
    if (useImage) {
      bg = this.scene.add.image(x, y, imageKey);
      // cover：取宽/高缩放比的最大值，确保图片完全覆盖按钮区域
      const frame = bg.frame;
      const scaleX = width / frame.realWidth;
      const scaleY = height / frame.realHeight;
      const scale = Math.max(scaleX, scaleY);
      bg.setScale(scale);
      // 裁剪到按钮尺寸（以图片中心为基准）
      const cropW = width / scale;
      const cropH = height / scale;
      const cropX = (frame.realWidth - cropW) / 2;
      const cropY = (frame.realHeight - cropH) / 2;
      bg.setCrop(cropX, cropY, cropW, cropH);
    } else {
      bg = this.scene.add.rectangle(x, y, width, height, color, 1);
    }

    const text = this.scene.add.text(x, y, textStr, {
      fontSize: '20px',
      color: textColor,
      fontStyle: 'bold',
      padding: { top: 5 },
      shadow: { offsetX: 1, offsetY: 1, color: '#000', fill: true }
    }).setOrigin(0.5);

    if (isEnabled) {
      bg.setInteractive({ useHandCursor: true });
      if (!useImage) bg.setStrokeStyle(2, 0xffffff);

      bg.on('pointerover', () => bg.setAlpha(0.8));
      bg.on('pointerout', () => bg.setAlpha(1));
      bg.on('pointerdown', () => {
        if (this.isAnimating) return;
        const bgScaleX = bg.scaleX * 0.95;
        const bgScaleY = bg.scaleY * 0.95;
        this.scene.tweens.add({
          targets: bg,
          scaleX: bgScaleX, scaleY: bgScaleY,
          duration: 50, yoyo: true,
        });
        this.scene.tweens.add({
          targets: text,
          scaleX: 0.95, scaleY: 0.95,
          duration: 50, yoyo: true,
          onComplete: callback,
        });
      });
    } else {
      if (useImage) {
        bg.setAlpha(0.4);
      } else {
        bg.setFillStyle(0x7f8c8d, 1);
        bg.setStrokeStyle(2, 0x95a5a6);
      }
      text.setColor('#bdc3c7');
    }

    this.contentContainer.add([bg, text]);
  }

  // 统一的悬浮窗计算展示方法
  // tag：可选，第一行最右侧的红色小标签文字（目前只有“已关闭”）
  showTooltip(textStr, targetCenterX, targetCenterY, objWidth, objHeight, tag) {
    this.ttText.setText(textStr);
    let tw = this.ttText.width + 16;
    const th = this.ttText.height + 12;

    if (tag) {
      // 标签放在第一行（名字行）最右边：窗口至少要放得下 名字 + 间距 + 标签
      this.ttTag.setText(tag);
      this.ttMeasure.setText(textStr.split('\n')[0]);
      tw = Math.max(tw, this.ttMeasure.width + 20 + this.ttTag.width + 16);
    }
    this.ttBg.setSize(tw, th);
    // 加宽后文字靠左对齐（窗口左内边距 8）；标签右对齐到窗口右内边距，顶部和第一行对齐
    this.ttText.setX(tag ? -tw / 2 + 8 + this.ttText.width / 2 : 0);
    this.ttTag.setVisible(!!tag);
    if (tag) this.ttTag.setPosition(tw / 2 - 8, -this.ttText.height / 2);

    let targetX = targetCenterX;
    let targetY = targetCenterY - objHeight / 2 - th / 2 - 5; // 默认展示在上方

    // 右侧贴边保护
    if (targetX + tw / 2 > this.rightX) {
      targetX = this.rightX - tw / 2 - 5;
    }
    // 左侧边界保护
    if (targetX - tw / 2 < 0) {
      targetX = tw / 2 + 5;
    }
    // 上方空间不够放则展示在下方
    if (targetY - th / 2 < 0) {
      targetY = targetCenterY + objHeight / 2 + th / 2 + 5;
    }

    this.tooltipContainer.setPosition(targetX, targetY);
    this.tooltipContainer.setVisible(true);
  }

  /** 种族给这个区域的额外产出，悬浮详情里用：如“种族加成（复苏古人 · 灵宗）：魔石+1”；没有返回 null */
  _raceRegionBonusText(regionKey) {
    return this._raceBonusText(getRaceRegionIncome(this.data.race, this.data.subRace, regionKey));
  }

  /** 种族给这个建筑的额外产出，悬浮详情里用；没有返回 null */
  _raceBuildingBonusText(buildingKey) {
    return this._raceBonusText(getRaceBuildingIncome(this.data.race, this.data.subRace, buildingKey));
  }

  _raceBonusText({ income, sources }) {
    const parts = Object.entries(income).filter(([, n]) => n).map(([res, n]) => `${get.translation(res)}${n > 0 ? '+' : ''}${n}`);
    return parts.length ? `种族加成（${sources.join('、')}）：每回合${parts.join('，')}` : null;
  }

  // 修改了入参，增加 tooltipData 用于接收区域特有数据，status='removing' 时显示拆除状态
  // opts.off：该区域 / 建筑的驻扎被玩家手动关闭 → 行右侧加圆圈“关”，悬浮详情第一行最右边加红色“已关闭”
  createListItem(nameStr, countdown, y, borderColor, tooltipData, status, opts = {}) {
    const leftX = this.panelStartX + 20;
    const rightX = this.panelStartX + this.panelWidth - 20;
    const centerX = this.panelStartX + this.panelWidth / 2;

    const bg = this.scene.add.rectangle(centerX, y, this.panelWidth * 0.9, 36, 0xffffff, 0.5);
    bg.setStrokeStyle(borderColor ? 2 : 1, borderColor || 0xcccccc);

    const nameText = this.scene.add.text(leftX + 10, y, nameStr, {
      fontSize: '18px', color: '#333333', fontStyle: 'bold', padding: { top: 5 },
    }).setOrigin(0, 0.5);

    this.contentContainer.add([bg, nameText]);

    // ====== 区域文字悬浮窗逻辑 ======
    if (tooltipData) {
      nameText.setInteractive({ useHandCursor: true });

      nameText.on('pointerover', () => {
        let ttStr = `${tooltipData.name}\n`;
        if (tooltipData.special_info) {
          ttStr += `${tooltipData.special_info}\n`;
        }
        if (tooltipData.effect_info) {
          ttStr += `加成：\n`;
          // 支持全角冒号及半角冒号切分
          const effects = tooltipData.effect_info.split(/；|;/);
          effects.forEach(eff => {
            if (eff.trim() !== '') {
              ttStr += `· ${eff.trim()}\n`;
            }
          });
        }
        if (opts.raceBonus) ttStr += `· ${opts.raceBonus}\n`;

        // 计算全局绝对坐标 (此时 nameText 的 x 是绝对横坐标)
        const globalX = nameText.x + nameText.width / 2;
        const globalY = y + this.contentContainer.y;

        this.showTooltip(ttStr.trim(), globalX, globalY, nameText.width, nameText.height, opts.off ? '已关闭' : null);
      });

      nameText.on('pointerout', () => {
        this.tooltipContainer.setVisible(false);
      });
    }

    // ====== removing 状态：右侧"被拆除"红字 + 整行浅灰蒙版 ======
    let removingW = 0;
    if (status === 'removing') {
      const removingText = this.scene.add.text(rightX - 10, y, '被拆除', {
        fontSize: '15px', color: '#e53935', fontStyle: 'bold', padding: { top: 3 },
      }).setOrigin(1, 0.5);
      // 浅灰色蒙版叠在行上，不影响下方元素的交互（tooltip 等）
      const dimOverlay = this.scene.add.rectangle(centerX, y, this.panelWidth * 0.9, 36, 0x888888, 0.35);
      this.contentContainer.add([removingText, dimOverlay]);
      removingW = removingText.width + 8;
    }

    // ====== 驻扎手动关闭：右侧带圆圈的“关”字（被拆除时让到“被拆除”左边） ======
    if (opts.off) {
      const mx = rightX - 21 - removingW;
      const ring = this.scene.add.circle(mx, y, 11, 0xffffff, 0.75).setStrokeStyle(2, 0xc62828);
      const mark = this.scene.add.text(mx, y, '关', {
        fontSize: '13px', color: '#c62828', fontStyle: 'bold', padding: { top: 3 },
      }).setOrigin(0.5);
      this.contentContainer.add([ring, mark]);
    }

    // ====== 倒计时与沙漏悬浮窗逻辑（removing 状态下不显示）======
    if (countdown !== null && countdown !== undefined && status !== 'removing') {
      const isPending = (countdown === 'pending');
      const cdTextStr = isPending ? '' : countdown.toString();

      const cdText = this.scene.add.text(rightX - 10, y, cdTextStr, {
        fontSize: '18px', color: '#d35400', fontStyle: 'bold',
      }).setOrigin(1, 0.5);

      const iconHeight = 24;
      const scale = iconHeight / 72;

      const iconX = rightX - 10 - (isPending ? 0 : cdText.width + 5);
      const icon = this.scene.add.image(iconX, y, 'hourglass_icon');
      icon.setScale(scale);
      icon.setOrigin(1, 0.5);

      icon.setInteractive({ pixelPerfect: true });

      icon.on('pointerover', () => {
        // iconX 也是绝对横坐标 (rightX 推导得出)
        const globalX = icon.x - (icon.width * scale) / 2;
        const globalY = y + this.contentContainer.y;

        const ttStr = isPending ? '准备建造中...' : `剩余${countdown}回合`;
        this.showTooltip(ttStr, globalX, globalY, icon.width * scale, icon.height * scale);
      });

      icon.on('pointerout', () => {
        this.tooltipContainer.setVisible(false);
      });

      this.contentContainer.add([cdText, icon]);
    }
  }

  scrollContent(deltaY) {
    if (this.contentMaxHeight <= this.contentHeightArea) return;

    const speed = 0.5;
    let newY = this.contentContainer.y - deltaY * speed;

    const minY = -(this.contentMaxHeight - this.contentHeightArea);
    const maxY = 0;

    if (newY < minY) newY = minY;
    if (newY > maxY) newY = maxY;

    this.contentContainer.y = newY;

    // 滚动时隐藏 Tooltip 以免发生错位或脱节
    this.tooltipContainer.setVisible(false);
  }

  playEnterAnimation() {
    this.container.x = this.panelWidth;
    this.isAnimating = true;

    this.scene.tweens.add({
      targets: this.container,
      x: 0,
      duration: 350,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.isAnimating = false;
      }
    });
  }

  playExitAnimation(onComplete) {
    this.isAnimating = true;

    this.scene.tweens.add({
      targets: this.container,
      x: this.panelWidth,
      duration: 350,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        this.isAnimating = false;
        if (onComplete) {
          onComplete();
        }
      }
    });
  }

  close() {
    this.playExitAnimation(() => {
      if (this.scene.closeGridPanel) {
        this.scene.closeGridPanel();
      }
    });
  }

  _showBreedPanel() {
    const { width, height } = this.scene.scale;
    const W = 380, H = 280;
    const cx = width / 2, cy = height / 2;
    const DEPTH = 3000;

    const race = this.data.race;
    const raceConfig = RACES[race];
    // 基础单元资源消耗（每个人口的单价）
    const baseBreeding = { ...(raceConfig?.breeding ?? { food: 2 }) };

    // ── 收集该城池所有已建成建筑和区域的 onBreed trigger ──────────────
    // trigger 可返回：
    //   { flatDelta: { res: n } }  → 对总消耗的固定修正（不受人口数量缩放）
    //   { unitDelta: { res: n } }  → 对单元消耗的修正（乘以 baseScale 后影响总量）
    const breedModifiers = [];  // [{ source, flatDelta?, unitDelta? }]

    const allGrids = this.data.map?.grids ?? {};
    const cityGridIds = [this.gridId, ...Object.keys(allGrids).filter(
      gn => allGrids[gn]?.hasMain === this.gridId
    )];

    for (const gn of cityGridIds) {
      const gnData = allGrids[gn];
      if (!gnData) continue;

      const buildings = gnData.buildings ?? {};
      for (const [bKey, built] of Object.entries(buildings)) {
        if (!built) continue;
        const trigger = BUILDING[bKey]?.effect?.trigger?.onBreed;
        if (typeof trigger !== 'function') continue;
        const result = trigger({ breeding: baseBreeding, gridData: gnData, data: this.data });
        if (result && (result.flatDelta || result.unitDelta)) {
          breedModifiers.push({ source: BUILDING[bKey].name, ...result });
        }
      }

      const rKey = gnData.region;
      if (rKey) {
        const trigger = REGION[rKey]?.effect?.trigger?.onBreed;
        if (typeof trigger === 'function') {
          const result = trigger({ breeding: baseBreeding, gridData: gnData, data: this.data });
          if (result && (result.flatDelta || result.unitDelta)) {
            breedModifiers.push({ source: REGION[rKey].name, ...result });
          }
        }
      }
    }

    // 汇总单元修正 → effectiveBreeding（影响每人口的单价）
    let effectiveBreeding = { ...baseBreeding };
    for (const { unitDelta } of breedModifiers) {
      if (!unitDelta) continue;
      for (const [res, d] of Object.entries(unitDelta)) {
        if (effectiveBreeding[res] !== undefined) {
          effectiveBreeding[res] = Math.max(0, (effectiveBreeding[res] ?? 0) + d);
        }
      }
    }

    // 种族成本修正（钩子 breed）：作用于"每个新人口的单价"，单价允许小数，所以不取整；
    // 放在建筑/区域的 unitDelta 之后，这样 -1 之类的种族减免是在建筑修正后的单价上算的
    const raceBreed = applyRaceCostModsDetailed(
      'breed', effectiveBreeding, this.data.race, this.data.subRace,
      { data: this.data, gridId: this.gridId }, { round: false }
    );
    // 记录种族修正对每个资源单价的改变量，供下面的费用说明显示来源
    const raceUnitDiff = {};
    for (const res of new Set([...Object.keys(effectiveBreeding), ...Object.keys(raceBreed.cost)])) {
      const d = (raceBreed.cost[res] ?? 0) - (effectiveBreeding[res] ?? 0);
      if (d !== 0) raceUnitDiff[res] = d;
    }
    effectiveBreeding = raceBreed.cost;

    // 按资源汇总固定修正，同名建筑来源合并
    const flatSummary = {};  // { res: { total, parts: [{source, d}] } }
    for (const { source, flatDelta } of breedModifiers) {
      if (!flatDelta) continue;
      for (const [res, d] of Object.entries(flatDelta)) {
        if (!flatSummary[res]) flatSummary[res] = { total: 0, parts: [] };
        flatSummary[res].total += d;
        // 同名来源合并
        const existing = flatSummary[res].parts.find(p => p.source === source);
        if (existing) existing.d += d;
        else flatSummary[res].parts.push({ source, d });
      }
    }

    const curPop = this.gridData.population ?? 0;

    // 住房上限：该城（主城+分城）所有已建成区域/建筑的住房之和（主城区自带 2 点）。
    // 城池总人口不得超过住房上限，所以本次最多还能繁衍 (上限 - 当前人口) 个。
    const housingCap = game.getCityHousing(this.data, this.gridId).total;
    const maxBreed = Math.max(0, housingCap - curPop);

    // 按叠加规则逐人口计算总消耗：
    // 第 k 个新人口（k=1..n）的消耗 = max(0, (curPop+k-1)*unit + flatDelta) per resource
    const calcCost = (n) => {
      if (n <= 0) return {};
      const cost = {};
      for (let k = 1; k <= n; k++) {
        const pop = curPop + k;
        for (const [res, unit] of Object.entries(effectiveBreeding)) {
          if (unit <= 0) continue;
          cost[res] = (cost[res] ?? 0) + pop * unit;
        }
        for (const [res, summary] of Object.entries(flatSummary)) {
          cost[res] = Math.max(0, (cost[res] ?? 0) + summary.total);
        }
      }
      for (const res of Object.keys(cost)) {
        // 繁育单价可以是小数（如 0.5 文化），总价向上取整，避免资源出现小数
        cost[res] = Math.ceil(cost[res] - 1e-9);
        if (cost[res] <= 0) delete cost[res];
      }
      return cost;
    };

    // 返回 { main: 实际总价文字, notes: 修正来源说明（每种资源一行，没有修正时为空串） }
    const buildCostDisplay = (n) => {
      if (n <= 0) return { main: '本次消耗：无', notes: '' };
      const parts = [];
      const noteLines = [];
      const actual = calcCost(n);          // 实际要扣的总价（含所有修正）
      const baseTotals = {};               // 不含任何修正的基础总价
      let popSum = 0;                      // Σ 第 k 个新人口的人口序号，用于换算"单价修正"的总量
      for (let k = 1; k <= n; k++) {
        const pop = curPop + k;
        popSum += pop;
        for (const [res, baseUnit] of Object.entries(baseBreeding)) {
          if (baseUnit <= 0) continue;
          baseTotals[res] = (baseTotals[res] ?? 0) + pop * baseUnit;
        }
      }

      const fmt = (v) => (Math.round(v * 100) / 100);
      const resKeys = new Set([...Object.keys(baseTotals), ...Object.keys(actual)]);
      for (const res of resKeys) {
        const baseTotal = Math.ceil((baseTotals[res] ?? 0) - 1e-9);
        const actualTotal = actual[res] ?? 0;
        const str = `${get.translation(res)} ×${actualTotal}`;

        // 来源说明：建筑/区域的固定修正 + 建筑/区域的单价修正 + 种族单价修正
        const notes = [];
        for (const p of flatSummary[res]?.parts ?? []) {
          const total = p.d * n;
          if (total !== 0) notes.push(`${p.source}${total > 0 ? '+' : ''}${total}`);
        }
        for (const m of breedModifiers) {
          const d = m.unitDelta?.[res];
          if (d) notes.push(`${m.source}${d > 0 ? '+' : ''}${fmt(d * popSum)}`);
        }
        if (raceUnitDiff[res]) {
          const label = raceBreed.applied.map(a => a.label).join('、') || '种族';
          notes.push(`${label}${raceUnitDiff[res] > 0 ? '+' : ''}${fmt(raceUnitDiff[res] * popSum)}`);
        }
        if (notes.length > 0) noteLines.push(`${get.translation(res)}：原 ${baseTotal}（${notes.join('，')}）`);
        parts.push(str);
      }
      return {
        main: '本次消耗：' + (parts.length > 0 ? parts.join('，') : '无'),
        notes: noteLines.join('\n'),
      };
    };

    const canAfford = (n) => {
      if (n <= 0) return true;
      const cost = calcCost(n);
      for (const [res, val] of Object.entries(cost)) {
        const cur = this.data.resource?.[res] ?? 0;
        // 当前资源为负数时不可继续消耗；否则检查是否足够支付
        if (cur < 0 || cur < val) return false;
      }
      return true;
    };

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.55)
      .setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);

    const bg = this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97)
      .setStrokeStyle(1.5, 0x7a6050, 1);
    modal.add(bg);

    // 标题
    const title = this.scene.add.text(0, -H / 2 + 22, '繁衍人口', {
      fontFamily: 'sans-serif', fontSize: '18px', color: '#ffeb3b', fontStyle: 'bold',
    }).setOrigin(0.5);
    modal.add(title);

    // 当前人口（被驻扎锁定的人口依旧算总人口，繁衍 / 住房照常；只是不产生人头税、不能被消耗）
    const garrisonLocked = game.getGarrisonLocked(this.data, this.gridId).total;
    const popLabel = this.scene.add.text(0, -H / 2 + 56, `当前人口：${curPop}/${housingCap}${garrisonLocked > 0 ? `（驻扎 ${garrisonLocked}）` : ''}`, {
      fontFamily: 'sans-serif', fontSize: '16px', color: '#f5e6c8',
    }).setOrigin(0.5);
    modal.add(popLabel);

    // 数量选择器
    let breedCount = 0;

    const minusBtn = this.scene.add.text(-60, -H / 2 + 100, '－', {
      fontFamily: 'sans-serif', fontSize: '26px', color: '#ffffff',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    const countText = this.scene.add.text(0, -H / 2 + 100, '0', {
      fontFamily: 'sans-serif', fontSize: '26px', color: '#ffe082', fontStyle: 'bold',
    }).setOrigin(0.5);

    const plusBtn = this.scene.add.text(60, -H / 2 + 100, '＋', {
      fontFamily: 'sans-serif', fontSize: '26px', color: '#ffffff',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    modal.add([minusBtn, countText, plusBtn]);

    // 消耗预览
    const costText = this.scene.add.text(0, -H / 2 + 148, '本次消耗：无', {
      fontFamily: 'sans-serif', fontSize: '15px', color: '#aaaaaa', align: 'center',
    }).setOrigin(0.5);
    modal.add(costText);

    // 消耗修正来源说明（建筑/区域/种族带来的增减，没有修正时为空）
    const noteText = this.scene.add.text(0, -H / 2 + 166, '', {
      fontFamily: 'sans-serif', fontSize: '12px', color: '#88ccff', align: 'center',
    }).setOrigin(0.5, 0);
    modal.add(noteText);

    // 资源不足提示
    const warnText = this.scene.add.text(0, -H / 2 + 204, '', {
      fontFamily: 'sans-serif', fontSize: '14px', color: '#f44336', align: 'center',
    }).setOrigin(0.5);
    modal.add(warnText);

    const updateDisplay = () => {
      countText.setText(String(breedCount));
      if (breedCount === 0) {
        costText.setText('本次消耗：无');
        noteText.setText('');
        warnText.setText(maxBreed <= 0 ? '住房已满，无法繁衍' : '');
        return;
      }
      const costDisplay = buildCostDisplay(breedCount);
      costText.setText(costDisplay.main);
      noteText.setText(costDisplay.notes);
      warnText.setText(canAfford(breedCount) ? '' : '资源不足');
    };

    minusBtn.on('pointerdown', () => { if (breedCount > 0) { breedCount--; updateDisplay(); } });
    plusBtn.on('pointerdown', () => {
      if (breedCount >= maxBreed) {
        warnText.setText('住房不足，人口已达上限');
        return;
      }
      breedCount++;
      updateDisplay();
    });
    updateDisplay(); // 初始显示（住房已满时直接提示）

    const destroy = () => { modal.destroy(true); overlay.destroy(); };

    const addBtn = (x, y, label, textureKey, onClick) => {
      const BW = 120, BH = 38;
      const btnBg = this.scene.add.image(x, y, textureKey).setDisplaySize(BW, BH);
      const btnTxt = this.scene.add.text(x, y, label, {
        fontFamily: 'sans-serif', fontSize: '17px', color: '#ffffff',
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5);
      btnBg.setInteractive({ useHandCursor: true });
      btnBg.on('pointerover', () => btnBg.setAlpha(0.8));
      btnBg.on('pointerout', () => btnBg.setAlpha(1));
      btnBg.on('pointerdown', () => btnBg.setAlpha(0.6));
      btnBg.on('pointerup', () => { btnBg.setAlpha(1); onClick(); });
      modal.add([btnBg, btnTxt]);
    };

    const breedTag = '_breed_' + this.gridId;
    const hasBreed = Object.keys(this.data.actionList?.others ?? {}).some(k => k.endsWith(breedTag));

    // 确认：立即扣资源，emit繁衍行动
    addBtn(-70, H / 2 - 36, '确认', 'common_btn_green', () => {
      if (breedCount <= 0) { destroy(); return; }
      if (breedCount > maxBreed) {
        warnText.setText('住房不足，人口已达上限');
        return;
      }
      if (!canAfford(breedCount)) {
        warnText.setText('资源不足，无法繁衍');
        return;
      }

      // 同一主城本回合已繁育过，直接拒绝
      if (hasBreed) {
        warnText.setText('本回合已繁衍过一次');
        return;
      }

      const cost = calcCost(breedCount);
      const cityName = this.gridData.name || this.gridId;
      // key 直接用描述文字，actionList 里展示时无需额外解析
      const actionKey = `${cityName}繁育了${breedCount}个人口${breedTag}`;

      game.addAction('others', actionKey, {
        gridId: this.gridId,
        count: breedCount,
      }, {
        onSuccess: () => {
          // 立即扣除资源
          for (const [res, val] of Object.entries(cost)) {
            this.data.resource[res] = (this.data.resource[res] ?? 0) - val;
          }
          // 扣资源后立即刷新顶部资源栏
          this.scene.topInfoBar?.refresh();
          // 人口增加在回合结算末尾进行
          this.scene.events.emit('breed_population', { gridId: this.gridId, count: breedCount });
          // 刷新面板，让繁衍按钮立即变灰
          this.switchTab(this.currentTab);
          destroy();
        },
        onFail: (info) => {
          if (info.reason === 'limit') game.showTips(this.scene, '行动数量超过上限');
        },
      });
    });

    addBtn(70, H / 2 - 36, '取消', 'common_btn', () => destroy());

    modal.setAlpha(0); overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [modal, overlay], alpha: 1, duration: 180 });
  }

  _showRemoveRegionConfirm() {
    const { width, height } = this.scene.scale;
    const W = 360, H = 210;
    const cx = width / 2, cy = height / 2;
    const DEPTH = 3000;

    // 半透明遮罩，阻止点击穿透
    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.55)
      .setDepth(DEPTH).setInteractive();

    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);

    const bg = this.scene.add.rectangle(0, 0, W, H, 0x12111e, 0.97)
      .setStrokeStyle(1.5, 0x7a6050, 1);
    modal.add(bg);

    // 标题：黄色，位于浮窗顶部居中
    const title = this.scene.add.text(0, -H / 2 + 22, '移除区域', {
      fontFamily: 'sans-serif', fontSize: '18px', color: '#ffeb3b',
      fontStyle: 'bold', align: 'center',
    }).setOrigin(0.5);
    modal.add(title);

    // 正文：与标题、按钮间距对齐
    const msg = this.scene.add.text(0, -18,
      '将移除区域并摧毁区域内全部建筑，\n是否继续？',
      {
        fontFamily: 'sans-serif', fontSize: '17px', color: '#f5e6c8',
        align: 'center', wordWrap: { width: W - 40 },
      }
    ).setOrigin(0.5);
    modal.add(msg);

    const destroy = () => {
      modal.destroy(true);
      overlay.destroy();
    };

    // 图片按钮辅助函数（与 initGame._addCardButton 保持一致）
    const addBtn = (x, y, label, textureKey, onClick) => {
      const BW = 120, BH = 38;
      const btnBg = this.scene.add.image(x, y, textureKey).setDisplaySize(BW, BH);
      const btnTxt = this.scene.add.text(x, y, label, {
        fontFamily: 'sans-serif', fontSize: '17px', color: '#ffffff',
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5);
      btnBg.setInteractive({ useHandCursor: true });
      btnBg.on('pointerover', () => btnBg.setAlpha(0.8));
      btnBg.on('pointerout', () => btnBg.setAlpha(1));
      btnBg.on('pointerdown', () => btnBg.setAlpha(0.6));
      btnBg.on('pointerup', () => { btnBg.setAlpha(1); onClick(); });
      modal.add([btnBg, btnTxt]);
    };

    // 确认：common_btn_red
    addBtn(-70, H / 2 - 36, '确认', 'common_btn_red', () => {
      const regionKey = this.gridData.region;
      const regionName = REGION[regionKey]?.name ?? regionKey;
      game.addAction('civil', 'remove_region_' + this.gridId, {
        gridId: this.gridId,
        desc: `移除${regionName}`,
      }, {
        onFail: (info) => {
          if (info.reason === 'limit') game.showTips(this.scene, '行动数量超过上限');
        },
        onSuccess: () => {
          // 行动加入成功后立即刷新 build tab，让按钮置灰和拆除蒙版生效
          this.switchTab('build');
        },
      });
      destroy();
    });

    // 取消：common_btn
    addBtn(70, H / 2 - 36, '取消', 'common_btn', () => destroy());

    modal.setAlpha(0);
    overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [modal, overlay], alpha: 1, duration: 180 });
  }

  getGridName(gridId, data) {
    const gn = data.map.grids[gridId];

    // 主城格子：直接显示格点自身存储的 name（建城时写入的 saveData.capital）
    if (gn?.isMain) {
      return gn.name || data.capital || '主城';
    }

    // 附属格子：hasMain 指向拥有该格子的主城格点编号，从那里取 name
    if (gn?.hasMain) {
      const mainGn = data.map.grids[gn.hasMain];
      return mainGn?.name || gn.hasMain;
    }

    // 格点自身有 name（非主城、非附属，但有命名）
    if (gn?.name) {
      return gn.name;
    }

    // 既没有 hasMain 也没有 name，显示空地
    return '空地';
  }

  destroy() {
    if (this.container) {
      this.container.destroy();
      this.container = null;
    }
  }
}