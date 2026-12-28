// 字段补充说明：
//   filter.tech  训练需要的科技 { 科技key: true }，全部解锁才能训练
//   disabled     （可选）true = 暂时关闭，图鉴里显示但无法训练（科技要求显示【暂未开放】）
export const MILITARY_UNIT = {
  scout: {
    name: "斥候",
    type: "scout",
    // 普通斥候：除半人马、虚海渡人外的种族使用（用于兵种图鉴的种族过滤，GM 不受限）
    special({ race }) {
      return race !== 'centaur' && race !== 'voidwalker';
    },
    image: "assets/military/soliders/scout.jpg",
    equipments: {},
    basic_stats: {
      physical_attack: 1,
      spell_attack: 1,
      hp: 15,
      armor: 0,
      physical_defense: 1,
      magic_defense: 1,
      mana: 0,
      military_order: 4,
    },
    special_ability: {
      explore_terrain: true,
      explore_resource: true,
    },
    training: {
      cost: {
        population: 1,
      },
      round: 1,
    },
  },
  centaur_scout: {
    name: "半人马斥候",
    type: "scout",
    // 半人马专属斥候
    special({ race }) {
      return race === 'centaur';
    },
    image: "assets/military/soliders/centaur_scout.jpg",
    equipments: {},
    basic_stats: {
      physical_attack: 1,
      spell_attack: 1,
      hp: 15,
      armor: 0,
      physical_defense: 1,
      magic_defense: 1,
      mana: 0,
      military_order: 4,
    },
    special_ability: {
      explore_terrain: true,
      explore_resource: true,
    },
    training: {
      cost: {
        population: 1,
      },
      round: 1,
    },
  },
  devil_scout: {
    name: "魔教哨探",
    type: "scout",
    // 虚海渡人专属斥候
    special({ race }) {
      return race === 'voidwalker';
    },
    image: "assets/military/soliders/devil_scout.jpg",
    equipments: {},
    basic_stats: {
      physical_attack: 1,
      spell_attack: 1,
      hp: 15,
      armor: 0,
      physical_defense: 1,
      magic_defense: 1,
      mana: 0,
      military_order: 4,
    },
    special_ability: {
      explore_terrain: true,
      explore_resource: true,
    },
    training: {
      cost: {
        population: 1,
      },
      round: 1,
    },
  },
  migration_ship: {
    name: '移民星舟',
    type: 'special_type',
    image: 'assets/military/soliders/migration_ship.jpg',
    quality: 'rare',
    equipments: {},
    basic_stats: {},
    special_ability: {
      migration: true,
    },
    training: {
      cost: {
        population: 4,
        wealth: 10,
        magic: 20,
        food: 50,
      },
      round: 3,
    },
    filter: {
      tech: {
        convey_1: true,
      }
    }
  },
  warrior: {
    name: "勇士",
    type: "fighting",
    image: "assets/military/soliders/warrior.jpg",
    quality: 'good',
    equipments: {},
    basic_stats: {
      physical_attack: 4,
      spell_attack: 0,
      hp: 20,
      armor: 5,
      physical_defense: 4,
      magic_defense: 4,
      mana: 2,
      military_order: 5,
    },
    special_ability: {
      taunt: true,
    },
    training: {
      cost: {
        population: 1,
      },
      round: 1,
    },
    filter: {
      tech: {
        construction_5: true, // 工具
      }
    }
  },
  pitcher: {
    name: "投石手",
    type: "ranged",
    image: "assets/military/soliders/pitcher.jpg",
    quality: 'good',
    equipments: {},
    basic_stats: {
      physical_attack: 4,
      spell_attack: 0,
      hp: 15,
      armor: 0,
      mana: 2,
      military_order: 3,
    },
    special_ability: {
      pitch: true,
    },
    training: {
      cost: {
        population: 1,
      },
      round: 1,
    },
    filter: {
      tech: {
        sports_2: true,
      }
    }
  },
  boat: {
    name: "划桨小船",
    type: "boat",
    image: "assets/military/soliders/boat.jpg",
    quality: 'good',
    equipments: {},
    basic_stats: {
      physical_attack: 0,
      spell_attack: 0,
      hp: 30,
      armor: 10,
      physical_defense: 2,
      magic_defense: 2,
      mana: 2,
      military_order: 4,
    },
    special_ability: {
      pitch: true,
      sailing_lv1: true,
      convey_lv1: true,
    },
    training: {
      cost: {
        population: 2,
        mine: 2,
        wealth: 1,
      },
      round: 1,
    },
    filter: {
      tech: {
        boating_1: true,
      }
    }
  },
  Axeman: {
    name: "巨斧手",
    type: "fighting",
    image: "assets/military/soliders/Axeman.jpg",
    quality: 'good',
    equipments: {},
    basic_stats: {
      physical_attack: 6,
      spell_attack: 0,
      hp: 25,
      armor: 5,
      physical_defense: 2,
      magic_defense: 2,
      mana: 3,
      military_order: 4,
    },
    special_ability: {
      nomad_fight_lv1_1: true,
    },
    training: {
      cost: {
        population: 1,
      },
      round: 2,
    },
    filter: {
      tech: {
        construction_4: true, // 伐木
      }
    }
  },
  longbowman: {
    name: "长弓手",
    type: "ranged",
    image: "assets/military/soliders/longbowman.jpg",
    quality: 'good',
    equipments: {},
    basic_stats: {
      physical_attack: 5,
      spell_attack: 5,
      hp: 20,
      armor: 8,
      physical_defense: 3,
      magic_defense: 3,
      mana: 6,
      military_order: 3,
    },
    special_ability: {
      archery: true,
      hunyuan_power: true, // 被动：阴阳双箭
    },
    training: {
      cost: {
        population: 1,
      },
      round: 2,
    },
    filter: {
      tech: {
        arrow_1: true, // 弓弦
      }
    }
  },
  spearman: {
    name: "长枪兵",
    type: "fighting",
    image: "assets/military/soliders/spearman.jpg",
    quality: 'good',
    equipments: {},
    basic_stats: {
      physical_attack: 8,
      spell_attack: 2,
      hp: 25,
      armor: 5,
      physical_defense: 3,
      magic_defense: 3,
      mana: 6,
      military_order: 3,
    },
    special_ability: {
      spear_thrust: true,
    },
    training: {
      cost: {
        population: 1,
      },
      round: 3,
    },
    filter: {
      tech: {
        construction_6: true, // 铸造
      }
    }
  },
  holy_knight: {
    name: "圣剑骑士",
    type: "fighting",
    image: "assets/military/soliders/holy_knight.jpg",
    quality: 'good',
    equipments: {},
    basic_stats: {
      physical_attack: 8,
      spell_attack: 0,
      hp: 30,
      armor: 5,
      physical_defense: 4,
      magic_defense: 4,
      mana: 5,
      military_order: 4,
    },
    special_ability: {
      sword_judge: true,
      fearless: true, // 被动：无畏
    },
    training: {
      cost: {
        population: 1,
      },
      round: 3,
    },
    filter: {
      tech: {
        gov_2: true, // 中央集权
      }
    }
  },
  // disabled: true —— 暂时关闭：图鉴里照常显示，但科技要求显示【暂未开放】，无法训练（GM 也不行）
  Inquisition: {
    name: "宗教审判官",
    disabled: true,
    type: "ranged",
    image: "assets/military/soliders/Inquisition.jpg",
    quality: 'epic',
    equipments: {},
    basic_stats: {
      physical_attack: 4,
      spell_attack: 14,
      hp: 34,
      armor: 4,
      physical_defense: 4,
      magic_defense: 4,
      mana: 4,
      military_order: 2,
    },
    special_ability: {
      Inquisition_dark: true,
    },
    training: {
      cost: {
        population: 1,
      },
      round: 4,
    },
  },
  // 骷髅——由罗睺一斩（mutation_devil_lv3_1）等技能在战斗中途召唤，不参与正常的兵种训练/征募，
  // 基础六维沿用被转化目标死亡时的数值（见 battleSystem.js 的 _summonTroop），此处 basic_stats
  // 留空即可。canCreate:false 表示这个兵种不参与正常的兵种图鉴/训练系统：
  // 不会出现在兵组图鉴里，玩家也无法训练它。
  skeleton: {
    name: "骷髅",
    type: "summon",
    image: "assets/military/soliders/skeleton.jpg",
    quality: 'normal',
    equipments: {},
    canCreate:false,
    basic_stats: {
    },
    special_ability: {},
    training: {
      cost: {},
      round: 0,
    },
  },
};

// ═══════════════════════════════════════════════════
// 进阶属性（三元 / 元素 / 酸毒 的攻击和抗性）
// ═══════════════════════════════════════════════════
// 进阶属性只有固定值（存在兵组 stats 里，部分武器、升级会提供），没有就是 0，
// 不再由基础攻防换算。这张表只用来标记哪些属性属于"进阶属性"（例如兵组详情页的分组显示）。
// 战斗、界面里要用最终数值时统一调用 getFinalStat(stats, key)，以后要加别的加成也只改那里。
export const ADVANCED_STAT = {
  trinity_attack: { name: '三元攻击' },
  trinity_resist: { name: '三元抗性' },
  element_attack: { name: '元素攻击' },
  element_resist: { name: '元素抗性' },
  acid_attack: { name: '酸毒攻击' },
  acid_resist: { name: '酸毒抗性' },
};

/** 取某个属性的最终数值：直接读 stats[key]，没有就是 0（进阶属性也只有固定值） */
export function getFinalStat(stats, key) {
  return Number(stats?.[key]) || 0;
}
