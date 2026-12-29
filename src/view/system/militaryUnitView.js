/**
 * 兵力/图鉴查看界面
 */
import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { saveSystem } from '../../system/saveSystem.js';
import { MILITARY } from '../../data/military.js';
import { MILITARY_UNIT, getFinalStat, ADVANCED_STAT } from '../../data/military_unit.js';
import { MILITARY_SKILL } from '../../data/military_skill.js';
import { MILITARY_TRANSLATE } from '../../data/military_translate.js';
import { MILITARY_TERM } from '../../data/military_term.js';
import { MILITARY_BUFF } from '../../data/military_buff.js';
import { get } from '../../system/i18n.js';
import { game, TOP_BAR_H } from '../../system/function.js';
import { TECH_TREE } from '../../data/tech_tree.js';
import { applyRaceCostModsDetailed, applyRaceUpgradeMods } from '../../data/race.js';
import { ITEM, ITEM_ORDER } from '../../data/item.js';
import { ERA } from '../../data/era.js';

export class MilitaryUnitViewer {
  constructor(scene, saveData, name) {
    this.scene = scene;
    this.saveData = saveData;
    this.mainContainer = null;
    this.tooltip = null;
    this.title = name;

    // 兵组在详情页【培养】里升级后，兵力表的卡片（名字旁的等级）要跟着刷新
    this._showingArmy = false;
    this._onSoldierUpgraded = () => { if (this._showingArmy && this.mainContainer) this.showMyArmy(); };
    this.scene.events.on('soldier_upgraded', this._onSoldierUpgraded);

    // 配置参数
    this.config = {
      cardWidth: 150,
      cardHeight: 200,
      spacing: 20,
      sideMargin: 80,
      topMargin: 120 + TOP_BAR_H
    };

    this.create();
  }

  create() {
    const { width, height } = this.scene.scale;

    // 1. 主容器
    this.mainContainer = this.scene.add.container(0, 0).setDepth(1100);

    // 背景
    const bg = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x1a1a1a, 0.98);
    bg.setInteractive(); // 阻挡穿透
    this.mainContainer.add(bg);

    // 标题
    this.titleText = this.scene.add.text(width / 2, 40 + TOP_BAR_H, this.title, {
      fontSize: '32px',
      color: '#ffffff',
      fontStyle: 'bold',
      padding: { top: 5 },
    }).setOrigin(0.5);

    this.mainContainer.add(this.titleText);


    // 关闭按钮
    this.createCloseButton();

    // 2. 创建"图鉴"和"当前军队"按钮
    this.createGlossaryButton();

    // 初始化内容容器
    this.contentContainer = this.scene.add.container(0, 0);
    this.mainContainer.add(this.contentContainer);

    // 默认显示当前军队
    this.showMyArmy();
  }

  createCloseButton() {
    const { width } = this.scene.scale;
    const closeBtn = this.scene.add.text(width - 50, 40 + TOP_BAR_H, '退出', {
      fontSize: '20px', backgroundColor: '#cc0000', padding: { x: 10, y: 5 }
    })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.destroy();
      });

    this.mainContainer.add(closeBtn);
  }

  createGlossaryButton() {
    // 当前军队按钮
    const myArmyBtn = this.scene.add.text(100, 80 + TOP_BAR_H, '兵力表', {
      fontSize: '20px',
      color: '#ffffff',
      backgroundColor: '#229944',
      padding: { x: 15, y: 8 }
    })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    myArmyBtn.on('pointerover', () => myArmyBtn.setScale(1.05));
    myArmyBtn.on('pointerout', () => myArmyBtn.setScale(1));
    myArmyBtn.on('pointerdown', () => {
      this.titleText.setText('兵力表');
      this.showMyArmy();
    });

    // 兵种图鉴按钮
    const glossaryBtn = this.scene.add.text(250, 80 + TOP_BAR_H, '兵种图鉴', {
      fontSize: '20px',
      color: '#ffffff',
      backgroundColor: '#3366cc',
      padding: { x: 15, y: 8 }
    })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    glossaryBtn.on('pointerover', () => glossaryBtn.setScale(1.05));
    glossaryBtn.on('pointerout', () => glossaryBtn.setScale(1));
    glossaryBtn.on('pointerdown', () => {
      this.titleText.setText('兵种图鉴');
      this.showGlossary();
    });

    this.mainContainer.add([myArmyBtn, glossaryBtn]);
  }

  /**
   * 展示当前拥有的军队
   */
  showMyArmy() {
    this._showingArmy = true;
    this.contentContainer.removeAll(true);

    const { width } = this.scene.scale;
    const { cardWidth, cardHeight, spacing, sideMargin, topMargin } = this.config;

    // 正在训练中的兵组（saveData.military_training，回合结算时倒计时 -1，归零后才真正加入 saveData.military）：
    // 也显示在兵力表里，排在已有兵组后面；卡片半透明、等级处显示"剩余X回合"、不能点开详情
    const trainingList = Object.entries(this.saveData?.military_training ?? {})
      .filter(([, t]) => t?.unitKey && MILITARY_UNIT[t.unitKey]);

    // 从 saveData.military 获取士兵数据
    if (!this.saveData || (!this.saveData.military && trainingList.length === 0)) {
      const noDataText = this.scene.add.text(width / 2, topMargin + 100, '暂无军队数据', {
        fontSize: '24px',
        color: '#999999'
      }).setOrigin(0.5);
      this.contentContainer.add(noDataText);
      return;
    }

    // 阵亡的兵组（被野蛮人击败）：只有 GM 能看到，普通玩家的兵力表里直接隐藏
    const soldiers = Object.entries(this.saveData.military ?? {})
      .filter(([, s]) => this.saveData.gm === true || !s?.dead);

    if (soldiers.length === 0 && trainingList.length === 0) {
      const noDataText = this.scene.add.text(width / 2, topMargin + 100, '当前没有士兵', {
        fontSize: '24px',
        color: '#999999'
      }).setOrigin(0.5);
      this.contentContainer.add(noDataText);
      return;
    }

    // 计算网格布局
    const availableWidth = width - sideMargin * 2;
    let cols = Math.floor((availableWidth + spacing) / (cardWidth + spacing));
    if (cols < 1) cols = 1;

    // 计算居中起始X
    const totalRowWidth = cols * cardWidth + (cols - 1) * spacing;
    const startX = sideMargin + (availableWidth - totalRowWidth) / 2 + cardWidth / 2;
    const startY = topMargin + cardHeight / 2;

    soldiers.forEach(([id, soldier], index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);

      const x = startX + col * (cardWidth + spacing);
      const y = startY + row * (cardHeight + spacing);

      // 从 MILITARY_UNIT 获取完整的兵种数据
      const unitKey = soldier.name;
      const unitData = MILITARY_UNIT[unitKey];

      if (unitData) {
        // 合并士兵数据和基础兵种数据
        const displayData = {
          name: MILITARY_UNIT[unitKey].name,
          type: MILITARY_UNIT[unitKey].type,
          id: id,
          image: MILITARY_UNIT[unitKey].image,
          current_stats: soldier.stats,
          current_equipments: soldier.equipments,
          current_ability: soldier.ability,
          current_learned_skills: soldier.learnedSkills ?? {}, // 已学习技能池（含未携带的），供详情页展示
          level: soldier.level ?? 1,   // 士兵等级，默认1
          fromArmy: true,              // 区分兵力表和图鉴
        };
        // 阵亡的兵组（被野蛮人击败）：和训练中的一样半透明、不能点开，等级处显示"阵亡"
        this.createSoldierCard(unitKey, displayData, x, y, id, soldier.dead ? { dead: true } : {});
      }
    });

    // 训练中的兵组：接在已有兵组后面继续排
    trainingList.forEach(([trainKey, t], i) => {
      const index = soldiers.length + i;
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = startX + col * (cardWidth + spacing);
      const y = startY + row * (cardHeight + spacing);
      const tmpl = MILITARY_UNIT[t.unitKey];
      const displayData = {
        name: tmpl.name,
        type: tmpl.type,
        id: trainKey,
        image: tmpl.image,
      };
      this.createSoldierCard(t.unitKey, displayData, x, y, trainKey, { trainingRound: Math.max(1, t.round ?? 1) });
    });
  }

  /**
   * 展示图鉴网格
   */
  showGlossary() {
    this._showingArmy = false;
    this.contentContainer.removeAll(true);

    const { width } = this.scene.scale;
    const { cardWidth, cardHeight, spacing, sideMargin, topMargin } = this.config;

    // canCreate === false 的兵种（例如骷髅，只由技能在战斗中途召唤）不参与正常的
    // 兵种训练/征募，也不应该出现在兵组图鉴里，这里先过滤掉。
    // 种族专属兵种（MILITARY_UNIT 里写了 special({ race }) 的，如三种斥候）：
    // GM（saveData.gm === true）全部显示；普通玩家只看到本种族可用的。
    const isGm = this.saveData?.gm === true;
    const race = this.saveData?.race;
    const units = Object.entries(MILITARY_UNIT)
      .filter(([, unit]) => unit.canCreate !== false)
      .filter(([, unit]) => isGm || typeof unit.special !== 'function' || !!unit.special({ race }));

    // 计算网格布局
    const availableWidth = width - sideMargin * 2;
    // 计算一行能放几个
    let cols = Math.floor((availableWidth + spacing) / (cardWidth + spacing));
    if (cols < 1) cols = 1;

    // 计算居中起始X
    const totalRowWidth = cols * cardWidth + (cols - 1) * spacing;
    const startX = sideMargin + (availableWidth - totalRowWidth) / 2 + cardWidth / 2;
    const startY = topMargin + cardHeight / 2;

    units.forEach(([key, unit], index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);

      const x = startX + col * (cardWidth + spacing);
      const y = startY + row * (cardHeight + spacing);

      this.createUnitCard(key, unit, x, y);
    });
  }

  /**
   * 创建当前士兵卡片
   */
  createSoldierCard(key, soldier, x, y, id, opts = {}) {
    const { cardWidth, cardHeight } = this.config;
    // 训练中的兵组（见 showMyArmy）：等级处改成"剩余X回合"，整张卡半透明，不能点开详情
    const training = opts.trainingRound != null;
    const dead = !!opts.dead;
    const locked = training || dead; // 训练中 / 阵亡：半透明，不能点开详情
    const container = this.scene.add.container(x, y);

    // 1. 卡片背景与边框
    const bg = this.scene.add.rectangle(0, 0, cardWidth, cardHeight, 0x2a4a2a); // 绿色
    const border = this.scene.add.rectangle(0, 0, cardWidth, cardHeight).setStrokeStyle(2, 0x88aa88);

    // 2. ID 标签，暂时不显示但是留着
    // const idText = this.scene.add.text(-cardWidth / 2 + 5, -cardHeight / 2 + 5, id.toUpperCase(), {
    //   fontSize: '12px',
    //   color: '#ffff00',
    //   backgroundColor: '#000000',
    //   padding: { x: 4, y: 2 }
    // }).setOrigin(0);

    // 3. 名字区域
    const nameBgHeight = cardHeight * 0.15;
    const nameY = (cardHeight / 2) - (nameBgHeight / 2);
    const nameBg = this.scene.add.rectangle(0, nameY, cardWidth, nameBgHeight, 0x000000, 0.8);

    let displayName = soldier.name;
    try { displayName = get.militaryTranslation(soldier.name) || soldier.name; } catch (e) { }

    const nameText = this.scene.add.text(0, nameY, displayName, {
      fontSize: '16px',
      color: '#ffffff',
      fontStyle: 'bold',
      padding: { top: 4 },
    }).setOrigin(0.5);

    // 名字右边显示当前等级（Lv.X，金色小字）；名字 + 等级作为一组整体居中
    const lvText = this.scene.add.text(0, nameY, training ? `剩余${opts.trainingRound}回合` : dead ? '阵亡' : `Lv.${soldier.level ?? 1}`, {
      fontSize: '13px',
      color: dead ? '#ff6b6b' : '#ffd700',
      fontStyle: 'bold',
      padding: { top: 4 },
    }).setOrigin(0, 0.5);
    const nameGap = 6;
    const groupW = nameText.width + nameGap + lvText.width;
    nameText.setX(-groupW / 2 + nameText.width / 2);
    lvText.setX(-groupW / 2 + nameText.width + nameGap);

    // 4. 图片区域
    const imageAreaHeight = cardHeight - nameBgHeight;
    const imageCenterY = -nameBgHeight / 2;

    let imageObj;
    if (soldier.image && soldier.image !== "") {
      // 兵组大图缩小到卡片里：走 mip 纹理去锯齿（见 function.js addFittedImage）
      imageObj = game.addFittedImage(this.scene, 0, imageCenterY, `soldier_${key}`, cardWidth - 10, imageAreaHeight - 10)
        ?? this.scene.add.text(0, imageCenterY, 'NO IMAGE', { fontSize: '12px', color: '#666' }).setOrigin(0.5);
    } else {
      imageObj = this.scene.add.text(0, imageCenterY, 'NO IMAGE', {
        fontSize: '12px', color: '#666'
      }).setOrigin(0.5);
    }

    container.add([bg, border, imageObj, nameBg, nameText, lvText]);

    // 训练中的兵组：整张卡半透明；鼠标悬浮效果和普通兵组一样，但不能点开详情（普通光标）
    if (locked) container.setAlpha(0.55);

    // 5. 交互：点击打开详情页
    bg.setInteractive({ useHandCursor: !locked });

    bg.on('pointerover', () => {
      border.setStrokeStyle(2, 0xffff00);
      container.setScale(1.02);
    });
    bg.on('pointerout', () => {
      border.setStrokeStyle(2, 0x88aa88);
      container.setScale(1);
    });
    bg.on('pointerdown', () => {
      if (locked) return;
      UnitDetailPage.openWithLoader(this.scene, this.saveData, key, soldier);
    });

    this.contentContainer.add(container);
  }

  /**
   * 创建单个士兵卡片 - 用于图鉴
   */
  createUnitCard(key, unit, x, y) {
    const { cardWidth, cardHeight } = this.config;
    const container = this.scene.add.container(x, y);

    // 1. 卡片背景与边框
    const bg = this.scene.add.rectangle(0, 0, cardWidth, cardHeight, 0x333333);
    const border = this.scene.add.rectangle(0, 0, cardWidth, cardHeight).setStrokeStyle(2, 0x888888);

    // 2. 名字区域
    const nameBgHeight = cardHeight * 0.15;
    const nameY = (cardHeight / 2) - (nameBgHeight / 2);
    const nameBg = this.scene.add.rectangle(0, nameY, cardWidth, nameBgHeight, 0x000000, 0.8);

    let displayName = unit.name;
    try { displayName = get.militaryTranslation(unit.name) || unit.name; } catch (e) { }

    const nameText = this.scene.add.text(0, nameY, displayName, {
      fontSize: '16px',
      color: '#ffffff',
      fontStyle: 'bold',
      padding: { top: 4 },
    }).setOrigin(0.5);

    // 3. 图片区域
    const imageAreaHeight = cardHeight - nameBgHeight;
    const imageCenterY = -nameBgHeight / 2;

    let imageObj;
    if (unit.image && unit.image !== "") {
      // 兵组大图缩小到卡片里：走 mip 纹理去锯齿（见 function.js addFittedImage）
      imageObj = game.addFittedImage(this.scene, 0, imageCenterY, `soldier_${key}`, cardWidth - 10, imageAreaHeight - 10)
        ?? this.scene.add.text(0, imageCenterY, 'NO IMAGE', { fontSize: '12px', color: '#666' }).setOrigin(0.5);
    } else {
      imageObj = this.scene.add.text(0, imageCenterY, 'NO IMAGE', {
        fontSize: '12px', color: '#666'
      }).setOrigin(0.5);
    }

    container.add([bg, border, imageObj, nameBg, nameText]);

    // 4. 交互：点击打开详情页
    bg.setInteractive({ useHandCursor: true });

    bg.on('pointerover', () => {
      border.setStrokeStyle(2, 0xffff00);
      container.setScale(1.02);
    });
    bg.on('pointerout', () => {
      border.setStrokeStyle(2, 0x888888);
      container.setScale(1);
    });
    bg.on('pointerdown', () => {
      UnitDetailPage.openWithLoader(this.scene, this.saveData, key, unit);
    });

    this.contentContainer.add(container);
  }

  /**
   * 生成并显示 Tooltip
   */
  showTooltip(unit, cardX, cardY) {
    if (this.tooltip) this.hideTooltip();

    // 解析数据内容
    const contentLines = this.getTooltipContent(unit);
    const textStyle = { fontSize: '14px', color: '#ffffff', lineSpacing: 5 };

    // 预计算尺寸
    const tempText = this.scene.add.text(0, 0, contentLines, textStyle);
    const txtWidth = tempText.width;
    const txtHeight = tempText.height;
    tempText.destroy();

    const padding = 12;
    const boxWidth = txtWidth + padding * 2;
    const boxHeight = txtHeight + padding * 2;

    const { width, height } = this.scene.scale;

    // 位置逻辑：优先显示在右侧，不够则左侧
    let tipX = cardX + this.config.cardWidth / 2 + 10;
    let tipY = cardY - this.config.cardHeight / 2; // 对齐卡片顶部

    if (tipX + boxWidth > width) {
      tipX = cardX - this.config.cardWidth / 2 - boxWidth - 10;
    }
    // 防止底部溢出
    if (tipY + boxHeight > height) {
      tipY = height - boxHeight - 10;
    }
    // 防止顶部溢出
    if (tipY < 10) tipY = 10;

    this.tooltip = this.scene.add.container(tipX, tipY).setDepth(2000);

    const bg = this.scene.add.rectangle(0, 0, boxWidth, boxHeight, 0x000000, 0.9).setOrigin(0);
    const border = this.scene.add.rectangle(0, 0, boxWidth, boxHeight).setStrokeStyle(1, 0xaaaaaa).setOrigin(0);
    const text = this.scene.add.text(padding, padding, contentLines, textStyle);

    this.tooltip.add([bg, border, text]);
  }

  hideTooltip() {
    if (this.tooltip) {
      this.tooltip.destroy();
      this.tooltip = null;
    }
  }

  /**
   * 递归解析 Unit 数据，处理翻译和布尔值逻辑
   */
  getTooltipContent(obj, indent = 0) {
    let lines = [];
    const spacer = ' '.repeat(indent * 2);

    for (const [key, value] of Object.entries(obj)) {
      // 1. 忽略不需要展示的基础字段
      if (indent === 0 && ['name', 'image', 'id'].includes(key)) continue;

      // 2. 翻译 Key
      let displayKey = key;
      try {
        displayKey = get.militaryTranslation(key) || key;
      } catch (e) { }

      // 3. 处理不同类型的值
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        // 如果是对象（例如 basic_stats），且不为空，则显示标题并递归
        if (Object.keys(value).length > 0) {
          lines.push(`${spacer}${displayKey}：`);
          lines.push(...this.getTooltipContent(value, indent + 1));
        }
      } else if (typeof value === 'boolean') {
        // 布尔值处理
        if (value === true) {
          lines.push(`${spacer}• ${displayKey}`);
        }
      } else {
        // 普通值 (数字/字符串) 处理
        let displayValue = value;
        if (typeof value === 'string') {
          try {
            displayValue = get.militaryTranslation(value) || value;
          } catch (e) { }
        }

        lines.push(`${spacer}${displayKey}: ${displayValue}`);
      }
    }
    return lines;
  }

  destroy() {
    this.scene.events.off('soldier_upgraded', this._onSoldierUpgraded);
    if (this.mainContainer) this.mainContainer.destroy();
    this.mainContainer = null;
    if (this.tooltip) this.tooltip.destroy();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// MilitarySkillViewer — 技能图鉴：展示所有主动技能。
// 显示方式和 MilitaryUnitViewer 保持一致：同样的标题/退出按钮样式、同样的卡片网格布局
// （cardWidth/cardHeight/spacing/margin 完全复用同一份 config），卡片本身也是
// "背景+边框+底部名字条+图片区"的同一套视觉语言，悬浮同样是描边变黄+放大。
// 差异只在于：技能图标没有像兵组图片那样预先加载成 Phaser 纹理，所以用 DOM <img>
// 展示（做法和战斗界面 battleSystem.js、UnitDetailPage._buildSkillGrid 里的技能图标一致）；
// 悬浮卡片时额外弹出一个描述浮窗，方便"查看"技能效果。
// ─────────────────────────────────────────────────────────────────────────────

export class MilitarySkillViewer {
  constructor(scene, saveData, name) {
    this.scene = scene;
    this.saveData = saveData;
    this.mainContainer = null;
    this.tooltip = null;
    this.title = name;

    // 配置参数（和 MilitaryUnitViewer 保持一致的卡片尺寸/间距，视觉上是同一套列表）
    this.config = {
      cardWidth: 150,
      cardHeight: 200,
      spacing: 20,
      sideMargin: 80,
      topMargin: 120 + TOP_BAR_H,
      bottomMargin: 40,
      scrollBarWidth: 10,
    };

    // 滚动状态（技能数量超出一屏时用，见 showSkillList/_createScrollBar/onMouseWheel）
    this.maxScroll = 0;
    this.currentScrollY = 0;

    this.create();
  }

  create() {
    const { width, height } = this.scene.scale;

    // 1. 主容器
    this.mainContainer = this.scene.add.container(0, 0).setDepth(1100);

    // 背景
    const bg = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x1a1a1a, 0.98);
    bg.setInteractive(); // 阻挡穿透
    this.mainContainer.add(bg);

    // 标题
    this.titleText = this.scene.add.text(width / 2, 40 + TOP_BAR_H, this.title, {
      fontSize: '32px',
      color: '#ffffff',
      fontStyle: 'bold',
      padding: { top: 5 },
    }).setOrigin(0.5);
    this.mainContainer.add(this.titleText);

    // 关闭按钮
    this.createCloseButton();

    // 内容容器
    this.contentContainer = this.scene.add.container(0, 0);
    this.mainContainer.add(this.contentContainer);

    // 直接展示全部主动技能（不像兵力表/图鉴那样需要切换 Tab——只有一类内容）
    this.showSkillList();

    // 注册全局滚轮事件（技能数量超出一屏时支持上下滚动，和 MilitarySystem 的做法一致）
    this.scene.input.on('wheel', this.onMouseWheel, this);
  }

  createCloseButton() {
    const { width } = this.scene.scale;
    const closeBtn = this.scene.add.text(width - 50, 40 + TOP_BAR_H, '退出', {
      fontSize: '20px', backgroundColor: '#cc0000', padding: { x: 10, y: 5 }
    })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.destroy();
      });

    this.mainContainer.add(closeBtn);
  }

  /**
   * 展示所有"主动技能"。判定逻辑和 UnitDetailPage._getSkillsByType('initiative') /
   * battleSystem.js 里挑选技能的逻辑保持一致：type 为 'initiative'，或者没有标注
   * type 字段的技能（默认视为主动技能）。
   * 技能数量超出一屏高度时支持上下滚动（遮罩 + 滚轮 + 可拖拽滚动条），做法和
   * military_ui.js 里 MilitarySystem.createScrollableContent 完全一致。
   */
  showSkillList() {
    this.contentContainer.removeAll(true);
    this._destroyScrollBar();
    if (this._maskShape) { this._maskShape.destroy(); this._maskShape = null; }
    // 技能图标是 DOM 元素，Phaser 的遮罩/setMask 对 DOM 元素完全无效（遮罩只裁剪
    // WebGL/Canvas 渲染的内容，DOM 元素是浏览器原生节点、叠在 canvas 上层，不受
    // Phaser 渲染管线控制），所以滚动时图标会"穿透"遮罩、飘在标题栏之类的区域上。
    // 这里改成手动裁剪：记录每张图标自身（不是整张卡片）的可视范围，滚动时用
    // _updateIconClipping 根据是否落在遮罩范围内手动显隐/裁剪，模拟出裁剪效果，
    // 具体做法见 _updateIconClipping 的注释。
    this._skillIconDoms = [];

    const { width, height } = this.scene.scale;
    const { cardWidth, cardHeight, spacing, sideMargin, topMargin, bottomMargin } = this.config;

    const skills = Object.entries(MILITARY_SKILL).filter(
      ([, skill]) => (skill.type ?? 'initiative') === 'initiative'
    );

    if (skills.length === 0) {
      const noDataText = this.scene.add.text(width / 2, topMargin + 100, '暂无主动技能', {
        fontSize: '24px', color: '#999999'
      }).setOrigin(0.5);
      this.contentContainer.add(noDataText);
      this.maxScroll = 0;
      return;
    }

    // 计算网格布局（和 MilitaryUnitViewer.showGlossary 完全一样的算法）
    const availableWidth = width - sideMargin * 2;
    let cols = Math.floor((availableWidth + spacing) / (cardWidth + spacing));
    if (cols < 1) cols = 1;

    const totalRowWidth = cols * cardWidth + (cols - 1) * spacing;
    const startX = sideMargin + (availableWidth - totalRowWidth) / 2 + cardWidth / 2;
    const startY = topMargin + cardHeight / 2;

    let lastY = startY;
    skills.forEach(([key, skill], index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);

      const x = startX + col * (cardWidth + spacing);
      const y = startY + row * (cardHeight + spacing);

      this.createSkillCard(key, skill, x, y);
      lastY = y + cardHeight / 2;
    });

    // ── 滚动支持：内容超出一屏高度时，遮罩只显示 topMargin 以下区域，
    //    并根据内容总高度算出最大可滚动距离，配合滚轮/滚动条使用 ──
    this.contentHeight = lastY + bottomMargin;
    this.viewportHeight = height;
    this.maxScroll = Math.max(0, this.contentHeight - this.viewportHeight);
    this.currentScrollY = 0;
    this.contentContainer.setY(0);

    const maskShape = this.scene.make.graphics();
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(0, topMargin - 10, width, height - topMargin + 10);
    this.contentContainer.setMask(maskShape.createGeometryMask());
    this._maskShape = maskShape;

    if (this.maxScroll > 0) {
      this._createScrollBar();
    }

    // 初始状态（scrollY=0）也要跑一次，处理卡片本来就有一部分超出可视区域的情况
    this._updateIconClipping();
  }

  /**
   * 手动裁剪技能图标（DOM 元素不受 Phaser 遮罩影响，见 showSkillList 里的说明）。
   *
   * 完全滚出可视范围的图标用 dom.setVisible(false) 整体隐藏——这里必须用 Phaser
   * GameObject 自己的 setVisible，而不是直接改 dom.node.style.display：Phaser 每帧
   * 渲染 DOM 元素时都会用 GameObject.visible 重新同步一次 style.display，直接改
   * style.display 下一帧就会被覆盖回来（实测验证过，和之前透明度那个坑同一个原因）。
   *
   * 但 setVisible 只能整体显隐一整张图标，没法只裁掉超出遮罩的那一部分像素——当某张
   * 图标刚好卡在遮罩边缘、只有一半在可视范围内时，如果只做整体显隐，那张图标会整个
   * 显示出来，超出遮罩的那部分就会"糊"到标题栏之类的区域上，看起来像遮罩完全没生效。
   * 所以边缘位置的图标额外用 clip-path 精确裁掉超出部分——Phaser 每帧只会同步
   * display/opacity/zIndex/pointerEvents/transform 等属性，不会碰 clip-path，可以放心
   * 手动控制，不会被覆盖。
   */
  _updateIconClipping() {
    if (!this._skillIconDoms || this._skillIconDoms.length === 0) return;

    const { topMargin } = this.config;
    const { height } = this.scene.scale;
    const maskTop = topMargin - 10;   // 和 showSkillList 里遮罩矩形的起始 y 保持一致
    const maskBottom = height;
    const offset = this.currentScrollY;

    this._skillIconDoms.forEach(({ dom, el, top, bottom, state }) => {
      if (state?.failed) return; // 素材加载失败的图标一直保持隐藏，不参与裁剪逻辑

      const screenTop = top - offset;
      const screenBottom = bottom - offset;
      const fullyOutside = screenBottom <= maskTop || screenTop >= maskBottom;

      if (fullyOutside) {
        dom.setVisible(false);
        return;
      }

      dom.setVisible(true);
      const clipTop = Math.max(0, maskTop - screenTop);
      const clipBottom = Math.max(0, screenBottom - maskBottom);
      el.style.clipPath = (clipTop > 0 || clipBottom > 0)
        ? `inset(${clipTop}px 0px ${clipBottom}px 0px)`
        : '';
    });
  }

  /**
   * 创建右侧可拖拽滚动条（轨道+滑块），和 MilitarySystem.createScrollBar 做法一致。
   */
  _createScrollBar() {
    const { width, height } = this.scene.scale;
    const { topMargin, bottomMargin, scrollBarWidth } = this.config;

    const trackHeight = height - topMargin - bottomMargin;
    const trackX = width - 20;
    const trackY = topMargin;

    this.scrollTrack = this.scene.add.rectangle(trackX, trackY + trackHeight / 2, scrollBarWidth, trackHeight, 0x000000, 0.3);
    this.mainContainer.add(this.scrollTrack);

    let thumbHeight = (this.viewportHeight / this.contentHeight) * trackHeight;
    thumbHeight = Math.max(thumbHeight, 50);

    this.scrollThumbHeight = thumbHeight;
    this.scrollTrackHeight = trackHeight;
    this.scrollTrackY = trackY;

    this.scrollThumb = this.scene.add.rectangle(trackX, trackY + thumbHeight / 2, scrollBarWidth, thumbHeight, 0x888888, 1);
    this.scrollThumb.setInteractive({ useHandCursor: true, draggable: true });
    this.mainContainer.add(this.scrollThumb);

    this.scene.input.setDraggable(this.scrollThumb);
    this.scrollThumb.on('drag', (pointer, dragX, dragY) => {
      const minY = this.scrollTrackY + this.scrollThumbHeight / 2;
      const maxY = this.scrollTrackY + this.scrollTrackHeight - this.scrollThumbHeight / 2;
      const clampedY = Phaser.Math.Clamp(dragY, minY, maxY);

      this.scrollThumb.y = clampedY;

      const scrollRatio = (clampedY - minY) / (maxY - minY);
      this.currentScrollY = scrollRatio * this.maxScroll;
      this.contentContainer.y = -this.currentScrollY;
      this._updateIconClipping();
    });
  }

  _destroyScrollBar() {
    if (this.scrollTrack) { this.scrollTrack.destroy(); this.scrollTrack = null; }
    if (this.scrollThumb) { this.scrollThumb.destroy(); this.scrollThumb = null; }
    this.scrollThumbHeight = null;
    this.scrollTrackHeight = null;
    this.scrollTrackY = null;
  }

  onMouseWheel(pointer, gameObjects, deltaX, deltaY, deltaZ) {
    if (!this.maxScroll || this.maxScroll <= 0) return;
    const scrollSpeed = 0.5;
    this.currentScrollY += deltaY * scrollSpeed;
    this.currentScrollY = Phaser.Math.Clamp(this.currentScrollY, 0, this.maxScroll);
    this.contentContainer.y = -this.currentScrollY;
    this._updateIconClipping();

    if (this.scrollThumb) {
      const minY = this.scrollTrackY + this.scrollThumbHeight / 2;
      const maxY = this.scrollTrackY + this.scrollTrackHeight - this.scrollThumbHeight / 2;
      const ratio = this.currentScrollY / this.maxScroll;
      this.scrollThumb.y = minY + (maxY - minY) * ratio;
    }
  }

  /**
   * 创建单个技能卡片——布局/配色和 MilitaryUnitViewer.createUnitCard（兵种图鉴）保持一致：
   * 卡片底色+边框、底部名字条、上方图片区域；悬浮描边变黄+放大，并弹出技能描述浮窗。
   */
  createSkillCard(key, skill, x, y) {
    const { cardWidth, cardHeight } = this.config;
    const container = this.scene.add.container(x, y);

    // 1. 卡片背景与边框
    const bg = this.scene.add.rectangle(0, 0, cardWidth, cardHeight, 0x333333);
    const border = this.scene.add.rectangle(0, 0, cardWidth, cardHeight).setStrokeStyle(2, 0x888888);

    // 2. 名字区域
    const nameBgHeight = cardHeight * 0.15;
    const nameY = (cardHeight / 2) - (nameBgHeight / 2);
    const nameBg = this.scene.add.rectangle(0, nameY, cardWidth, nameBgHeight, 0x000000, 0.8);

    let displayName = skill.name ?? key;
    try { displayName = get.militaryTranslation(skill.name) || skill.name; } catch (e) { }

    const nameText = this.scene.add.text(0, nameY, displayName, {
      fontSize: '16px',
      color: '#ffffff',
      fontStyle: 'bold',
      padding: { top: 4 },
    }).setOrigin(0.5);

    // 3. 图片区域——技能图标不像兵组图片那样预先加载成 Phaser 纹理，改用 DOM <img>
    // 直接读取 assets/military/skill/{key}.png（和战斗界面里的技能图标同一份素材）。
    // 图标故意用 pointer-events:auto 让它自己接管鼠标事件，而不是 pointer-events:none
    // 指望"穿透"给下层 canvas——实测 DOM 元素本来就渲染在 canvas 上层，鼠标放上去
    // 下层 Phaser 对象完全收不到事件（不会高亮、光标也不会变），所以让图标自己可交互，
    // 用自己的 cursor:pointer 保证光标正确，再把 mouseenter/mouseleave 转发成 bg 上
    // 已经注册好的 pointerover/pointerout，让悬浮在图标像素上和悬浮在卡片其它区域表现一致。
    const imageAreaHeight = cardHeight - nameBgHeight;
    const imageCenterY = -nameBgHeight / 2;
    const imgSize = Math.min(cardWidth, imageAreaHeight) - 16;

    const noImgText = this.scene.add.text(0, imageCenterY, 'NO IMAGE', {
      fontSize: '12px', color: '#666'
    }).setOrigin(0.5).setVisible(false);

    const iconEl = document.createElement('img');
    iconEl.src = `assets/military/skill/${key}.png`;
    iconEl.style.cssText = `width:${imgSize}px;height:${imgSize}px;object-fit:contain;display:block;pointer-events:auto;cursor:pointer;`;
    const iconDom = this.scene.add.dom(0, imageCenterY, iconEl).setDepth(1101);
    // 图标状态：素材加载失败时要一直隐藏，不能被 _updateIconClipping 按滚动位置重新显示出来
    const iconState = { failed: false };
    iconEl.onerror = () => {
      iconState.failed = true;
      noImgText.setVisible(true);
      // 隐藏失败的图标要用 GameObject 的 setVisible，不能直接改 iconEl.style.display——
      // Phaser 每帧都会把 DOM 元素的 display 从 GameObject.visible 重新同步回来，直接
      // 改 style.display 下一帧就被覆盖失效了（和之前透明度那个坑同一个原因）
      iconDom.setVisible(false);
    };

    // 登记进裁剪列表：top/bottom 用图标本身（不是整张卡片）在 contentContainer 局部
    // 坐标系里的范围，供 _updateIconClipping 按滚动位置精确裁剪
    const iconTop = y + imageCenterY - imgSize / 2;
    const iconBottom = y + imageCenterY + imgSize / 2;
    this._skillIconDoms.push({ dom: iconDom, el: iconEl, top: iconTop, bottom: iconBottom, state: iconState });

    container.add([bg, border, iconDom, noImgText, nameBg, nameText]);

    // 4. 交互：悬浮描边变黄+放大，并弹出技能描述浮窗（兵种卡片点击是打开详情页，
    //    但技能没有那么多结构化数据，所以用悬浮浮窗展示描述，和游戏里其它技能提示的做法一致）
    bg.setInteractive({ useHandCursor: true });

    bg.on('pointerover', () => {
      border.setStrokeStyle(2, 0xffff00);
      container.setScale(1.02);
      this._showSkillTip(skill);
    });
    bg.on('pointerout', () => {
      border.setStrokeStyle(2, 0x888888);
      container.setScale(1);
      this._hideSkillTip();
    });

    // 图标是独立的、自己接管鼠标事件的 DOM 元素，转发成同名事件触发上面已经注册好的处理逻辑
    iconEl.addEventListener('mouseenter', () => bg.emit('pointerover'));
    iconEl.addEventListener('mouseleave', () => bg.emit('pointerout'));

    // 图标接管了鼠标事件后，滚轮事件也会被它截走、传不到下层 canvas，导致 Phaser 全局
    // 注册的 wheel 监听收不到——鼠标放在技能图片上时滚轮会失效。这里把原生 wheel 事件
    // 直接转发给 onMouseWheel（deltaY 语义和 Phaser 的 wheel 事件一致），并阻止默认的
    // 页面滚动行为。
    iconEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.onMouseWheel(null, null, 0, e.deltaY, 0);
    }, { passive: false });

    this.contentContainer.add(container);
  }

  /**
   * 技能描述浮窗：名称（+等级）、魔力消耗（如果有）、效果描述。
   * 改用 DOM 元素而不是 Phaser Rectangle+Text——DOM 元素（技能图标）始终渲染在
   * canvas 上层，浮窗如果用 canvas 画（Rectangle/Text），一旦位置和某张卡片的
   * 技能图标重叠，就会被那张图标盖在上面，视觉上"浮窗消失了"。改成 DOM 之后浮窗
   * 和图标在同一层，通过创建顺序保证浮窗在最后添加、显示在最上面，不会被盖住。
   * 深色底+金边的样式，和游戏里其它技能提示浮窗（UnitDetailPage._showTip）风格统一。
   */
  _showSkillTip(skill) {
    this._hideSkillTip();

    const titleLine = skill.level != null ? `${skill.name}   Lv.${skill.level}` : (skill.name ?? '');
    const bodyLines = [];
    if (skill.cost?.mana != null) bodyLines.push(`消耗魔力：${skill.cost.mana}`);
    if (skill.des) bodyLines.push(skill.des);

    const div = document.createElement('div');
    div.style.cssText = [
      'width:240px',
      'background:rgba(17,17,34,0.95)',
      'border:1px solid #b8963e',
      'border-radius:4px',
      'padding:10px',
      'box-sizing:border-box',
      'font-family:sans-serif',
      'pointer-events:none', // 浮窗本身不需要接收鼠标事件，避免干扰卡片的悬浮判定
    ].join(';');

    const titleEl = document.createElement('div');
    titleEl.style.cssText = 'color:#ffcc44;font-size:14px;font-weight:bold;margin-bottom:6px;word-break:break-all;';
    titleEl.textContent = titleLine;
    div.appendChild(titleEl);

    if (bodyLines.length > 0) {
      const bodyEl = document.createElement('div');
      bodyEl.style.cssText = 'color:#cccccc;font-size:13px;word-break:break-all;line-height:1.5;white-space:pre-line;';
      bodyEl.textContent = bodyLines.join('\n');
      div.appendChild(bodyEl);
    }

    this.tooltip = this.scene.add.dom(0, 0, div).setDepth(2000);

    // 用全局 mousemove（document 级）驱动浮窗位置，而不是 Phaser 的 pointermove——
    // 技能图标自己接管了鼠标事件（见 createSkillCard），悬浮在图标像素上时 Phaser
    // 收不到原生 canvas 事件，只监听 Phaser pointermove 会导致浮窗在图标区域卡住不动。
    // rAF 节流到每帧最多更新一次位置，避免高频重绘。
    let pendingX = 0, pendingY = 0;
    let rafScheduled = false;
    const applyPosition = () => {
      rafScheduled = false;
      if (!this.tooltip) return;
      this._positionSkillTip(pendingX, pendingY);
    };
    this._tipMouseMove = (e) => {
      const canvas = this.scene.game.canvas;
      const rect = canvas.getBoundingClientRect();
      pendingX = e.clientX - rect.left;
      pendingY = e.clientY - rect.top;
      if (!rafScheduled) {
        rafScheduled = true;
        requestAnimationFrame(applyPosition);
      }
    };
    document.addEventListener('mousemove', this._tipMouseMove);

    // 初始位置：用当前指针位置，拿不到就先放在原点，下一帧 mousemove 会立刻纠正
    const p = this.scene.input.activePointer;
    this._positionSkillTip(p?.x ?? 0, p?.y ?? 0);
  }

  _positionSkillTip(px, py) {
    if (!this.tooltip) return;
    const { width, height } = this.scene.scale;
    const node = this.tooltip.node;

    // 直接读取浮窗真实渲染尺寸（浏览器已自动布局好）
    const w = node.offsetWidth || 240;
    const h = node.offsetHeight || 60;

    let tx = px + 16 + w / 2;
    let ty = py + 16 + h / 2;
    if (tx + w / 2 > width - 8) tx = px - 16 - w / 2;
    if (ty + h / 2 > height - 8) ty = py - 16 - h / 2;
    if (tx - w / 2 < 8) tx = 8 + w / 2;
    if (ty - h / 2 < 8) ty = 8 + h / 2;

    this.tooltip.setPosition(tx, ty);
  }

  _hideSkillTip() {
    if (this._tipMouseMove) {
      document.removeEventListener('mousemove', this._tipMouseMove);
      this._tipMouseMove = null;
    }
    if (this.tooltip) {
      this.tooltip.destroy();
      this.tooltip = null;
    }
  }

  destroy() {
    this.scene.input.off('wheel', this.onMouseWheel, this);
    this._hideSkillTip();
    this._destroyScrollBar();
    if (this._maskShape) { this._maskShape.destroy(); this._maskShape = null; }
    if (this.mainContainer) this.mainContainer.destroy();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// UnitDetailPage — 单个兵力的全屏详情页
// 点击兵力卡后打开，覆盖在列表页之上，关闭后回到列表页
// ─────────────────────────────────────────────────────────────────────────────

const DETAIL_DEPTH = 1200;
const DETAIL_BG = 0x12111e;
const DETAIL_PANEL = 0x1e1d2e;
const DETAIL_THEME = 0xffd700;

// 信息页【基础属性】格子里固定显示的 6 项
const STAT_KEYS = [
  'physical_attack',
  'spell_attack',
  'hp',
  'armor',
  'mana',
  'military_order',
];

// 【基础属性】右侧加号打开的「全部属性」面板：按这个顺序显示，
// 兵组身上还有别的属性（以后新增的）会自动接在后面显示
const ALL_STAT_KEYS = [
  'physical_attack',
  'spell_attack',
  'physical_defense',   // 物理防御（没有就是 0）
  'magic_defense',      // 魔法防御（没有就是 0）
  'hp',
  'armor',
  'mana',
  'military_order',
  // 进阶属性：只有固定值，没有就是 0（见 military_unit.js 的 ADVANCED_STAT）
  'trinity_attack',
  'trinity_resist',
  'element_attack',
  'element_resist',
  'acid_attack',
  'acid_resist',
];

class UnitDetailPage {
  /**
   * 静态入口：先显示加载遮罩和进度条，待所有图片加载完毕后再打开详情页。
   * 全程屏幕不可点击。
   */
  static openWithLoader(scene, saveData, unitKey, unitData) {
    const { width, height } = scene.scale;

    // 遮罩
    const loaderOverlay = scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.75)
      .setDepth(2000).setInteractive();

    // 进度条背景
    const barW = 320, barH = 16;
    const barBg = scene.add.rectangle(width / 2, height / 2 + 20, barW, barH, 0x333333, 1).setDepth(2001);
    const barFg = scene.add.rectangle(width / 2 - barW / 2, height / 2 + 20, 0, barH, 0xb8963e, 1)
      .setOrigin(0, 0.5).setDepth(2002);
    const loadTxt = scene.add.text(width / 2, height / 2 - 10, '加载中...', {
      fontSize: '18px', color: '#f0e6cc', padding: { top: 4 },
    }).setOrigin(0.5).setDepth(2001);

    // 收集需要加载的图片 key
    const keysToLoad = [];
    const tmpl = MILITARY_UNIT[unitKey];

    if (tmpl?.type) keysToLoad.push(`soldier_type_${tmpl.type}`);
    for (const tab of ['info', 'equip', 'train']) {
      keysToLoad.push(`tab_${tab}_select`, `tab_${tab}_unselect`);
    }
    for (const stat of STAT_KEYS) keysToLoad.push(`stat_${stat}`);
    keysToLoad.push(`soldier_${unitKey}`);
    keysToLoad.push('military_bg');

    // 过滤出真正还没加载的
    const toLoad = keysToLoad.filter(k => !scene.textures.exists(k));

    const destroyLoader = () => {
      loaderOverlay.destroy(); barBg.destroy(); barFg.destroy(); loadTxt.destroy();
    };

    const open = () => {
      destroyLoader();
      new UnitDetailPage(scene, saveData, unitKey, unitData);
    };

    if (toLoad.length === 0) { open(); return; }

    let loaded = 0;
    const onDone = () => {
      loaded++;
      barFg.setDisplaySize(barW * (loaded / toLoad.length), barH);
      if (loaded >= toLoad.length) {
        scene.load.off('filecomplete', onDone);
        scene.load.off('loaderror', onDone);
        open();
      }
    };
    scene.load.on('filecomplete', onDone);
    scene.load.on('loaderror', onDone);  // 加载失败也继续，不卡死

    // 需要的图片逐一加入 Phaser loader（只加未加载的）
    const pathMap = {};
    if (tmpl?.type) pathMap[`soldier_type_${tmpl.type}`] = `assets/military/soldier_type/${tmpl.type}.png`;
    for (const tab of ['info', 'equip', 'train']) {
      pathMap[`tab_${tab}_select`] = `assets/military/ui/${tab}_select.png`;
      pathMap[`tab_${tab}_unselect`] = `assets/military/ui/${tab}_unselect.png`;
    }
    for (const stat of STAT_KEYS) pathMap[`stat_${stat}`] = `assets/military/ui/${stat}.png`;
    if (tmpl?.image) pathMap[`soldier_${unitKey}`] = tmpl.image;
    pathMap['military_bg'] = 'assets/background/military_bg.jpg';

    toLoad.forEach(k => { if (pathMap[k]) scene.load.image(k, pathMap[k]); });
    scene.load.start();
  }
  /**
   * @param {Phaser.Scene} scene
   * @param {Object}       saveData
   * @param {string}       unitKey   — MILITARY_UNIT 里的 key
   * @param {Object}       unitData  — 已整合的展示数据（含 name/image/type 等）
   */
  constructor(scene, saveData, unitKey, unitData) {
    this.scene = scene;
    this.saveData = saveData;
    this.unitKey = unitKey;
    this.unitData = unitData;
    // 从配置表取基础模板（basic_stats / special_ability 等）
    this.template = MILITARY_UNIT[unitKey] ?? unitData;
    this.tooltip = null;
    this.currentTab = 'info';

    this._build();
  }

  // ── 主框架 ─────────────────────────────────────
  _build() {
    const { width, height } = this.scene.scale;

    // 全屏遮罩（阻止穿透到下层列表）
    this.overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.82)
      .setDepth(DETAIL_DEPTH).setInteractive();

    // 根容器：放在"屏幕去掉顶部资源条"那块区域的中心，下面所有布局的高度都按这块区域算（_h）
    const areaH = height - TOP_BAR_H;
    this.root = this.scene.add.container(width / 2, TOP_BAR_H + areaH / 2).setDepth(DETAIL_DEPTH + 1);

    // 全屏背景（参考图羊皮纸色调）：仍然铺满整个屏幕（中心相对根容器上移 TOP_BAR_H / 2）
    const bg = this.scene.add.rectangle(0, -TOP_BAR_H / 2, width, height, 0xf0e6cc, 0.97);
    this.root.add(bg);

    // 背景图片（Phaser image，cover居中，不遮挡Canvas内容）
    // 需要在 gameScene.preload 中加载 'military_bg'
    if (this.scene.textures.exists('military_bg')) {
      const bgImg = this.scene.add.image(0, -TOP_BAR_H / 2, 'military_bg');
      const scaleX = width / bgImg.width;
      const scaleY = height / bgImg.height;
      bgImg.setScale(Math.max(scaleX, scaleY)).setOrigin(0.5);
      this.root.add(bgImg);
    }

    // 布局常量
    const IMG_W = width * 0.30;
    const TAB_W = 72;
    const INFO_W = width - IMG_W - TAB_W;
    this._w = width; this._h = areaH;
    this._IMG_W = IMG_W; this._INFO_W = INFO_W; this._TAB_W = TAB_W;

    // 左侧图片（常驻）
    this._buildImagePanel(IMG_W, areaH);

    // 右侧 tab 条
    this._buildTabBar(IMG_W, TAB_W, areaH);

    // 中间信息区容器（可切换）
    const infoX = -width / 2 + IMG_W + INFO_W / 2;
    this._infoContainer = this.scene.add.container(infoX, 0);
    this.root.add(this._infoContainer);
    this._renderInfoTab();

    // 右上角关闭按钮
    this._buildCloseBtn(width, areaH);

    // 淡入
    this.root.setAlpha(0);
    this.overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [this.root, this.overlay], alpha: 1, duration: 160 });
  }

  // ── 左侧图片区 ─────────────────────────────────
  _buildImagePanel(imgW, H) {
    const x = -this._w / 2 + imgW / 2;
    const absx = this._w / 2 - this._TAB_W - this._INFO_W + imgW / 2;  // canvas绝对x（从center）
    // Phaser dom坐标是相对于scene中心，convert to canvas-space
    const canvasW = this._w, canvasH = this._h;

    // 分隔线
    this.root.add(this.scene.add.rectangle(x + imgW / 2, 0, 1, H, 0xb8963e, 0.3));

    // 兵组图片（HTML img，object-fit:contain，等比例缩小，在边框内居中）
    const imgSrc = this.template?.image;

    // ── 固定 4:3 宽高比（宽优先，高度由比例推算，不受屏幕高度影响）──
    const RATIO = 4 / 3;          // 高/宽 比例（宽3:高4 → ratio≈1.33）
    const MARGIN = 40;              // 左右边距留白
    const qMaxW = imgW - MARGIN;   // 边框宽度（以左侧面板宽为基准）
    const qMaxH = Math.round(qMaxW * RATIO);  // 高度由比例推算，固定不变

    // 确保不超出屏幕可用高度（type图标 + 边距）
    const maxAllowedH = H - 80;
    const finalW = qMaxH > maxAllowedH
      ? Math.round(maxAllowedH / RATIO)
      : qMaxW;
    const finalH = Math.round(finalW * RATIO);

    // ── 距屏幕顶端的百分比（调整这个值改变整体垂直位置）──
    const topRatio = 0.03;   // 整体顶边距屏幕顶端的比例（0.08 = 8%）
    // imgY 是相对于屏幕中心的坐标，由百分比推算
    const imgY = H * topRatio + finalH / 2 - H / 2;
    // ── 图片相对边框的缩放比例（保持等比例） ──
    const scale = 0.9;
    const picW = Math.round(finalW * scale);
    const picH = Math.round(finalH * scale);

    if (imgSrc) {
      const el2 = document.createElement('img');
      el2.src = imgSrc;
      el2.style.cssText = `width:${picW}px;height:${picH}px;object-fit:contain;display:block;`;
      const dom2 = this.scene.add.dom(x, imgY, el2).setDepth(DETAIL_DEPTH + 2);
      this.root.add(dom2);
    } else {
      this.root.add(this.scene.add.text(x, imgY, this.template?.name ?? '?', {
        fontSize: '20px', color: '#8a7a5a', align: 'center', padding: { top: 4 },
      }).setOrigin(0.5));
    }

    // 品质边框（固定比例，和图片同中心点）
    const quality = this.template?.quality ?? 'normal';
    const qEl = document.createElement('img');
    qEl.src = `assets/military/ui/quality_${quality}.png`;
    qEl.style.cssText = `width:${finalW}px;height:${finalH}px;object-fit:fill;display:block;pointer-events:none;`;
    qEl.onerror = () => { qEl.style.display = 'none'; };
    const qDom = this.scene.add.dom(x, imgY, qEl).setDepth(DETAIL_DEPTH + 3);
    this.root.add(qDom);

  }

  // ── 右侧 Tab 条（上图标下文字）────────────────
  _buildTabBar(imgW, tabW, H) {
    const rx = this._w / 2 - tabW / 2;
    const tabs = this.unitData.fromArmy ? ['info', 'equip'] : ['info', 'equip', 'train'];
    // 兵力表（己方拥有的兵组）里 equip 页签叫【培养】，兵种图鉴里还是叫【装备】
    const labels = { info: '信息', equip: this.unitData.fromArmy ? '培养' : '装备', train: '训练' };
    const tabH = 76;
    const startY = -H / 2 + 120;   // 从120开始，避开右上角关闭按钮

    this._tabObjects = {};

    tabs.forEach((tab, i) => {
      const ty = startY + i * (tabH + 6);
      const active = tab === this.currentTab;

      const tbg = this.scene.add.rectangle(rx, ty, tabW - 4, tabH, active ? 0x2a1a00 : 0xf0e6cc, 0.95)
        .setStrokeStyle(1.5, active ? 0xb8963e : 0xc8a86e, 1)
        .setInteractive({ useHandCursor: true });

      // 图标（上方，HTML img object-fit:contain 28px）
      const iconKey = `tab_${tab}_${active ? 'select' : 'unselect'}`;
      const iconSrc = `assets/military/ui/${tab}_${active ? 'select' : 'unselect'}.png`;
      const iconEl = document.createElement('img');
      iconEl.src = iconSrc;
      iconEl.style.cssText = 'width:28px;height:28px;object-fit:contain;display:block;pointer-events:none;cursor:pointer;';
      const iconDom = this.scene.add.dom(rx, ty - 18, iconEl).setDepth(DETAIL_DEPTH + 2);
      let iconObj = iconDom;

      // 文字（下方）
      const tlbl = this.scene.add.text(rx, ty + 18, labels[tab], {
        fontSize: '13px', color: active ? '#f0e6cc' : '#6b4c1e',
        fontStyle: active ? 'bold' : 'normal', padding: { top: 4 },
      }).setOrigin(0.5);

      tbg.on('pointerover', () => tbg.setAlpha(0.8));
      tbg.on('pointerout', () => tbg.setAlpha(1));
      tbg.on('pointerdown', () => { if (tab !== this.currentTab) this._switchTab(tab); });

      const objects = [tbg, tlbl];
      if (iconObj) objects.push(iconObj);
      this.root.add(objects);
      this._tabObjects[tab] = { tbg, tlbl, iconObj, tab };
    });
  }

  // ── 关闭按钮 ───────────────────────────────────
  _buildCloseBtn(W, H) {
    const cx = W / 2 - 40;
    const cy = -H / 2 + 40;
    const hit = this.scene.add.circle(cx, cy, 22, 0xff0000, 0)
      .setInteractive({ useHandCursor: true });
    const txt = this.scene.add.text(cx, cy, '✕', {
      fontSize: '28px', color: '#ff4444', fontStyle: 'bold',
      padding: { top: 4 },
    }).setOrigin(0.5);
    hit.on('pointerover', () => txt.setColor('#ffaaaa'));
    hit.on('pointerout', () => txt.setColor('#ff4444'));
    hit.on('pointerdown', () => this.destroy());
    this.root.add([hit, txt]);
  }

  // ── Tab 切换 ───────────────────────────────────
  _switchTab(tab) {
    this.currentTab = tab;
    for (const [t, obj] of Object.entries(this._tabObjects)) {
      const active = t === tab;
      obj.tbg.setFillStyle(active ? 0x2a1a00 : 0xf0e6cc, 0.95);
      obj.tbg.setStrokeStyle(1.5, active ? 0xb8963e : 0xc8a86e, 1);
      obj.tlbl.setColor(active ? '#f0e6cc' : '#6b4c1e');
      obj.tlbl.setFontStyle(active ? 'bold' : 'normal');
      // 切换图标纹理（直接修改 img src）
      if (obj.iconObj?.node) {
        obj.iconObj.node.src = `assets/military/ui/${t}_${active ? 'select' : 'unselect'}.png`;
      }
    }
    this._clearUpgradeScroll();
    this._infoContainer.removeAll(true);
    if (tab === 'info') this._renderInfoTab();
    else if (tab === 'equip') this._renderEquipTab();
    else if (tab === 'train') this._renderTrainTab();
  }

  // ── 信息 Tab ───────────────────────────────────
  _renderInfoTab() {
    const c = this._infoContainer;
    const W = this._INFO_W - 16;
    const H = this._h;
    const pad = 20;
    let y = -H / 2 + pad;
    const t = this.template;

    if (!t) {
      c.add(this.scene.add.text(0, 0, '暂无数据', { fontSize: '18px', color: '#888', padding: { top: 4 } }).setOrigin(0.5));
      return;
    }

    // ── 兵力名（左侧type图标 + 名字）────────────
    const unitName = t.name ?? this.unitData?.name ?? '未知';
    const nameIconSize = 40;
    const nameY = y + nameIconSize / 2;

    // type 图标（DOM img，名字左侧，坐标相对_infoContainer）
    if (t.type) {
      const icEl = document.createElement('img');
      icEl.src = `assets/military/soldier_type/${t.type}.png`;
      icEl.style.cssText = `width:${nameIconSize}px;height:${nameIconSize}px;object-fit:contain;display:block;pointer-events:none;`;
      c.add(this.scene.add.dom(-W / 2 + nameIconSize / 2, nameY, icEl).setDepth(DETAIL_DEPTH + 2));
    }

    const nameOffsetX = t.type ? nameIconSize + 8 : 0;
    const nameObj = this.scene.add.text(-W / 2 + nameOffsetX, y, unitName, {
      fontSize: '32px', color: '#2c1a00', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0, 0);
    c.add(nameObj);
    // 兵力表（己方拥有的兵组）：名字右边显示当前等级；兵种图鉴没有具体兵组，不显示
    if (this.unitData?.fromArmy) {
      c.add(this.scene.add.text(nameObj.x + nameObj.width + 12, nameY, `Lv.${this.unitData.level ?? 1}`, {
        fontSize: '20px', color: '#b8963e', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0, 0.5));
    }
    y += 46;

    // ── 分隔线 ───────────────────────────────────
    const divider = (dy) => {
      c.add(this.scene.add.rectangle(0, dy, W, 1, 0xb8963e, 0.4));
    };
    divider(y); y += 14;

    // ── 基础属性 ─────────────────────────────────
    // 格子里只显示固定的 6 项（STAT_KEYS）；标题行右侧的加号打开「全部属性」面板，
    // 防御等其他属性（包括以后新增的）都在面板里看，不再挤占信息页的高度
    const PLUS_R = 16;
    c.add(this._sectionTitle('基础属性', y));
    this._addPlusButton(c, W / 2 - PLUS_R - 2, y + 12, () => this._showAllStatsPanel());
    y += 28;

    const ROW_H = 42;
    const statRows = Math.ceil(STAT_KEYS.length / 2);
    const statH = statRows * ROW_H + 8;   // 按实际行数计算，不占用固定比例
    this._buildStatArea(c, t, -W / 2, y, W, statH);
    y += statH + 14;
    divider(y); y += 14;

    // ── 被动技能 ─────────────────────────────────
    c.add(this._sectionTitle('被动技能', y));
    y += 28;

    const passiveH = 56;
    const passive = (this._getSkillsByType('passive')[0] ?? null)?.skill ?? null;
    this._buildPassiveArea(c, passive, -W / 2, y, W, passiveH);
    y += passiveH + 14;
    divider(y); y += 14;

    // ── 主动技能四宫格 ────────────────────────────
    // 无 type 的技能默认视为主动技能（initiative）
    c.add(this._sectionTitle('主动技能', y));
    // 替换技能的加号：放在「主动技能」标题这一行的右侧，兵力表专属——图鉴（查看兵种模板，
    // 没有具体兵组）没有"携带/更换技能"这个概念，不显示；哪怕一个主动技能都没装备也显示
    if (this.unitData?.fromArmy) {
      this._addPlusButton(c, W / 2 - PLUS_R - 2, y + 12, () => this._showSkillSwapPanel());
    }
    y += 28;

    const actives = this._getSkillsByType('initiative').slice(0, 4);
    const gridH = 100;
    const gridY = y;
    const actualGridH = this._buildSkillGrid(c, actives, -W / 2, gridY, W, gridH);
    const gridBottomY = gridY + actualGridH;
    y = gridBottomY + 14;

    // ── tag 标签技能（四宫格下方，第三类技能） ────────────────
    const tagSkills = this._getSkillsByType('tag');
    if (tagSkills.length > 0) {
      let tx = -W / 2;
      tagSkills.forEach(({ key, skill }) => {
        const lbl = this.scene.add.text(0, 0, skill.name, {
          fontSize: '13px', color: '#88ee88', padding: { top: 4 },
        }).setOrigin(0.5);
        const tw = lbl.width + 18;
        const tbg = this.scene.add.rectangle(tx + tw / 2, y + 13, tw, 26, 0x1a3020, 0.9)
          .setStrokeStyle(1, 0x55aa55, 0.8);
        lbl.setPosition(tx + tw / 2, y + 13);
        c.add([tbg, lbl]);
        if (skill.des) {
          tbg.setInteractive({ useHandCursor: false });
          tbg.on('pointerover', (ptr) => this._showTip(skill.name, skill.des, ptr));
          tbg.on('pointermove', (ptr) => this._moveTip(ptr));
          tbg.on('pointerout', () => this._hideTip());
        }
        tx += tw + 6;
      });
      y += 26 + 14;
    }
  }

  /** 居中分区标题（参考图样式：菱形装饰 + 文字） */
  _sectionTitle(text, y) {
    const ct = this.scene.add.container(0, y + 12);
    ct.add(this.scene.add.text(0, 0, `◆ ${text} ◆`, {
      fontSize: '15px', color: '#b8963e', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5, 0.5));
    return ct;
  }

  // ── 属性区 ─────────────────────────────────────
  _buildStatArea(ct, t, x, y, w, h) {
    const stats = this._getDisplayStats();
    const all = STAT_KEYS;

    const GAP = 8;    // 两框之间的间距
    const COL_W = (w - GAP) / 2;
    const ROW_H = 44;
    const rows = Math.ceil(all.length / 2);
    const contentH = rows * ROW_H;

    // 左框、右框各自的背景
    const leftBg = this.scene.add.rectangle(x + COL_W / 2, y + contentH / 2, COL_W, contentH, 0xf5e8c8, 0.08).setStrokeStyle(1, 0xb8963e, 0.3);
    const rightBg = this.scene.add.rectangle(x + COL_W + GAP + COL_W / 2, y + contentH / 2, COL_W, contentH, 0xf5e8c8, 0.08).setStrokeStyle(1, 0xb8963e, 0.3);
    ct.add([leftBg, rightBg]);

    // 行分隔横线（从第1行之后开始，最后一行不加）
    for (let r = 1; r < rows; r++) {
      const lineY = y + r * ROW_H;
      ct.add(this.scene.add.rectangle(x + COL_W / 2, y + lineY - y, COL_W - 16, 1, 0xb8963e, 0.3));
      ct.add(this.scene.add.rectangle(x + COL_W + GAP + COL_W / 2, y + lineY - y, COL_W - 16, 1, 0xb8963e, 0.3));
    }

    const inner = this.scene.add.container(x, y);
    ct.add(inner);

    all.forEach((key, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      // 左列从x开始，右列从x+COL_W+GAP开始
      const ix = col === 0 ? 0 : COL_W + GAP;
      const iy = row * ROW_H;
      const val = stats[key] ?? 0;
      const label = MILITARY_TRANSLATE[key] ?? key;
      const term = MILITARY_TERM[key];

      // stat 图标（DOM img, 24px contain）
      const iconSrc = `assets/military/ui/${key}.png`;
      const icEl = document.createElement('img');
      icEl.src = iconSrc;
      icEl.style.cssText = 'width:24px;height:24px;object-fit:contain;display:block;pointer-events:none;';
      icEl.onerror = () => { icEl.style.visibility = 'hidden'; }; // 还没有图标素材的属性（如物理 / 魔法防御）不显示破图
      const domX = x + ix + 16;
      const domY = y + iy + ROW_H / 2;
      ct.add(ct.scene.add.dom(domX, domY, icEl).setDepth(DETAIL_DEPTH + 2));

      // 属性名（小字金棕，图标右侧）
      inner.add(this.scene.add.text(ix + 32, iy + ROW_H / 2, label, {
        fontSize: '14px', color: '#b8963e', padding: { top: 4 },
      }).setOrigin(0, 0.5));

      // 数值（大字深棕，右对齐）
      inner.add(this.scene.add.text(ix + COL_W - 8, iy + ROW_H / 2, String(val), {
        fontSize: '22px', color: '#2c1a00', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(1, 0.5));

      // 有术语解释：透明 hitbox 覆盖图标+属性名区域，hover 显示浮窗
      if (term) {
        const hitW = COL_W * 0.65;  // 覆盖图标+属性名，不含数值
        const hitBg = this.scene.add.rectangle(
          x + ix + hitW / 2, y + iy + ROW_H / 2,
          hitW, ROW_H - 4, 0xffffff, 0
        ).setInteractive({ useHandCursor: true });
        ct.add(hitBg);
        hitBg.on('pointerover', (ptr) => this._showTip(label, term.des, ptr));
        hitBg.on('pointermove', (ptr) => this._moveTip(ptr));
        hitBg.on('pointerout', () => this._hideTip());
      }
    });
  }

  // ── 被动技能区 ─────────────────────────────────
  _buildPassiveArea(ct, skill, x, y, w, h) {
    const bg = this.scene.add.rectangle(x + w / 2, y + h / 2, w, h, 0xf5e8c8, 0.06)
      .setStrokeStyle(1, 0xb8963e, 0.2);
    ct.add(bg);

    if (!skill) {
      ct.add(this.scene.add.text(x + w / 2, y + h / 2, '暂无被动技能', {
        fontSize: '14px', color: '#8a7a5a', padding: { top: 4 },
      }).setOrigin(0.5));
      return;
    }

    const passiveLv = skill.level != null ? `${skill.name}   Lv.${skill.level}` : skill.name;
    ct.add(this.scene.add.text(x + 12, y + h / 2 - 10, passiveLv, {
      fontSize: '16px', color: '#2c1a00', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0, 0.5));

    if (skill.des) {
      ct.add(this.scene.add.text(x + 12, y + h / 2 + 12, skill.des, {
        fontSize: '13px', color: '#6b4c1e', padding: { top: 4 },
        wordWrap: { width: w - 24, useAdvancedWrap: true },
      }).setOrigin(0, 0.5));
      bg.setInteractive({ useHandCursor: false });
      bg.on('pointerover', (ptr) => this._showTip(skill.name, skill.des, ptr));
      bg.on('pointermove', (ptr) => this._moveTip(ptr));
      bg.on('pointerout', () => this._hideTip());
    }
  }

  // ── 技能与升级 2列网格 ──────────────────────────
  _buildSkillGrid(ct, actives, x, y, w, gridH) {
    const CELL_W = (w - 8) / 2;
    const CELL_H = Math.max(90, gridH / 2 - 6);
    const ICON_SZ = 58;
    const actualH = 2 * CELL_H + 8;   // 四宫格实际总高（供调用方使用）
    const pos = [
      [x, y],
      [x + CELL_W + 8, y],
      [x, y + CELL_H + 8],
      [x + CELL_W + 8, y + CELL_H + 8],
    ];

    pos.forEach(([cx, cy], i) => {
      const entry = actives[i] ?? null;
      const skill = entry?.skill ?? null;
      const key = entry?.key ?? null;

      const sbg = this.scene.add.rectangle(cx + CELL_W / 2, cy + CELL_H / 2, CELL_W, CELL_H, 0xf5e8c8, 0.08)
        .setStrokeStyle(1, skill ? 0xb8963e : 0x555544, skill ? 0.7 : 0.3);
      ct.add(sbg);

      if (skill) {
        // ── 技能图标（左侧，dom img，object-fit:contain）──
        const iconSrc = `assets/military/skill/${key}.png`;
        const icEl = document.createElement('img');
        icEl.src = iconSrc;
        icEl.style.cssText = `width:${ICON_SZ}px;height:${ICON_SZ}px;object-fit:contain;display:block;pointer-events:none;`;
        icEl.onerror = () => { icEl.style.display = 'none'; };  // 没有图片静默隐藏
        const icDom = this.scene.add.dom(cx + 4 + ICON_SZ / 2, cy + CELL_H / 2, icEl).setDepth(DETAIL_DEPTH + 2);
        ct.add(icDom);

        const textX = cx + ICON_SZ + 10;  // 文字在图标右侧
        const lv = skill.level != null ? `Lv.${skill.level}` : '';

        // 技能名
        ct.add(this.scene.add.text(textX, cy + 10, skill.name, {
          fontSize: '15px', color: '#2c1a00', fontStyle: 'bold', padding: { top: 4 },
          wordWrap: { width: CELL_W - ICON_SZ - 60 },
        }).setOrigin(0, 0));

        // 等级（右上角）
        if (lv) {
          ct.add(this.scene.add.text(cx + CELL_W - 6, cy + 10, lv, {
            fontSize: '13px', color: '#8a7a5a', padding: { top: 4 },
          }).setOrigin(1, 0));
        }

        // 描述
        if (skill.des) {
          ct.add(this.scene.add.text(textX, cy + 34, skill.des, {
            fontSize: '12px', color: '#6b4c1e', padding: { top: 4 },
            wordWrap: { width: CELL_W - ICON_SZ - 16, useAdvancedWrap: true },
          }).setOrigin(0, 0));
        }

        // 状态标签（右下角）
        const statusLabel = '已解锁';
        const sl = this.scene.add.text(cx + CELL_W - 6, cy + CELL_H - 10, statusLabel, {
          fontSize: '12px', color: '#ffffff', padding: { top: 3, bottom: 3, left: 6, right: 6 },
        }).setOrigin(1, 1);
        const slBg = this.scene.add.rectangle(
          cx + CELL_W - 6 - sl.width / 2 - 6, cy + CELL_H - 10 - 10,
          sl.width + 12, 22, 0x3a7a3a, 1
        );
        ct.add([slBg, sl]);

        if (skill.des) {
          sbg.setInteractive({ useHandCursor: false });
          sbg.on('pointerover', (ptr) => this._showTip(skill.name, skill.des, ptr, skill.term));
          sbg.on('pointermove', (ptr) => this._moveTip(ptr));
          sbg.on('pointerout', () => this._hideTip());
        }
      } else {
        ct.add(this.scene.add.text(cx + CELL_W / 2, cy + CELL_H / 2, '—', {
          fontSize: '18px', color: '#3a3a2a', padding: { top: 4 },
        }).setOrigin(0.5));
      }
    });
    return actualH;
  }

  // ── 换将（技能替换）按钮 ─────────────────────────
  /**
   * 主动技能区右下角的"+"按钮，点击打开技能替换面板（见 _showSkillSwapPanel）。
   * 只有兵力表（fromArmy，具体兵组）才会调用到这里，兵种图鉴不涉及。
   */
  _addSkillSwapButton(ct, x, y) {
    this._addPlusButton(ct, x, y, () => this._showSkillSwapPanel());
  }

  /** 圆形金色"+"按钮（主动技能替换、全部属性面板共用），点击执行 onClick */
  _addPlusButton(ct, x, y, onClick) {
    const R = 16;
    const circle = this.scene.add.circle(x, y, R, 0xb8963e, 0.95).setStrokeStyle(1.5, 0xf0e6cc, 0.9);
    const plus = this.scene.add.text(x, y, '+', {
      fontSize: '22px', color: '#2c1a00', fontStyle: 'bold', padding: { top: 2 },
    }).setOrigin(0.5);
    const hit = this.scene.add.circle(x, y, R + 2, 0xffffff, 0)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => { circle.setScale(1.12); plus.setScale(1.12); });
    hit.on('pointerout', () => { circle.setScale(1); plus.setScale(1); });
    hit.on('pointerdown', () => onClick());
    ct.add([circle, plus, hit]);
  }

  /**
   * 当前显示用的属性：兵力表（具体兵组）= 只看兵组存档自己的属性（训练时从兵种模板复制的快照，
   * 之后兵种模板改了也不影响已有兵组，和战斗里一致）；兵种图鉴 = 兵种基础属性。没写的属性按 0 显示。
   */
  _getDisplayStats() {
    if (this.unitData?.fromArmy) return { ...(this.unitData.current_stats ?? {}) };
    return { ...(this.template?.basic_stats ?? {}) };
  }

  /**
   * 「全部属性」面板：按 ALL_STAT_KEYS 的顺序显示兵组的全部属性（没写的按 0），
   * 兵组身上还有其他属性（以后新增的）自动接在后面；每项下面附上 MILITARY_TERM 里的说明。
   * 和技能替换面板一样直接挂在 Phaser 的 DOM 容器上（z-index 盖过页面上的 DOM 图标），
   * 点右上角 × 或面板外的空白处关闭。
   */
  _showAllStatsPanel() {
    this._closeAllStatsPanel();
    const stats = this._getDisplayStats();
    const keys = [...ALL_STAT_KEYS, ...Object.keys(stats).filter(k => !ALL_STAT_KEYS.includes(k))];

    const domContainer = this.scene.sys.game.domContainer;
    const overlayEl = document.createElement('div');
    overlayEl.style.cssText = `
      position:absolute; inset:0; width:100%; height:100%;
      background:rgba(0,0,0,0.45);
      display:flex; align-items:center; justify-content:center;
      pointer-events:auto; z-index:999999;
    `;
    domContainer.appendChild(overlayEl);
    // 拦截事件冒泡，避免点击穿透到下面的 Phaser 对象（原因见 _showSkillSwapPanel）
    ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'click', 'wheel']
      .forEach(type => overlayEl.addEventListener(type, (e) => e.stopPropagation()));
    overlayEl.addEventListener('click', (e) => { if (e.target === overlayEl) this._closeAllStatsPanel(); });

    const panelEl = document.createElement('div');
    panelEl.style.cssText = `
      width:520px; max-height:80%; overflow-y:auto; box-sizing:border-box; background:#faf5e6;
      border:1px solid #c9a86a; border-radius:10px; padding:20px;
      position:relative; font-family:sans-serif;
      box-shadow:0 10px 30px rgba(0,0,0,0.35);
    `;
    overlayEl.appendChild(panelEl);

    const closeBtn = document.createElement('div');
    closeBtn.textContent = '×';
    closeBtn.style.cssText = 'position:absolute;top:4px;right:14px;font-size:24px;font-weight:bold;color:#8a6a2e;cursor:pointer;line-height:1;user-select:none;';
    closeBtn.addEventListener('click', () => this._closeAllStatsPanel());
    panelEl.appendChild(closeBtn);

    const title = document.createElement('div');
    title.textContent = '全部属性';
    title.style.cssText = 'font-size:18px;font-weight:bold;color:#2c1a00;text-align:center;margin-bottom:4px;';
    panelEl.appendChild(title);

    // 分成两组，标题样式和信息页的「◆ 基础属性 ◆」一致：
    //   基础属性 —— 进阶属性以外的全部（含以后新增的普通属性）
    //   进阶属性 —— ADVANCED_STAT 里的三元 / 元素 / 酸毒攻击和抗性
    const groups = [
      { title: '基础属性', keys: keys.filter(k => !ADVANCED_STAT[k]) },
      { title: '进阶属性', keys: keys.filter(k => ADVANCED_STAT[k]) },
    ];
    for (const group of groups) {
      if (group.keys.length === 0) continue;
      const head = document.createElement('div');
      head.textContent = `◆ ${group.title} ◆`;
      head.style.cssText = 'font-size:15px;font-weight:bold;color:#b8963e;text-align:center;margin:10px 0 8px;';
      panelEl.appendChild(head);

      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;';
      panelEl.appendChild(grid);
      group.keys.forEach(key => grid.appendChild(this._buildStatCell(key, stats)));
    }

    this._allStatsPanel = { overlayEl };
  }

  /** 「全部属性」面板里的一格：图标 + 名称 + 最终数值，下面一行灰色说明（MILITARY_TERM） */
  _buildStatCell(key, stats) {
      const cell = document.createElement('div');
      cell.style.cssText = 'background:#fffdf6;border:1px solid #d8c69a;border-radius:4px;padding:8px 10px;';

      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:6px;';
      const icon = document.createElement('img');
      icon.src = `assets/military/ui/${key}.png`;
      icon.style.cssText = 'width:22px;height:22px;object-fit:contain;flex:none;';
      icon.onerror = () => { icon.style.display = 'none'; }; // 没有图标素材的属性只显示文字
      const name = document.createElement('div');
      name.textContent = MILITARY_TRANSLATE[key] ?? key;
      name.style.cssText = 'font-size:14px;color:#8a6a2e;flex:1;';
      const val = document.createElement('div');
      // 最终数值（见 getFinalStat）；不是整数时保留两位小数
      const finalVal = getFinalStat(stats, key);
      val.textContent = Number.isInteger(finalVal) ? String(finalVal) : String(Math.round(finalVal * 100) / 100);
      val.style.cssText = 'font-size:18px;font-weight:bold;color:#2c1a00;';
      row.append(icon, name, val);
      cell.appendChild(row);

      const des = MILITARY_TERM[key]?.des;
      if (des) {
        const desEl = document.createElement('div');
        desEl.textContent = des;
        desEl.style.cssText = 'font-size:11px;color:#9a8a6a;margin-top:4px;line-height:1.4;';
        cell.appendChild(desEl);
      }
      return cell;
  }

  _closeAllStatsPanel() {
    if (!this._allStatsPanel) return;
    this._allStatsPanel.overlayEl.remove();
    this._allStatsPanel = null;
  }

  /**
   * 技能替换面板：用 scene.add.dom 搭建一个原生 DOM 的弹窗（遮罩+浮层），
   * 上半部分展示当前已装备的（最多4个）主动技能格子，下半部分展示"已学习
   * 未携带"的备选技能。用原生拖拽（draggable + dragstart/dragover/drop）
   * 把备选技能拖到已装备格子上完成替换。
   *
   * 关键约束（用户明确要求）：已装备的技能格子永远 draggable=false，只有
   * 备选技能格子 draggable=true——这是单向拖拽，从机制上保证已装备的技能
   * 不能被拖回备选区，不会出现"4个主动技能变成3个"的情况。
   *
   * 外层遮罩负责屏蔽下层所有鼠标事件（点击遮罩关闭面板，浮层本身
   * stopPropagation 避免点击穿透触发遮罩关闭）。
   */
  _showSkillSwapPanel() {
    this._closeSkillSwapPanel();

    const soldierId = this.unitData?.id;
    const soldier = soldierId != null ? this.saveData?.military?.[soldierId] : null;
    if (!soldier) return;

    // 确保携带/已学习技能池都存在，并把详情页缓存的引用重新同步到同一个对象，
    // 避免 showMyArmy() 快照时若 learnedSkills 尚未初始化、后续懒初始化出一个
    // 新对象导致 unitData.current_learned_skills 和 soldier.learnedSkills 脱节。
    soldier.ability ??= {};
    soldier.learnedSkills ??= {};
    this.unitData.current_ability = soldier.ability;
    this.unitData.current_learned_skills = soldier.learnedSkills;

    // ── 定位问题的最终解法 ──────────────────────────────────────────
    // 前两次尝试（scene.add.dom 挂场景顶层 / 挂进 this.root 容器）都还是歪的，
    // 说明问题出在 Phaser 的 DOM GameObject 本身的定位换算（origin、容器变换
    // 叠加等）上，光靠调坐标或换个容器猜不准。这里换一个不依赖 Phaser 定位
    // 换算的做法：直接拿到 Phaser 用来承载所有 add.dom 元素的那个原生 DOM 容器
    // （this.scene.sys.game.domContainer——scene.add.dom(...) 内部挂的就是这个
    // 节点），把遮罩当成普通网页元素直接 appendChild 进去，用最朴素的
    // position:absolute; inset:0 铺满整个容器（domContainer 本身由 Phaser 负责
    // 跟随 canvas 大小/缩放，不需要我们自己算 width/height），再用 flex 布局把
    // 弹窗居中——全程只用标准 CSS，不经过 Phaser 的 x/y/origin 变换，不会再有
    // "歪"的问题。因为不是通过 scene.add.dom() 创建的 GameObject，销毁时直接
    // remove() 这个原生节点即可，不需要 this.root.add(...)。
    const domContainer = this.scene.sys.game.domContainer;

    // z-index 必须盖过页面上所有 DOM 图标——Phaser 会把 GameObject.setDepth() 的值
    // 直接写成这些 DOM 节点自己的 CSS z-index（比如四宫格技能图标、tab 图标用的是
    // DETAIL_DEPTH+2≈1202，技能浮窗用的是 DETAIL_DEPTH+50≈1250），如果遮罩的
    // z-index 比这些小，遮罩虽然位置对了，但会被这些图标"透"上来盖在遮罩上面
    // （之前用 1000 就是吃了这个亏）。这里给一个远超页面里任何 setDepth() 数值的值，
    // 保证遮罩+弹窗永远盖在最上层。
    const overlayEl = document.createElement('div');
    overlayEl.style.cssText = `
      position:absolute; inset:0; width:100%; height:100%;
      background:rgba(0,0,0,0.45);
      display:flex; align-items:center; justify-content:center;
      pointer-events:auto; z-index:999999;
    `;
    domContainer.appendChild(overlayEl);
    // 注意：故意不给遮罩注册点击关闭——这个面板只能通过右上角的"×"关闭，
    // 点遮罩空白处不应该关闭（用户明确要求过）。

    // 关键修复：这个面板是普通 DOM 节点，浏览器原生的点击/按下事件即使被这层
    // DOM 挡住了（不会传到 canvas 元素上），仍然会按 DOM 树往上冒泡到
    // document/window——而 Phaser 的输入系统默认是监听在 window/document 上的
    // （不是只盯着 canvas 元素本身），所以只要事件冒泡到了 window，Phaser
    // 照样会拿点击时的屏幕坐标去命中测试它自己场景里的可交互对象（比如面板
    // 正下方、同一屏幕位置的技能四宫格），导致"点了浮窗里的格子，下面同位置
    // 的技能详情也被点开了"。在这层整体拦截 stopPropagation，事件到这里就不
    // 再继续往上冒泡，Phaser 就收不到了；面板内部自己的点击/拖拽处理不受影响
    // （它们是在冒泡到这里之前、更早的阶段就已经触发过了）。
    ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'click', 'wheel']
      .forEach(type => overlayEl.addEventListener(type, (e) => e.stopPropagation()));

    // 弹窗本体：不再需要"外层交给 Phaser 定位、内层管样式"的两层结构——
    // 既然已经不走 Phaser 的 add.dom 定位换算了，直接一个 div 做视觉容器即可，
    // 居中完全交给上面 overlayEl 的 flex 布局。
    const modalW = 520;
    const panelEl = document.createElement('div');
    panelEl.style.cssText = `
      width:${modalW}px; box-sizing:border-box; background:#faf5e6;
      border:1px solid #c9a86a; border-radius:10px; padding:20px;
      position:relative; font-family:sans-serif;
      box-shadow:0 10px 30px rgba(0,0,0,0.35);
    `;
    overlayEl.appendChild(panelEl);

    // 悬浮提示（用来展示格子里技能的效果说明）：作为 overlayEl 的子节点、
    // 放在 panelEl 之后追加，天然按 DOM 顺序盖在弹窗上方，不需要额外处理
    // z-index——不能像页面其它地方那样直接复用 _showTip（那个方法建的是
    // Phaser add.dom 对象，depth 只有 DETAIL_DEPTH+50≈1250，比这个面板的
    // z-index:999999 低得多，会被这个面板整个盖住，根本看不见）。
    const tileTipEl = document.createElement('div');
    tileTipEl.style.cssText = `
      position:absolute; max-width:240px; background:#faf5e6; border:1px solid #c9a86a;
      border-radius:6px; padding:8px 10px; font-size:12px; color:#2c1a00; line-height:1.5;
      box-shadow:0 6px 16px rgba(0,0,0,0.3); pointer-events:none; white-space:pre-line;
      display:none;
    `;
    overlayEl.appendChild(tileTipEl);

    const showTileTip = (tile, skill) => {
      if (!skill?.des && skill?.cost?.mana == null) return;
      const titleLine = skill.level != null ? `${skill.name}   Lv.${skill.level}` : (skill.name ?? '');
      const bodyLines = [];
      if (skill.cost?.mana != null) bodyLines.push(`消耗魔力：${skill.cost.mana}`);
      if (skill.des) bodyLines.push(skill.des);
      tileTipEl.innerHTML = '';
      const titleEl = document.createElement('div');
      titleEl.textContent = titleLine;
      titleEl.style.cssText = 'font-weight:bold;color:#8a6a2e;margin-bottom:4px;';
      tileTipEl.appendChild(titleEl);
      if (bodyLines.length > 0) {
        const bodyEl = document.createElement('div');
        bodyEl.textContent = bodyLines.join('\n');
        tileTipEl.appendChild(bodyEl);
      }
      tileTipEl.style.display = 'block';

      const tileRect = tile.getBoundingClientRect();
      const overlayRect = overlayEl.getBoundingClientRect();
      const left = tileRect.left - overlayRect.left + tileRect.width / 2;
      const top = tileRect.top - overlayRect.top - 8;
      tileTipEl.style.left = `${left}px`;
      tileTipEl.style.top = `${top}px`;
      tileTipEl.style.transform = 'translate(-50%, -100%)';
    };
    const hideTileTip = () => { tileTipEl.style.display = 'none'; };

    this._skillSwapPanel = { overlayEl };

    const closeBtn = document.createElement('div');
    closeBtn.textContent = '×';
    closeBtn.style.cssText = 'position:absolute;top:4px;right:14px;font-size:24px;font-weight:bold;color:#8a6a2e;cursor:pointer;line-height:1;user-select:none;';
    closeBtn.addEventListener('click', () => this._closeSkillSwapPanel());
    panelEl.appendChild(closeBtn);

    const title = document.createElement('div');
    title.textContent = '更换主动技能';
    title.style.cssText = 'font-size:18px;font-weight:bold;color:#2c1a00;text-align:center;margin-bottom:6px;';
    panelEl.appendChild(title);

    const hint = document.createElement('div');
    hint.textContent = '把下方"备选技能"拖到上方已装备的格子里即可替换；已装备的技能不能被拖走，只能被替换。';
    hint.style.cssText = 'font-size:12px;color:#8a7a5a;text-align:center;margin-bottom:16px;line-height:1.5;';
    panelEl.appendChild(hint);

    const equippedTitle = document.createElement('div');
    equippedTitle.textContent = '已装备';
    equippedTitle.style.cssText = 'font-size:13px;color:#8a6a2e;font-weight:bold;margin-bottom:8px;';
    panelEl.appendChild(equippedTitle);

    const equippedRow = document.createElement('div');
    equippedRow.style.cssText = 'display:flex;gap:10px;margin-bottom:18px;';
    panelEl.appendChild(equippedRow);

    const candidateTitle = document.createElement('div');
    candidateTitle.textContent = '备选技能';
    candidateTitle.style.cssText = 'font-size:13px;color:#8a6a2e;font-weight:bold;margin-bottom:8px;';
    panelEl.appendChild(candidateTitle);

    const candidateList = document.createElement('div');
    candidateList.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;max-height:160px;overflow-y:auto;';
    panelEl.appendChild(candidateList);

    const SLOT_SZ = 96;
    const isActiveType = (key) => (MILITARY_SKILL[key]?.type ?? 'initiative') === 'initiative';

    const getEquippedKeys = () => Object.keys(soldier.ability).filter(k => soldier.ability[k] && isActiveType(k));

    const makeSkillTile = (key, { draggable }) => {
      const skill = MILITARY_SKILL[key];
      const tile = document.createElement('div');
      tile.draggable = !!draggable;
      tile.style.cssText = `
        width:${SLOT_SZ}px; height:${SLOT_SZ}px; box-sizing:border-box;
        background:#fffdf6; border:1px solid #c9a86a; border-radius:4px;
        display:flex; flex-direction:column; align-items:center; justify-content:center;
        padding:4px; cursor:${draggable ? 'grab' : 'default'};
      `;
      const img = document.createElement('img');
      img.src = `assets/military/skill/${key}.png`;
      img.style.cssText = 'width:36px;height:36px;object-fit:contain;pointer-events:none;';
      img.onerror = () => { img.style.display = 'none'; };
      const nameEl = document.createElement('div');
      nameEl.textContent = skill?.name ?? key;
      nameEl.style.cssText = 'font-size:11px;color:#2c1a00;text-align:center;margin-top:4px;line-height:1.2;pointer-events:none;';
      tile.appendChild(img);
      tile.appendChild(nameEl);

      // 鼠标悬浮显示技能效果说明——已装备和备选的格子都要有，方便替换前先看清楚效果。
      tile.addEventListener('mouseenter', () => showTileTip(tile, skill));
      tile.addEventListener('mouseleave', hideTileTip);

      // 只有备选技能格子（draggable=true）才注册 dragstart——已装备格子永远
      // draggable=false，从机制上杜绝"把已装备技能拖回备选区"的操作。
      if (draggable) {
        tile.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/plain', key);
          e.dataTransfer.effectAllowed = 'move';
        });
        tile.addEventListener('dragend', hideTileTip);
      }
      return tile;
    };

    const makeEmptySlot = () => {
      const tile = document.createElement('div');
      tile.style.cssText = `
        width:${SLOT_SZ}px; height:${SLOT_SZ}px; box-sizing:border-box;
        background:#f4ede0; border:1px dashed #cbbfa0; border-radius:4px;
        display:flex; align-items:center; justify-content:center;
        color:#9a8a6a; font-size:12px;
      `;
      tile.textContent = '未装备';
      return tile;
    };

    // 替换逻辑：oldKey（被替换掉的已装备技能，可能为 null 表示空位）从 ability
    // 里摘掉但保留在 learnedSkills 里（变回备选，不会被彻底遗忘）；newKey 同时
    // 写入 ability 和 learnedSkills。
    const swapSkill = (oldKey, newKey) => {
      if (oldKey === newKey) return;
      if (oldKey != null) {
        soldier.ability[oldKey] = false;
        soldier.learnedSkills[oldKey] = true;
      }
      soldier.ability[newKey] = true;
      soldier.learnedSkills[newKey] = true;
      saveSystem.save();
      renderPanel();
      // 同步刷新详情页背后的信息 Tab，让四宫格立即反映最新装备状态
      if (this.currentTab === 'info') {
        this._infoContainer.removeAll(true);
        this._renderInfoTab();
      }
    };

    const renderPanel = () => {
      equippedRow.innerHTML = '';
      const equippedKeys = getEquippedKeys();
      for (let i = 0; i < 4; i++) {
        const key = equippedKeys[i] ?? null;
        const slot = key ? makeSkillTile(key, { draggable: false }) : makeEmptySlot();
        slot.addEventListener('dragover', (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          slot.style.borderColor = '#d4a017';
        });
        slot.addEventListener('dragleave', () => { slot.style.borderColor = key ? '#c9a86a' : '#cbbfa0'; });
        slot.addEventListener('drop', (e) => {
          e.preventDefault();
          slot.style.borderColor = key ? '#c9a86a' : '#cbbfa0';
          const draggedKey = e.dataTransfer.getData('text/plain');
          if (!draggedKey || draggedKey === key) return;
          swapSkill(key, draggedKey);
        });
        equippedRow.appendChild(slot);
      }

      candidateList.innerHTML = '';
      const learned = soldier.learnedSkills;
      const carried = soldier.ability;
      const candidateKeys = Object.keys(learned).filter(k => learned[k] && !carried[k] && isActiveType(k));
      if (candidateKeys.length === 0) {
        const emptyTip = document.createElement('div');
        emptyTip.textContent = '暂无可替换的备选技能';
        emptyTip.style.cssText = 'font-size:13px;color:#9a8a6a;padding:10px 0;';
        candidateList.appendChild(emptyTip);
      } else {
        candidateKeys.forEach(key => candidateList.appendChild(makeSkillTile(key, { draggable: true })));
      }
    };

    renderPanel();
  }

  /** 关闭技能替换面板（把遮罩+弹窗这个原生 DOM 节点从 domContainer 里移除）。 */
  _closeSkillSwapPanel() {
    if (!this._skillSwapPanel) return;
    this._skillSwapPanel.overlayEl.remove();
    this._skillSwapPanel = null;
  }

  // ── 装备 Tab ───────────────────────────────────
  _renderEquipTab() {
    // 兵力表（具体兵组）里这个页签是【培养】：兵组升级；兵种图鉴里还是【装备】（暂未实装）
    if (this.unitData?.fromArmy) { this._renderUpgradeTab(); return; }
    this._infoContainer.add(this.scene.add.text(0, 0, '装备', {
      fontSize: '18px', color: '#555555', padding: { top: 4 },
    }).setOrigin(0.5));
  }

  // ── 培养 Tab：兵组升级 ─────────────────────────────
  // 规则：
  //   等级上限 = 当前时代的 order + 1（每个时代都能升一级；原始时代上限 Lv.2）
  //   升级倾向二选一：物理 / 魔法。每升一级：所选的攻击 +3，物理防御 +3，魔法防御 +3，生命 +6
  //   辅助材料：最多放 5 个【兵组强化】里带 upgrade 配置的道具（见 item.js），可以重复放同名道具，升级时消耗：
  //     数值类（upgrade.stats）放几个加几次；技能类（upgrade.skill）同名技能只学会 1 个，不同名的都能学会
  //     道具等级限制：道具有等级（property.level）时，不能超过兵组当前等级（Lv.1 兵只能用 1 级道具，
  //     Lv.2 兵能用 1~2 级……）；没有等级的强化道具不受限制
  //   升级费用：财富，第 N 次升级 = 50×N（Lv.1→2 要 50，Lv.2→3 要 100，Lv.3→4 要 150……）
  //   确认后立即扣财富、生效并存档

  static UPGRADE_MAX_MATERIALS = 5;
  static UPGRADE_WEALTH_STEP = 50;

  /** 从当前等级升一级要花的财富：第 N 次升级（当前 Lv.N）= 50×N */
  _getUpgradeCost(level) {
    return { wealth: UnitDetailPage.UPGRADE_WEALTH_STEP * Math.max(1, level) };
  }

  /** 财富够不够付这次升级 */
  _canAffordUpgrade(cost) {
    const res = this.saveData?.resource ?? {};
    return Object.entries(cost).every(([k, v]) => (Number(res[k]) || 0) >= v);
  }

  /** 当前兵组的存档数据（saveData.military 里的那一条） */
  _getSoldier() {
    const id = this.unitData?.id;
    return id != null ? this.saveData?.military?.[id] ?? null : null;
  }

  /** 等级上限 = 当前时代 order + 1 */
  _getLevelCap() {
    const eraKey = this.saveData?.process?.era ?? 'primitive';
    return (ERA[eraKey]?.order ?? 1) + 1;
  }

  /** 兵组升级从哪个时代开始开放（ERA 的 key） */
  static UPGRADE_UNLOCK_ERA = 'asiaMinor';

  /** 兵组升级是否已经开放：当前时代达到 UPGRADE_UNLOCK_ERA（小亚细亚之战）才行 */
  _isUpgradeUnlocked() {
    const cur = ERA[this.saveData?.process?.era ?? 'primitive']?.order ?? 1;
    const need = ERA[UnitDetailPage.UPGRADE_UNLOCK_ERA]?.order ?? 1;
    return cur >= need;
  }

  /** 物品能不能作为这个兵组的升级材料：{ ok, reason } */
  _checkUpgradeMaterial(id) {
    const up = ITEM[id]?.upgrade;
    if (!up) return { ok: false, reason: '不能作为升级材料' };
    if (typeof up.filter === 'function' && !up.filter(this.template)) {
      return { ok: false, reason: up.filter_info ?? '这个兵组不能使用' };
    }
    // 道具等级不能超过兵组当前等级；没有等级的道具不受限制
    const itemLv = Number(ITEM[id]?.property?.level) || 0;
    const unitLv = this._getSoldier()?.level ?? 1;
    if (itemLv > unitLv) return { ok: false, reason: `需要兵组达到 Lv.${itemLv}` };
    return { ok: true, reason: '' };
  }

  /**
   * 计算这次升级的收益：{ stats: { 属性key: 增加值 }, skills: [{ key, owned }], raceRules: [{ name, info }] }
   * skills 里 owned = 兵组已经学会过这个技能（升级后不会重复获得）
   * stats 已经套用了种族的升级规则（race.js upgrade_mods），raceRules 是对这个兵组生效的种族规则说明
   */
  _calcUpgradeGain(soldier, focus, materials) {
    const stats = {};
    const add = (k, v) => { stats[k] = (stats[k] ?? 0) + v; };
    add(focus === 'magic' ? 'spell_attack' : 'physical_attack', 3);
    add('physical_defense', 3);
    add('magic_defense', 3);
    add('hp', 6);

    const skills = [];
    for (const id of materials) {
      const up = ITEM[id]?.upgrade;
      if (!up) continue;
      for (const [k, v] of Object.entries(up.stats ?? {})) add(k, v);
      if (up.skill && !skills.some(s => s.key === up.skill)) {
        skills.push({ key: up.skill, owned: !!(soldier?.learnedSkills?.[up.skill] || soldier?.ability?.[up.skill]) });
      }
    }
    // 区域加成：远程类兵组升级时酸毒攻击额外 +N（已建成区域的 effect.normal.ranged_upgrade_acid，如羽蛇神庙 +1）
    const regionRules = [];
    if (this.template?.type === 'ranged') {
      const acid = game.getRegionNormalSum(this.saveData, 'ranged_upgrade_acid');
      if (acid.total > 0) {
        add('acid_attack', acid.total);
        const names = [...new Set(acid.parts.map(p => p.source))].join('、');
        regionRules.push({ name: names, info: `远程类兵组升级时酸毒攻击额外+${acid.total}` });
      }
    }
    // 种族 / 子种族的升级规则：额外属性、属性转移（如石灵：升级的生命改为一半加到护甲上）
    const race = applyRaceUpgradeMods(stats, this.saveData?.race, this.saveData?.subRace, this.template?.type);
    return { stats: race.stats, skills, raceRules: [...race.applied, ...regionRules] };
  }

  /** 颜色字符串 '#rrggbb' → 0xrrggbb（Phaser 图形用） */
  static _hex(c) { return parseInt(c.slice(1), 16); }

  /**
   * 培养页用到的道具图标（item_${id} 纹理，和仓库 / 副本界面共用缓存）：
   * 还没加载的先加载，加载完重新渲染一次培养页；已经全部就绪返回 true
   */
  _ensureUpgradeItemTextures() {
    const bag = this.saveData?.item ?? {};
    this._upItemTried ??= new Set();
    const need = ITEM_ORDER.filter(id => ITEM[id]?.upgrade && ITEM[id]?.image
      && ((Number(bag[id]) || 0) > 0 || this._upgradeState?.materials.includes(id))
      && !this.scene.textures.exists(`item_${id}`) && !this._upItemTried.has(id));
    if (need.length === 0) return true;
    need.forEach(id => { this._upItemTried.add(id); this.scene.load.image(`item_${id}`, ITEM[id].image); });
    this.scene.load.once('complete', () => { if (!this._destroyed) this._rerenderUpgradeTab(); });
    this.scene.load.start();
    return false;
  }

  /** 道具图标（纹理没有就返回 null，由调用方用文字兜底） */
  _addItemIcon(id, x, y, size) {
    const key = `item_${id}`;
    if (!this.scene.textures.exists(key)) return null;
    return game.addFittedImage(this.scene, x, y, key, size, size);
  }

  /**
   * 画布按钮：圆角底 + 文字。style：'primary'（深蓝）/ 'gray'（灰，不可点）/ 'cancel'（灰，可点）
   * 返回 [背景, 文字]，调用方自己 add 进容器
   */
  _makeCanvasBtn(x, y, w, h, label, style, onClick, fontSize = 17) {
    // primary 蓝底；danger 红底（如【遣散】）；gray 灰底不可点；其他（cancel）灰底可点
    const fill = style === 'primary' ? 0x2b4878 : style === 'danger' ? 0xc0392b : 0xa8a090;
    const stroke = style === 'primary' ? 0x1a2d50 : style === 'danger' ? 0x8e2a1f : 0x8a826e;
    const g = this.scene.add.graphics();
    g.fillStyle(fill, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, 6);
    g.lineStyle(2, stroke, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 6);
    const txt = this.scene.add.text(x, y, label, {
      fontSize: `${fontSize}px`, color: style === 'gray' ? '#eeeeee' : '#ffffff', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    const hit = this.scene.add.rectangle(x, y, w, h, 0xffffff, 0);
    if (style !== 'gray' && onClick) {
      hit.setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => { g.setAlpha(0.85); });
      hit.on('pointerout', () => { g.setAlpha(1); });
      hit.on('pointerdown', () => onClick());
    }
    return [g, txt, hit];
  }

  /** 圆角框（浅羊皮纸底 + 金边），返回 graphics */
  _makeCanvasBox(x, y, w, h, { fill = 0xf5e8c8, fillAlpha = 0.35, stroke = 0xb8963e, strokeAlpha = 0.5, lineW = 1, r = 6 } = {}) {
    const g = this.scene.add.graphics();
    g.fillStyle(fill, fillAlpha).fillRoundedRect(x, y, w, h, r);
    g.lineStyle(lineW, stroke, strokeAlpha).strokeRoundedRect(x, y, w, h, r);
    return g;
  }

  _renderUpgradeTab() {
    this._clearUpgradeScroll();
    const root = this._infoContainer;
    const soldier = this._getSoldier();
    if (!soldier) {
      root.add(this.scene.add.text(0, 0, '找不到这个兵组的数据', {
        fontSize: '16px', color: '#8a7a5a', padding: { top: 4 },
      }).setOrigin(0.5));
      return;
    }
    // 底部固定区（不随内容滚动，保证一定在屏幕里）：从下往上依次是【遣散】、【升级】、升级消耗
    const H2 = this._h / 2;
    const DISMISS_Y = H2 - 46;
    const UP_Y = DISMISS_Y - 56;
    const COST_Y = UP_Y - 40;
    this._addDismissButton(root, soldier, DISMISS_Y);

    // 还没到开放升级的时代：只显示提示（遣散照常可用）
    if (!this._isUpgradeUnlocked()) {
      const eraName = ERA[UnitDetailPage.UPGRADE_UNLOCK_ERA]?.name ?? '';
      root.add(this._sectionTitle('兵组升级', -this._h / 2 + 20));
      root.add(this.scene.add.text(0, -40, '🔒', {
        fontSize: '40px', padding: { top: 6 },
      }).setOrigin(0.5));
      root.add(this.scene.add.text(0, 16, `进入【${eraName}】后解锁兵组升级`, {
        fontSize: '18px', color: '#6b4c1e', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5));
      return;
    }
    // 可滚动的内容区：等级 / 升级倾向 / 辅助材料 / 本次升级效果，太长时鼠标滚轮上下滚动
    const c = this.scene.add.container(0, 0);
    root.addAt(c, 0);
    // 升级倾向 / 已放入的材料：切换页签、重新渲染时保留，升级完成后清空
    this._upgradeState ??= { focus: 'physical', materials: [] };
    const state = this._upgradeState;
    const MAX = UnitDetailPage.UPGRADE_MAX_MATERIALS;
    this._ensureUpgradeItemTextures();   // 道具图标没加载的先加载，加载完会自动重新渲染

    const level = soldier.level ?? 1;
    const cap = this._getLevelCap();
    const atCap = level >= cap;
    const gain = this._calcUpgradeGain(soldier, state.focus, state.materials);
    const cost = this._getUpgradeCost(level);
    const affordable = this._canAffordUpgrade(cost);

    const W = this._INFO_W - 40;
    const L = -W / 2;
    let y = -this._h / 2 + 20;
    const txt = (x, ty, s, style, ox = 0, oy = 0) => {
      const t = this.scene.add.text(x, ty, s, { padding: { top: 4 }, ...style }).setOrigin(ox, oy);
      c.add(t);
      return t;
    };
    const hint = (s, color = '#8a7a5a', align = 'left') => {
      const t = align === 'center'
        ? txt(0, y, s, { fontSize: '12px', color }, 0.5, 0)
        : txt(L, y, s, { fontSize: '12px', color }, 0, 0);
      return t;
    };

    // ── 等级 ──
    c.add(this._sectionTitle('兵组升级', y));
    y += 34;
    c.add(this._makeCanvasBox(L, y, W, 50));
    txt(L + 14, y + 25, '当前等级', { fontSize: '15px', color: '#6b4c1e' }, 0, 0.5);
    const capT = txt(W / 2 - 14, y + 27, ` / 上限 Lv.${cap}`, { fontSize: '14px', color: '#8a7a5a' }, 1, 0.5);
    txt(capT.x - capT.width, y + 25, `Lv.${level}`, { fontSize: '24px', color: '#2c1a00', fontStyle: 'bold' }, 1, 0.5);
    y += 62;

    // ── 升级倾向 ──
    c.add(this._sectionTitle('升级倾向', y));
    y += 34;
    const FB_GAP = 12, FB_W = (W - FB_GAP) / 2, FB_H = 64;
    [['physical', '物理', '物理攻击 +3'], ['magic', '魔法', '魔法攻击 +3']].forEach(([key, label, sub], i) => {
      const on = state.focus === key;
      const bx = L + i * (FB_W + FB_GAP);
      const box = this._makeCanvasBox(bx, y, FB_W, FB_H, {
        fill: on ? 0xe6c77a : 0xfffdf6, fillAlpha: on ? 1 : 0.7,
        stroke: on ? 0x8a6a2a : 0xc9a86a, strokeAlpha: 1, lineW: 2,
      });
      c.add(box);
      txt(bx + FB_W / 2, y + 24, label, { fontSize: '17px', color: on ? '#2c1a00' : '#6b4c1e', fontStyle: 'bold' }, 0.5, 0.5);
      txt(bx + FB_W / 2, y + 46, sub, { fontSize: '12px', color: '#8a6a2e' }, 0.5, 0.5);
      const hit = this.scene.add.rectangle(bx + FB_W / 2, y + FB_H / 2, FB_W, FB_H, 0xffffff, 0)
        .setInteractive({ useHandCursor: !on });
      if (!on) {
        hit.on('pointerover', () => box.setAlpha(0.8));
        hit.on('pointerout', () => box.setAlpha(1));
        hit.on('pointerdown', () => { state.focus = key; this._rerenderUpgradeTab(); });
      }
      c.add(hit);
    });
    y += FB_H + 6;
    hint('每升一级：所选的攻击 +3，物理防御 +3，魔法防御 +3，生命 +6');
    y += 24;

    // ── 辅助材料 ──
    c.add(this._sectionTitle(`辅助材料（${state.materials.length}/${MAX}）`, y));
    y += 34;
    const SW = 72, SH = 88, SG = 10;
    const sx0 = -((MAX * SW + (MAX - 1) * SG) / 2);
    for (let i = 0; i < MAX; i++) {
      const id = state.materials[i];
      const sx = sx0 + i * (SW + SG);
      const box = id
        ? this._makeCanvasBox(sx, y, SW, SH, { fill: 0xfffdf6, fillAlpha: 1, stroke: 0xb8963e, strokeAlpha: 1, lineW: 2 })
        : this._makeCanvasBox(sx, y, SW, SH, { fill: 0xfffdf6, fillAlpha: 0.5, stroke: 0xc9b07a, strokeAlpha: 0.9, lineW: 2 });
      c.add(box);
      if (id) {
        const icon = this._addItemIcon(id, sx + SW / 2, y + 34, 44);
        if (icon) c.add(icon);
        txt(sx + SW / 2, y + SH - 8, ITEM[id]?.name ?? id, {
          fontSize: '11px', color: '#2c1a00', align: 'center', wordWrap: { width: SW - 6, useAdvancedWrap: true },
        }, 0.5, 1);
      } else {
        txt(sx + SW / 2, y + 36, '+', { fontSize: '28px', color: '#c9a86a' }, 0.5, 0.5);
        txt(sx + SW / 2, y + 62, '放入材料', { fontSize: '11px', color: '#9a8a6a' }, 0.5, 0.5);
      }
      const hit = this.scene.add.rectangle(sx + SW / 2, y + SH / 2, SW, SH, 0xffffff, 0)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => box.setAlpha(0.75));
      hit.on('pointerout', () => box.setAlpha(1));
      // 点格子：空格 = 放入材料；已放材料的格子 = 打开选择界面更换这一格（移除要点右上角的 ×）
      hit.on('pointerdown', () => this._showMaterialPicker(id ? i : null));
      c.add(hit);

      // 已放材料的格子右上角的 ×：点了才移除（叠在格子上面，点 × 不会触发更换）
      if (id) {
        const XR = 9, xx = sx + SW - 2, xy = y + 2;
        const xBg = this.scene.add.circle(xx, xy, XR, 0xc0392b, 1).setStrokeStyle(1.5, 0xffffff, 1);
        const xTxt = txt(xx, xy, '×', { fontSize: '14px', color: '#ffffff', fontStyle: 'bold', padding: { top: 2 } }, 0.5, 0.5);
        c.add(xBg);
        c.bringToTop(xTxt);
        const xHit = this.scene.add.circle(xx, xy, XR + 3, 0xffffff, 0).setInteractive({ useHandCursor: true });
        xHit.on('pointerover', () => { xBg.setScale(1.15); xTxt.setScale(1.15); });
        xHit.on('pointerout', () => { xBg.setScale(1); xTxt.setScale(1); });
        xHit.on('pointerdown', () => { state.materials.splice(i, 1); this._rerenderUpgradeTab(); });
        c.add(xHit);
      }
    }
    y += SH + 14;

    // ── 本次升级效果 ──
    c.add(this._sectionTitle('本次升级效果', y));
    y += 34;
    const order = [...ALL_STAT_KEYS, ...Object.keys(gain.stats).filter(k => !ALL_STAT_KEYS.includes(k))];
    const statKeys = order.filter(k => gain.stats[k]);
    const ROW = 26, BP = 10, COL_GAP = 36;
    const statRows = Math.ceil(statKeys.length / 2);
    const boxH = BP * 2 + (statRows + gain.skills.length) * ROW;
    c.add(this._makeCanvasBox(L, y, W, boxH));
    const colW = (W - BP * 2 - COL_GAP) / 2;
    statKeys.forEach((k, i) => {
      const cx = L + BP + 4 + (i % 2) * (colW + COL_GAP);
      const cy = y + BP + Math.floor(i / 2) * ROW + ROW / 2;
      txt(cx, cy, MILITARY_TRANSLATE[k] ?? k, { fontSize: '14px', color: '#6b4c1e' }, 0, 0.5);
      txt(cx + colW - 8, cy, `+${gain.stats[k]}`, { fontSize: '14px', color: '#2f7a2f', fontStyle: 'bold' }, 1, 0.5);
    });
    gain.skills.forEach((sk, i) => {
      const cy = y + BP + (statRows + i) * ROW + ROW / 2;
      const nm = MILITARY_SKILL[sk.key]?.name ?? sk.key;
      if (sk.owned) {
        txt(L + BP + 4, cy, `技能【${nm}】已经学会，不会重复获得`, { fontSize: '14px', color: '#8a7a5a' }, 0, 0.5);
      } else {
        const a = txt(L + BP + 4, cy, '学会技能 ', { fontSize: '14px', color: '#6b4c1e' }, 0, 0.5);
        txt(a.x + a.width, cy, `【${nm}】`, { fontSize: '14px', color: '#2b4878', fontStyle: 'bold' }, 0, 0.5);
      }
    });
    y += boxH + 8;
    // 种族升级规则的说明（只列对这个兵组生效的），例如“亡灵 · 冤魂女爵：不加物理防御；……”
    gain.raceRules.forEach(({ name, info }) => {
      const t = txt(L + 4, y, `${name}：${info}`, {
        fontSize: '13px', color: '#8a5a1e', wordWrap: { width: W - 8, useAdvancedWrap: true },
      }, 0, 0);
      y += t.height + 2;
    });
    y += 6;

    // ── 滚动：内容超出可视区（底部固定区上方）时用鼠标滚轮滚动 ──
    const viewTop = -H2 + 10;
    const viewBottom = COST_Y - 22;
    this._setupUpgradeScroll(c, viewTop, viewBottom, y + 10);

    // ── 升级消耗（到上限后不显示，固定区）──
    if (!atCap) {
      const have = Number(this.saveData?.resource?.wealth) || 0;
      const parts = [
        ['升级消耗：', { fontSize: '15px', color: '#6b4c1e' }],
        [`财富 ×${cost.wealth}`, { fontSize: '15px', color: affordable ? '#2c1a00' : '#c0392b', fontStyle: 'bold' }],
        [`（当前 ${have}）`, { fontSize: '12px', color: '#9a8a6a' }],
      ].map(([s, st]) => {
        const t = this.scene.add.text(0, COST_Y, s, { padding: { top: 4 }, ...st }).setOrigin(0, 0.5);
        root.add(t);
        return t;
      });
      const total = parts.reduce((sum, t) => sum + t.width, 0);
      let px = -total / 2;
      parts.forEach(t => { t.setX(px); px += t.width; });
    }

    // ── 升级按钮（固定区）──
    const canUp = !atCap && affordable;
    const label = atCap ? '已达等级上限' : (affordable ? `升级到 Lv.${level + 1}` : '财富不足');
    root.add(this._makeCanvasBtn(0, UP_Y, 200, 44, label, canUp ? 'primary' : 'gray', () => this._confirmUpgrade()));
  }

  /**
   * 升级页内容区的滚动：内容高度超过 [viewTop, viewBottom] 时加遮罩 + 鼠标滚轮滚动 + 右侧滚动条。
   * 坐标都是 _infoContainer 里的本地坐标（root 在屏幕中心，_infoContainer 只在 x 方向偏移）。
   */
  _setupUpgradeScroll(c, viewTop, viewBottom, contentBottom) {
    const viewH = viewBottom - viewTop;
    const maxScroll = Math.max(0, contentBottom - viewBottom);
    if (maxScroll <= 0 || viewH <= 0) return;

    const { width, height } = this.scene.scale;
    const info = this._infoContainer;
    const worldX = width / 2 + info.x;          // _infoContainer 中心的屏幕 x
    const worldTop = this.root.y + viewTop;       // 根容器中心的屏幕 y + 本地坐标
    const W = this._INFO_W;
    const g = this.scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xffffff).fillRect(worldX - W / 2, worldTop, W, viewH);
    c.setMask(g.createGeometryMask());
    this._upScroll = { maskGfx: g, handler: null };

    // 滚动条
    const trackX = W / 2 - 14;
    const track = this.scene.add.rectangle(trackX, viewTop + viewH / 2, 4, viewH, 0x8a6a2a, 0.2);
    const thumbH = Math.max(30, viewH * viewH / (viewH + maxScroll));
    const thumb = this.scene.add.rectangle(trackX, viewTop + thumbH / 2, 4, thumbH, 0xb8963e, 0.9);
    info.add([track, thumb]);

    let scrollY = 0;
    const setScroll = (v) => {
      scrollY = Math.max(0, Math.min(maxScroll, v));
      c.setY(-scrollY);
      thumb.setY(viewTop + thumbH / 2 + (viewH - thumbH) * (scrollY / maxScroll));
    };
    const handler = (ptr, objs, dx, dy) => {
      if (this._destroyed || this.currentTab !== 'equip' || !c.active) return;
      // 只在信息区范围内滚动（不影响别的弹窗）
      if (Math.abs(ptr.x - worldX) > W / 2 || ptr.y < worldTop || ptr.y > worldTop + viewH) return;
      if (this._upModal) return; // 弹窗打开时不滚动
      setScroll(scrollY + dy * 0.5);
    };
    this.scene.input.on('wheel', handler);
    this._upScroll.handler = handler;
  }

  /** 清理升级页的滚轮监听 / 遮罩（重绘、切页签、关闭详情页时调用） */
  _clearUpgradeScroll() {
    if (!this._upScroll) return;
    if (this._upScroll.handler) this.scene.input.off('wheel', this._upScroll.handler);
    this._upScroll.maskGfx?.destroy();
    this._upScroll = null;
  }

  // ── 遣散 ───────────────────────────────────────
  // 遣散后兵组直接移除，不返还人口；返还财富 = 5 ×（等级 - 1）：Lv.1 不返还，Lv.2 返还 5，Lv.3 返还 10，Lv.4 返还 15……
  static DISMISS_WEALTH_STEP = 5;

  _getDismissRefund(level) {
    return UnitDetailPage.DISMISS_WEALTH_STEP * Math.max(0, (level ?? 1) - 1);
  }

  /**
   * 不能遣散的原因（可以遣散返回 null）：兵组身上还有任务时不能遣散——
   *   · 行动中（currentStatus，例如探索地形 / 探索周边 / 开拓远方 / 征集资源）
   *   · 本回合行动列表里有它的任务（例如学派学习技能，行动条目里写的 soldier / soldierId 是它）
   *   · 驻扎在地图格点上（格点的 soldier 是它，例如停在野地上的移民星舟）
   */
  _getDismissBlockReason(soldier, id = this.unitData?.id) {
    if (!soldier) return '找不到兵组';
    if (soldier.currentStatus) return '行动中，无法遣散';
    const lists = this.saveData?.actionList ?? {};
    for (const group of Object.values(lists)) {
      for (const a of Object.values(group ?? {})) {
        if (a && (a.soldier === id || a.soldierId === id)) return '执行任务中，无法遣散';
      }
    }
    for (const g of Object.values(this.saveData?.map?.grids ?? {})) {
      if (g?.soldier === id) return '驻扎中，无法遣散';
    }
    return null;
  }

  /** 升级页底部的红底白字【遣散】按钮；有任务的兵组按钮置灰并显示原因 */
  _addDismissButton(root, soldier, y) {
    const block = this._getDismissBlockReason(soldier);
    root.add(this._makeCanvasBtn(0, y, 200, 44, block ?? '遣散', block ? 'gray' : 'danger',
      () => this._confirmDismiss(), block ? 15 : 17));
  }

  _confirmDismiss() {
    const soldier = this._getSoldier();
    if (this._getDismissBlockReason(soldier)) return;
    const refund = this._getDismissRefund(soldier.level ?? 1);
    const W = 380, H = 220;
    const { panel, close } = this._openUpgradeModal(W, H);
    const line = (y, s, style) => panel.add(this.scene.add.text(0, y, s, {
      fontSize: '15px', color: '#2c1a00', align: 'center', padding: { top: 4 },
      wordWrap: { width: W - 40, useAdvancedWrap: true }, ...style,
    }).setOrigin(0.5));
    line(-H / 2 + 26, '遣散兵组', { fontSize: '18px', fontStyle: 'bold' });
    line(-36, `${this.template?.name ?? ''} Lv.${soldier.level ?? 1}`, { fontStyle: 'bold' });
    line(-8, refund > 0 ? `遣散后不返还人口，将返还${refund}财富` : '遣散后不返还人口', { color: '#8a3a1e' });
    line(20, '是否确认遣返？');
    panel.add(this._makeCanvasBtn(-70, H / 2 - 36, 120, 40, '确认', 'danger', () => { close(); this._doDismiss(); }, 16));
    panel.add(this._makeCanvasBtn(70, H / 2 - 36, 120, 40, '取消', 'cancel', close, 16));
  }

  _doDismiss() {
    const id = this.unitData?.id;
    const soldier = this._getSoldier();
    // 弹窗期间状态可能变化，再校验一次
    const block = this._getDismissBlockReason(soldier, id);
    if (block) { game.showTips(this.scene, block); this._rerenderUpgradeTab(); return; }
    const refund = this._getDismissRefund(soldier.level ?? 1);
    const name = this.template?.name ?? '兵组';

    delete this.saveData.military[id];
    // 地图上驻扎着这个兵组的格点（例如移民星舟停留的野地）清掉 soldier 字段，格点本身保留
    for (const g of Object.values(this.saveData.map?.grids ?? {})) {
      if (g?.soldier === id) delete g.soldier;
    }
    if (refund > 0) {
      const res = this.saveData.resource ?? (this.saveData.resource = {});
      res.wealth = (Number(res.wealth) || 0) + refund;
    }

    saveSystem.save();
    this.scene.topInfoBar?.refresh?.();
    this.scene.mapView?.refreshMap?.(this.saveData.map);
    game.showTips(this.scene, refund > 0 ? `已遣散${name}，返还${refund}财富` : `已遣散${name}`);
    this.destroy();
    // 兵力表监听这个事件重新绘制卡片（同升级后的刷新）
    this.scene.events.emit('soldier_upgraded', id);
  }

  _rerenderUpgradeTab() {
    if (this._destroyed || this.currentTab !== 'equip') return;
    this._clearUpgradeScroll();
    this._infoContainer.removeAll(true);
    this._renderEquipTab();
  }

  /**
   * 画布弹窗：全屏半透明遮罩（挡住下层点击，点空白处关闭）+ 居中面板 + 右上角 ×。
   * 返回 { panel, w, h, close }，panel 是以面板中心为原点的容器
   */
  _openUpgradeModal(w, h) {
    this._closeUpgradeModal();
    const { width, height } = this.scene.scale;
    const DEPTH = DETAIL_DEPTH + 30;
    const overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.45)
      .setDepth(DEPTH).setInteractive();
    const panel = this.scene.add.container(width / 2, height / 2).setDepth(DEPTH + 1);
    const bg = this._makeCanvasBox(-w / 2, -h / 2, w, h, { fill: 0xfaf5e6, fillAlpha: 1, stroke: 0xc9a86a, strokeAlpha: 1, r: 10 });
    // 面板本身也要能接住点击，避免点到面板空白处被当成点遮罩而关闭
    const block = this.scene.add.rectangle(0, 0, w, h, 0xffffff, 0).setInteractive();
    panel.add([bg, block]);
    // 关闭时要执行的清理（如滚轮监听），由调用方通过 onClose 注册
    const cleanups = [];
    const onClose = (fn) => cleanups.push(fn);
    const close = () => {
      for (const fn of cleanups.splice(0)) fn();
      overlay.destroy();
      panel.destroy(true);
      if (this._upModal?.panel === panel) this._upModal = null;
    };
    overlay.on('pointerdown', close);
    const x = this.scene.add.text(w / 2 - 18, -h / 2 + 16, '×', {
      fontSize: '26px', color: '#8a6a2e', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    x.on('pointerdown', close);
    panel.add(x);
    this._upModal = { panel, close };
    return { panel, w, h, close, onClose, closeBtn: x };
  }

  _closeUpgradeModal() {
    this._upModal?.close();
    this._upModal = null;
  }

  /**
   * 选择辅助材料：列出仓库里所有能作为升级材料的道具（兵种不符合的置灰）。
   * replaceIndex 为空 = 点了空格，选中的道具放进新的一格；
   * replaceIndex 是数字 = 点了已放材料的格子，选中的道具换掉这一格里原来的材料
   */
  _showMaterialPicker(replaceIndex = null) {
    const state = this._upgradeState;
    const MAX = UnitDetailPage.UPGRADE_MAX_MATERIALS;
    const replacing = replaceIndex != null && state.materials[replaceIndex] != null;
    if (!replacing && state.materials.length >= MAX) return;
    const replacedId = replacing ? state.materials[replaceIndex] : null;
    const bag = this.saveData?.item ?? {};
    // 按 item.js 配置表的书写顺序（ITEM_ORDER）
    const ids = ITEM_ORDER.filter(id => ITEM[id]?.upgrade && (Number(bag[id]) || 0) > 0);

    const W = 460, ROW_H = 70, ROW_GAP = 8, HEAD = 56, PAD = 20;
    // 列表总高度；弹窗高度最多到屏幕高度 - 120，超出部分在列表区里滚动查看
    const listH = ids.length === 0 ? 0 : ids.length * (ROW_H + ROW_GAP) - ROW_GAP;
    const { width: SCR_W, height: SCR_H } = this.scene.scale;
    const viewH = ids.length === 0 ? 0 : Math.min(listH, SCR_H - 120 - HEAD - PAD);
    const H = ids.length === 0 ? 150 : HEAD + viewH + PAD;
    const { panel, close, onClose, closeBtn } = this._openUpgradeModal(W, H);
    const add = (o) => { panel.add(o); return o; };
    add(this.scene.add.text(0, -H / 2 + 26, replacing ? '更换辅助材料' : '选择辅助材料', {
      fontSize: '18px', color: '#2c1a00', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));

    if (ids.length === 0) {
      add(this.scene.add.text(0, 18, '仓库里没有可以用于升级的【兵组强化】道具', {
        fontSize: '14px', color: '#9a8a6a', padding: { top: 4 },
      }).setOrigin(0.5));
      return;
    }

    const RW = W - PAD * 2;
    // 列表放进单独的容器，用遮罩裁到可视区域；滚动时只移动这个容器
    const list = this.scene.add.container(0, 0);
    add(list);
    const viewTopLocal = -H / 2 + HEAD;              // 可视区域顶部（面板内坐标）
    const viewTopWorld = SCR_H / 2 + viewTopLocal;   // 可视区域顶部（屏幕坐标，面板在屏幕正中）
    const maxScroll = Math.max(0, listH - viewH);
    let scrollY = 0;
    // 点击是否落在可视区域内（遮罩只管显示，不管点击，滚出去的行仍然能被点到，要自己挡掉）
    const inView = (p) => p.y >= viewTopWorld && p.y <= viewTopWorld + viewH;
    const inPanel = (p) => Math.abs(p.x - SCR_W / 2) <= W / 2 && Math.abs(p.y - SCR_H / 2) <= H / 2;
    if (maxScroll > 0) {
      const maskG = this.scene.make.graphics({ add: false });
      maskG.fillStyle(0xffffff).fillRect(SCR_W / 2 - W / 2, viewTopWorld, W, viewH);
      list.setMask(maskG.createGeometryMask());
      onClose(() => maskG.destroy());
    }

    ids.forEach((id, i) => {
      const def = ITEM[id];
      const owned = Number(bag[id]) || 0;
      const placed = state.materials.filter(m => m === id).length;
      const check = this._checkUpgradeMaterial(id);
      // 更换时，和这一格当前材料同名的道具：蓝色边框标出来，淡化且不能点（换成同名没有意义）
      const isCurrent = replacing && id === replacedId;
      const usable = !isCurrent && check.ok && owned - placed > 0;
      const top = -H / 2 + HEAD + i * (ROW_H + ROW_GAP);
      const L = -RW / 2;

      const row = this.scene.add.container(0, 0);
      const box = this._makeCanvasBox(L, top, RW, ROW_H, {
        fill: usable ? 0xfffdf6 : 0xefe8d8, fillAlpha: 1,
        stroke: isCurrent ? 0x2e86de : 0xd8c69a, strokeAlpha: 1, lineW: isCurrent ? 3 : 1,
      });
      row.add(box);
      const icon = this._addItemIcon(id, L + 32, top + ROW_H / 2, 44);
      if (icon) row.add(icon);
      const tx = L + 64;
      const nameT = this.scene.add.text(tx, top + 8, def.name, {
        fontSize: '15px', color: '#2c1a00', fontStyle: 'bold', padding: { top: 4 },
      });
      row.add(nameT);
      row.add(this.scene.add.text(tx, top + 30, def.info ?? '', {
        fontSize: '12px', color: '#6b4c1e', padding: { top: 2 },
        wordWrap: { width: RW - 64 - 80, useAdvancedWrap: true },
      }));
      if (!check.ok) {
        // 不能用的原因：红字，跟在名字后面
        row.add(this.scene.add.text(nameT.x + nameT.width + 10, top + 10, check.reason, {
          fontSize: '12px', color: '#c0392b', padding: { top: 4 },
        }));
      }
      row.add(this.scene.add.text(-L - 12, top + ROW_H / 2, placed > 0 ? `拥有 ${owned}\n已放入 ${placed}` : `拥有 ${owned}`, {
        fontSize: '13px', color: '#8a6a2e', align: 'right', lineSpacing: 2, padding: { top: 4 },
      }).setOrigin(1, 0.5));
      if (!usable) row.setAlpha(0.6);
      list.add(row);

      if (usable) {
        const hit = this.scene.add.rectangle(0, top + ROW_H / 2, RW, ROW_H, 0xffffff, 0)
          .setInteractive({ useHandCursor: true });
        hit.on('pointerover', () => box.setAlpha(0.7));
        hit.on('pointerout', () => box.setAlpha(1));
        hit.on('pointerdown', (pointer) => {
          // 滚出可视区域的行：点在面板外就当作点遮罩（关闭），点在面板内就忽略
          if (!inView(pointer)) { if (!inPanel(pointer)) close(); return; }
          if (replacing) state.materials[replaceIndex] = id;
          else if (state.materials.length < MAX) state.materials.push(id);
          else return;
          close();
          this._rerenderUpgradeTab();
        });
        list.add(hit);
      }
    });

    if (maxScroll <= 0) return;

    // 列表向上滚时会压在右上角 × 下面，把 × 提到最上层，保证始终能点到
    panel.bringToTop(closeBtn);

    // ── 滚动条：可拖动滑块、点轨道跳转、鼠标滚轮 ──
    const TRACK_X = W / 2 - 10;
    const thumbH = Math.max(30, viewH * viewH / listH);
    const track = add(this.scene.add.rectangle(TRACK_X, viewTopLocal + viewH / 2, 8, viewH, 0x000000, 0.15)
      .setInteractive({ useHandCursor: true }));
    const thumb = add(this.scene.add.rectangle(TRACK_X, viewTopLocal + thumbH / 2, 8, thumbH, 0xb8963e, 1)
      .setInteractive({ useHandCursor: true, draggable: true }));
    const setScroll = (v) => {
      scrollY = Phaser.Math.Clamp(v, 0, maxScroll);
      list.y = -scrollY;
      thumb.y = viewTopLocal + thumbH / 2 + (viewH - thumbH) * (scrollY / maxScroll);
    };
    // 拖动滑块：按指针移动的距离换算成滚动量（不依赖容器内的 dragY 坐标）
    let dragStart = null;
    thumb.on('dragstart', (pointer) => { dragStart = { y: pointer.y, scroll: scrollY }; });
    thumb.on('drag', (pointer) => {
      if (!dragStart) return;
      setScroll(dragStart.scroll + (pointer.y - dragStart.y) * maxScroll / (viewH - thumbH));
    });
    thumb.on('dragend', () => { dragStart = null; });
    // 点轨道：滑块中心跳到点击位置
    track.on('pointerdown', (pointer) => {
      const ratio = (pointer.y - viewTopWorld - thumbH / 2) / (viewH - thumbH);
      setScroll(ratio * maxScroll);
    });
    // 鼠标滚轮：弹窗打开期间整屏都能滚这个列表，关闭时移除监听
    const onWheel = (pointer, objs, dx, dy) => setScroll(scrollY + dy * 0.6);
    this.scene.input.on('wheel', onWheel);
    onClose(() => this.scene.input.off('wheel', onWheel));
  }

  /** 升级确认：列出等级变化、财富消耗和要消耗的材料，确认后执行 */
  _confirmUpgrade() {
    const soldier = this._getSoldier();
    if (!soldier) return;
    const state = this._upgradeState;
    const level = soldier.level ?? 1;
    if (!this._isUpgradeUnlocked() || level >= this._getLevelCap()) return;
    const cost = this._getUpgradeCost(level);
    if (!this._canAffordUpgrade(cost)) return;

    const counts = {};
    state.materials.forEach(id => { counts[id] = (counts[id] ?? 0) + 1; });
    const matText = Object.entries(counts).map(([id, n]) => `${ITEM[id]?.name ?? id}×${n}`).join('、');

    const W = 380, H = 240;
    const { panel, close } = this._openUpgradeModal(W, H);
    const line = (y, s, style) => panel.add(this.scene.add.text(0, y, s, {
      fontSize: '15px', color: '#2c1a00', align: 'center', padding: { top: 4 },
      wordWrap: { width: W - 40, useAdvancedWrap: true }, ...style,
    }).setOrigin(0.5));
    line(-H / 2 + 26, '确认升级', { fontSize: '18px', fontStyle: 'bold' });
    line(-50, `${this.template?.name ?? ''} Lv.${level} → Lv.${level + 1}`, { fontStyle: 'bold' });
    line(-24, `升级倾向：${state.focus === 'magic' ? '魔法' : '物理'}`);
    line(2, `消耗：财富 ×${cost.wealth}`);
    line(28, matText ? `辅助材料：${matText}` : '没有放入辅助材料', { fontSize: '13px', color: '#6b4c1e' });
    panel.add(this._makeCanvasBtn(-70, H / 2 - 36, 120, 40, '确认', 'primary', () => { close(); this._doUpgrade(); }, 16));
    panel.add(this._makeCanvasBtn(70, H / 2 - 36, 120, 40, '取消', 'cancel', close, 16));
  }

  /** 执行升级：加属性、学技能、消耗材料、等级 +1、存档、刷新 */
  _doUpgrade() {
    const soldier = this._getSoldier();
    if (!soldier) return;
    const state = this._upgradeState;
    const level = soldier.level ?? 1;
    if (!this._isUpgradeUnlocked() || level >= this._getLevelCap()) return;
    const cost = this._getUpgradeCost(level);
    if (!this._canAffordUpgrade(cost)) {
      game.showTips(this.scene, '财富不足，无法升级');
      this._rerenderUpgradeTab();
      return;
    }

    // 材料再校验一次（数量够、兵种符合），不符合的直接剔除，不消耗
    const bag = this.saveData.item ?? (this.saveData.item = {});
    const used = {};
    const materials = state.materials.filter(id => {
      if (!this._checkUpgradeMaterial(id).ok) return false;
      if ((used[id] ?? 0) + 1 > (Number(bag[id]) || 0)) return false;
      used[id] = (used[id] ?? 0) + 1;
      return true;
    });

    const gain = this._calcUpgradeGain(soldier, state.focus, materials);
    soldier.stats ??= {};
    // 兵组属性只看存档自己的数值（没有的属性就是 0），所以从 0 开始加
    for (const [k, v] of Object.entries(gain.stats)) {
      soldier.stats[k] = (Number(soldier.stats[k]) || 0) + v;
    }

    // 学会技能：进入已学习技能池；主动技能携带未满 4 个时自动携带上
    soldier.learnedSkills ??= {};
    soldier.ability ??= {};
    const learned = [];
    for (const sk of gain.skills) {
      if (sk.owned) continue;
      soldier.learnedSkills[sk.key] = true;
      const isActive = (MILITARY_SKILL[sk.key]?.type ?? 'initiative') === 'initiative';
      const carried = Object.keys(soldier.ability).filter(k => soldier.ability[k]
        && (MILITARY_SKILL[k]?.type ?? 'initiative') === 'initiative').length;
      if (!isActive || carried < 4) soldier.ability[sk.key] = true;
      learned.push(MILITARY_SKILL[sk.key]?.name ?? sk.key);
    }

    // 消耗材料
    for (const [id, n] of Object.entries(used)) {
      bag[id] = (Number(bag[id]) || 0) - n;
      if (bag[id] <= 0) delete bag[id];
    }

    // 扣升级费用（财富）
    const res = this.saveData.resource ?? (this.saveData.resource = {});
    for (const [k, v] of Object.entries(cost)) res[k] = (Number(res[k]) || 0) - v;

    soldier.level = level + 1;
    this.unitData.level = soldier.level;
    this.unitData.current_stats = soldier.stats;
    this.unitData.current_ability = soldier.ability;
    this.unitData.current_learned_skills = soldier.learnedSkills;
    this._upgradeState = { focus: state.focus, materials: [] };

    saveSystem.save();
    this.scene.topInfoBar?.refresh?.();   // 顶部资源栏的财富立即更新
    this.scene.events.emit('soldier_upgraded', this.unitData.id);
    game.showTips(this.scene, `${this.template?.name ?? ''}升级到了 Lv.${soldier.level}`
      + (learned.length ? `，学会了【${learned.join('】【')}】` : ''));
    this._rerenderUpgradeTab();
  }

  // ── 训练 Tab ───────────────────────────────────
  _renderTrainTab() {
    const c = this._infoContainer;
    const W = this._INFO_W - 24;
    const H = this._h;
    const pad = 16;
    let y = -H / 2 + pad;
    const t = this.template;
    const training = t?.training ?? {};
    const saveData = this.saveData;
    const grids = saveData.map?.grids ?? {};

    // 当前选中的主城 gridId（用于人口消耗判断）
    // 存到实例字段，避免每次重新渲染训练 tab（如确认训练后刷新）时被重置
    let selectedMainGn = this._trainSelectedMainGn ?? null;

    // ── 科技要求 ──────────────────────────────────
    const filterTech = t?.filter?.tech ?? {};
    const unlocked = saveData.tech_tree?.unlocked ?? {};
    c.add(this.scene.add.text(-W / 2, y, '科技要求：', {
      fontSize: '14px', color: '#b8963e', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0, 0));
    y += 24;

    if (t?.disabled === true) {
      // 暂时关闭的兵种（MILITARY_UNIT 里 disabled: true）：无法解锁
      c.add(this.scene.add.text(-W / 2 + pad, y, '• 暂未开放', {
        fontSize: '14px', color: '#c0392b', padding: { top: 4 },
      }).setOrigin(0, 0));
      y += 22;
    } else if (Object.keys(filterTech).length === 0) {
      c.add(this.scene.add.text(-W / 2 + pad, y, '无', {
        fontSize: '14px', color: '#8a7a5a', padding: { top: 4 },
      }).setOrigin(0, 0));
      y += 22;
    } else {
      for (const techKey of Object.keys(filterTech)) {
        const techName = TECH_TREE[techKey]?.name ?? techKey;
        const met = !!unlocked[techKey];
        c.add(this.scene.add.text(-W / 2 + pad, y, `• ${techName}`, {
          fontSize: '14px', color: met ? '#3a7a3a' : '#c0392b', padding: { top: 4 },
        }).setOrigin(0, 0));
        y += 22;
      }
    }
    y += 10;

    // ── 资源要求 ──────────────────────────────────
    // 种族修正后的训练成本（钩子 train_unit）：显示、判断够不够、点确认时传给 train_soldier 事件
    // 扣除都用这一份 cost（gameScene.js 的 train_soldier 直接扣事件里带的 cost）
    const costInfo = applyRaceCostModsDetailed(
      'train_unit', training.cost ?? {}, saveData.race, saveData.subRace,
      { data: saveData, unitKey: this.unitKey }
    );
    const cost = costInfo.cost;
    const resource = saveData.resource ?? {};
    c.add(this.scene.add.text(-W / 2, y, '资源要求：', {
      fontSize: '14px', color: '#b8963e', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0, 0));
    y += 24;

    // 把 population 和其他资源分开
    const popAmount = cost.population ?? 0;
    const otherCost = Object.entries(cost).filter(([k]) => k !== 'population');

    // population 是否满足：若已有恢复的选中主城，直接计算；否则视为不满足
    // 只算【空闲人口】：被驻扎锁定的人口不能用于训练
    let popEnough = selectedMainGn
      ? game.getCityFreePopulation(saveData, selectedMainGn) >= popAmount
      : false;

    // population 行（如果有）
    let popText = null;
    let popRowY = y;
    if (popAmount > 0) {
      // 图标
      const iconKey = 'icon_population';
      let ix = -W / 2 + pad;
      if (this.scene.textures.exists(iconKey)) {
        c.add(this.scene.add.image(ix + 11, y + 11, iconKey).setDisplaySize(22, 22));
        ix += 26;
      }
      // 数量文字（颜色动态更新，初始颜色根据已恢复的选中状态计算）
      popText = this.scene.add.text(ix, y, `人口 ×${popAmount}`, {
        fontSize: '15px', color: popEnough ? '#3a7a3a' : '#c0392b', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0, 0);
      c.add(popText);

      // "选择"按钮
      const selBW = 70, selBH = 28;
      const selX = W / 2 - selBW / 2 - 4;
      const selBg = this.scene.add.image(selX, y + 11, 'common_btn').setDisplaySize(selBW, selBH)
        .setInteractive({ useHandCursor: true });
      const selTxt = this.scene.add.text(selX, y + 11, '选择', {
        fontSize: '13px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      c.add([selBg, selTxt]);

      // 选择后显示已选主城名的文字（若已恢复选中状态，初始就显示名字）
      const initialGnName = selectedMainGn ? (grids[selectedMainGn]?.name ?? selectedMainGn) : '';
      const selLabel = this.scene.add.text(selX - selBW / 2 - 8, y + 11, initialGnName, {
        fontSize: '13px', color: '#ffd700', padding: { top: 4 },
      }).setOrigin(1, 0.5);
      c.add(selLabel);

      selBg.on('pointerover', () => selBg.setAlpha(0.8));
      selBg.on('pointerout', () => selBg.setAlpha(1));
      selBg.on('pointerdown', () => selBg.setAlpha(0.6));
      selBg.on('pointerup', () => {
        selBg.setAlpha(1);
        this._showCitySelector(popAmount, grids, selectedMainGn, (gnId) => {
          selectedMainGn = gnId;
          this._trainSelectedMainGn = gnId;  // 同步到实例字段，跨渲染保持
          const gnName = grids[gnId]?.name ?? gnId;
          selLabel.setText(gnName);

          // 重新判断人口是否足够
          popEnough = game.getCityFreePopulation(saveData, gnId) >= popAmount;
          popText.setColor(popEnough ? '#3a7a3a' : '#c0392b');

          // 更新训练按钮状态
          refreshTrainBtn();
        });
      });

      y += 36;
    }

    // 其他资源行
    let nonPopAfford = true;
    if (otherCost.length === 0 && popAmount === 0) {
      c.add(this.scene.add.text(-W / 2 + pad, y, '无', {
        fontSize: '14px', color: '#8a7a5a', padding: { top: 4 },
      }).setOrigin(0, 0));
      y += 28;
    } else if (otherCost.length > 0) {
      let tx = -W / 2 + pad;
      for (const [resKey, amount] of otherCost) {
        const have = resource[resKey] ?? 0;
        const enough = have >= amount && have >= 0;
        if (!enough) nonPopAfford = false;

        const iconKey = `icon_${resKey}`;
        if (this.scene.textures.exists(iconKey)) {
          c.add(this.scene.add.image(tx + 11, y + 11, iconKey).setDisplaySize(22, 22));
          tx += 26;
        }
        const resText = this.scene.add.text(tx, y, `×${amount}`, {
          fontSize: '15px', color: enough ? '#2c1a00' : '#c0392b', fontStyle: 'bold', padding: { top: 4 },
        }).setOrigin(0, 0);
        c.add(resText);
        tx += resText.width + 14;
      }
      y += 32;
    }

    // 成本被种族修正过时，标出来源和原价
    if (costInfo.applied.length > 0) {
      const baseStr = Object.entries(training.cost ?? {})
        .map(([k, v]) => `${get.translation(k) || k}×${v}`).join(' ');
      c.add(this.scene.add.text(-W / 2 + pad, y - 6,
        `种族修正：${costInfo.applied.map(a => a.label).join('、')}（原：${baseStr || '无'}）`, {
          fontSize: '12px', color: '#3a6ea5', padding: { top: 4 },
        }).setOrigin(0, 0));
      y += 20;
    }

    // ── 回合数 ───────────────────────────────────
    // 区域加成：已建成区域的 effect.normal.train_round（如铁血要塞 -1）；
    // 基础回合 >= 1 的兵种最低保留 1 回合，基础为 0 的（如骷髅）保持不变
    const baseRound = training.round ?? 1;
    const roundMod = game.getRegionNormalSum(saveData, 'train_round');
    const round = baseRound >= 1 ? Math.max(1, baseRound + roundMod.total) : baseRound;
    const roundNote = round !== baseRound
      ? `（原 ${baseRound} 回合，${roundMod.parts.map(p => p.source).join('、')}）` : '';
    c.add(this.scene.add.text(-W / 2, y, `训练时间：${round} 回合${roundNote}`, {
      fontSize: '14px', color: '#6b4c1e', padding: { top: 4 },
    }).setOrigin(0, 0));
    y += 36;

    // ── 训练按钮（动态刷新） ───────────────────────
    // 暂时关闭的兵种（disabled: true）视为科技条件永远不满足
    const techMet = t?.disabled !== true && Object.keys(filterTech).every(k => !!unlocked[k]);
    const BW = 130, BH = 38;
    const btnBg = this.scene.add.image(0, y + BH / 2, 'common_btn').setDisplaySize(BW, BH).setAlpha(0.5);
    const btnTxt = this.scene.add.text(0, y + BH / 2, '训练', {
      fontSize: '17px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    c.add([btnBg, btnTxt]);

    const refreshTrainBtn = () => {
      const popOk = popAmount > 0 ? (popEnough && selectedMainGn !== null) : true;
      // canCreate === false 的兵种（例如骷髅）即使被别的途径打开了训练页，也不允许训练，
      // 这里作为兜底再拦一次（正常情况下这类兵种在图鉴里已经被过滤掉，走不到这个页面）。
      const canTrain = techMet && nonPopAfford && popOk && t?.canCreate !== false;
      btnBg.removeAllListeners();
      if (canTrain) {
        btnBg.setAlpha(1);
        btnBg.setInteractive({ useHandCursor: true });
        btnBg.on('pointerover', () => btnBg.setAlpha(0.8));
        btnBg.on('pointerout', () => btnBg.setAlpha(1));
        btnBg.on('pointerdown', () => btnBg.setAlpha(0.6));
        btnBg.on('pointerup', () => {
          btnBg.setAlpha(1);
          this._showTrainConfirm(cost, round, selectedMainGn);
        });
      } else {
        btnBg.setAlpha(0.5);
        btnBg.disableInteractive();
      }
    };

    // 初始渲染
    refreshTrainBtn();
  }

  // ── 主城选择小窗 ────────────────────────────────
  _showCitySelector(popNeeded, grids, initialSelected, onConfirm) {
    const { width, height } = this.scene.scale;
    const W = 300, DEPTH = DETAIL_DEPTH + 30;
    const cx = width / 2, cy = height / 2;

    // 找出所有 isMain 的主城
    const mainCities = Object.entries(grids)
      .filter(([, gn]) => gn.isMain)
      .map(([id, gn]) => ({
        id,
        name: gn.name ?? id,
        // 只显示 / 判断空闲人口（总人口 − 驻扎锁定）
        pop: game.getCityFreePopulation(this.scene.saveData, id),
        locked: game.getGarrisonLocked(this.scene.saveData, id).total,
      }));

    const H = Math.max(160, 70 + mainCities.length * 46 + 56);

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.55)
      .setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);

    const bg = this.scene.add.rectangle(0, 0, W, H, DETAIL_BG, 0.97)
      .setStrokeStyle(1.5, DETAIL_THEME, 0.6);
    modal.add(bg);

    modal.add(this.scene.add.text(0, -H / 2 + 22, '选择主城', {
      fontSize: '16px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));

    // 恢复上次选中状态
    let selected = initialSelected ?? null;
    const cityBgs = [];

    // 确认按钮（先创建占位引用，后面动态控制）
    const destroy = () => { modal.destroy(true); overlay.destroy(); };
    const btnY = H / 2 - 28;

    // 确认按钮：初始置灰
    const confirmBg = this.scene.add.image(-60, btnY, 'common_btn_green').setDisplaySize(100, 34).setAlpha(0.5);
    const confirmTxt = this.scene.add.text(-60, btnY, '确认', {
      fontSize: '15px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);

    const refreshConfirmBtn = () => {
      confirmBg.removeAllListeners();
      if (selected) {
        confirmBg.setAlpha(1);
        confirmBg.setInteractive({ useHandCursor: true });
        confirmBg.on('pointerover', () => confirmBg.setAlpha(0.8));
        confirmBg.on('pointerout', () => confirmBg.setAlpha(1));
        confirmBg.on('pointerdown', () => confirmBg.setAlpha(0.6));
        confirmBg.on('pointerup', () => { confirmBg.setAlpha(1); onConfirm(selected); destroy(); });
      } else {
        confirmBg.setAlpha(0.5);
        confirmBg.disableInteractive();
      }
    };
    refreshConfirmBtn();
    modal.add([confirmBg, confirmTxt]);

    mainCities.forEach(({ id, name, pop, locked }, i) => {
      const ry = -H / 2 + 56 + i * 46;
      const enough = pop >= popNeeded;
      const itemBg = this.scene.add.rectangle(0, ry, W - 24, 38,
        enough ? 0x1a2a1a : 0x2a1a1a, 0.9)
        .setStrokeStyle(1, enough ? 0x44aa44 : 0x444444, 1)
        .setInteractive({ useHandCursor: enough });

      const nameT = this.scene.add.text(-W / 2 + 20, ry, name, {
        fontSize: '15px', color: enough ? '#dddddd' : '#666666', padding: { top: 4 },
      }).setOrigin(0, 0.5);
      const popT = this.scene.add.text(W / 2 - 20, ry, `${locked > 0 ? '空闲人口' : '人口'}：${pop}${locked > 0 ? `（驻扎${locked}）` : ''}`, {
        fontSize: '13px', color: enough ? '#aaaaaa' : '#555555', padding: { top: 4 },
      }).setOrigin(1, 0.5);

      modal.add([itemBg, nameT, popT]);
      cityBgs.push({ id, itemBg, enough });

      if (enough) {
        itemBg.on('pointerover', () => { if (selected !== id) itemBg.setAlpha(0.75); });
        itemBg.on('pointerout', () => itemBg.setAlpha(1));
        itemBg.on('pointerdown', () => {
          if (selected === id) {
            // 再次点击已选主城 → 取消选中
            selected = null;
          } else {
            selected = id;
          }
          cityBgs.forEach(({ id: bid, itemBg: bb, enough: e }) => {
            if (!e) return;
            const isSelected = bid === selected;
            bb.setStrokeStyle(1, isSelected ? DETAIL_THEME : 0x44aa44, 1);
            bb.setFillStyle(isSelected ? 0x2a2960 : 0x1a2a1a, 0.9);
            bb.setAlpha(1);
          });
          refreshConfirmBtn();
        });
      }
    });

    // 取消按钮
    // 城市列表渲染完成后，应用初始选中状态的高亮（恢复上次选择）
    if (selected) {
      cityBgs.forEach(({ id: bid, itemBg: bb, enough: e }) => {
        if (!e) return;
        const isSelected = bid === selected;
        bb.setStrokeStyle(1, isSelected ? DETAIL_THEME : 0x44aa44, 1);
        bb.setFillStyle(isSelected ? 0x2a2960 : 0x1a2a1a, 0.9);
      });
    }

    const cancelBg = this.scene.add.image(60, btnY, 'common_btn').setDisplaySize(100, 34)
      .setInteractive({ useHandCursor: true });
    const cancelTxt = this.scene.add.text(60, btnY, '取消', {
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

  // ── 训练确认弹窗 ────────────────────────────────
  _showTrainConfirm(cost, round, selectedMainGn) {
    const { width, height } = this.scene.scale;
    const W = 340, H = 180;
    const cx = width / 2, cy = height / 2;
    const DEPTH = DETAIL_DEPTH + 20;
    const t = this.template;

    const overlay = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0.6)
      .setDepth(DEPTH).setInteractive();
    const modal = this.scene.add.container(cx, cy).setDepth(DEPTH + 1);

    const bg = this.scene.add.rectangle(0, 0, W, H, DETAIL_BG, 0.97)
      .setStrokeStyle(1.5, DETAIL_THEME, 0.7);

    const title = this.scene.add.text(0, -H / 2 + 22, '训练确认', {
      fontSize: '16px', color: '#ffd700', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);

    const msg = this.scene.add.text(0, -10, `是否确定训练【${t.name}】？`, {
      fontSize: '17px', color: '#f5e6c8', align: 'center',
      wordWrap: { width: W - 40 }, padding: { top: 4 },
    }).setOrigin(0.5);

    modal.add([bg, title, msg]);

    const destroy = () => { modal.destroy(true); overlay.destroy(); };

    const addBtn = (x, key, label, onClick) => {
      const BW = 110, BH = 36;
      const btnBg = this.scene.add.image(x, H / 2 - 30, key).setDisplaySize(BW, BH)
        .setInteractive({ useHandCursor: true });
      const btnTxt = this.scene.add.text(x, H / 2 - 30, label, {
        fontSize: '16px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      btnBg.on('pointerover', () => btnBg.setAlpha(0.8));
      btnBg.on('pointerout', () => btnBg.setAlpha(1));
      btnBg.on('pointerdown', () => btnBg.setAlpha(0.6));
      btnBg.on('pointerup', () => { btnBg.setAlpha(1); onClick(); });
      modal.add([btnBg, btnTxt]);
    };

    addBtn(-65, 'common_btn_green', '确认', () => {
      this.scene.events.emit('train_soldier', {
        unitKey: this.unitKey,
        cost,
        round,
        unitName: t.name,
        selectedMainGn, // 用于人口扣除
      });
      // 确认后立刻清空选中的主城，避免下次打开训练页沿用旧选择
      // （旧主城人口可能已被消耗，若不清空会导致训练按钮误判为可点击）
      this._trainSelectedMainGn = null;
      destroy();

      // 立即重新渲染训练 tab，确保按钮/人口颜色/选择标签都基于清空后的状态刷新
      // （避免旧渲染里的闭包变量仍持有过期的 selectedMainGn/popEnough，导致按钮误判可点）
      if (this.currentTab === 'train') {
        this._infoContainer.removeAll(true);
        this._renderTrainTab();
      }
    });
    addBtn(65, 'common_btn', '取消', () => destroy());

    modal.setAlpha(0); overlay.setAlpha(0);
    this.scene.tweens.add({ targets: [modal, overlay], alpha: 1, duration: 160 });
  }

  // ── 技能辅助 ───────────────────────────────────
  /**
   * 技能来源：兵力表（fromArmy）里查看的是某个具体兵组，要展示的是它当前实际
   * 携带的技能（soldier.ability，包含学派系统学会后自动携带上的技能），不是
   * 兵种模板出厂自带的默认技能表（template.special_ability）——之前这里一直
   * 读的是模板，导致学派学到的技能哪怕自动携带了也不会显示在兵力表详情页里。
   * 兵种图鉴（非 fromArmy，查看的是兵种本身，没有具体兵组）则继续用模板兜底。
   */
  _getSkillsByType(type) {
    const source = this.unitData?.fromArmy
      ? (this.unitData.current_ability ?? {})
      : (this.template?.special_ability ?? {});
    return Object.keys(source)
      .filter(k => {
        if (!source[k]) return false;
        const skillType = MILITARY_SKILL[k]?.type;
        const effective = skillType ?? 'initiative';
        return effective === type;
      })
      .map(k => ({
        key: k,
        skill: MILITARY_SKILL[k] ?? { name: k, type: 'initiative' },
      }));
  }

  // ── 技能浮窗 ───────────────────────────────────
  _showTip(title, des, ptr, terms) {
    this._hideTip();

    const TIP_W = 220;
    const GAP = 8;

    const makeBox = (t, d, w) => {
      const div = document.createElement('div');
      div.style.cssText = [
        `width:${w}px`,
        'background:rgba(17,17,34,0.95)',
        'border:1px solid #b8963e',
        'border-radius:4px',
        'padding:10px',
        'box-sizing:border-box',
        'font-family:sans-serif',
      ].join(';');
      const titleEl = document.createElement('div');
      titleEl.style.cssText = 'color:#ffcc44;font-size:14px;font-weight:bold;margin-bottom:6px;word-break:break-all;';
      titleEl.textContent = t;
      const desEl = document.createElement('div');
      desEl.style.cssText = 'color:#cccccc;font-size:13px;word-break:break-all;line-height:1.5;';
      desEl.textContent = d;
      div.appendChild(titleEl);
      div.appendChild(desEl);
      return div;
    };

    // ── 内层 flex 容器：主浮窗 + term 堆叠，浏览器自动顶边对齐 ──
    // 不放在 Phaser add.dom 的根节点上，因为 Phaser 会覆写根节点的部分内联样式
    // （如 position/display），导致 flex 布局失效退化为普通块级堆叠。
    // 所以用一个纯定位用的 root 包裹一层真正做 flex 布局的 inner。
    const root = document.createElement('div');
    root.style.cssText = 'pointer-events:none;';

    const inner = document.createElement('div');
    inner.style.cssText = [
      'display:flex',
      'flex-direction:row',
      'align-items:stretch',
      `gap:${GAP}px`,
    ].join(';');
    root.appendChild(inner);

    const mainDiv = makeBox(title, des, TIP_W);
    inner.appendChild(mainDiv);

    if (terms) {
      const TERM_W = 160;
      const termCol = document.createElement('div');
      termCol.style.cssText = [
        'display:flex',
        'flex-direction:column',
        `gap:${GAP}px`,
      ].join(';');
      for (const termKey of Object.keys(terms)) {
        if (termKey === 'buff') {
          // buff 字段是一个数组，表示这个技能涉及的若干个增益/减益效果 ID，
          // 每个 ID 要去 MILITARY_BUFF（而不是 MILITARY_TERM）里查名字和描述
          const buffIds = terms.buff;
          if (!Array.isArray(buffIds)) continue;
          for (const buffId of buffIds) {
            const bd = MILITARY_BUFF[buffId];
            if (!bd) continue;
            termCol.appendChild(makeBox(bd.name ?? `buff_${buffId}`, bd.des ?? '', TERM_W));
          }
          continue;
        }
        const td = MILITARY_TERM[termKey];
        if (!td) continue;
        termCol.appendChild(makeBox(td.name ?? termKey, td.des ?? '', TERM_W));
      }
      if (termCol.children.length > 0) inner.appendChild(termCol);
    }

    this.tooltip = this.scene.add.dom(0, 0, root).setDepth(DETAIL_DEPTH + 50);

    // 全局 mousemove 驱动，用 rAF 节流到每帧最多更新一次位置，避免高频重绘闪烁
    let pendingX = ptr.x, pendingY = ptr.y;
    let rafScheduled = false;
    const applyPosition = () => {
      rafScheduled = false;
      if (!this.tooltip) return;
      this._positionTipDom(pendingX, pendingY);
    };
    this._tipMouseMove = (e) => {
      const canvas = this.scene.game.canvas;
      const rect = canvas.getBoundingClientRect();
      pendingX = e.clientX - rect.left;
      pendingY = e.clientY - rect.top;
      if (!rafScheduled) {
        rafScheduled = true;
        requestAnimationFrame(applyPosition);
      }
    };
    document.addEventListener('mousemove', this._tipMouseMove);

    this._positionTipDom(ptr.x, ptr.y);
  }

  _positionTipDom(px, py) {
    if (!this.tooltip) return;
    const { width, height } = this.scene.scale;
    const node = this.tooltip.node;

    // 直接读取整个 flex 容器的真实渲染尺寸（浏览器已自动布局对齐好）
    const w = node.offsetWidth || 220;
    const h = node.offsetHeight || 80;

    let tx = px + 16 + w / 2;
    let ty = py + 16 + h / 2;

    if (tx + w / 2 > width - 8) tx = px - 16 - w / 2;
    if (ty + h / 2 > height - 8) ty = py - 16 - h / 2;
    if (tx - w / 2 < 8) tx = 8 + w / 2;
    if (ty - h / 2 < 8) ty = 8 + h / 2;

    this.tooltip.setPosition(tx, ty);
  }

  _moveTip(ptr) {
    // 由全局 mousemove 驱动，此方法保留兼容旧调用但无需额外操作
  }

  _hideTip() {
    if (this._tipMouseMove) {
      document.removeEventListener('mousemove', this._tipMouseMove);
      this._tipMouseMove = null;
    }
    if (this.tooltip) {
      this.tooltip.destroy();
      this.tooltip = null;
    }
  }

  // ── 销毁 ───────────────────────────────────────
  destroy() {
    this._closeSkillSwapPanel();
    this._closeAllStatsPanel();
    this._closeUpgradeModal();
    this._clearUpgradeScroll();
    this._destroyed = true;
    this._hideTip();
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