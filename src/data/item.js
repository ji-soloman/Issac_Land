/**
 * ITEM — 物品定义表（key 为物品编号）。
 * 玩家背包存在 saveData.item = { [物品编号]: 数量 }（新存档初始为 {}，见 saveSystem.js）。
 *   name     — 物品名称
 *   image    — 物品图标路径（assets/item/{编号}.png），统一在这里声明，方便以后素材复用
 *   info     — 物品说明
 *   ref      — 获取途径（可选）
 *   category — 物品分类，见下方 ITEM_CATEGORY
 *
 * 编号段约定：
 *   11~19    货币
 *   21~49    资源类道具
 *   51~99    战斗道具
 *   101~199  副本相关（101~110 boss 掉落材料，111~ 副本商店兑换的道具）
 *
 * 副本商店（data/dungeon_shop.js）按物品编号引用这里的物品，名称 / 图标 / 说明都从这里读。
 */

/** 物品分类：name 显示名，order 排序（数字越小越靠前） */
export const ITEM_CATEGORY = {
  coin: { name: '货币', order: 1 },  // 副本积分等，用来兑换
  resource: { name: '资源道具', order: 2 },  // 使用后获得资源
  battle: { name: '战斗道具', order: 3 },  // 战斗中使用
  skill: { name: '技能图腾', order: 4 },  // 令兵组解锁技能
  upgrade: { name: '升级辅材', order: 5 },  // 兵组升级时的辅助材料
  unlock: { name: '解锁凭证', order: 6 },  // 解锁特殊区域 / 建筑等
  material: { name: '副本材料', order: 7 },  // boss 掉落的材料
};

export const ITEM = {
  // ── 货币 ──────────────────────────────
  11: {
    name: '远古遗物', // 副本积分
    image: 'assets/item/11.png',
    info: '可以在【副本商店】兑换道具',
    category: 'coin',
  },

  // ── 资源道具 ──────────────────────────
  21: {
    name: '黄金祭币',
    image: 'assets/item/21.png',
    info: '使用后获得10财富',
    ref: '副本积分兑换',
    category: 'resource',
  },
  22: {
    name: '魔石结晶',
    image: 'assets/item/22.png',
    info: '使用后获得10魔石',
    ref: '副本积分兑换',
    category: 'resource',
  },

  // ── 战斗道具 ──────────────────────────
  51: {
    name: '生命药剂',
    image: 'assets/item/51.png',
    info: '战斗中使用，恢复指定兵组20点生命并增加10点护甲',
    ref: '副本积分兑换',
    category: 'battle',
  },

  // ── 副本材料（boss 掉落）─────────────────
  101: {
    name: '祭祀符文',
    image: 'assets/item/101.png',
    info: '',
    ref: '战胜【玛雅侍女】和【玛雅祭祀】获得',
    category: 'material',
  },
  102: {
    name: '古代石核',
    image: 'assets/item/102.png',
    info: '',
    ref: '战胜【石傀儡】获得',
    category: 'material',
  },
  103: {
    name: '守卫徽记',
    image: 'assets/item/103.png',
    info: '',
    ref: '战胜【祭祀守卫】获得',
    category: 'material',
  },
  104: {
    name: '羽蛇之羽',
    image: 'assets/item/104.png',
    info: '',
    ref: '战胜【羽蛇神】获得',
    category: 'material',
  },
  105: {
    name: '羽蛇神鳞',
    image: 'assets/item/105.png',
    info: '',
    ref: '战胜【羽蛇神】获得',
    category: 'material',
  },
  106: {
    name: '雨神面具',
    image: 'assets/item/106.png',
    info: '',
    ref: '战胜【雨神祭祀】获得',
    category: 'material',
  },
  107: {
    name: '巨像核心',
    image: 'assets/item/107.png',
    info: '',
    ref: '战胜【雨神祭祀】获得',
    category: 'material',
  },
  108: {
    name: '远古石甲',
    image: 'assets/item/108.png',
    info: '',
    ref: '战胜【远古巨像】获得',
    category: 'material',
  },
  109: {
    name: '冥界神核',
    image: 'assets/item/109.png',
    info: '',
    ref: '战胜【冥界死神】获得',
    category: 'material',
  },
  110: {
    name: '冥界契约',
    image: 'assets/item/110.png',
    info: '',
    ref: '战胜【冥界死神】获得',
    category: 'material',
  },

  // ── 副本商店道具 ──────────────────────────
  111: {
    name: '羽蛇神图腾',
    image: 'assets/item/111.png',
    info: '令指定兵组解锁技能【羽蛇神之怒】',
    ref: '副本积分兑换',
    category: 'skill',
  },
  112: {
    name: '美洲豹图腾',
    image: 'assets/item/112.png',
    info: '兵组升级时的辅助材料，使用后物理攻击+6，护甲+6',
    ref: '副本积分兑换',
    category: 'upgrade',
  },
  113: {
    name: '猎手羽饰',
    image: 'assets/item/113.png',
    info: '远程兵组升级时的辅助材料，使用后物理攻击+3，魔法攻击+3，生命+6',
    ref: '副本积分兑换',
    category: 'upgrade',
  },
  114: {
    name: '神庙图纸',
    image: 'assets/item/114.png',
    info: '解锁特殊区域【羽蛇神庙】',
    ref: '副本积分兑换',
    category: 'unlock',
  },
  // 115~118 的 info 暂时和【神庙图纸】相同（待定），先按"解锁凭证"归类
  115: {
    name: '黄金地契',
    image: 'assets/item/115.png',
    info: '解锁特殊区域【羽蛇神庙】',
    ref: '副本积分兑换',
    category: 'unlock',
  },
  116: {
    name: '神谕启示',
    image: 'assets/item/116.png',
    info: '解锁特殊区域【羽蛇神庙】',
    ref: '副本积分兑换',
    category: 'unlock',
  },
  117: {
    name: '羽蛇神祝福',
    image: 'assets/item/117.png',
    info: '解锁特殊区域【羽蛇神庙】',
    ref: '副本积分兑换',
    category: 'unlock',
  },
  118: {
    name: '神圣安卡',
    image: 'assets/item/118.png',
    info: '解锁特殊区域【羽蛇神庙】',
    ref: '副本积分兑换',
    category: 'unlock',
  },
};