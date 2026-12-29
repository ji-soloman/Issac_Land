// ── 技能公共工具 ─────────────────────────────────────────────
// "攻击"= 一次攻击的伤害：物理攻击 + 魔法攻击 + 三元攻击 + 元素攻击 + 酸毒攻击，五种同时造成，
// 和普通攻击完全一致（battleSystem 的 Player.attackComponents）。返回的是新对象，技能可以在上面再加额外伤害
function attackDmg(player) {
  if (typeof player?.attackComponents === 'function') return player.attackComponents();
  return {
    physical: Math.round(player?.stats?.physical_attack ?? 0),
    magic: Math.round(player?.stats?.spell_attack ?? 0),
    trinity: Math.round(player?.stats?.trinity_attack ?? 0),
    element: Math.round(player?.stats?.element_attack ?? 0),
    acid: Math.round(player?.stats?.acid_attack ?? 0),
  };
}
// "武器等级""防具等级"：读取 equipments.weapon / equipments.armor 的等级，
// 没有装备（或装备没有等级）时默认为 1，不用兵组自身等级替代
function weaponLevel(player) {
  return player.equipments?.weapon?.level ?? 1;
}
function armorLevel(player) {
  return player.equipments?.armor?.level ?? 1;
}
// 目标"身后的1个目标"：站位队列里紧挨在后面的那一个（已阵亡则没有，不往后顺延，
// 规则同 getNearbyTroops）
function behindOf(target) {
  const lineup = target?.owner?.troops ?? [];
  const idx = lineup.indexOf(target);
  const t = idx === -1 ? null : lineup[idx + 1];
  return t && t.isAlive?.() ? t : null;
}
// 目标身后的至多 n 个存活目标（站位队列里依次往后数，跳过已阵亡的）
function behindN(target, n) {
  const lineup = target?.owner?.troops ?? [];
  const idx = lineup.indexOf(target);
  if (idx === -1) return [];
  return lineup.slice(idx + 1).filter(t => t?.isAlive?.()).slice(0, n);
}
// 伤害拆分每一项乘以 factor 后四舍五入
function scaleDmg(dmg, factor) {
  const out = {};
  for (const [k, v] of Object.entries(dmg ?? {})) out[k] = Math.round((v ?? 0) * factor);
  return out;
}
// ── AI 动态收益（effect 函数）用的小工具 ──
// 当前体力比例（0~1）
function hpRatio(t) {
  const max = t?.maxHp ?? t?.stats?.hp ?? 0;
  return max > 0 ? Math.max(0, (t.currentHp ?? 0) / max) : 0;
}
// 一次攻击的总伤害（不算对方防御，粗略估算用）
function attackTotal(player) {
  return Object.values(attackDmg(player)).reduce((sum, v) => sum + (v || 0), 0);
}
// 估计 dmg 点伤害能不能打死目标（体力 + 护甲 都要打穿，不算防御和增减伤）
function canKill(target, dmg) {
  return (target?.currentHp ?? 0) + (target?.currentArmor ?? 0) <= dmg;
}
// 【飞檐溅雪】用：对这个目标施放的收益。满收益 10，其中【恐惧】(6) 占 70%、【衰弱】(9) 占 30%，
// 目标已经有的那种状态不再算收益；两种都已经有 → 0.2（比普通攻击的 1 还低，基本不会用）
function iceLv4Value(t) {
  const fear = t?.hasBuff?.(6), weak = t?.hasBuff?.(9);
  if (fear && weak) return 0.2;
  return 10 * ((fear ? 0 : 0.7) + (weak ? 0 : 0.3));
}
// 从数组里随机取一个
function pickRandom(list) {
  return list.length > 0 ? list[Math.floor(Math.random() * list.length)] : null;
}
// 敌方存活兵组按站位从前到后排列（多路时同一站位下标的放在一起，路的顺序不变）
function enemiesByStation(player) {
  return player.getEnemies()
    .map((t, i) => ({ t, i, idx: t.owner?.troops?.indexOf(t) ?? 0 }))
    .sort((a, b) => a.idx - b.idx || a.i - b.i)
    .map(e => e.t);
}

/**
 * 技能字段 effect —— AI 选择行动用的收益值，AI 每回合在负担得起、有目标的行动里选 effect 最高的
 * （普通攻击固定是 1）。两种写法：
 *   effect: 9,                                  // 固定收益
 *   effect(player, ctx) { return ...; },        // 按场上情况动态计算，返回数字
 * ctx = { candidates, enemies, allies, battle, round }（见 battleSystem.js 的 _resolveSkillEffect）
 * 例：敌人越多收益越高
 *   effect(player, { enemies }) { return 4 + enemies.length * 2; },
 */
export const MILITARY_SKILL = {
  explore_terrain: {
    name: '探索地区',
    type: 'tag',
    des: '可以探索主城附近的未知区域'
  },
  explore_resource: {
    name: '探索物资',
    type: 'tag',
    des: '可以向民众征集资源，或在领地区域内探索',
  },
  migration: {
    name: '开拓',
    type: 'tag',
    des: '移民星舟可以从任意主城出发，向着未知的区域探索...',
  },
  taunt: {
    name: '嘲讽',
    type: 'passive',
    des: '目标存活时，其他目标的攻击只能以自身为目标',
    level: 1,
    term: {
      buff: [20],
    },
    /**
     * 嘲讽没有主动技能效果（skill 函数），实际效果完全通过 trigger 声明的两个
     * "登场"钩子触发（见 battleSystem.js 的 _fireSkillHook 说明），二者互斥，
     * 同一个兵组不会在同一次登场里被触发两次：
     *   1. onGameStart —— 游戏开始时：只对战斗开始时就已经在场上的初始兵组生效，
     *      所有初始兵组按站位顺序依次触发一次；
     *   2. onEnterBattlefield —— 自身登场时：只对战斗中途才登场的兵组生效
     *      （例如被召唤，或者未来任何让这个兵组"重新登场"的效果），在登场的
     *      那一刻单独触发一次。游戏开始时就在场上的初始兵组不会触发这个节点；
     *      但如果之后这个兵组因为某种效果被"再次登场"，则确实会再触发一次。
     * 两者效果相同：为自身施加永久的【嘲讽】buff（buff key = 20，见 military_buff.js）。
     * 永久buff的剩余轮次用 Infinity 表示，不会随轮次递减/消失，buff图标上也不会
     * 显示剩余轮次数字（见 battleSystem.js 的 _updateBuffIcons）。嘲讽的实际拦截
     * 效果（"其他目标的普通攻击/单目标技能优先以自己为目标"）由 BattleSystem 里
     * 判断 t.hasBuff(20) 的地方统一处理，这里只负责施加这个buff。
     */
    trigger: {
      onGameStart(player) {
        player.applyBuff(player, 20, Infinity);
      },
      onEnterBattlefield(player) {
        player.applyBuff(player, 20, Infinity);
      },
    },
  },
  pitch: {
    name: '投掷',
    type: 'initiative',
    des: '对目标进行投掷攻击，可以穿越顺位',
    level: 1,
    pitch: true, // 投掷类攻击，可以无视部分前方屏障,
    cost: { mana: 1 },
    effect: 5, // AI 会在负担得起的行动里优先选 effect 最高的，普攻默认 effect=1
    damage_base: {
      physical_attack: 3, // 算法是士兵数值乘以这里的基数，然后所有基数加起来就是总伤害
    },
    /**
     * AI 使用这个技能时的目标选择逻辑：优先打血量最低的目标（而不是默认的随机策略）。
     * 参数：player(使用技能的AI自己)、candidates(已经过targeting筛选的候选)、min、max。
     * 返回一个 Player 数组即为 AI 选中的目标；不写这个函数则 AI 走默认的"随机选到 max 个"策略。
     */
    aiSelectTargets(player, candidates, min, max) {
      const sorted = [...candidates].sort((a, b) => (a.currentHp ?? 0) - (b.currentHp ?? 0));
      return sorted.slice(0, max);
    },
    /**
     * 技能判定流程写在这里：接收 player（自己，Player 实例）和 targets（目标数组），
     * 用 player 封装好的方法执行"造成伤害"，返回值用于战斗记录展示。
     */
    skill(player, targets) {
      const target = targets[0];
      const components = {
        physical: Math.round((player.stats?.physical_attack ?? 0) * 3),
        magic: 0,
      };
      player.dealDamage(target, components, { attack: true });
      return components;
    },
  },
  sailing_lv1: {
    name: '航行',
    type: 'tag',
    sailing: true,
    des: '可以在水中使用'
  },
  convey_lv1: {
    name: '基础运载',
    type: 'tag',
    convey: true,
    des: '可以运载其他单位，战斗时继承防御属性和护甲且优先被消耗'
  },
  Inquisition_dark: {
    name: '宗教审判',
    level: 3,
    des: '瞬移到目标身后，对目标进行一次无视护甲的攻击，额外造成4×魔法攻击的魔法伤害并对目标施加4轮【诅咒】，对目标周围至多4个其他角色造成2×魔法攻击的溅射伤害。',
    cost: { mana: 4 },
    effect: 12, // 复合技能（无视护甲+溅射），收益比普通技能更高
    term: {
      buff: [2],
      dam_3: true, // 溅射伤害（之前误写成了 dam_4 折返伤害）
    },
    /**
     * "选择任意目标 + 无视护甲 + 按站位溅射相邻单位 + 施加诅咒"的复合技能。
     * - "瞬移到目标身后"：表现为可以选择任意存活敌方作为目标（不受站位限制），
     *   施法者自己的站位不变
     * - 目标不受限制，可选任意存活敌方（不像普通攻击限定顺位最大者）
     * - 对主目标：“一次无视护甲的攻击”= 一次完整的普通攻击伤害（物理攻击+魔法攻击），
     *   “额外造成4×魔法攻击的魔法伤害”= 在这次攻击基础上再叠加的部分（不是取代基础伤害）
     * - 诅咒：对主目标施加 4 轮【诅咒】状态（MILITARY_BUFF key = 2，与 military_buff.js
     *   保持一致；效果本身——技能消耗魔力翻倍、40%概率被转为普攻——由 BattleSystem
     *   在目标后续使用技能时结算，这里只负责施加/刷新 buff）
     * - 溅射：目标所属队伍站位队列中，前后相邻的兵组（各最多2个，越过边界即停），
     *   造成 2×魔法攻击 的溅射伤害；具体规则见 player.getNearbyTroops() 的说明
     */
    skill(player, targets) {
      const target = targets[0];
      const physAtk = player.stats?.physical_attack ?? 0;
      const magicAtk = player.stats?.spell_attack ?? 0;

      // 主目标：一次攻击（物理 + 魔法 + 三元 + 元素 + 酸毒，等同普通攻击）+ 额外 4×魔法攻击的魔法伤害，
      // 作为同一击结算、无视护甲（三元 / 元素 / 酸毒属于进阶伤害，仍然要先扣护甲）
      const mainDmg = attackDmg(player);
      mainDmg.magic += Math.round(magicAtk * 4);
      const mainResult = player.dealDamage(target, mainDmg, { ignoreArmor: true, attack: true });

      // 必须先成功命中第一目标，才会触发后续的诅咒和溅射——如果因为任何原因
      // （例如未来出现的闪避、无效攻击等效果）导致这次攻击未命中，后续效果全部中断。
      if (!mainResult.hit) {
        player.log(`${player.displayName}对${target.displayName}的攻击未能命中，宗教审判的后续效果未能触发`);
        return mainDmg;
      }

      // 对主目标施加4轮【诅咒】（buff key = 2，见 data/military_buff.js）
      player.applyBuff(target, 2, 4);

      // 溅射：目标站位队列中前后相邻的兵组（各最多2个，越界即停）
      const splashDmg = { physical: 0, magic: Math.round(magicAtk * 2) };
      player.getNearbyTroops(target, 2)
        .forEach(t => player.dealDamage(t, splashDmg));

      return mainDmg; // 战斗记录展示主目标受到的伤害
    },
  },
  archery: {
    name: '天狼雕弓',
    level: 2,
    des: '攻击任意1名目标且结算时物理攻击额外+5，若其处于嘲讽状态则额外造成总伤害10%溅射的魔法伤害。',
    cost: { mana: 2 },
    // 能打到任意目标（没有 targeting：任意存活敌方、单目标，受嘲讽约束——有嘲讽单位时只能选嘲讽单位，正好触发溅射）
    effect: (player) => (player.getEnemies().some(t => t.hasBuff?.(20)) ? 3 : 2),
    term: {
      buff: [20],
      dam_3: true,
    },
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const taunting = !!target.hasBuff?.(20); // 先记下攻击时目标是否处于【嘲讽】（buff key = 20）
      const dmg = attackDmg(player);           // 一次攻击（含三元 / 元素 / 酸毒）
      dmg.physical += 5;                       // 结算时物理攻击额外 +5
      const result = player.dealDamage(target, dmg, { attack: true });
      if (result.hit && taunting) {
        // 溅射：目标前后相邻的各 1 个（描述没写数量，按默认 1），魔法伤害 = 这次总伤害的 10%
        const splash = Math.round(result.total * 0.1);
        if (splash > 0) player.getNearbyTroops(target, 1).forEach(t => player.dealDamage(t, { magic: splash }));
      }
      return dmg;
    },
  },
  sword_judge: {
    name: '圣剑裁决',
    level: 2,
    des: '攻击1名站位前3的目标，结算时物理攻击额外+5且无法造成魔法伤害；若自身当前的护甲不大于最大体力的一半，则造成伤害的10%为自身增加等额护甲。',
    cost: { mana: 2 },
    // 自身护甲偏低时还能回护甲，收益更高
    effect: (player) => ((player.currentArmor ?? 0) <= (player.maxHp ?? player.stats?.hp ?? 0) / 2 ? 3 : 2),
    targeting: {
      // 站位前 3：目标在自己队伍站位队列里（只数存活的）排在前 3 名
      filter: (player, candidate) => {
        const alive = (candidate.owner?.troops ?? []).filter(t => t.isAlive?.());
        const idx = alive.indexOf(candidate);
        return idx !== -1 && idx < 3;
      },
      count: 1,
    },
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      dmg.physical += 5; // 结算时物理攻击额外 +5
      dmg.magic = 0;     // 无法造成魔法伤害
      // 判定"自身当前护甲不大于最大体力的一半"用出手时的护甲
      const lowArmor = (player.currentArmor ?? 0) <= (player.maxHp ?? player.stats?.hp ?? 0) / 2;
      const result = player.dealDamage(target, dmg, { attack: true });
      if (result.hit && lowArmor) {
        const gain = Math.round(result.total * 0.1);
        if (gain > 0) player.grantArmor(player, gain);
      }
      return dmg;
    },
  },
  hunyuan_power: {
    name: '阴阳双箭',
    type: 'passive',
    level: 2,
    des: '自身物理攻击大于魔法攻击时，三元攻击+2；自身魔法攻击大于物理攻击时，元素攻击+2。',
    /**
     * 属性加成（battleSystem.js Player.getStat 会汇总所有技能的 statBonus）：
     * 比较的是兵组自身的物理攻击 / 魔法攻击（stats 里的数值），两者相等时都不加。
     * 战斗中每次取属性时实时判断，物理 / 魔法攻击变化后加成也会跟着变。
     */
    statBonus(player, key) {
      const phys = Number(player.stats?.physical_attack) || 0;
      const magic = Number(player.stats?.spell_attack) || 0;
      if (key === 'trinity_attack' && phys > magic) return 2;
      if (key === 'element_attack' && magic > phys) return 2;
      return 0;
    },
  },
  fearless: {
    name: '无畏',
    type: 'passive',
    level: 2,
    des: '本场战斗体力首次低于50%时，进入2轮【皇威】状态。',
    term: {
      buff: [13],
    },
    // 每次扣体力后（battleSystem.js _applyDamage 的 onAfterHpLoss 钩子）检查；
    // 每场战斗只触发一次：用兵组实例上的 _fearlessUsed 标记（兵组实例每场战斗新建，自然按场重置）
    trigger: {
      onAfterHpLoss(player) {
        if (player._fearlessUsed) return;
        const maxHp = player.maxHp ?? player.stats?.hp ?? 0;
        if (!(maxHp > 0) || (player.currentHp ?? 0) >= maxHp * 0.5) return;
        player._fearlessUsed = true;
        player.log(`${player.displayName}的【无畏】发动`);
        player.applyBuff(player, 13, 2); // 皇威（buff key = 13）
      },
    },
  },
  spear_thrust: {
    name: '长枪突刺',
    level: 2,
    des: '攻击对方站位第3的目标（若对方人数少于3则改为攻击最后1名目标），并对路径上穿过的目标造成此次伤害中物理伤害1/2的物理伤害（以此法额外造成的物理伤害不大于自身物理攻击的2倍）。',
    cost: { mana: 2 },
    // 路径上能穿过的目标越多越划算（最多穿过 2 个）
    effect: (player) => {
      const alive = (player.getFrontmostEnemies()[0]?.owner?.troops ?? []).filter(t => t.isAlive?.());
      return 2 + Math.min(2, Math.max(0, alive.length - 1)) * 0.5;
    },
    // 目标由站位决定，自动执行，不需要选择
    targeting: {
      auto: true,
    },
    skill(player) {
      // 对方站位：取敌方最前面一路的站位队列（多路并列时固定取第一路，同秘术·回旋），只数存活的
      const front = player.getFrontmostEnemies()[0];
      const alive = (front?.owner?.troops ?? []).filter(t => t.isAlive?.());
      if (alive.length === 0) return { physical: 0, magic: 0 };
      const target = alive[Math.min(2, alive.length - 1)]; // 第 3 个；不足 3 个打最后 1 个
      const path = alive.slice(0, alive.indexOf(target));  // 路径上穿过的目标（目标前面的）

      const dmg = attackDmg(player); // 一次攻击（含三元 / 元素 / 酸毒）
      const result = player.dealDamage(target, dmg, { attack: true });
      if (result.hit && path.length > 0) {
        // 穿透：这次实际造成的物理伤害的 1/2，且不超过自身物理攻击的 2 倍
        const cap = Math.round((player.stats?.physical_attack ?? 0) * 2);
        const pierce = Math.min(cap, Math.round((result.components?.physical ?? 0) / 2));
        if (pierce > 0) path.forEach(t => player.dealDamage(t, { physical: pierce }));
      }
      return dmg;
    },
  },
  Ninjutsu: {
    name: '秘术·回旋',
    level: 4,
    des: '向前方投掷回旋镖并收回，回旋镖至多穿过3名敌方目标，对路径上的目标造成20点折返的物理伤害，并对终点的目标造成30点物理伤害，同时造成12点溅射的魔法伤害。',
    cost: { mana: 4 },
    effect: 15, // 去程+回程+终点+溅射，总伤害量很高
    term: {
      buff: [1],
      dam_3: true,
      dam_4: true,
    },
    /**
     * targeting.auto = true："从对方最前面的目标开始"是技能自动判定的，
     * 不需要玩家/AI 手动选择——BattleSystem 看到这个标记会直接执行技能，
     * 完全跳过候选计算和选择 UI。起点由 skill() 内部自己找。
     */
    targeting: {
      auto: true,
    },
    /**
     * 秘术·回旋完整流程：
     * 1. 起点：敌方每一路站位最靠前的存活兵组（如有多路并列，固定取第一路），不需要外部指定。
     * 2. 从起点出发，沿其所属队伍的站位队列往后（数组下标递增方向）最多找到3个目标：
     *    target1(起点)、target2、target3(终点)；队列里剩余目标不足3个时，
     *    链条以实际能找到的数量为准，链条最后一个自动视为"终点"。
     * 3. 去程：链条中除终点外的目标（target1、target2）各受到 20 点物理伤害。
     * 4. 终点：链条最后一个目标受到 30 点物理伤害。
     * 5. 溅射：以终点为中心，前后各1个相邻兵组（getNearbyTroops(终点, 1)）各受到 12 点魔法伤害。
     * 6. 回程（折返）：去程打过的目标（target1、target2）按原顺序倒序再次各受到 20 点物理伤害。
     */
    skill(player, targets) {
      // 起点：敌方每一路站位最靠前的存活兵组，自动判定，不依赖外部传入的 targets
      const fronts = player.getFrontmostEnemies();
      if (fronts.length === 0) return { physical: 0, magic: 0 };
      const start = fronts[0]; // 若有多路并列，固定取第一路

      const lineup = start?.owner?.troops;
      if (!lineup) return { physical: 0, magic: 0 };

      const startIdx = lineup.indexOf(start);
      if (startIdx === -1) return { physical: 0, magic: 0 };

      // 沿站位队列往后找，最多3个（起点+后面2个），越界（没有更多兵组）就到此为止，
      // 不足3个时链条最后一个自动视为"终点"
      const chain = [];
      for (let i = 0; i < 3; i++) {
        const t = lineup[startIdx + i];
        if (!t) break;
        chain.push(t);
      }
      if (chain.length === 0) return { physical: 0, magic: 0 };

      const pathTargets = chain.slice(0, -1);       // 去/回程都要打的目标（链条中除终点外）
      const endTarget = chain[chain.length - 1]; // 终点（链条最后一个；链长为1时终点就是起点本身）

      player.log(`${player.displayName}向${start.displayName}投掷回旋镖，穿过${chain.length}名目标`);

      // 去程：路径上的目标各 20 点物理伤害
      pathTargets.forEach(t => player.dealDamage(t, { physical: 20, magic: 0 }));

      // 终点：30 点物理伤害
      const endDmg = { physical: 30, magic: 0 };
      const endResult = player.dealDamage(endTarget, endDmg);

      // 溅射：终点前后各1个相邻兵组，12点魔法伤害
      player.getNearbyTroops(endTarget, 1)
        .forEach(t => player.dealDamage(t, { physical: 0, magic: 12 }));
      // 回程（折返）：路径上的目标按原顺序倒序再次各受到 20 点物理伤害
      [...pathTargets].reverse().forEach(t => player.dealDamage(t, { physical: 20, magic: 0 }));

      player.log(`回旋镖收回，终点${endTarget.displayName}共受到${endResult.total}点直接伤害`);

      return endDmg;
    },
  },
  magic_fire_lv1_1: {
    name: '召唤火鸦',
    type: 'initiative',
    des: '对目标造成2×魔法攻击的魔法伤害，同时造成魔法攻击一半的溅射伤害。',
    level: 1,
    cost: { mana: 1 },
    effect: 5, // 之前漏填这个字段，AI选行动时effect缺省会当0处理、比普攻的1还低，导致AI永远不会选这个技能，一直普攻
    term: {
      dam_3: true,
    },
    /**
     * 未声明 targeting：沿用默认规则——任意存活敌方，单目标。
     * 主目标：2×魔法攻击的魔法伤害；溅射：技能描述里没有写明具体数量
     * （只说"同时造成...溅射伤害"），按约定使用 getNearbyTroops 的默认值——
     * 只波及目标站位队列中紧邻的前1个和后1个（各最多1个，越界或紧邻的
     * 那个已阵亡则该侧不命中，不会找更远的替补），各受到 0.5×魔法攻击的
     * 魔法伤害。只有像宗教审判那样明确写出"至多4个其他角色"的技能，
     * 才需要显式传更大的 maxEachSide。
     */
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const magicAtk = player.stats?.spell_attack ?? 0;

      const mainDmg = { physical: 0, magic: Math.round(magicAtk * 2) };
      player.dealDamage(target, mainDmg);

      const splashDmg = { physical: 0, magic: Math.round(magicAtk / 2) };
      player.getNearbyTroops(target)
        .forEach(t => player.dealDamage(t, splashDmg));

      return mainDmg;
    },
  },
  magic_fire_lv2_1: {
    name: '火墙术',
    type: 'initiative',
    des: '对己方站位最靠前的目标使用，令目标增加1×自身魔法攻击的护甲。',
    level: 2,
    cost: { mana: 1 },
    effect: 4, // 同为护甲类技能，和寒冰盾(magic_ice_lv1_1)同一档；之前漏填会导致AI永远选不到这个技能
    // 目标固定为"己方站位最靠前的存活单位"，不需要玩家/AI 手动选择，
    // 技能函数内部自己从施法者所在的站位队列（player.owner.troops）里找
    targeting: {
      auto: true,
    },
    skill(player) {
      const lineup = player.owner?.troops ?? [];
      const target = lineup.find(t => t.isAlive?.());
      if (!target) return { physical: 0, magic: 0 };

      const magicAtk = player.stats?.spell_attack ?? 0;
      const bonus = Math.round(magicAtk);
      player.grantArmor(target, bonus);
      player.log(`${player.displayName}施展火墙术，为${target.displayName}增加了${bonus}点护甲`);
      return { physical: 0, magic: 0 }; // 没有造成伤害
    },
  },
  magic_fire_lv3_1: {
    name: '流星火雨',
    type: 'initiative',
    des: '攻击至多等同于自身等级数量个目标并对最后1个目标施加2轮【烧伤】状态。',
    level: 3,
    cost: { mana: 2 },
    effect: 9, // 多目标伤害+烧伤，之前漏填这个字段导致AI永远不会用（同样问题见下面几个技能的注释）
    term: {
      buff: [3],
      dam_3: true,
    },
    /**
     * 目标数量取决于施法者自身等级（"至多等同于自身等级数量个"），不是固定值——
     * count 传入函数 (player) => [1, 等级]，由 BattleSystem 在计算候选目标时
     * 用当前施法者动态解析（见 battleSystem.js 的 _getTargetCandidates）。
     */
    targeting: {
      count: (player) => [1, Math.max(1, player.level ?? 1)],
    },
    /**
     * 每个目标各受到一次"攻击"（物理攻击+魔法攻击，未额外说明倍率，按普通攻击同等公式结算），
     * 命中顺序即选中顺序，最后一个目标额外施加2轮【烧伤】（buff key = 3）。
     */
    skill(player, targets) {
      if (!targets || targets.length === 0) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player); // 一次攻击（含三元 / 元素 / 酸毒）

      targets.forEach(t => player.dealDamage(t, dmg, { attack: true }));

      const lastTarget = targets[targets.length - 1];
      player.applyBuff(lastTarget, 3, 2);

      return dmg;
    },
  },
  magic_fire_lv4_1: {
    name: '火舞旋风',
    type: 'initiative',
    level: 4,
    des: '对敌方目标使用，造成3×魔法攻击的魔法伤害，并对其和其身后的1个目标施加3轮【烧伤】状态。',
    cost: { mana: 3 }, // 描述未写消耗，按4级技能暂定
    effect: 11,
    term: {
      buff: [3],
    },
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = { physical: 0, magic: Math.round((player.stats?.spell_attack ?? 0) * 3) };
      player.dealDamage(target, dmg);
      // 对主目标和其身后的1个目标施加3轮烧伤（主目标被打死就不施加给它）
      [target, behindOf(target)].forEach(t => {
        if (t && t.isAlive?.()) player.applyBuff(t, 3, 3);
      });
      return dmg;
    },
  },
  magic_ice_lv1_1: {
    name: '寒冰盾',
    type: 'initiative',
    des: '对己方任意目标使用，增加10×目标单位等级的寒冰护甲',
    term: { armor_1: true },
    level: 1,
    cost: { mana: 1 },
    effect: 4,
    /**
     * targeting：候选池是己方（pool:'ally'），和技能描述"对己方任意目标使用"一致，
     * 不做任何过滤，最多选1个（count:1）。
     *
     * 注意：这里不能像之前那样用 currentArmor < maxArmor 做"护甲未满"过滤——
     * 护甲本身没有上限（grantArmor 会无上限地叠加到 currentArmor 上，见 battleSystem.js
     * 的说明），maxArmor 只是兵组初始基础护甲值，只有护甲被打掉一部分之后 currentArmor
     * 才会小于 maxArmor。也就是说，只要场上没有任何兵组挨过护甲扣减，所有人的
     * currentArmor 都等于 maxArmor，这个过滤条件会把所有候选目标都排除掉，导致
     * 寒冰盾在整局战斗前期完全选不出任何目标、技能形同虚设——这正是之前"寒冰盾用不出来"
     * 的原因，去掉这个过滤条件即可让技能按描述那样可以对任意己方目标使用。
     */
    targeting: {
      pool: 'ally',
      count: 1,
    },
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      // 寒冰护甲：只抵挡元素伤害的护盾（不是普通护甲），见 battleSystem.js 的 DAMAGE_TYPE.element.shield
      const bonus = 10 * (target.level ?? 1);
      player.grantElementArmor(target, bonus);
      player.log(`${player.displayName}为${target.displayName}施加了寒冰护甲，寒冰护甲增加${bonus}点`);
      return { physical: 0, magic: 0 }; // 没有造成伤害
    },
  },
  magic_ice_lv2_1: {
    name: '寒冰射线',
    type: 'initiative',
    des: '攻击目标并额外造成2×魔法攻击的物理伤害。',
    level: 2,
    cost: { mana: 1 },
    effect: 6, // 之前漏填这个字段，导致AI（比如副本boss侍女）永远选不到这个技能，一直普攻
    /**
     * "攻击目标"= 一次普通攻击的伤害公式（物理攻击+魔法攻击），
     * "额外造成2×魔法攻击的物理伤害"= 在此基础上叠加的物理类型伤害（用魔法攻击数值计算）。
     */
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const physAtk = player.stats?.physical_attack ?? 0;
      const magicAtk = player.stats?.spell_attack ?? 0;

      const dmg = attackDmg(player); // 一次攻击（含三元 / 元素 / 酸毒）
      dmg.physical += Math.round(magicAtk * 2);
      player.dealDamage(target, dmg, { attack: true });
      return dmg;
    },
  },
  magic_ice_lv3_1: {
    name: '寒冰之棺',
    type: 'initiative',
    des: '对目标造成2×自身物理攻击和魔法攻击之和的魔法伤害，并令其进入1轮【冰冻】状态。',
    level: 3,
    cost: { mana: 2 },
    effect: 8, // 高倍伤害+控制，之前漏填这个字段导致AI永远选不到
    term: {
      buff: [8],
    },
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const physAtk = player.stats?.physical_attack ?? 0;
      const magicAtk = player.stats?.spell_attack ?? 0;

      const dmg = { physical: 0, magic: Math.round((physAtk + magicAtk) * 2) };
      player.dealDamage(target, dmg);
      player.applyBuff(target, 8, 1);
      return dmg;
    },
  },
  magic_ice_lv4_1: {
    name: '飞檐溅雪',
    type: 'initiative',
    level: 4,
    des: '对目标造成3×武器等级的魔法伤害，然后令其进入2轮【恐惧】和【衰弱】状态。',
    cost: { mana: 3 }, // 描述未写消耗，按4级技能暂定
    // 动态收益：按可选目标里最划算的那个算（见文件顶部 iceLv4Value）：
    //   两种都没有 → 10；已有【恐惧】→ 3；已有【衰弱】→ 7；两种都有 → 0.2
    effect(player, { candidates }) {
      if (candidates.length === 0) return 0;
      return Math.max(...candidates.map(iceLv4Value));
    },
    term: {
      buff: [6, 9],
    },
    // AI 选目标：选收益最高的目标（优先没有【恐惧】的），收益相同随机
    aiSelectTargets(player, candidates) {
      const best = Math.max(...candidates.map(iceLv4Value));
      return [pickRandom(candidates.filter(t => iceLv4Value(t) === best))];
    },
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = { physical: 0, magic: 3 * weaponLevel(player) };
      player.dealDamage(target, dmg);
      if (target.isAlive?.()) {
        player.applyBuff(target, 6, 2); // 恐惧
        player.applyBuff(target, 9, 2); // 衰弱
      }
      return dmg;
    },
  },
  nomad_fight_lv1_1: {
    name: '破甲击',
    des: '对目标进行无视护甲的攻击，并额外造成3点物理伤害。',
    cost: { mana: 1 },
    level: 1,
    effect: 4, // 无视护甲+额外伤害，之前漏填这个字段导致AI永远选不到
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player); // 一次攻击；三元 / 元素 / 酸毒属于进阶伤害，不能无视护甲
      dmg.physical += 3;
      player.dealDamage(target, dmg, { ignoreArmor: true, attack: true });
      return dmg;
    },
  },
  nomad_fight_lv2_1: {
    name: '刺击',
    des: '对敌方顺位不高于自己的目标进行攻击，造成2×物理攻击的物理伤害。',
    level: 2,
    cost: { mana: 2 },
    effect: 3,
    /**
     * targeting 示例：候选池是敌方（pool:'ally'不填即默认'enemy'），
     * 过滤条件是"目标顺位不大于自己"（candidate.military_order <= player.military_order），
     * 最多选1个。
     */
    targeting: {
      filter: (player, candidate) =>
        (candidate.stats?.military_order ?? 0) <= (player.stats?.military_order ?? 0),
      count: 1,
    },
    skill(player, targets) {
      const target = targets[0];
      const components = {
        physical: Math.round((player.stats?.physical_attack ?? 0) * 2),
        magic: 0,
      };
      player.dealDamage(target, components, { attack: true });
      return components;
    },
  },
  nomad_fight_lv3_1: {
    name: '半月斩',
    des: '攻击至多3个目标并额外造成6点物理伤害和6点魔法伤害。',
    level: 3,
    cost: { mana: 3 },
    effect: 9, // 多目标伤害，之前漏填这个字段导致AI永远选不到
    // "至多3个"：玩家/AI 可以选择1~3个目标
    targeting: {
      count: [1, 3],
    },
    skill(player, targets) {
      if (!targets || targets.length === 0) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player); // 一次攻击（含三元 / 元素 / 酸毒）
      dmg.physical += 6;
      dmg.magic += 6;
      targets.forEach(t => player.dealDamage(t, dmg, { attack: true }));
      return dmg;
    },
  },
  // 长枪之魂 4、5 级
  nomad_fight_lv4_1: {
    name: '旋风斩',
    type: 'initiative',
    level: 4,
    des: '攻击对方站位等同于自身等级一半的目标（若不存在则改为对方站位最靠后的目标）；对路径上所有经过的目标造成此次总伤害1/4的物理伤害；以此法受到物理伤害的角色额外受到3点无视护甲的魔法伤害。',
    cost: { mana: 4 }, // 描述未写消耗，按4级技能暂定
    // 路径上能穿过的目标越多越划算
    effect: (player) => {
      const alive = (player.getFrontmostEnemies()[0]?.owner?.troops ?? []).filter(t => t.isAlive?.());
      const station = Math.max(1, Math.floor((player.level ?? 1) / 2));
      const idx = Math.min(station, alive.length) - 1;
      return 5 + Math.max(0, idx) * 2;
    },
    // 目标由站位决定，自动执行，不需要选择
    targeting: {
      auto: true,
    },
    /**
     * 目标：敌方最前面一路的站位队列（只数存活的）里第 ⌊自身等级/2⌋ 个（至少第 1 个）；不够这么多人就打最后一个。
     * 先对目标进行一次攻击（算防御），这次实际造成的总伤害的 1/4 作为物理伤害，打给路径上（目标前面）的每个目标（直接伤害），
     * 被这份物理伤害打到的目标再额外受到 3 点无视护甲的魔法伤害（免疫物理伤害、这份物理伤害为 0 的不追加）。
     */
    skill(player) {
      const front = player.getFrontmostEnemies()[0];
      const alive = (front?.owner?.troops ?? []).filter(t => t.isAlive?.());
      if (alive.length === 0) return { physical: 0, magic: 0 };
      const station = Math.max(1, Math.floor((player.level ?? 1) / 2));
      const target = alive[Math.min(station, alive.length) - 1];
      const path = alive.slice(0, alive.indexOf(target)); // 路径上经过的目标（目标前面的）

      const dmg = attackDmg(player);
      const result = player.dealDamage(target, dmg, { attack: true });
      if (result.hit && path.length > 0) {
        const pierce = Math.round((result.total ?? 0) / 4);
        if (pierce > 0) {
          path.forEach(t => {
            const r = player.dealDamage(t, { physical: pierce });
            // 只有真的受到了物理伤害才追加魔法伤害：被免疫 / 攻击被取消的不追加
            if (r?.hit && (r.components?.physical ?? 0) > 0 && t.isAlive?.()) {
              player.dealDamage(t, { magic: 3 }, { ignoreArmor: true });
            }
          });
        }
      }
      return dmg;
    },
  },
  nomad_fight_lv5_1: {
    name: '秋沙雨',
    type: 'initiative',
    level: 5,
    des: '令自身进入1轮【皇威】状态；攻击对方站位最靠前的目标；清除目标的【嘲讽】状态，清除成功则增加3点护甲；若此次伤害造成的伤害大于自身的物理攻击，额外对目标身后的1名目标造成此次伤害的15%的真实伤害。',
    cost: { mana: 5 }, // 描述未写消耗，按5级技能暂定
    term: {
      buff: [13, 20],
    },
    // 对面最前排有嘲讽时更划算（能清除并加护甲）
    effect: (player) => {
      const target = enemiesByStation(player)[0];
      return 8 + (target?.buffs?.[20] != null ? 3 : 0);
    },
    targeting: {
      auto: true,
    },
    /**
     * 先令自身进入 1 轮【皇威】（buff 13）；攻击敌方站位最靠前的目标（算防御）；
     * 目标身上有【嘲讽】（buff 20）就清除，清除成功自身 +3 护甲；
     * 这次实际造成的总伤害 > 自身物理攻击时，目标身后 1 名目标额外受到这次伤害 15% 的真实伤害。
     */
    skill(player) {
      player.applyBuff(player, 13, 1);
      const target = enemiesByStation(player)[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      const result = player.dealDamage(target, dmg, { attack: true });
      if (!result.hit) return dmg;

      if (target.buffs?.[20] != null) {
        player.removeBuff(target, 20);
        player.grantArmor(player, 3);
        player.log(`${player.displayName}清除了${target.displayName}的【嘲讽】，增加了3点护甲`);
      }

      const physAtk = player.getStat?.('physical_attack') ?? (player.stats?.physical_attack ?? 0);
      if ((result.total ?? 0) > physAtk) {
        const behind = behindOf(target);
        const pure = Math.round((result.total ?? 0) * 0.15);
        if (behind && pure > 0) player.dealDamage(behind, { pure });
      }
      return dmg;
    },
  },
  mutation_devil_lv1_1: {
    name: '暗影箭',
    type: 'initiative',
    des: '攻击目标并额外造成2点魔法伤害。',
    level: 1,
    cost: { mana: 1 }, // 描述未写消耗，按1级技能暂定
    effect: 3,
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      dmg.magic = (dmg.magic ?? 0) + 2;
      player.dealDamage(target, dmg, { attack: true });
      return dmg;
    },
  },
  mutation_devil_lv2_1: {
    name: '骸骨护盾',
    des: '失去1点体力，令自身进入2轮【玄藏】状态。',
    level: 2,
    cost: { mana: 1 },
    effect: 3, // 纯防御/免疫类自我增益，之前漏填这个字段导致AI永远选不到
    term: {
      buff: [16],
    },
    // 只对自己生效，不需要选择目标
    targeting: {
      auto: true,
    },
    skill(player) {
      // "失去1点体力"：直接扣减自身生命值，走 pure 伤害类型（天然无视护甲）
      player.dealDamage(player, { pure: 1 }, { ignoreArmor: true });
      // 令自身进入2轮【玄藏】（buff key = 16，免疫控制类异常状态，见 military_buff.js）
      player.applyBuff(player, 16, 2);
      player.log(`${player.displayName}使用骸骨护盾，失去1点体力，进入了【玄藏】状态`);
      return { physical: 0, magic: 0 };
    },
  },
  mutation_devil_lv3_1: {
    name: '罗睺一斩',
    des: '攻击至多5个目标并额外造成15×武器等级的物理伤害，被杀死的单位自动转换为骷髅（受到召唤生物战术宽度限制）',
    level: 3,
    // 技能描述中未给出魔力消耗，参照同为3级、多目标的半月斩/流星火雨等技能规模暂定为4，
    // 后续如需按数值平衡调整，直接改这里的 cost 即可
    cost: { mana: 4 },
    effect: 13, // 多目标高额外伤害+击杀转化骷髅，收益很高；之前漏填这个字段导致AI永远选不到
    term: {
      summon_1: true,
    },
    // "至多5个"：玩家/AI 可以选择1~5个目标
    targeting: {
      count: [1, 5],
    },
    /**
     * "武器等级"读取 player.equipments?.weapon?.level，没有装备时默认为 1（见文件顶部 weaponLevel），
     * 以后实装装备系统后会自动生效，
     * 不需要改这里的技能逻辑。
     *
     * 每个目标各受到一次"攻击"（物理攻击+魔法攻击）+ 15×武器等级 的额外物理伤害；
     * 被直接打死的目标会转化为骷髅加入施法者所在队伍（player.summonUnit），沿用
     * 阵亡目标自己的基础六维（攻击/魔攻/生命/护甲/蓝量/顺位），不继承任何技能。
     * 若该队伍场上的召唤物数量已经达到战场数量上限（固定为5，是一条独立于
     * 站位队列"战术宽度"的规则），则这一次转化失败，只播报一条提示。
     */
    skill(player, targets) {
      if (!targets || targets.length === 0) return { physical: 0, magic: 0 };

      const dmg = attackDmg(player); // 一次攻击（含三元 / 元素 / 酸毒）
      dmg.physical += 15 * weaponLevel(player);

      targets.forEach(target => {
        player.dealDamage(target, dmg, { attack: true });
        if ((target.currentHp ?? 0) <= 0) {
          // 骷髅沿用阵亡目标自己的基础六维，而不是骷髅模板的默认数值
          const baseStats = {
            physical_attack: target.stats?.physical_attack ?? 0,
            spell_attack: target.stats?.spell_attack ?? 0,
            hp: target.stats?.hp ?? target.maxHp ?? 0,
            armor: target.stats?.armor ?? target.maxArmor ?? 0,
            mana: target.stats?.mana ?? target.maxMana ?? 0,
            military_order: target.stats?.military_order ?? 0,
          };
          const summoned = player.summonUnit('skeleton', baseStats);
          if (summoned) {
            // 转化成功：给被转化的目标额外打上【消逝】标记（没有专门的前端显示），
            // 表示它属于一种特殊的阵亡状态——除了照常走一遍普通的阵亡结算流程
            // （清空buff、变灰、播报"已阵亡"），还要在所有"是否在场上"的判定里
            // 永远视为不存在于战场上，见 battleSystem.js 的 isOnBattlefield 说明。
            target._vanished = true;
          } else {
            player.log(`召唤生物数量已达战场上限，${target.displayName}未能转化为骷髅`);
          }
        }
      });

      return dmg;
    },
  },
  mutation_devil_lv4_1: {
    name: '百鬼夜行',
    type: 'initiative',
    des: '攻击任意1个目标，清除其【嘲讽】状态并令其进入【诅咒】和【衰弱】状态；令敌方体力最多（若同时存在多名则随机1名）的角色进入【恐惧】状态，持续2轮。',
    level: 4,
    cost: { mana: 4 },
    // 敌方有嘲讽单位时（能清掉嘲讽）更高
    effect(player, { enemies }) {
      return enemies.some(t => t.hasBuff?.(20)) ? 12 : 8;
    },
    term: {
      buff: [20, 2, 9, 6],
    },
    /**
     * 1. 对选中的目标做一次攻击（一次攻击，含三元 / 元素 / 酸毒）；
     * 2. 目标还活着：清除它的【嘲讽】(20)，令其进入 2 轮【诅咒】(2) 和【衰弱】(9)；
     * 3. 攻击结算后，敌方当前体力最多的存活兵组（并列随机 1 名）进入 2 轮【恐惧】(6)。
     * 第 3 步和目标是谁无关，可能就是刚才被攻击的那个。
     */
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      player.dealDamage(target, dmg, { attack: true });

      if (target.isAlive?.()) {
        player.removeBuff(target, 20);
        player.applyBuff(target, 2, 2);
        player.applyBuff(target, 9, 2);
      }

      const enemies = player.getEnemies();
      if (enemies.length > 0) {
        const maxHp = Math.max(...enemies.map(t => t.currentHp ?? 0));
        const top = enemies.filter(t => (t.currentHp ?? 0) === maxHp);
        const pick = top[Math.floor(Math.random() * top.length)];
        player.applyBuff(pick, 6, 2);
      }
      return dmg;
    },
  },
  lightning_lv1_1: {
    name: '闪电链',
    type: 'initiative',
    level: 1,
    des: '对目标和目标身后的1个目标造成等同于自身魔法攻击的魔法伤害。',
    cost: { mana: 1 }, // 描述未写消耗，按1级技能暂定
    effect: 5,
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = { physical: 0, magic: Math.round(player.stats?.spell_attack ?? 0) };
      const behind = behindOf(target); // 先找好身后的目标，避免主目标阵亡后站位判断受影响
      player.dealDamage(target, dmg);
      if (behind) player.dealDamage(behind, dmg);
      return dmg;
    },
  },
  lightning_lv2_1: {
    name: '雷霆一击',
    type: 'initiative',
    level: 2,
    des: '攻击任意目标并造成3×武器等级的溅射伤害。',
    cost: { mana: 1 }, // 描述未写消耗，按2级技能暂定
    effect: 6,
    term: {
      dam_3: true,
    },
    /**
     * 对主目标进行一次攻击；溅射数量描述未写明，按约定用 getNearbyTroops 默认值
     * （前后各1个），溅射伤害类型描述未写明，按雷系暂定为魔法伤害。
     */
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const nearby = player.getNearbyTroops(target);
      const dmg = attackDmg(player);
      player.dealDamage(target, dmg, { attack: true });
      const splash = { physical: 0, magic: 3 * weaponLevel(player) };
      nearby.forEach(t => player.dealDamage(t, splash));
      return dmg;
    },
  },
  lightning_lv3_1: {
    name: '惊雷',
    type: 'initiative',
    des:'令自身进入3轮【引雷】状态。',
    cost:{mana:2},
    level: 3,
    // 引雷每轮掉 1/8 最大生命：自己体力充足时才值得开，已经有引雷就不再开
    effect(player) {
      if (player.hasBuff?.(18)) return 0;
      return hpRatio(player) >= 0.6 ? 5 : 1;
    },
    term: {
      buff: [18],
    },
    targeting: {
      auto: true,
    },
    skill(player) {
      player.applyBuff(player, 18, 3);
      return { physical: 0, magic: 0 };
    },
  },
  lightning_lv4_1: {
    name: '极电千鸟',
    type: 'initiative',
    des: '对任意目标造成2×魔法攻击的魔法伤害，然后随机向其他目标弹射，最多命中5个目标，每次弹射伤害降低20%，若击杀目标则该次弹射伤害不降低。',
    cost:{mana:4},
    level: 4,
    // 能弹到的目标越多越高（最多 5 个）
    effect(player, { enemies }) {
      return 5 + Math.min(5, enemies.length) * 1.5;
    },
    /**
     * 先打选中的目标，然后每次随机弹到一个还没被这道闪电打过的敌方存活目标，最多一共命中 5 个。
     * 每弹一次伤害在上一次的基础上 ×0.8；上一次把目标打死了，这一次就不降低。
     */
    skill(player, targets) {
      const first = targets[0];
      if (!first) return { physical: 0, magic: 0 };
      const base = { physical: 0, magic: Math.round((player.stats?.spell_attack ?? 0) * 2) };
      const hit = new Set();
      let target = first;
      let magic = base.magic;
      for (let i = 0; i < 5 && target; i++) {
        hit.add(target);
        player.dealDamage(target, { magic: Math.round(magic) });
        const killed = !target.isAlive?.();
        if (!killed) magic *= 0.8;
        target = pickRandom(player.getEnemies().filter(t => !hit.has(t)));
      }
      return base;
    },
  },
  wind_lv1_1: {
    name: '疾风刃',
    type: 'initiative',
    level: 1,
    des: '攻击站位最靠前的3名目标。',
    cost: { mana: 1 }, // 描述未写消耗，按1级技能暂定
    effect: 7,
    // 目标固定为敌方站位最靠前的3名，自动判定，不需要选择
    targeting: {
      auto: true,
    },
    skill(player) {
      const targets = enemiesByStation(player).slice(0, 3);
      if (targets.length === 0) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      targets.forEach(t => player.dealDamage(t, dmg, { attack: true }));
      player.log(`${player.displayName}的疾风刃命中了${targets.map(t => t.displayName).join('、')}`);
      return dmg;
    },
  },
  wind_lv1_2: {
    name: '快攻',
    type: 'initiative',
    level: 1,
    cost: { mana: 0 },
    effect: 2, // 不耗魔力且比普通攻击多2点魔法伤害，AI 会优先于普通攻击使用
    des: '攻击任意1名目标，并额外造成2点魔法伤害。',
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      dmg.magic += 2;
      player.dealDamage(target, dmg, { attack: true });
      return dmg;
    },
  },
  wind_lv3_1: {
    name: '借风',
    type: 'initiative',
    level: 2,
    des: '攻击站位最靠后的目标，并令自身和己方站位最靠前的目标进入【凤隐】状态，持续2轮。',
    cost: { mana: 2 }, // 描述未写消耗，按2级技能暂定
    effect: 6,
    term: {
      buff: [15],
    },
    // 目标固定为敌方站位最靠后的存活兵组，自动判定，不需要选择
    targeting: {
      auto: true,
    },
    skill(player) {
      const enemies = enemiesByStation(player);
      const target = enemies[enemies.length - 1];
      const dmg = attackDmg(player);
      if (target) {
        player.log(`${player.displayName}借风攻击了站位最靠后的${target.displayName}`);
        player.dealDamage(target, dmg, { attack: true });
      }
      // 自身 + 己方站位最靠前的存活兵组（可能就是自己）进入2轮凤隐
      const allyFront = (player.owner?.troops ?? []).find(t => t.isAlive?.());
      [...new Set([player, allyFront].filter(Boolean))].forEach(t => player.applyBuff(t, 15, 2));
      return target ? dmg : { physical: 0, magic: 0 };
    },
  },
  wind_lv4_1: {
    name: '罗天剑舞',
    type: 'initiative',
    des:'随机攻击敌方存活目标5次，每次攻击造成20%的伤害并额外造成4点魔法伤害。同一目标可以被多次命中。',
    level: 4,
    cost: { mana: 4 },
    effect: 10,
    targeting: {
      auto: true,
    },
    /** 每次：一次攻击的 20%（各类型分别四舍五入）+ 4 点魔法伤害，目标每次都从敌方存活兵组里重新随机 */
    skill(player) {
      const dmg = scaleDmg(attackDmg(player), 0.2);
      dmg.magic = (dmg.magic ?? 0) + 4;
      for (let i = 0; i < 5; i++) {
        const target = pickRandom(player.getEnemies());
        if (!target) break;
        player.dealDamage(target, dmg, { attack: true });
      }
      return dmg;
    },
  },
  mutation_blood_lv1_1: {
    name: '血刺',
    type: 'initiative',
    level: 1,
    des: '攻击任意目标并额外造成1×魔法攻击的魔法伤害。',
    cost: { mana: 1 }, // 描述未写消耗，按1级技能暂定
    effect: 4,
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      dmg.magic += Math.round(player.stats?.spell_attack ?? 0);
      player.dealDamage(target, dmg, { attack: true });
      return dmg;
    },
  },
  mutation_blood_lv2_1: {
    name: '血契',
    type: 'initiative',
    level: 2,
    des: '对任意目标造成4点魔法伤害，并令自身与其同时进入2轮【嘲讽】状态。',
    cost: { mana: 2 },
    // 按顺序判断：
    //   敌方已经有嘲讽单位（只能打嘲讽单位，选不了后排）→ 0.4
    //   自己已经在嘲讽状态（再进入嘲讽没有额外代价）→ 6
    //   自己体力低于 50%（不适合再吸引火力，比普通攻击还低）→ 0.5
    //   其他 → 5
    effect(player, { enemies }) {
      if (enemies.some(t => t.hasBuff?.(20))) return 0.4;
      if (player.hasBuff?.(20)) return 6;
      return hpRatio(player) < 0.5 ? 0.5 : 5;
    },
    term: {
      buff: [20],
    },
    /**
     * AI 选目标：优先体力比例低、站位靠后的目标（让后排脆皮也被迫嘲讽、暴露出来）。
     * 评分 = (1 - 体力比例) + 站位靠后程度（0~1，最后一个是 1）；分数相同随机。
     */
    aiSelectTargets(player, candidates) {
      const score = (t) => {
        const lineup = (t.owner?.troops ?? []).filter(x => x.isAlive?.());
        const idx = lineup.indexOf(t);
        const back = lineup.length > 1 && idx >= 0 ? idx / (lineup.length - 1) : 0;
        return (1 - hpRatio(t)) + back;
      };
      const best = Math.max(...candidates.map(score));
      return [pickRandom(candidates.filter(t => score(t) === best))];
    },
    // 单目标（默认选 1 个敌方目标，受对方嘲讽约束）
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = { physical: 0, magic: 4 };
      player.dealDamage(target, dmg);
      // 自身和目标都进入 2 轮【嘲讽】（buff 20）；已经是永久嘲讽的不会被缩短（applyBuff 取较大值）
      player.applyBuff(player, 20, 2);
      if (target.isAlive?.()) player.applyBuff(target, 20, 2);
      return dmg;
    },
  },
  mutation_blood_lv3_1: {
    name: '血池',
    type: 'initiative',
    level: 3,
    des: '攻击目标并额外造成3×魔法攻击的真实伤害，造成伤害的20%恢复自身体力。',
    cost: { mana: 2 }, // 描述未写消耗，按3级技能暂定
    effect: 9,
    /**
     * "造成伤害"按这次攻击实际结算的总伤害（dealDamage 返回的 total，已含增伤/减伤，
     * 护甲吸收的部分也算），20% 四舍五入后恢复自身体力。
     */
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      dmg.pure = Math.round((player.stats?.spell_attack ?? 0) * 3);
      const result = player.dealDamage(target, dmg, { attack: true });
      const heal = Math.round((result.total ?? 0) * 0.2);
      const healed = player.healHp(player, heal);
      if (healed > 0) player.log(`${player.displayName}通过血池恢复了${healed}点体力`);
      return dmg;
    },
  },
  mutation_blood_lv4_1: {
    name: '血海',
    type: 'initiative',
    des:'对敌方所有目标造成2×魔法攻击的魔法伤害，并将造成伤害的30%转化为己方所有存活兵组的生命恢复，平均分配（向下取整）。',
    level: 4,
    cost: { mana: 4 },
    // 敌人越多越高；己方有人体力低于 70% 时（吸血回复更有用）再加 2
    effect(player, { enemies, allies }) {
      const hurt = allies.some(t => hpRatio(t) < 0.7);
      return 4 + enemies.length * 2 + (hurt ? 2 : 0);
    },
    targeting: {
      auto: true,
    },
    /** 造成伤害按每次 dealDamage 实际结算的总伤害（含被护甲挡掉的部分）相加，30% 向下取整后平分给己方存活兵组（每份向下取整） */
    skill(player) {
      const dmg = { physical: 0, magic: Math.round((player.stats?.spell_attack ?? 0) * 2) };
      let total = 0;
      [...player.getEnemies()].forEach(t => { total += player.dealDamage(t, dmg)?.total ?? 0; });
      const allies = player.getAllies();
      const each = allies.length > 0 ? Math.floor(Math.floor(total * 0.3) / allies.length) : 0;
      if (each > 0) allies.forEach(t => player.healHp(t, each));
      return dmg;
    },
  },
  // ── 邪典 · 幽冥之术 ──
  mutation_nether_lv1_1: {
    name: '幽冥冲击',
    type: 'initiative',
    des: '对目标造成1×魔法攻击的魔法伤害。如果目标处于弱化或控制类异常状态，则改为造成2×魔法攻击的魔法伤害。',
    level: 1,
    cost: { mana: 1 }, // 描述未写消耗，按1级技能暂定
    // 能打到处于弱化 / 控制类状态的目标时伤害翻倍，收益更高
    effect(player, { candidates }) {
      return candidates.some(t => t.hasBuffType?.(['weaken', 'control'])) ? 7 : 4;
    },
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const rate = target.hasBuffType?.(['weaken', 'control']) ? 2 : 1;
      const dmg = { physical: 0, magic: Math.round((player.stats?.spell_attack ?? 0) * rate) };
      player.dealDamage(target, dmg);
      return dmg;
    },
  },
  mutation_nether_lv2_1: {
    name: '暗影结界',
    type: 'initiative',
    des: '令自身及己方站位最靠前的目标获得等同于2×自身魔法攻击的护甲。',
    level: 2,
    cost: { mana: 2 },
    // 自己站在最前面（护甲翻倍给自己）时更高；最前面的单位没有护甲时再加 1；
    // 自己和最前面的队友都已经"护甲 + 当前体力 > 体力上限"（护甲已经够厚）时，收益降到 0.5（比普通攻击的 1 还低）
    effect(player) {
      const front = (player.owner?.troops ?? []).find(t => t.isAlive?.());
      const base = front === player ? 6 : 4;
      const value = base + ((front?.currentArmor ?? 0) <= 0 ? 1 : 0);
      const thick = (t) => (t.currentArmor ?? 0) + (t.currentHp ?? 0) > (t.maxHp ?? t.stats?.hp ?? 0);
      const receivers = [...new Set([player, front].filter(Boolean))];
      return receivers.every(thick) ? 0.5 : value;
    },
    targeting: {
      auto: true,
    },
    /**
     * 加普通护甲（和火墙术一样，不会消失）。自身和己方站位最靠前的目标各加一份；
     * 自己就站在最前面时，两份合在一起一次加给自己（数量翻倍，战斗记录只写一条）。
     */
    skill(player) {
      const amount = Math.round((player.stats?.spell_attack ?? 0) * 2);
      const allyFront = (player.owner?.troops ?? []).find(t => t.isAlive?.());
      const grants = new Map([[player, amount]]);
      if (allyFront) grants.set(allyFront, (grants.get(allyFront) ?? 0) + amount);
      grants.forEach((value, t) => {
        const got = player.grantArmor(t, value);
        if (got > 0) player.log(`${player.displayName}施展暗影结界，${t.displayName}获得了${got}点护甲`);
      });
      return { physical: 0, magic: 0 };
    },
  },
  mutation_nether_lv3_1: {
    name: '遮天蔽日',
    des: '依次攻击敌方所有存活目标，伤害结算时改为令敌方所有被攻击目标均摊此次总伤害的一半并转换为魔法伤害；每以此法击杀1名目标，回复1点魔力（至多回复2点）。',
    level: 3,
    type: 'initiative',
    cost: { mana: 4 },
    // 敌人越多越高；估计能打死的目标（最多 2 个，每个回 1 点魔力）每个再加 2
    effect(player, { enemies }) {
      // 估算每个目标分到的伤害：对每个目标的攻击伤害（减防御）加起来均摊再除以 2
      const n = Math.max(1, enemies.length);
      const sum = enemies.reduce((s, t) => s + (player.calcAttackDamage?.(t) ?? attackTotal(player)), 0);
      const share = sum / n / 2;
      const kills = Math.min(2, enemies.filter(t => canKill(t, share)).length);
      return 3 + enemies.length * 2 + kills * 2;
    },
    targeting: {
      auto: true,
    },
    /**
     * 依次攻击敌方 N 个存活目标：先按每个目标各自的防御面板算出这次攻击对它的伤害量
     * （player.calcAttackDamage：减防御 / 抗性、最低 1 点，不算护甲——护甲扣的是血量，不是伤害量），
     * N 个伤害量加起来均摊给 N 个目标，再除以 2 并转换成魔法伤害，就是每个目标最终受到的伤害；
     * 这份伤害已经算过防御，结算时不再减防御（直接伤害），但照常先扣护甲、受增减伤 buff 影响。
     * 打死几个回复几点魔力，最多 2 点。
     */
    skill(player) {
      const enemies = enemiesByStation(player);
      if (enemies.length === 0) return { physical: 0, magic: 0 };
      const n = enemies.length;
      const total = enemies.reduce((s, t) => s + player.calcAttackDamage(t), 0); // 对每个目标的攻击伤害之和
      const share = { magic: Math.round(total / n / 2) };   // 均摊后除以 2，转换成魔法伤害
      let kills = 0;
      enemies.forEach(t => {
        player.dealDamage(t, share);
        if (!t.isAlive?.()) kills++;
      });
      const mana = Math.min(2, kills);
      if (mana > 0) {
        const got = player.restoreMana(player, mana);
        if (got > 0) player.log(`${player.displayName}击杀了${kills}个目标，回复了${got}点魔力`);
      }
      return share;
    },
  },
  mutation_nether_lv4_1: {
    name: '鬼龙吐息',
    type: 'initiative',
    des: '攻击至多等同于自身等级名目标，并回复造成的总伤害的10%体力，溢出部分改为增加等量护甲。',
    level: 4,
    cost: { mana: 4 },
    // 能打的目标数（至多等级个）越多越高；自己掉血越多（回血更有用）越高
    effect(player, { candidates }) {
      const targets = Math.min(Math.max(1, player.level ?? 1), candidates.length);
      return 5 + targets * 1.5 + Math.round((1 - hpRatio(player)) * 6);
    },
    targeting: {
      count: (player) => [1, Math.max(1, player.level ?? 1)],
    },
    /** 总伤害 = 各目标 dealDamage 实际结算的 total 之和；10% 四舍五入后回复体力，满血回不上的部分转成护甲 */
    skill(player, targets) {
      if (!targets || targets.length === 0) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      let total = 0;
      targets.forEach(t => { total += player.dealDamage(t, dmg, { attack: true })?.total ?? 0; });
      const heal = Math.round(total * 0.1);
      if (heal > 0) {
        const healed = player.healHp(player, heal);
        const overflow = heal - healed;
        if (overflow > 0) player.grantArmor(player, overflow);
      }
      return dmg;
    },
  },
  berserk_might_lv1_1: {
    name: '狂龙震',
    type: 'initiative',
    level: 1,
    des: '攻击目标并为自身增加等同于双方血量之差的护甲（至多为10）。',
    cost: { mana: 1 }, // 描述未写消耗，按1级技能暂定
    effect: 4,
    /** 血量之差按攻击结算后双方的当前生命计算（取绝对值），至多10点 */
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      player.dealDamage(target, dmg, { attack: true });
      const diff = Math.min(10, Math.abs((player.currentHp ?? 0) - Math.max(0, target.currentHp ?? 0)));
      if (diff > 0) player.grantArmor(player, diff);
      return dmg;
    },
  },
  berserk_might_lv2_1: {
    name: '猛虎破',
    type: 'initiative',
    level: 2,
    des: '攻击目标并造成6×防具等级点无视护甲的物理伤害。',
    cost: { mana: 1 }, // 描述未写消耗，按2级技能暂定
    effect: 6,
    /** 一次普通攻击（正常计算护甲）+ 一段单独结算、无视护甲的 6×防具等级 物理伤害 */
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      player.dealDamage(target, dmg, { attack: true });
      const extra = { physical: 6 * armorLevel(player) };
      if (target.isAlive?.()) player.dealDamage(target, extra, { ignoreArmor: true });
      return { physical: dmg.physical + extra.physical, magic: dmg.magic };
    },
  },
  berserk_might_lv3_1: {
    name: '伏龙枪',
    type: 'initiative',
    level: 3,
    des: '攻击任意目标并令其进入【疲惫】状态，持续2轮。',
    cost: { mana: 2 }, // 描述未写消耗，按3级技能暂定
    effect: 7,
    term: {
      buff: [5],
    },
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      const result = player.dealDamage(target, dmg, { attack: true });
      if (result.hit && target.isAlive?.()) player.applyBuff(target, 5, 2);
      return dmg;
    },
  },
  berserk_might_lv4_1: {
    name: '无敌无我',
    type: 'initiative',
    level: 4,
    des: '可以在处于控制类异常状态时使用；令自身进入【皇威】状态，持续2轮；攻击目标并造成2×物理攻击的物理伤害，并造成等同于造成伤害的溅射伤害。',
    cost: { mana: 3 }, // 描述未写消耗，按4级技能暂定
    effect: 12,
    // 标记：处于控制类异常状态（眩晕/疲惫/恐惧/冰冻）时也能使用——这时本回合只能选这个技能。
    // usableUnder 可以写 buff 类型（'control'）或具体 buff key，由 military_buff.js 的 skipTurnUnlessMarked 读取
    usableUnder: ['control'],
    term: {
      buff: [13],
      dam_3: true,
    },
    /**
     * 先进入2轮【皇威】（进入时会解除自身的控制类和弱化类状态，且本次攻击就能享受+10%增伤），
     * 再对目标造成 2×物理攻击 的物理伤害；溅射数量描述未写明，按约定前后各1个，
     * 每个溅射目标受到等同于主目标实际受到伤害（dealDamage 返回的 total）的物理伤害。
     */
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      player.applyBuff(player, 13, 2);
      const nearby = player.getNearbyTroops(target);
      const dmg = { physical: Math.round((player.stats?.physical_attack ?? 0) * 2) };
      const result = player.dealDamage(target, dmg, { attack: true });
      if (result.hit && result.total > 0) {
        nearby.forEach(t => player.dealDamage(t, { physical: result.total }));
      }
      return dmg;
    },
  },
  berserk_might_lv5_1: {
    name: '天龙扑月',
    type: 'initiative',
    level: 5,
    cost:{mana:4},
    des: '攻击目标并额外造成3×物理攻击的物理伤害。若目标存活，则再进行一次攻击，且伤害提高15%。',
    effect: 10,
    /** 第二次是一次普通的攻击、伤害 ×1.15（不再带额外的 3×物理攻击） */
    skill(player, targets) {
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const dmg = attackDmg(player);
      dmg.physical += Math.round((player.stats?.physical_attack ?? 0) * 3);
      player.dealDamage(target, dmg, { attack: true });
      if (target.isAlive?.()) player.dealDamage(target, scaleDmg(attackDmg(player), 1.15), { attack: true });
      return dmg;
    },
  },
  berserk_might_lv6_1: {
    name: '铁血征尘',
    level: 6,
    des: '',
  },
  berserk_might_lv7_1: {
    name: '威临九霄',
    level: 7,
    des: '',
  },
  berserk_might_lv8_1: {
    name: '星河倒卷',
    type: 'initiative',
    cost:{mana:8},
    level: 8,
    des: '交换自身与敌方生命值最高目标的当前生命值百分比，然后对该目标进行一次攻击（因交换恢复或失去的体力不超过8×当前时代等级）。',
    // 自己体力比例越低、敌方体力最多的单位比例越高，交换越划算；自己比例更高时几乎不用
    effect(player, { enemies }) {
      if (enemies.length === 0) return 0;
      const maxHp = Math.max(...enemies.map(t => t.currentHp ?? 0));
      const top = enemies.find(t => (t.currentHp ?? 0) === maxHp);
      const gain = hpRatio(top) - hpRatio(player);
      return gain <= 0 ? 0.5 : 4 + Math.round(gain * 12);
    },
    targeting: {
      auto: true,
    },
    /**
     * 目标 = 敌方当前体力最多的存活兵组（并列随机 1 个）。
     * 双方的新体力 = 对方原来的体力百分比 × 自己的体力上限（四舍五入），
     * 每一方的变化量都限制在 ±8×当前时代等级 以内；增加走 healHp，减少走 loseHp（直接失去，最低留 1 点）。
     * 交换完再对目标做一次攻击。
     */
    skill(player) {
      const enemies = player.getEnemies();
      if (enemies.length === 0) return { physical: 0, magic: 0 };
      const maxHp = Math.max(...enemies.map(t => t.currentHp ?? 0));
      const target = pickRandom(enemies.filter(t => (t.currentHp ?? 0) === maxHp));

      const cap = 8 * (player.getEraLevel?.() ?? 1);
      const maxOf = (t) => t.maxHp ?? t.stats?.hp ?? 0;
      const pctSelf = maxOf(player) > 0 ? (player.currentHp ?? 0) / maxOf(player) : 0;
      const pctTarget = maxOf(target) > 0 ? (target.currentHp ?? 0) / maxOf(target) : 0;
      const change = (t, pct) => {
        const delta = Math.round(pct * maxOf(t)) - (t.currentHp ?? 0);
        const limited = Math.max(-cap, Math.min(cap, delta));
        if (limited > 0) player.healHp(t, limited);
        else if (limited < 0) player.loseHp(t, -limited);
      };
      change(player, pctTarget);
      change(target, pctSelf);
      player.log(`${player.displayName}施展星河倒卷，与${target.displayName}交换了生命值百分比`);

      const dmg = attackDmg(player);
      if (target.isAlive?.()) player.dealDamage(target, dmg, { attack: true });
      return dmg;
    },
  },
  // 羽蛇神之怒：兵组升级时放入【羽蛇神图腾】（item 111）学会
  feathered_serpent_wrath: {
    name: '羽蛇神之怒',
    type: 'initiative',
    cost:{mana:6},
    level:1,
    des: '可以在处于控制类异常状态时使用；令自身进入2轮【凤隐】状态；攻击任意目标并额外造成4×当前时代等级的魔法伤害，然后对其身后至多2名目标造成25%的溅射伤害',
    effect: 10,
    usableUnder: ['control'], // 处于控制类状态（眩晕 / 疲惫 / 恐惧 / 冰冻）时仍可使用，见 military_buff.js 的 skipTurnUnlessMarked
    term: {
      buff: [15],
    },
    /** 溅射 = 主目标这次伤害拆分（含额外魔法伤害）的 25%，各类型四舍五入，给身后至多 2 个存活目标 */
    skill(player, targets) {
      player.applyBuff(player, 15, 2);
      const target = targets[0];
      if (!target) return { physical: 0, magic: 0 };
      const behind = behindN(target, 2);
      const dmg = attackDmg(player);
      dmg.magic += 4 * (player.getEraLevel?.() ?? 1);
      player.dealDamage(target, dmg, { attack: true });
      const splash = scaleDmg(dmg, 0.25);
      behind.forEach(t => player.dealDamage(t, splash));
      return dmg;
    },
  },
  // ── 机器学派 · 机械蒸汽（暂时不放进学派 academy_skill.js，只先登记技能；效果待定）──
  steam_lv1_1: {
    name: '蒸汽云雾',
    type: 'initiative',
    level: 1,
    des: '',
  },
  steam_lv2_1: {
    name: '灼热蒸汽',
    type: 'initiative',
    level: 2,
    des: '',
  },
  steam_lv3_1: {
    name: '工业酸雨',
    type: 'initiative',
    level: 3,
    des: '',
  },
  steam_lv4_1: {
    name: '战争毒雾',
    type: 'initiative',
    level: 4,
    des: '',
  },
}