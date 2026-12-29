import { REGION } from './region.js';
import { TECH_TREE } from './tech_tree.js';

// 时代配置表
//
// 时代晋升规则：
//   时代不再由某个建筑/区域直接触发。每个回合【所有结算完成之后】（见 gameScene.js 的
//   checkEraPromotion），检查"下一个时代"的 mission 是否全部完成，全部完成就晋升到该时代
//   （每回合最多晋升一个时代）。
//
// 字段说明：
//   name    时代名称
//   order   时代顺序
//   mission 进入该时代需要完成的要求：{ 序号: { info, filter } }
//           info    要求的文字说明
//           filter({ savedata, scene }) → boolean，返回 true 表示这条要求已完成
//           target  （可选）需要完成的数量，默认 1；显示为 (当前/target)，如 (0/1)
//           progress({ savedata, scene }) → number（可选）当前完成的数量。
//                   有数量要求（target > 1）的要求写这个：当前数量 >= target 视为完成，
//                   此时不再使用 filter；没写 progress 的要求按 filter 判断，
//                   完成显示 (target/target)，未完成显示 (0/target)。
//           没有 mission 的时代（或者 mission 里缺 filter 的要求）视为"暂时无法晋升进入"。
//   prize   （可选）进入该时代时获得的奖励：{ [物品编号]: 数量 }，物品见 data/item.js。
//           晋升的那一刻直接发放进背包（saveData.item）并和晋升结果一起存档，
//           不依赖奖励界面是否被看到；之前已经进入过的时代不会补发（见 gameScene.js 的 checkEraPromotion）。

// ── 行动记录 ─────────────────────────────────────────
//
// 行动列表（actionList）每回合结算后就清空，时代任务判断时已经看不到"执行过什么行动"，
// 所以回合结算时把"做过某件事"记进存档（只记第一次，布尔值）：
//   saveData.storage.era_flags = { [记录key]: true }
// 目前记录的 key（写入位置见 gameScene.js 回合结算）：
//   explore_terrain  执行过【探索地形】
//   get_resource     执行过【征集资源】
//   turn_end         结束过回合（进入过下一回合）
// 以后新任务要记录别的行动，在结算处调用 markEraFlag(data, 'xxx') 即可。

/** 记录"做过某件事"：已经记录过的直接跳过，不重复写 */
export function markEraFlag(savedata, key) {
  if (!savedata || savedata.storage?.era_flags?.[key]) return;
  if (!savedata.storage || typeof savedata.storage !== 'object') savedata.storage = {};
  (savedata.storage.era_flags ??= {})[key] = true;
}

/** 是否做过某件事 */
export function hasEraFlag(savedata, key) {
  return savedata?.storage?.era_flags?.[key] === true;
}

// ── 判断辅助 ─────────────────────────────────────────

/** 遍历所有格点：[gridId, gridData] */
function allGrids(savedata) {
  return Object.entries(savedata?.map?.grids ?? {});
}

/** 该格点是否已建成【圣地】类区域（REGION 里 category.holy 的区域，含元灵专属的圣地） */
function isHolyGrid(gn) {
  return !!(gn?.region && REGION[gn.region]?.category?.holy);
}

/** 已解锁的非初始科技数量（初始科技 = 没有前置科技的，如打猎 / 开采 / 首领，开局就解锁） */
function countResearchedTechs(savedata) {
  const unlocked = savedata?.tech_tree?.unlocked ?? {};
  return Object.keys(unlocked).filter(id => unlocked[id] && (TECH_TREE[id]?.requires?.length ?? 0) > 0).length;
}

/** 该区域是否是【王城】（REGION 里 upgrade_group 为 capital 的特区：荣耀之都/奥术之城/铁血要塞/天启之城） */
function isCapitalRegion(regionKey) {
  return REGION[regionKey]?.upgrade_group === 'capital';
}

export const ERA = {
  primitive: {
    name: '原始时代',
    intro: '',
    order: 1,
  },
  slave: {
    name: '奴隶时代',
    intro: '',
    order: 2,
    mission: {
      1: {
        info: '在【军事】中执行一次【探索地形】',
        // 回合结算时记录（见 markEraFlag）；探索地形在回合结束时结算，所以结束回合后才算完成
        filter({ savedata }) {
          return hasEraFlag(savedata, 'explore_terrain');
        },
      },
      2: {
        info: '在【军事】中执行一次【征集资源】',
        filter({ savedata }) {
          return hasEraFlag(savedata, 'get_resource');
        },
      },
      3: {
        info: '在【行动】中进入【下一回合】',
        // 结束过一次回合即完成；旧存档没有记录时，回合数已经大于 1 也算完成
        filter({ savedata }) {
          return hasEraFlag(savedata, 'turn_end') || (savedata?.process?.turn ?? 1) > 1;
        },
      },
      4: {
        info: '科研：解锁1个【科技】',
        // 研究完成（进入 tech_tree.unlocked）才算，研究中的不算；开局自带的初始科技不算
        filter({ savedata }) {
          return countResearchedTechs(savedata) >= 1;
        },
      },
      5: {
        info: '市政：建造1个区域【圣地】',
        filter({ savedata }) {
          return allGrids(savedata).some(([, gn]) => isHolyGrid(gn));
        },
      }
    },
    prize: {
      21: 1,
      22: 1,
      23: 3,
      24: 3,
      25: 3,
    }
  },
  asiaMinor: {
    name: '小亚细亚之战',
    intro: '',
    order: 3,
    mission: {
      1: {
        info: '市政：在【圣地】建造1个建筑【神殿】',
        filter({ savedata }) {
          return allGrids(savedata).some(([, gn]) => isHolyGrid(gn) && !!gn.buildings?.temple);
        },
      },
      2: {
        info: '军事：训练1个兵组',
        // 开局自带 2 个兵组，兵组总数（saveData.military）达到 3 个即视为训练过 1 个
        filter({ savedata }) {
          return Object.keys(savedata?.military ?? {}).length >= 3;
        },
      },
      3: {
        info: '建都：训练1艘【移民星舟】并从主城【开拓远方】，建立第二个主城',
        // 主城（isMain 的格点）数量大于 1
        filter({ savedata }) {
          return allGrids(savedata).filter(([, gn]) => gn?.isMain).length > 1;
        },
      }
    },
    prize: {
      21: 1,
      22: 1,
      23: 4,
      24: 4,
      25: 4,
      51: 5,
      1001: 1, // 红色魔法石Lv1
      1011: 1, // 橙色魔法石Lv1
      1031: 1, // 蓝色魔法石Lv1
    }
  },
  empire: {
    name: '帝国时代',
    intro: '',
    order: 4,
    mission: {
      1: {
        info: '解锁科技【中央集权】',
        filter({ savedata }) {
          return !!savedata?.tech_tree?.unlocked?.gov_2;
        },
      },
      2: {
        info: '建都：将任意主城升级为任意首都王城',
        // 已建成（升级完成）的主城，其区域属于 capital 升级组（四个王城）
        filter({ savedata }) {
          return allGrids(savedata).some(([, gn]) => gn?.isMain && isCapitalRegion(gn.region));
        },
      },
    },
    prize: {
      21: 2,
      22: 2,
      23: 5,
      24: 5,
      25: 5,
      51: 5,
      115: 1,
      1002: 1, // 红色魔法石Lv2（物理攻击）
      1032: 1, // 蓝色魔法石Lv2（魔法攻击）
    }
  },
  attila: {
    name: '阿提拉',
    intro: '曾经辉煌的帝国已经建立起庞大的城市、完善的制度和强大的军团。\n然而，帝国的边疆正在发生变化。新的民族不断崛起，旧有的政治秩序受到冲击，曾经牢不可破的帝国体系也开始出现裂痕。\n一个新时代即将到来。',
    order: 5,
    mission: {
      1: {
        info: '市政：在首都王城建造建筑【市政厅】',
        // 已建成：任意一个王城（首都）区域的格点上，已有建成的【市政厅】（建造中的不算）
        filter({ savedata }) {
          return allGrids(savedata).some(([, gn]) => isCapitalRegion(gn?.region) && !!gn.buildings?.city_hall);
        },
      },
      2: {
        info: '军事：通关副本【沉眠的石灵】',
        // 副本第 3 关；通关记录 saveData.storage.dungeon.cleared = { [关卡id]: 通关次数 }（见 dungeonSelector.js）
        filter({ savedata }) {
          return (Number(savedata?.storage?.dungeon?.cleared?.['3']) || 0) > 0;
        },
      },
      3: {
        info: '探索：从主城【探索周边】，让首都王城拥有至少8个区域',
        target: 8,
        // 首都王城（区域属于 capital 升级组的主城）名下的格点数（hasMain 指向它的格点，不含主城自己）；
        // 第一圈最多 6 格，要再通过【探索周边】+【空地开发】把第二圈的格子并进来
        progress({ savedata }) {
          const grids = allGrids(savedata);
          let best = 0;
          for (const [gid, gn] of grids) {
            if (!gn?.isMain || !isCapitalRegion(gn.region)) continue;
            // 只算已经建成区域的格子（空地开发并入了、但还没建区域 / 区域还在建造中的不算）
            best = Math.max(best, grids.filter(([, g]) => g?.hasMain === gid && !!g.region).length);
          }
          return best;
        },
      },
    },
    prize: {
      23: 2,   // 普通文化符文
      24: 2,   // 普通食物符文
      25: 2,   // 普通矿物符文
      1041: 1, // 绿色魔法石Lv1
      1051: 1, // 紫色魔法石Lv1
      7008: 2, // 黑曜石
    }
  },
  dark: {
    name: '黑暗时代',
    intro: '',
    order: 6,
  },
  plague: {
    name: '大瘟疫',
    intro: '',
    order: 7,
    mission:{
      1:{
        info:'解锁【黑暗时代】政策之一',
      },
      2:{
        info:'将政体设置为【黑暗时代】政体之一'
      }
    }
  },
  renaissance: {
    name: '文艺复兴',
    intro: '',
    order: 8,
  },
  voyage: {
    name: '大航海',
    intro: '',
    order: 9,
  },
  victoria: {
    name: '维多利亚时代',
    intro: '',
    order: 10,
  },
}

/**
 * 是否到了"时代上限"（行动列表的【下一回合】按钮变成【时代上限】且不能点，见 actionList.js）：
 *   · 下一个时代完全没有配置任务（例如阿提拉 → 黑暗时代），或者已经是最后一个时代：直接锁住；
 *   · 有任务没有完成条件（没写 filter / progress，例如只写了 info: '暂无' 的任务）：
 *     等其它能完成的任务都完成了、只剩这种完成不了的任务时才锁住；在那之前照常进行下一回合。
 * GM【通过时代任务】标记通过的任务算作已完成。所有任务都有完成条件的，照常在回合结算时晋升。
 */
export function isEraCapped(savedata) {
  const currentOrder = ERA[savedata?.process?.era ?? 'primitive']?.order;
  if (currentOrder == null) return false;
  const nextEntry = Object.entries(ERA).find(([, era]) => era.order === currentOrder + 1);
  if (!nextEntry) return true; // 已经是最后一个时代
  const [nextKey, nextEra] = nextEntry;
  const missions = Object.entries(nextEra.mission ?? {});
  if (missions.length === 0) return true; // 下一个时代没有任务
  const passed = savedata?.storage?.era_mission_pass?.[nextKey] ?? {};
  const impossible = ([id, m]) => !passed[id] && typeof m?.filter !== 'function' && typeof m?.progress !== 'function';
  if (!missions.some(impossible)) return false; // 都能完成：照常玩、照常晋升
  // 有完成不了的：能完成的那些是否已经全部完成（完成情况和任务面板同一份 getNextEraMissions）
  const done = new Map((getNextEraMissions(savedata)?.missions ?? []).map(m => [m.id, m.done]));
  return missions.filter(e => !impossible(e)).every(([id]) => done.get(id));
}

/**
 * 查询"进入下一个时代"的任务完成情况（顶部任务面板显示、回合末晋升判断共用同一份结果）。
 * @returns {{ nextKey: string, nextEra: object, missions: { id: string, info: string, done: boolean, current: number, target: number, gmPassed?: boolean }[] } | null}
 *          已经是最后一个时代时返回 null；下一个时代没有配置 mission 时 missions 为空数组。
 */
export function getNextEraMissions(savedata, scene) {
  const currentKey = savedata?.process?.era ?? 'primitive';
  const currentOrder = ERA[currentKey]?.order;
  if (currentOrder == null) return null;

  const nextEntry = Object.entries(ERA).find(([, era]) => era.order === currentOrder + 1);
  if (!nextEntry) return null;
  const [nextKey, nextEra] = nextEntry;

  // GM【通过时代任务】手动标记通过的任务：saveData.storage.era_mission_pass = { [时代key]: { [任务编号]: true } }
  const passed = savedata?.storage?.era_mission_pass?.[nextKey] ?? {};
  const missions = Object.entries(nextEra.mission ?? {}).map(([id, m]) => {
    const target = Math.max(1, Number(m?.target) || 1);
    if (passed[id]) return { id, info: m?.info ?? '', done: true, current: target, target, gmPassed: true };
    const ctx = { savedata, scene };
    let current = 0;
    let done = false;
    // 没有 filter / progress 的要求视为未完成；判断函数抛错也按未完成处理
    try {
      if (typeof m?.progress === 'function') {
        current = Math.max(0, Math.min(target, Number(m.progress(ctx)) || 0));
        done = current >= target;
      } else if (typeof m?.filter === 'function') {
        done = !!m.filter(ctx);
        current = done ? target : 0;
      }
    } catch (err) {
      console.error(`时代要求判断出错 [${nextKey}] ${m?.info ?? ''}:`, err);
      current = 0;
      done = false;
    }
    return { id, info: m?.info ?? '', done, current, target };
  });
  return { nextKey, nextEra, missions };
}