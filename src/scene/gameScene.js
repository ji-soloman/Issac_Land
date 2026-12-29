import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';

import { MapView } from '../view/mapView.js';
import { BottomBar } from '../scene/bottomBar.js';
import { TopInfoBar } from '../scene/topInfoBar.js';

import { saveSystem } from '../system/saveSystem.js';
import { TurnSystem } from '../system/turnSystem.js';
import { game, TOP_BAR_H } from '../system/function.js';
import { get } from '../system/i18n.js';

import { MAPS } from '../data/map/EWland/map.js';
import { InfoSystem } from '../view/system/infoView.js';
import { PackageSystem } from '../view/system/packageView.js';
import { InitGame } from '../view/system/initGame.js';
import { GridPanel } from '../view/system/gridPanel.js';
import { CreateWonder } from '../view/system/createWonder.js';
import { CreateRegion } from '../view/system/createRegion.js';
import { CreateBuilding } from '../view/system/createBuilding.js';
import { GridMainOtherFunctions, showExploreNearResults } from '../view/system/gridMainOtherFunctions.js';
import { pickExploreNearEvent, rollExploreNear, applyExploreNearReward } from '../data/explore_event.js';

import { terrain } from '../data/terrain.js';
import { LeftSideBar } from '../scene/leftSideBar.js';
import { TECH_TREE } from '../data/tech_tree.js';
import { TechTreeSystem } from '../view/system/techTree.js';
import { MilitarySystem } from '../view/system/military_ui.js';
import { ActionListSystem } from '../view/system/actionList.js';
import { GreatPeopleSystem } from '../view/system/greatPeople.js';
import { MILITARY_UNIT } from '../data/military_unit.js';
import { REGION } from '../data/region.js';
import { BUILDING } from '../data/building.js';
import { applyRaceCostMods, RACES } from '../data/race.js';
import { MILITARY_SKILL } from '../data/military_skill.js';
import { ACADEMY_SKILL } from '../data/academy_skill.js';
import { exportEraSnapshot, decryptSnapshot, pickTextFile, downloadText, buildEraDetails } from '../system/saveExport.js';
import { DUNGEON } from '../data/dungeon.js';
import { ERA, getNextEraMissions, markEraFlag, isEraCapped } from '../data/era.js';
import { WONDER } from '../data/wonder.js';
import { ITEM, ITEM_ORDER, getItemPropertyLines } from '../data/item.js';
import { GREAT_PEOPLE } from '../data/great_people.js';
import { military } from '../system/military.js';
import { GRID_BTN_ASSETS } from '../data/gridButtonImages.js';
import {
  settleBarbarianCapture, moveBarbarians, isRealmCollapsed, isBarbarianGameOver,
} from '../system/barbarian.js';
import { EVENT, settleEventTriggers, fireEvent } from '../data/event.js';

/** 按地图配置取格点地形：单一地形直接返回，多种地形随机一个（同 turnSystem 探索地形） */
function pickMapTerrain(gridId) {
  const type = MAPS.grids?.[gridId]?.type;
  if (typeof type === 'string') return type;
  if (Array.isArray(type) && type.length) return type[Math.floor(Math.random() * type.length)];
  return '';
}

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  preload() {
    // 加载地图背景
    const mapType = saveSystem.currentSaveData.map_type;
    const mapConfig = MAPS;
    this.load.image('map_bg', mapConfig.image);
    this.load.image('btm_ui', '/assets/ui/btm_ui.png');
    this.load.image('info_page', 'assets/ui/info_page.png');
    Object.entries(terrain).forEach(([key, terrain]) => {
      this.load.image(`terrain_${key}`, terrain.image);
    });

    for (var i of ['culture', 'wealth', 'food', 'mine', 'magic', 'population']) {
      this.load.image(`icon_${i}`, 'assets/ui_icon/' + i + '.png');
    }

    // 学派界面背景图（浅色主题：背景图 + 20% 白色遮罩，见 view/system/academyView.js）
    this.load.image('academy_bg', 'assets/background/academy.jpg');
    // 学派界面专用 UI 素材：左上角标题牌、右上角退出按钮、分支卡片的已解锁/未解锁底板
    this.load.image('academy_header', 'assets/ui_academy/header.png');
    this.load.image('academy_close', 'assets/ui_academy/close.png');
    this.load.image('academy_unlocked_panel', 'assets/ui_academy/unlocked_panel.png');
    this.load.image('academy_locked_panel', 'assets/ui_academy/locked_panel.png');
    // 通用"确认/未确认"按钮底板（升级/选择类按钮用），当前学派界面在用，其它界面也可以复用
    this.load.image('btn_confirm', 'assets/ui/confirm.png');
    this.load.image('btn_unconfirmed', 'assets/ui/unconfirm.png');

    // 左侧边栏
    this.load.image('tech_tree_btn', 'assets/ui_button/tech_tree.png');
    this.load.image('military_btn', 'assets/ui_button/military.png');
    this.load.image('action_btn', 'assets/ui_button/action_list.png');
    this.load.image('great_people_btn', 'assets/ui_button/great_people.png');
    this.load.image('common_btn', 'assets/ui/common_btn.png');
    this.load.image('common_btn_green', 'assets/ui/common_btn_green.png');
    this.load.image('common_btn_blue', 'assets/ui/common_btn_blue.png');
    this.load.image('common_btn_red', 'assets/ui/common_btn_red.png');
    this.load.image('common_btn_purple', 'assets/ui/common_btn_purple.png');
    this.load.image('common_btn_light', 'assets/ui/common_btn_light.png');
    this.load.image('common_btn_dark', 'assets/ui/common_btn_dark.png');

    // GridPanel 功能按钮图片（从配置表批量加载）
    for (const [key, path] of GRID_BTN_ASSETS) {
      this.load.image(key, path);
    }

    this.load.image('settings_btn', 'assets/ui/settings_btn.png');

    // 加载科技图标
    this.load.image('tech_icon_default', 'assets/tech_tree/icon/default.png');
    // 沙漏图标
    this.load.image('hourglass_icon', 'assets/ui_icon/hourglass.png');

    Object.entries(TECH_TREE).forEach(([techId, tech]) => {
      if (tech.icon) {
        this.load.image(`tech_icon_${techId}`, tech.icon);
      }
    });
    Object.entries(MILITARY_UNIT).forEach(([key, value]) => {
      if (value.image && value.image.length > 0) {
        this.load.image(`soldier_${key}`, value.image);
      }
      // 兵组职业 type 图标
      if (value.type) {
        const typeKey = `soldier_type_${value.type}`;
        if (!this.textures.exists(typeKey)) {
          this.load.image(typeKey, `assets/military/soldier_type/${value.type}.png`);
        }
      }
    });

    // 兵组详情页 tab 按钮图标（选中/未选中两套）
    for (const tab of ['info', 'equip', 'train']) {
      this.load.image(`tab_${tab}_select`, `assets/military/ui/${tab}_select.png`);
      this.load.image(`tab_${tab}_unselect`, `assets/military/ui/${tab}_unselect.png`);
    }

    // 兵组品质边框
    for (const q of ['normal', 'good', 'rare', 'epic', 'legend']) {
      this.load.image(`quality_${q}`, `assets/military/ui/quality_${q}.png`);
    }

    // 六项基础属性图标
    for (const stat of ['physical_attack', 'spell_attack', 'hp', 'armor', 'mana', 'military_order']) {
      this.load.image(`stat_${stat}`, `assets/military/ui/${stat}.png`);
    }
    Object.entries(WONDER).forEach(([key, value]) => {
      if (value.image) {
        this.load.image(`wonder_${key}`, value.image);
      }
    });
    // 地图上的区域立绘（都城）：REGION 里标了 map_image 的区域，素材 assets/region/map/<区域key>.png，
    // 纹理 key 为 region_map_<区域key>（mapView.createHexagon 里按这个 key 取图）
    Object.entries(REGION).forEach(([key, value]) => {
      if (value.map_image) {
        this.load.image(`region_map_${key}`, `assets/region/map/${key}.png`);
      }
    });
    Object.entries(GREAT_PEOPLE).forEach(([key, value]) => {
      if (value.image) {
        this.load.image(`great_people_${key}`, value.image);
      }
    });
  }

  create() {
    this.saveData = saveSystem.currentSaveData;
    this._gameOverShown = false; // 场景会被复用（返回存档选择后再进入），每次进入重置
    // 挂载到 scene 实例，供配置表的 trigger 回调及 UI 通过 scene.ERA / scene.BUILDING 访问
    this.ERA = ERA;
    this.BUILDING = BUILDING;

    this.initWorld();
    this.createMap();
    this.createBottomBar();
    this.createLeftSideBar();
    this.createTopInfoBar();
    this.createGmPanel();
    this.bindEvents();

    this.currentSystem = null;
    this.systemOpen = false;
    this.overlay = null;
    this.overlayWheelHandler = null;
    this.currentGridPanel = null;

    this.turnSystem = new TurnSystem(this, this.saveData, this.mapView);

    // 新存档首次进入游戏：触发初始化流程（选择起始主城）
    if (this.saveData.status == 0) {
      this.initGame = new InitGame(this, this.saveData);
    }

    this.events.on('END_TURN', () => {
      this.turnSystem.executeTurn(); // 感觉没必要拆成两个，后面看情况全都丢到turnSystem里面
      //this.refreshAll()
    });

    // 【野蛮人入侵】读档时已经是游戏结束状态（主城全部沦陷且没有移民星舟）：直接弹出游戏结束
    this.time.delayedCall(300, () => this.checkBarbarianGameOver());
    this.events.on('TURN_FINALISED', (result) => {
      console.log('开始回合结算：', result);
      var data = this.saveData;

      // GM【进入下个回合（不计入回合）】：回合数不 +1，并且不结算资源增减——
      // 其它结算（行动、倒计时、科技、野蛮人等）照常进行，但五种资源在结算结束时还原成结算前的数值
      const gmNoResource = this._gmSkipTurnIncrement === true;
      const RES_KEYS = ['culture', 'food', 'magic', 'mine', 'wealth'];
      const resSnapshot = gmNoResource
        ? Object.fromEntries(RES_KEYS.map(k => [k, data.resource?.[k] ?? 0]))
        : null;

      // ToDo:
      // 1.先结算上回合的资源收益
      // 1.1：[上回合的回合资源收入]：resource里增加的资源
      for (const i of ['culture', 'food', 'magic', 'mine', 'wealth']) {
        const base = data.resource[i] ?? 0;
        const income = data.resource[i + '_income'] ?? 0;
        data.resource[i] = base + income;
      }
      // 1.2：[其他资源]：当前回合因为各种原因增减的资源（政策buff，科技buff，兵力维护费，等，不包括人头税）。
      // *注：地块里的资源扣除不在这里扣，地块结算在后面[4.下回合资源]那里。
      // *注2：人头税属于每个城池各自的收入，所以也放后面的地块里。逻辑上也说得通，第一回合的回合资源收入是0，但是人口是1，所以这个会进这个回合结束后的回合收入，然后在第二回合结算的时候增加
      // *注3：当前资源+上回合的回合收入+其他资源=最终资源，这回合的回合资源收入留给下回合结算

      // *注4：【这里结算完后要把回合资源收入清空！！！】

      // ↓ 这里重新初始化新的回合收入
      const keys = ['culture', 'food', 'magic', 'mine', 'wealth'];
      const total = Object.fromEntries(keys.map(k => [k, 0]));

      // 1.4【繁衍人口】先从行动列表里取出本回合的繁衍记录（第7步会清空行动列表），第10步再加人口。
      // 繁衍行动确认时就写进了 saveData.actionList.others（key 以 _breed_<格点> 结尾，值为 { gridId, count }），
      // 随行动列表一起存档，所以繁衍后刷新 / 关闭游戏也不会丢。
      const pendingBreeds = Object.entries(data.actionList?.others ?? {})
        .filter(([key, param]) => key.includes('_breed_') && param?.gridId != null)
        .map(([, param]) => ({ gridId: param.gridId, count: Math.max(0, Number(param.count) || 0) }));

      // 1.5【移除区域】在第2步行动结算之前优先处理
      // 顺序：先依次触发每栋建筑的 onDestroy，再摧毁建筑，最后触发区域 onDestroy 并移除区域
      const civilActions = data.actionList?.civil ?? {};
      for (const [actionKey, param] of Object.entries(civilActions)) {
        if (!actionKey.startsWith('remove_region_')) continue;

        const gn = data.map.grids[param.gridId];
        if (!gn) continue;

        // 1) 依次摧毁建筑（先触发 onDestroy trigger）
        const buildings = gn.buildings ?? {};
        for (const buildingKey of Object.keys(buildings)) {
          this._handleTriggerComplete('building_destroy', buildingKey, data);
          delete gn.buildings[buildingKey];
        }
        // 清理建造中的建筑
        if (gn.createBuilding) {
          for (const buildingKey of Object.keys(gn.createBuilding)) {
            this._handleTriggerComplete('building_destroy', buildingKey, data);
          }
          delete gn.createBuilding;
        }

        // 2) 触发区域 onDestroy，再移除区域
        const regionKey = gn.region;
        if (regionKey) {
          this._handleTriggerComplete('region_destroy', regionKey, data);
          delete gn.region;
        }
        // 区域和建筑都没了：清掉这个格点的“手动关闭驻扎”标记
        if (data.garrison_off) delete data.garrison_off[param.gridId];

        // 3) 从 actionList 中移除该条目
        delete data.actionList.civil[actionKey];
      }

      //2.结算当前回合行动事件
      const exploreNearReports = []; // 【探索周边】的结果，第 13 步弹窗展示
      for (const [actionType, params] of Object.entries(result)) {
        switch (actionType) {
          case 'military':
            for (const [actionMilitary, param] of Object.entries(params)) {
              switch (actionMilitary) {
                // 【探索地块】：确认地形
                case 'explore_terrain':
                  markEraFlag(data, 'explore_terrain'); // 时代任务记录：执行过探索地形（只记第一次）
                  if (data.military[param.soldier]) {
                    delete data.military[param.soldier].currentStatus;
                  }
                  for (const [gridId, terrain] of Object.entries(param.result)) {
                    if (!data.map.grids[gridId]) data.map.grids[gridId] = {};
                    data.map.grids[gridId].terrain = terrain;
                  }
                  break;
              }
              // 【探索周边】：投 1D6（解锁【信仰】+1）触发事件、发放奖励，被探索的格子视为已解锁（野地，同移民星舟开拓），清除斥候状态
              if (actionMilitary.startsWith('explore_near_')) {
                const scout = data.military[param.soldier];
                if (scout) delete scout.currentStatus;
                const terrainKey = MAPS.grids?.[param.gridId]?.type;
                const roll = rollExploreNear(data);
                // 从该点数的事件组里抽一个，格子地形"更容易出现的材料"权重更高（见 data/explore_event.js）
                const event = pickExploreNearEvent(roll.total, typeof terrainKey === 'string' ? terrainKey : null);
                const rewardText = applyExploreNearReward(data, event?.reward);
                if (param.gridId && !data.map.grids[param.gridId]) {
                  data.map.grids[param.gridId] = { region: null, buildings: {}, products: {} };
                }
                exploreNearReports.push({
                  terrainName: (typeof terrainKey === 'string' ? terrain[terrainKey]?.name : null) ?? '未知地形',
                  unitName: MILITARY_UNIT[scout?.name]?.name ?? '斥候',
                  roll, event, rewardText,
                  items: event?.reward?.item ?? null, // 结果弹窗里显示物品图标
                });
              }
              // 【征集资源】：写入资源并清除士兵状态
              if (actionMilitary.startsWith('get_resource_')) {
                markEraFlag(data, 'get_resource'); // 时代任务记录：执行过征集资源（只记第一次）
                if (data.military[param.soldier]) {
                  delete data.military[param.soldier].currentStatus;
                }
                if (param.resource && !isNaN(total[param.resource])) {
                  data.resource[param.resource] = (data.resource[param.resource] || 0) + param.resultNum;
                }
              }
              // 【训练兵组】：写入训练队列倒计时（资源已在 onSuccess 时扣除）
              if (actionMilitary.startsWith('train_soldier_')) {
                if (!data.military_training) data.military_training = {};
                // 只有尚未写入（首次结算）才初始化，避免覆盖已有倒计时
                if (!data.military_training[actionMilitary]) {
                  data.military_training[actionMilitary] = {
                    unitKey: param.unitKey,
                    round: param.round ?? 1,
                  };
                }
              }
            }
            break;
          case 'civil':
            for (const [actionCivil, param] of Object.entries(params)) {
              // 【建造区域】
              if (actionCivil.startsWith('build_region')) {
                data.map.grids[param.gridId].createRegion = {
                  targetRegion: param.regionKey,
                  num: REGION[param.regionKey].round,
                }
              }
              // 【升级区域】：沿用 createRegion 倒计时，完工时 grid.region 直接替换为新区域；
              // 倒计时期间原区域继续生效。有升级次数限制的组（如王城）在这里永久记录已使用。
              else if (actionCivil.startsWith('upgrade_region')) {
                const upGrid = data.map.grids[param.gridId];
                upGrid.createRegion = {
                  targetRegion: param.regionKey,
                  num: REGION[param.regionKey].round,
                  upgrade: true,
                  from: upGrid.region,
                };
                const upGroup = REGION[param.regionKey]?.upgrade_group;
                if (upGroup) {
                  if (!data.region_upgrade_used) data.region_upgrade_used = {};
                  data.region_upgrade_used[upGroup] = true;
                }
              }
              // 【空地开发】：第二圈的野地并入对应主城，成为正式的主城区域（分城格点，区域为空，可以再建区域）。
              // 野地上停着的移民星舟一并解散（同探索地形把野地并进城池时的做法）
              else if (actionCivil.startsWith('develop_wild_')) {
                const g = data.map.grids[param.gridId];
                if (g && !g.isMain && !g.hasMain && data.map.grids[param.mainGridId]?.isMain) {
                  if (g.soldier && data.military?.[g.soldier]) delete data.military[g.soldier];
                  const { soldier, ...rest } = g;
                  data.map.grids[param.gridId] = {
                    ...rest,
                    hasMain: param.mainGridId,
                    region: '',
                    buildings: g.buildings ?? {},
                    products: g.products ?? {},
                  };
                  // 分城格点要有 terrain 才能建区域（同探索地形）：从地图配置取，多种地形随机一个
                  if (!data.map.grids[param.gridId].terrain) {
                    data.map.grids[param.gridId].terrain = pickMapTerrain(param.gridId);
                  }
                }
              }
              // 【建造建筑】
              else if (actionCivil.startsWith('build_building')) {
                const gn = data.map.grids[param.gridId];
                if (!gn.createBuilding) gn.createBuilding = {};
                gn.createBuilding[param.buildingKey] = {
                  num: BUILDING[param.buildingKey].round,
                };
              }
              // 【研究科技】：techTree.startResearch 已在 onSuccess 里写入 researching，
              // 这里作为兜底确保数据一致（极少触发），实际倒计时结算在第5步
              else if (actionCivil.startsWith('research_tech_')) {
                if (!data.tech_tree.researching) data.tech_tree.researching = {};
                if (param.techId && !(param.techId in data.tech_tree.researching)) {
                  data.tech_tree.researching[param.techId] = param.round ?? 1;
                }
              }
              // 【科技】直接在科技系统里单独挂载事件
            }
            break;
        }
      }

      // 3.结算每个【地块相关】的倒计时
      // completedRegionTriggers / completedBuildingTriggers 分开收集，
      // 统一在第9项（turn++ 之后）按顺序触发：先所有区域，再所有建筑
      const completedRegionTriggers = [];
      const completedBuildingTriggers = [];

      for (const [gridsId, gridsInfo] of Object.entries(data.map.grids)) {
        // 【建造区域】倒计时
        if (gridsInfo.createRegion) {
          gridsInfo.createRegion.num = (gridsInfo.createRegion.num || 0) - 1;
          if (gridsInfo.createRegion.num <= 0) {
            const completedRegionKey = gridsInfo.createRegion.targetRegion;
            data.map.grids[gridsId].region = completedRegionKey;
            delete gridsInfo.createRegion;

            const trigger = REGION[completedRegionKey]?.effect?.trigger?.onComplete;
            if (typeof trigger === 'function') {
              completedRegionTriggers.push({ regionKey: completedRegionKey, gridId: gridsId });
            }
          }
        }

        // 【建造建筑】倒计时（一个格子可能同时建造多栋建筑）
        if (gridsInfo.createBuilding) {
          for (const [buildingKey, buildingInfo] of Object.entries(gridsInfo.createBuilding)) {
            buildingInfo.num = (buildingInfo.num || 0) - 1;
            if (buildingInfo.num <= 0) {
              if (!gridsInfo.buildings) gridsInfo.buildings = {};
              gridsInfo.buildings[buildingKey] = true;
              delete gridsInfo.createBuilding[buildingKey];

              const trigger = BUILDING[buildingKey]?.effect?.trigger?.onComplete;
              if (typeof trigger === 'function') {
                completedBuildingTriggers.push({ buildingKey, gridId: gridsId });
              }
            }
          }
          // 清理空的 createBuilding 对象
          if (Object.keys(gridsInfo.createBuilding).length === 0) {
            delete gridsInfo.createBuilding;
          }
        }
      }

      // 3.3【分城地形补全】旧版【空地开发】并入的格子没写 terrain，导致不能建区域；这里给缺地形的分城格点补上
      for (const [gid, g] of Object.entries(data.map?.grids ?? {})) {
        if (g?.hasMain && !g.terrain) {
          const t = pickMapTerrain(gid);
          if (t) g.terrain = t;
        }
      }

      // 3.4【移民星舟行驶上限】已经行驶满 12 格（visitedGrids 含起始格，同 gridPanel 的 maxTravel）的移民星舟，
      // 回合结算时直接解散，不必等建城；它驻扎的格点保留为已发现的野地，只清掉 soldier 字段
      const MIGRATION_MAX_TRAVEL = 12;
      const expiredShips = [];
      for (const [sid, s] of Object.entries(data.military ?? {})) {
        if (!MILITARY_UNIT[s?.name]?.special_ability?.migration) continue;
        if ((s.visitedGrids?.length ?? 0) < MIGRATION_MAX_TRAVEL) continue;
        expiredShips.push(MILITARY_UNIT[s.name]?.name ?? s.name);
        delete data.military[sid];
        for (const g of Object.values(data.map?.grids ?? {})) {
          if (g?.soldier === sid) delete g.soldier;
        }
      }

      // 3.45【野蛮人入侵 · 主城沦陷】站在未沦陷主城上、本回合没被击败的野蛮人 → 主城沦陷（见 system/barbarian.js）。
      // 放在驻扎 / 人口消耗 / 收益计算之前：沦陷当回合，这座城就不再结算驻扎、人口，收益归 0
      const fallenMains = settleBarbarianCapture(data);
      // 主城全部沦陷：所有辅助系统失效（训练、科技研究暂停，只剩移民星舟能用）
      const realmCollapsed = isRealmCollapsed(data);

      // 3.5【训练倒计时】每回合减少1，完成后调用 military.addSoldier 获得兵组（主城全部沦陷时暂停）
      const trainingQueue = realmCollapsed ? {} : (data.military_training ?? {});
      const completedTraining = [];
      for (const [key, entry] of Object.entries(trainingQueue)) {
        entry.round = (entry.round ?? 1) - 1;
        if (entry.round <= 0) {
          completedTraining.push({ key, unitKey: entry.unitKey });
          delete trainingQueue[key];
        }
      }
      for (const { unitKey } of completedTraining) {
        military.addSoldier(unitKey, data, this);
      }

      // 3.8【驻扎结算】每个已建成的驻扎区域 / 建筑支付 驻扎人数×（种族繁育单价+额外消耗）的资源；
      // 付不起的整体失效，本回合不提供回合资源 / 额外行动条等增益（住房、槽位这类永久效果不受影响）。
      // 放在区域 / 建筑倒计时（第 3 步）之后，新建成的当回合就开始计；放在第 4 步之前，第 4 步按结果汇总收益。
      const garrisonReport = game.settleGarrison(data);
      const garrisonFailed = garrisonReport.filter(r => !r.ok);

      // 3.9【人口消耗】每个交人头税的人口（空闲人口）消耗一份种族繁育单价的资源，
      // 按付得起的份数结算：付了几份，第 4 步就有几个人口产生人头税（见 game.settlePopulationUpkeep）。
      // 本回合新繁衍的人口在第 10 步才加，不参与本回合的消耗和税收。
      const popUpkeepReport = game.settlePopulationUpkeep(data);
      const popUpkeepShort = popUpkeepReport.filter(r => r.paid < r.total);

      // ToDo:
      // 4.计算目前收益给下回合加
      // *注：每个地块依次结算，增加和减少，然后全部挂进回合收入里，然后给下回合去结算（包括人头税）
      const grids = data.map.grids;

      // 收入计算（区域 / 建筑 effect.turn + 空闲人口人头税）抽到了 game.computeTurnIncome：
      // 驻扎没付起或被玩家手动关闭的区域 / 建筑不产出。玩家手动开关驻扎时也会用它立刻刷新收入。
      data.resource ??= {};
      const incomeTotal = game.computeTurnIncome(data);
      for (const k of keys) total[k] += incomeTotal[k];

      for (const k of keys) {
        data.resource[`${k}_income`] = total[k];
      }

      // 4.5【野蛮人入侵 · 进军】收益按野蛮人本回合所在的格子算完之后，行进中的野蛮人朝目标主城前进一格
      moveBarbarians(data, (id) => this.mapView.getGridNeighbors(id));

      // *注：↓【BUFF类】的倒计时放在最后，避免太早有buff影响当前回合资源计算（比如：消耗文化换取额外行动的政策，这回合解锁的话应该下回合才开始扣资源，因为这回合拿不到额外的行动）

      // 5.【科技结算】
      if (data.tech_tree && !realmCollapsed) { // 主城全部沦陷时科技研究暂停
        const techFinished = [];

        for (const [techId, turns] of Object.entries(data.tech_tree.researching)) {
          const newTurns = turns - 1;

          if (newTurns <= 0) {
            techFinished.push(techId);
          } else {
            data.tech_tree.researching[techId] = newTurns;
          }
        }
        // 结束研究的统一最后删
        techFinished.forEach(techId => {
          delete data.tech_tree.researching[techId];
          data.tech_tree.unlocked[techId] = true;
        });
      }

      // ToDo:
      // 6.政策结算（暂时没做这个系统，以后再说，但是结算顺序是这个）

      // 7.结算完成后清空当前回合事件
      data.actionList = {
        civil: {},
        military: {},
        others: {},
      }
      // 8.回合增加（GM【进入下个回合（不计入回合）】会跳过这一步：上面的结算照常做，只是回合数不+1）
      if (this._gmSkipTurnIncrement) {
        this._gmSkipTurnIncrement = false;
      } else {
        data.process.turn++;
      }

      // 8.5【事件】在回合数 +1 之后检查所有事件的触发条件（data/event.js），满足的触发
      // （例如【野蛮人入侵】：第 20 回合刷新野蛮人）
      const eventTips = settleEventTriggers(data, (id) => this.mapView.getGridNeighbors(id));

      // 9.【Trigger 类事件结算】
      // 在 turn++ 之后执行，保证效果在新回合数据环境下生效
      // 顺序：先所有区域 onComplete，再所有建筑 onComplete
      for (const trigger of completedRegionTriggers) {
        this._handleTriggerComplete('region', trigger.regionKey, data);
      }
      for (const trigger of completedBuildingTriggers) {
        this._handleTriggerComplete('building', trigger.buildingKey, data);
      }

      // 10.【人口增加】繁衍行动在人口税收结算（第4步）之后写入，避免新增人口当回合就产生税收
      // （繁衍记录在 1.4 步从存档的行动列表里取出）
      for (const { gridId, count } of pendingBreeds) {
        const gn = data.map.grids[gridId];
        if (gn && count > 0) gn.population = (gn.population ?? 0) + count;
      }

      // 10.5【时代晋升】所有结算（行动、倒计时、trigger、人口增加）都完成之后统一判断：
      // 下一个时代的所有要求都完成了就晋升。放在保存之前，保证晋升结果一起存档。
      // 顺序：先刷新右上角的时代任务面板（让玩家看到本回合的完成情况），再结算晋升；
      // 晋升之后再刷新一次，面板切换成新时代的任务。
      markEraFlag(data, 'turn_end'); // 时代任务记录：结束过回合（只记第一次）
      this.topInfoBar?.refreshMissionPanel();
      if (this.checkEraPromotion(data)) {
        this.topInfoBar?.refreshMissionPanel();
      }

      // 10.8【GM 不计入回合】资源还原成结算前的数值（下回合收入照常重新计算，只是这次不入账）
      if (resSnapshot) {
        for (const k of RES_KEYS) data.resource[k] = resSnapshot[k];
      }

      // 11.保存数据
      saveSystem.save();
      // 12.刷新地图
      this.mapView.refreshMap(data.map);
      if (this.topInfoBar) {
        this.topInfoBar.refresh();
      }
      // 13.驻扎消耗 / 人口消耗付不起的提示（合成一条，避免两条提示叠在一起）
      const tipLines = [];
      if (garrisonFailed.length > 0) {
        const names = [...new Set(garrisonFailed.map(r => r.source))].join('、');
        tipLines.push(`${names}的驻扎消耗不足，本回合增益失效`);
      }
      if (popUpkeepShort.length > 0) {
        const lost = popUpkeepShort.reduce((s, r) => s + (r.total - r.paid), 0);
        const names = popUpkeepShort.map(r => r.name).join('、');
        tipLines.push(`${names}的人口消耗不足，${lost}个人口本回合不产生税收`);
      }
      if (expiredShips.length > 0) {
        tipLines.push(`${[...new Set(expiredShips)].join('、')}已行驶满 ${MIGRATION_MAX_TRAVEL} 格，已解散`);
      }
      for (const t of eventTips) tipLines.push(`${t}（详见任务面板下方的事件）`);
      if (fallenMains.length > 0) {
        const names = fallenMains.map(id => data.map.grids[id]?.name || '主城').join('、');
        tipLines.push(`【${names}】被野蛮人攻陷，城池全部收益归0`);
      }
      if (tipLines.length > 0) game.showTips(this, tipLines.join('\n'));
      // 14.【探索周边】结果弹窗
      showExploreNearResults(this, exploreNearReports);
      // 15.【野蛮人入侵】主城全部沦陷且没有移民星舟 → 游戏结束
      this.checkBarbarianGameOver();
    });

  }

  initWorld() {
    // 确保 map 存在
    if (!this.saveData.map) {
      this.saveData.map = {};
    }

    var saveData = this.saveData;

    //初始化行动
    if (!this.saveData.actionList || Object.keys(this.saveData.actionList).length === 0) {
      console.log('初始化行动列表...');
      this.saveData.actionList = {
        military: {},
        civil: {},
        others: {},
      }
      saveSystem.save().then(() => {
        console.log('初始化行动列表已保存');
      });
    }

    // 初始化训练队列
    if (!this.saveData.military_training) {
      this.saveData.military_training = {};
    }

    //初始化军事
    if (!this.saveData.military || Object.keys(this.saveData.military).length === 0) {
      var scout = 'scout';
      switch (this.saveData.race) {
        case 'centaur':
          scout = 'centaur_scout';
          break;
        case 'voidwalker':
          scout = 'devil_scout';
          break;
      }
      // 顺序 await 确保两个兵组时间戳不同（military.addSoldier 内部已保证唯一性）
      military.addSoldier(scout, this.saveData, this, () => {
        military.addSoldier(scout, this.saveData, this, () => {
          console.log('初始化军队列表已保存');
        });
      });
    }

    // 存档字段统一：以前建档时把塔罗牌的【特区】开关存成了 region，现在统一叫 district（和存档模板一致）
    if (typeof this.saveData.region === 'boolean') {
      this.saveData.district = this.saveData.district === true || this.saveData.region;
      delete this.saveData.region;
      saveSystem.save();
    }

    //// 临时测试模板
    // 把当前存档设为 GM 存档：取消下面这行的注释，进一次游戏（会自动存档），再注释回去。
    // 之后这个存档左下角就会出现 GM 面板；saveData.gm 只会在 true / false 之间切换，不会再被删掉。
    // this.saveData.gm ??= true; saveSystem.save();

    /// 测试结束
  }

  createMap() {
    const mapType = this.saveData.map_type;
    const mapConfig = MAPS;
    this.mapView = new MapView(this, mapConfig, this.saveData.map);
    //this.mapView.editMode.choosePanel();
  }

  createBottomBar() {
    this.bottomBar = new BottomBar(this);
  }

  createLeftSideBar() {
    this.leftSideBar = new LeftSideBar(this);
  }

  createTopInfoBar() {
    this.topInfoBar = new TopInfoBar(this);
  }

  // ── GM 面板（调试用）────────────────────────────────
  // 只有存档里有 gm 这一项（saveData.gm，true 或 false 都算）才会出现，普通玩家的存档没有这一项、看不到面板。
  // 这一项只能在代码里加（见 initWorld 里的说明），游戏里没有任何入口能加上；
  // 面板上【成为GM / 移除GM】只是把 saveData.gm 在 true / false 之间切换，不会删掉这一项。
  // saveData.gm === true 时才有 GM 权限（仓库显示全部物品、兵种 / 区域 / 建筑不限种族、副本不限时代等），
  // 为 false 时和普通玩家一样（方便用 GM 存档测试普通玩家的效果），但面板还在，可以随时再打开。
  // 屏幕左下角的常驻小面板，前两个按钮都可以【空行动】直接进入下个回合：
  //   · 进入下个回合（计入回合）    完整结算，回合数 +1（等同玩家点“下一回合”，只是不要求有行动）
  //   · 进入下个回合（不计入回合）  完整结算（收入、各种倒计时、时代判定都照常），但回合数不 +1
  // 成为GM 之后会多出【发放道具】按钮（只有 GM 模式下显示），可以把指定数量的道具直接发到仓库。
  // 位置想调整只改 GM_PANEL_MARGIN；面板在各系统全屏界面（深度 1000+）之下，打开那些界面时点不到。
  createGmPanel() {
    // 存档里没有 gm 这一项：普通玩家，不显示 GM 面板
    if (!this.saveData || !Object.prototype.hasOwnProperty.call(this.saveData, 'gm')) return;
    const W = 220, BTN_H = 30, GAP = 8, PAD = 10, TITLE_H = 22, GM_PANEL_MARGIN = 12;
    // 面板高度随按钮数变化：没开 GM 时只有【成为GM】一个按钮，开了 GM 才显示全部功能
    const calcH = (n) => PAD + TITLE_H + n * BTN_H + (n - 1) * GAP + PAD;
    let H = calcH(1);

    const panel = this.add.container(0, 0).setDepth(900).setScrollFactor(0);
    const bg = this.add.rectangle(0, 0, W, H, 0x000000, 0.6)
      .setOrigin(0, 0).setStrokeStyle(1, 0x888888, 0.8).setInteractive();
    // 悬停在面板上时锁住地图的拖动/滚轮，避免误操作地图
    bg.on('pointerover', () => {
      const mv = this.mapView;
      if (mv && mv.interactionEnabled) { mv.disableInteraction(); this._gmMapLocked = true; }
    });
    bg.on('pointerout', () => {
      if (this._gmMapLocked) { this._gmMapLocked = false; this.mapView?.enableInteraction(); }
    });
    panel.add(bg);
    panel.add(this.add.text(W / 2, PAD + TITLE_H / 2, 'GM', {
      fontSize: '14px', color: '#ffcc00', fontStyle: 'bold', padding: { top: 3 },
    }).setOrigin(0.5));

    // 按钮的位置由 layout() 按当前显示的按钮依次排列
    const addBtn = (label, color, onClick) => {
      const btn = this.add.rectangle(PAD, 0, W - PAD * 2, BTN_H, color, 1)
        .setOrigin(0, 0).setStrokeStyle(1, 0xffffff, 0.5).setInteractive({ useHandCursor: true });
      const txt = this.add.text(W / 2, BTN_H / 2, label, {
        fontSize: '13px', color: '#ffffff', fontStyle: 'bold', padding: { top: 3 },
      }).setOrigin(0.5);
      btn.on('pointerover', () => btn.setAlpha(0.8));
      btn.on('pointerout', () => btn.setAlpha(1));
      btn.on('pointerdown', () => btn.setAlpha(0.6));
      btn.on('pointerup', () => { btn.setAlpha(1); onClick(); });
      panel.add([btn, txt]);
      return { btn, txt };
    };
    // 成为GM / 移除GM：切换 saveData.gm，始终显示在第一个。GM 模式下仓库会显示全部物品（未拥有的数量为0）。
    // 按钮文字和颜色随当前 saveData.gm 状态切换；下面的其它功能只有开了 GM 才显示。
    const GM_ON_COLOR = 0x8e44ad, GM_OFF_COLOR = 0x7f8c8d;
    const gmBtn = addBtn(this.saveData.gm === true ? '移除GM' : '成为GM',
      this.saveData.gm === true ? GM_OFF_COLOR : GM_ON_COLOR, () => {
        this.saveData.gm = !(this.saveData.gm === true); // 只在 true / false 之间切换，不删除这一项
        const isGm = this.saveData.gm === true;
        gmBtn.txt.setText(isGm ? '移除GM' : '成为GM');
        gmBtn.btn.setFillStyle(isGm ? GM_OFF_COLOR : GM_ON_COLOR, 1);
        if (!isGm) { this._closeGmItemPanel(); this._closeSnapshotViewer(); this._closeRegionImageAdjust?.(); }
        this._closeGmEventPanel();
        this._closeGmMissionPanel();
        layout();
        saveSystem.save();
        game.showTips(this, isGm ? '已成为GM' : '已移除GM');
      });

    // ── 以下全部是 GM 模式专属（saveData.gm === true 才显示）──
    const gmOnlyBtns = [
      addBtn('进入下个回合（计入回合）', 0x27ae60, () => this.gmNextTurn(true)),
      // 不计入回合：回合数不 +1，并且不结算资源增减（见 TURN_FINALISED 里的 gmNoResource）
      addBtn('进入下个回合（不计入回合）', 0x2980b9, () => this.gmNextTurn(false)),
      addBtn('调整特区图片（大小 / 偏移）', 0xd35400, () => this.toggleRegionImageAdjust()),
      // 事件：点击后在 GM 面板右边列出可以手动触发的事件（见 toggleGmEventPanel）
      addBtn('事件', 0xa0522d, () => this.toggleGmEventPanel()),
      // 通过时代任务：GM 面板右边列出进入下个时代的任务，点一条就标记为通过（见 toggleGmMissionPanel）
      addBtn('通过时代任务', 0x6a1b9a, () => this.toggleGmMissionPanel()),
      // 发放道具（打开道具选择面板，见 toggleGmItemPanel）
      addBtn('发放道具到仓库', 0xb7950b, () => this.toggleGmItemPanel()),
      // 上传玩家进入新时代时自动下载的加密 txt，查看对方当时的存档状态
      addBtn('读取玩家存档', 0x16a085, () => this.gmReadSnapshot()),
    ];

    const place = (w, h) => panel.setPosition(GM_PANEL_MARGIN, h - H - GM_PANEL_MARGIN);
    // 按当前是否 GM 显示 / 隐藏 GM 专属按钮，依次排好位置，并调整面板高度（底边贴住屏幕下沿不变）
    const layout = () => {
      const isGm = this.saveData.gm === true;
      const shown = [gmBtn, ...(isGm ? gmOnlyBtns : [])];
      for (const b of gmOnlyBtns) { b.btn.setVisible(isGm); b.txt.setVisible(isGm); }
      shown.forEach((b, i) => {
        const y = PAD + TITLE_H + i * (BTN_H + GAP);
        b.btn.setY(y);
        b.txt.setY(y + BTN_H / 2);
      });
      H = calcH(shown.length);
      this._closeGmEventPanel(); // 面板高度变了，事件选项的位置跟着变，直接收起
      this._closeGmMissionPanel();
      bg.setSize(W, H);
      bg.input?.hitArea?.setSize(W, H);
      place(this.scale.width, this.scale.height);
    };
    layout();
    this.scale.on('resize', (size) => place(size.width, size.height));
    this.gmPanel = panel;
  }

  /**
   * GM【事件】：GM 面板右边列出 data/event.js 里的全部事件，点一个就立即触发一次（再点【事件】收起）。
   * GM 触发不看触发条件，也不记为已触发，不影响事件自己的自动触发（例如野蛮人入侵的第 20 回合）。
   */
  toggleGmEventPanel() {
    if (this._gmEventPanel) { this._closeGmEventPanel(); return; }
    this._closeGmMissionPanel(); // 两个面板在同一个位置，只开一个
    const events = Object.entries(EVENT).map(([key, ev]) => ({ label: ev.name, run: () => this._gmFireEvent(key) }));
    const W = 160, BTN_H = 30, GAP = 8, PAD = 10, TITLE_H = 22;
    const H = PAD + TITLE_H + events.length * BTN_H + (events.length - 1) * GAP + PAD;
    const gp = this.gmPanel;
    const gpBounds = gp?.getBounds();
    const x = (gpBounds ? gpBounds.right : 232) + 8;
    const y = (gpBounds ? gpBounds.bottom : this.scale.height - 12) - H;

    const panel = this.add.container(x, y).setDepth(901).setScrollFactor(0);
    panel.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.75).setOrigin(0, 0).setStrokeStyle(1, 0x888888, 0.8).setInteractive());
    panel.add(this.add.text(W / 2, PAD + TITLE_H / 2, '事件', {
      fontSize: '14px', color: '#ffcc00', fontStyle: 'bold', padding: { top: 3 },
    }).setOrigin(0.5));
    events.forEach((ev, i) => {
      const by = PAD + TITLE_H + i * (BTN_H + GAP);
      const btn = this.add.rectangle(PAD, by, W - PAD * 2, BTN_H, 0x8b4513, 1)
        .setOrigin(0, 0).setStrokeStyle(1, 0xffffff, 0.5).setInteractive({ useHandCursor: true });
      const txt = this.add.text(W / 2, by + BTN_H / 2, ev.label, {
        fontSize: '13px', color: '#ffffff', fontStyle: 'bold', padding: { top: 3 },
      }).setOrigin(0.5);
      btn.on('pointerover', () => btn.setAlpha(0.8));
      btn.on('pointerout', () => btn.setAlpha(1));
      btn.on('pointerdown', () => btn.setAlpha(0.6));
      btn.on('pointerup', () => { btn.setAlpha(1); ev.run(); });
      panel.add([btn, txt]);
    });
    this._gmEventPanel = panel;
  }

  _closeGmEventPanel() {
    this._gmEventPanel?.destroy(true);
    this._gmEventPanel = null;
  }

  /**
   * GM【通过时代任务】：GM 面板右边列出"进入下个时代"的全部任务（和右上角任务面板同一份 getNextEraMissions），
   * 点一条未完成的任务就标记为通过，再点一次取消（只能取消 GM 标记的，本来就完成的不受影响）。
   * 标记存在 saveData.storage.era_mission_pass[时代key][任务编号]；任务全部完成后照常在回合结算时晋升时代。
   */
  toggleGmMissionPanel() {
    if (this._gmMissionPanel) { this._closeGmMissionPanel(); return; }
    this._closeGmEventPanel(); // 两个面板在同一个位置，只开一个
    this._openGmMissionPanel();
  }

  _openGmMissionPanel() {
    const data = this.saveData;
    const info = getNextEraMissions(data, this);
    const W = 300, PAD = 10, TITLE_H = 24, GAP = 6;
    const panel = this.add.container(0, 0).setDepth(901).setScrollFactor(0);
    const bg = this.add.rectangle(0, 0, W, 10, 0x000000, 0.8).setOrigin(0, 0)
      .setStrokeStyle(1, 0x888888, 0.8).setInteractive();
    panel.add(bg);
    const title = !info ? '已是最后一个时代' : `进入【${info.nextEra.name}】的任务`;
    panel.add(this.add.text(W / 2, PAD + TITLE_H / 2, title, {
      fontSize: '14px', color: '#ffcc00', fontStyle: 'bold', padding: { top: 3 },
    }).setOrigin(0.5));

    let y = PAD + TITLE_H + 4;
    const missions = info?.missions ?? [];
    if (info && missions.length === 0) {
      panel.add(this.add.text(PAD, y, '这个时代没有任务', { fontSize: '13px', color: '#aaaaaa', padding: { top: 3 } }));
      y += 24;
    }
    missions.forEach((m, i) => {
      const label = `${i + 1}. ${m.info}（${m.current}/${m.target}）${m.gmPassed ? ' [GM通过]' : ''}`;
      const t = this.add.text(PAD + 8, y + 6, label, {
        fontSize: '13px', color: m.done ? '#4cd964' : '#dddddd', padding: { top: 3 },
        wordWrap: { width: W - PAD * 2 - 16, useAdvancedWrap: true },
      });
      const h = t.height + 12;
      // 本来就完成的（不是 GM 标记的）不能点
      const clickable = !m.done || m.gmPassed;
      const row = this.add.rectangle(PAD, y, W - PAD * 2, h, m.done ? 0x1e3d1e : 0x333333, 1).setOrigin(0, 0)
        .setStrokeStyle(1, 0x777777, 0.8);
      if (clickable) {
        row.setInteractive({ useHandCursor: true });
        row.on('pointerover', () => row.setAlpha(0.8));
        row.on('pointerout', () => row.setAlpha(1));
        row.on('pointerup', () => {
          data.storage ??= {};
          data.storage.era_mission_pass ??= {};
          const pass = (data.storage.era_mission_pass[info.nextKey] ??= {});
          if (pass[m.id]) delete pass[m.id];
          else pass[m.id] = true;
          saveSystem.save();
          this.topInfoBar?.refreshMissionPanel();
          game.showTips(this, pass[m.id] ? `已通过任务：${m.info}` : `已取消通过：${m.info}`);
          // 重新打开一次，刷新状态
          this._closeGmMissionPanel();
          this._openGmMissionPanel();
        });
      }
      panel.add([row, t]);
      y += h + GAP;
    });
    if (missions.length) {
      panel.add(this.add.text(PAD, y, '点击未完成的任务标记为通过，再点一次取消；\n全部完成后，回合结算时晋升时代', {
        fontSize: '12px', color: '#999999', padding: { top: 3 },
      }));
      y += 36;
    }
    const H = y + PAD;
    bg.setSize(W, H);
    bg.input?.hitArea?.setSize(W, H);

    const gpBounds = this.gmPanel?.getBounds();
    const x = (gpBounds ? gpBounds.right : 232) + 8;
    const py = Math.max(TOP_BAR_H + 8, (gpBounds ? gpBounds.bottom : this.scale.height - 12) - H);
    panel.setPosition(x, py);
    this._gmMissionPanel = panel;
  }

  _closeGmMissionPanel() {
    this._gmMissionPanel?.destroy(true);
    this._gmMissionPanel = null;
  }

  /** GM：立即触发一次事件 */
  _gmFireEvent(key) {
    const data = this.saveData;
    const tip = fireEvent(key, data, (id) => this.mapView.getGridNeighbors(id));
    if (tip == null) {
      game.showTips(this, `【${EVENT[key]?.name ?? key}】现在无法触发`);
      return;
    }
    saveSystem.save();
    this.mapView.refreshMap(data.map);
    this.topInfoBar?.refreshEventPanel();
    game.showTips(this, tip || `已触发【${EVENT[key]?.name ?? key}】`);
  }

  /**
   * GM：发放道具到仓库。面板在 GM 面板右边：
   *   上面是全部道具（按 item.js 配置表的书写顺序排列，点一下选中），下面选数量（−10 / −1 / +1 / +10，
   *   也可以点数量框后直接用键盘输入数字，回车确认），点【发放】把道具加进 saveData.item。
   */
  toggleGmItemPanel() {
    if (this._gmItemPanel) { this._closeGmItemPanel(); return; }
    if (this._regionAdjustPanel) this._closeRegionImageAdjust();   // 两个面板在同一个位置，只开一个

    const ids = [...ITEM_ORDER]; // 按 item.js 配置表的书写顺序
    const W = 520, PAD = 10, MARGIN = 12;
    const COLS = 4, CELL_GAP = 6, CELL_H = 26;
    const CELL_W = (W - PAD * 2 - CELL_GAP * (COLS - 1)) / COLS;
    const rows = Math.ceil(ids.length / COLS);
    const gridTop = PAD + 26;
    const gridH = rows * CELL_H + (rows - 1) * CELL_GAP;
    // 道具格子区域：放不下就限制高度、可以滚动（鼠标滚轮 / 拖右侧滑块），整个面板不超出屏幕（顶部让出资源条）
    const FIXED_H = gridTop + 14 + 22 + 10 + 30 + 12 + 30 + PAD; // 除道具格子以外的高度
    const maxViewH = Math.max(CELL_H * 3, this.scale.height - TOP_BAR_H - MARGIN * 2 - FIXED_H);
    const viewH = Math.min(gridH, maxViewH);
    const maxScroll = Math.max(0, gridH - viewH);
    let scrollY = 0;
    const H = FIXED_H + viewH;

    const panel = this.add.container(0, 0).setDepth(901).setScrollFactor(0);
    const bg = this.add.rectangle(0, 0, W, H, 0x000000, 0.75)
      .setOrigin(0, 0).setStrokeStyle(1, 0xb7950b, 0.9).setInteractive();
    // 悬停在面板上时锁住地图的拖动/滚轮
    bg.on('pointerover', () => { const mv = this.mapView; if (mv?.interactionEnabled) { mv.disableInteraction(); this._gmItemMapLocked = true; } });
    bg.on('pointerout', () => { if (this._gmItemMapLocked) { this._gmItemMapLocked = false; this.mapView?.enableInteraction(); } });
    panel.add(bg);

    const text = (x, y, s, style = {}) => {
      const t = this.add.text(x, y, s, { fontSize: '13px', color: '#ffffff', padding: { top: 3 }, ...style });
      panel.add(t);
      return t;
    };
    const button = (x, y, w, h, label, color, onClick) => {
      const b = this.add.rectangle(x, y, w, h, color, 1).setOrigin(0, 0)
        .setStrokeStyle(1, 0xffffff, 0.5).setInteractive({ useHandCursor: true });
      const t = this.add.text(x + w / 2, y + h / 2, label, {
        fontSize: '12px', color: '#ffffff', fontStyle: 'bold', padding: { top: 3 },
      }).setOrigin(0.5);
      b.on('pointerover', () => b.setAlpha(0.8));
      b.on('pointerout', () => b.setAlpha(1));
      b.on('pointerdown', () => b.setAlpha(0.6));
      b.on('pointerup', () => { b.setAlpha(1); onClick(); });
      panel.add([b, t]);
      return { b, t };
    };

    text(PAD, PAD, '发放道具到仓库', { fontSize: '14px', color: '#ffcc00', fontStyle: 'bold' });

    // 状态：选中的道具 / 数量 / 是否正在用键盘输入数量
    const st = { id: null, qty: 1, typing: false, buf: '' };
    const MAX_QTY = 9999;

    // ── 道具格子（放在可滚动的 gridLayer 里，用遮罩只显示 viewH 高的一段）──
    const gridLayer = this.add.container(0, 0);
    panel.add(gridLayer);
    const maskG = this.make.graphics({ x: 0, y: 0, add: false }).setScrollFactor(0);
    gridLayer.setMask(maskG.createGeometryMask());
    // 指针是否在格子的可视区域里（遮罩外面看不见的格子不响应点击 / 悬浮）
    const inView = (p) => p.x >= panel.x + PAD && p.x <= panel.x + W - PAD
      && p.y >= panel.y + gridTop && p.y <= panel.y + gridTop + viewH;
    const cells = {};
    ids.forEach((id, i) => {
      const x = PAD + (i % COLS) * (CELL_W + CELL_GAP);
      const y = gridTop + Math.floor(i / COLS) * (CELL_H + CELL_GAP);
      const cell = this.add.rectangle(x, y, CELL_W, CELL_H, 0x333333, 1).setOrigin(0, 0)
        .setStrokeStyle(1, 0x777777, 0.8).setInteractive({ useHandCursor: true });
      const t = this.add.text(x + CELL_W / 2, y + CELL_H / 2, `${id} ${ITEM[id]?.name ?? ''}`, {
        fontSize: '12px', color: '#dddddd', padding: { top: 3 },
      }).setOrigin(0.5);
      // 名字太长就缩小到放得下
      if (t.width > CELL_W - 6) t.setScale((CELL_W - 6) / t.width);
      cell.on('pointerover', (p) => { if (st.id !== id && inView(p)) cell.setFillStyle(0x4a4a4a, 1); });
      cell.on('pointerout', () => { if (st.id !== id) cell.setFillStyle(0x333333, 1); });
      cell.on('pointerup', (p) => { if (inView(p)) select(id); });
      gridLayer.add([cell, t]);
      cells[id] = { cell, t };
    });

    // 滚动条（内容放得下时不显示）：在右侧边距里
    const trackX = W - PAD / 2;
    const track = this.add.rectangle(trackX, gridTop, 4, viewH, 0xffffff, 0.15).setOrigin(0.5, 0);
    const thumbH = maxScroll > 0 ? Math.max(20, viewH * viewH / gridH) : viewH;
    const thumb = this.add.rectangle(trackX, gridTop, 6, thumbH, 0xffffff, 0.6).setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true, draggable: true });
    track.setVisible(maxScroll > 0);
    thumb.setVisible(maxScroll > 0);
    panel.add([track, thumb]);
    const setScroll = (v) => {
      scrollY = Phaser.Math.Clamp(v, 0, maxScroll);
      gridLayer.y = -scrollY;
      thumb.y = gridTop + (maxScroll > 0 ? (viewH - thumbH) * scrollY / maxScroll : 0);
    };
    this.input.setDraggable(thumb);
    thumb.on('drag', (p, dragX, dragY) => {
      const ratio = (viewH - thumbH) > 0 ? (dragY - gridTop) / (viewH - thumbH) : 0;
      setScroll(ratio * maxScroll);
    });
    this._gmItemWheel = (p, objs, dx, dy) => {
      if (maxScroll <= 0 || !inView(p)) return;
      setScroll(scrollY + (dy > 0 ? 1 : -1) * (CELL_H + CELL_GAP) * 2);
    };
    this.input.on('wheel', this._gmItemWheel);

    let y = gridTop + viewH + 14;
    const infoLine = text(PAD, y, '', { fontSize: '13px', color: '#aaddff' });
    y += 22 + 10;

    // ── 数量 ──
    const BW = 52, QW = W - PAD * 2 - BW * 4 - 6 * 4;
    button(PAD, y, BW, 30, '−10', 0x555555, () => setQty(st.qty - 10));
    button(PAD + (BW + 6), y, BW, 30, '−1', 0x555555, () => setQty(st.qty - 1));
    const qx = PAD + 2 * (BW + 6);
    const qBox = this.add.rectangle(qx, y, QW, 30, 0x111111, 1).setOrigin(0, 0)
      .setStrokeStyle(1, 0x888888, 1).setInteractive({ useHandCursor: true });
    const qText = this.add.text(qx + QW / 2, y + 15, '', {
      fontSize: '16px', color: '#ffffff', fontStyle: 'bold', padding: { top: 3 },
    }).setOrigin(0.5);
    panel.add([qBox, qText]);
    button(qx + QW + 6, y, BW, 30, '+1', 0x555555, () => setQty(st.qty + 1));
    button(qx + QW + 6 + BW + 6, y, BW, 30, '+10', 0x555555, () => setQty(st.qty + 10));
    y += 30 + 12;

    button(PAD, y, (W - PAD * 2 - 8) / 2, 30, '发放', 0x27ae60, () => grant());
    button(PAD + (W - PAD * 2 - 8) / 2 + 8, y, (W - PAD * 2 - 8) / 2, 30, '关闭', 0x2980b9, () => this._closeGmItemPanel());

    const refresh = () => {
      for (const [id, { cell, t }] of Object.entries(cells)) {
        const on = id === st.id;
        cell.setFillStyle(on ? 0xb7950b : 0x333333, 1);
        cell.setStrokeStyle(1, on ? 0xffe08a : 0x777777, on ? 1 : 0.8);
        t.setColor(on ? '#ffffff' : '#dddddd');
      }
      const owned = st.id ? (Number(this.saveData.item?.[st.id]) || 0) : 0;
      infoLine.setText(st.id ? `已选：${ITEM[st.id]?.name ?? st.id}（仓库现有 ${owned}）` : '先点上面选一个道具');
      qText.setText(st.typing ? `${st.buf}|` : String(st.qty));
      qBox.setStrokeStyle(st.typing ? 2 : 1, st.typing ? 0xffcc00 : 0x888888, 1);
    };
    const setQty = (n) => {
      st.typing = false;
      st.qty = Math.max(1, Math.min(MAX_QTY, Math.floor(Number(n) || 1)));
      refresh();
    };
    const select = (id) => { st.id = id; refresh(); };
    const grant = () => {
      if (st.typing) setQty(st.buf);
      if (!st.id) { game.showTips(this, '先选择要发放的道具'); return; }
      this.saveData.item ??= {};
      this.saveData.item[st.id] = (Number(this.saveData.item[st.id]) || 0) + st.qty;
      saveSystem.save();
      game.showTips(this, `已发放【${ITEM[st.id]?.name ?? st.id}】×${st.qty} 到仓库`);
      refresh();
    };

    // 点数量框 → 用键盘输入数字（Backspace 删除，Enter 确认，Esc 取消）
    qBox.on('pointerup', () => { st.typing = true; st.buf = ''; refresh(); });
    this._gmItemKeyHandler = (e) => {
      if (!st.typing) return;
      if (/^[0-9]$/.test(e.key)) { if (st.buf.length < 4) st.buf += e.key; }
      else if (e.key === 'Backspace') st.buf = st.buf.slice(0, -1);
      else if (e.key === 'Enter') { setQty(st.buf || st.qty); return; }
      else if (e.key === 'Escape') { st.typing = false; }
      else return;
      refresh();
    };
    this.input.keyboard?.on('keydown', this._gmItemKeyHandler);

    refresh();

    const place = (w, h) => {
      panel.setPosition(MARGIN + 220 + MARGIN, Math.max(TOP_BAR_H + MARGIN, h - H - MARGIN));
      // 遮罩跟着面板走（遮罩用的是屏幕坐标）
      maskG.clear();
      maskG.fillStyle(0xffffff, 1);
      maskG.fillRect(panel.x, panel.y + gridTop, W, viewH);
    };
    place(this.scale.width, this.scale.height);
    this._gmItemMaskG = maskG;
    this._gmItemResize = (size) => place(size.width, size.height);
    this.scale.on('resize', this._gmItemResize);
    this._gmItemPanel = panel;
  }

  _closeGmItemPanel() {
    if (!this._gmItemPanel) return;
    if (this._gmItemMapLocked) { this._gmItemMapLocked = false; this.mapView?.enableInteraction(); }
    if (this._gmItemResize) { this.scale.off('resize', this._gmItemResize); this._gmItemResize = null; }
    if (this._gmItemKeyHandler) { this.input.keyboard?.off('keydown', this._gmItemKeyHandler); this._gmItemKeyHandler = null; }
    if (this._gmItemWheel) { this.input.off('wheel', this._gmItemWheel); this._gmItemWheel = null; }
    this._gmItemPanel.destroy(true);
    this._gmItemMaskG?.destroy();
    this._gmItemMaskG = null;
    this._gmItemPanel = null;
  }

  // ── GM：读取玩家存档（时代存档 txt）──────────────────────────────

  /** 选择玩家导出的加密 txt → 解密校验 → 打开查看面板；文件不对或被改过时给出提示 */
  async gmReadSnapshot() {
    const file = await pickTextFile(''); // 不限制后缀：万一浏览器把文件存成了别的名字也能选
    if (!file) return;
    let payload;
    try {
      payload = decryptSnapshot(file.text);
    } catch (e) {
      game.showTips(this, `读取失败：${e.message}`);
      return;
    }
    if (!payload?.save) { game.showTips(this, '读取失败：文件里没有存档数据'); return; }
    this.showSnapshotViewer(payload, file.name);
  }

  /** 把存档快照整理成查看面板里的段落：[{ title, lines: [文字] }] */
  _buildSnapshotSections(payload) {
    const d = payload.save ?? {};
    const RES = { culture: '文化', food: '食物', magic: '魔石', mine: '矿石', wealth: '财富' };
    const res = d.resource ?? {};
    const race = RACES[d.race];
    const sub = race?.subraces?.[d.subRace];
    const exported = payload.exportedAt ? new Date(payload.exportedAt).toLocaleString() : '未知';
    const sections = [];
    // 明细：新版导出文件自带 details；旧版文件（format 1）没有，就从完整存档现算一份，缺的字段一律当空
    let det = payload.details;
    if (!det || typeof det !== 'object' || !Array.isArray(det.cities)) {
      try { det = buildEraDetails(d); } catch (e) { console.error('整理存档明细出错', e); det = {}; }
    }
    const arr = (v) => (Array.isArray(v) ? v : []);
    const turn = det.turn ?? d.process?.turn ?? payload.turn ?? 0;

    sections.push({ title: '基本信息', lines: [
      `存档名：${d.name || '（未命名）'}`,
      `种族：${race?.name ?? d.race ?? '未知'}${sub ? ` · ${sub.name}` : ''}`,
      `时代：${ERA[d.process?.era]?.name ?? d.process?.era ?? '未知'}`,
      `当前回合：第 ${turn} 回合`,
      `导出时间：${exported}`,
    ] });

    sections.push({ title: '资源', lines: Object.entries(RES).map(([k, name]) => {
      const inc = res[`${k}_income`];
      return `${name}：${Math.floor(res[k] ?? 0)}${inc != null ? `（每回合 ${inc >= 0 ? '+' : ''}${inc}）` : ''}`;
    }) });

    // ── 城市：每座主城 + 它拥有的分城（区域、建筑、奇观；建造中的写在“建造倒计时”里）──
    const grids = d.map?.grids ?? {};
    const cities = arr(det.cities);
    const totalPop = Object.values(grids).reduce((sum, g) => sum + (Number(g?.population) || 0), 0);
    const terrainName = (t) => (t ? (terrain[t]?.name ?? t) : '');
    const regionName = (k) => REGION[k]?.name ?? k;
    const buildingName = (k) => BUILDING[k]?.name ?? k;
    const gridLabel = (c) => {
      const tn = terrainName(c?.terrain);
      return `格点 ${c?.id ?? '?'}${tn ? `（${tn}）` : ''}`;
    };
    // 一个格点已建成的内容：区域、建筑、奇观
    const builtText = (c) => {
      const parts = [c?.region ? `区域：${regionName(c.region)}` : '区域：（未建）'];
      const bs = arr(c?.buildings);
      if (bs.length) parts.push(`建筑：${bs.map(buildingName).join('、')}`);
      if (c?.wonder) parts.push(`奇观：${WONDER[c.wonder]?.name ?? c.wonder}`);
      return parts.join('；');
    };
    const subCount = cities.reduce((n, c) => n + arr(c?.subCities).length, 0);
    sections.push({ title: `城市（主城 ${cities.length} 座，分城 ${subCount} 座，总人口 ${totalPop}）`, lines: cities.length
      ? cities.map(c => {
        const subs = arr(c?.subCities);
        const lines = [
          `【主城】${c?.name || c?.id}（${gridLabel(c)}）　人口 ${c?.population ?? 0}`,
          `　　${builtText(c)}`,
          subs.length ? `　　分城（${subs.length} 座）：` : '　　分城：（无）',
          ...subs.map(s => `　　　· ${gridLabel(s)}　${builtText(s)}`),
        ];
        return lines.join('\n');
      })
      : ['（没有城市）'] });
    const orphans = arr(det.orphanSubCities);
    if (orphans.length) {
      sections.push({ title: `未归属的分城（${orphans.length} 座）`, lines: orphans.map(s =>
        `${gridLabel(s)}（原属主城 ${s?.owner ?? '?'}）　${builtText(s)}`) });
    }

    // ── 建造倒计时：区域建造 / 升级、建筑建造、兵组训练、科技研究 ──
    const countdown = [];
    const gridCountdown = (c, owner) => {
      const where = `${owner}·${gridLabel(c)}`;
      const cr = c?.createRegion;
      if (cr && cr.target) {
        countdown.push(cr.upgrade
          ? `${where}：区域「${regionName(cr.from) || '?'}」升级为「${regionName(cr.target)}」，还需 ${cr.num} 回合`
          : `${where}：建造区域「${regionName(cr.target)}」，还需 ${cr.num} 回合`);
      }
      for (const b of arr(c?.createBuilding)) {
        countdown.push(`${where}：建造建筑「${buildingName(b?.key)}」，还需 ${b?.num ?? 0} 回合`);
      }
    };
    for (const c of cities) {
      const owner = c?.name || c?.id;
      gridCountdown(c, `${owner}（主城）`);
      for (const s of arr(c?.subCities)) gridCountdown(s, `${owner}（分城）`);
    }
    for (const s of orphans) gridCountdown(s, '未归属分城');
    for (const t of arr(det.training)) {
      countdown.push(`训练兵组「${MILITARY_UNIT[t?.unitKey]?.name ?? t?.unitKey ?? '?'}」，还需 ${t?.round ?? 0} 回合`);
    }
    for (const r of arr(det.researching)) {
      countdown.push(`研究科技「${TECH_TREE[r?.techId]?.name ?? r?.techId ?? '?'}」，还需 ${r?.round ?? 0} 回合`);
    }
    sections.push({ title: `建造倒计时（${countdown.length} 项）`, lines: countdown.length ? countdown : ['（没有进行中的建造）'] });

    const STAT = [['hp', '生命'], ['physical_attack', '物攻'], ['spell_attack', '魔攻'], ['armor', '护甲'],
      ['physical_defense', '物防'], ['magic_defense', '魔防'], ['mana', '魔力']];
    const army = Object.values(d.military ?? {});
    sections.push({ title: `兵组（${army.length} 个）`, lines: army.length
      ? army.map(s => {
        const name = MILITARY_UNIT[s.name]?.name ?? s.name;
        const st = STAT.map(([k, n]) => `${n}${s.stats?.[k] ?? 0}`).join(' ');
        const skills = Object.keys(s.ability ?? {}).filter(k => s.ability[k])
          .map(k => MILITARY_SKILL[k]?.name ?? k).join('、');
        return `${name} Lv.${s.level ?? 1}　${st}${skills ? `\n　　技能：${skills}` : ''}`;
      })
      : ['（没有兵组）'] });

    const unlocked = Object.keys(d.tech_tree?.unlocked ?? {}).filter(k => d.tech_tree.unlocked[k]);
    const researching = Object.entries(d.tech_tree?.researching ?? {});
    sections.push({ title: `科技（已解锁 ${unlocked.length} 项）`, lines: [
      unlocked.map(k => TECH_TREE[k]?.name ?? k).join('、') || '（无）',
      ...(researching.length ? [`研究中：${researching.map(([k, n]) => `${TECH_TREE[k]?.name ?? k}（剩 ${n} 回合）`).join('、')}`] : []),
    ] });

    // ── 学派进度：每个学派已选的分支和等级（Lv.当前 / 最高）──
    const schools = arr(det.academy);
    sections.push({ title: '学派', lines: schools.length
      ? schools.map(s => {
        const def = ACADEMY_SKILL[s?.school];
        const cats = Object.entries(s?.categories ?? {}).map(([ck, lv]) => {
          const cat = def?.category?.[ck];
          const max = Object.keys(cat?.skill ?? {}).length;
          return `${cat?.name ?? ck} Lv.${lv}${max ? `/${max}` : ''}`;
        }).join('、');
        return `${def?.name ?? s?.school}：${cats || '（还没选分支）'}`;
      })
      : ['（还没有加入学派）'] });

    // ── 副本进度：每一关的通关次数 ──
    const cleared = det.dungeon?.cleared && typeof det.dungeon.cleared === 'object' ? det.dungeon.cleared : {};
    const stageIds = Object.keys(DUNGEON ?? {});
    const clearedIds = stageIds.filter(id => (Number(cleared[id]) || 0) > 0);
    const unknownIds = Object.keys(cleared).filter(id => !DUNGEON?.[id] && (Number(cleared[id]) || 0) > 0);
    sections.push({ title: `副本（已通关 ${clearedIds.length}/${stageIds.length} 关）`,
      lines: clearedIds.length || unknownIds.length
        ? [
          ...stageIds.map(id => {
            const n = Number(cleared[id]) || 0;
            return `第 ${id} 关 ${DUNGEON[id]?.name ?? ''}：${n > 0 ? `通关 ${n} 次` : '未通关'}`;
          }),
          ...unknownIds.map(id => `关卡 ${id}：通关 ${cleared[id]} 次`),
        ]
        : ['（还没有通关过副本）'] });

    const bag = d.item ?? {};
    const items = ITEM_ORDER.filter(id => (Number(bag[id]) || 0) > 0);
    const unknown = Object.keys(bag).filter(id => !ITEM[id] && (Number(bag[id]) || 0) > 0);
    sections.push({ title: `仓库（${items.length + unknown.length} 种）`, lines: items.length || unknown.length
      ? [[...items.map(id => `${ITEM[id].name}×${bag[id]}`), ...unknown.map(id => `物品${id}×${bag[id]}`)].join('、')]
      : ['（空）'] });

    return sections;
  }

  /** 存档查看面板：可滚动的文字列表，底部【下载明文 JSON】【关闭】 */
  showSnapshotViewer(payload, fileName = '') {
    this._closeSnapshotViewer();
    const { width, height } = this.scale;
    const DEPTH = 2200;
    const W = Math.min(820, width - 60), H = Math.min(640, height - 40);
    const PAD = 24, TOP = 70, BOTTOM = 66;

    const overlay = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.55)
      .setDepth(DEPTH).setScrollFactor(0).setInteractive();
    const panel = this.add.container(width / 2, height / 2).setDepth(DEPTH + 1).setScrollFactor(0);
    panel.add(this.add.rectangle(0, 0, W, H, 0x12111e, 0.98).setStrokeStyle(2, 0xb8963e, 1));
    panel.add(this.add.text(0, -H / 2 + 26, '玩家存档', {
      fontSize: '22px', color: '#ffcc00', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));
    panel.add(this.add.text(0, -H / 2 + 52, fileName, {
      fontSize: '12px', color: '#8a8a8a', padding: { top: 2 },
    }).setOrigin(0.5));

    // 内容（可滚动）
    const areaTop = -H / 2 + TOP, areaH = H - TOP - BOTTOM, areaW = W - PAD * 2;
    const content = this.add.container(0, 0);
    panel.add(content);
    let y = areaTop;
    for (const sec of this._buildSnapshotSections(payload)) {
      const t = this.add.text(-W / 2 + PAD, y, `◆ ${sec.title}`, {
        fontSize: '16px', color: '#e6c77a', fontStyle: 'bold', padding: { top: 4 },
      });
      content.add(t);
      y += t.height + 4;
      for (const line of sec.lines) {
        const l = this.add.text(-W / 2 + PAD + 12, y, line, {
          fontSize: '14px', color: '#e8e2d0', padding: { top: 3 }, lineSpacing: 4,
          wordWrap: { width: areaW - 12, useAdvancedWrap: true },
        });
        content.add(l);
        y += l.height + 2;
      }
      y += 12;
    }
    const contentH = y - areaTop;
    const maxScroll = Math.max(0, contentH - areaH);
    const maskG = this.make.graphics();
    maskG.fillStyle(0xffffff);
    maskG.fillRect(width / 2 - W / 2 + 4, height / 2 + areaTop, W - 8, areaH);
    content.setMask(maskG.createGeometryMask());

    let scroll = 0;
    const bar = this.add.graphics();
    panel.add(bar);
    const drawBar = () => {
      bar.clear();
      if (maxScroll <= 0) return;
      const x = W / 2 - 12, thumbH = Math.max(30, areaH * areaH / contentH);
      bar.fillStyle(0xffffff, 0.12).fillRoundedRect(x - 3, areaTop, 6, areaH, 3);
      bar.fillStyle(0xb8963e, 0.9).fillRoundedRect(x - 3, areaTop + (areaH - thumbH) * (scroll / maxScroll), 6, thumbH, 3);
    };
    drawBar();
    const onWheel = (ptr, objs, dx, dy) => {
      if (maxScroll <= 0) return;
      scroll = Phaser.Math.Clamp(scroll + dy * 0.6, 0, maxScroll);
      content.y = -scroll;
      drawBar();
    };
    this.input.on('wheel', onWheel);

    // 按钮
    const btnY = H / 2 - BOTTOM / 2;
    const addBtn = (x, w, label, color, onClick) => {
      const b = this.add.rectangle(x, btnY, w, 38, color, 1).setStrokeStyle(1, 0xffffff, 0.5)
        .setInteractive({ useHandCursor: true });
      const t = this.add.text(x, btnY, label, {
        fontSize: '15px', color: '#ffffff', fontStyle: 'bold', padding: { top: 4 },
      }).setOrigin(0.5);
      b.on('pointerover', () => b.setAlpha(0.8));
      b.on('pointerout', () => b.setAlpha(1));
      b.on('pointerup', () => onClick());
      panel.add([b, t]);
    };
    addBtn(-100, 170, '下载明文 JSON', 0x2980b9, () => {
      const base = (fileName || '玩家存档.txt').replace(/\.txt$/i, '');
      downloadText(`${base}_明文.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    });
    addBtn(100, 170, '关闭', 0x7f8c8d, () => this._closeSnapshotViewer());

    this._snapshotViewer = { overlay, panel, maskG, onWheel };
  }

  _closeSnapshotViewer() {
    const v = this._snapshotViewer;
    if (!v) return;
    this.input.off('wheel', v.onWheel);
    v.maskG.destroy();
    v.panel.destroy(true);
    v.overlay.destroy();
    this._snapshotViewer = null;
  }

  /**
   * GM：调整特区图片（区域立绘的大小和位置偏移）。
   * 不需要地图上已经有这张图：打开一个单独的浮窗，里面画一小片六边形格子（中间 1 格 + 周围 6 格），
   * 中间那一格上显示当前特区的立绘，按和地图完全相同的规则摆放（宽度 = 六边形宽度 × 缩放，
   * 底边中心对齐六边形下顶点，再叠加 X / Y 偏移；左右两边和下方两条边之外的部分被切掉）。
   * 可以用 ◀ ▶ 依次切换每个配置了 map_image 的特区；拖动 = 移动，滚轮 = 缩放，也可以点按钮微调。
   * 参数直接改在 mapView 的微调表里，地图上已有的同款立绘会同步刷新；
   * 调好后点【复制参数】，粘贴到 region.js 对应区域的 map_image 里。
   */
  toggleRegionImageAdjust() {
    if (this._regionAdjustPanel) { this._closeRegionImageAdjust(); return; }
    this._closeGmItemPanel();   // 和发放道具面板只开一个
    const mv = this.mapView;
    if (!mv) return;
    const keys = Object.keys(REGION).filter(k => REGION[k]?.map_image && this.textures.exists(`region_map_${k}`));
    if (keys.length === 0) { game.showTips(this, '没有配置了图片的特区'); return; }

    const { width, height } = this.scale;
    const DEPTH = 2000;
    const W = 600, H = 560, PAD = 16;
    const cx = width / 2, cy = height / 2;
    const overlay = this.add.rectangle(cx, cy, width, height, 0x000000, 0.6).setDepth(DEPTH).setInteractive().setScrollFactor(0);
    const panel = this.add.container(cx, cy).setDepth(DEPTH + 1).setScrollFactor(0);
    panel.add(this.add.rectangle(0, 0, W, H, 0x12111e, 0.97).setStrokeStyle(1.5, 0xd35400, 0.9).setInteractive());
    if (mv.interactionEnabled) { mv.disableInteraction(); this._regionPanelLocked = true; }

    const txt = (x, y, s, size = '13px', color = '#ffffff', bold = false, ox = 0.5) => {
      const t = this.add.text(x, y, s, { fontSize: size, color, fontStyle: bold ? 'bold' : 'normal', padding: { top: 3 } }).setOrigin(ox, 0.5);
      panel.add(t);
      return t;
    };
    txt(0, -H / 2 + 22, '调整特区图片', '18px', '#ffcc00', true);
    const nameLine = txt(0, -H / 2 + 50, '', '15px', '#aaddff', true);
    const valueLine = txt(0, -H / 2 + 72, '', '13px', '#ffffff');

    // ── 六边形小地图：几何参数和 mapView 一致，整体按 S 缩小显示 ──
    const A = mv.HEX_APOTHEM, R = mv.HEX_RADIUS, T = mv.TILT_FACTOR;
    const S = 150 / (A * 2);                       // 中间格子显示成 150 像素宽
    const hexCY = 20;                              // 中间格子中心（面板坐标）
    const rowSp = R * 1.5 * T;
    const hexPts = mv.getHexagonPoints(R).map(p => ({ x: p.x * S, y: p.y * S }));
    const cells = [[0, 0], [-2 * A, 0], [2 * A, 0], [-A, -rowSp], [A, -rowSp], [-A, rowSp], [A, rowSp]];
    const hexG = this.add.graphics();
    panel.add(hexG);
    cells.forEach(([dx, dy], i) => {
      const pts = hexPts.map(p => ({ x: p.x + dx * S, y: p.y + dy * S + hexCY }));
      hexG.fillStyle(i === 0 ? 0x3a3550 : 0x23222f, 0.95).fillPoints(pts, true);
      hexG.lineStyle(i === 0 ? 2 : 1, i === 0 ? 0xff00ff : 0x555566, 1).strokePoints(pts, true);
    });

    // 立绘遮罩：和地图一致——六边形左右两条边、底部 V 形是硬边界，上方不限制（遮罩用屏幕坐标）
    const clipG = this.make.graphics({ x: 0, y: 0, add: false });
    clipG.fillStyle(0xffffff, 1).fillPoints([
      { x: cx - A * S, y: cy - H / 2 + 90 },
      { x: cx + A * S, y: cy - H / 2 + 90 },
      { x: cx + A * S, y: cy + hexCY + R * T * 0.5 * S },
      { x: cx, y: cy + hexCY + R * T * S },
      { x: cx - A * S, y: cy + hexCY + R * T * 0.5 * S },
    ], true);
    const clipMask = clipG.createGeometryMask();

    let idx = Math.max(0, keys.indexOf(mv.selectedRegionImageKey));
    let img = null;
    const outline = this.add.graphics();
    const curKey = () => keys[idx];
    const layout = () => {
      const key = curKey();
      const adj = mv.getRegionImageAdjust(key);
      img?.destroy();
      const dispW = A * 2 * adj.scale * S;
      img = game.addFittedImage(this, 0, 0, `region_map_${key}`, dispW, 100000);
      if (img) {
        img.setOrigin(0.5, 1).setPosition(adj.x * S, hexCY + R * T * S + adj.y * S).setMask(clipMask);
        panel.addAt(img, panel.getIndex(hexG) + 1);
        outline.clear().lineStyle(1, 0xffff00, 0.9)
          .strokeRect(img.x - img.displayWidth / 2, img.y - img.displayHeight, img.displayWidth, img.displayHeight);
      }
      nameLine.setText(`${REGION[key]?.name ?? key}（${key}）  ${idx + 1} / ${keys.length}`);
      valueLine.setText(`缩放 ${adj.scale}　X ${adj.x}　Y ${adj.y}`);
    };
    panel.add(outline);
    mv.selectRegionImage?.(curKey());

    const adjBy = (patch) => {
      const k = curKey();
      const a = mv.getRegionImageAdjust(k);
      mv.adjustRegionImage(k, {
        ...(patch.scale != null ? { scale: a.scale + patch.scale } : {}),
        ...(patch.x != null ? { x: a.x + patch.x } : {}),
        ...(patch.y != null ? { y: a.y + patch.y } : {}),
      });
      layout();
    };

    // 拖动 / 滚轮：作用在整个小地图区域上
    const zoneTop = -H / 2 + 90, zoneBottom = hexCY + rowSp * S + R * T * S;
    const zone = this.add.rectangle(0, (zoneTop + zoneBottom) / 2, W - 40, zoneBottom - zoneTop, 0xffffff, 0)
      .setInteractive({ draggable: true, useHandCursor: true });
    panel.add(zone);
    let dragFrom = null;
    zone.on('dragstart', (ptr) => { const a = mv.getRegionImageAdjust(curKey()); dragFrom = { px: ptr.x, py: ptr.y, x: a.x, y: a.y }; });
    zone.on('drag', (ptr) => {
      if (!dragFrom) return;
      mv.adjustRegionImage(curKey(), { x: dragFrom.x + (ptr.x - dragFrom.px) / S, y: dragFrom.y + (ptr.y - dragFrom.py) / S });
      layout();
    });
    zone.on('dragend', () => { dragFrom = null; });
    const onWheel = (ptr, objs, dx, dy) => {
      if (Math.abs(ptr.x - cx) > W / 2 - 20 || ptr.y < cy + zoneTop || ptr.y > cy + zoneBottom) return;
      adjBy({ scale: dy > 0 ? -0.01 : 0.01 });
    };
    this.input.on('wheel', onWheel);

    // ── 按钮 ──
    const addBtn = (x, y, w, label, color, onClick) => {
      const h = 28;
      const b = this.add.rectangle(x, y, w, h, color, 1).setStrokeStyle(1, 0xffffff, 0.5).setInteractive({ useHandCursor: true });
      const t = this.add.text(x, y, label, { fontSize: '12px', color: '#ffffff', fontStyle: 'bold', padding: { top: 3 } }).setOrigin(0.5);
      b.on('pointerover', () => b.setAlpha(0.8));
      b.on('pointerout', () => b.setAlpha(1));
      b.on('pointerdown', () => b.setAlpha(0.6));
      b.on('pointerup', () => { b.setAlpha(1); onClick(); });
      panel.add([b, t]);
    };
    const switchTo = (step) => {
      idx = (idx + step + keys.length) % keys.length;
      mv.selectRegionImage?.(curKey());
      layout();
    };
    let by = H / 2 - 128;
    addBtn(-150, by, 130, '◀ 上一个特区', 0x2c7a7b, () => switchTo(-1));
    addBtn(150, by, 130, '下一个特区 ▶', 0x2c7a7b, () => switchTo(1));
    txt(0, by, '拖动 = 移动　滚轮 = 缩放', '12px', '#bbbbbb');
    by += 36;
    const bw = 80, gap = 8, x0 = -((bw * 6 + gap * 5) / 2) + bw / 2;
    [['缩放 −', { scale: -0.01 }], ['缩放 +', { scale: 0.01 }], ['X −', { x: -1 }], ['X +', { x: 1 }], ['Y −（上）', { y: -1 }], ['Y +（下）', { y: 1 }]]
      .forEach(([label, patch], i) => addBtn(x0 + i * (bw + gap), by, bw, label, 0x555555, () => adjBy(patch)));
    by += 36;
    addBtn(-180, by, 110, '重置', 0x8e3b3b, () => { mv.resetRegionImageAdjust(curKey()); layout(); });
    addBtn(0, by, 150, '复制参数', 0x27ae60, () => this._copyRegionImageParams());
    addBtn(180, by, 110, '关闭', 0x2980b9, () => this._closeRegionImageAdjust());
    by += 28;
    this._regionParamsLine = txt(0, by, '', '11px', '#9fe29f');
    this._regionParamsLine.setWordWrapWidth(W - 40);

    layout();
    this._regionAdjustPanel = { panel, overlay, clipG, onWheel };
  }

  _closeRegionImageAdjust() {
    const p = this._regionAdjustPanel;
    if (this._regionPanelLocked) { this._regionPanelLocked = false; this.mapView?.enableInteraction(); }
    if (p) {
      this.input.off('wheel', p.onWheel);
      p.panel.destroy(true);
      p.overlay.destroy();
      p.clipG.destroy();
    }
    this._regionAdjustPanel = null;
    this._regionParamsLine = null;
  }

  /** 复制调整好的参数（优先写系统剪贴板，失败时退回 execCommand；同时在面板里和控制台显示，方便手动复制） */
  async _copyRegionImageParams() {
    const text = this.mapView?.getRegionImageParamsText() ?? '';
    if (!text) { game.showTips(this, '没有可复制的参数'); return; }
    console.log('都城图片参数：\n' + text);
    if (this._regionParamsLine) this._regionParamsLine.setText(text.replace(/\n/g, ' '));

    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch (e) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch (e2) { ok = false; }
    }
    game.showTips(this, ok ? '参数已复制到剪贴板' : '复制失败，参数已显示在面板里，可以手动复制');
  }

  /**
   * GM：空行动直接进入下个回合。
   * @param {boolean} countTurn true = 回合数 +1；false = 完整结算但回合数不变
   */
  gmNextTurn(countTurn) {
    const data = this.saveData;
    data.actionList ??= {};
    for (const k of ['civil', 'military', 'others']) data.actionList[k] ??= {};

    this._gmSkipTurnIncrement = !countTurn;
    try {
      this.events.emit('END_TURN');
    } finally {
      // 即使结算中途抛错也不能把“跳过回合+1”的标记带到下一次
      this._gmSkipTurnIncrement = false;
    }
  }

  bindEvents() {
    // 地图格子点击事件
    this.mapView.onGridClick = (gridId) => {
      console.log('clicked grid:', gridId);
      const gridData = this.saveData.map.grids[gridId];
      const data = this.saveData;
      console.log('grid data:', gridData);

      if (this.currentSystem) {
        this.closeCurrentSystem();
      }

      // 再次点击当前已高亮选中的格子 -> 取消选中并关闭面板，不再重新打开
      if (this.currentGridPanel && this.mapView.selectedGridId === gridId) {
        this.currentGridPanel.playExitAnimation(() => {
          this.currentGridPanel.destroy();
          this.currentGridPanel = null;
        });
        this.mapView.clearSelectedGrid();
        return;
      }

      // 选中新的格子（若之前有别的格子高亮，会自动取消它的高亮）
      this.mapView.setSelectedGrid(gridId);

      if (this.currentGridPanel) {
        // 播放退出动画后再创建新面板
        this.currentGridPanel.playExitAnimation(() => {
          this.currentGridPanel.destroy();
          this.currentGridPanel = null;

          // 创建新的网格面板
          this.currentGridPanel = new GridPanel(this, gridId, data);
        });
      } else {
        // 直接创建新的网格面板
        this.currentGridPanel = new GridPanel(this, gridId, data);
      }
    };

    // 底部栏按钮事件
    this.bottomBar.onPersonalClick = () => {
      // 如果有打开的格子面板，先关闭（同时取消地图上的选中高亮）
      if (this.currentGridPanel) {
        this.currentGridPanel.destroy();
        this.currentGridPanel = null;
        this.mapView.clearSelectedGrid();
      }

      this.openSystem('info');
    };

    this.bottomBar.onPackageClick = () => {
      // 如果有打开的格子面板，先关闭（同时取消地图上的选中高亮）
      if (this.currentGridPanel) {
        this.currentGridPanel.destroy();
        this.currentGridPanel = null;
        this.mapView.clearSelectedGrid();
      }

      this.openSystem('package');
    };

    // 侧边栏功能
    // 科技树
    this.leftSideBar.onTechTreeClick = () => {
      if (this.currentGridPanel) {
        this.currentGridPanel.playExitAnimation(() => {
          this.currentGridPanel.destroy();
          this.currentGridPanel = null;
          this.mapView.clearSelectedGrid();
          this.openSystem('tech_tree');
        });
      } else {
        this.openSystem('tech_tree');
      }
    };
    // 军事行动
    this.leftSideBar.onMilitaryClick = () => {
      if (this.currentGridPanel) {
        this.currentGridPanel.playExitAnimation(() => {
          this.currentGridPanel.destroy();
          this.currentGridPanel = null;
          this.mapView.clearSelectedGrid();
          this.openSystem('military');
        });
      } else {
        this.openSystem('military');
      }
    };
    // 行动列表
    this.leftSideBar.onActionListClick = () => {
      if (this.currentGridPanel) {
        this.currentGridPanel.playExitAnimation(() => {
          this.currentGridPanel.destroy();
          this.currentGridPanel = null;
          this.mapView.clearSelectedGrid();
          this.openSystem('action_list');
        });
      } else {
        this.openSystem('action_list');
      }
    };
    // 名人系统
    this.leftSideBar.onGreatPeopleClick = () => {
      if (this.currentGridPanel) {
        this.currentGridPanel.playExitAnimation(() => {
          this.currentGridPanel.destroy();
          this.currentGridPanel = null;
          this.mapView.clearSelectedGrid();
          this.openSystem('great_people');
        });
      } else {
        this.openSystem('great_people');
      }
    };

    this.events.on('create_region_btn', (gridId) => {
      console.log('准备在以下地块创建地形:', gridId);
      const data = this.saveData;
      this.currentRegionPanel = new CreateRegion(this, gridId, data);
    });

    this.events.on('build_region', (result) => {
      console.log('建造特区信息：', result);

      // 驻扎人口：空闲人口必须多于驻扎数
      const garrisonBlock = game.getGarrisonBlockReason(this.saveData, result.gridId, REGION[result.regionKey]);
      if (garrisonBlock) {
        game.showTips(this, garrisonBlock);
        return;
      }

      game.addAction('civil', 'build_region_' + result.gridId, result, {
        onFail: (info) => {
          if (info.reason === 'limit') {
            game.showTips(this, '民生行动数量超过上限');
          }
        }
      });
    });

    // 建造建筑：区域建造不消耗资源，建筑建造的资源在【确认建造】时立即扣除。
    // 只有扣除成功，才会把行动计入行动列表（开始建造）；任何一步失败都不扣资源、不计入行动。
    this.events.on('build_building', (result) => {
      console.log('建造建筑信息：', result);

      const data = this.saveData;
      const actionName = 'build_building_' + result.gridId + '_' + result.buildingKey;
      // 种族修正后的建筑成本（钩子 build_building，必须和 createBuilding.js 的显示/判足一致）
      const cost = applyRaceCostMods(
        'build_building', BUILDING[result.buildingKey]?.cost ?? {}, data.race, data.subRace,
        { data, gridId: result.gridId, buildingKey: result.buildingKey, isWonder: false }
      );
      data.resource ??= {};
      const res = data.resource;

      // 1) 已在建造队列中，避免重复扣费
      if (data.actionList?.civil?.[actionName]) {
        game.showTips(this, '该建筑已在建造中');
        return;
      }

      // 1.5) 【城市唯一】本城（主城+分城）任意格点已有 / 正在建造，则不可再建
      if (BUILDING[result.buildingKey]?.unique) {
        const hit = game.findUniqueBuildingInCity(data, result.gridId, result.buildingKey);
        if (hit) {
          game.showTips(this, `每座城市只能建造一座【${BUILDING[result.buildingKey].name}】`);
          return;
        }
      }

      // 1.6) 驻扎人口：空闲人口必须多于驻扎数（确认后这部分人口锁定）
      const garrisonBlock = game.getGarrisonBlockReason(data, result.gridId, BUILDING[result.buildingKey]);
      if (garrisonBlock) {
        game.showTips(this, garrisonBlock);
        return;
      }

      // 2) 行动条是否还有空位
      if (!game.hasAvailableAction('civil')) {
        game.showTips(this, '民生行动数量超过上限');
        return;
      }

      // 3) 资源是否足够
      const lacks = Object.entries(cost).filter(([k, v]) => (res[k] ?? 0) < v);
      if (lacks.length > 0) {
        game.showTips(this, '资源不足：' + lacks.map(([k]) => get.translation(k)).join('、'));
        return;
      }

      // 4) 立即扣除资源
      for (const [k, v] of Object.entries(cost)) {
        res[k] = (res[k] ?? 0) - v;
      }

      // 5) 扣除成功后才计入行动（开始建造）；若写入失败则退回已扣资源
      const ok = game.addAction('civil', actionName, result, {
        onSuccess: () => {
          this.topInfoBar?.refresh();
          // 行动写入成功后刷新 GridPanel，让 pending 状态的建筑条目立即显示
          this.events.emit('refresh_grid_panel', result.gridId);
        },
        onFail: (info) => {
          if (info.reason === 'limit') {
            game.showTips(this, '民生行动数量超过上限');
          }
        }
      });
      if (!ok) {
        for (const [k, v] of Object.entries(cost)) {
          res[k] = (res[k] ?? 0) + v;
        }
      }
    });

    // CreateRegion 确认建造后通知 GridPanel 刷新，避免面板信息残留旧数据
    this.events.on('refresh_grid_panel', (gridId) => {
      if (this.currentGridPanel && this.currentGridPanel.gridId === gridId) {
        // switchTab 会清空并重建当前 tab 的内容，以最新 saveData 为准
        this.currentGridPanel.switchTab(this.currentGridPanel.currentTab);
      }
    });

    // 繁衍人口：资源在 gridPanel 里立即扣除，繁衍记录已经作为行动写进 saveData.actionList.others，
    // 人口在回合结算第10步增加（见 TURN_FINALISED 的 1.4 / 10 步）。
    // game.addAction 是先存档、再回调扣资源的，所以这里再存一次档，把扣掉的资源也写进存档。
    this.events.on('breed_population', () => {
      saveSystem.save();
    });

    this.events.on('train_soldier', ({ unitKey, cost, round, unitName, selectedMainGn }) => {
      // 训练消耗的人口只能用【空闲人口】，被驻扎锁定的人口不能再被消耗
      if (cost?.population && selectedMainGn
        && game.getCityFreePopulation(this.saveData, selectedMainGn) < cost.population) {
        game.showTips(this, '空闲人口不足（部分人口已驻扎锁定）');
        return;
      }
      const actionKey = 'train_soldier_' + unitKey + '_' + Date.now();
      game.addAction('military', actionKey, { unitKey, cost, round, unitName, selectedMainGn }, {
        onSuccess: () => {
          const res = this.saveData.resource ?? {};
          const grids = this.saveData.map?.grids ?? {};
          // 立即扣除资源：population 从选定主城格点扣，其他从 resource 扣
          for (const [k, v] of Object.entries(cost)) {
            if (k === 'population' && selectedMainGn && grids[selectedMainGn]) {
              grids[selectedMainGn].population = (grids[selectedMainGn].population ?? 0) - v;
            } else {
              res[k] = (res[k] ?? 0) - v;
            }
          }
          this.topInfoBar?.refresh();

          if (!this.saveData.military_training) this.saveData.military_training = {};
          this.saveData.military_training[actionKey] = { unitKey, round };

          saveSystem.save();
        },
        onFail: (info) => {
          if (info.reason === 'limit') game.showTips(this, '军事行动数量超过上限');
        },
      });
    });

    this.events.on('create_building_btn', (gridId) => {
      console.log('准备在以下地块创建建筑:', gridId);
      const data = this.saveData;
      this.currentBuildingPanel = new CreateBuilding(this, gridId, data);
    });

    this.events.on('main_other_func_btn', (gridId) => {
      new GridMainOtherFunctions(this, this.saveData, gridId);
    });
    // 非主城格点面板的【升级区域】：直接弹出这一格的升级区域列表（规则同主城【其他功能】→【升级区域】）
    this.events.on('upgrade_region_btn', (gridId) => {
      GridMainOtherFunctions.openUpgradeRegionFor(this, this.saveData, gridId);
    });

    this.events.on('create_wonder_btn', (gridId) => {
      console.log('准备在以下地块创建奇迹:', gridId);
      const data = this.saveData;
      this.currentWonderPanel = new CreateWonder(this, gridId, data);
    });

    this.events.on('build_wonder', (info) => {
      console.log('在', info.gridId, '区域创建', info.wonderKey);
      this.saveData.map.grids[info.gridId].wonder = info.wonderKey;
      saveSystem.save().then(() => {
        console.log('奇迹创建成功！');
        this.saveData = saveSystem.currentSaveData;
        this.mapView.refreshMap(this.saveData.map);
        if (this.currentGridPanel) {
          this.currentGridPanel.playExitAnimation(() => {
            this.currentGridPanel.destroy();
            this.currentGridPanel = null;
            this.mapView.clearSelectedGrid();
          });
        }
      });
    });
  }

  /**
   * 【野蛮人入侵】游戏结束判定：主城全部沦陷，且没有移民星舟（见 system/barbarian.js）。
   * 回合结算末尾、解散移民星舟后、读档进入游戏时调用。结束后只能返回存档选择。
   */
  checkBarbarianGameOver() {
    if (this._gameOverShown || !this.saveData || !isBarbarianGameOver(this.saveData)) return false;
    this._gameOverShown = true;
    const { width, height } = this.scale;
    const DEPTH = 5000;
    const overlay = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.8)
      .setDepth(DEPTH).setScrollFactor(0).setInteractive();
    const box = this.add.container(width / 2, height / 2).setDepth(DEPTH + 1).setScrollFactor(0);
    box.add(this.add.rectangle(0, 0, 440, 230, 0x12111e, 0.97).setStrokeStyle(2, 0x8b4513, 1));
    box.add(this.add.text(0, -70, '游戏结束', {
      fontFamily: 'serif', fontSize: '30px', color: '#ff7043', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5));
    box.add(this.add.text(0, -10, '所有主城均已被野蛮人攻陷，\n且没有行驶中的移民星舟。', {
      fontFamily: 'sans-serif', fontSize: '17px', color: '#f5e6c8', align: 'center', padding: { top: 4 },
    }).setOrigin(0.5));
    const btn = this.add.image(0, 65, 'common_btn').setDisplaySize(180, 44).setInteractive({ useHandCursor: true });
    const btnTxt = this.add.text(0, 65, '返回存档选择', {
      fontFamily: 'sans-serif', fontSize: '17px', color: '#ffffff', stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5);
    btn.on('pointerover', () => btn.setAlpha(0.8));
    btn.on('pointerout', () => btn.setAlpha(1));
    btn.on('pointerup', () => {
      saveSystem.save();
      this.scene.start('SaveSelect');
    });
    box.add([btn, btnTxt]);
    void overlay;
    return true;
  }

  createOverlay() {
    if (this.overlay) return; // 已存在则不重复创建

    const { width, height } = this.scale;
    const centerX = width / 2;
    const centerY = height / 2;
    if (this.mapView) {
      this.mapView.disableInteraction();
    }
    if (this.leftSideBar) {
      this.leftSideBar.isDisabled = true;
    }

    // 创建半透明黑色遮罩
    this.overlay = this.add.rectangle(centerX, centerY, width, height, 0x000000, 0.5);
    this.overlay.setDepth(999);
    this.overlay.setInteractive();
    this.overlay.setAlpha(0);

    // 阻止所有鼠标事件穿透
    this.overlay.on('pointerdown', (pointer) => {
      pointer.event.stopPropagation();
    });
    this.overlay.on('pointermove', (pointer) => {
      pointer.event.stopPropagation();
    });
    this.overlay.on('pointerup', (pointer) => {
      pointer.event.stopPropagation();
    });

    // 阻止鼠标滚轮事件
    this.overlayWheelHandler = (pointer, gameObjects, deltaX, deltaY, deltaZ) => {
      if (this.systemOpen) {
        pointer.event.preventDefault();
        pointer.event.stopPropagation();
      }
    };
    this.input.on('wheel', this.overlayWheelHandler);

    // 淡入动画
    this.tweens.add({
      targets: this.overlay,
      alpha: 0.5,
      duration: 300,
      ease: 'Linear'
    });
  }

  // 移除遮罩层
  removeOverlay() {
    if (!this.overlay) return;
    if (this.mapView) {
      this.mapView.enableInteraction();
    }
    if (this.leftSideBar) {
      this.leftSideBar.isDisabled = false;
    }

    // 淡出动画
    this.tweens.add({
      targets: this.overlay,
      alpha: 0,
      duration: 200,
      ease: 'Linear',
      onComplete: () => {
        if (this.overlay) {
          this.overlay.destroy();
          this.overlay = null;
        }
      }
    });

    // 移除滚轮事件监听
    if (this.overlayWheelHandler) {
      this.input.off('wheel', this.overlayWheelHandler);
      this.overlayWheelHandler = null;
    }
  }

  /**
   * 打开系统面板
   * @param {string} systemType - 系统类型
   */
  openSystem(systemType) {
    console.log('打开系统:', systemType);

    // 【野蛮人入侵】主城全部沦陷：科技树、军事行动、名人这些辅助系统全部失效（个人信息、仓库、行动列表只是查看，照常能开）
    if (['tech_tree', 'military', 'great_people'].includes(systemType) && isRealmCollapsed(this.saveData)) {
      game.showTips(this, '所有主城均已沦陷，无法使用');
      return;
    }

    // 如果已有打开的系统，先关闭
    if (this.currentSystem) {
      this.closeCurrentSystem();
    }

    // 标记系统已打开并创建遮罩
    this.systemOpen = true;
    this.createOverlay();

    // 根据类型创建对应的系统
    switch (systemType) {
      case 'info':
        this.currentSystem = new InfoSystem(this, this.saveData);
        break;

      case 'package':
        this.currentSystem = new PackageSystem(this, this.saveData);
        break;

      case 'tech_tree':
        this.currentSystem = new TechTreeSystem(this, this.saveData);
        break;
      case 'military':
        this.currentSystem = new MilitarySystem(this, this.saveData);
        break;
      case 'action_list':
        this.currentSystem = new ActionListSystem(this, this.saveData);
        break;
      case 'great_people':
        this.currentSystem = new GreatPeopleSystem(this, this.saveData);
        break;

      default:
        console.warn('未知的系统类型:', systemType);
        // 如果系统类型无效，关闭遮罩
        this.systemOpen = false;
        this.removeOverlay();
    }
  }

  // 关闭当前打开的系统
  closeCurrentSystem() {
    if (this.currentSystem && this.currentSystem.destroy) {
      this.currentSystem.destroy();
      this.currentSystem = null;
    }

    // 标记系统已关闭并移除遮罩
    this.systemOpen = false;
    this.removeOverlay();
  }
  /**
   * 统一执行区域/建筑的 trigger 回调。
   * type 取值：
   *   'region'          → REGION[key].effect.trigger.onComplete
   *   'building'        → BUILDING[key].effect.trigger.onComplete
   *   'region_destroy'  → REGION[key].effect.trigger.onDestroy
   *   'building_destroy'→ BUILDING[key].effect.trigger.onDestroy
   */
  _handleTriggerComplete(type, key, data) {
    let config, triggerFn;
    if (type === 'region') {
      config = REGION[key];
      triggerFn = config?.effect?.trigger?.onComplete;
    } else if (type === 'building') {
      config = BUILDING[key];
      triggerFn = config?.effect?.trigger?.onComplete;
    } else if (type === 'region_destroy') {
      config = REGION[key];
      triggerFn = config?.effect?.trigger?.onDestroy;
    } else if (type === 'building_destroy') {
      config = BUILDING[key];
      triggerFn = config?.effect?.trigger?.onDestroy;
    }
    if (typeof triggerFn !== 'function') return;
    try {
      triggerFn({ savedata: data, scene: this });
    } catch (err) {
      console.error(`trigger.${type} [${key}] 执行出错:`, err);
    }
  }

  /**
   * 时代晋升判断：在每个回合所有结算完成之后调用（见 TURN_FINALISED 的 10.5 步）。
   * 规则：取当前时代的下一个时代（order+1），它的 mission（见 era.js）里所有要求的
   * filter 都返回 true 才晋升；每回合最多晋升一个时代。
   * 下一个时代没有配置 mission、或者某条要求没有 filter 函数时，视为条件不满足，不会晋升。
   * @returns {boolean} 本次是否发生了晋升
   */
  checkEraPromotion(data) {
    data.process ??= {};
    const info = getNextEraMissions(data, this);
    if (!info || info.missions.length === 0) return false;
    if (!info.missions.every(m => m.done)) return false;
    if (isEraCapped(data, this)) return false; // 下一个时代还没开放（era.js 的 ERA_OPEN_LIMIT），不晋升

    data.process.era = info.nextKey;
    // 进入时代奖励：在晋升的这一刻直接发放进背包（和晋升结果在同一次存档里），
    // 不跟随奖励界面——玩家在界面弹出前关掉游戏也不会丢奖励
    const prize = this.grantEraPrize(data, info.nextEra);
    // 非 GM 玩家：自动下载一份加密的时代存档（txt），GM 可以用【读取玩家存档】查看，见 system/saveExport.js
    if (data.gm !== true) {
      try { exportEraSnapshot(data, info.nextEra.name); }
      catch (e) { console.error('导出时代存档失败:', e); }
    }
    // 先播报时代名，播报关闭后再弹出奖励界面（没有奖励就不弹）
    this.showEraAnnouncement(info.nextEra.name, () => {
      if (prize.length > 0) this.showEraPrize(info.nextEra.name, prize);
    });
    return true;
  }

  /**
   * 发放进入时代的奖励（ERA[key].prize = { 物品编号: 数量 }），直接加进 saveData.item。
   * @returns {{ id: string, count: number }[]} 实际发放的奖励列表（给奖励界面显示）
   */
  grantEraPrize(data, era) {
    const list = [];
    for (const [id, n] of Object.entries(era?.prize ?? {})) {
      const count = Math.floor(Number(n) || 0);
      if (count <= 0) continue;
      data.item ??= {};
      data.item[id] = (Number(data.item[id]) || 0) + count;
      list.push({ id, count });
    }
    // 奖励界面按 item.js 配置表的书写顺序显示（和仓库一致），不按编号大小
    const rank = (id) => { const i = ITEM_ORDER.indexOf(String(id)); return i === -1 ? Infinity : i; };
    return list.sort((x, y) => rank(x.id) - rank(y.id));
  }

  /**
   * 进入时代的奖励界面（只负责显示，奖励已经在 grantEraPrize 里发放过了）：
   * 米色面板，物品图标 + 名称 + 数量，点【确定】关闭。图标纹理没加载过的先按需加载。
   */
  showEraPrize(eraName, prize) {
    const toLoad = prize.filter(p => ITEM[p.id]?.image && !this.textures.exists(`item_${p.id}`));
    if (toLoad.length > 0) {
      let loaded = 0;
      const onDone = () => {
        if (++loaded < toLoad.length) return;
        this.load.off('filecomplete', onDone);
        this.load.off('loaderror', onDone);
        this._buildEraPrizePanel(eraName, prize);
      };
      this.load.on('filecomplete', onDone);
      this.load.on('loaderror', onDone); // 素材缺失也继续，用文字兜底
      toLoad.forEach(p => this.load.image(`item_${p.id}`, ITEM[p.id].image));
      this.load.start();
      return;
    }
    this._buildEraPrizePanel(eraName, prize);
  }

  _buildEraPrizePanel(eraName, prize) {
    const { width, height } = this.scale;
    const DEPTH = 2100;
    const PANEL_BG = 0xe9dcb8, PANEL_STROKE = 0x8a6a2a, ICON_BG = 0x2a2418;

    const overlay = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.45)
      .setDepth(DEPTH).setScrollFactor(0).setInteractive(); // 挡住下面的地图点击
    const panel = this.add.container(width / 2, height / 2).setDepth(DEPTH + 1).setScrollFactor(0);

    // 物品格子：每行 5 个，奖励多时每行放更多（6 / 8 个），多了换行
    const BOX = 64, CELL_W = 104, CELL_H = 108;
    const PER_ROW = prize.length <= 10 ? 5 : prize.length <= 18 ? 6 : 8;
    const cols = Math.min(PER_ROW, prize.length);
    const rows = Math.ceil(prize.length / PER_ROW);
    const W = Math.max(360, cols * CELL_W + 60);
    const H = 120 + rows * CELL_H + 70;

    panel.add(this.add.rectangle(0, 0, W, H, PANEL_BG, 1).setStrokeStyle(3, PANEL_STROKE, 1));
    panel.add(this.add.text(0, -H / 2 + 34, '时代奖励', {
      fontSize: '24px', color: '#3b2a10', fontStyle: 'bold', fontFamily: 'serif', padding: { top: 4 },
    }).setOrigin(0.5));
    panel.add(this.add.text(0, -H / 2 + 68, `进入【${eraName}】，获得以下奖励，可在仓库查看`, {
      fontSize: '15px', color: '#8a6a2a', padding: { top: 4 },
    }).setOrigin(0.5));

    // 物品浮窗（和仓库的物品浮窗一致：名称 / 说明 / 细节参数 / 获取途径）
    let tip = null;
    const hideTip = () => { if (tip) { tip.destroy(true); tip = null; } };
    const moveTip = (ptr) => {
      if (!tip) return;
      let tx = ptr.x + 16, ty = ptr.y + 16;
      if (tx + tip._w > width - 8) tx = ptr.x - 16 - tip._w;
      if (ty + tip._h > height - 8) ty = ptr.y - 16 - tip._h;
      tip.setPosition(Math.max(8, tx), Math.max(8, ty));
    };
    const showTip = (def, id, ptr) => {
      hideTip();
      const TW = 240, pad = 10;
      tip = this.add.container(0, 0).setDepth(DEPTH + 10).setScrollFactor(0);
      const bg = this.add.rectangle(0, 0, TW, 10, 0x111122, 0.95).setOrigin(0, 0)
        .setStrokeStyle(1, 0xb8963e, 1);
      tip.add(bg);
      let ty = pad;
      const addLine = (text, style, gap) => {
        const t = this.add.text(pad, ty, text, {
          padding: { top: 2 }, wordWrap: { width: TW - pad * 2, useAdvancedWrap: true }, lineSpacing: 3, ...style,
        }).setOrigin(0, 0);
        tip.add(t);
        ty += t.height + gap;
      };
      addLine(def?.name ?? `物品${id}`, { fontSize: '16px', color: '#ffcc44', fontStyle: 'bold' }, 6);
      if (def?.info) addLine(def.info, { fontSize: '13px', color: '#dddddd' }, 6);
      // 细节参数（ITEM[id].property，如属性 / 类别 / 等级），每项一行
      const propLines = getItemPropertyLines(id);
      if (propLines.length > 0) addLine(propLines.join('\n'), { fontSize: '13px', color: '#e6c77a' }, 6);
      if (def?.ref) addLine(def.ref, { fontSize: '13px', color: '#9ec7ff' }, 6);
      const TH = ty - 6 + pad;
      bg.setSize(TW, TH);
      tip._w = TW; tip._h = TH;
      moveTip(ptr);
    };

    const gridTop = -H / 2 + 100;
    prize.forEach((p, i) => {
      const row = Math.floor(i / PER_ROW), col = i % PER_ROW;
      const inRow = Math.min(PER_ROW, prize.length - row * PER_ROW);
      const cx = (col - (inRow - 1) / 2) * CELL_W;
      const cy = gridTop + row * CELL_H + BOX / 2;
      const def = ITEM[p.id];

      // 物品方格：鼠标放上去显示物品浮窗（只有方格范围，名字文字不触发，和仓库一致）
      const box = this.add.rectangle(cx, cy, BOX, BOX, ICON_BG, 0.95).setStrokeStyle(2, PANEL_STROKE, 1)
        .setInteractive();
      box.on('pointerover', (ptr) => showTip(def, p.id, ptr));
      box.on('pointermove', (ptr) => moveTip(ptr));
      box.on('pointerout', () => hideTip());
      panel.add(box);
      const img = this.textures.exists(`item_${p.id}`)
        ? game.addFittedImage(this, cx, cy, `item_${p.id}`, BOX - 8, BOX - 8)
        : null;
      if (img) panel.add(img);
      else {
        panel.add(this.add.text(cx, cy, def?.name ?? `物品${p.id}`, {
          fontSize: '12px', color: '#c8b88a', align: 'center', padding: { top: 4 },
          wordWrap: { width: BOX - 6, useAdvancedWrap: true },
        }).setOrigin(0.5));
      }
      panel.add(this.add.text(cx + BOX / 2 - 3, cy + BOX / 2 - 2, `×${p.count}`, {
        fontSize: '14px', color: '#ffffff', fontStyle: 'bold', padding: { top: 2 },
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(1, 1));
      panel.add(this.add.text(cx, cy + BOX / 2 + 16, def?.name ?? `物品${p.id}`, {
        fontSize: '13px', color: '#3b2a10', fontStyle: 'bold', align: 'center', padding: { top: 4 },
        wordWrap: { width: CELL_W - 6, useAdvancedWrap: true },
      }).setOrigin(0.5, 0.5));
    });

    // 【确定】按钮：深蓝底白字（和副本商店一致）
    const btnY = H / 2 - 38;
    const btn = this.add.rectangle(0, btnY, 140, 42, 0x2b4878, 1).setStrokeStyle(2, 0x1a2d50, 1)
      .setInteractive({ useHandCursor: true });
    const btnTxt = this.add.text(0, btnY, '确定', {
      fontSize: '18px', color: '#ffffff', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    btn.on('pointerover', () => btn.setAlpha(0.85));
    btn.on('pointerout', () => btn.setAlpha(1));
    btn.on('pointerup', () => {
      hideTip();
      overlay.destroy();
      panel.destroy(true);
    });
    panel.add([btn, btnTxt]);

    // 奖励特别多、面板比屏幕还大时，整体等比缩小到能完整放进屏幕（上下左右各留 20px）
    const fitScale = Math.min(1, (width - 40) / W, (height - 40) / H);
    panel.setScale(fitScale * 0.9).setAlpha(0);
    overlay.setAlpha(0);
    this.tweens.add({ targets: panel, scale: fitScale, alpha: 1, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: overlay, alpha: 1, duration: 200 });
  }

  /**
   * 在屏幕中央播报时代升级信息：大标题淡入，停留 2 秒后淡出销毁（和原来一样）；
   * 播报期间点击屏幕任意位置可以提前关闭。关闭后调用 onClose（用来接着弹出时代奖励界面）。
   * @param {string} eraName - 新时代名称
   * @param {Function} [onClose] - 播报关闭（淡出结束）后的回调，只调用一次
   */
  showEraAnnouncement(eraName, onClose) {
    const { width, height } = this.scale;

    // 透明的全屏点击层：播报期间点击任意位置提前关闭
    const blocker = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.001)
      .setDepth(1999).setScrollFactor(0).setInteractive({ useHandCursor: true });

    // 半透明黑色遮罩，衬托文字
    const overlay = this.add.rectangle(width / 2, height / 2, width, height * 0.28, 0x000000, 0.55)
      .setDepth(2000)
      .setAlpha(0);

    const label = this.add.text(width / 2, height / 2 - 18, '进入新时代', {
      fontFamily: 'serif',
      fontSize: '22px',
      color: '#d4af6a',
    }).setOrigin(0.5).setDepth(2001).setAlpha(0);

    const title = this.add.text(width / 2, height / 2 + 22, eraName, {
      fontFamily: 'serif',
      fontSize: '48px',
      color: '#fff8e7',
      stroke: '#3a2000',
      strokeThickness: 6,
      shadow: { offsetX: 2, offsetY: 4, color: '#000', blur: 10, fill: true },
    }).setOrigin(0.5).setDepth(2001).setAlpha(0);

    const parts = [overlay, label, title];
    let closing = false;
    let holdTimer = null;
    const close = () => {
      if (closing) return;
      closing = true;
      holdTimer?.remove(false);
      blocker.destroy();
      this.tweens.killTweensOf(parts);
      this.tweens.add({
        targets: parts,
        alpha: 0,
        duration: 600,
        ease: 'Power2',
        onComplete: () => {
          parts.forEach(o => o.destroy());
          onClose?.();
        },
      });
    };
    blocker.on('pointerup', close);

    // 淡入，停留 2 秒后自动关闭
    this.tweens.add({
      targets: parts,
      alpha: 1,
      duration: 600,
      ease: 'Power2',
      onComplete: () => {
        if (!closing) holdTimer = this.time.delayedCall(2000, close);
      },
    });
  }

  closeGridPanel() {
    if (this.currentGridPanel) {
      this.currentGridPanel.destroy();
      this.currentGridPanel = null;
    }
    if (this.mapView) {
      this.mapView.clearSelectedGrid();
    }
  }
}