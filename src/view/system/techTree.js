import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { TECH_TREE } from '../../data/tech_tree.js';
import { ERA } from '../../data/era.js';
import { get } from '../../system/i18n.js';
import { saveSystem } from '../../system/saveSystem.js';
import { game } from '../../system/function.js';
import { applyRaceCostModsDetailed } from '../../data/race.js';

export class TechTreeSystem {
  constructor(scene, saveData) {
    this.scene = scene;
    this.saveData = saveData;

    // ===== 强制科技节点尺寸 =====
    this.NODE_WIDTH = 214;
    this.NODE_HEIGHT = 56;

    this.MAX_ROWS = 5;
    this.COL_SPACING = 260;

    this.TOP_PADDING = 120;
    this.BOTTOM_PADDING = 120;

    // ===== UI参数 =====
    this.ICON_OFFSET_X = 14;
    this.TEXT_CENTER_OFFSET = 0;
    this.initialRows = {
      farming_1: 1,
      leadership_1: 3,
      construction_1: 5
    };

    this.scrollX = 0;
    this.maxScrollX = 0;
    this.isDragging = false;

    // 科技节点的显示对象，按科技 id 索引，用于研发状态变化时刷新样式
    this.techNodes = {};

    this.create();
  }

  create() {
    this.tryInitData();
    const { width, height } = this.scene.scale;

    this.ROW_SPACING =
      (height - this.TOP_PADDING - this.BOTTOM_PADDING - this.NODE_HEIGHT) /
      (this.MAX_ROWS - 1);

    this.container = this.scene.add.container(0, 0).setDepth(1000);

    this.container.add(
      this.scene.add.rectangle(
        width / 2,
        height / 2,
        width,
        height,
        0x1a1a1a,
        0.95
      )
    );

    // 页面标题
    this.container.add(
      this.scene.add.text(width / 2, this.TOP_PADDING / 2, '科技', {
        fontSize: '28px',
        color: '#ffd700',
        fontFamily: 'serif',
        fontStyle: 'bold',
        stroke: '#3a2000',
        strokeThickness: 4,
      }).setOrigin(0.5)
    );

    // 左上角：科技槽（正在研究的数量 / 上限）
    this.slotText = this.scene.add.text(40, this.TOP_PADDING / 2, '', {
      fontSize: '20px',
      color: '#ffd700',
      fontStyle: 'bold',
      stroke: '#3a2000',
      strokeThickness: 3,
      padding: { top: 4 },
    }).setOrigin(0, 0.5);
    this.container.add(this.slotText);
    this.refreshSlotText();

    this.contentContainer = this.scene.add.container(0, 0);
    this.container.add(this.contentContainer);

    this.calculateTechPositions();
    this.drawTechNodes();
    this.drawConnections();
    this.createScrollBar();
    this.createCloseButton();
    this.setupDragging();
  }

  /** 正在研究的科技数量 */
  getResearchingCount() {
    return Object.keys(this.saveData.tech_tree?.researching ?? {}).length;
  }

  /** 科技槽上限：存档基础值 + 已建成区域 / 建筑的 tech_research_slot（见 function.js getTechSlot） */
  getTechSlot() {
    return game.getTechSlot(this.saveData).total;
  }

  /** 刷新左上角的“科技槽（X/Y）”，满了变红 */
  refreshSlotText() {
    if (!this.slotText) return;
    const used = this.getResearchingCount();
    const max = this.getTechSlot();
    this.slotText.setText(`科技槽（${used}/${max}）`);
    this.slotText.setColor(used >= max ? '#ff6b6b' : '#ffd700');
  }

  tryInitData() {
    if (!this.saveData.tech_tree || Object.keys(this.saveData.tech_tree).length === 0) {
      this.saveData.tech_tree = {
        unlocked: {
          farming_1: true,
          construction_1: true,
          leadership_1: true,
        },
        researching: {},
        tech_research_slot: 1,
      }
      saveSystem.save().then(() => {
        console.log('初始化科技树成功');
      });
    }
  }

  // ================= 时代相关 =================

  /** 当前存档所处时代的 order（存档里没有时代信息时按原始时代 1 处理） */
  getCurrentEraOrder() {
    const key = this.saveData.process?.era ?? 'primitive';
    return ERA[key]?.order ?? 1;
  }

  /**
   * 科技所属时代的 order：没写 era 的科技按原始时代处理；
   * era 写了但 ERA 表里找不到的（配置错误）按 Infinity 处理，即永远不显示。
   */
  getTechEraOrder(tech) {
    if (!tech.era) return 1;
    return ERA[tech.era]?.order ?? Infinity;
  }

  /** 科技是否显示：只显示当前时代及更早时代的科技，还没到的时代整体隐藏；GM（saveData.gm === true）显示全部时代 */
  isTechVisible(tech) {
    if (this.saveData.gm === true) return Number.isFinite(this.getTechEraOrder(tech)); // 时代配置写错的照样不显示
    return this.getTechEraOrder(tech) <= this.getCurrentEraOrder();
  }

  /**
   * 计算每个可见科技的显示位置。
   *
   * 规则：
   * 1. 只处理 isTechVisible 的科技（当前时代及之前）；
   * 2. 科技树严格按时代从左到右排列：先排最早的时代，每个时代内部沿用原来的规则
   *    ——tech.location 的列号只用来比大小，空缺的列统一向左补齐成连续列；
   * 3. 上一个时代的最后一列之后固定空出一列（这一列不属于任何科技，也不占 location 的
   *    列号计数），下一个时代的科技从空列之后开始排；
   * 4. 没有 location 的科技（初始科技除外）不显示。
   */
  calculateTechPositions() {
    this.techPositions = {};

    // 第一步：按时代 order 分组收集可见科技的原始位置
    const rawByEra = new Map(); // eraOrder -> { techId: { col, row } }
    Object.entries(TECH_TREE).forEach(([id, tech]) => {
      if (!this.isTechVisible(tech)) return;

      let pos;
      if (this.initialRows[id]) {
        // 初始科技强制为第0列，行数由 initialRows 决定
        pos = { col: 0, row: this.initialRows[id] };
      } else if (Array.isArray(tech.location) && tech.location.length >= 2) {
        pos = { col: tech.location[0], row: tech.location[1] };
      } else {
        return; // 没有 location 或格式不对：不显示
      }

      const eraOrder = this.getTechEraOrder(tech);
      if (!rawByEra.has(eraOrder)) rawByEra.set(eraOrder, {});
      rawByEra.get(eraOrder)[id] = pos;
    });

    // 第二步：逐个时代排版，时代之间空一列
    let cursor = 0; // 当前时代的起始列
    let maxCol = 0;
    const eraOrders = Array.from(rawByEra.keys()).sort((a, b) => a - b);

    eraOrders.forEach(eraOrder => {
      const group = rawByEra.get(eraOrder);

      // 本时代内部：原始列号去重排序，映射成从 cursor 开始的连续列
      const sortedCols = Array.from(new Set(Object.values(group).map(p => p.col)))
        .sort((a, b) => a - b);
      const colMap = {};
      sortedCols.forEach((rawCol, i) => { colMap[rawCol] = cursor + i; });

      Object.entries(group).forEach(([id, pos]) => {
        const actualCol = colMap[pos.col];
        this.techPositions[id] = {
          col: actualCol,
          row: pos.row,
          eraOrder,
          x: actualCol * this.COL_SPACING + 140,
          y:
            this.TOP_PADDING +
            (pos.row - 1) * this.ROW_SPACING +
            this.NODE_HEIGHT / 2
        };
      });

      const eraLastCol = cursor + sortedCols.length - 1;
      maxCol = Math.max(maxCol, eraLastCol);
      cursor = eraLastCol + 2; // 最后一列之后空一列，再开始下个时代
    });

    // 更新最大可滚动宽度
    this.maxScrollX = Math.max(
      0,
      (maxCol + 1) * this.COL_SPACING - this.scene.scale.width + 200
    );
  }

  // topologicalSort() {
  //   const v = new Set();
  //   const res = [];

  //   const dfs = id => {
  //     if (v.has(id)) return;
  //     v.add(id);
  //     TECH_TREE[id]?.requires?.forEach(dfs);
  //     res.push(id);
  //   };

  //   Object.keys(TECH_TREE).forEach(dfs);
  //   return res;
  // }

  // findAvailableRow(map, pref) {
  //   if (!map[pref]) return pref;

  //   for (let d = 1; d <= this.MAX_ROWS; d++) {
  //     if (pref - d >= 1 && !map[pref - d]) return pref - d;
  //     if (pref + d <= this.MAX_ROWS && !map[pref + d]) return pref + d;
  //   }
  //   return pref;
  // }
  // ================= 节点 =================

  drawTechNodes() {
    Object.entries(TECH_TREE).forEach(([id, tech]) => {
      const pos = this.techPositions[id];
      if (pos) this.createTechNode(id, tech, pos.x, pos.y);
    });
  }

  createTechNode(id, tech, x, y) {
    const c = this.scene.add.container(x, y);

    // 1. 创建底图并直接绑定交互
    const bg = this.scene.add.image(0, 0, `common_btn${'_' + tech.color || ''}`);
    bg.setDisplaySize(this.NODE_WIDTH, this.NODE_HEIGHT);

    // 强制绑定在图片上
    bg.setInteractive({ useHandCursor: true });

    // 2. 点击事件处理
    bg.on('pointerdown', (pointer) => {
      // 只有在非拖拽状态下触发
      if (!this.isDragging) {
        // 这里的 bg 是点击目标，我们传给弹窗函数
        this.onTechClick(id, tech, bg);
      }
    });

    // 悬停效果
    bg.on('pointerover', () => bg.setTint(0xeeeeee));
    bg.on('pointerout', () => bg.clearTint());

    c.add(bg);

    // ---------- 图标与文字 ----------
    let iconKey = this.scene.textures.exists(`tech_icon_${id}`) ? `tech_icon_${id}` : 'tech_icon_default';
    // 图标原图比显示尺寸大很多，直接 setScale 缩小会有锯齿；
    // 改用 game.addFittedImage（自动生成带 mipmap 的缩小纹理，见 function.js 的 ensureMipTexture），等比放进 70% 节点高度的方框
    const iconX = -this.NODE_WIDTH / 2 + this.NODE_HEIGHT * 0.5 + this.ICON_OFFSET_X;
    const iconSize = this.NODE_HEIGHT * 0.7;
    const icon = game.addFittedImage(this.scene, iconX, 0, iconKey, iconSize, iconSize)
      ?? this.scene.add.image(iconX, 0, iconKey); // 纹理不存在时兜底（和原来一样显示缺图）
    c.add(icon);

    const label = this.scene.add.text(this.TEXT_CENTER_OFFSET, 0, tech.name, {
      fontSize: '16px',
      color: '#fff',
      fontStyle: 'bold',
      align: 'center',
      padding: { top: 2 },
      wordWrap: { width: this.NODE_WIDTH - this.NODE_HEIGHT * 1.4 }
    }).setOrigin(0.5, 0.5);
    c.add(label);

    // “研发中”标记：在左侧图标的镜像位置（右侧）放一个圆形小徽章，里面是剩余研发回合数，
    // 直径比左边图标小一圈（图标约为节点高度的 70%，徽章取 50%）；平时隐藏，研发中才显示
    const iconCenterX = -this.NODE_WIDTH / 2 + this.NODE_HEIGHT * 0.5 + this.ICON_OFFSET_X;
    const badgeR = this.NODE_HEIGHT * 0.25;
    const badgeBg = this.scene.add.circle(-iconCenterX, 0, badgeR, 0x2a1a00, 0.92)
      .setStrokeStyle(2, 0xffc94d, 1);
    const badgeText = this.scene.add.text(-iconCenterX, 0, '', {
      fontSize: '15px', color: '#ffe9a8', fontStyle: 'bold', padding: { top: 3 },
    }).setOrigin(0.5);
    c.add([badgeBg, badgeText]);

    this.techNodes[id] = { container: c, parts: [bg, icon, label], badge: [badgeBg, badgeText] };
    this.refreshTechNodeStyle(id);

    this.contentContainer.add(c);
  }

  /**
   * 按科技当前状态刷新节点样式（三种状态透明度不同）：
   *   已解锁   完全不透明
   *   研发中   中等透明度 + 右侧（与左侧图标对称）显示圆形徽章，里面是剩余回合数
   *   未解锁   最淡
   */
  refreshTechNodeStyle(id) {
    const node = this.techNodes[id];
    if (!node) return;

    const isUnlocked = !!this.saveData.tech_tree?.unlocked?.[id];
    const isResearching = !isUnlocked && this.saveData.tech_tree?.researching?.[id] !== undefined;

    const alpha = isUnlocked ? 1 : (isResearching ? 0.7 : 0.45);
    // 透明度设在节点各部件上而不是整个容器上，这样“研发中”标签本身保持清晰
    node.container.setAlpha(1);
    node.parts.forEach(o => o.setAlpha(alpha));
    node.badge.forEach(o => o.setVisible(isResearching));
    if (isResearching) {
      // 徽章里显示剩余回合数
      node.badge[1].setText(String(this.saveData.tech_tree.researching[id]));
    }
  }

  // ================= 连线 =================

  // ================= 连线 =================

  // 辅助方法：获取科技的唯一主要连线
  // 默认状态下不同时代的科技之间不连线，所以只在"同一时代、且当前可见"的前置里选；
  // 一个同时代的前置都没有（前置全在上个时代）就返回 null，即默认不画线。
  // 点击科技后的完整连线（包括跨时代前置）由 drawConnections 里的 activeTechId 分支负责。
  getPrimaryRequirement(id, tech) {
    if (!tech.requires || tech.requires.length === 0) return null;

    const b = this.techPositions[id];
    if (!b) return null;

    const candidates = tech.requires.filter(req => {
      const a = this.techPositions[req];
      return a && a.eraOrder === b.eraOrder;
    });
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];

    let bestReq = null;
    let bestScore = -1;
    let minDistance = Infinity;

    for (const req of candidates) {
      const a = this.techPositions[req];
      if (!a) continue;

      const colDiff = Math.abs(b.col - a.col);
      const rowDiff = Math.abs(b.row - a.row);
      const dist = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);

      let score = 0;
      // 优先保留列数距离为1且行数相同的
      if (colDiff === 1 && rowDiff === 0) {
        score = 3;
      }
      // 其次保留列数距离为1但行数不同的
      else if (colDiff === 1 && rowDiff !== 0) {
        score = 2;
      }
      // 否则基础分最低，靠后续的物理距离判断
      else {
        score = 1;
      }

      if (score > bestScore) {
        bestScore = score;
        bestReq = req;
        minDistance = dist;
      } else if (score === bestScore) {
        // 同等优先级下，保留长度最短的
        if (dist < minDistance) {
          minDistance = dist;
          bestReq = req;
        }
      }
    }

    return bestReq;
  }

  drawConnections() {
    // 避免重复创建 graphics 对象，将其保存为实例属性以便清理和重绘
    if (!this.connectionsGraphics) {
      this.connectionsGraphics = this.scene.add.graphics();
      this.contentContainer.add(this.connectionsGraphics);
      // 将连线层沉到底部，防止遮挡节点
      this.contentContainer.moveTo(this.connectionsGraphics, 0);
    }
    const graphics = this.connectionsGraphics;
    graphics.clear(); // 每次调用时清空之前的线

    // 内部函数：判断当前科技需要画哪些前置连线
    const getActiveRequires = (id, tech) => {
      if (!tech.requires) return [];
      // 如果是当前点击查看的科技，显示所有前置连线
      if (this.activeTechId === id) return tech.requires;
      // 否则只显示计算出的一条最优连线
      const primary = this.getPrimaryRequirement(id, tech);
      return primary ? [primary] : [];
    };

    // 1. 先画普通实线
    graphics.lineStyle(2, 0xffffff, 0.8); // 实线稍微亮一点

    Object.entries(TECH_TREE).forEach(([id, tech]) => {
      const reqs = getActiveRequires(id, tech);
      reqs.forEach(req => {
        const a = this.techPositions[req];
        const b = this.techPositions[id];
        if (!a || !b) return;

        // 如果距离不超过1列（col<= 1），画实线
        if (Math.abs(b.col - a.col) <= 1) {
          graphics.beginPath();
          graphics.moveTo(a.x + this.NODE_WIDTH / 2, a.y);
          graphics.lineTo(b.x - this.NODE_WIDTH / 2, b.y);
          graphics.strokePath();
        }
      });
    });

    // 2. 再画长距离虚线
    graphics.lineStyle(2, 0xffffff, 0.5); // 虚线透明度 50%

    Object.entries(TECH_TREE).forEach(([id, tech]) => {
      const reqs = getActiveRequires(id, tech);
      reqs.forEach(req => {
        const a = this.techPositions[req];
        const b = this.techPositions[id];
        if (!a || !b) return;

        // 如果距离超过1列，画虚线
        if (Math.abs(b.col - a.col) > 1) {
          const startX = a.x + this.NODE_WIDTH / 2;
          const startY = a.y;
          const endX = b.x - this.NODE_WIDTH / 2;
          const endY = b.y;

          this.drawDashedLine(graphics, startX, startY, endX, endY);
        }
      });
    });
  }

  // 辅助方法：绘制虚线
  drawDashedLine(graphics, x1, y1, x2, y2, dashLen = 8, gapLen = 6) {
    const distance = Phaser.Math.Distance.Between(x1, y1, x2, y2);
    const angle = Phaser.Math.Angle.Between(x1, y1, x2, y2);

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    let currentDist = 0;

    while (currentDist < distance) {
      // 计算当前这一段实线的长度
      const len = Math.min(dashLen, distance - currentDist);

      const segX1 = x1 + cos * currentDist;
      const segY1 = y1 + sin * currentDist;
      const segX2 = x1 + cos * (currentDist + len);
      const segY2 = y1 + sin * (currentDist + len);

      graphics.lineBetween(segX1, segY1, segX2, segY2);

      // 跳过实线长度 + 间隙长度
      currentDist += dashLen + gapLen;
    }
  }

  canResearch(tech) {
    if (!tech.requires?.length) return true;
    return tech.requires.every(id => this.saveData.tech_tree?.unlocked?.[id]);
  }

  // ================= 资源判定辅助 =================
  /**
   * 科技研究的最终成本信息：{ cost, applied }。
   * 先算基础成本（科技自带 cost + 时代固定文化），再应用种族成本修正（钩子 research_tech）。
   * 显示、判断够不够（checkCanAfford）、真正扣除（startResearch）都走这里，保证三处一致。
   */
  getTechCostInfo(tech) {
    const baseCost = { ...(tech.cost || {}) };

    const techEra = tech.era;
    const eraOrder = (ERA && ERA[techEra] && ERA[techEra].order) ? ERA[techEra].order : 1;

    const fixedCulture = eraOrder * 5;

    // 👉 单独存一下固定文化，后面显示要用
    baseCost.culture = (baseCost.culture || 0) + fixedCulture;

    const info = applyRaceCostModsDetailed(
      'research_tech', baseCost, this.saveData.race, this.saveData.subRace,
      { data: this.saveData, tech }
    );

    // 区域加成：已建成区域的 effect.normal.research_culture（如天启之城 -5），文化消耗至少为 1
    const cultureMod = game.getRegionNormalSum(this.saveData, 'research_culture');
    if (cultureMod.total !== 0 && info.cost.culture != null) {
      const before = info.cost;
      const after = { ...before, culture: Math.max(1, before.culture + cultureMod.total) };
      if (after.culture !== before.culture) {
        info.cost = after;
        info.applied = [...info.applied, { label: cultureMod.parts.map(p => p.source).join('、'), before, after }];
      }
    }
    return info;
  }

  /**
   * 科技研究所需回合数：时代序号（至少 1），再叠加已建成区域的 effect.normal.research_round（如奥术之城 -1），最终至少为 1。
   * 显示和真正开始研究（startResearch）都走这里。
   */
  getTechResearchRounds(tech) {
    const base = ERA[tech.era]?.order || 1;
    const mod = game.getRegionNormalSum(this.saveData, 'research_round').total;
    return Math.max(1, base + mod);
  }

  getTechTotalCost(tech) {
    return this.getTechCostInfo(tech).cost;
  }

  getTechDsiplayCost(tech) {
    const totalCost = { ...(tech.cost || {}) };
    return totalCost;
  }

  checkCanAfford(totalCost) {
    const currentRes = this.saveData.resource || {};
    for (const key in totalCost) {
      const cur = currentRes[key] || 0;
      // 当前资源为负数时不可继续消耗；否则检查是否足够支付
      if (cur < 0 || cur < totalCost[key]) return false;
    }
    return true;
  }

  createScrollBar() {
    const { width, height } = this.scene.scale;
    const barW = width - 100;
    const barX = 50;
    const y = height - 40;

    this.container.add(
      this.scene.add.rectangle(width / 2, y, barW, 8, 0x444444)
    );

    const handleW = Math.max(
      90,
      barW * (width / (width + this.maxScrollX))
    );

    this.scrollHandle = this.scene.add.rectangle(
      barX + handleW / 2,
      y,
      handleW,
      18,
      0x888888
    );

    this.scrollHandle.setInteractive({ draggable: true });
    this.container.add(this.scrollHandle);

    this.scrollHandle.on('drag', (_, dx) => {
      const min = barX + handleW / 2;
      const max = barX + barW - handleW / 2;
      const x = Phaser.Math.Clamp(dx, min, max);

      this.scrollHandle.x = x;
      const p = (x - min) / (max - min);
      this.scrollX = p * this.maxScrollX;
      this.contentContainer.x = -this.scrollX;
    });
  }

  setupDragging() {
    let startX = 0;
    let startContent = 0;

    this.scene.input.on('pointerdown', p => {
      startX = p.x;
      startContent = this.contentContainer.x;
    });

    this.scene.input.on('pointermove', p => {
      if (!p.isDown) return;

      const dx = p.x - startX;
      if (Math.abs(dx) > 6) {
        this.isDragging = true;

        const nx = Phaser.Math.Clamp(
          startContent + dx,
          -this.maxScrollX,
          0
        );
        this.contentContainer.x = nx;
        this.scrollX = -nx;
        this.updateScrollHandle();
      }
    });

    this.scene.input.on('pointerup', () => {
      setTimeout(() => (this.isDragging = false), 30);
    });
  }

  updateScrollHandle() {
    const { width } = this.scene.scale;
    const barW = width - 100;
    const barX = 50;
    const hw = this.scrollHandle.width;

    const min = barX + hw / 2;
    const max = barX + barW - hw / 2;

    this.scrollHandle.x =
      min + (this.scrollX / this.maxScrollX) * (max - min);
  }

  createCloseButton() {
    const { width } = this.scene.scale;

    const btn = this.scene.add.image(width - 60, 60, 'ui_close_btn');
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => this.scene.closeCurrentSystem());

    this.container.add(btn);
  }

  showTechInfo(id, tech, targetImage) {
    if (this.infoPopup) {
      this.infoPopup.destroy();
      this.infoPopup = null;
    }

    // ========== 新增逻辑：记录当前激活的科技并重绘连线 ==========
    this.activeTechId = id;
    this.drawConnections();
    // =========================================================

    this.infoPopup = this.scene.add.container(0, 0).setDepth(2000);

    const { width: screenW, height: screenH } = this.scene.scale;
    const blocker = this.scene.add.rectangle(screenW / 2, screenH / 2, screenW, screenH, 0x000000, 0.01)
      .setInteractive();

    blocker.on('pointerdown', () => {
      this.infoPopup.destroy();
      this.infoPopup = null;

      // ========== 新增逻辑：浮窗关闭时取消激活状态并恢复连线 ==========
      this.activeTechId = null;
      this.drawConnections();
      // ==============================================================
    });
    this.infoPopup.add(blocker);

    const popupWidth = 280;
    const padding = 16;
    const content = this.scene.add.container(0, 0);

    let currentY = padding;
    const textW = popupWidth - padding * 2;

    const textPad = { top: 5, bottom: 0, left: 0, right: 0 };
    const padHeightCorrection = textPad.top + textPad.bottom;

    // ===== 标题 =====
    const title = this.scene.add.text(popupWidth / 2, currentY, tech.name, {
      fontSize: '20px',
      color: '#ffffff',
      fontStyle: 'bold',
      align: 'center',
      padding: textPad
    }).setOrigin(0.5, 0);

    content.add(title);
    currentY += (title.height - padHeightCorrection) + 12;

    // ===== 功能 =====
    const infoLabel = this.scene.add.text(padding, currentY, "功能：", {
      fontSize: '14px', color: '#88aaff', fontStyle: 'bold', padding: textPad
    });
    const infoVal = this.scene.add.text(padding + infoLabel.width, currentY, tech.info || "暂无", {
      fontSize: '14px',
      color: '#dddddd',
      wordWrap: { width: textW - infoLabel.width },
      padding: textPad
    });

    content.add([infoLabel, infoVal]);
    currentY += (Math.max(infoLabel.height, infoVal.height) - padHeightCorrection) + 10;

    // ===== 消耗 =====
    const totalCost = this.getTechTotalCost(tech);
    const isAffordable = this.checkCanAfford(totalCost);
    const currentRes = this.saveData.resource || {};

    {
      const costLabel = this.scene.add.text(padding, currentY, "消耗：", {
        fontSize: '14px',
        color: '#88aaff',
        fontStyle: 'bold',
        padding: textPad
      });

      const costInfoApplied = this.getTechCostInfo(tech).applied;
      let costStrings = Object.entries(totalCost)
        .map(([key, val]) => `${get.translation(key) || key}: ${val}`)
        .join('\n'); // 竖着排：每行一种资源，起始列都对齐在“消耗：”右边
      if (Object.keys(totalCost).length === 0) costStrings = '无';
      if (costInfoApplied.length > 0) costStrings += `\n（成本修正：${costInfoApplied.map(a => a.label).join('、')}）`;

      // 已解锁的科技消耗颜色保持正常，不因资源不足变红
      const isUnlockedAlready = !!this.saveData.tech_tree?.unlocked?.[id];
      const costColor = (isUnlockedAlready || isAffordable) ? '#ffcc66' : '#ff8888';
      const costVal = this.scene.add.text(
        padding + costLabel.width,
        currentY,
        costStrings,
        {
          fontSize: '14px',
          color: costColor,
          wordWrap: { width: textW - costLabel.width },
          lineSpacing: 4,
          padding: textPad
        }
      );

      content.add([costLabel, costVal]);
      currentY += (Math.max(costLabel.height, costVal.height) - padHeightCorrection) + 10;
    }

    // ===== 前置条件 =====
    const reqLabel = this.scene.add.text(padding, currentY, "前置条件：", {
      fontSize: '14px', color: '#88aaff', fontStyle: 'bold', padding: textPad
    });
    content.add(reqLabel);

    let currentLineX = padding + reqLabel.width;
    let currentLineY = currentY;
    const lineHeight = 20;

    if (!tech.requires || tech.requires.length === 0) {
      const noneText = this.scene.add.text(currentLineX, currentLineY, "暂无", {
        fontSize: '14px', color: '#dddddd', padding: textPad
      });
      content.add(noneText);
      currentY += lineHeight + 10;
    } else {
      tech.requires.forEach((reqId, index) => {
        const reqName = TECH_TREE[reqId]?.name || reqId;
        const isUnlocked = this.saveData.tech_tree?.unlocked?.[reqId];
        const reqColor = isUnlocked ? '#dddddd' : '#ff5555';

        const reqText = this.scene.add.text(currentLineX, currentLineY, reqName, {
          fontSize: '14px',
          color: reqColor,
          padding: textPad
        });

        if (currentLineX + reqText.width > popupWidth - padding) {
          currentLineX = padding;
          currentLineY += lineHeight;
          reqText.setPosition(currentLineX, currentLineY);
        }

        content.add(reqText);
        currentLineX += reqText.width;

        if (index < tech.requires.length - 1) {
          const comma = this.scene.add.text(currentLineX, currentLineY, ", ", {
            fontSize: '14px',
            color: '#ffffff',
            padding: textPad
          });
          content.add(comma);
          currentLineX += comma.width;
        }
      });

      currentY = currentLineY + lineHeight + 10;
    }

    // ===== 按钮区域 =====
    const isUnlocked = this.saveData.tech_tree?.unlocked?.[id];
    const canUnlock = this.canResearch(tech);

    if (!isUnlocked && canUnlock) {
      currentY += 10;

      const BW = 130, BH = 38;
      const btnX = popupWidth / 2;
      const btnY = currentY + BH / 2;
      const researchingTurns = this.saveData.tech_tree?.researching?.[id];
      const researchingCount = this.getResearchingCount();
      const techSlot = this.getTechSlot();
      const isSlotFull = !researchingTurns && researchingCount >= techSlot;

      const btnGroup = this.scene.add.container(btnX, btnY);

      if (researchingTurns !== undefined) {
        // 研究中：普通图片 + 剩余回合（深色文字在橙黄底上更清晰）
        const btnBg = this.scene.add.image(0, 0, 'common_btn').setDisplaySize(BW, BH);
        const btnText = this.scene.add.text(0, 0, `剩余 ${researchingTurns} 回合`, {
          fontSize: '14px', color: '#3a1a00', fontStyle: 'bold',
          stroke: '#00000000', strokeThickness: 0,
        }).setOrigin(0.5);
        btnGroup.add([btnBg, btnText]);
      } else if (isSlotFull) {
        // 科技槽已满：普通图片 + 提示
        const btnBg = this.scene.add.image(0, 0, 'common_btn').setDisplaySize(BW, BH);
        const btnText = this.scene.add.text(0, 0, '科技槽上限', {
          fontSize: '14px', color: '#3a1a00', fontStyle: 'bold',
        }).setOrigin(0.5);
        btnGroup.add([btnBg, btnText]);
      } else if (isAffordable) {
        // 可解锁：蓝色图片按钮，可点击
        const btnBg = this.scene.add.image(0, 0, 'common_btn_blue').setDisplaySize(BW, BH);
        const btnText = this.scene.add.text(0, 0, '解 锁', {
          fontSize: '16px', color: '#ffffff', fontStyle: 'bold',
          stroke: '#000000', strokeThickness: 3,
        }).setOrigin(0.5);

        btnBg.setInteractive({ useHandCursor: true });
        btnBg.on('pointerover', () => btnBg.setAlpha(0.8));
        btnBg.on('pointerout', () => btnBg.setAlpha(1));
        btnBg.on('pointerdown', () => btnBg.setAlpha(0.6));
        btnBg.on('pointerup', () => { btnBg.setAlpha(1); this.startResearch(id, tech, targetImage); });

        btnGroup.add([btnBg, btnText]);
      } else {
        // 资源不足：普通图片 + 提示（深色文字）
        const btnBg = this.scene.add.image(0, 0, 'common_btn').setDisplaySize(BW, BH);
        const btnText = this.scene.add.text(0, 0, '资源不足', {
          fontSize: '14px', color: '#3a1a00', fontStyle: 'bold',
        }).setOrigin(0.5);
        btnGroup.add([btnBg, btnText]);
      }

      content.add(btnGroup);
      currentY += BH + 16;
    } else {
      currentY += 6;
    }

    // ===== 背景 =====
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x1a1a1a, 0.95);
    bg.lineStyle(2, 0x444444, 1);
    bg.fillRoundedRect(0, 0, popupWidth, currentY, 8);
    bg.strokeRoundedRect(0, 0, popupWidth, currentY, 8);

    const visualGroup = this.scene.add.container(0, 0);
    visualGroup.add(bg);
    visualGroup.add(content);
    this.infoPopup.add(visualGroup);

    // ===== 定位 =====
    const matrix = targetImage.getWorldTransformMatrix();
    const worldX = matrix.tx;
    const worldY = matrix.ty;

    let targetX = worldX + this.NODE_WIDTH / 2 + 10;
    let targetY = worldY - currentY / 2;

    if (targetX + popupWidth > screenW - 20) {
      targetX = worldX - this.NODE_WIDTH / 2 - popupWidth - 10;
    }

    targetY = Phaser.Math.Clamp(targetY, 20, screenH - currentY - 20);
    targetX = Phaser.Math.Clamp(targetX, 20, screenW - popupWidth - 20);

    visualGroup.setPosition(targetX, targetY);

    // ===== 动画 =====
    visualGroup.setScale(0.9);
    visualGroup.setAlpha(0);

    this.scene.tweens.add({
      targets: visualGroup,
      scale: 1,
      alpha: 1,
      duration: 150,
      ease: 'Back.easeOut'
    });
  }



  onTechClick(id, tech, containerNode) {
    console.log('查看科技详情:', id);
    // 传入当前节点对象，用于计算位置
    this.showTechInfo(id, tech, containerNode);
  }

  startResearch(id, tech, targetImage) {
    const totalCost = this.getTechTotalCost(tech);

    // 再次做一下安全校验，防止异常调用
    if (!this.checkCanAfford(totalCost)) return;

    // 科技槽检查：正在研究的数量不能超过科技槽上限（见 getTechSlot）
    if (this.getResearchingCount() >= this.getTechSlot()) return;

    const turnsNeeded = this.getTechResearchRounds(tech);

    // 研究科技消耗 1 个民生行动条目（civil slot）：
    // addAction 负责检查上限并写入 actionList.civil 作为本回合记录，
    // 只有添加成功（onSuccess）才扣除资源并写入 tech_tree.researching 参与结算。
    game.addAction('civil', 'research_tech_' + id, {
      techId: id,
      name: tech.name,
      round: turnsNeeded,
    }, {
      onSuccess: () => {
        // 确认占用民生条目后，扣除资源并启动研发倒计时
        if (!this.saveData.resource) this.saveData.resource = {};
        for (const [key, val] of Object.entries(totalCost)) {
          this.saveData.resource[key] = (this.saveData.resource[key] || 0) - val;
        }
        // 扣资源后立即刷新顶部资源栏
        this.scene.topInfoBar?.refresh();

        if (!this.saveData.tech_tree.researching) {
          this.saveData.tech_tree.researching = {};
        }
        this.saveData.tech_tree.researching[id] = turnsNeeded;

        this.refreshTechNodeStyle(id);
        this.refreshSlotText();

        saveSystem.save().then(() => {
          this.showTechInfo(id, tech, targetImage);
        });
      },
      onFail: (info) => {
        if (info.reason === 'limit') {
          game.showTips(this.scene, '民生行动数量超过上限');
        }
      },
    });
  }

  destroy() {
    if (this.infoPopup) this.infoPopup.destroy();
    if (this.container) {
      this.container.destroy();
      this.container = null;
    }
  }
}