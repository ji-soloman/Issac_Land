import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { MILITARY_UNIT, getFinalStat } from '../../data/military_unit.js';
import { MILITARY_SKILL } from '../../data/military_skill.js';
import { DUNGEON } from '../../data/dungeon.js';
import { ITEM } from '../../data/item.js';
import { BattleSystem } from './battleSystem.js';
import { game, TOP_BAR_H } from '../../system/function.js';
import { saveSystem } from '../../system/saveSystem.js';

// ─────────────────────────────────────────────
// 副本关卡的解锁 / 通关记录逻辑（关卡数据 data/dungeon.js 里不写解锁方式）
//
// 通关记录：saveData.storage.dungeon.cleared = { [关卡id]: 通关次数 }，战斗胜利时由 DungeonSelector 写入。
//
// 解锁规则：
//   1. 默认：通关上一关（按 DUNGEON 里的关卡顺序）才解锁；第一关始终解锁
//   2. 额外前提：个别关卡除了"通关上一关"之外还要同时满足其他条件，写在下面的 EXTRA_UNLOCK 里
//   3. GM（saveData.gm === true）可以挑战任何关卡，不受关卡锁限制（副本入口的时代限制同样绕过，见 military_ui.js）
// ─────────────────────────────────────────────

// 额外解锁前提（和"通关上一关"同时满足才解锁）。格式：
//   [关卡id]: { reason: '未满足时显示的提示文字', check: (saveData) => boolean }
// 目前没有关卡有额外前提。
const EXTRA_UNLOCK = {};

/** 某关的通关次数（没打通过为 0；兼容旧存档里存成 true 的情况，按 1 次算） */
export function getDungeonClearCount(saveData, id) {
  const v = saveData?.storage?.dungeon?.cleared?.[String(id)];
  return Number(v) || 0;
}

/** 某关是否已通关（通关次数 > 0） */
export function isDungeonCleared(saveData, id) {
  return getDungeonClearCount(saveData, id) > 0;
}

/** 记录某关通关一次（战斗胜利时调用），返回累计通关次数 */
export function markDungeonCleared(saveData, id) {
  if (!saveData) return 0;
  if (!saveData.storage || typeof saveData.storage !== 'object') saveData.storage = {};
  if (!saveData.storage.dungeon) saveData.storage.dungeon = {};
  if (!saveData.storage.dungeon.cleared) saveData.storage.dungeon.cleared = {};
  const key = String(id);
  const count = getDungeonClearCount(saveData, key) + 1;
  saveData.storage.dungeon.cleared[key] = count;
  return count;
}

/** 上一关的 id（按 DUNGEON 里的顺序）；第一关返回 null */
export function getPrevDungeonId(id) {
  const keys = Object.keys(DUNGEON);
  const i = keys.indexOf(String(id));
  return i > 0 ? keys[i - 1] : null;
}

/** 关卡的未解锁原因：已解锁返回 null，未解锁返回要显示的提示文字 */
export function getDungeonLockReason(saveData, id) {
  if (saveData?.gm === true) return null; // GM：任何关卡都可以挑战
  const prevId = getPrevDungeonId(id);
  if (prevId != null && !isDungeonCleared(saveData, prevId)) {
    return `通关【${DUNGEON[prevId]?.name ?? prevId}】后解锁`;
  }

  const extra = EXTRA_UNLOCK[String(id)];
  if (extra) {
    let ok = false;
    try { ok = !!extra.check(saveData); } catch (e) { ok = false; }
    if (!ok) return extra.reason ?? '尚未满足解锁条件';
  }
  return null;
}

/** 关卡是否已解锁 */
export function isDungeonUnlocked(saveData, id) {
  return getDungeonLockReason(saveData, id) === null;
}

// ─────────────────────────────────────────────
// 挑战次数 / 军事行动占用
//
// 副本默认每回合最多挑战 1 次（无论输赢、无论哪一关），每次挑战占用 1 次军事行动，
// 在选兵面板点"确认出征"时占用（之后无论胜负、中途退出都不退还）。
// 本回合已挑战过几次，直接数 saveData.actionList.military 里 key 以 dungeon_ 开头的条目
// （回合结算后行动列表会清空，所以自动按回合重置）。
// ─────────────────────────────────────────────

/** 副本每回合最多挑战次数。以后有特殊 buff 能增加次数时，在这里按 saveData 叠加。 */
export function getDungeonTurnLimit(saveData) {
  return 1;
}

/** 本回合已经挑战副本的次数 */
export function getDungeonChallengedThisTurn(saveData) {
  return Object.keys(saveData?.actionList?.military ?? {}).filter(k => k.startsWith('dungeon_')).length;
}

/** 现在不能挑战副本的原因：可以挑战返回 null，否则返回提示文字 */
export function getDungeonChallengeBlockReason(saveData) {
  if (getDungeonChallengedThisTurn(saveData) >= getDungeonTurnLimit(saveData)) return '本回合已挑战过副本';
  if (!game.hasAvailableAction('military')) return '军事行动数量超过上限';
  return null;
}

/**
 * 发放通关奖励：把 DUNGEON[id].reward（{ [物品编号]: 数量 }）直接加进 saveData.item。
 * @returns {string} 用于展示的奖励文字（没有奖励返回空字符串）
 */
function grantDungeonReward(saveData, id) {
  const reward = DUNGEON[String(id)]?.reward ?? {};
  const parts = [];
  for (const [itemId, count] of Object.entries(reward)) {
    if (!(count > 0)) continue;
    if (!saveData.item || typeof saveData.item !== 'object') saveData.item = {};
    saveData.item[itemId] = (saveData.item[itemId] ?? 0) + count;
    parts.push(`${ITEM[itemId]?.name ?? `物品${itemId}`}×${count}`);
  }
  return parts.length > 0 ? `获得奖励：${parts.join('、')}` : '';
}

// ─────────────────────────────────────────────
// 选兵界面的兵组浮窗：鼠标放在兵组卡片上时显示兵组的属性和技能
// （副本选兵 DungeonSelector、模拟战斗选兵 SimBattleSelector 共用）
// 属性 / 技能的取法和 battleSystem.js 的 _createTroopInstance 一致：
//   自带 stats 的兵组只用自己的数值，没带 stats 的用兵种模板的基础属性；
//   技能 = 兵种模板的 special_ability + 兵组自己的 ability
// ─────────────────────────────────────────────

/** 浮窗里显示的属性（按顺序两列排）；进阶属性（三元 / 元素 / 酸毒）为 0 时不显示 */
const TIP_STATS = [
  ['hp', '生命'], ['armor', '护甲'],
  ['physical_attack', '物理攻击'], ['spell_attack', '魔法攻击'],
  ['physical_defense', '物理防御'], ['magic_defense', '魔法防御'],
  ['mana', '魔力'], ['military_order', '行动顺位'],
];
const TIP_ADV_STATS = [
  ['trinity_attack', '三元攻击'], ['trinity_resist', '三元抗性'],
  ['element_attack', '元素攻击'], ['element_resist', '元素抗性'],
  ['acid_attack', '酸毒攻击'], ['acid_resist', '酸毒抗性'],
];
const TIP_TYPE_NAME = {
  scout: '斥候类', fighting: '格斗类', ranged: '远程类', boat: '船只', cavalry: '骑兵类',
  infantry: '步兵类', beast: '野兽类', special_type: '特殊类', summon: '召唤物',
};
const TIP_QUALITY_NAME = { normal: '普通', good: '优秀', rare: '稀有', epic: '史诗', legend: '传说' };

export class TroopTooltip {
  constructor(scene, depth) {
    this.scene = scene;
    this.depth = depth;
    this.tip = null;
  }

  show(soldier, ptr) {
    this.hide();
    const scene = this.scene;
    const tmpl = MILITARY_UNIT[soldier?.name] ?? {};
    const ownStats = soldier?.stats && Object.keys(soldier.stats).length > 0;
    const stats = ownStats ? soldier.stats : (tmpl.basic_stats ?? {});
    const ability = { ...(tmpl.special_ability ?? {}), ...(soldier?.ability ?? {}) };
    const skills = Object.keys(ability).filter(k => ability[k]);

    const W = 320, pad = 12;
    const tip = scene.add.container(0, 0).setDepth(this.depth);
    const bg = scene.add.rectangle(0, 0, W, 10, 0x111122, 0.96).setOrigin(0, 0).setStrokeStyle(1, 0xb8963e, 1);
    tip.add(bg);

    let ty = pad;
    const addText = (x, text, style) => {
      const t = scene.add.text(x, ty, text, {
        padding: { top: 2 }, wordWrap: { width: W - pad - x, useAdvancedWrap: true }, lineSpacing: 3, ...style,
      }).setOrigin(0, 0);
      tip.add(t);
      return t;
    };

    // 标题：名称 Lv.x，下面一行兵种类型 / 品质
    const title = addText(pad, `${tmpl.name ?? soldier?.name ?? '兵组'}  Lv.${soldier?.level ?? 1}`,
      { fontSize: '16px', color: '#ffcc44', fontStyle: 'bold' });
    ty += title.height + 2;
    const sub = [TIP_TYPE_NAME[soldier?.type ?? tmpl.type], TIP_QUALITY_NAME[soldier?.quality ?? tmpl.quality]].filter(Boolean).join(' · ');
    if (sub) { const t = addText(pad, sub, { fontSize: '12px', color: '#9a9a9a' }); ty += t.height + 4; }

    // 属性：两列
    const list = [...TIP_STATS, ...TIP_ADV_STATS.filter(([k]) => getFinalStat(stats, k) > 0)];
    const colW = (W - pad * 2) / 2;
    for (let i = 0; i < list.length; i += 2) {
      let rowH = 0;
      [list[i], list[i + 1]].forEach((it, j) => {
        if (!it) return;
        const t = scene.add.text(pad + j * colW, ty, `${it[1]}  ${getFinalStat(stats, it[0])}`, {
          fontSize: '13px', color: '#e8e2d0', padding: { top: 2 },
        }).setOrigin(0, 0);
        tip.add(t);
        rowH = Math.max(rowH, t.height);
      });
      ty += rowH + 2;
    }

    // 技能：名称（被动标注）+ 描述
    ty += 6;
    const head = addText(pad, `技能（${skills.length}）`, { fontSize: '14px', color: '#e6c77a', fontStyle: 'bold' });
    ty += head.height + 3;
    if (skills.length === 0) {
      const t = addText(pad, '（没有技能）', { fontSize: '12px', color: '#9a9a9a' });
      ty += t.height + 2;
    }
    for (const k of skills) {
      const def = MILITARY_SKILL[k];
      const passive = def?.type === 'passive' ? '［被动］' : '';
      const cost = def?.cost?.mana ? `（魔力${def.cost.mana}）` : '';
      const n = addText(pad, `${def?.name ?? k}${passive}${cost}`, { fontSize: '13px', color: '#ffffff', fontStyle: 'bold' });
      ty += n.height + 1;
      if (def?.des) {
        const d = addText(pad + 10, def.des, { fontSize: '12px', color: '#bbbbbb' });
        ty += d.height + 4;
      }
    }

    const H = ty + pad - 4;
    bg.setSize(W, H);
    tip._w = W; tip._h = H;
    this.tip = tip;
    this.move(ptr);
  }

  move(ptr) {
    const tip = this.tip;
    if (!tip || !ptr) return;
    const { width, height } = this.scene.scale;
    let tx = ptr.x + 18, ty = ptr.y + 18;
    if (tx + tip._w > width - 8) tx = ptr.x - 18 - tip._w;
    if (ty + tip._h > height - 8) ty = height - 8 - tip._h;
    tip.setPosition(Math.max(8, tx), Math.max(8, ty));
  }

  hide() {
    if (this.tip) { this.tip.destroy(true); this.tip = null; }
  }
}

const DEPTH = 1800;
const BG_COLOR    = 0x0d0d1a;
const THEME_COLOR = 0xb8963e;
const MAX_PICK    = 5;

/**
 * DungeonSelector — 副本选兵面板
 *
 * 玩家从 saveData.military 中已拥有的兵组里选择至多 5 个出战，
 * 确认后启动 BattleSystem，对手固定为 DUNGEON[dungeonId] 定义的boss队伍。
 * 界面/交互流程完全参照 SimBattleSelector（模拟战斗选兵面板），
 * 唯一区别是对手数据来源和攻守方分配（见 _startBattle）。
 *
 * 暂时不做选关UI——固定自动应用第一关（dungeonId 默认为 '1'）。
 */
export class DungeonSelector {
  constructor(scene, saveData, dungeonId = '1', opts = {}) {
    this.onExit   = opts?.onExit ?? null; // 战斗结束/离开战斗后的回调（例如回到副本选关界面）
    this.scene    = scene;
    this.saveData = saveData;
    this.dungeonId = String(dungeonId);
    // opts.dungeonData：不走 DUNGEON 表的战斗（如【野蛮人入侵】的迎击蛮族），直接给关卡格式的数据；
    // 配合 opts.title / getBlockReason / actionKey / actionParams / closeConfirm / onBattleEnd 复用这套选兵 + 开战流程
    this.opts = opts ?? {};
    this.dungeonData = this.opts.dungeonData ?? DUNGEON[this.dungeonId];
    this.selected = new Set(); // 选中的 soldierId 集合
    this.troopTip = new TroopTooltip(scene, DEPTH + 50); // 鼠标放在兵组上时显示属性 / 技能

    if (!this.dungeonData) {
      console.error(`DungeonSelector: 找不到副本数据 DUNGEON['${this.dungeonId}']`);
      return;
    }

    this._build();
  }

  _build() {
    const { width, height } = this.scene.scale;

    this.overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.85)
      .setDepth(DEPTH).setInteractive();
    this.root = this.scene.add.container(0, 0).setDepth(DEPTH + 1);

    const bg = this.scene.add.rectangle(width / 2, height / 2, width, height, BG_COLOR, 0.97);
    this.root.add(bg);

    this.root.add(this.scene.add.text(width / 2, 34 + TOP_BAR_H, this.opts.title ?? `副本 · ${this.dungeonData.name} · 选择出战兵组`, {
      fontSize: '24px', color: '#f0e6cc', fontStyle: 'bold', fontFamily: 'serif', padding: { top: 4 },
    }).setOrigin(0.5));

    this.hintText = this.scene.add.text(width / 2, 66 + TOP_BAR_H, `已选择 0 / ${MAX_PICK}`, {
      fontSize: '15px', color: '#b8963e', padding: { top: 4 },
    }).setOrigin(0.5);
    this.root.add(this.hintText);

    // 关闭按钮
    const closeHit = this.scene.add.circle(width - 44, 34 + TOP_BAR_H, 20, 0, 0)
      .setInteractive({ useHandCursor: true });
    const closeTxt = this.scene.add.text(width - 44, 34 + TOP_BAR_H, '✕', {
      fontSize: '26px', color: '#ff4444', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    closeHit.on('pointerdown', () => {
      // 还没开战就退出选兵：同样回到上一级界面（副本选关），而不是直接回到军事行动界面
      const onExit = this.onExit;
      this.destroy();
      onExit?.();
    });
    this.root.add([closeHit, closeTxt]);

    this._buildTroopGrid(width, height);
    this._buildConfirmButton(width, height);
  }

  _buildTroopGrid(width, height) {
    const military = this.saveData.military ?? {};
    // 阵亡的兵组：只有 GM 能看到（显示为"阵亡"、不可选），普通玩家直接隐藏
    const entries   = Object.entries(military).filter(([, s]) => this.saveData.gm === true || !s?.dead);

    const cardW = 130, cardH = 150, gap = 16;
    const cols  = Math.max(1, Math.floor((width - 100) / (cardW + gap)));
    const startX = (width - (cols * cardW + (cols - 1) * gap)) / 2 + cardW / 2;
    const startY = 110 + TOP_BAR_H;

    this._cardMap = new Map(); // soldierId -> { cardBg }

    entries.forEach(([soldierId, soldier], i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (cardW + gap);
      const y = startY + row * (cardH + gap) + cardH / 2;

      this._buildTroopCard(soldierId, soldier, x, y, cardW, cardH);
    });
  }

  _buildTroopCard(soldierId, soldier, x, y, w, h) {
    const tmpl = MILITARY_UNIT[soldier.name] ?? {};
    const container = this.scene.add.container(x, y);

    const cardBg = this.scene.add.rectangle(0, 0, w, h, 0x1e1d2e, 0.95)
      .setStrokeStyle(2, 0x555544, 0.8)
      .setInteractive({ useHandCursor: true });
    container.add(cardBg);

    const imgKey = `soldier_${soldier.name}`;
    if (this.scene.textures.exists(imgKey)) {
      // 兵组大图缩小到卡片里：走 mip 纹理去锯齿（见 function.js addFittedImage）
      container.add(game.addFittedImage(this.scene, 0, -14, imgKey, w - 16, h - 50));
    } else {
      container.add(this.scene.add.text(0, -14, tmpl.name ?? soldier.name, {
        fontSize: '13px', color: '#8a7a5a', align: 'center', padding: { top: 4 },
        wordWrap: { width: w - 12 },
      }).setOrigin(0.5));
    }

    container.add(this.scene.add.text(0, h / 2 - 24, tmpl.name ?? soldier.name, {
      fontSize: '14px', color: '#f0e6cc', fontStyle: 'bold', padding: { top: 4 },
      wordWrap: { width: w - 12 },
    }).setOrigin(0.5));

    container.add(this.scene.add.text(0, h / 2 - 10, `Lv.${soldier.level ?? 1}`, {
      fontSize: '12px', color: '#b8963e', padding: { top: 4 },
    }).setOrigin(0.5));

    // 若兵组已在行动中（currentStatus 非空）或已阵亡（被野蛮人击败，见 gridPanel 迎击蛮族），不可选；
    // opts.disabledLabel(soldier) 可以再加别的不可选条件（返回卡片上显示的文字，例如迎击蛮族时移民星舟显示"行驶中"）
    const extraLabel = !soldier.dead && !soldier.currentStatus ? this.opts.disabledLabel?.(soldier) : null;
    const disabled = !!soldier.currentStatus || !!soldier.dead || !!extraLabel;
    if (disabled) {
      cardBg.setFillStyle(0x111111, 0.9);
      container.add(this.scene.add.text(0, 0, soldier.dead ? '阵亡' : (extraLabel || '行动中'), {
        fontSize: '13px', color: '#666666', padding: { top: 4 },
      }).setOrigin(0.5));
      cardBg.removeInteractive().setInteractive(); // 不能选（普通光标），但仍然可以悬浮查看属性
    } else {
      cardBg.on('pointerover', () => {
        if (!this.selected.has(soldierId)) cardBg.setStrokeStyle(2, 0xffd700, 1);
      });
      cardBg.on('pointerout', () => {
        if (!this.selected.has(soldierId)) cardBg.setStrokeStyle(2, 0x555544, 0.8);
      });
      cardBg.on('pointerdown', () => this._toggleSelect(soldierId, cardBg));
    }
    // 悬浮浮窗：属性 + 技能
    cardBg.on('pointerover', (ptr) => this.troopTip.show(soldier, ptr));
    cardBg.on('pointermove', (ptr) => this.troopTip.move(ptr));
    cardBg.on('pointerout', () => this.troopTip.hide());

    this.root.add(container);
    this._cardMap.set(soldierId, { cardBg });
  }

  _toggleSelect(soldierId, cardBg) {
    if (this.selected.has(soldierId)) {
      this.selected.delete(soldierId);
      cardBg.setStrokeStyle(2, 0x555544, 0.8);
      cardBg.setFillStyle(0x1e1d2e, 0.95);
    } else {
      if (this.selected.size >= MAX_PICK) {
        return; // 达到上限，忽略
      }
      this.selected.add(soldierId);
      cardBg.setStrokeStyle(2, 0xffd700, 1);
      cardBg.setFillStyle(0x2a2960, 0.95);
    }
    this.hintText.setText(`已选择 ${this.selected.size} / ${MAX_PICK}`);
    this._refreshConfirmBtn();
  }

  _buildConfirmButton(width, height) {
    const y = height - 50;
    const BW = 180, BH = 46;

    this.confirmBg = this.scene.add.image(width / 2, y, 'common_btn').setDisplaySize(BW, BH).setAlpha(0.5);
    this.confirmTxt = this.scene.add.text(width / 2, y, '确认出征', {
      fontSize: '18px', color: '#1a1200', fontStyle: 'bold', padding: { top: 4 },
    }).setOrigin(0.5);
    this.root.add([this.confirmBg, this.confirmTxt]);

    this._refreshConfirmBtn();
  }

  _refreshConfirmBtn() {
    const canConfirm = this.selected.size > 0;
    this.confirmBg.removeAllListeners();
    if (canConfirm) {
      this.confirmBg.setTexture('common_btn_green').setAlpha(1);
      this.confirmBg.setInteractive({ useHandCursor: true });
      this.confirmBg.on('pointerover',  () => this.confirmBg.setAlpha(0.8));
      this.confirmBg.on('pointerout',   () => this.confirmBg.setAlpha(1));
      this.confirmBg.on('pointerdown',  () => this.confirmBg.setAlpha(0.6));
      this.confirmBg.on('pointerup',    () => { this.confirmBg.setAlpha(1); this._startBattle(); });
    } else {
      this.confirmBg.setTexture('common_btn').setAlpha(0.5);
      this.confirmBg.disableInteractive();
    }
  }

  /**
   * 把副本数据（DUNGEON[dungeonId]）转换成 BattleSystem 能识别的 boss 阵营配置。
   *
   * - units 表里每个单位都没有对应的 MILITARY_UNIT 模板（battleSystem.js 的
   *   _createTroopInstance 会退回直接使用这里传入的 stats/ability/displayName/image
   *   等字段，见该方法的注释）。
   * - team 是站位顺序数组（元素是 units 的 key，可重复——同一个单位可以出场多次），
   *   数组下标0在战场上对应"离中线最近/最前排"（见 battleSystem.js
   *   _renderPersonRow 的站位计算，攻守双方下标0都是最靠前）。不过 BattleSystem
   *   在备战阶段（_sortArmies）还会再按 military_order 从大到小重新排一次序，
   *   dungeon.js 里 team 数组本身的排列顺序已经和各单位的 military_order 保持一致
   *   （顺位大的排在前面），所以这里按 team 原样构建即可，最终呈现的站位顺序
   *   自然和 team 描述的一致，不需要额外处理。
   * - init_buff 是boss开局自带的buff（true=永久，否则为持续轮次数），由
   *   battleSystem.js 的 _createTroopInstance/_buildInitBuffs 早于被动技能初始化
   *   （onGameStart 钩子）之前写入，这里只需要原样透传。
   * - position（'attack'/'defend'）决定boss站进攻方还是防守方，玩家永远站在
   *   boss的对面——因为进攻方在同顺位时会优先出手（见 battleSystem.js
   *   _compareByActionOrder），position 直接影响开局的出手优先级。
   */
  _buildBossPerson() {
    const dungeonData = this.dungeonData;
    const troops = dungeonData.team.map((unitKey, idx) => {
      const unitDef = dungeonData.units[unitKey];
      return {
        soldierId: `dungeon_${this.dungeonId}_${unitKey}_${idx}`,
        // name 仅用于 MILITARY_UNIT 模板查找（这里注定查不到）和 Phaser 纹理缓存 key，
        // 加上关卡+站位前缀，避免不同副本关卡即使复用相同的 unitKey（如都叫'1'/'2'）
        // 也会互相冲突（例如纹理缓存串图、instanceId 重复）。
        name: `dungeon_${this.dungeonId}_${unitKey}`,
        displayName: unitDef.name,
        image: unitDef.image,
        type: unitDef.type,
        level: 1,
        stats: { ...(unitDef.basic_stats ?? {}) },
        ability: { ...(unitDef.special_ability ?? {}) },
        equipments: { ...(unitDef.equipments ?? {}) },
        init_buff: { ...(unitDef.init_buff ?? {}) },
      };
    });

    return {
      id: `dungeon_${this.dungeonId}`,
      name: dungeonData.name,
      isPlayer: false,
      troops,
    };
  }

  _startBattle() {
    // 先占用一次军事行动（同时校验本回合挑战次数/行动条上限），占用失败不开战
    const opts = this.opts;
    const blockReason = opts.getBlockReason ? opts.getBlockReason(this.saveData) : getDungeonChallengeBlockReason(this.saveData);
    if (blockReason) {
      game.showTips(this.scene, blockReason);
      return;
    }
    const actionKey = opts.actionKey ?? `dungeon_${this.dungeonId}_${Date.now()}`;
    const actionType = opts.actionType ?? 'military'; // 占用哪种行动（迎击蛮族用 others）
    let added;
    if (opts.noActionLimit) {
      // 不受行动条上限限制（迎击蛮族：其他行动永远不会满），直接记进行动列表
      this.saveData.actionList ??= {};
      (this.saveData.actionList[actionType] ??= {})[actionKey] = opts.actionParams ?? {};
      saveSystem.save();
      added = true;
    } else {
      added = game.addAction(actionType, actionKey, opts.actionParams ?? { dungeonId: this.dungeonId });
    }
    if (!added) {
      game.showTips(this.scene, actionType === 'others' ? '其他行动数量超过上限' : '军事行动数量超过上限');
      return;
    }

    const military = this.saveData.military ?? {};

    // 玩家阵容：从已选中的 soldierId 里取出兵组数据（和 SimBattleSelector 完全一致）
    const playerTroops = [...this.selected].map(soldierId => ({
      soldierId,
      ...military[soldierId],
    }));

    const playerPerson = {
      id: 'player',
      name: this.saveData.name ?? '玩家',
      isPlayer: true,
      troops: playerTroops,
    };

    const bossPerson = this._buildBossPerson();
    const bossIsAttacker = this.dungeonData.position === 'attack';

    const onExit = this.onExit;
    const { saveData, dungeonId } = this;
    this.destroy();

    new BattleSystem(this.scene, this.saveData, {
      attackers: bossIsAttacker ? [bossPerson] : [playerPerson],
      defenders: bossIsAttacker ? [playerPerson] : [bossPerson],
      // 副本模式：点击右上角关闭时需要二级确认（战斗已分出胜负后关闭不再提示）
      closeConfirm: opts.closeConfirm ?? '离开战斗会消耗次数且失去奖励，是否继续？',
      // 战斗结束（结算面板关闭）或确认离开战斗后，回到副本选关界面而不是直接回到军事行动界面
      onExit,
      // 战斗分出胜负的瞬间：记录结果到行动列表条目；玩家胜利则该关通关次数+1（首次通关即解锁下一关），
      // 并直接发放通关奖励。返回的奖励文字会显示在结算面板上。
      onEnd: ({ battle, playerWon }) => {
        const entry = saveData.actionList?.[actionType]?.[actionKey];
        if (entry) entry.result = playerWon ? 'win' : 'lose';
        // 非副本战斗：结果交给调用方处理（返回的文字显示在结算面板上）
        if (opts.onBattleEnd) {
          const text = opts.onBattleEnd({ battle, playerWon, actionKey });
          saveSystem.save();
          return text ?? '';
        }
        let rewardText = '';
        if (playerWon) {
          markDungeonCleared(saveData, dungeonId);
          rewardText = grantDungeonReward(saveData, dungeonId);
        }
        saveSystem.save();
        return rewardText;
      },
    });
  }

  destroy() {
    this.troopTip?.hide();
    this.root?.destroy(true);
    this.overlay?.destroy();
  }
}