// ─────────────────────────────────────────────
// 【野蛮人入侵】事件的玩法逻辑（事件本身的注册 / 触发条件见 data/event.js 的 EVENT.barbarian_invasion）
//
// 规则：
//   · 第 20 回合开始时（GM 可以随时手动触发），随机选一个未沦陷的主城，在距离它 10 格的随机位置刷新一组野蛮人；
//     之后每回合结算稳定朝这个主城前进一格（目标主城沦陷 / 不存在了才重新随机一个未沦陷主城）。
//   · 野蛮人走到己方已解锁的格子（空地 / 区域 / 主城）上时，地图上能看到它（格子变棕色），
//     对应格子的 gridPanel 换成【迎击蛮族】按钮（记 1 条其他行动，没有上限，选兵组进战斗；
//     被打倒的兵组标记阵亡 soldier.dead，之后任何战斗 / 行动都不能用）。
//   · 野蛮人所在的格子：本回合没被击败，这一格的收益归 0。
//   · 野蛮人站在主城上、回合结束时还没被击败 → 主城沦陷（主城格点写 fallen: true），
//     野蛮人驻守在沦陷的主城里不再移动；该主城及全部所属区域收益归 0，
//     城里的人口全部变为不可用（不能练兵、不交人头税，也不消耗，不会死），直到夺回主城。
//   · 在沦陷主城上【迎击蛮族】打赢 = 夺回主城。
//   · 不存在未沦陷的主城时，所有辅助系统失效（只有移民星舟的移动 / 建城 / 靠岸能用）；
//     此时如果也没有移民星舟，游戏结束。
//
// 存档：
//   saveData.storage.barbarian = {
//     spawned: true,                         // 老版本的"已经刷新过"记录（现在由 data/event.js 记在 storage.events.fired）
//     nextId: 2,
//     groups: { [组id]: { gridId, target, status: 'marching' | 'occupying' } },
//   }
//   沦陷的主城：saveData.map.grids[主城].fallen = true
//
// 这个文件只放纯数据逻辑（不依赖 Phaser / 场景），邻格查询由调用方传入 neighborsFn（mapView.getGridNeighbors）。
// ─────────────────────────────────────────────

import { MAPS } from '../data/map/EWland/map.js';
import { MILITARY_UNIT } from '../data/military_unit.js';
import { ITEM } from '../data/item.js';

export const BARBARIAN_CONFIG = {
  spawnTurn: 20,     // 第几回合自动触发（data/event.js 的 trigger 用）
  spawnDistance: 10, // 刷新位置距离目标主城的格数
  // 野蛮人兵组：格式同 data/dungeon.js 的关卡（name / position / team / units）。
  // team 为空时，迎击直接判定胜利（方便测试流程）
  battle: {
    name: '野蛮人',
    position: 'attack', // 野蛮人是进攻方（同顺位时先出手）
    units: {
      1: {
        name: '野蛮人',
        type: 'infantry',
        image: '', // 暂无素材：战斗里显示名字（有素材后填路径，如 'assets/military/barbarian.jpg'）
        equipments: {},
        basic_stats: {
          physical_attack: 6,  // 攻击
          physical_defense: 2, // 物防
          magic_defense: 2,    // 特防
          hp: 15,              // 体力
          armor: 2,            // 护甲
          military_order: 4,   // 顺位
          mana: 10,            // 蓝量
        },
        special_ability: {}, // 没有技能
        init_buff: {},
      },
    },
    team: ['1', '1', '1'], // 三个野蛮人
  },
  // 击退（打赢）一组野蛮人的奖励：{ [物品编号]: 数量 }，物品编号对应 data/item.js 的 ITEM
  reward: {
    23: 1,   // 普通文化符文
    24: 1,   // 普通食物符文
    25: 1,   // 普通矿物符文
    21: 2,   // 黄金祭币
    22: 2,   // 魔石结晶
    7002: 1, // 金锭
    7007: 1, // 玉珠
  },
};

/**
 * 发放击退野蛮人的奖励（BARBARIAN_CONFIG.reward）进仓库。
 * @returns {string} 展示用的奖励文字，如"获得奖励：普通文化符文×1、…"（没有奖励返回空字符串）
 */
export function grantBarbarianReward(saveData) {
  const parts = [];
  for (const [itemId, count] of Object.entries(BARBARIAN_CONFIG.reward ?? {})) {
    if (!(count > 0)) continue;
    saveData.item ??= {};
    saveData.item[itemId] = (Number(saveData.item[itemId]) || 0) + count;
    parts.push(`${ITEM[itemId]?.name ?? `物品${itemId}`}×${count}`);
  }
  return parts.length ? `获得奖励：${parts.join('、')}` : '';
}

// ── 状态读取 ─────────────────────────────────

/** 取（并初始化）野蛮人存档 */
export function getBarbarianState(saveData) {
  saveData.storage ??= {};
  saveData.storage.barbarian ??= { spawned: false, nextId: 1, groups: {} };
  saveData.storage.barbarian.groups ??= {};
  return saveData.storage.barbarian;
}

/** 当前所有野蛮人组 [[id, group], ...]（只读，不初始化存档） */
export function getBarbarianGroups(saveData) {
  return Object.entries(saveData?.storage?.barbarian?.groups ?? {});
}

/** 某格子上的野蛮人组：{ id, group }，没有返回 null */
export function getBarbarianAt(saveData, gridId) {
  for (const [id, group] of getBarbarianGroups(saveData)) {
    if (group?.gridId === gridId) return { id, group };
  }
  return null;
}

/** 某格子是否属于沦陷的城池（沦陷主城本身，或 hasMain 指向沦陷主城的分城格点）。只需要 grids */
export function isCityFallen(grids, gridId) {
  const g = grids?.[gridId];
  if (!g) return false;
  if (g.isMain) return !!g.fallen;
  if (g.hasMain) return !!grids[g.hasMain]?.fallen;
  return false;
}

/** 这一格本回合是否没有收益：有野蛮人，或所属城池已沦陷 */
export function isGridSuppressed(saveData, gridId) {
  return isCityFallen(saveData?.map?.grids, gridId) || !!getBarbarianAt(saveData, gridId);
}

/** 未沦陷的主城格点 id 列表 */
export function getActiveMainIds(saveData) {
  return Object.entries(saveData?.map?.grids ?? {})
    .filter(([, g]) => g?.isMain && !g.fallen)
    .map(([id]) => id);
}

export function hasActiveMainCity(saveData) {
  return getActiveMainIds(saveData).length > 0;
}

/** 有过主城、但现在全部沦陷：所有辅助系统失效，只剩移民星舟能用 */
export function isRealmCollapsed(saveData) {
  const mains = Object.values(saveData?.map?.grids ?? {}).filter(g => g?.isMain);
  return mains.length > 0 && mains.every(g => g.fallen);
}

/** 是否还有移民星舟（行驶中的） */
export function hasMigrationShip(saveData) {
  return Object.values(saveData?.military ?? {}).some(s => !s?.dead && !!MILITARY_UNIT[s?.name]?.special_ability?.migration);
}

/** 游戏结束：主城全部沦陷，且没有移民星舟 */
export function isBarbarianGameOver(saveData) {
  return isRealmCollapsed(saveData) && !hasMigrationShip(saveData);
}

// ── 地图寻路 ─────────────────────────────────

/** 地图拓扑上的有效邻格（只保留地图配置里存在的格子） */
function mapNeighbors(gridId, neighborsFn) {
  return (neighborsFn(gridId) ?? []).filter(n => n && MAPS.grids?.[n]);
}

/** 从 fromId 出发 BFS，返回 Map<格子, 步数>（maxDist 以内） */
function bfsDistances(fromId, neighborsFn, maxDist = Infinity) {
  const dist = new Map([[fromId, 0]]);
  const queue = [fromId];
  while (queue.length) {
    const cur = queue.shift();
    const d = dist.get(cur);
    if (d >= maxDist) continue;
    for (const n of mapNeighbors(cur, neighborsFn)) {
      if (dist.has(n)) continue;
      dist.set(n, d + 1);
      queue.push(n);
    }
  }
  return dist;
}

/** 最短路径 [from, ..., to]，走不到返回 null（不看地形，只看地图拓扑） */
function findPath(fromId, toId, neighborsFn) {
  if (fromId === toId) return [fromId];
  const prev = new Map([[fromId, null]]);
  const queue = [fromId];
  while (queue.length) {
    const cur = queue.shift();
    for (const n of mapNeighbors(cur, neighborsFn)) {
      if (prev.has(n)) continue;
      prev.set(n, cur);
      if (n === toId) {
        const path = [n];
        let p = cur;
        while (p != null) { path.unshift(p); p = prev.get(p); }
        return path;
      }
      queue.push(n);
    }
  }
  return null;
}

const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** 两格之间的步数（走不到返回 Infinity） */
export function getBarbarianDistance(fromId, toId, neighborsFn) {
  const path = findPath(fromId, toId, neighborsFn);
  return path ? path.length - 1 : Infinity;
}

// ── 回合结算 ─────────────────────────────────

/**
 * 刷新一组野蛮人（随机一个未沦陷主城，距离 spawnDistance 格）。什么时候刷由 data/event.js 决定
 * （第 20 回合自动触发 / GM 手动触发），这里不判断回合数，每调用一次就多刷一组。
 * @returns {{ id, gridId, target } | null}  没有未沦陷的主城等情况返回 null
 */
export function spawnBarbarians(saveData, neighborsFn) {
  const st = getBarbarianState(saveData);
  const mains = getActiveMainIds(saveData);
  if (!mains.length) return null;

  const target = pickRandom(mains);
  const want = BARBARIAN_CONFIG.spawnDistance;
  const dist = bfsDistances(target, neighborsFn, want);
  let cands = [...dist].filter(([, d]) => d === want).map(([id]) => id);
  if (!cands.length) {
    // 地图边缘凑不够 10 格：取能走到的最远一圈
    const far = Math.max(...dist.values());
    cands = [...dist].filter(([, d]) => d === far && d > 0).map(([id]) => id);
  }
  if (!cands.length) return null;

  const gridId = pickRandom(cands);
  const id = `b${st.nextId++}`;
  st.groups[id] = { gridId, target, status: 'marching' };
  return { id, gridId, target };
}

/**
 * 回合结算（计算下回合收益之前）：站在未沦陷主城上、本回合没被击败的野蛮人 → 主城沦陷，野蛮人驻守。
 * @returns {string[]} 本回合沦陷的主城 id
 */
export function settleBarbarianCapture(saveData) {
  const grids = saveData?.map?.grids ?? {};
  const fell = [];
  for (const [, group] of getBarbarianGroups(saveData)) {
    if (group.status !== 'marching') continue;
    const g = grids[group.gridId];
    if (g?.isMain && !g.fallen) {
      g.fallen = true;
      group.status = 'occupying';
      fell.push(group.gridId);
    }
  }
  return fell;
}

/**
 * 回合结算（计算下回合收益之后）：行进中的野蛮人朝目标主城前进一格。
 * 目标主城已沦陷 / 不是主城了，重新随机一个未沦陷的主城；一个都没有就原地不动。
 */
export function moveBarbarians(saveData, neighborsFn) {
  const grids = saveData?.map?.grids ?? {};
  for (const [, group] of getBarbarianGroups(saveData)) {
    if (group.status !== 'marching') continue;
    if (!grids[group.target]?.isMain || grids[group.target].fallen) {
      const mains = getActiveMainIds(saveData);
      if (!mains.length) continue;
      group.target = pickRandom(mains);
    }
    const path = findPath(group.gridId, group.target, neighborsFn);
    if (path && path.length > 1) group.gridId = path[1];
  }
}

/**
 * 击败一组野蛮人：从存档里移除；它驻守的是沦陷主城的话，夺回主城。
 * @returns {{ recovered: string|null } | null} recovered = 夺回的主城 id
 */
export function defeatBarbarian(saveData, groupId) {
  const st = saveData?.storage?.barbarian;
  const group = st?.groups?.[groupId];
  if (!group) return null;
  const g = saveData.map?.grids?.[group.gridId];
  let recovered = null;
  if (g?.isMain && g.fallen) {
    delete g.fallen;
    recovered = group.gridId;
  }
  delete st.groups[groupId];
  return { recovered };
}
