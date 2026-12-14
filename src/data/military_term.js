export const MILITARY_TERM = {
  physical_attack: {
    des: '造成物理伤害的能力值',
  },
  spell_attack: {
    des: '造成魔法伤害的能力值',
  },
  hp: {
    des: '基础的生存判定数值',
  },
  armor: {
    des: '可以抵消部分伤害，优先于生命数值判定'
  },
  physical_defense: {
    des: '减少受到的物理伤害'
  },
  magic_defense: {
    des: '减少受到的魔法伤害'
  },
  trinity_attack: {
    des: '光暗类伤害，对没有护甲的目标造成的伤害减半'
  },
  trinity_resist: {
    des: '对三元攻击的抗性'
  },
  element_attack: {
    des: '自然属性类伤害，对有护甲的目标造成的伤害减半'
  },
  element_resist: {
    des: '对元素攻击的抗性'
  },
  acid_attack: {
    des: '酸毒类伤害，造成伤害后额外对目标造成10%的真实伤害'
  },
  acid_resist: {
    des: '对酸毒攻击的抗性'
  },
  dam_trinity: {
    name: '三元伤害',
    des: '先减去目标的三元抗性，对没有护甲的目标造成的伤害减半'
  },
  dam_element: {
    name: '元素伤害',
    des: '先减去目标的元素抗性，对有护甲的目标造成的伤害减半'
  },
  dam_acid: {
    name: '酸毒伤害',
    des: '先减去目标的酸毒抗性，造成伤害后额外对目标造成10%的真实伤害'
  },
  armor_1: {
    name: '寒冰护甲',
    des: '只抵挡元素伤害的护盾，受到元素伤害时先抵消，抵消多少就消耗多少'
  },
  mana: {
    des: '消耗以使用大部分技能'
  },
  military_order: {
    des: '出手顺序，顺位越低出手优先级越高'
  },
  dam_1: {
    name: '物理伤害',
    des: '使用物理攻击造成的伤害'
  },
  dam_2: {
    name: '魔法伤害',
    des: '使用魔法攻击造成的伤害'
  },
  dam_3: {
    name: '溅射伤害',
    des: '对贴近目标且与目标相同阵营的其他目标造成伤害'
  },
  dam_4: {
    name: '折返伤害',
    des: '对目标造成2次伤害，每次伤害单独结算'
  },
  summon_1: {
    name: '骷髅',
    des: '特殊的召唤物'
  },
}