import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { saveSystem } from '../../system/saveSystem.js';
import { game, TOP_BAR_H } from '../../system/function.js';
import { MILITARY } from '../../data/military.js';
import { MILITARY_UNIT } from '../../data/military_unit.js';
import { get } from '../../system/i18n.js';
import { MilitaryUnitViewer, MilitarySkillViewer } from './militaryUnitView.js';
import { AcademyViewer, countAcademyDistricts } from './academyView.js';
import { MAPS } from '../../data/map/EWland/map.js';
import { SimBattleSelector } from './simBattleSelector.js';
import { DungeonListView } from './dungeonListView.js';
import { CarthageShopView } from './carthageShopView.js';
import { ForgeView, hasForgeUnlocked } from './forgeView.js';
import { ERA } from '../../data/era.js';

// "技能图鉴""学派"菜单项：运行时补进 MILITARY 注册表，而不是直接改 data/military.js——
// 项目里存在两份同名的 military.js 文档（system/military.js 工具类 和 data/military.js
// 数据表撞了路径），直接按路径写文件有误伤覆盖到另一份文件的风险，所以改成在这里
// （对 MILITARY 这个已导入的对象引用）运行时挂一个新 key，效果等价、但更安全。
// 加个存在性判断，避免 MilitarySystem 被多次 new 时重复赋值（无副作用，但没必要）。
if (!MILITARY.skill_list) {
  MILITARY.skill_list = { name: '技能图鉴' };
}
if (!MILITARY.academy_school) {
  MILITARY.academy_school = {
    name: '学派',
    // 严格按"当前"是否存在已完工的学院区/特区解锁——哪怕之前已经选过学派/分支，
    // 一旦学院区被拆到 0 个，入口也要立刻锁住，学派下所有功能（选分支/升级）都不能用。
    // 这是故意的：如果"选过学派后就永久解锁入口"，玩家可以先临时多建几个学院区，
    // 一口气选满分支甚至升好几级，再把学院区全部拆掉回收资源——用建造/拆除区域
    // 的时间差把本该和学院区数量挂钩的限制骗过去。见 academyView.js 里
    // renderBranches/createBranchCard 对 districtCount 的判断，双重把关。
    filter: ({ saveGrids }) => countAcademyDistricts(saveGrids) > 0,
    // 未解锁（没有已完工的学院区/特区）时卡片上显示的提示，代替默认的【不可用】
    lockHint: '建造学院区后解锁',
  };
}
// "副本"菜单项：紧跟在"学派"后面注册，让它在军事行动卡片网格里排在学派卡片
// 的正后方（这里的注册顺序就是 Object.entries(MILITARY) 的遍历顺序，
// 也就是 createScrollableContent 里卡片的排列顺序）。
// 解锁条件：时代达到【小亚细亚之战】（按 ERA 的 order 比较，之后的时代也算解锁）；
// GM（saveData.gm === true）不受时代限制；未解锁时卡片显示 lockHint 里的提示文字。
const DUNGEON_UNLOCK_ERA = 'asiaMinor';
if (!MILITARY.dungeon) {
  MILITARY.dungeon = {
    name: '副本',
    filter: ({ saveData }) => {
      if (saveData?.gm === true) return true; // GM 不受时代限制
      const cur = ERA[saveData?.process?.era ?? 'primitive']?.order ?? 0;
      const need = ERA[DUNGEON_UNLOCK_ERA]?.order ?? Infinity;
      return cur >= need;
    },
    lockHint: `进入【${ERA[DUNGEON_UNLOCK_ERA]?.name ?? '小亚细亚之战'}】后解锁`,
  };
}

// "迦太基商会"菜单项：紧跟在"副本"后面。用财富直接购买动物 / 农作物 / 矿物 / 晶石类材料，
// 当场扣财富、当场到账（不占行动条），商品和价格见 data/carthage_shop.js。没有解锁条件。
if (!MILITARY.carthage_guild) {
  MILITARY.carthage_guild = { name: '迦太基商会' };
}

// "打造"菜单项：紧跟在"迦太基商会"后面。按配方用资源 + 材料打造魔法石，立即完成（不占行动条），
// 配方见 data/forge_recipe.js。解锁条件：任意格点有已建成的【熔炉】（GM 不受限制）。
if (!MILITARY.forge) {
  MILITARY.forge = {
    name: '打造',
    filter: ({ saveData }) => hasForgeUnlocked(saveData),
    lockHint: '建成【熔炉】后解锁',
  };
}

// 军事行动卡片的显示开关（同样在这里运行时挂到 MILITARY 上，不直接改 data/military.js）：
//   hidden     = true  不显示这张卡片（探索资源暂时隐藏）
//   comingSoon = true  显示为灰色的"敬请期待"，不可点击（派遣军队、执行任务暂未开放）
// 想恢复某个功能时，把对应的标记去掉即可。
if (MILITARY.explore_resource) MILITARY.explore_resource.hidden = true;
if (MILITARY.invasion) MILITARY.invasion.comingSoon = true;
if (MILITARY.perform_mission) MILITARY.perform_mission.comingSoon = true;

export class MilitarySystem {
  constructor(scene, saveData) {
    this.scene = scene;
    this.saveData = saveData;

    // 配置参数
    this.config = {
      sidePadding: 80,
      topPadding: 120 + TOP_BAR_H,
      bottomPadding: 50,
      cardWidth: 250,
      cardHeight: 150,
      cardSpacing: 30,
      scrollBarWidth: 10
    };

    this.create();
  }

  create() {
    const { width, height } = this.scene.scale;

    // 1. 主容器
    this.mainContainer = this.scene.add.container(0, 0).setDepth(1000);

    // 半透明黑色背景
    const bg = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x2a2a2a, 0.95);
    bg.setInteractive();
    this.mainContainer.add(bg);

    // 标题
    const titleText = this.scene.add.text(width / 2, 50 + TOP_BAR_H, '军事行动', {
      fontSize: '36px',
      color: '#ffd700',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
      padding: { top: 2 },
    }).setOrigin(0.5);
    this.mainContainer.add(titleText);

    // 2. 初始化滚动区域
    this.createScrollableContent();

    // 2.5 模拟战斗按钮
    this.createSimBattleButton();

    // 3. 创建关闭按钮
    this.createCloseButton();

    // 4. 注册全局滚轮事件
    this.scene.input.on('wheel', this.onMouseWheel, this);
  }

  /**
   * 创建可滚动的卡片区域
   */
  createScrollableContent() {
    const { width, height } = this.scene.scale;
    const { sidePadding, topPadding, bottomPadding, cardWidth, cardHeight, cardSpacing } = this.config;

    const availableWidth = width - (sidePadding * 2);
    let cardsPerRow = Math.floor((availableWidth + cardSpacing) / (cardWidth + cardSpacing));
    if (cardsPerRow < 1) cardsPerRow = 1;

    const totalRowWidth = cardsPerRow * cardWidth + (cardsPerRow - 1) * cardSpacing;
    const startX = sidePadding + (availableWidth - totalRowWidth) / 2 + cardWidth / 2;

    const mapGrids  = MAPS.grids  || {};
    const saveGrids = this.saveData.map?.grids || {};
    const actions = this.getDisplayActions();

    this.scrollContainer = this.scene.add.container(0, 0);
    this.mainContainer.add(this.scrollContainer);

    let lastY = 0;
    actions.forEach(([actionId, action], index) => {
      const row = Math.floor(index / cardsPerRow);
      const col = index % cardsPerRow;

      const x = startX + col * (cardWidth + cardSpacing);
      const y = topPadding + row * (cardHeight + cardSpacing) + cardHeight / 2;

      const isAvailable = this.checkActionAvailable(action, mapGrids, saveGrids);
      this.createActionCard(actionId, action, x, y, isAvailable);
      lastY = y + cardHeight / 2;
    });

    this.contentHeight = lastY + bottomPadding;
    this.viewportHeight = height;
    this.maxScroll = Math.max(0, this.contentHeight - this.viewportHeight);
    this.currentScrollY = 0;

    const maskShape = this.scene.make.graphics();
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(0, topPadding - 10, width, height - topPadding + 10);
    const mask = maskShape.createGeometryMask();
    this.scrollContainer.setMask(mask);

    if (this.maxScroll > 0) {
      this.createScrollBar();
    }
  }

  /**
   * 军事行动卡片的显示顺序：
   *   · hidden 的行动不显示（探索资源）
   *   · 【征集资源】挪到原来【探索资源】的位置，原位置不再重复显示
   */
  getDisplayActions() {
    const out = [];
    for (const [id, action] of Object.entries(MILITARY)) {
      if (id === 'explore_resource') {
        if (MILITARY.get_resource) out.push(['get_resource', MILITARY.get_resource]);
        continue;
      }
      if (id === 'get_resource') continue;
      if (action?.hidden) continue;
      out.push([id, action]);
    }
    return out;
  }

  createScrollBar() {
    const { width, height } = this.scene.scale;
    const { topPadding, bottomPadding, scrollBarWidth } = this.config;

    const trackHeight = height - topPadding - bottomPadding;
    const trackX = width - 20;
    const trackY = topPadding;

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
      this.scrollContainer.y = -this.currentScrollY;
    });
  }

  onMouseWheel(pointer, gameObjects, deltaX, deltaY, deltaZ) {
    if (this.maxScroll <= 0) return;
    const scrollSpeed = 0.5;
    this.currentScrollY += deltaY * scrollSpeed;
    this.currentScrollY = Phaser.Math.Clamp(this.currentScrollY, 0, this.maxScroll);
    this.updateScrollPosition();
  }

  updateScrollPosition() {
    this.scrollContainer.y = -this.currentScrollY;
    if (this.scrollThumb) {
      const minY = this.scrollTrackY + this.scrollThumbHeight / 2;
      const maxY = this.scrollTrackY + this.scrollTrackHeight - this.scrollThumbHeight / 2;
      const ratio = this.currentScrollY / this.maxScroll;
      this.scrollThumb.y = minY + (maxY - minY) * ratio;
    }
  }

  checkActionAvailable(action, mapGrids, saveGrids) {
    // action.filter 接收 { saveGrids, mapGrids, mapView, saveData }：
    //   saveGrids — 存档格点，gn.isMain / gn.hasMain 判断主城/附属关系
    //   mapGrids  — MAP 配置表格点，gn.type 为地形类型
    //   mapView   — MapView 实例，可调用 getGridNeighbors 获取邻格
    //   saveData  — 完整存档（比如"学派"要判断 saveData.academy 里是否已经选过学派，
    //                这个信息不在 saveGrids/mapGrids 里，所以额外补一个完整存档引用）
    if (!action.filter || typeof action.filter !== 'function') return true;
    try {
      return action.filter({ saveGrids, mapGrids, mapView: this.scene?.mapView, saveData: this.saveData });
    } catch (error) {
      return false;
    }
  }

  createActionCard(actionId, action, x, y, isAvailable) {
    const { cardWidth, cardHeight } = this.config;
    const cardContainer = this.scene.add.container(x, y);

    // 判断是否正在执行中
    const isExecuting = this.saveData.actionList?.military && this.saveData.actionList.military[actionId];

    // 确定颜色逻辑
    let bgColor = 0x2a2a2a;      // 默认不可用颜色
    let borderColor = 0x666666;  // 默认边框颜色
    let statusMsg = '不可用';
    let statusColor = '#ff0000';
    let canInteract = false;

    if (isExecuting) {
      // 执行中状态优先级最高
      bgColor = 0x2a3a4a;        // 略带蓝色的背景
      borderColor = 0x00ccff;    // 蓝色边框
      statusMsg = '执行中';
      statusColor = '#00ccff';
      canInteract = false;       // 执行中不可再次点击
    } else if (action.comingSoon) {
      // 暂未开放：灰色"敬请期待"，不可点击
      isAvailable = false;
      statusMsg = '敬请期待';
      statusColor = '#aaaaaa';
    } else if (isAvailable) {
      // 可用状态
      bgColor = 0x4a4a4a;
      borderColor = 0xffd700;
      statusMsg = '可执行';
      statusColor = '#00ff00';
      canInteract = true;
    } else if (action.lockHint) {
      // 未解锁：显示解锁条件
      statusMsg = action.lockHint;
      statusColor = '#cc8844';
    }

    const bg = this.scene.add.rectangle(0, 0, cardWidth, cardHeight, bgColor, 0.9);
    cardContainer.add(bg);

    const border = this.scene.add.rectangle(0, 0, cardWidth, cardHeight).setStrokeStyle(3, borderColor, 1);
    cardContainer.add(border);

    const nameColor = (isAvailable || isExecuting) ? '#ffffff' : '#666666';
    const nameText = this.scene.add.text(0, -20, action.name, {
      fontSize: '24px',
      color: nameColor,
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: cardWidth - 20 },
      padding: { top: 2 }
    }).setOrigin(0.5);
    cardContainer.add(nameText);

    const statusText = this.scene.add.text(0, 30, statusMsg, {
      fontSize: '16px',
      color: statusColor,
      fontStyle: 'italic',
      padding: { top: 2 }
    }).setOrigin(0.5);
    cardContainer.add(statusText);

    // 交互处理
    if (canInteract) {
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => {
        bg.setFillStyle(0x5a5a5a, 0.9);
        border.setStrokeStyle(4, 0xffff00, 1);
        cardContainer.setScale(1.05);
      });
      bg.on('pointerout', () => {
        bg.setFillStyle(0x4a4a4a, 0.9);
        border.setStrokeStyle(3, 0xffd700, 1);
        cardContainer.setScale(1);
      });
      bg.on('pointerdown', () => {
        this.onActionClick(actionId, action);
      });
    } else {
      // 不可交互时略微变暗
      cardContainer.setAlpha(isExecuting ? 0.9 : 0.6);
    }

    this.scrollContainer.add(cardContainer);
  }

  onActionClick(actionId, action) {
    console.log('执行:', actionId);

    if (actionId === 'soldier_check') {
      // 子页面直接覆盖在父级上，不销毁父级，关闭后自动回到父级
      new MilitaryUnitViewer(this.scene, this.saveData, action.name);
      return;
    }

    // 技能图鉴：查看所有主动技能，显示方式和"查看兵力"（MilitaryUnitViewer）一致
    else if (actionId === 'skill_list') {
      new MilitarySkillViewer(this.scene, this.saveData, action.name);
      return;
    }

    // 学派：选择学派 / 选择分支 / 升级分支
    else if (actionId === 'academy_school') {
      new AcademyViewer(this.scene, this.saveData, action.name);
      return;
    }

    // 副本：先进入独立的关卡选择界面（一张张关卡缩略图卡片，目前只有第一关），
    // 玩家选好关卡后再进入该关卡固定boss阵容对应的 DungeonSelector（选兵出战面板）
    else if (actionId === 'dungeon') {
      new DungeonListView(this.scene, this.saveData);
      return;
    }

    // 迦太基商会：覆盖在军事界面上，关闭后回到军事界面
    else if (actionId === 'carthage_guild') {
      new CarthageShopView(this.scene, this.saveData);
      return;
    }

    // 打造：覆盖在军事界面上，关闭后回到军事界面
    else if (actionId === 'forge') {
      new ForgeView(this.scene, this.saveData);
      return;
    }

    // 征集物资
    else if (actionId === 'get_resource') {
      new SoldierSelector(this.scene, this.saveData, {
        actionId: actionId,
        title: `选择${action.name}单位`,
        filter: (soldier) => {
          const unitData = MILITARY_UNIT[soldier.name];
          return (soldier.type === 'scout') || (unitData && unitData.type === 'scout');
        },
        onSelect: (id, soldier) => {
          new ResourceSelector(this.scene, this.saveData, {
            onSelect: (resourceName) => {
              const actionKey = `get_resource_${Date.now()}`;
              game.addAction('military', actionKey, {
                soldier: id,
                resource: resourceName,
              }, {
                onSuccess: () => {
                  this.saveData.military[id].currentStatus = actionKey;
                  saveSystem.save();
                  this.refreshUI();
                },
                onFail: (info) => {
                  if (info.reason === 'limit') {
                    game.showTips(this.scene, '军事行动数量超过上限');
                  }
                },
              });
            }
          });
        }
      });
      return;
    }

    // 地形侦查或其他需要选择士兵的任务
    else if (actionId === 'explore_terrain') {
      new SoldierSelector(this.scene, this.saveData, {
        actionId: actionId,
        title: `选择${action.name}单位`,
        requiredAbility: actionId,
        onSelect: (id, soldier) => {
          game.addAction('military', actionId, {
            soldier: id,
          }, {
            onSuccess: () => {
              this.saveData.military[id].currentStatus = actionId;
              saveSystem.save();
              this.refreshUI();
            },
            onFail: (info) => {
              if (info.reason === 'limit') {
                game.showTips(this.scene, '军事行动数量超过上限');
              }
            },
          });
        }
      });
      return;
    }
  }

  createSimBattleButton() {
    const { width } = this.scene.scale;
    const btnW = 140, btnH = 44;
    const btnX = width - 50 - 70 - 140; // 关闭按钮左侧留出空间

    const btnBg = this.scene.add.rectangle(btnX, 50 + TOP_BAR_H, btnW, btnH, 0x7a3a3a, 0.95)
      .setStrokeStyle(2, 0xff8888, 0.8)
      .setInteractive({ useHandCursor: true });
    const btnTxt = this.scene.add.text(btnX, 50 + TOP_BAR_H, '模拟战斗', {
      fontSize: '18px', color: '#ffffff', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);

    btnBg.on('pointerover', () => btnBg.setFillStyle(0x9a4a4a, 1));
    btnBg.on('pointerout',  () => btnBg.setFillStyle(0x7a3a3a, 0.95));
    btnBg.on('pointerdown', () => {
      new SimBattleSelector(this.scene, this.saveData);
    });

    this.mainContainer.add([btnBg, btnTxt]);
  }

  createCloseButton() {
    const { width } = this.scene.scale;
    const closeBtn = this.scene.add.container(width - 50, 50 + TOP_BAR_H);
    const closeBg = this.scene.add.circle(0, 0, 25, 0xff0000, 0.8);
    const closeText = this.scene.add.text(0, 0, '×', {
      fontSize: '36px', color: '#ffffff', fontStyle: 'bold', padding: { top: 2 }
    }).setOrigin(0.5);

    closeBtn.add([closeBg, closeText]);
    closeBg.setInteractive({ useHandCursor: true });
    closeBg.on('pointerover', () => { closeBg.setFillStyle(0xff3333, 1); closeBtn.setScale(1.1); });
    closeBg.on('pointerout', () => { closeBg.setFillStyle(0xff0000, 0.8); closeBtn.setScale(1.0); });
    closeBg.on('pointerdown', () => {
      // 如果场景有统一的关闭方法则调用，否则自己销毁
      if (this.scene.closeCurrentSystem) {
        this.scene.closeCurrentSystem();
      } else {
        this.destroy();
      }
    });
    this.mainContainer.add(closeBtn);
  }

  /**
   * 刷新界面：清理并重建滚动区域
   */
  refreshUI() {
    // 销毁旧的滚动容器
    if (this.scrollContainer) {
      this.scrollContainer.destroy();
      this.scrollContainer = null;
    }

    // 销毁旧的滚动条组件
    if (this.scrollTrack) {
      this.scrollTrack.destroy();
      this.scrollTrack = null;
    }
    if (this.scrollThumb) {
      this.scrollThumb.destroy();
      this.scrollThumb = null;
    }

    // 重新创建内容（读取最新的saveData）
    this.createScrollableContent();

    // 保持之前的滚动位置，避免跳回顶部
    this.updateScrollPosition();
  }

  destroy() {
    this.scene.input.off('wheel', this.onMouseWheel, this);
    if (this.mainContainer) {
      this.mainContainer.destroy();
      this.mainContainer = null;
    }
  }
}

/**
 * 士兵选择器
 * 用于列出特定任务可用的士兵
 */
export class SoldierSelector {
  constructor(scene, saveData, config) {
    this.scene = scene;
    this.saveData = saveData;

    // 配置
    this.config = {
      title: config.title || '选择单位',
      requiredAbility: config.requiredAbility || '',
      filter: config.filter || null,
      onSelect: config.onSelect || null,

      // UI 参数
      width: 600,
      height: 500,
      cardHeight: 80, // 列表项高度
      cardSpacing: 10,
      themeColor: 0xffd700
    };

    // 绑定上下文，防止事件丢失
    this.onMouseWheel = this.onMouseWheel.bind(this);

    this.create();
  }

  create() {
    const { width, height } = this.scene.scale;
    const boxW = this.config.width;
    const boxH = this.config.height;

    // --- 1. 创建全屏遮罩 ---
    // 放在最底层 (depth 1199)，颜色黑色半透明
    this.overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.7);
    this.overlay.setDepth(1199);
    // 关键：设置为可交互，这样点击事件会被它"吃掉"，不会传给游戏底层的地图
    this.overlay.setInteractive();

    // --- 2. 主容器 ---
    this.mainContainer = this.scene.add.container(width / 2, height / 2).setDepth(1200);

    // 背景
    const bg = this.scene.add.rectangle(0, 0, boxW, boxH, 0x1a1a1a, 1);
    const border = this.scene.add.rectangle(0, 0, boxW, boxH).setStrokeStyle(2, this.config.themeColor);

    // 窗口背景也设为交互，防止穿透
    bg.setInteractive();
    this.mainContainer.add([bg, border]);

    // --- 3. 标题 ---
    const titleText = this.scene.add.text(0, -boxH / 2 + 30, this.config.title, {
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'bold',
      padding: { top: 2 }
    }).setOrigin(0.5);
    this.mainContainer.add(titleText);

    // --- 4. 关闭按钮 ---
    // 增加一个透明的点击区域 circle
    const closeBtnContainer = this.scene.add.container(boxW / 2 - 25, -boxH / 2 + 25);

    const closeHitArea = this.scene.add.circle(0, 0, 20, 0xff0000, 0); // 透明圆
    closeHitArea.setInteractive({ useHandCursor: true });

    const closeText = this.scene.add.text(0, 0, '×', {
      fontSize: '32px', color: '#ff4444', fontStyle: 'bold',padding: { top: 2 }
    }).setOrigin(0.5);

    closeBtnContainer.add([closeHitArea, closeText]);
    this.mainContainer.add(closeBtnContainer);

    // 事件处理
    closeHitArea.on('pointerover', () => closeText.setColor('#ffaaaa'));
    closeHitArea.on('pointerout', () => closeText.setColor('#ff4444'));
    closeHitArea.on('pointerdown', () => {
      this.destroy();
    });

    // --- 5. 创建列表 ---
    this.createSoldierList(boxW, boxH);
  }

  createSoldierList(boxW, boxH) {
    // 筛选符合条件的士兵
    const validSoldiers = this.getAvailableSoldiers();

    const listW = boxW - 40;
    const listH = boxH - 80; // 减去标题高度
    const startY = -boxH / 2 + 70; // 列表起始Y

    // 1. 创建遮罩
    const maskShape = this.scene.make.graphics();
    // 遮罩使用的是世界坐标，需要计算
    const absX = this.mainContainer.x - listW / 2;
    const absY = this.mainContainer.y + startY;

    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(absX, absY, listW, listH);
    const mask = maskShape.createGeometryMask();

    // 2. 列表容器
    this.listContainer = this.scene.add.container(0, startY);
    this.listContainer.setMask(mask);
    this.mainContainer.add(this.listContainer);

    // 3. 如果没有数据
    if (validSoldiers.length === 0) {
      const noDataText = this.scene.add.text(0, 50, '无可执行任务的单位', {
        fontSize: '18px', color: '#999',padding: { top: 2 }
      }).setOrigin(0.5);
      this.listContainer.add(noDataText);
      return;
    }

    // 4. 生成卡片
    let currentY = 0;
    validSoldiers.forEach((item, index) => {
      const card = this.createSoldierRow(item.id, item.data, listW, currentY);
      this.listContainer.add(card);
      currentY += this.config.cardHeight + this.config.cardSpacing;
    });

    // 5. 滚动逻辑
    this.listContentHeight = currentY;
    this.listViewportHeight = listH;
    this.currentScrollY = 0;
    this.maxScroll = Math.max(0, this.listContentHeight - this.listViewportHeight);

    // 注册滚轮事件
    this.scene.input.on('wheel', this.onMouseWheel);
  }

  /**
   * 滚轮事件处理
   */
  onMouseWheel(pointer, gameObjects, deltaX, deltaY, deltaZ) {
    // 只有当最大滚动距离大于0时才滚动
    if (this.maxScroll <= 0) return;

    // 只有当鼠标在列表范围内才滚动 (可选优化，目前全屏滚动体验也好)
    this.currentScrollY += deltaY * 0.5;
    this.currentScrollY = Phaser.Math.Clamp(this.currentScrollY, 0, this.maxScroll);

    // 更新容器位置
    this.listContainer.y = (-this.config.height / 2 + 70) - this.currentScrollY;
  }

  getAvailableSoldiers() {
    if (!this.saveData || !this.saveData.military) return [];

    const result = [];
    const required = this.config.requiredAbility;

    for (const [id, soldier] of Object.entries(this.saveData.military)) {
      if (soldier.currentStatus) continue;
      if (soldier.dead) continue; // 阵亡的兵组（被野蛮人击败）不能再执行任何行动

      if (this.config.filter) {
        if (this.config.filter(soldier)) {
          result.push({ id, data: soldier });
        }
        continue;
      }

      let hasAbility = false;
      if (soldier.ability) {
        if (Array.isArray(soldier.ability)) {
          hasAbility = soldier.ability.includes(required);
        } else if (typeof soldier.ability === 'object') {
          hasAbility = soldier.ability[required];
        }
      }
      if (hasAbility) result.push({ id, data: soldier });
    }
    return result;
  }

  createSoldierRow(id, soldier, width, y) {
    const rowHeight = this.config.cardHeight;
    const container = this.scene.add.container(0, y + rowHeight / 2);

    const bg = this.scene.add.rectangle(0, 0, width, rowHeight, 0x333333).setInteractive({ useHandCursor: true });
    const border = this.scene.add.rectangle(0, 0, width, rowHeight).setStrokeStyle(1, 0x666666);

    bg.on('pointerover', () => { bg.setFillStyle(0x444444); border.setStrokeStyle(2, 0xffff00); });
    bg.on('pointerout', () => { bg.setFillStyle(0x333333); border.setStrokeStyle(1, 0x666666); });

    bg.on('pointerdown', () => {
      // ToDo: 执行任务
      if (this.config.onSelect) {
        this.config.onSelect(id, soldier);
      }
      // 选择后关闭
      this.destroy();
    });

    const nameText = this.scene.add.text(-width / 2 + 20, 0, MILITARY_UNIT[soldier.name].name, {
      fontSize: '20px', color: '#fff', fontStyle: 'bold',padding: { top: 2 }
    }).setOrigin(0, 0.5);

    // 属性显示
    let statsStr = "";
    if (soldier.stats) {
      const s = soldier.stats;
      statsStr = `攻:${s.physical_attack || 0} 魔:${s.mana || 0} 体:${s.hp || 0}`;
    }

    const statsText = this.scene.add.text(0, 0, statsStr, {
      fontSize: '14px', color: '#aaaaaa',padding: { top: 2 }
    }).setOrigin(0.5);

    const selectBtn = this.scene.add.text(width / 2 - 20, 0, '选择', {
      fontSize: '16px', color: '#00ff00',padding: { top: 2 }
    }).setOrigin(1, 0.5);

    container.add([bg, border, nameText, statsText, selectBtn]);
    return container;
  }

  /**
   * 销毁组件，清理资源
   */
  destroy() {
    // 1. 移除全局事件监听 (必须！)
    this.scene.input.off('wheel', this.onMouseWheel);

    // 2. 销毁遮罩
    if (this.overlay) {
      this.overlay.destroy();
      this.overlay = null;
    }

    // 3. 销毁主容器
    if (this.mainContainer) {
      this.mainContainer.destroy();
      this.mainContainer = null;
    }
  }
}

/**
 * 资源选择器
 * 用于选择征集物资的类型
 */
export class ResourceSelector {
  constructor(scene, saveData, config) {
    this.scene = scene;
    this.saveData = saveData;
    this.config = {
      title: '选择征集的物资',
      width: 500,
      height: 350,
      themeColor: 0xffd700,
      onSelect: config.onSelect || null
    };

    this.create();
  }

  create() {
    const { width, height } = this.scene.scale;
    const boxW = this.config.width;
    const boxH = this.config.height;

    // 比 SoldierSelector 层级高
    this.overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.7);
    this.overlay.setDepth(1299);
    this.overlay.setInteractive();

    this.mainContainer = this.scene.add.container(width / 2, height / 2).setDepth(1300);

    const bg = this.scene.add.rectangle(0, 0, boxW, boxH, 0x1a1a1a, 1);
    const border = this.scene.add.rectangle(0, 0, boxW, boxH).setStrokeStyle(2, this.config.themeColor);

    bg.setInteractive();
    this.mainContainer.add([bg, border]);

    const titleText = this.scene.add.text(0, -boxH / 2 + 30, this.config.title, {
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'bold',
      padding: { top: 2 }
    }).setOrigin(0.5);
    this.mainContainer.add(titleText);

    const closeBtnContainer = this.scene.add.container(boxW / 2 - 25, -boxH / 2 + 25);
    const closeHitArea = this.scene.add.circle(0, 0, 20, 0xff0000, 0);
    closeHitArea.setInteractive({ useHandCursor: true });

    const closeText = this.scene.add.text(0, 0, '×', {
      fontSize: '32px', color: '#ff4444', fontStyle: 'bold',padding: { top: 2 }
    }).setOrigin(0.5);

    closeBtnContainer.add([closeHitArea, closeText]);
    this.mainContainer.add(closeBtnContainer);

    closeHitArea.on('pointerover', () => closeText.setColor('#ffaaaa'));
    closeHitArea.on('pointerout', () => closeText.setColor('#ff4444'));
    closeHitArea.on('pointerdown', () => this.destroy());

    this.createResourceCards();
  }

  createResourceCards() {
    const resources = ['food', 'culture', 'mine', 'magic'];
    const cardW = 120;
    const cardH = 160;
    const spacing = 20;

    // 居中计算起点的 x
    const totalW = cardW * resources.length + spacing * (resources.length - 1);
    const startX = -(totalW / 2) + cardW / 2;

    resources.forEach((res, index) => {
      const x = startX + index * (cardW + spacing);
      const y = 20;

      const card = this.scene.add.container(x, y);

      const cardBg = this.scene.add.rectangle(0, 0, cardW, cardH, 0x333333).setInteractive({ useHandCursor: true });
      const cardBorder = this.scene.add.rectangle(0, 0, cardW, cardH).setStrokeStyle(2, 0x666666);

      cardBg.on('pointerover', () => { cardBg.setFillStyle(0x444444); cardBorder.setStrokeStyle(2, 0xffff00); card.setScale(1.05); });
      cardBg.on('pointerout', () => { cardBg.setFillStyle(0x333333); cardBorder.setStrokeStyle(2, 0x666666); card.setScale(1); });

      cardBg.on('pointerdown', () => {
        if (this.config.onSelect) {
          this.config.onSelect(res);
        }
        this.destroy();
      });

      const icon = this.scene.add.image(0, -20, 'icon_' + res);
      icon.setDisplaySize(80, 80);

      const resName = this.scene.add.text(0, 50, get.translation(res), {
        fontSize: '20px', color: '#fff', fontStyle: 'bold',padding: { top: 2 }
      }).setOrigin(0.5);

      card.add([cardBg, cardBorder, icon, resName]);
      this.mainContainer.add(card);
    });
  }

  destroy() {
    if (this.overlay) {
      this.overlay.destroy();
      this.overlay = null;
    }
    if (this.mainContainer) {
      this.mainContainer.destroy();
      this.mainContainer = null;
    }
  }
}