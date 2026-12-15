export const DUNGEON = {
  1: {
    name: '初入玛雅',
    image: 'assets/dungeon/select/1.png',
    intro: '穿越漫长的丛林，你们终于抵达了传说中的玛雅遗迹。高耸的石阶被藤蔓覆盖，古老的金色神庙隐约出现在密林深处。传闻这里曾是玛雅人祭祀神明、珍藏秘宝的圣地，但千百年来，从未有人能够真正进入其中。就在你们靠近神庙时，几名身着古老服饰的侍女缓缓从阴影中走出。她们似乎早已察觉到你们的到来。',
    units: {
      1: {
        name: '玛雅侍女',
        type: "ranged",
        image: "assets/dungeon/boss/1.png",
        equipments: {},
        basic_stats: {
          physical_attack: 4,
          spell_attack: 8,
          hp: 50,
          armor: 15,
          mana: 100,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          15: true,
        }
      },
      2: {
        name: '低等女佣',
        type: "ranged",
        image: "assets/dungeon/boss/2.png",
        equipments: {},
        basic_stats: {
          physical_attack: 0,
          spell_attack: 4,
          hp: 25,
          armor: 10,
          mana: 10,
          military_order: 5,
        },
        special_ability: {
          magic_ice_lv2_1: true,
          magic_ice_lv1_1: true,
        },
        init_buff: {
          15: true,
          20: true,
        }
      },
    },
    team: ['2', '2', '1', '1'],
    position: 'defend',
    // 通关奖励：{ [物品编号]: 数量 }，物品编号对应 data/item.js 的 ITEM
    // 11 = 远古遗物（副本积分），101 = 祭祀符文
    reward: {
      11: 3,
      101: 1,
    },
  },
  2: {
    name: '失落的祭坛',
    intro: '击退侍女后，你们沿着石阶进入了金庙前厅。大厅中央矗立着一座古老祭坛，四周的墙壁上刻满了羽蛇神的浮雕，地面散落着早已干涸的祭祀痕迹。令人不安的是，祭坛上的火焰竟然仍在燃烧。一名身披祭司长袍的身影缓缓转过身来，手中的权杖发出幽暗的光芒。看来，这场持续了千年的祭祀，从未真正结束。',
    units: {
      1: {
        name: '玛雅侍女',
        type: "ranged",
        image: "assets/dungeon/boss/1.png",
        equipments: {},
        basic_stats: {
          physical_attack: 4,
          spell_attack: 8,
          hp: 50,
          armor: 15,
          mana: 100,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          15: true,
        }
      },
      2: {
        name: '玛雅祭祀',
        type: "ranged",
        image: "assets/dungeon/boss/5.png",
        equipments: {},
        basic_stats: {
          physical_attack: 6,
          spell_attack: 12,
          hp: 75,
          armor: 15,
          mana: 100,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          16: true,
          15: true,
        }
      },
    },
    team: ['1', '1', '2'],
    position: 'defend',
    reward: {
      11: 4,
      101: 2,
    },
  },
  3: {
    name: '沉眠的石灵',
    intro: '穿过祭坛大厅，你们来到了一条宽阔的石像回廊。两侧排列着形态各异的古代雕像，每一尊都刻画着不同的玛雅神祇与守护者。起初，你们以为这些只是普通的石雕，直到脚下的地面突然震动。一尊高大的石像缓缓抬起头，沉重的石拳从墙壁中挣脱。沉睡千年的守卫，终于被闯入者唤醒。',
    units: {
      1: {
        name: '玛雅祭祀',
        type: "ranged",
        image: "assets/dungeon/boss/5.png",
        equipments: {},
        basic_stats: {
          physical_attack: 8,
          spell_attack: 12,
          hp: 75,
          armor: 15,
          mana: 100,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          16: true,
          15: true,
        }
      },
      2: {
        name: '石傀儡',
        type: "fighting",
        image: "assets/dungeon/boss/6.png",
        equipments: {},
        basic_stats: {
          physical_attack: 8,
          spell_attack: 0,
          hp: 100,
          armor: 20,
          mana: 50,
          military_order: 2,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          14: true,
          15: true,
          17: true,
        }
      },
    },
    team: ['2', '1', '1'],
    position: 'defend',
    reward: {
      11: 4,
      102: 1,
    },
  },

  4: {
    name: '神殿守卫',
    intro: '击败石傀儡后，你们终于打开了回廊尽头的石门。门后是一座更加庄严的内殿，墙壁上镶嵌着金色装饰，中央矗立着一尊巨大的羽蛇神雕像。然而，通往神殿深处的道路早已被一群全副武装的守卫封锁。为首的守卫手持黑曜石长矛，身披古老的祭祀铠甲。他们是金庙最后一道常规防线，绝不会允许外来者继续前进。',
    units: {
      1: {
        name: '祭祀守卫',
        type: "fighting",
        image: "assets/dungeon/boss/7.png",
        equipments: {},
        basic_stats: {
          physical_attack: 15,
          spell_attack: 0,
          hp: 150,
          armor: 25,
          mana: 50,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          14: true,
          17: true,
        }
      },
      2: {
        name: '玛雅祭祀',
        type: "ranged",
        image: "assets/dungeon/boss/5.png",
        equipments: {},
        basic_stats: {
          physical_attack: 8,
          spell_attack: 14,
          hp: 100,
          armor: 20,
          mana: 100,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          15: true,
          16: true,
        }
      },
    },
    team: ['1', '1', '2'],
    position: 'defend',
    reward: {
      11: 5,
      102: 1,
    },
  },

  5: {
    name: '羽蛇之影',
    intro: '穿过内殿，你们终于来到了金庙最为神圣的区域。巨大的羽蛇神雕像盘踞在大厅中央，周围的石柱上刻满了关于库库尔坎的古老传说。就在你们靠近祭坛时，雕像突然发出耀眼的光芒，石块开始崩裂，一条巨大的羽蛇从沉睡中苏醒。它并非真正的神明，而是玛雅祭司借助神力创造的守护者，却拥有着足以阻挡任何入侵者的力量。',
    units: {
      1: {
        name: '羽蛇守护者',
        type: "ranged",
        image: "assets/dungeon/boss/8.png",
        equipments: {},
        basic_stats: {
          physical_attack: 12,
          spell_attack: 22,
          hp: 240,
          armor: 30,
          mana: 150,
          military_order: 2,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          15: true,
          16: true,
        }
      },
      2: {
        name: '玛雅祭祀',
        type: "ranged",
        image: "assets/dungeon/boss/5.png",
        equipments: {},
        basic_stats: {
          physical_attack: 8,
          spell_attack: 14,
          hp: 100,
          armor: 20,
          mana: 100,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          15: true,
          16: true,
        }
      },
      3: {
        name: '祭祀守卫',
        type: "fighting",
        image: "assets/dungeon/boss/7.png",
        equipments: {},
        basic_stats: {
          physical_attack: 15,
          spell_attack: 0,
          hp: 150,
          armor: 25,
          mana: 50,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          14: true,
          17: true,
        }
      },
    },
    team: ['3', '2', '1'],
    position: 'defend',
    reward: {
      11: 6,
      101: 2,
      102: 1,
    },
  },

  6: {
    name: '雨神的愤怒',
    intro: '羽蛇守护者倒下后，神殿深处传来一阵沉闷的雷声。你们沿着潮湿的石阶继续前进，发现前方的大厅已经被积水淹没，墙壁上刻画着一位手持雷斧的古老神祇。那是玛雅人所崇拜的雨神查克。祭坛中央，一名戴着青铜面具的祭司正跪地祈祷，周围的水雾逐渐汇聚成形。察觉到你们的到来后，他缓缓站起身，向你们举起了双手。',
    units: {
      1: {
        name: '雨神祭祀',
        type: "ranged",
        image: "assets/dungeon/boss/9.png",
        equipments: {},
        basic_stats: {
          physical_attack: 10,
          spell_attack: 26,
          hp: 280,
          armor: 30,
          mana: 180,
          military_order: 2,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv1_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          15: true,
          16: true,
        }
      },
      2: {
        name: '玛雅祭祀',
        type: "ranged",
        image: "assets/dungeon/boss/5.png",
        equipments: {},
        basic_stats: {
          physical_attack: 8,
          spell_attack: 16,
          hp: 130,
          armor: 20,
          mana: 120,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          15: true,
          16: true,
        }
      },
      3: {
        name: '祭祀守卫',
        type: "fighting",
        image: "assets/dungeon/boss/7.png",
        equipments: {},
        basic_stats: {
          physical_attack: 17,
          spell_attack: 0,
          hp: 180,
          armor: 30,
          mana: 50,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          14: true,
          17: true,
        }
      },
    },
    team: ['3', '2', '1', '2'],
    position: 'defend',
    reward: {
      11: 7,
      101: 2,
      102: 1,
    },
  },

  7: {
    name: '远古巨像',
    intro: '击败雨神祭祀后，你们终于找到了通往金庙密室的入口。石门缓缓开启，映入眼帘的是一座巨大的地下大厅，四周堆满了古代玛雅人留下的珍宝与祭祀器物。然而，大厅中央却矗立着一尊高达数十尺的巨像，它的身体由黑曜石与巨石拼接而成，胸口留有一个空置的圆形凹槽。就在你们踏入大厅的瞬间，地面开始剧烈震动，巨像缓缓举起了手中的石锤。',
    units: {
      1: {
        name: '石甲巨像',
        type: "fighting",
        image: "assets/dungeon/boss/10.png",
        equipments: {},
        basic_stats: {
          physical_attack: 32,
          spell_attack: 0,
          hp: 600,
          armor: 50,
          mana: 100,
          military_order: 1,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          14: true,
          15: true,
          17: true,
        }
      },
      2: {
        name: '石傀儡',
        type: "fighting",
        image: "assets/dungeon/boss/6.png",
        equipments: {},
        basic_stats: {
          physical_attack: 18,
          spell_attack: 0,
          hp: 220,
          armor: 30,
          mana: 50,
          military_order: 2,
        },
        special_ability: {
          magic_fire_lv1_1: true,
        },
        init_buff: {
          14: true,
          17: true,
        }
      },
      3: {
        name: '祭祀守卫',
        type: "fighting",
        image: "assets/dungeon/boss/7.png",
        equipments: {},
        basic_stats: {
          physical_attack: 17,
          spell_attack: 0,
          hp: 180,
          armor: 30,
          mana: 50,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          14: true,
          17: true,
        }
      },
    },
    team: ['3', '2', '1'],
    position: 'defend',
    reward: {
      11: 8,
      101: 2,
      102: 2,
    },
  },

  8: {
    name: '冥界契约',
    intro: '击败石甲巨像后，你们终于来到了金庙最深处。这里没有黄金与宝藏，只有一座被古老符文封锁的禁忌祭坛。祭坛周围散落着破碎的石碑，墙壁上记载着玛雅人曾经进行过的一场禁忌仪式。传说他们曾试图借助死亡之神阿赫·普契的力量，却最终将其封印在金庙深处。随着你们靠近祭坛，封印开始出现裂痕，一股黑色的雾气从石门后缓缓涌出。沉睡千年的冥界死神，终于苏醒了。',
    units: {
      1: {
        name: '冥契死神',
        type: "fighting",
        image: "assets/dungeon/boss/11.png",
        equipments: {},
        basic_stats: {
          physical_attack: 38,
          spell_attack: 30,
          hp: 750,
          armor: 45,
          mana: 200,
          military_order: 1,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv1_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          14: true,
          15: true,
          16: true,
          17: true,
        }
      },
      2: {
        name: '冥界守卫',
        type: "fighting",
        image: "assets/dungeon/boss/10.png",
        equipments: {},
        basic_stats: {
          physical_attack: 22,
          spell_attack: 8,
          hp: 280,
          armor: 35,
          mana: 80,
          military_order: 2,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          14: true,
          17: true,
        }
      },
      3: {
        name: '冥界祭司',
        type: "ranged",
        image: "assets/dungeon/boss/9.png",
        equipments: {},
        basic_stats: {
          physical_attack: 8,
          spell_attack: 24,
          hp: 200,
          armor: 25,
          mana: 150,
          military_order: 3,
        },
        special_ability: {
          magic_fire_lv1_1: true,
          magic_fire_lv3_1: true,
          magic_ice_lv2_1: true,
        },
        init_buff: {
          15: true,
          16: true,
        }
      },
    },
    team: ['2', '3', '1', '2'],
    position: 'defend',
    reward: {
      11: 10,
      101: 3,
      102: 2,
    },
  },
}