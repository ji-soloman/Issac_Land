/**
 * FORGE_RECIPE — 打造配方（军事 → 打造，拥有已建成的【熔炉】时解锁，见 view/system/forgeView.js）。
 *
 * 每条配方：
 *   result    — 打造得到的物品编号（ITEM 的 key），每次得到 1 个
 *   resource  — 消耗的资源 { 资源key: 数量 }（culture / food / magic / mine / wealth），
 *               "对应资源"和"魔石"合在一起写，例如紫色魔法石 = 5 魔石（对应资源）+ 1 魔石 = 魔石 6
 *   material  — 消耗的材料：{ type: 材料大类（ITEM_MATERIAL_TYPE 的 key）, minLevel: 最低等级, count: 数量 }
 *               玩家从仓库里所有满足"大类相同 且 等级 ≥ minLevel"的材料中任选 count 个（可以混搭）
 *   items     — （可选）额外消耗的指定物品 { 物品编号: 数量 }，例如二级魔法石要消耗 1 颗对应的一级魔法石
 *
 * 配方规则：
 *   一级：5 份对应资源 + 3 份不低于 1 级的材料 + 1 魔石                       → 1 级魔法石
 *   二级：10 份对应资源 + 3 份不低于 2 级的材料 + 2 魔石 + 1 颗对应的 1 级魔法石 → 2 级魔法石
 *   颜色：红（食物，动物）、橙（矿石，动物）、黄（矿石，文物）、蓝（文化，晶石）、紫（魔石，文物）
 *
 * 打造界面里的显示顺序就是这里的书写顺序。
 */
export const FORGE_RECIPE = {
  // ── 一级魔法石 ──
  red_1: { // 红色魔法石Lv1
    result: 1001,
    resource: { food: 5, magic: 1 },
    material: { type: 'animal', minLevel: 1, count: 3 },
  },
  orange_1: { // 橙色魔法石Lv1
    result: 1011,
    resource: { mine: 5, magic: 1 },
    material: { type: 'animal', minLevel: 1, count: 3 },
  },
  yellow_1: { // 黄色魔法石Lv1
    result: 1021,
    resource: { mine: 5, magic: 1 },
    material: { type: 'relic', minLevel: 1, count: 3 },
  },
  blue_1: { // 蓝色魔法石Lv1
    result: 1031,
    resource: { culture: 5, magic: 1 },
    material: { type: 'crystal', minLevel: 1, count: 3 },
  },
  purple_1: { // 紫色魔法石Lv1：对应资源就是魔石，5 + 1 = 6
    result: 1051,
    resource: { magic: 6 },
    material: { type: 'relic', minLevel: 1, count: 3 },
  },

  // ── 二级魔法石 ──
  red_2: { // 红色魔法石Lv2
    result: 1002,
    resource: { food: 10, magic: 2 },
    material: { type: 'animal', minLevel: 2, count: 3 },
    items: { 1001: 1 },
  },
  orange_2: { // 橙色魔法石Lv2
    result: 1012,
    resource: { mine: 10, magic: 2 },
    material: { type: 'animal', minLevel: 2, count: 3 },
    items: { 1011: 1 },
  },
  yellow_2: { // 黄色魔法石Lv2
    result: 1022,
    resource: { mine: 10, magic: 2 },
    material: { type: 'relic', minLevel: 2, count: 3 },
    items: { 1021: 1 },
  },
  blue_2: { // 蓝色魔法石Lv2
    result: 1032,
    resource: { culture: 10, magic: 2 },
    material: { type: 'crystal', minLevel: 2, count: 3 },
    items: { 1031: 1 },
  },
  purple_2: { // 紫色魔法石Lv2：对应资源就是魔石，10 + 2 = 12
    result: 1052,
    resource: { magic: 12 },
    material: { type: 'relic', minLevel: 2, count: 3 },
    items: { 1051: 1 },
  },
};
