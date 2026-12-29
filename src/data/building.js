export const BUILDING = {
  festooned_column: {
    name: '花环石柱',
    effect_info: '文化+3，食物+5',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'human';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 3,
        food: 5,
      },
    },
    round: 2,
  },

  blood_totem: {
    name: '鲜血图腾柱',
    effect_info: '文化+3；骑兵人口+2',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'orc';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 3,
      },
    },
    round: 2,
  },

  rune_column: {
    name: '秘纹石柱',
    effect_info: '文化+8',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'elf';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 8,
      },
    },
    round: 2,
  },

  ancestor_column: {
    name: '先祖石柱',
    effect_info: '文化+4，矿石+4',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'dwarf';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 4,
        mine: 4,
      },
    },
    round: 2,
  },

  junk_heap: {
    name: '垃圾堆',
    effect_info: '文化+5；随机材料+1',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'goblin';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 5,
      },
    },
    round: 2,
  },

  contract_column: {
    name: '契约石柱',
    effect_info: '文化+3；施法人口+2',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'beastfolk';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 3,
      },
    },
    round: 2,
  },

  banner_pillar: {
    name: '大纛旗帜',
    effect_info: '文化+3；畜牧槽位+1',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'centaur';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 3,
      },
    },
    round: 2,
  },

  ancient_serpent_column: {
    name: '古蛇石柱',
    effect_info: '文化+3；施法人口+2',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'lizard';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 3,
      },
    },
    round: 2,
  },

  coral_column: {
    name: '碧海珊瑚柱',
    effect_info: '文化+3，魔石+1',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'merfolk';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 3,
        magic: 1,
      },
    },
    round: 2,
  },

  giant_egg: {
    name: '初生巨蛋',
    effect_info: '文化+5；住房+5',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'crowfolk';
    },
    cost: {
      magic: 1,
      food: 2,
    },
    effect: {
      normal: {
        housing: 5,
      },
      turn: {
        culture: 5,
      },
    },
    round: 2,
  },

  bug_watchtower: {
    name: '虫眼哨塔',
    effect_info: '远程人口+2；城防+10',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'insect';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {},
    round: 2,
  },

  garden_pillar: {
    name: '园艺立柱',
    effect_info: '文化+2；住房+10',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'plant';
    },
    cost: {
      magic: 1,
      culture: 2,
    },
    effect: {
      normal: {
        housing: 10,
      },
      turn: {
        culture: 2,
      },
    },
    round: 2,
  },

  spirit_tower: {
    name: '通灵塔',
    effect_info: '文化+2；步兵人口+5',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'undead';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 2,
      },
    },
    round: 2,
  },

  element_pillar: {
    name: '元素母柱',
    effect_info: '文化+4，矿石+4',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'primordial'; // 元灵（race.js 里的 key 是 primordial）
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 4,
        mine: 4,
      },
    },
    round: 2,
  },

  sky_pillar: {
    name: '通天巨柱',
    effect_info: '文化+3，魔石+1',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'giant';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        culture: 3,
        magic: 1,
      },
    },
    round: 2,
  },

  fengshui_cauldron: {
    name: '风水宝鼎',
    effect_info: '魔石+2',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'ancient';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        magic: 2,
      },
    },
    round: 2,
  },

  skin_screen: {
    name: '人皮屏风',
    effect_info: '魔石+1；全能产槽位+1',
    tech_info: '无',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return true;
    },
    require_race(race) {
      return race == 'voidwalker';
    },
    cost: {
      magic: 1,
      mine: 2,
    },
    effect: {
      turn: {
        magic: 1,
      },
    },
    round: 2,
  },

  fence: {
    name: '栅栏',
    effect_info: '城防+5',
    tech_info: '初始',
    region_info: '主城区 军事区',
    require_region(category) {
      return category.main || category.military;
    },
    require_tech(tech) {
      return true;
    },
    cost: {
      mine: 2,
    },
    effect: {},
    round: 1,
  },

  barracks: {
    name: '兵营',
    effect_info: '步兵人口+4',
    tech_info: '军事化',
    region_info: '军事区',
    require_region(category) {
      return category.military;
    },
    require_tech(tech) {
      return tech.leadership_2;
    },
    cost: {
      mine: 4,
    },
    effect: {},
    round: 2,
  },

  // ↓ 新增建筑按解锁科技在科技树里的先后插在这里（建造列表按本表顺序显示，早解锁的更靠上）
  fish_pond: {
    name: '鱼塘',
    effect_info: '食物+2',
    tech_info: '捕鱼',
    region_info: '农田',
    // 海洋种族建在水域上的“海上农田”也是 farm 区域，同样可以建
    require_region(category) {
      return category.farm;
    },
    require_tech(tech) {
      return tech.fishing_1;
    },
    cost: {
      mine: 2,
    },
    effect: {
      turn: {
        food: 2,
      },
    },
    round: 2,
  },

  legend_mural: {
    name: '传说壁画',
    effect_info: '文化+2',
    tech_info: '符号',
    region_info: '学院区',
    require_region(category) {
      return category.academy;
    },
    require_tech(tech) {
      return tech.symbol_1;
    },
    cost: {
      mine: 3,
    },
    effect: {
      turn: {
        culture: 2,
      },
    },
    round: 2,
  },

  public_well: {
    name: '公共水井',
    effect_info: '住房+2',
    tech_info: '制陶业',
    region_info: '住宅区',
    require_region(category) {
      return category.living;
    },
    require_tech(tech) {
      return tech.construction_2;
    },
    cost: {
      mine: 3,
    },
    effect: {
      normal: {
        housing: 2,
      },
    },
    round: 2,
  },

  pottery_kiln: {
    name: '陶器窑',
    effect_info: '财富+1，矿石+2',
    tech_info: '制陶业',
    region_info: '矿场',
    require_region(category) {
      return category.mine;
    },
    require_tech(tech) {
      return tech.construction_2;
    },
    cost: {
      mine: 4,
    },
    effect: {
      turn: {
        wealth: 1,
        mine: 2,
      },
    },
    round: 2,
  },

  library: {
    name: '图书馆',
    effect_info: '文化+3；施法人口+1；可以抄录卷轴',
    tech_info: '著作',
    region_info: '学院区',
    require_region(category) {
      return category.academy;
    },
    require_tech(tech) {
      return tech.literature_2;
    },
    cost: {
      mine: 5,
    },
    effect: {
      turn: {
        culture: 3,
      },
    },
    round: 2,
  },

  clay_tablet_house: {
    name: '泥板书屋',
    effect_info: '文化+3',
    tech_info: '记录',
    region_info: '学院区',
    require_region(category) {
      return category.academy;
    },
    require_tech(tech) {
      return tech.literature_1;
    },
    cost: {
      mine: 4,
    },
    effect: {
      turn: {
        culture: 3,
      },
    },
    round: 2,
  },

  scribe_school: {
    name: '书记官学堂',
    effect_info: '文化+3，财富+1',
    tech_info: '记录',
    region_info: '学院区',
    require_region(category) {
      return category.academy;
    },
    require_tech(tech) {
      return tech.literature_1;
    },
    cost: {
      mine: 6,
    },
    effect: {
      turn: {
        culture: 3,
        wealth: 1,
      },
    },
    round: 4,
  },
  toilet: {
    name: '厕所',
    effect_info: '食物+3；住房+2',
    tech_info: '肥料',
    region_info: '住宅区',
    require_region(category) {
      return category.living;
    },
    require_tech(tech) {
      return tech.farming_4;
    },
    cost: {
      mine: 3,
    },
    effect: {
      normal: {
        housing: 2,
      },
      turn: {
        food: 3,
      }
    },
    round: 2,
  },

  irrigation_canal: {
    name: '灌溉渠',
    effect_info: '食物+3；住房+4',
    tech_info: '灌溉',
    region_info: '农田',
    require_region(category) {
      return category.farm;
    },
    require_tech(tech) {
      return tech.fishing_2;
    },
    cost: {
      mine: 5,
    },
    effect: {
      normal: {
        housing: 4,
      },
      turn: {
        food: 3,
      }
    },
    round: 3,
  },

  aqueduct: {
    name: '引水渠',
    effect_info: '食物+2；住房+6',
    tech_info: '灌溉',
    region_info: '住宅区 主城区',
    require_region(category) {
      return category.living || category.main;
    },
    require_tech(tech) {
      return tech.fishing_2;
    },
    cost: {
      mine: 5,
    },
    effect: {
      normal: {
        housing: 6,
      },
      turn: {
        food: 2,
      }
    },
    round: 3,
  },

  bronze_workshop: {
    name: '铜器工坊',
    effect_info: '魔石+1，财富+1',
    tech_info: '冶炼',
    region_info: '矿场',
    require_region(category) {
      return category.mine;
    },
    require_tech(tech) {
      return tech.smelting_1;
    },
    cost: {
      mine: 6,
    },
    effect: {
      turn: {
        magic: 1,
        wealth: 1,
      },
    },
    round: 4,
  },

  furnace: {
    name: '熔炉',
    effect_info: '矿石+2，魔石+1；加工品槽位+1',
    tech_info: '铸造',
    region_info: '矿场',
    require_region(category) {
      return category.mine;
    },
    require_tech(tech) {
      return tech.construction_6;
    },
    cost: {
      mine: 4,
    },
    effect: {
      turn: {
        mine: 2,
        magic: 1,
      },
    },
    round: 3,
  },

  granary: {
    name: '粮仓',
    effect_info: '食物+4；繁育人口消耗食物-2',
    tech_info: '养殖',
    region_info: '住宅区 农田',
    require_region(category) {
      return category.living || category.farm;
    },
    require_tech(tech) {
      return tech.farming_3;
    },
    cost: {
      mine: 4,
    },
    effect: {
      turn: {
        food: 4,
      },
      trigger: {
        // onBreed：在繁育人口时触发，修正繁育的总资源消耗
        // 返回 { flatDelta: { [resource]: delta } } 表示对总消耗的固定修正（负数=减少）
        // 只在 breeding 中存在 food 时才生效（只减食物，不给不消耗食物的种族减别的资源）
        onBreed({ breeding }) {
          if (breeding.food === undefined || breeding.food <= 0) return {};
          return { flatDelta: { food: -2 } };
        },
      },
    },
    round: 2,
  },

  nongqifang: {
    name: '农器坊',
    effect_info: '食物+2，矿石+2',
    tech_info: '工具',
    region_info: '农田',
    require_region(category) {
      return category.farm;
    },
    require_tech(tech) {
      return tech.construction_5;
    },
    cost: {
      mine: 3,
    },
    effect: {
      turn: {
        food: 2,
        mine: 2,
      },
    },
    round: 3,
  },

  mill: {
    name: '磨坊',
    effect_info: '食物+5',
    tech_info: '石磨',
    region_info: '农田',
    require_region(category) {
      return category.farm;
    },
    require_tech(tech) {
      return false;
    },
    cost: {
      mine: 4,
    },
    effect: {
      turn: {
        food: 5,
      },
    },
    round: 3,
  },

  elevated_aqueduct: {
    name: '高架水渠',
    effect_info: '文化+3；住房+4',
    tech_info: '古代水泥',
    region_info: '住宅区 娱乐区',
    require_region(category) {
      return category.living || category.entertainment;
    },
    require_tech(tech) {
      return tech.construction_7;
    },
    cost: {
      mine: 5,
    },
    effect: {
      normal: {
        housing: 4,
      },
      turn: {
        culture: 3,
      },
    },
    round: 3,
  },

  ancient_wall: {
    name: '远古城墙',
    effect_info: '城防+20',
    tech_info: '夯土',
    region_info: '军事区 主城区',
    require_region(category) {
      return category.military || category.main;
    },
    require_tech(tech) {
      return false;
    },
    cost: {
      mine: 5,
    },
    effect: {},
    round: 3,
  },

  ancestor_altar: {
    name: '祖灵祭坛',
    effect_info: '文化+1，魔石+1',
    tech_info: '神秘主义',
    region_info: '圣地',
    require_region(category) {
      return category.holy;
    },
    require_tech(tech) {
      return tech.occultism_1;
    },
    cost: {
      mine: 4,
    },
    effect: {
      turn: {
        culture: 1,
        magic: 1,
      },
    },
    round: 3,
  },

  plaza: {
    name: '广场',
    effect_info: '财富+2，文化+3',
    tech_info: '早期帝国',
    region_info: '主城区 住宅区',
    require_region(category) {
      return category.main || category.living;
    },
    require_tech(tech) {
      return tech.country_1;
    },
    cost: {
      mine: 4,
    },
    effect: {
      turn: {
        wealth: 2,
        culture: 3,
      },
    },
    round: 4,
  },

  tribal_council: {
    name: '部落议事场',
    effect_info: '文化+2，财富+1',
    tech_info: '占卜',
    region_info: '主城区',
    require_region(category) {
      return category.main;
    },
    require_tech(tech) {
      return tech.occultism_2;
    },
    cost: {
      mine: 5,
    },
    effect: {
      turn: {
        culture: 2,
        wealth: 1,
      },
    },
    round: 3,
  },

  underworld_gate: {
    name: '地下迷宫入口',
    effect_info: '矿石+3；商路+1，通往地下世界的入口，城市唯一',
    tech_info: '任务解锁',
    region_info: '矿场',
    require_region(category) {
      return category.mine;
    },
    require_tech(tech) {
      return false;
    },
    unique: true, // 城市唯一：每座城市（主城+分城）最多建造一座
    cost: {
      mine: 4,
    },
    effect: {
      turn: {
        mine: 3,
      },
    },
    round: 2,
  },

  surface_gate: {
    name: '地上世界关隘',
    effect_info: '财富+3；商路+1，通往地上世界的关隘，城市唯一',
    tech_info: '任务解锁',
    region_info: '矿场',
    require_region(category) {
      return category.mine;
    },
    require_tech(tech) {
      return false;
    },
    unique: true, // 城市唯一：每座城市（主城+分城）最多建造一座
    cost: {
      mine: 4,
    },
    effect: {
      turn: {
        wealth: 3,
      },
    },
    round: 2,
  },

  temple: {
    name: '神殿',
    effect_info: '住房+4；施法人口+4；进入【小亚细亚之战】',
    tech_info: '神学',
    region_info: '圣地',
    require_region(category) {
      return category.holy;
    },
    require_tech(tech) {
      return tech.religion_3;
    },
    cost: {
      mine: 10,
      magic: 1,
    },
    effect: {
      normal: {
        housing: 4,
      },
    },
    round: 4,
  },

  hunter_hut: {
    name: '猎人小屋',
    effect_info: '食物+3；远程人口+1',
    tech_info: '弓弦',
    region_info: '牧场 住宅区',
    require_region(category) {
      return category.pasture || category.living;
    },
    require_tech(tech) {
      return tech.arrow_1;
    },
    cost: {
      mine: 3,
    },
    effect: {
      turn: {
        food: 3,
      },
    },
    round: 2,
  },

  archery_range: {
    name: '靶场',
    effect_info: '远程人口+4',
    tech_info: '弓弦',
    region_info: '军事区',
    require_region(category) {
      return category.military;
    },
    require_tech(tech) {
      return tech.arrow_1;
    },
    cost: {
      mine: 4,
    },
    effect: {},
    round: 2,
  },

  altar: {
    name: '祭坛',
    effect_info: '文化+4；施法人口+3',
    tech_info: '神学',
    region_info: '圣地',
    require_region(category) {
      return category.holy;
    },
    require_tech(tech) {
      return tech.religion_3;
    },
    cost: {
      mine: 8,
    },
    effect: {
      turn: {
        culture: 4,
      },
    },
    round: 3,
  },

  fountain: {
    name: '喷泉',
    effect_info: '文化+5；施法人口+3',
    tech_info: '哲学',
    region_info: '学院区',
    require_region(category) {
      return category.academy;
    },
    require_tech(tech) {
      return tech.philosophy_1;
    },
    cost: {
      mine: 8,
    },
    effect: {
      turn: {
        culture: 5,
      },
    },
    round: 3,
  },

  sacrifice_hall: {
    name: '献祭大厅',
    effect_info: '住房+3；施法人口+5',
    tech_info: '教会类型',
    region_info: '圣地',
    require_region(category) {
      return category.holy;
    },
    require_tech(tech) {
      return false;
    },
    cost: {
      mine: 10,
    },
    effect: {
      normal: {
        housing: 3,
      },
    },
    round: 4,
  },

  blessing_temple: {
    name: '祈福神殿',
    effect_info: '住房+3；施法人口+5',
    tech_info: '教会类型',
    region_info: '圣地',
    require_region(category) {
      return category.holy;
    },
    require_tech(tech) {
      return false;
    },
    cost: {
      mine: 10,
    },
    effect: {
      normal: {
        housing: 3,
      },
    },
    round: 4,
  },

  alchemist_tower: {
    name: '炼金师高塔',
    effect_info: '住房+4；施法人口+6',
    tech_info: '教会类型',
    region_info: '圣地',
    require_region(category) {
      return category.holy;
    },
    require_tech(tech) {
      return false;
    },
    cost: {
      mine: 15,
    },
    effect: {
      normal: {
        housing: 4,
      },
    },
    round: 4,
  },

  underground_chamber: {
    name: '地下密室',
    effect_info: '住房+3；步兵人口+8',
    tech_info: '教会类型',
    region_info: '圣地',
    require_region(category) {
      return category.holy;
    },
    require_tech(tech) {
      return false;
    },
    cost: {
      mine: 10,
    },
    effect: {
      normal: {
        housing: 3,
      },
    },
    round: 4,
  },

  tax_office: {
    name: '税务所',
    effect_info: '财富+7',
    tech_info: '数学',
    region_info: '主城区',
    require_region(category) {
      return category.main;
    },
    require_tech(tech) {
      return tech.math_1;
    },
    cost: {
      mine: 8,
    },
    effect: {
      turn: {
        wealth: 7,
      },
    },
    round: 3,
  },

  pier: {
    name: '栈桥',
    effect_info: '财富+2；船只人口+2；贸易路线+1',
    tech_info: '观星',
    region_info: '港口',
    require_region(category) {
      return category.harbor;
    },
    require_tech(tech) {
      return tech.convey_2;
    },
    cost: {
      mine: 6,
    },
    effect: {
      turn: {
        wealth: 2,
      },
    },
    round: 3,
  },

  lighthouse: {
    name: '灯塔',
    effect_info: '船只人口+2；贸易路线+2',
    tech_info: '观星',
    region_info: '港口',
    require_region(category) {
      return category.harbor;
    },
    require_tech(tech) {
      return tech.convey_2;
    },
    cost: {
      mine: 8,
    },
    effect: {},
    round: 3,
  },

  cage_net: {
    name: '笼网',
    effect_info: '食物+3，财富+1',
    tech_info: '潮汐',
    region_info: '农田',
    require_region(category) {
      return category.farm;
    },
    require_tech(tech) {
      return tech.tide_1;
    },
    cost: {
      mine: 4,
      food: 2,
    },
    effect: {
      turn: {
        food: 3,
        wealth: 1,
      },
    },
    round: 2,
  },

  stable: {
    name: '马厩',
    effect_info: '住房+4；骑兵人口+4，野兽人口+4',
    tech_info: '骑术',
    region_info: '军事区',
    require_region(category) {
      return category.military;
    },
    require_tech(tech) {
      return tech.riding_1;
    },
    cost: {
      mine: 5,
    },
    effect: {
      normal: {
        housing: 4,
      },
    },
    round: 2,
  },

  paddock: {
    name: '圈棚',
    effect_info: '食物+4，文化+2；骑兵人口+2，野兽人口+2',
    tech_info: '饲料',
    region_info: '牧场',
    require_region(category) {
      return category.pasture;
    },
    require_tech(tech) {
      return tech.farming_5;
    },
    cost: {
      mine: 8,
    },
    effect: {
      turn: {
        food: 4,
        culture: 2,
      },
    },
    round: 3,
  },

  trough: {
    name: '食槽',
    effect_info: '食物+4；骑兵人口+2，野兽人口+2',
    tech_info: '饲料',
    region_info: '牧场',
    require_region(category) {
      return category.pasture;
    },
    require_tech(tech) {
      return tech.farming_5;
    },
    cost: {
      mine: 5,
    },
    effect: {
      turn: {
        food: 4,
      },
    },
    round: 3,
  },

  watchtower: {
    name: '哨塔',
    effect_info: '远程人口+1；维护费-2；城防+10',
    tech_info: '砖石',
    region_info: '军事区 主城区',
    require_region(category) {
      return category.military || category.main;
    },
    require_tech(tech) {
      return tech.construction_8;
    },
    cost: {
      mine: 5,
    },
    effect: {},
    round: 2,
  },

  city_hall: {
    name: '市政厅',
    effect_info: '财富+6，文化+2；住房+10；步兵人口+2；民生行动+1',
    tech_info: '初级政府',
    region_info: '首都王城',
    // 只能建在【首都王城】（四个王城特区，REGION 里 category.capital = true）。
    // 王城全存档永久限 1 座（见 region.js REGION_UPGRADE_GROUP.capital），所以市政厅天然只会有 1 座，
    // 不再需要 unique（城市唯一）。
    require_region(category) {
      return !!category.capital;
    },
    require_tech(tech) {
      return tech.gov_1;
    },
    cost: {
      mine: 20,
    },
    effect: {
      normal: {
        housing: 10,
        // 民生行动次数上限 +1（由 system/i18n.js 的 get.actionNum 汇总已建成建筑）
        civil_action: 1,
      },
      turn: {
        wealth: 6,
        culture: 2,
      },
    },
    round: 5,
  },

  // ── 小亚细亚之战新增 ──
  water_mill: {
    name: '水磨坊',
    effect_info: '食物+4',
    tech_info: '建筑学',
    region_info: '农田',
    require_region(category) {
      return category.farm;
    },
    require_tech(tech) {
      return tech.architecture_1;
    },
    cost: {
      mine: 5,
      food: 3,
    },
    effect: {
      turn: {
        food: 4,
      },
    },
    round: 2,
  },

  temple_street: {
    name: '庙街',
    effect_info: '财富+2，文化+2',
    tech_info: '节庆',
    region_info: '贸易区',
    require_region(category) {
      return category.trade;
    },
    require_tech(tech) {
      return tech.festival_1;
    },
    cost: {
      mine: 6,
      wealth: 1,
    },
    effect: {
      turn: {
        wealth: 2,
        culture: 2,
      },
    },
    round: 3,
  },

  dance_hall: {
    name: '舞馆',
    effect_info: '文化+3',
    tech_info: '节庆',
    region_info: '娱乐区',
    require_region(category) {
      return category.entertainment;
    },
    require_tech(tech) {
      return tech.festival_1;
    },
    cost: {
      mine: 6,
      culture: 3,
    },
    effect: {
      turn: {
        culture: 3,
      },
    },
    round: 3,
  },

  curved_plow_workshop: {
    name: '曲犁匠所',
    effect_info: '食物+3，文化+3',
    tech_info: '弓曲',
    region_info: '农田',
    require_region(category) {
      return category.farm;
    },
    require_tech(tech) {
      return tech.arrow_2;
    },
    cost: {
      mine: 8,
    },
    effect: {
      turn: {
        food: 3,
        culture: 3,
      },
    },
    round: 3,
  },

  archer_barracks: {
    name: '弓兵营',
    effect_info: '远程人口+4；军队维护费-2',
    tech_info: '弓曲',
    region_info: '军事区',
    require_region(category) {
      return category.military;
    },
    require_tech(tech) {
      return tech.arrow_2;
    },
    cost: {
      mine: 8,
    },
    effect: {},
    round: 3,
  },

  forest_hut: {
    name: '林中小屋',
    effect_info: '食物+2；住房+4',
    tech_info: '伐木',
    region_info: '牧场 农田',
    require_region(category) {
      return category.pasture || category.farm;
    },
    require_tech(tech) {
      return tech.construction_4;
    },
    cost: {
      mine: 4,
    },
    effect: {
      normal: {
        housing: 4,
      },
      turn: {
        food: 2,
      },
    },
    round: 2,
  },

  miner_hut: {
    name: '矿工棚屋',
    effect_info: '矿石+3；矿物槽位+1；住房+3',
    tech_info: '砖石',
    region_info: '矿场',
    require_region(category) {
      return category.mine;
    },
    require_tech(tech) {
      return tech.construction_8;
    },
    cost: {
      mine: 8,
    },
    effect: {
      normal: {
        housing: 3,
      },
      turn: {
        mine: 3,
      },
    },
    round: 3,
  },

  farmhouse: {
    name: '农舍',
    effect_info: '食物+3；农作物槽位+1；住房+3',
    tech_info: '栽培',
    region_info: '农田',
    require_region(category) {
      return category.farm;
    },
    require_tech(tech) {
      return false;
    },
    cost: {
      mine: 5,
    },
    effect: {
      normal: {
        housing: 3,
      },
      turn: {
        food: 3,
      },
    },
    round: 3,
  },

  siege_camp: {
    name: '工程营',
    effect_info: '住房+2；攻城人口+5',
    tech_info: '工程学',
    region_info: '军事区',
    require_region(category) {
      return category.military;
    },
    require_tech(tech) {
      return false;
    },
    cost: {
      mine: 10,
    },
    effect: {
      normal: {
        housing: 2,
      },
    },
    round: 3,
  },

  crossbow_barracks: {
    name: '弩兵营',
    effect_info: '远程人口+4；单位维护费-2',
    tech_info: '扳机',
    region_info: '军事区',
    require_region(category) {
      return category.military;
    },
    require_tech(tech) {
      return false;
    },
    cost: {
      mine: 8,
    },
    effect: {},
    round: 3,
  },

  tower_crane: {
    name: '吊塔',
    effect_info: '步兵人口+3；单位维护费-2；城防+30',
    tech_info: '扳机',
    region_info: '军事区 主城区',
    require_region(category) {
      return category.military || category.main;
    },
    require_tech(tech) {
      return false;
    },
    cost: {
      mine: 10,
    },
    effect: {},
    round: 3,
  },

  arena: {
    name: '角斗场',
    effect_info: '文化+7；步兵人口+4；开启角斗士',
    tech_info: '乐器',
    region_info: '娱乐区',
    require_region(category) {
      return category.entertainment;
    },
    require_tech(tech) {
      return false;
    },
    cost: {
      mine: 12,
    },
    effect: {
      turn: {
        culture: 7,
      },
    },
    round: 3,
  },

  // ── 帝国时代新增 ──
  textile_mill: {
    name: '纺织坊',
    effect_info: '财富+3',
    tech_info: '纺车',
    region_info: '贸易区',
    require_region(category) {
      return category.trade;
    },
    require_tech(tech) {
      return tech.spinning_1;
    },
    cost: {
      mine: 7,
      food: 3,
    },
    effect: {
      turn: {
        wealth: 3,
      },
    },
    round: 3,
  },

  cavalry_armor_workshop: {
    name: '骑甲作坊',
    effect_info: '矿石+2',
    tech_info: '纺车',
    region_info: '军事区',
    require_region(category) {
      return category.military;
    },
    require_tech(tech) {
      return tech.spinning_1;
    },
    cost: {
      mine: 10,
      wealth: 1,
    },
    effect: {
      turn: {
        mine: 2,
      },
    },
    round: 4,
  },

  sail_workshop: {
    name: '风帆坊',
    effect_info: '财富+2，矿石+1',
    tech_info: '纺车',
    region_info: '贸易区',
    require_region(category) {
      return category.trade;
    },
    require_tech(tech) {
      return tech.spinning_1;
    },
    cost: {
      mine: 8,
      wealth: 1,
    },
    effect: {
      turn: {
        wealth: 2,
        mine: 1,
      },
    },
    round: 3,
  },

  hippodrome: {
    name: '赛马场',
    effect_info: '文化+3',
    tech_info: '竞技精神',
    region_info: '娱乐区',
    require_region(category) {
      return category.entertainment;
    },
    require_tech(tech) {
      return tech.sports_1;
    },
    cost: {
      mine: 12,
      wealth: 2,
    },
    effect: {
      turn: {
        culture: 3,
      },
    },
    round: 4,
  },

  ball_court: {
    name: '球场',
    effect_info: '文化+2，财富+2',
    tech_info: '竞技精神',
    region_info: '娱乐区',
    require_region(category) {
      return category.entertainment;
    },
    require_tech(tech) {
      return tech.sports_1;
    },
    cost: {
      mine: 9,
      wealth: 1,
    },
    effect: {
      turn: {
        culture: 2,
        wealth: 2,
      },
    },
    round: 3,
  },

  church: {
    name: '教堂',
    effect_info: '文化+3，魔石+1',
    tech_info: '多神制',
    region_info: '圣地',
    require_region(category) {
      return category.holy;
    },
    require_tech(tech) {
      return tech.polytheism_1;
    },
    cost: {
      mine: 10,
      magic: 1,
    },
    effect: {
      turn: {
        culture: 3,
        magic: 1,
      },
    },
    round: 4,
  },

  governor_mansion: {
    name: '总督府',
    effect_info: '财富+4',
    tech_info: '殖民',
    region_info: '主城区',
    require_region(category) {
      return category.main;
    },
    require_tech(tech) {
      return tech.colony_1;
    },
    cost: {
      mine: 12,
      wealth: 2,
    },
    effect: {
      turn: {
        wealth: 4,
      },
    },
    round: 4,
  },

  guard_camp: {
    name: '守卫营',
    effect_info: '矿石+2，文化+1',
    tech_info: '殖民',
    region_info: '军事区',
    require_region(category) {
      return category.military;
    },
    require_tech(tech) {
      return tech.colony_1;
    },
    cost: {
      mine: 8,
      food: 3,
    },
    effect: {
      turn: {
        mine: 2,
        culture: 1,
      },
    },
    round: 3,
  },

  fortress: {
    name: '堡垒',
    effect_info: '矿石+3',
    tech_info: '军团制度',
    region_info: '军事区',
    require_region(category) {
      return category.military;
    },
    require_tech(tech) {
      return tech.legion_1;
    },
    cost: {
      mine: 14,
      wealth: 1,
    },
    effect: {
      turn: {
        mine: 3,
      },
    },
    round: 4,
  },

  drill_ground: {
    name: '校场',
    effect_info: '文化+2，矿石+1',
    tech_info: '军团制度',
    region_info: '军事区',
    require_region(category) {
      return category.military;
    },
    require_tech(tech) {
      return tech.legion_1;
    },
    cost: {
      mine: 9,
      food: 2,
    },
    effect: {
      turn: {
        culture: 2,
        mine: 1,
      },
    },
    round: 3,
  },

  cemetery: {
    name: '墓地',
    effect_info: '文化+2',
    tech_info: '丧葬',
    region_info: '圣地',
    require_region(category) {
      return category.holy;
    },
    require_tech(tech) {
      return tech.funeral_1;
    },
    cost: {
      mine: 6,
      food: 2,
    },
    effect: {
      turn: {
        culture: 2,
      },
    },
    round: 2,
  },

  mourning_hall: {
    name: '灵堂',
    effect_info: '文化+1，魔石+1',
    tech_info: '丧葬',
    region_info: '圣地',
    require_region(category) {
      return category.holy;
    },
    require_tech(tech) {
      return tech.funeral_1;
    },
    cost: {
      mine: 8,
      magic: 1,
    },
    effect: {
      turn: {
        culture: 1,
        magic: 1,
      },
    },
    round: 3,
  },

  // ── 阿提拉新增 ──
  drafting_office: {
    name: '制图所',
    effect_info: '文化+3，财富+1',
    tech_info: '绘图',
    region_info: '工业区',
    require_region(category) {
      return category.industry;
    },
    require_tech(tech) {
      return tech.drawing_1;
    },
    cost: {
      mine: 8,
      culture: 3,
    },
    effect: {
      turn: {
        culture: 3,
        wealth: 1,
      },
    },
    round: 3,
  },

  dry_dock: {
    name: '干船坞',
    effect_info: '财富+3，矿石+2',
    tech_info: '绘图',
    region_info: '港口',
    require_region(category) {
      return category.harbor;
    },
    require_tech(tech) {
      return tech.drawing_1;
    },
    cost: {
      mine: 12,
      wealth: 2,
    },
    effect: {
      turn: {
        wealth: 3,
        mine: 2,
      },
    },
    round: 4,
  },

  workshop: {
    name: '工坊',
    effect_info: '矿石+3，财富+1',
    tech_info: '工匠',
    region_info: '工业区',
    require_region(category) {
      return category.industry;
    },
    require_tech(tech) {
      return tech.craftsman_1;
    },
    cost: {
      mine: 9,
      food: 2,
    },
    effect: {
      turn: {
        mine: 3,
        wealth: 1,
      },
    },
    round: 3,
  },

  blacksmith: {
    name: '铁匠铺',
    effect_info: '矿石+4',
    tech_info: '炼钢',
    region_info: '工业区',
    require_region(category) {
      return category.industry;
    },
    require_tech(tech) {
      return tech.steel_1;
    },
    cost: {
      mine: 12,
      wealth: 1,
    },
    effect: {
      turn: {
        mine: 4,
      },
    },
    round: 4,
  },
}
