/**
 * ITEM — 物品定义表（key 为物品编号；书写在下面的 ITEM_LIST 里，显示顺序 = 书写顺序）。
 * 玩家背包存在 saveData.item = { [物品编号]: 数量 }（新存档初始为 {}，见 saveSystem.js）。
 *   name     — 物品名称
 *   image    — 物品图标路径（assets/item/{编号}.png），统一在这里声明，方便以后素材复用
 *   info     — 物品说明
 *   ref      — 获取途径（可选）
 *   category — 物品分类，见下方 ITEM_CATEGORY
 *   usableInPackage — （可选）true = 可以在仓库里直接使用（点击格子弹出使用窗口，可选数量）
 *   use      — （可选）使用一个的效果，目前支持：
 *                resource: { 资源key: 数量 }  使用后获得资源（culture/food/magic/mine/wealth）
 *              使用 n 个就获得 n 倍
 *   upgrade  — （可选）兵组升级时可以作为辅助材料放入（兵力表 → 兵组详情 → 培养），升级时消耗：
 *                stats: { 属性key: 数值 }   每放 1 个就加一次（放几个加几次）
 *                skill: '技能key'           令兵组学会这个技能；同名技能放多少个也只学会 1 个
 *                filter(unitTemplate) → boolean （可选）哪些兵种能用，unitTemplate 是 MILITARY_UNIT 里的兵种
 *                filter_info  （可选）不满足 filter 时的提示文字
 *              有等级（property.level）的道具，等级不能超过兵组当前等级（Lv.1 兵只能用 1 级，Lv.2 兵能用 1~2 级……），
 *              没有等级的不受限制
 *   usableInBattle — （可选）true = 可以在战斗中使用（战斗界面功能栏的【道具】按钮），每次用 1 个
 *   battleUse — 战斗中使用的配置：
 *                targeting: 目标选择，写法同技能的 targeting —— { pool: 'ally' | 'enemy', count, filter }，
 *                           pool 缺省为己方；auto: true 表示不需要选择目标
 *                use(user, targets): 实际效果，user 是当前行动的兵组（battleSystem 的 Player 实例，
 *                           可以调用 healHp / grantArmor / dealDamage / applyBuff / log 等），targets 是选中的目标数组
 *   property — （可选）物品的细节参数，全部放在这一组里，拿 ITEM[id].property 就能查到所有细节；
 *              以后加新的参数也往这里加（并在 ITEM_PROPERTY_DISPLAY 里登记显示方式，仓库浮窗会自动显示）。目前有：
 *                level         材料等级（数字，如 1、2）
 *                element       材料属性数组，可以有多种，如 ['metal', 'wood']，key 见下方 ITEM_ELEMENT
 *                material_type 材料大类，如 'animal'，key 见下方 ITEM_MATERIAL_TYPE；没有类别就不写
 *                material_subtype 材料小类（可选），如 'feather'，必须是该大类 sub 里登记的 key；大类没有小类就不写
 *                  界面上显示成「类别：大类·小类」，如「动物类·羽毛」；没有小类只显示大类，如「农作物类」
 *              装备铸造 / 道具打造判定材料时用，辅助函数见文件末尾 getItemProperty / getItemLevel / getItemElements / hasItemElement / getItemMaterialType
 *
 * 编号段约定：
 *   11~19    货币
 *   21~49    资源类道具
 *   51~99    战斗道具
 *   101~199  副本相关（101~110 boss 掉落材料，111~ 副本商店兑换的道具）
 *   5001~5999 其他材料·动物类（皮毛、角、眼泪、羽毛、鳞片……）
 *   6001~6999 其他材料·农作物类
 *   7001~7999 其他材料·矿物类
 *   8001~8999 其他材料·晶石类
 *   9001~9999 其他材料·文物类（以后新增的文物从 9001 开始；101~110 里已有的副本文物保持原编号）
 *   1001~1199 魔法石（兵组强化）：每种 10 个编号，1001 红、1011 橙、1021 黄、1031 蓝、1041 绿、
 *             1051 紫、1061 白、1071 黑、1081 彩、1091 混沌、1101 自然、1111 绝命；
 *             个位是等级（1001 = 红色魔法石Lv1，1002 = Lv2）
 *
 * 副本商店（data/dungeon_shop.js）按物品编号引用这里的物品，名称 / 图标 / 说明都从这里读。
 */

/** 材料属性（ITEM[id].element 里写的 key → 显示名） */
export const ITEM_ELEMENT = {
  metal: '金',
  wood: '木',
  water: '水',
  fire: '火',
  earth: '土',
  light: '光',
  dark: '暗',
  thunder: '雷',
  ice: '冰',
};

/**
 * 材料类别：大类（ITEM[id].property.material_type）→ { name: 显示名, sub: { 小类key: 显示名 } }。
 * 小类写在 property.material_subtype，只能用所属大类 sub 里登记的 key；没有 sub 的大类不分小类。
 */
export const ITEM_MATERIAL_TYPE = {
  animal: {
    name: '动物类',
    sub: { fur: '皮毛', horn: '角', tear: '眼泪', feather: '羽毛', scale: '鳞片' },
  },
  crop: { name: '农作物类' },
  mineral: { name: '矿物类' },
  crystal: { name: '晶石类' },
  relic: {
    name: '文物类',
    sub: { rune: '符文', core: '核心' },
  },
};

/**
 * 材料类别的显示文字：「大类·小类」，没有小类只显示大类。
 * 兼容旧写法：material_type 直接写成小类 key（如以前的 'core'）时，自动找到它所属的大类。
 */
export function formatMaterialType(type, subtype) {
  if (type == null || type === '') return '';
  let main = ITEM_MATERIAL_TYPE[type];
  let sub = subtype;
  if (!main) {
    const owner = Object.entries(ITEM_MATERIAL_TYPE).find(([, m]) => m.sub && type in m.sub);
    if (!owner) return String(type);
    main = owner[1];
    sub = sub ?? type;
  }
  const subName = sub != null && sub !== '' ? (main.sub?.[sub] ?? sub) : '';
  return subName ? `${main.name}·${subName}` : main.name;
}

/**
 * property 里各参数在界面上怎么显示（仓库浮窗等用 getItemPropertyLines 读取）。
 * 以后 property 里加了新参数，在这里加一行 { name: 显示名, format(值) → 文字 } 就会自动显示；
 * 没登记的参数不显示。显示顺序就是这里的书写顺序。
 */
export const ITEM_PROPERTY_DISPLAY = {
  level: {
    name: '等级',
    format: (v) => `Lv${v}`,
  },
  element: {
    name: '属性',
    format: (v) => (Array.isArray(v) ? v : [v]).map(k => ITEM_ELEMENT[k] ?? k).join(''), // 多个属性连着写，如「金木」
  },
  material_type: {
    name: '类别',
    format: (v, prop) => formatMaterialType(v, prop?.material_subtype), // 大类·小类，小类在 material_subtype 里
  },
};

/** 物品分类：name 显示名，order 排序（数字越小越靠前） */
export const ITEM_CATEGORY = {
  coin: { name: '货币', order: 1 },  // 副本积分等，用来兑换
  resource: { name: '资源道具', order: 2 },  // 使用后获得资源
  battle: { name: '战斗道具', order: 3 },  // 战斗中使用
  enhance: { name: '兵组强化', order: 4 },  // 兵组相关：解锁技能的图腾、升级时的辅助材料等
  unlock: { name: '解锁凭证', order: 5 },  // 解锁特殊区域 / 建筑等
  material: { name: '物产资源', order: 6 },  // boss 掉落的材料、动物 / 农作物 / 矿物 / 晶石 / 文物类材料等
};

/**
 * 物品表按【这里写的顺序】排列：仓库、战斗道具列表、兵组升级的材料选择、GM 发放道具都按这个顺序显示，
 * 不按编号大小排。想调整显示顺序，直接把条目挪到想要的位置即可。
 * 每一条写成 [物品编号, { ...物品定义 }]。
 * （JS 对象的数字 key 会被自动按大小排序，没法保留书写顺序，所以这里用数组；
 *   查物品还是用下面的 ITEM[编号]，遍历物品用 ITEM_ORDER。）
 */
export const ITEM_LIST = [
  // ── 货币 ──────────────────────────────
  [11, {
    name: '远古遗物', // 副本积分
    image: 'assets/item/11.png',
    info: '可以在【副本商店】兑换道具',
    category: 'coin',
  }],

  // ── 资源道具 ──────────────────────────
  [21, {
    name: '黄金祭币',
    image: 'assets/item/21.png',
    info: '使用后获得10财富',
    ref: '可在仓库点击使用',
    category: 'resource',
    usableInPackage: true,
    use: { resource: { wealth: 10 } },
  }],
  [22, {
    name: '魔石结晶',
    image: 'assets/item/22.png',
    info: '使用后获得10魔石',
    ref: '可在仓库点击使用',
    category: 'resource',
    usableInPackage: true,
    use: { resource: { magic: 10 } },
  }],
  [23, {
    name: '普通文化符文',
    image: 'assets/item/23.png',
    info: '使用后获得5文化',
    ref: '可在仓库点击使用',
    category: 'resource',
    usableInPackage: true,
    use: { resource: { culture: 5 } },
  }],
  [24, {
    name: '普通食物符文',
    image: 'assets/item/24.png',
    info: '使用后获得5食物',
    ref: '可在仓库点击使用',
    category: 'resource',
    usableInPackage: true,
    use: { resource: { food: 5 } },
  }],
  [25, {
    name: '普通矿物符文',
    image: 'assets/item/25.png',
    info: '使用后获得5矿石',
    ref: '可在仓库点击使用',
    category: 'resource',
    usableInPackage: true,
    use: { resource: { mine: 5 } },
  }],

  // ── 战斗道具 ──────────────────────────
  [51, {
    name: '生命药剂',
    image: 'assets/item/51.png',
    info: '战斗中使用，恢复指定兵组20点生命并增加10点护甲',
    ref: '副本积分兑换',
    category: 'battle',
    usableInBattle: true,
    battleUse: {
      targeting: { pool: 'ally', count: 1 },
      use(user, targets) {
        const target = targets?.[0];
        if (!target) return;
        const healed = user.healHp(target, 20);
        const armor = user.grantArmor(target, 10);
        user.log(`${target.displayName}恢复了${healed}点生命，护甲增加${armor}点`);
      },
    },
  }],

  // ── 魔法石（兵组强化）：每种颜色占 10 个编号，个位 1 = Lv1、2 = Lv2；同颜色共用 Lv1 的图片，Lv2 的加成是 Lv1 的两倍 ──
  [1001, {
    name: '红色魔法石Lv1',
    image: 'assets/item/1001.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后物理攻击+3',
    category: 'enhance',
    property: {
      level: 1,
    },
    upgrade: { stats: { physical_attack: 3 } },
  }],
  [1002, {
    name: '红色魔法石Lv2',
    image: 'assets/item/1001.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后物理攻击+6',
    category: 'enhance',
    property: {
      level: 2,
    },
    upgrade: { stats: { physical_attack: 6 } },
  }],
  [1011, {
    name: '橙色魔法石Lv1',
    image: 'assets/item/1011.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后物理防御+2，魔法防御+2',
    category: 'enhance',
    property: {
      level: 1,
    },
    upgrade: { stats: { physical_defense: 2, magic_defense: 2 } },
  }],
  [1012, {
    name: '橙色魔法石Lv2',
    image: 'assets/item/1011.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后物理防御+4，魔法防御+4',
    category: 'enhance',
    property: {
      level: 2,
    },
    upgrade: { stats: { physical_defense: 4, magic_defense: 4 } },
  }],
  [1021, {
    name: '黄色魔法石Lv1',
    image: 'assets/item/1021.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后护甲+5',
    category: 'enhance',
    property: {
      level: 1,
    },
    upgrade: { stats: { armor: 5 } },
  }],
  [1022, {
    name: '黄色魔法石Lv2',
    image: 'assets/item/1021.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后护甲+10',
    category: 'enhance',
    property: {
      level: 2,
    },
    upgrade: { stats: { armor: 10 } },
  }],
  [1031, {
    name: '蓝色魔法石Lv1',
    image: 'assets/item/1031.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后魔法攻击+3',
    category: 'enhance',
    property: {
      level: 1,
    },
    upgrade: { stats: { spell_attack: 3 } },
  }],
  [1032, {
    name: '蓝色魔法石Lv2',
    image: 'assets/item/1031.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后魔法攻击+6',
    category: 'enhance',
    property: {
      level: 2,
    },
    upgrade: { stats: { spell_attack: 6 } },
  }],
  [1041, {
    name: '绿色魔法石Lv1',
    image: 'assets/item/1041.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后生命+5',
    category: 'enhance',
    property: {
      level: 1,
    },
    upgrade: { stats: { hp: 5 } },
  }],
  [1042, {
    name: '绿色魔法石Lv2',
    image: 'assets/item/1041.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后生命+10',
    category: 'enhance',
    property: {
      level: 2,
    },
    upgrade: { stats: { hp: 10 } },
  }],
  [1051, {
    name: '紫色魔法石Lv1',
    image: 'assets/item/1051.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后魔力+2',
    category: 'enhance',
    property: {
      level: 1,
    },
    upgrade: { stats: { mana: 2 } },
  }],
  [1052, {
    name: '紫色魔法石Lv2',
    image: 'assets/item/1051.png', // 同颜色共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后魔力+4',
    category: 'enhance',
    property: {
      level: 2,
    },
    upgrade: { stats: { mana: 4 } },
  }],
  [1061, {
    name: '白色魔法石Lv1',
    image: 'assets/item/1061.png', // 同颜色共用 Lv1 的图片
    info: '',
    category: 'enhance',
    property: {
      level: 1,
    },
  }],
  [1062, {
    name: '白色魔法石Lv2',
    image: 'assets/item/1061.png', // 同颜色共用 Lv1 的图片
    info: '',
    category: 'enhance',
    property: {
      level: 2,
    },
  }],
  [1071, {
    name: '黑色魔法石Lv1',
    image: 'assets/item/1071.png', // 同颜色共用 Lv1 的图片
    info: '',
    category: 'enhance',
    property: {
      level: 1,
    },
  }],
  [1072, {
    name: '黑色魔法石Lv2',
    image: 'assets/item/1071.png', // 同颜色共用 Lv1 的图片
    info: '',
    category: 'enhance',
    property: {
      level: 2,
    },
  }],
  [1081, {
    name: '彩色魔法石Lv1',
    image: 'assets/item/1081.png', // 同颜色共用 Lv1 的图片
    info: '',
    category: 'enhance',
    property: {
      level: 1,
    },
  }],
  [1082, {
    name: '彩色魔法石Lv2',
    image: 'assets/item/1081.png', // 同颜色共用 Lv1 的图片
    info: '',
    category: 'enhance',
    property: {
      level: 2,
    },
  }],
  [1091, {
    name: '混沌魔法石Lv1',
    image: 'assets/item/1091.png', // 同种魔法石共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后三元攻击+1',
    category: 'enhance',
    property: {
      level: 1,
    },
    upgrade: { stats: { trinity_attack: 1 } },
  }],
  [1092, {
    name: '混沌魔法石Lv2',
    image: 'assets/item/1091.png', // 同种魔法石共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后三元攻击+2',
    category: 'enhance',
    property: {
      level: 2,
    },
    upgrade: { stats: { trinity_attack: 2 } },
  }],
  [1101, {
    name: '自然魔法石Lv1',
    image: 'assets/item/1101.png', // 同种魔法石共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后元素攻击+1',
    category: 'enhance',
    property: {
      level: 1,
    },
    upgrade: { stats: { element_attack: 1 } },
  }],
  [1102, {
    name: '自然魔法石Lv2',
    image: 'assets/item/1101.png', // 同种魔法石共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后元素攻击+2',
    category: 'enhance',
    property: {
      level: 2,
    },
    upgrade: { stats: { element_attack: 2 } },
  }],
  [1111, {
    name: '绝命魔法石Lv1',
    image: 'assets/item/1111.png', // 同种魔法石共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后酸毒攻击+1',
    category: 'enhance',
    property: {
      level: 1,
    },
    upgrade: { stats: { acid_attack: 1 } },
  }],
  [1112, {
    name: '绝命魔法石Lv2',
    image: 'assets/item/1111.png', // 同种魔法石共用 Lv1 的图片
    info: '兵组升级时的辅助材料，使用后酸毒攻击+2',
    category: 'enhance',
    property: {
      level: 2,
    },
    upgrade: { stats: { acid_attack: 2 } },
  }],

  // ── 其他材料：动物类（5001~）──────────────
  [5001, {
    name: '羊毛',
    image: 'assets/item/5001.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['wood'],
      material_type: 'animal',
      material_subtype: 'fur',
    },
  }],
  [5002, {
    name: '牛皮',
    image: 'assets/item/5002.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['wood'],
      material_type: 'animal',
      material_subtype: 'fur',
    },
  }],
  [5003, {
    name: '牛角',
    image: 'assets/item/5003.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['wood'],
      material_type: 'animal',
      material_subtype: 'horn',
    },
  }],
  [5004, {
    name: '鱼人泪珠',
    image: 'assets/item/5004.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['water'],
      material_type: 'animal',
      material_subtype: 'tear',
    },
  }],
  [5005, {
    name: '盘羊角',
    image: 'assets/item/5005.png',
    info: '',
    category: 'material',
    property: {
      level: 2,
      element: ['wood'],
      material_type: 'animal',
      material_subtype: 'horn',
    },
  }],
  [5006, {
    name: '雷鹰羽毛',
    image: 'assets/item/5006.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['thunder', 'wood'],
      material_type: 'animal',
      material_subtype: 'feather',
    },
  }],

  // ── 其他材料：农作物类（6001~）────────────
  [6001, {
    name: '小麦',
    image: 'assets/item/6001.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['wood'],
      material_type: 'crop',
    },
  }],
  [6002, {
    name: '水稻',
    image: 'assets/item/6002.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['wood'],
      material_type: 'crop',
    },
  }],
  [6003, {
    name: '玉米',
    image: 'assets/item/6003.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['wood'],
      material_type: 'crop',
    },
  }],
  [6004, {
    name: '高粱',
    image: 'assets/item/6004.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['wood'],
      material_type: 'crop',
    },
  }],

  // ── 其他材料：矿物类（7001~）──────────────
  [7001, {
    name: '金粉',
    image: 'assets/item/7001.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['metal'],
      material_type: 'mineral',
    },
  }],
  [7002, {
    name: '金锭',
    image: 'assets/item/7002.png',
    info: '',
    category: 'material',
    property: {
      level: 2,
      element: ['metal'],
      material_type: 'mineral',
    },
  }],
  [7003, {
    name: '银粉',
    image: 'assets/item/7003.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['metal'],
      material_type: 'mineral',
    },
  }],
  [7004, {
    name: '银锭',
    image: 'assets/item/7004.png',
    info: '',
    category: 'material',
    property: {
      level: 2,
      element: ['metal'],
      material_type: 'mineral',
    },
  }],
  [7005, {
    name: '铜粉',
    image: 'assets/item/7005.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['metal'],
      material_type: 'mineral',
    },
  }],
  [7006, {
    name: '铜锭',
    image: 'assets/item/7006.png',
    info: '',
    category: 'material',
    property: {
      level: 2,
      element: ['metal'],
      material_type: 'mineral',
    },
  }],
  [7007, {
    name: '玉珠',
    image: 'assets/item/7007.png',
    info: '',
    category: 'material',
    property: {
      level: 2,
      element: ['wood'],
      material_type: 'mineral',
    },
  }],
  [7008, {
    name: '黑曜石',
    image: 'assets/item/7008.png',
    info: '',
    category: 'material',
    property: {
      level: 2,
      element: ['dark'],
      material_type: 'mineral',
    },
  }],

  // ── 其他材料：晶石类（8001~）──────────────
  [8001, {
    name: '裂纹火晶',
    image: 'assets/item/8001.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['fire'],
      material_type: 'crystal',
    },
  }],
  [8002, {
    name: '裂纹冰晶',
    image: 'assets/item/8002.png',
    info: '',
    category: 'material',
    property: {
      level: 1,
      element: ['ice'],
      material_type: 'crystal',
    },
  }],

  // ── 副本材料（boss 掉落）─────────────────
  [101, {
    name: '祭祀符文',
    image: 'assets/item/101.png',
    info: '',
    ref: '战胜【玛雅侍女】和【玛雅祭祀】获得',
    category: 'material',
    property: {
      level: 1,
      element: ['dark'],
      material_type: 'relic',
      material_subtype: 'rune',
    },
  }],
  [102, {
    name: '古代石核',
    image: 'assets/item/102.png',
    info: '',
    ref: '战胜【石傀儡】获得',
    category: 'material',
    property: {
      level: 1,
      element: ['earth'],
      material_type: 'relic',
      material_subtype: 'core',
    },
  }],
  [103, {
    name: '守卫徽记',
    image: 'assets/item/103.png',
    info: '',
    ref: '战胜【祭祀守卫】获得',
    category: 'material',
    property: {
      level: 1,
      element: ['metal'],
      material_type: 'relic',
    },
  }],
  [104, {
    name: '羽蛇之羽',
    image: 'assets/item/104.png',
    info: '',
    ref: '战胜【羽蛇神】获得',
    category: 'material',
    property: {
      level: 1,
      element: ['metal', 'wood'],
      material_type: 'animal',
      material_subtype: 'feather',
    },
  }],
  [105, {
    name: '羽蛇神鳞',
    image: 'assets/item/105.png',
    info: '',
    ref: '战胜【羽蛇神】获得',
    category: 'material',
    property: {
      level: 1,
      element: ['metal', 'wood'],
      material_type: 'animal',
      material_subtype: 'scale',
    },
  }],
  [106, {
    name: '雨神面具',
    image: 'assets/item/106.png',
    info: '',
    ref: '战胜【雨神祭祀】获得',
    category: 'enhance',
  }],
  [107, {
    name: '巨像核心',
    image: 'assets/item/107.png',
    info: '',
    ref: '战胜【雨神祭祀】获得',
    category: 'material',
    property: {
      level: 1,
      element: ['metal'],
      material_type: 'relic',
      material_subtype: 'core',
    },
  }],
  [108, {
    name: '远古石甲',
    image: 'assets/item/108.png',
    info: '',
    ref: '战胜【远古巨像】获得',
    category: 'enhance',
  }],
  [109, {
    name: '冥界神核',
    image: 'assets/item/109.png',
    info: '',
    ref: '战胜【冥界死神】获得',
    category: 'material',
    property: {
      level: 2,
      element: ['dark'],
      material_type: 'relic',
      material_subtype: 'core',
    },
  }],
  [110, {
    name: '冥界契约',
    image: 'assets/item/110.png',
    info: '',
    ref: '战胜【冥界死神】获得',
    category: 'unlock',
  }],

  // ── 副本商店道具 ──────────────────────────
  [111, {
    name: '羽蛇神图腾',
    image: 'assets/item/111.png',
    info: '令指定兵组解锁技能【羽蛇神之怒】',
    ref: '副本积分兑换',
    category: 'enhance',
    upgrade: { skill: 'feathered_serpent_wrath' },
  }],
  [112, {
    name: '美洲豹图腾',
    image: 'assets/item/112.png',
    info: '兵组升级时的辅助材料，使用后物理攻击+6，护甲+6',
    ref: '副本积分兑换',
    category: 'enhance',
    upgrade: { stats: { physical_attack: 6, armor: 6 } },
  }],
  [113, {
    name: '猎手羽饰',
    image: 'assets/item/113.png',
    info: '远程兵组升级时的辅助材料，使用后物理攻击+3，魔法攻击+3，生命+6',
    ref: '副本积分兑换',
    category: 'enhance',
    upgrade: {
      stats: { physical_attack: 3, spell_attack: 3, hp: 6 },
      filter: (unit) => unit?.type === 'ranged',
      filter_info: '仅限远程兵组使用',
    },
  }],
  [114, {
    name: '神庙图纸',
    image: 'assets/item/114.png',
    info: '解锁特殊区域【羽蛇神庙】：每回合财富+1，文化+3，食物+3；住房+3，奇观槽位+1；科技研究消耗的文化-1（至少为1）；远程类兵组升级时酸毒伤害额外+1；驻扎1人口。',
    ref: '副本积分兑换',
    category: 'unlock',
  }],
  // 115~118 的效果待定：115、116 先按"解锁凭证"归类，117、118 归到"战斗道具"
  [115, {
    name: '黄金地契',
    image: 'assets/item/115.png',
    info: '暂无',
    ref: '副本积分兑换',
    category: 'unlock',
  }],
  [116, {
    name: '神谕启示',
    image: 'assets/item/116.png',
    info: '暂无',
    ref: '副本积分兑换',
    category: 'unlock',
  }],
  [117, {
    name: '羽蛇神祝福',
    image: 'assets/item/117.png',
    info: '暂无',
    ref: '副本积分兑换',
    category: 'battle',
  }],
  [118, {
    name: '神圣安卡',
    image: 'assets/item/118.png',
    info: '暂无',
    ref: '副本积分兑换',
    category: 'battle',
  }],
];

/** 物品表：ITEM[编号] → 物品定义（编号是字符串或数字都可以查） */
export const ITEM = Object.fromEntries(ITEM_LIST.map(([id, def]) => [String(id), def]));

/** 所有物品编号（字符串），按配置表的书写顺序 */
export const ITEM_ORDER = ITEM_LIST.map(([id]) => String(id));

// ── 物品细节参数（property）辅助函数（装备铸造、道具打造等判定材料时使用）──────────────

/** 物品的全部细节参数（没写的返回空对象），如 getItemProperty(104) → { element: ['metal', 'wood'], material_type: 'feather' } */
export function getItemProperty(id) {
  return ITEM[id]?.property ?? {};
}

/** 物品的等级（没写的返回 null），如 getItemLevel(109) → 2 */
export function getItemLevel(id) {
  return getItemProperty(id).level ?? null;
}

/** 物品的属性 key 数组（没写的返回空数组），如 getItemElements(104) → ['metal', 'wood'] */
export function getItemElements(id) {
  const el = getItemProperty(id).element;
  if (el == null) return [];
  return Array.isArray(el) ? el : [el];
}

/** 物品是否带某个属性，如 hasItemElement(102, 'earth') → true */
export function hasItemElement(id, element) {
  return getItemElements(id).includes(element);
}

/** 物品的材料大类 key（没有类别返回 null），如 getItemMaterialType(107) → 'relic'；旧写法的小类 key 会换成所属大类 */
export function getItemMaterialType(id) {
  const t = getItemProperty(id).material_type;
  if (t == null || t === '') return null;
  if (ITEM_MATERIAL_TYPE[t]) return t;
  const owner = Object.entries(ITEM_MATERIAL_TYPE).find(([, m]) => m.sub && t in m.sub);
  return owner ? owner[0] : t;
}

/** 物品的材料小类 key（没有小类返回 null），如 getItemMaterialSubtype(104) → 'feather' */
export function getItemMaterialSubtype(id) {
  const p = getItemProperty(id);
  if (p.material_subtype != null && p.material_subtype !== '') return p.material_subtype;
  // 旧写法：material_type 直接写了小类 key
  const t = p.material_type;
  return t != null && !ITEM_MATERIAL_TYPE[t] && Object.values(ITEM_MATERIAL_TYPE).some(m => m.sub && t in m.sub) ? t : null;
}

/**
 * 物品细节参数的显示文字（按 ITEM_PROPERTY_DISPLAY 的顺序，没登记 / 没写的不显示），
 * 如 getItemPropertyLines(104) → ['等级：Lv1', '属性：金木', '类别：动物类·羽毛']
 */
export function getItemPropertyLines(id) {
  const prop = getItemProperty(id);
  const lines = [];
  for (const [key, cfg] of Object.entries(ITEM_PROPERTY_DISPLAY)) {
    const v = prop[key];
    if (v == null || (Array.isArray(v) && v.length === 0)) continue;
    const text = cfg.format ? cfg.format(v, prop) : String(v);
    if (text) lines.push(`${cfg.name}：${text}`);
  }
  return lines;
}
