/**
 * CARTHAGE_SHOP — 迦太基商会商品表（军事 → 迦太基商会）。
 *
 * key 为物品编号（ITEM 的 key），值为商品配置；名称 / 图标 / 说明 / 等级 / 类别全部从 data/item.js 读取，
 * 这里只写价格。商会里的显示顺序跟随 item.js 的书写顺序（ITEM_ORDER），不按这里的顺序。
 *
 * 商品字段：
 *   price — 每个的价格 { 资源key: 数量 }（culture / food / magic / mine / wealth），
 *           购买时立即从 saveData.resource 扣除，物品立即进入仓库（不占行动、不等回合结算）
 *   count — （可选）每份得到的数量，缺省为 1
 *
 * 分类页签：按物品的材料大类（ITEM[id].property.material_type，见 item.js 的 ITEM_MATERIAL_TYPE）分组，
 *           如 动物类 / 农作物类 / 矿物类 / 晶石类；只显示当前有商品的大类。
 *
 * 时代限制：按物品等级（ITEM[id].property.level）决定从哪个时代开始上架，见 CARTHAGE_LEVEL_ERA；
 *           没写在 CARTHAGE_LEVEL_ERA 里的等级不上架。GM（saveData.gm === true）不受时代限制。
 *
 * 定价规则：一级材料 10 财富；银 12、金 15；二级材料是对应一级的两倍（银锭 24、金锭 30、其余 20）。
 */

/** 物品等级 → 从哪个时代开始上架（ERA 的 key） */
export const CARTHAGE_LEVEL_ERA = {
  1: 'primitive', // 原始时代起：一级材料
  2: 'slave',     // 奴隶时代起：二级材料
};

export const CARTHAGE_SHOP = {
  // ── 动物类 ──
  5001: { price: { wealth: 10 } }, // 羊毛
  5002: { price: { wealth: 10 } }, // 牛皮
  5003: { price: { wealth: 10 } }, // 牛角
  5004: { price: { wealth: 10 } }, // 鱼人泪珠
  5005: { price: { wealth: 20 } }, // 盘羊角 Lv2
  5006: { price: { wealth: 10 } }, // 雷鹰羽毛
  // ── 农作物类 ──
  6001: { price: { wealth: 10 } }, // 小麦
  6002: { price: { wealth: 10 } }, // 水稻
  6003: { price: { wealth: 10 } }, // 玉米
  6004: { price: { wealth: 10 } }, // 高粱
  // ── 矿物类 ──
  7001: { price: { wealth: 15 } }, // 金粉
  7002: { price: { wealth: 30 } }, // 金锭 Lv2
  7003: { price: { wealth: 12 } }, // 银粉
  7004: { price: { wealth: 24 } }, // 银锭 Lv2
  7005: { price: { wealth: 10 } }, // 铜粉
  7006: { price: { wealth: 20 } }, // 铜锭 Lv2
  7007: { price: { wealth: 20 } }, // 玉珠 Lv2
  7008: { price: { wealth: 20 } }, // 黑曜石 Lv2
  // ── 晶石类 ──
  8001: { price: { wealth: 10 } }, // 裂纹火晶
  8002: { price: { wealth: 10 } }, // 裂纹冰晶
};
