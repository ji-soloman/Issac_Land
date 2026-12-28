// ─────────────────────────────────────────────
// 事件（EVENT）：在某个条件满足时自动触发的游戏事件，GM 面板的【事件】按钮也可以随时手动触发。
//
// 每个事件的配置：
//   name     事件名（GM 面板的按钮、任务面板下方【事件】里的标题）
//   info     事件说明（显示在【事件】面板里）：字符串，或 ({ saveData, neighborsFn }) => 字符串（随局面变化的说明）
//   once     true = 自动触发只触发一次（记录在 saveData.storage.events.fired）
//   trigger({ saveData })            → boolean   自动触发条件（每回合结算、回合数 +1 之后判断一次）
//   fire({ saveData, neighborsFn })  → string|null   触发事件；返回提示文字，返回 null 表示这次没能触发（不记为已触发）
//   isActive({ saveData })           → boolean   事件是否正在进行（进行中才显示在【事件】面板里）
//   status({ saveData, neighborsFn }) → string[] 【事件】面板里事件说明下面的状态行
//   end({ saveData })                → boolean   （可选）持续型事件：触发后一直进行，直到 end 返回 true 才结束。
//                                                进行中记在 saveData.storage.events.active，不写 isActive；
//                                                进行中不会再次触发，结束后满足 trigger 可以再次触发（once 为 false 时）
//   replaces  ['事件key', ...]       （可选）这个事件进行中时，【事件】面板里不再显示这些事件（事件"更新成"这个）
//
// 自动触发 / 结束都在回合结算时判断（进入下一回合的时机），回合中途局面变化不会立刻触发或结束。
//
// neighborsFn：地图邻格查询（gameScene 传入 mapView.getGridNeighbors）。
// 自动触发：gameScene 回合结算 8.5 步调用 settleEventTriggers；GM 手动触发调用 fireEvent（不记为已触发，不影响自动触发）。
// ─────────────────────────────────────────────

import {
  BARBARIAN_CONFIG, spawnBarbarians, getBarbarianGroups, getBarbarianDistance,
  isRealmCollapsed, hasMigrationShip,
} from '../system/barbarian.js';

export const EVENT = {
  // 【野蛮人入侵】第 20 回合触发：随机一个未沦陷的主城，在距离它 10 格的位置刷新一组野蛮人（规则见 system/barbarian.js）
  barbarian_invasion: {
    name: '野蛮人入侵',
    // X = 行进中的野蛮人离目标主城最近的步数（每回合走一格，所以就是还有几回合抵达）
    info: ({ saveData, neighborsFn }) => {
      const marching = getBarbarianGroups(saveData).filter(([, g]) => g.status === 'marching');
      if (marching.length === 0) return '城池已被野蛮人攻陷，你失去了该主城的全部控制权！击败野蛮人即可夺回主城。';
      const ds = marching.map(([, g]) => getBarbarianDistance(g.gridId, g.target, neighborsFn)).filter(Number.isFinite);
      const x = ds.length ? Math.min(...ds) : '?';
      return `野蛮人在主城附近出现了，并且正向着主城前进！预计在${x}回合后抵达主城！请提前做好准备！若城池沦陷则你会失去该主城的全部控制权！`;
    },
    once: true,
    // 老存档兼容：之前版本记在 storage.barbarian.spawned 里，刷过的不再刷
    trigger: ({ saveData }) => (Number(saveData?.process?.turn) || 0) >= BARBARIAN_CONFIG.spawnTurn
      && !saveData?.storage?.barbarian?.spawned,
    fire: ({ saveData, neighborsFn }) => {
      const r = spawnBarbarians(saveData, neighborsFn);
      if (!r) return null;
      const grids = saveData.map?.grids ?? {};
      const seen = grids[r.gridId] ? '（在视野内）' : '（位置未知）';
      return `野蛮人入侵！一组野蛮人正向【${grids[r.target]?.name || '主城'}】进军${seen}`;
    },
    isActive: ({ saveData }) => getBarbarianGroups(saveData).length > 0,
    status: ({ saveData, neighborsFn }) => {
      const grids = saveData.map?.grids ?? {};
      return getBarbarianGroups(saveData).map(([, g]) => {
        const targetName = grids[g.target]?.name || '主城';
        if (g.status === 'occupying') return `野蛮人占领了【${grids[g.gridId]?.name || '主城'}】`;
        if (grids[g.gridId]) {
          const d = getBarbarianDistance(g.gridId, g.target, neighborsFn);
          return `野蛮人正向【${targetName}】进军（已发现，距离${Number.isFinite(d) ? d : '?'}格）`;
        }
        return `野蛮人正向【${targetName}】进军（位置未知）`;
      });
    },
  },

  // 【逃吧，这是我们文明最后的火种！】回合结算时主城全部沦陷（上一回合没把野蛮人清出主城），且还有行驶中的移民星舟：
  // 事件面板从【野蛮人入侵】更新成这个；直到己方所有主城都回归未沦陷（全部夺回）的那次回合结算才结束。
  last_ember: {
    name: '逃吧，这是我们文明最后的火种！',
    info: '驾驶移民星舟，建立新的主城，重整旗鼓夺回旧都！',
    once: false,
    trigger: ({ saveData }) => isRealmCollapsed(saveData) && hasMigrationShip(saveData),
    fire: () => '逃吧，这是我们文明最后的火种！',
    end: ({ saveData }) => !Object.values(saveData?.map?.grids ?? {}).some(g => g?.isMain && g.fallen),
    replaces: ['barbarian_invasion'],
  },
};

/**
 * 事件存档：saveData.storage.events = {
 *   fired:  { [事件key]: 最近一次自动触发时的回合数 },
 *   active: { [事件key]: true },   // 进行中的持续型事件（有 end 的）
 * }
 */
function getEventState(saveData) {
  saveData.storage ??= {};
  saveData.storage.events ??= {};
  saveData.storage.events.fired ??= {};
  saveData.storage.events.active ??= {};
  return saveData.storage.events;
}

/** 某个事件现在是否进行中：持续型事件看 storage.events.active，其他的看自己的 isActive */
function isEventActive(key, ev, saveData) {
  if (ev.end) return !!saveData?.storage?.events?.active?.[key];
  try { return !!ev.isActive?.({ saveData }); } catch (err) { console.error(`事件 ${key} 的 isActive 出错:`, err); return false; }
}

/**
 * 回合结算时检查所有事件的自动触发条件，满足的就触发。
 * @returns {string[]} 触发事件返回的提示文字
 */
export function settleEventTriggers(saveData, neighborsFn) {
  const st = getEventState(saveData);
  const tips = [];
  for (const [key, ev] of Object.entries(EVENT)) {
    // 进行中的持续型事件：只判断是否结束，不会再次触发
    if (ev.end && st.active[key]) {
      let done = false;
      try { done = !!ev.end({ saveData }); } catch (err) { console.error(`事件 ${key} 的 end 出错:`, err); }
      if (done) delete st.active[key];
      continue;
    }
    if (ev.once && st.fired[key] != null) continue;
    let ok = false;
    try { ok = !!ev.trigger?.({ saveData }); } catch (err) { console.error(`事件 ${key} 的 trigger 出错:`, err); }
    if (!ok) continue;
    const tip = ev.fire?.({ saveData, neighborsFn });
    if (tip == null) continue; // 没能触发（例如没有未沦陷的主城），下回合再试
    st.fired[key] = Number(saveData?.process?.turn) || 0;
    if (ev.end) st.active[key] = true;
    if (tip) tips.push(tip);
  }
  return tips;
}

/** GM 手动触发：不看触发条件，也不记为已触发（不影响之后的自动触发）。返回提示文字，null = 没能触发 */
export function fireEvent(key, saveData, neighborsFn) {
  const ev = EVENT[key];
  if (!ev) return null;
  const tip = ev.fire?.({ saveData, neighborsFn }) ?? null;
  if (tip != null && ev.end) getEventState(saveData).active[key] = true; // 持续型事件：开始进行（之后照常在回合结算时判断结束）
  return tip;
}

/** 正在进行的事件（任务面板下方【事件】里显示）：[{ key, name, info, status: string[] }] */
export function getActiveEvents(saveData, neighborsFn) {
  const activeKeys = Object.entries(EVENT).filter(([key, ev]) => isEventActive(key, ev, saveData)).map(([key]) => key);
  // 被进行中的事件"更新"掉的（replaces）不再显示
  const replaced = new Set(activeKeys.flatMap(key => EVENT[key].replaces ?? []));
  const list = [];
  for (const key of activeKeys) {
    if (replaced.has(key)) continue;
    const ev = EVENT[key];
    const ctx = { saveData, neighborsFn };
    const info = typeof ev.info === 'function' ? ev.info(ctx) : (ev.info ?? '');
    list.push({ key, name: ev.name, info, status: ev.status?.(ctx) ?? [] });
  }
  return list;
}
