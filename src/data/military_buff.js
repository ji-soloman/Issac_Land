/**
 * MILITARY_BUFF — 战斗 buff/异常状态数据表。
 *
 * 每条记录：
 *   name — 显示名称（buff 图标悬浮浮窗的标题）
 *   des  — 效果文字描述（悬浮浮窗内容）
 *   trigger — 可选，声明这个 buff 在战斗流程各个时机要做的实际效果。
 *     BattleSystem 在对应时机会调用 _fireBuffTrigger(hookName, ctx)，
 *     按"行动顺序"扫描场上所有存活兵组身上的 buff，依次调用这里声明的函数——
 *     新增/修改一个 buff 的实际效果只需要编辑这个文件，不需要改动 BattleSystem 的主循环。
 *
 *     目前支持的时机（hookName）：
 *       onUseSkill(ctx, meta) — 某个兵组即将执行一个技能行动时触发。
 *         ctx:  { actor, actionKey, cost, converted }
 *           actor     — 本次行动的兵组（Player 实例）
 *           actionKey — 使用的技能 key
 *           cost      — 本次将要扣除的消耗（可直接整体替换为新对象来修改）
 *           converted — 置为 true 可以让 BattleSystem 把本次行动当普通攻击执行
 *         meta: { battle, holder, buffKey, rounds }
 *           holder — 这条 buff 记录所属的兵组（不一定是 ctx.actor，
 *                    是否要对本次事件生效由 trigger 函数自己判断）
 *       onRoundEnd(ctx, meta) — 每轮结束时触发（早于 buff 剩余轮次递减）。
 *         ctx:  { round }
 *         meta: 同上
 *       onBeforeDamage(ctx, meta) — 每次 Player.dealDamage 结算前触发，
 *         用于"让本次攻击不命中"的效果（例如未来的闪避），或者修改本次伤害数值
 *         的增伤/减伤类效果（例如凤隐——受到的魔法伤害-20%）。
 *         ctx:  { attacker, target, components, cancelled }
 *           attacker   — 本次造成伤害的一方（Player 实例）
 *           target     — 本次受到伤害的一方
 *           components — 本次的伤害拆分（未经护甲/免伤加成前的原始值）；
 *                        要修改伤害数值，直接整体重新赋值 ctx.components 为一份
 *                        新对象即可（和 onUseSkill 对 ctx.cost 的重新赋值是同一套
 *                        约定），dealDamage 会把 trigger 改过的值读回去实际生效。
 *           cancelled  — 置为 true 可以让这次攻击被判定为"未命中"，
 *                        dealDamage 会直接返回 { hit:false, total:0 }，不结算任何伤害
 *         meta: 同上
 *
 *         结算顺序：先结算攻击者自身的 buff，再结算目标（对方）的 buff，最后是场上其他兵组的 buff。
 *         多个增伤/减伤类 buff 之间是"乘算"叠加的：基础伤害*(1+n%)*(1+m%)*(1-x%)*(1-y%)...
 *         （n%/m% 是增伤类，如无双+20%、皇威+10%、引雷+25%；x%/y% 是减伤类，
 *         如凤隐受到魔法伤害-20%、麟佑受到物理伤害-20%、衰弱造成物理伤害-20%、
 *         溺水造成魔法伤害-20%）。_fireBuffTrigger 会按顺序把同一个 ctx 依次交给
 *         场上每个持有相关 buff 的 trigger，所以只要每个 trigger 都在"当前"
 *         ctx.components 的基础上再乘自己的系数（而不是基于某个提前缓存的值），
 *         多个 buff 自然就会按顺序连乘、等价于上面这个公式。
 *         另外每个 trigger 都不要自己取整（不要用 Math.round/Math.floor）——
 *         取整统一由 dealDamage 在广播完所有 buff 之后做唯一一次，如果每个
 *         trigger 都各自提前取整，多个 buff 叠加时会因为多次舍入误差而偏离
 *         真正的乘算结果。写法可以参考下面凤隐(15)的实现。
 *
 *         约定：增伤/减伤/魅惑这类效果只作用于"一方打另一方"的伤害——攻击者和目标是
 *         同一个兵组时（烧伤/中毒/衰弱/引雷的轮次结束失去生命、骸骨护盾的自损等）一律
 *         不生效，统一用下面的 isSelfDamage(ctx) 判断。
 *
 *       onBeforeApplyBuff(ctx, meta) — 某个兵组"即将进入"一个 buff/异常状态时触发
 *         （Player.applyBuff 真正写入之前，广播给场上所有 buff）。
 *         ctx:  { source, target, buffKey, rounds, cancelled }
 *           source    — 施加者（Player 实例）
 *           target    — 即将进入状态的兵组
 *           buffKey   — 即将进入的 buff key；赋值成别的 key = 把要进入的状态直接改成另一个
 *                       （不是取消后重新施加，不会再触发一次"即将进入"时机）。
 *                       一次施加只能被转换一次：第一次改 buffKey 后，之后的赋值都会被忽略
 *           converted — 只读，true 表示这次施加已经被转换过（不能再转换）
 *           rounds    — 即将施加的轮次；可修改（改成 <= 0 等同于取消）
 *           cancelled — 置为 true 取消这次施加（例如免疫）；被取消时不写战斗记录
 *         免疫类效果都写在这里：例如玄藏/振奋"免疫控制类"、无双/守护"免疫弱化类"，
 *         统一用下面的 immuneTypes(...) 生成。以后"即将进入X时转换成Y"也写在这个时机，例如：
 *           onBeforeApplyBuff(ctx, meta) {
 *             if (ctx.cancelled || ctx.converted || ctx.target !== meta.holder) return;
 *             if (String(ctx.buffKey) === '6') ctx.buffKey = 1; // 即将进入恐惧时，改为进入眩晕
 *           },
 *         trigger 里先判断 ctx.cancelled，已经被别的 buff 取消的就不要再处理。
 *
 *       onBeforeTurn(ctx, meta) — 某个兵组"即将进入自己的回合"时触发（广播给场上所有 buff）。
 *         ctx:  { actor, round, skipped, skipText, allowedSkills, restrictedBy }
 *           actor         — 即将行动的兵组
 *           skipped       — 置为 true 跳过本次回合
 *           skipText      — 跳过时写进战斗记录的文字
 *           allowedSkills — null = 不限制；Set = 本回合只能使用这些技能（其他技能和普通攻击置灰）。
 *                           多个状态同时限制时取交集；限制后没有一个负担得起的主动技能，也会跳过回合
 *           restrictedBy  — 造成限制的状态名称列表（战斗记录用）
 *         控制类状态（眩晕/疲惫/恐惧/冰冻）用下面的 skipTurnUnlessMarked() 生成：跳过回合，
 *         除非兵组身上有技能带了对应标记 usableUnder（见 military_skill.js，例如无敌无我）。
 *
 *       onApply(ctx, meta) — 这个 buff 被成功施加到持有者身上时触发（只对这一个 buff 调用，
 *         不广播给场上其他 buff；重复施加刷新时长也会再触发一次）。
 *         ctx:  { source, target }  source 是施加者，target 就是 meta.holder
 *         用于"进入时解除异常状态"这类效果（例如振奋、皇威）。
 *
 *       onBeforeDeath(ctx, meta) — 持有者生命归零、即将进入阵亡结算时触发（只扫描持有者
 *         自己身上的 buff）。
 *         ctx:  { target, prevented }
 *           prevented — 置为 true 可以阻止这次阵亡；trigger 需要自己把生命恢复到大于0
 *                       （用 holder.revive(holder, hp)），例如浴火。
 *
 *     trigger 函数里可以调用 meta.holder 上 Player 类提供的方法
 *     （dealDamage / applyBuff / removeBuff / revive / log 等）来实现具体效果。
 *
 *   type — buff 分类：control 控制类（持有时无法行动，见 skipTurnUnlessMarked）/
 *          weaken 弱化类 / strengthen 强化类 / special 特殊。免疫和解除判定都按 type 归类。
 */

import { MILITARY_SKILL } from './military_skill.js';

/** 这次伤害是不是兵组自己对自己造成的（轮次结束失去生命、自损等），增伤/减伤类效果不作用于这类伤害 */
function isSelfDamage(ctx) {
  return ctx.attacker === ctx.target;
}

/** 伤害拆分里每一种类型都乘以 factor（不取整，取整由 dealDamage 统一做） */
function scaleAll(components, factor) {
  const result = {};
  for (const [k, v] of Object.entries(components ?? {})) result[k] = (v ?? 0) * factor;
  return result;
}

/** 伤害拆分里某一种类型乘以 factor（不取整） */
function scaleType(components, type, factor) {
  const v = components?.[type] ?? 0;
  if (!(v > 0)) return components;
  return { ...components, [type]: v * factor };
}

/** 轮次结束时"失去最大生命1/8的生命"（向下取整、至少1点；pure 类型，直接扣生命不走护甲） */
function loseEighthHp(holder, buffName) {
  const maxHp = holder.maxHp ?? holder.stats?.hp ?? 0;
  const dmg = Math.max(1, Math.floor(maxHp / 8));
  holder.dealDamage(holder, { pure: dmg });
  holder.log?.(`${holder.displayName}受到【${buffName}】的影响，失去了${dmg}点生命`);
}

/**
 * 生成"免疫某些类型异常状态"的 onBeforeApplyBuff：持有者即将进入 types 里任一类型的 buff 时取消之
 * （不写战斗记录——正常进入会显示"陷入了【X】状态"，被免疫就什么都不显示）。
 * @param {string[]} types  - 例如 ['control']、['weaken']
 */
function immuneTypes(types) {
  return function onBeforeApplyBuff(ctx, meta) {
    if (ctx.cancelled || ctx.target !== meta.holder) return;
    if (!types.includes(MILITARY_BUFF[ctx.buffKey]?.type)) return;
    ctx.cancelled = true;
  };
}

/**
 * 某个技能是否带有"处于该状态时仍可使用"的标记：技能的 usableUnder 是一个数组，
 * 可以写 buff 的类型（如 'control'）或具体 buff key（如 1），命中任一即视为有标记。
 */
function skillUsableUnder(skillKey, buffKey) {
  const marks = MILITARY_SKILL[skillKey]?.usableUnder;
  if (!Array.isArray(marks)) return false;
  const type = MILITARY_BUFF[buffKey]?.type;
  return marks.some(m => m === type || String(m) === String(buffKey));
}

/**
 * 生成控制类状态的 onBeforeTurn："即将进入回合"时跳过持有者的回合；
 * 但如果持有者身上（主动 / 被动 / 标签等所有技能，即兵组的 ability）有技能带了对应标记
 * （usableUnder 包含这个状态的类型或 key），则不跳过，而是限制本回合只能使用这些带标记的技能。
 */
function skipTurnUnlessMarked() {
  return function onBeforeTurn(ctx, meta) {
    if (ctx.actor !== meta.holder || ctx.skipped) return;
    const actor = ctx.actor;
    const buffName = MILITARY_BUFF[meta.buffKey]?.name ?? meta.buffKey;
    const marked = Object.keys(actor.ability ?? {})
      .filter(k => actor.ability[k] && skillUsableUnder(k, meta.buffKey));
    const prev = ctx.allowedSkills;
    ctx.allowedSkills = new Set(prev ? marked.filter(k => prev.has(k)) : marked);
    ctx.restrictedBy.push(buffName);
    if (ctx.allowedSkills.size === 0) {
      ctx.skipped = true;
      ctx.skipText = `${actor.displayName}处于【${buffName}】状态，无法行动`;
    }
  };
}

/** 解除持有者身上所有指定 type 的 buff，返回解除掉的 buff 名称列表 */
function removeBuffsOfType(holder, types) {
  const removed = [];
  for (const k of Object.keys(holder.buffs ?? {})) {
    if (!((holder.buffs[k] ?? 0) > 0)) continue;
    if (!types.includes(MILITARY_BUFF[k]?.type)) continue;
    removed.push(MILITARY_BUFF[k].name);
    holder.removeBuff(holder, k);
  }
  return removed;
}

export const MILITARY_BUFF = {
  1: {
    name: '眩晕',
    des: '无法行动',
    type: 'control',
    trigger: {
      onBeforeTurn: skipTurnUnlessMarked(),
    },
  },

  2: {
    name: '诅咒',
    des: '使用技能消耗的魔力翻倍，且有40%概率被转换为普通攻击',
    type: 'weaken',
    trigger: {
      /**
       * 只在 buff 持有者自己使用技能时生效（不会影响别人使用技能）：
       *   1. 若本次技能有魔力消耗，翻倍；
       *   2. 40% 概率把本次行动转化为普通攻击。
       * 两个效果相互独立——即使被转化，翻倍后的魔力依然照常扣除。
       */
      onUseSkill(ctx, meta) {
        if (ctx.actor !== meta.holder) return; // 不是持有者本人在用技能，诅咒不生效

        if (ctx.cost?.mana != null) {
          ctx.cost = { ...ctx.cost, mana: ctx.cost.mana * 2 };
        }

        if (Math.random() < 0.4) {
          ctx.converted = true;
          meta.holder.log?.(`${meta.holder.displayName}受【诅咒】干扰，技能被转换为普通攻击！`);
        }
      },
    },
  },

  3: {
    name: '烧伤',
    des: '轮次结束时，失去最大生命1/8无视护甲的生命',
    type: 'weaken',
    trigger: {
      /**
       * 轮次结束时，对持有者造成"最大生命1/8"的伤害（向下取整，至少1点，
       * 避免最大生命较低时因为除法结果为0而完全不生效）。使用 pure 伤害类型，
       * 天然无视护甲，对应描述里的"无视护甲的生命"。
       */
      onRoundEnd(ctx, meta) {
        const holder = meta.holder;
        const maxHp = holder.maxHp ?? holder.stats?.hp ?? 0;
        const dmg = Math.max(1, Math.floor(maxHp / 8));
        holder.dealDamage(holder, { pure: dmg });
        holder.log?.(`${holder.displayName}受到【烧伤】的影响，失去了${dmg}点生命`);
      },
    },
  },

  4: {
    name: '中毒',
    des: '轮次结束时，失去最大生命1/8无视护甲的生命',
    type: 'weaken',
    trigger: {
      onRoundEnd(ctx, meta) {
        loseEighthHp(meta.holder, '中毒');
      },
    },
  },

  5: {
    name: '疲惫',
    des: '无法行动',
    type: 'control',
    trigger: {
      onBeforeTurn: skipTurnUnlessMarked(),
    },
  },

  6: {
    name: '恐惧',
    des: '无法行动',
    type: 'control',
    trigger: {
      onBeforeTurn: skipTurnUnlessMarked(),
    },
  },

  7: {
    name: '魅惑',
    des: '无法对敌方造成伤害',
    type: 'weaken',
    trigger: {
      /** 持有者对敌方（不同阵营）造成的伤害一律无效（判定为未命中）；对自己/友方的不受影响 */
      onBeforeDamage(ctx, meta) {
        if (ctx.attacker !== meta.holder || isSelfDamage(ctx)) return;
        if (ctx.target?.isAttackerSide === meta.holder.isAttackerSide) return;
        if (ctx.cancelled) return;
        ctx.cancelled = true;
        meta.holder.log?.(`${meta.holder.displayName}处于【魅惑】状态，无法对${ctx.target?.displayName ?? '敌方'}造成伤害`);
      },
    },
  },

  8: {
    name: '冰冻',
    des: '无法行动',
    type: 'control',
    trigger: {
      onBeforeTurn: skipTurnUnlessMarked(),
    },
  },

  9: {
    name: '衰弱',
    des: '造成的物理伤害减少20%；轮次结束时，失去最大生命1/8的生命',
    type: 'weaken',
    trigger: {
      onBeforeDamage(ctx, meta) {
        if (ctx.attacker !== meta.holder || isSelfDamage(ctx)) return;
        ctx.components = scaleType(ctx.components, 'physical', 0.8);
      },
      onRoundEnd(ctx, meta) {
        loseEighthHp(meta.holder, '衰弱');
      },
    },
  },

  10: {
    name: '溺水',
    des: '造成的魔法伤害减少20%',
    type: 'weaken',
    trigger: {
      onBeforeDamage(ctx, meta) {
        if (ctx.attacker !== meta.holder || isSelfDamage(ctx)) return;
        ctx.components = scaleType(ctx.components, 'magic', 0.8);
      },
    },
  },

  11: {
    name: '振奋',
    des: '进入时解除自身全部弱化类异常状态；免疫控制类异常状态',
    type: 'strengthen',
    trigger: {
      onBeforeApplyBuff: immuneTypes(['control']),
      onApply(ctx, meta) {
        const removed = removeBuffsOfType(meta.holder, ['weaken']);
        if (removed.length) meta.holder.log?.(`${meta.holder.displayName}进入【振奋】，解除了【${removed.join('】【')}】`);
      },
    },
  },

  12: {
    name: '无双',
    des: '免疫弱化类异常状态；造成的伤害提升20%',
    type: 'strengthen',
    trigger: {
      onBeforeApplyBuff: immuneTypes(['weaken']),
      onBeforeDamage(ctx, meta) {
        if (ctx.attacker !== meta.holder || isSelfDamage(ctx)) return;
        ctx.components = scaleAll(ctx.components, 1.2);
      },
    },
  },

  13: {
    name: '皇威',
    des: '进入时解除自身全部弱化类和控制类异常状态；造成的伤害提升10%；受到的伤害减少10%',
    type: 'strengthen',
    trigger: {
      onApply(ctx, meta) {
        const removed = removeBuffsOfType(meta.holder, ['weaken', 'control']);
        if (removed.length) meta.holder.log?.(`${meta.holder.displayName}进入【皇威】，解除了【${removed.join('】【')}】`);
      },
      onBeforeDamage(ctx, meta) {
        if (isSelfDamage(ctx)) return;
        if (ctx.attacker === meta.holder) ctx.components = scaleAll(ctx.components, 1.1);
        else if (ctx.target === meta.holder) ctx.components = scaleAll(ctx.components, 0.9);
      },
    },
  },

  14: {
    name: '麟佑',
    des: '受到的物理伤害减少20%',
    type: 'strengthen',
    trigger: {
      onBeforeDamage(ctx, meta) {
        if (ctx.target !== meta.holder || isSelfDamage(ctx)) return;
        ctx.components = scaleType(ctx.components, 'physical', 0.8);
      },
    },
  },

  15: {
    name: '凤隐',
    des: '受到的魔法伤害减少20%',
    type: 'strengthen',
    trigger: {
      /**
       * 在伤害真正结算前介入：只对"自己承受伤害"的一方生效（本buff的持有者必须
       * 是这次受伤的目标 ctx.target，而不是造成伤害的一方——同一个兵组身上
       * 如果同时也在攻击别人，不会影响自己造成的伤害），把本次伤害拆分里的
       * magic（魔法伤害）再乘0.8，physical/pure 等其他类型不受影响。
       * 见 battleSystem.js 的 Player.dealDamage：这里对 ctx.components 的重新
       * 赋值会被读回去实际生效，和 onUseSkill 对 ctx.cost 的重新赋值是同一套约定。
       *
       * 注意：这里故意不取整（不用 Math.round/Math.floor）——多个增伤/减伤类
       * buff 之间是"乘算"叠加的（基础伤害*(1+n%)*(1+m%)*(1-x%)*(1-y%)...，
       * 例如以后麟佑/无双/皇威/引雷/衰弱/溺水等buff实装后会和凤隐同时生效），
       * 每个 buff 的 trigger 只管在当前值基础上再乘自己的系数，取整统一交给
       * dealDamage 在广播完所有 buff 之后做唯一一次——如果每个 buff 都各自提前
       * 取整，多个 buff 叠加时会因为多次舍入误差而偏离真正的乘算结果。
       */
      onBeforeDamage(ctx, meta) {
        if (ctx.target !== meta.holder) return; // 不是自己在承受这次伤害，凤隐不生效
        if (isSelfDamage(ctx)) return;          // 自己对自己的伤害（自损等）不减免
        const magic = ctx.components?.magic ?? 0;
        if (!(magic > 0)) return;
        ctx.components = { ...ctx.components, magic: magic * 0.8 };
      },
    },
  },

  16: {
    name: '玄藏',
    des: '免疫控制类异常状态',
    type: 'strengthen',
    trigger: {
      onBeforeApplyBuff: immuneTypes(['control']),
    },
  },

  17: {
    name: '守护',
    des: '免疫弱化类异常状态',
    type: 'strengthen',
    trigger: {
      onBeforeApplyBuff: immuneTypes(['weaken']),
    },
  },

  18: {
    name: '引雷',
    des: '造成的伤害提升25%；轮次结束时，失去最大生命1/8的生命',
    type: 'special',
    trigger: {
      onBeforeDamage(ctx, meta) {
        if (ctx.attacker !== meta.holder || isSelfDamage(ctx)) return;
        ctx.components = scaleAll(ctx.components, 1.25);
      },
      onRoundEnd(ctx, meta) {
        loseEighthHp(meta.holder, '引雷');
      },
    },
  },

  19: {
    name: '浴火',
    des: '自身阵亡时，恢复全部体力并解除该状态，解除全部弱化类异常，然后进入【守护】和【疲惫】状态',
    type: 'special',
    // 描述里没有写【守护】【疲惫】的持续轮次，暂定各 2 轮，改这里即可
    rebirthRounds: 2,
    trigger: {
      onBeforeDeath(ctx, meta) {
        const holder = meta.holder;
        ctx.prevented = true;
        holder.revive(holder);                       // 恢复全部体力
        holder.removeBuff(holder, 19);               // 解除浴火
        removeBuffsOfType(holder, ['weaken']);       // 解除全部弱化类异常
        holder.log?.(`${holder.displayName}【浴火】重生，恢复了全部体力`);
        // 【守护】【疲惫】是由浴火"转换"来的，不算进入新状态：不能被免疫（例如玄藏挡不住疲惫），
        // 但之后仍然可以被其他解控 / 解除手段移除（见 battleSystem.js Player.applyBuff 的 opts.convert）
        const rounds = MILITARY_BUFF[19].rebirthRounds;
        holder.applyBuff(holder, 17, rounds, { convert: true });  // 守护
        holder.applyBuff(holder, 5, rounds, { convert: true });   // 疲惫
      },
    },
  },
  20: {
    name: '嘲讽',
    des: '敌方目标攻击时，优先选择自己为目标',
    type: 'special',
  },
};