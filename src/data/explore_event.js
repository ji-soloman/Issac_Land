import { ITEM } from './item.js';

// ═══════════════════════════════════════════════════
// 【探索周边】事件表（主城 → 其他功能 → 探索周边）
//
// 斥候探索主城第二圈的一格，回合结算时投一次 1D6 决定结果；
// 解锁科技【信仰】（religion_1）后结果 +1，范围从 1~6 变成 2~7。
// 探索完成后，被探索的格子视为已解锁（和移民星舟开拓出来的野地一样）。
//
// 每个点数对应一组事件（tier 是这一档的名字），投出后从这一组里抽一个：
//   id      事件编号
//   name    事件名
//   des     事件描述（结算弹窗里显示）
//   reward  奖励，可以同时写资源和物品，没有奖励就留空 {}：
//             资源：culture / food / magic / mine / wealth，例：{ food: 3, mine: 2 }
//             物品：item: { 物品编号: 数量 }，例：{ item: { 5001: 2 } }
//
// 地形偏好（见下面 EXPLORE_NEAR_TERRAIN_PREFER）：被探索格子的地形有"更容易出现的材料"时，
// 奖励里含这些材料的事件抽中权重 ×EXPLORE_NEAR_PREFER_WEIGHT，其余事件权重 1。
// ═══════════════════════════════════════════════════
export const EXPLORE_NEAR_EVENT = {
  1: {
    tier: '普通发现 · 无材料',
    events: [
      { id: '01', name: '遗弃的篝火', des: '斥候发现一处早已熄灭的篝火，附近散落着一些干粮和生活用品。看起来曾有一支队伍在此短暂停留。', reward: { food: 3 } },
      { id: '02', name: '石壁刻痕', des: '一面岩壁上刻着许多难以辨认的图案，似乎记录着某个古老部落的生活。斥候将图案临摹下来，带回部落研究。', reward: { culture: 2 } },
      { id: '03', name: '野果丛生', des: '一片灌木丛结满了成熟的野果，斥候采集了一些带回营地。', reward: { food: 4 } },
      { id: '04', name: '古老的石堆', des: '路边堆积着一些经过简单加工的石块，似乎是某个早期聚落留下的痕迹。', reward: { mine: 3 } },
      { id: '05', name: '动物足迹', des: '斥候发现大量动物脚印，沿着踪迹找到了一处水源附近的觅食地。', reward: { food: 3 } },
    ],
  },
  2: {
    tier: '普通发现 · 无材料',
    events: [
      { id: '06', name: '废弃的猎人营地', des: '一处简陋营地已经荒废许久，营火旁还遗留着一些未吃完的食物。斥候整理了营地，带走了能够利用的物资。', reward: { food: 5 } },
      { id: '07', name: '古老的祭祀遗址', des: '几块石头围成圆形，中央还残留着不明符号。斥候仔细记录了这些图案，认为它们可能与当地信仰有关。', reward: { culture: 4 } },
      { id: '08', name: '裸露的矿脉', des: '山坡上的岩层出现明显裂隙，露出了少量矿石。斥候顺手采集了一些。', reward: { mine: 5 } },
      { id: '09', name: '丰饶的河岸', des: '河岸边生长着茂密的野生植物，浅水中还能看到鱼群游动。斥候收集了一些食物。', reward: { food: 4 } },
      { id: '10', name: '远古石碑', des: '一块倾倒的石碑上刻着陌生文字，虽然大部分已经风化，但仍有一些内容值得研究。', reward: { culture: 5 } },
      { id: '11', name: '风化的洞穴', des: '洞穴中散落着许多石片和矿物碎屑，斥候挑选出其中较为完整的部分带回。', reward: { mine: 4 } },
      { id: '12', name: '迷途的商旅', des: '斥候遇到一支迷路的商旅，他们用随身携带的食物交换了一些关于周边地形的信息。', reward: { food: 3, culture: 2 } },
    ],
  },
  3: {
    tier: '一级材料 · 初级发现',
    events: [
      { id: '13', name: '盘羊踪迹', des: '山地间留下了成群盘羊的足迹，斥候循迹找到一处岩壁下的羊群栖息地，并收集到散落的羊毛。', reward: { item: { 5001: 1 } } }, // 羊毛
      { id: '14', name: '牧牛遗迹', des: '一处古老的牧场已经荒废，但附近仍能找到大型动物留下的角质残片。', reward: { item: { 5003: 1 } } }, // 牛角
      { id: '15', name: '河底珍珠', des: '浅滩中生活着一种奇异的鱼人，斥候发现岸边遗落着几颗晶莹的泪珠。', reward: { item: { 5004: 1 } } }, // 鱼人泪珠
      { id: '16', name: '雷鹰巢穴', des: '悬崖上有一座巨大的鸟巢，周围散落着带有细微电光的羽毛。斥候没有惊动巢穴中的雷鹰，悄悄取走了一根羽毛。', reward: { item: { 5006: 1 } } }, // 雷鹰羽毛
      { id: '17', name: '金色麦田', des: '一片野生麦田在阳光下泛着金黄色的光芒，麦穗饱满，显然已经成熟。', reward: { item: { 6001: 1 } } }, // 小麦
      { id: '18', name: '湿地稻丛', des: '斥候在浅水湿地中发现了一片天然生长的稻丛，收集了部分成熟稻穗。', reward: { item: { 6002: 1 } } }, // 水稻
      { id: '19', name: '巨大玉米', des: '一种从未见过的高大植物生长在河谷中，结出的果实颗粒饱满，形状十分奇特。', reward: { item: { 6003: 1 } } }, // 玉米
      { id: '20', name: '山谷高粱', des: '山谷中大片红色穗状植物随风摇曳，斥候采集了一些成熟的种子。', reward: { item: { 6004: 1 } } }, // 高粱
    ],
  },
  4: {
    tier: '一级材料 · 特殊发现',
    events: [
      { id: '21', name: '盘羊换角', des: '斥候在山岩间发现一只刚刚换角的盘羊，附近留有一小片尚未被风化的羊角碎屑。', reward: { item: { 5005: 1 } } }, // 盘羊角
      { id: '22', name: '古代金矿', des: '一处山体塌方露出了隐藏的矿脉，岩石表面夹杂着细小的金色颗粒。斥候收集了一些金粉。', reward: { item: { 7001: 1 } } }, // 金粉
      { id: '23', name: '银色溪流', des: '溪水冲刷过的岩石表面泛着银白色光泽，斥候发现其中含有少量天然银粉。', reward: { item: { 7003: 1 } } }, // 银粉
      { id: '24', name: '铜绿山壁', des: '山壁上覆盖着大片青绿色矿物沉积，斥候敲下部分岩石，发现其中含有铜粉。', reward: { item: { 7005: 1 } } }, // 铜粉
      { id: '25', name: '裂纹火晶', des: '一块红色晶体嵌在岩缝中，内部有细小的光点不断闪烁，表面布满天然裂纹。', reward: { item: { 8001: 1 } } }, // 裂纹火晶
      { id: '26', name: '裂纹冰晶', des: '洞穴深处异常寒冷，一块浅蓝色晶体凝结在岩壁上，晶体内部似乎封存着一丝寒气。', reward: { item: { 8002: 1 } } }, // 裂纹冰晶
      { id: '27', name: '河谷牧群', des: '斥候在河谷发现一群野牛迁徙留下的痕迹，附近散落着一些保存完好的牛角。', reward: { item: { 5003: 1 } } }, // 牛角
    ],
  },
  5: {
    tier: '一级材料 · 丰富发现',
    events: [
      { id: '28', name: '雷雨之后', des: '一场猛烈的雷暴过后，斥候在树下发现几根被击落的雷鹰羽毛，羽毛上仍残留着微弱的电流。', reward: { item: { 5006: 1 } } }, // 雷鹰羽毛
      { id: '29', name: '鱼人祭礼', des: '河岸边摆放着一圈奇异的贝壳，中央留有几滴闪烁着微光的液体。附近的鱼人似乎刚刚完成一场古老仪式。', reward: { item: { 5004: 1 } } }, // 鱼人泪珠
      { id: '30', name: '丰收的原野', des: '一片从未有人耕种过的原野上，野生小麦已经长成，斥候收集了其中最饱满的麦穗。', reward: { item: { 6001: 1 } } }, // 小麦
      { id: '31', name: '沉没的稻田', des: '一处古老的灌溉遗址被河水淹没，水底仍然生长着大片稻谷。', reward: { item: { 6002: 1 } } }, // 水稻
      { id: '32', name: '远古农田', des: '一片被藤蔓覆盖的古代农田中，仍有一些高大的玉米植株存活。', reward: { item: { 6003: 1 } } }, // 玉米
      { id: '33', name: '红穗平原', des: '平原上的高粱已经成熟，红色的穗子在风中摇摆。斥候收集了一些种子。', reward: { item: { 6004: 1 } } }, // 高粱
      { id: '34', name: '山羊迁徙地', des: '斥候在山谷中发现一处大型羊群迁徙路线，岩石上挂满了被蹭落的羊毛。', reward: { item: { 5001: 1 } } }, // 羊毛
      { id: '35', name: '金砂浅滩', des: '河流转弯处沉积着细密的金色砂粒，斥候用简易工具筛选出少量金粉。', reward: { item: { 7001: 1 } } }, // 金粉
    ],
  },
  6: {
    tier: '二级材料 · 稀有发现',
    events: [
      { id: '36', name: '盘羊王', des: '斥候在高山之巅发现一只体型惊人的盘羊，巨大的双角在阳光下泛着奇异的光泽。盘羊离开后，斥候找到了一截完整的角。', reward: { item: { 5005: 1 } } }, // 盘羊角
      { id: '37', name: '黄金祭坛', des: '一座被藤蔓掩盖的古代祭坛重见天日，祭坛中央放置着一块保存完好的金锭。', reward: { item: { 7002: 1 } } }, // 金锭
      { id: '38', name: '银月宝藏', des: '一处地下洞穴中藏有古代部族的遗物，其中一块银锭仍然闪烁着明亮的光泽。', reward: { item: { 7004: 1 } } }, // 银锭
      { id: '39', name: '古铜遗库', des: '斥候发现一处被岩石封住的储藏室，里面堆放着早期文明留下的铜制物资，其中有一块保存完好的铜锭。', reward: { item: { 7006: 1 } } }, // 铜锭
      { id: '40', name: '鱼人王的馈赠', des: '一位年迈的鱼人首领在河底留下了一颗温润的玉珠，似乎是某种古老契约的信物。', reward: { item: { 7007: 1 } } }, // 玉珠
      { id: '41', name: '黑曜石祭台', des: '火山遗迹深处矗立着一座黑色祭台，台面由完整的黑曜石打造而成。斥候敲下了一块保存完好的碎片。', reward: { item: { 7008: 1 } } }, // 黑曜石
      { id: '42', name: '失落的金库', des: '山洞中藏着一处古老的储藏室，里面的金属器皿早已腐朽，唯有一块金锭仍完好无损。', reward: { item: { 7002: 1 } } }, // 金锭
    ],
  },
  7: {
    tier: '二级材料 · 极珍贵发现',
    events: [
      { id: '43', name: '雷霆之巅', des: '雷鹰群栖息在一座终年雷电交加的山峰上，斥候发现一只脱落的巨大雷鹰角状羽冠，竟然蕴含着惊人的能量。', reward: { item: { 5006: 1 } } }, // 雷鹰羽毛
      { id: '44', name: '地底金脉', des: '一次地面塌陷暴露出深藏地下的天然金脉，斥候在碎石中发现了一块未经加工的完整金锭。', reward: { item: { 7002: 1 } } }, // 金锭
      { id: '45', name: '银色圣殿', des: '一座古老圣殿的石门已经坍塌，内部的祭品箱中竟然保存着一块银锭。', reward: { item: { 7004: 1 } } }, // 银锭
      { id: '46', name: '熔岩遗迹', des: '火山深处的一处古代遗迹中，散落着大量铜制器物，其中一块铜锭保存得异常完整。', reward: { item: { 7006: 1 } } }, // 铜锭
      { id: '47', name: '鱼人之泪', des: '一处深水洞窟中，一名鱼人守护者将一颗珍贵的玉珠交给斥候，作为对其没有打扰族群的回报。', reward: { item: { 7007: 1 } } }, // 玉珠
      { id: '48', name: '黑曜石王座', des: '一座被火山灰掩埋的遗迹中，矗立着一座由整块黑曜石雕刻而成的古老王座。斥候从王座边缘取下一块完整的黑曜石。', reward: { item: { 7008: 1 } } }, // 黑曜石
      { id: '49', name: '远古盘羊墓地', des: '山脉深处隐藏着一片盘羊墓地，地面上散落着许多巨大的羊角。斥候从中挑选了一只保存完好的盘羊角。', reward: { item: { 5005: 1 } } }, // 盘羊角
      { id: '50', name: '星落之地', des: '一颗不明天体曾坠落于此，撞击坑中残留着奇异的金属光泽。斥候在碎石中发现了一块被完整保存下来的金锭。', reward: { item: { 7002: 1 } } }, // 金锭
    ],
  },
};

// 各地形更容易出现的材料（物品编号）。地形 key 见 data/terrain.js：
//   草原 → land（平原），森林 → forest，河流、湖泊 → river，山地 → hills（丘陵），高山 → mountain（山脉）
export const EXPLORE_NEAR_TERRAIN_PREFER = {
  land: [5001, 5003, 6001, 6004],     // 羊毛、牛角、小麦、高粱
  forest: [6003, 5003, 5001],         // 玉米、牛角、羊毛
  river: [5004, 6002, 7007],          // 鱼人泪珠、水稻、玉珠
  hills: [5005, 7003, 7005],          // 盘羊角、银粉、铜粉
  mountain: [5006, 8002],             // 雷鹰羽毛、裂纹冰晶
};
/** 偏好材料事件的抽中权重（其余事件为 1） */
export const EXPLORE_NEAR_PREFER_WEIGHT = 3;

/**
 * 按投出的点数和格子地形抽一个事件
 * @returns {{ tier: string, id: string, name: string, des: string, reward: object } | null}
 */
export function pickExploreNearEvent(total, terrainKey) {
  const group = EXPLORE_NEAR_EVENT[total];
  if (!group?.events?.length) return null;
  const prefer = new Set(EXPLORE_NEAR_TERRAIN_PREFER[terrainKey] ?? []);
  const weights = group.events.map(e =>
    Object.keys(e.reward?.item ?? {}).some(id => prefer.has(Number(id))) ? EXPLORE_NEAR_PREFER_WEIGHT : 1);
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < group.events.length; i++) {
    r -= weights[i];
    if (r < 0) return { tier: group.tier, ...group.events[i] };
  }
  return { tier: group.tier, ...group.events[group.events.length - 1] };
}

/** 让探索结果 +1 的科技：信仰 */
export const EXPLORE_NEAR_BONUS_TECH = 'religion_1';

const RESOURCE_NAME = { culture: '文化', food: '食物', magic: '魔石', mine: '矿石', wealth: '财富' };

/**
 * 投一次探索骰子：1D6，解锁【信仰】后 +1
 * @returns {{ dice: number, bonus: number, total: number }}
 */
export function rollExploreNear(saveData) {
  const dice = 1 + Math.floor(Math.random() * 6);
  const bonus = saveData?.tech_tree?.unlocked?.[EXPLORE_NEAR_BONUS_TECH] ? 1 : 0;
  return { dice, bonus, total: dice + bonus };
}

/**
 * 发放事件奖励（直接写进 saveData.resource / saveData.item）
 * @returns {string} 用于展示的奖励文字（没有奖励返回空字符串）
 */
export function applyExploreNearReward(saveData, reward = {}) {
  const parts = [];
  for (const [k, v] of Object.entries(reward ?? {})) {
    if (k === 'item') {
      for (const [itemId, count] of Object.entries(v ?? {})) {
        if (!(count > 0)) continue;
        if (!saveData.item || typeof saveData.item !== 'object') saveData.item = {};
        saveData.item[itemId] = (saveData.item[itemId] ?? 0) + count;
        parts.push(`${ITEM[itemId]?.name ?? `物品${itemId}`}×${count}`);
      }
    } else if (RESOURCE_NAME[k] && Number(v)) {
      if (!saveData.resource) saveData.resource = {};
      saveData.resource[k] = (saveData.resource[k] ?? 0) + Number(v);
      parts.push(`${RESOURCE_NAME[k]}${v > 0 ? '+' : ''}${v}`);
    }
  }
  return parts.join('、');
}
