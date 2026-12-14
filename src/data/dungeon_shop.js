/**
 * DUNGEON_SHOP — 副本商店配置表（key 为商品编号，按 key 的顺序在商店里排列）。
 * 物品定义见 data/item.js 的 ITEM，背包存档格式：saveData.item = { [物品编号]: 数量 }。
 *
 * 和物品表是"连表"关系：商品只通过 item 字段引用 ITEM 的物品编号，
 * 名称 / 图标 / 说明默认都从 ITEM 读取，这里只配置价格、数量、限购等商店信息。
 * 改物品名称或图标时只需要改 data/item.js，商店会自动同步。
 *
 * 商品字段：
 *   item        — 兑换得到的物品编号（ITEM 的 key）。写了 item 时，购买后直接把物品加进背包
 *   count       — 每次兑换得到的物品数量，缺省为 1
 *   price       — 兑换消耗 { [物品编号]: 数量 }，缺省为 {}（免费）。
 *                 一般用远古遗物（11），也可以用副本材料（101~）当价格，例如 { 11: 20, 104: 1 }
 *   name        — （可选）商品显示名，缺省用 ITEM[item].name
 *   image       — （可选）商品图标路径，缺省用 ITEM[item].image
 *   info        — （可选）商品说明，缺省用 ITEM[item].info
 *   limit       — （可选）限购：{ type: 'turn' | 'total', count: 数量 }
 *                   turn  每回合限购 count 次（回合结算后自动重置）
 *                   total 整个存档永久限购 count 次
 *                 缺省 = 不限购
 *   filter      — （可选）上架条件 (saveData) => boolean，返回 false 时商品显示为灰色、不能购买
 *   filter_info — （可选）不满足 filter 时显示的提示文字，缺省为「尚未满足兑换条件」
 *   onBuy       — （可选）非物品类商品的效果 (saveData) => void，例如以后的「额外挑战次数+1」。
 *                 可以和 item 同时写，先发物品再执行 onBuy
 *
 * 示例（不要直接取消注释，物品编号按实际需要改）：
 *   1: {
 *     item: 101,
 *     count: 1,
 *     price: { 11: 10 },
 *     limit: { type: 'turn', count: 3 },
 *   },
 *
 * 购买记录存在 saveData.storage.dungeon.shop（见 view/system/dungeonShopView.js）：
 *   { total: { [商品编号]: 累计购买次数 }, turn: 记录所属回合, turnBought: { [商品编号]: 本回合购买次数 } }
 */
export const DUNGEON_SHOP = {
  // ── 资源道具 ──
  1: { item: 21, price: { 11: 2 } }, // 黄金祭币
  2: { item: 22, price: { 11: 3 } }, // 魔石结晶
  // ── 战斗道具 ──
  3: { item: 51, price: { 11: 3 } }, // 生命药剂
  // ── 兵组强化 ──
  4: { item: 111, price: { 11: 30 } }, // 羽蛇神图腾
  5: { item: 112, price: { 11: 15 } }, // 美洲豹图腾
  6: { item: 113, price: { 11: 12 } }, // 猎手羽饰
  // ── 解锁凭证 ──
  7: { item: 114, price: { 11: 60 }, limit: { type: 'total', count: 1 } }, // 神庙图纸（永久限购 1）
  8: { item: 115, price: { 11: 40 } }, // 黄金地契
  9: { item: 116, price: { 11: 40 } }, // 神谕启示
  // ── 战斗道具 ──
  10: { item: 117, price: { 11: 40 } }, // 羽蛇神祝福
  11: { item: 118, price: { 11: 40 } }, // 神圣安卡
  // ── 解锁凭证 ──
  // 商品编号接在最后（已有编号不改，避免存档里的购买记录对不上）；按分类页签看时会和其他解锁凭证排在一起
  12: { item: 110, price: { 11: 60 }, limit: { type: 'total', count: 1 } }, // 冥界契约（永久限购 1）
};