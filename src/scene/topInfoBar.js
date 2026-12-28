import * as Phaser from 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.js';
import { get } from '../system/i18n.js';
import { game } from '../system/function.js';
import { ERA, getNextEraMissions } from '../data/era.js';
import { getActiveEvents } from '../data/event.js';

import { Settings } from '../view/settings.js';

export class TopInfoBar {
  constructor(scene) {
    this.scene = scene;
    // 顶部资源条 + 下面一小行行动数量：常驻在界面最上方，科技树、军事行动、副本、商店、打造等界面（depth ≤ 1800）
    // 打开时也能看到，这些界面都把顶部 TOP_BAR_H 让给资源条（见 function.js）；进入战斗时由 BattleSystem 隐藏
    this.container = this.scene.add.container(0, 0);
    this.container.setDepth(1900);
    this.container.setScrollFactor(0);
    // 右侧时代任务面板：维持原来的层级（1000），不随顶部条一起提高
    this.missionContainer = this.scene.add.container(0, 0);
    this.missionContainer.setDepth(1000);
    this.missionContainer.setScrollFactor(0);

    this.resources = ['wealth', 'culture', 'food', 'mine', 'magic', 'population'];
    this.resourceTexts = {};

    this.initTooltip();
    this.initUI();
    this.refresh();
  }

  // 初始化悬浮窗
  initTooltip() {
    this.tooltip = this.scene.add.container(0, 0);
    this.tooltip.setDepth(1901);
    this.tooltip.setScrollFactor(0);
    this.tooltip.setVisible(false);

    // 悬浮窗背景
    this.tooltipBg = this.scene.add.rectangle(0, 0, 180, 60, 0x222222, 0.9).setOrigin(0, 0.5);
    this.tooltipBg.setStrokeStyle(2, 0x555555);

    // 左侧图标
    this.tooltipIcon = this.scene.add.image(30, 0, 'icon_culture');

    // 右上方名字
    this.tooltipTitle = this.scene.add.text(60, -18, '名称', {
      fontSize: '16px', color: '#ffffff', fontFamily: 'Arial', fontStyle: 'bold'
    }).setOrigin(0, 0);

    // 右下方实际数量
    this.tooltipValue = this.scene.add.text(60, 4, '当前数量：0', {
      fontSize: '14px', color: '#aaaaaa', fontFamily: 'Arial'
    }).setOrigin(0, 0);

    // 新增：回合收入
    this.tooltipIncome = this.scene.add.text(60, 24, '回合收入：0', {
      fontSize: '14px', color: '#aaaaaa', fontFamily: 'Arial'
    }).setOrigin(0, 0);

    // 回合消耗（驻扎人口的每回合资源消耗；为 0 时整行不显示）
    this.tooltipConsume = this.scene.add.text(60, 44, '回合消耗：0', {
      fontSize: '14px', color: '#ff8a80', fontFamily: 'Arial'
    }).setOrigin(0, 0);
    this.tooltipConsume.setVisible(false);

    // 人口浮窗最下面的蓝色注释（只在人口浮窗显示）
    this.tooltipNotes = this.scene.add.text(60, 26, '普通人口：消耗资源并提供财富等税收\n驻扎人口：驻扎在区域或建筑以维持功能', {
      fontSize: '13px', color: '#6ab0ff', fontFamily: 'Arial', lineSpacing: 4
    }).setOrigin(0, 0);
    this.tooltipNotes.setVisible(false);

    this.tooltip.add([this.tooltipBg, this.tooltipIcon, this.tooltipTitle, this.tooltipValue, this.tooltipIncome, this.tooltipConsume, this.tooltipNotes]);
  }

  initUI() {
    const startY = 20;
    const startX = 25;   // 第一个图标的中心点 X 坐标
    const spacing = 110; // 每个资源板块占用的总宽度

    // 获取屏幕宽度
    const screenWidth = this.scene.scale.width;

    // 半透明黑色背景条
    const bg = this.scene.add.rectangle(
      0,
      startY,
      screenWidth,
      40,
      0x000000,
      0.5
    ).setOrigin(0, 0.5);
    this.container.add(bg);

    // ================== 左侧资源 ==================
    this.resources.forEach((res, index) => {
      const currentX = startX + (index * spacing);

      // 添加图标
      const icon = this.scene.add.image(currentX, startY, `icon_${res}`);
      icon.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      const maxDim = Math.max(icon.width, icon.height) || 1;
      icon.setScale(26 / maxDim);

      // 给图标绑定交互事件
      icon.setInteractive({ useHandCursor: true });
      icon.on('pointerover', (pointer) => this.showTooltip(res, pointer));
      icon.on('pointermove', (pointer) => this.moveTooltip(pointer));
      icon.on('pointerout', () => this.hideTooltip());

      this.container.add(icon);

      // 添加文本
      const textCenterX = currentX + (spacing / 2) - 5;

      const text = this.scene.add.text(textCenterX, startY, '0', {
        fontSize: '18px',
        color: '#ffffff',
        fontFamily: 'Arial',
        fontStyle: 'bold'
      }).setOrigin(0.5, 0.5);

      this.container.add(text);
      this.resourceTexts[res] = text;
    });

    // ================== 右侧 ==================

    // 时代文本
    this.eraText = this.scene.add.text(0, startY, '', {
      fontSize: '18px',
      color: '#ffd700',
      fontFamily: 'Arial',
      fontStyle: 'bold'
    }).setOrigin(1, 0.5);

    // 轮次数值
    this.turnValueText = this.scene.add.text(0, startY, '1', {
      fontSize: '18px',
      color: '#ffffff',
      fontFamily: 'Arial',
      fontStyle: 'bold',
      fixedWidth: 45,
      align: 'center'
    }).setOrigin(0.5, 0.5);

    // 回合标签文本
    this.turnLabelText = this.scene.add.text(0, startY, '回合', {
      fontSize: '18px',
      color: '#ffffff',
      fontFamily: 'Arial',
      fontStyle: 'bold'
    }).setOrigin(1, 0.5);

    // 新增：设置按钮
    this.settingsBtn = this.scene.add.image(0, startY, 'settings_btn').setOrigin(1, 0.5);
    // 确保点击事件只发生在非透明部分 (pixelPerfect)
    this.settingsBtn.setInteractive({ useHandCursor: true, pixelPerfect: true });
    this.settingsBtn.on('pointerdown', (p, lx, ly, e) => {
      if (e) e.stopPropagation();
      new Settings(this.scene); // 打开设置界面
    });

    this.container.add([this.eraText, this.turnValueText, this.turnLabelText, this.settingsBtn]);

    // ================== 资源条左下方：行动数量（军 已用/上限　民 已用/上限）==================
    const actBg = this.scene.add.graphics();
    actBg.fillStyle(0x000000, 0.5).fillRoundedRect(0, startY + 20, 170, 24, { tl: 0, tr: 0, bl: 0, br: 10 });
    this.actionText = this.scene.add.text(12, startY + 32, '', {
      fontSize: '14px', color: '#ffffff', fontFamily: 'Arial', fontStyle: 'bold', padding: { top: 2 },
    }).setOrigin(0, 0.5);
    this.container.add([actBg, this.actionText]);
    this._actionBg = actBg;
    // 行动条在很多地方增减（加入行动、回合结算清空…），这里定时检查一下，数字有变化才重绘
    this._actionTimer = this.scene.time.addEvent({ delay: 250, loop: true, callback: () => this.refreshActionCount() });
    this.refreshActionCount();

    this.initMissionPanel();
  }

  // ================== 时代任务面板 ==================
  // 位于顶部条的右下角（屏幕右上方，紧贴顶部条下沿）：黑色半透明方板，四角均为圆角，
  // 显示"进入下一个时代"需要完成的任务。面板大小固定，按行显示（放得下几行就显示几行，
  // 一条任务可以只显示前几行），内容超出时鼠标移到面板上用滚轮滚动查看（一次滚一行）。
  // 未完成的任务是灰白色文字，完成的是绿色。
  // 面板内容【只在回合结算时】更新（gameScene 的 TURN_FINALISED 里，先更新面板、再结算
  // 时代晋升），所以平时 refresh() 不会重新判断任务；只有第一次显示时会初始化一次。
  initMissionPanel() {
    const screenWidth = this.scene.scale.width;
    const W = 270;
    const HEADER_H = 32;
    const ROW_H = 26;
    const VISIBLE_ROWS = 3;
    const PAD_BOTTOM = 8;
    const H = HEADER_H + ROW_H * VISIBLE_ROWS + PAD_BOTTOM;
    const x0 = screenWidth - W;
    const y0 = 40; // 顶部条的下沿

    this.missionLayout = { W, H, x0, y0, HEADER_H, ROW_H, VISIBLE_ROWS };
    this.missionData = [];   // [{ info, done }]
    this.missionScroll = 0;  // 当前显示的第一行的下标（按换行后的行计）
    this.missionRowTexts = [];
    this._missionInited = false;

    // 背景：四个角都是圆角
    const panelBg = this.scene.add.graphics();
    panelBg.fillStyle(0x000000, 0.5);
    panelBg.fillRoundedRect(x0, y0, W, H, 12);
    this.missionContainer.add(panelBg);

    // 标题（进入哪个时代）
    this.missionTitle = this.scene.add.text(x0 + W / 2, y0 + HEADER_H / 2 + 2, '', {
      fontSize: '14px', color: '#d4af6a', fontFamily: 'Arial', fontStyle: 'bold', padding: { top: 2 },
    }).setOrigin(0.5, 0.5);
    this.missionContainer.add(this.missionTitle);

    // 滚动条（内容超出可视区域时才显示；可以拖动滑块，也可以点击轨道）
    const trackY = y0 + HEADER_H;
    const trackH = ROW_H * VISIBLE_ROWS;
    this.missionTrack = this.scene.add.rectangle(screenWidth - 7, trackY, 4, trackH, 0xffffff, 0.15).setOrigin(0.5, 0);
    this.missionThumb = this.scene.add.rectangle(screenWidth - 7, trackY, 4, 20, 0xffffff, 0.6).setOrigin(0.5, 0);
    this.missionTrack.setVisible(false);
    this.missionThumb.setVisible(false);
    this.missionContainer.add([this.missionTrack, this.missionThumb]);

    // 面板命中区：鼠标在面板上时挡住地图的滚轮缩放/拖拽，让滚轮只用来滚动任务
    const hit = this.scene.add.rectangle(x0, y0, W, H, 0xffffff, 0).setOrigin(0, 0).setInteractive();
    hit.on('pointerover', () => {
      const mv = this.scene.mapView;
      if (mv && mv.interactionEnabled) {
        mv.disableInteraction();
        this._missionMapLocked = true;
      }
    });
    hit.on('pointerout', () => { if (!this._missionDragging) this._releaseMissionMapLock(); });
    this.missionContainer.add(hit);

    // 滚动条支持拖拽：拖动滑块按位置比例滚动（以行为单位吸附）；点击轨道直接跳到对应位置。
    // 滑块 / 轨道只有 4px 宽，命中区左右各放宽 6px 方便抓取；
    // 必须放到面板命中区（hit）上层，否则点击会被 hit 挡住。
    const grabHit = (w, h) => new Phaser.Geom.Rectangle(-6, 0, w + 12, h);
    this.missionTrack.setInteractive({ hitArea: grabHit(4, trackH), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
    this.missionThumb.setInteractive({ hitArea: grabHit(4, 20), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true, draggable: true });
    this.scene.input.setDraggable(this.missionThumb);
    this.missionContainer.bringToTop(this.missionTrack);
    this.missionContainer.bringToTop(this.missionThumb);

    // 指针的 y → 滚动位置（行下标）：thumbTopY 是滑块顶部要放到的 y
    const scrollToThumbTop = (thumbTopY) => {
      const thumbH = this.missionThumb.displayHeight;
      const range = trackH - thumbH;
      const ratio = range > 0 ? Phaser.Math.Clamp((thumbTopY - trackY) / range, 0, 1) : 0;
      const next = Math.round(ratio * (this.missionMaxScroll ?? 0));
      if (next !== this.missionScroll) {
        this.missionScroll = next;
        this.renderMissionRows();
      }
    };
    let grabOffset = 0; // 按下时指针相对滑块顶部的偏移，拖动时保持不变，避免滑块跳动
    this.missionThumb.on('dragstart', (pointer) => {
      this._missionDragging = true;
      grabOffset = pointer.y - this.missionThumb.y;
    });
    this.missionThumb.on('drag', (pointer) => scrollToThumbTop(pointer.y - grabOffset));
    this.missionThumb.on('dragend', (pointer) => {
      this._missionDragging = false;
      // 松手时指针已经不在面板上，恢复地图交互
      const { x0, y0, W, H } = this.missionLayout;
      if (pointer.x < x0 || pointer.x > x0 + W || pointer.y < y0 || pointer.y > y0 + H) this._releaseMissionMapLock();
    });
    this.missionTrack.on('pointerdown', (pointer) => {
      scrollToThumbTop(pointer.y - this.missionThumb.displayHeight / 2); // 点哪里，滑块中心就到哪里
    });

    this._onMissionWheel = (pointer, gameObjects, dx, dy) => {
      const { x0, y0, W, H } = this.missionLayout;
      if (pointer.x < x0 || pointer.x > x0 + W || pointer.y < y0 || pointer.y > y0 + H) return;
      this.scrollMission(dy > 0 ? 1 : -1);
    };
    this.scene.input.on('wheel', this._onMissionWheel);
  }

  /** 鼠标离开面板后，恢复被面板临时关掉的地图交互 */
  _releaseMissionMapLock() {
    if (!this._missionMapLocked) return;
    this._missionMapLocked = false;
    this.scene.mapView?.enableInteraction();
  }

  /**
   * 重新读取"下一个时代"的任务完成情况并刷新面板（和回合末晋升判断用的是同一个
   * getNextEraMissions，保证面板显示和实际晋升条件一致）。
   */
  refreshMissionPanel() {
    const saveData = this.scene.saveData;
    if (!saveData || !this.missionLayout) return;
    this._missionInited = true;

    const info = getNextEraMissions(saveData, this.scene);
    if (!info) {
      this.missionTitle.setText('已是最后一个时代');
      this.missionData = [];
    } else if (info.missions.length === 0) {
      this.missionTitle.setText(`进入【${info.nextEra.name}】`);
      this.missionData = [];
    } else {
      this.missionTitle.setText(`进入【${info.nextEra.name}】`);
      this.missionData = info.missions;
    }
    this.missionScroll = 0;
    this.renderMissionRows();
    this.refreshEventPanel();
  }

  // ================== 事件面板 ==================
  // 时代任务面板正下方，宽度相同：显示正在进行的事件（data/event.js 的 EVENT，isActive 为 true 的），
  // 每个事件显示名字、说明、状态行；没有进行中的事件时不显示。
  // 回合结算时随任务面板一起刷新；迎击蛮族、GM 触发事件之后也会刷新。
  refreshEventPanel() {
    const saveData = this.scene.saveData;
    if (!saveData || !this.missionLayout) return;
    this.eventObjs?.forEach(o => o.destroy());
    this.eventObjs = [];

    const neighborsFn = (id) => this.scene.mapView?.getGridNeighbors(id) ?? [];
    const events = getActiveEvents(saveData, neighborsFn);
    if (events.length === 0) return;

    const { W, H, x0, y0 } = this.missionLayout;
    const top = y0 + H + 6;
    const PAD = 10, LINE_H = 17;
    const maxW = W - PAD * 2;
    const style = { fontSize: '13px', fontFamily: 'Arial', padding: { top: 2 } };

    const rows = [];
    let y = 0;
    events.forEach((ev, i) => {
      if (i > 0) y += 8; // 事件之间空一点
      rows.push({ text: ev.name, y, color: '#ff8a50', bold: true });
      y += LINE_H + 2;
      for (const line of this._wrapMissionText(ev.info, maxW, style)) {
        rows.push({ text: line, y, color: '#c8c8c8' });
        y += LINE_H;
      }
      if (ev.status.length) y += 4;
      for (const s of ev.status) {
        for (const line of this._wrapMissionText(s, maxW, style)) {
          rows.push({ text: line, y, color: '#ffb74d' });
          y += LINE_H;
        }
      }
    });

    const HEADER_H = 28;
    const panelH = HEADER_H + y + 8;
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x000000, 0.5);
    bg.fillRoundedRect(x0, top, W, panelH, 12);
    // 命中区：挡住面板下面的地图点击
    const hit = this.scene.add.rectangle(x0, top, W, panelH, 0xffffff, 0).setOrigin(0, 0).setInteractive();
    const title = this.scene.add.text(x0 + W / 2, top + HEADER_H / 2 + 2, '事件', {
      fontSize: '14px', color: '#d4af6a', fontFamily: 'Arial', fontStyle: 'bold', padding: { top: 2 },
    }).setOrigin(0.5, 0.5);
    this.eventObjs.push(bg, hit, title);
    for (const r of rows) {
      this.eventObjs.push(this.scene.add.text(x0 + PAD, top + HEADER_H + r.y, r.text, {
        ...style, color: r.color, fontStyle: r.bold ? 'bold' : 'normal',
      }).setOrigin(0, 0));
    }
    this.missionContainer.add(this.eventObjs);
  }

  scrollMission(step) {
    const next = Phaser.Math.Clamp(this.missionScroll + step, 0, this.missionMaxScroll ?? 0);
    if (next === this.missionScroll) return;
    this.missionScroll = next;
    this.renderMissionRows();
  }

  /**
   * 手动按像素宽度给文字换行（Phaser 的 wordWrap 不会在中文字符之间断行）。
   * 避头：下一个字符是句号、逗号、右括号这类标点时不在它前面断开。
   */
  _wrapMissionText(text, maxW, style, tail = '') {
    const NO_HEAD = '，。、；：！？）》」』】”’,.;:!?)]}…—·～~';
    const NO_TAIL = '（《「『【“‘([{';
    if (!this._missionMeasure) {
      this._missionMeasure = this.scene.add.text(0, 0, '', style).setVisible(false);
    }
    const m = this._missionMeasure;
    const lines = [];
    let line = '';
    for (const ch of text) {
      const candidate = line + ch;
      m.setText(candidate);
      if (line !== '' && m.width > maxW && !NO_HEAD.includes(ch)) {
        // 避尾：行尾不能是左括号之类，连同它一起挪到下一行
        if (NO_TAIL.includes(line[line.length - 1]) && line.length > 1) {
          lines.push(line.slice(0, -1));
          line = line[line.length - 1] + ch;
        } else {
          lines.push(line);
          line = ch;
        }
      } else {
        line = candidate;
      }
    }
    // 末尾的完成度（x/y）作为整体：当前行放得下就跟在后面，放不下就单独占一行，不拆开
    if (tail) {
      m.setText(line + tail);
      if (line !== '' && m.width > maxW) {
        lines.push(line);
        line = tail;
      } else {
        line += tail;
      }
    }
    if (line !== '') lines.push(line);
    return lines;
  }

  /**
   * 排版任务：每条任务按宽度自动换行，再把所有任务"摊平"成一行一行（每行记住属于哪条任务、
   * 在整体内容里的 y 位置）。面板按【行】显示和滚动：可视区域能放下几行就显示几行，
   * 一条任务没显示完的部分（例如第 2 条的第 2 行）留到滚动后再看，不会因为整条放不下就整条不显示。
   * 滚轮一次滚一行。
   */
  _layoutMissions() {
    const { W, ROW_H, VISIBLE_ROWS } = this.missionLayout;
    const areaH = ROW_H * VISIBLE_ROWS;
    const style = { fontSize: '14px', fontFamily: 'Arial', padding: { top: 2 } };
    const LINE_H = 18, GAP = 8;

    const build = (maxW) => {
      const rows = [];
      let y = 0;
      this.missionData.forEach((m, idx) => {
        const lines = this._wrapMissionText(`${idx + 1}. ${m.info}`, maxW, style, `（${m.current}/${m.target}）`);
        lines.forEach((text, li) => rows.push({ text, done: m.done, y: y + li * LINE_H }));
        y += lines.length * LINE_H + GAP;
      });
      const contentH = rows.length ? rows[rows.length - 1].y + LINE_H : 0; // 最后一行的底部
      return { rows, contentH };
    };

    // 先按没有滚动条的宽度排版，装不下再按有滚动条的宽度重排
    let layout = build(W - 20 - 16);
    const needBar = layout.contentH > areaH;
    if (needBar) layout = build(W - 20 - 22);

    // 最大滚动位置（行下标）：从这一行开始往后的内容能全部装进可视区域的最小下标
    const { rows, contentH } = layout;
    let maxScroll = 0;
    if (needBar) {
      maxScroll = rows.findIndex(r => contentH - r.y <= areaH);
      if (maxScroll < 0) maxScroll = Math.max(0, rows.length - 1);
    }

    this.missionRows = rows;
    this.missionNeedBar = needBar;
    this.missionMaxScroll = maxScroll;
    this.missionTotalH = contentH;
    this.missionLineH = LINE_H;
    this.missionTextStyle = style;
  }

  /** 按当前滚动位置（行下标）画出任务：从第 missionScroll 行开始往下排，完整放得下的行都显示 */
  renderMissionRows() {
    const { x0, y0, HEADER_H, ROW_H, VISIBLE_ROWS } = this.missionLayout;
    this.missionRowTexts.forEach(t => t.destroy());
    this.missionRowTexts = [];

    this._layoutMissions();
    this.missionScroll = Math.min(this.missionScroll, this.missionMaxScroll);

    const areaH = ROW_H * VISIBLE_ROWS;
    const areaTop = y0 + HEADER_H;
    const rows = this.missionRows;

    if (rows.length === 0) {
      const empty = this.scene.add.text(x0 + 20, areaTop + 4, '暂无任务', {
        fontSize: '14px', color: '#9a9a9a', fontFamily: 'Arial', padding: { top: 2 },
      }).setOrigin(0, 0);
      this.missionContainer.add(empty);
      this.missionRowTexts.push(empty);
    }

    const scrollY = rows[this.missionScroll]?.y ?? 0;
    for (let i = this.missionScroll; i < rows.length; i++) {
      const r = rows[i];
      const top = r.y - scrollY;
      // 第一行无论如何都显示；之后只显示完整放得下的行
      if (i > this.missionScroll && top + this.missionLineH > areaH) break;
      const t = this.scene.add.text(x0 + 20, areaTop + top + 3, r.text, {
        ...this.missionTextStyle,
        color: r.done ? '#4cd964' : '#c8c8c8',   // 完成：绿色；未完成：灰白色
      }).setOrigin(0, 0);
      this.missionContainer.add(t);
      this.missionRowTexts.push(t);
    }

    // 滚动条
    const needBar = this.missionNeedBar;
    this.missionTrack.setVisible(needBar);
    this.missionThumb.setVisible(needBar);
    if (needBar) {
      const thumbH = Math.max(16, areaH * areaH / this.missionTotalH);
      const ratio = this.missionMaxScroll > 0 ? this.missionScroll / this.missionMaxScroll : 0;
      this.missionThumb.setScale(1, thumbH / 20); // 初始高度 20，用缩放调整滑块高度
      this.missionThumb.y = areaTop + (areaH - thumbH) * ratio;
    }
  }

  formatDisplayValue(val) {
    return val > 999 ? '999+' : val.toString();
  }

  getResourceValue(key) {
    if (!this.scene.saveData) return 0;

    // 人口：汇总地图上所有格点的 gn.population 之和
    if (key === 'population') {
      const grids = this.scene.saveData.map?.grids;
      if (!grids) return 0;
      return Object.values(grids).reduce((sum, gn) => sum + (gn.population || 0), 0);
    }

    return this.scene.saveData.resource?.[key] || 0;
  }

  getProcessData() {
    if (!this.scene.saveData || !this.scene.saveData.process) {
      return { era: 'primitive', turn: 1 };
    }
    return this.scene.saveData.process;
  }

  /** 显示 / 隐藏顶部资源条（战斗时隐藏，见 battleSystem.js）；右侧任务面板不受影响（本来就在战斗界面下面） */
  setBarVisible(visible) {
    this.container.setVisible(visible);
    if (!visible) this.hideTooltip();
  }

  /** 刷新"军 X/Y　民 X/Y"：X = 本回合已用的行动数，Y = 行动上限（get.actionNum） */
  refreshActionCount() {
    const data = this.scene.saveData;
    if (!this.actionText || !data) return;
    let text = '';
    try {
      const max = get.actionNum(data);
      const used = (k) => Object.keys(data.actionList?.[k] ?? {}).length;
      text = `军 ${used('military')}/${max.military}　民 ${used('civil')}/${max.civil}`;
    } catch (e) {
      return;
    }
    if (text === this._actionTextCache) return;
    this._actionTextCache = text;
    this.actionText.setText(text);
    // 底板宽度跟着文字走
    const w = this.actionText.width + 26;
    this._actionBg.clear().fillStyle(0x000000, 0.5).fillRoundedRect(0, 40, w, 24, { tl: 0, tr: 0, bl: 0, br: 10 });
  }

  refresh() {
    this.refreshActionCount();
    // 刷新左侧资源数值
    this.resources.forEach(res => {
      if (this.resourceTexts[res]) {
        const actualValue = this.getResourceValue(res);
        this.resourceTexts[res].setText(this.formatDisplayValue(actualValue));

        if (this.tooltip.visible && this.currentHoverRes === res) {
          this.updateTooltipContent(res, actualValue);
        }
      }
    });

    // 刷新右侧时代和回合
    const processData = this.getProcessData();
    const currentEraStr = ERA[processData.era].name;
    const currentTurn = processData.turn || 1;

    // 设置文字
    this.eraText.setText(currentEraStr);
    this.turnValueText.setText(currentTurn.toString());

    const screenWidth = this.scene.scale.width;

    // 时代文本贴住右侧留白
    this.eraText.setX(screenWidth - 20);

    // 时代文本的左边缘坐标
    const eraLeftEdge = this.eraText.x - this.eraText.width;

    // 回合
    const turnValueCenter = eraLeftEdge - 15 - (45 / 2);
    this.turnValueText.setX(turnValueCenter);

    const turnLabelRightEdge = turnValueCenter - (45 / 2) - 5;
    this.turnLabelText.setX(turnLabelRightEdge);

    // 新增：计算设置按钮的位置（贴在“回合”文本的左侧）
    const turnLabelLeftEdge = this.turnLabelText.x - this.turnLabelText.width;
    this.settingsBtn.setX(turnLabelLeftEdge - 20); // 间隔 20px

    // 新增：自动等比例缩放按钮，让其最高不要超过 30px，适配背景条的 40px 高度
    if (this.settingsBtn.texture.key !== '__DEFAULT') {
      const maxDim = Math.max(this.settingsBtn.width, this.settingsBtn.height) || 1;
      this.settingsBtn.setScale(28 / maxDim);
    }

    // 时代任务面板：第一次拿到存档数据时初始化一次；之后只在回合结算时更新（见 refreshMissionPanel）
    if (!this._missionInited && this.scene.saveData) {
      this.refreshMissionPanel();
    }
  }

  updateTooltipContent(resKey, actualValue) {
    this.tooltipIcon.setTexture(`icon_${resKey}`);
    const maxDim = Math.max(this.tooltipIcon.width, this.tooltipIcon.height) || 1;
    this.tooltipIcon.setScale(32 / maxDim);

    this.tooltipTitle.setText(get.translation(resKey));
    // 人口：额外显示被驻扎锁定的人口（它们依旧算在总人口里，只是不能被消耗、不产生人头税）
    let lockedPop = 0;
    if (resKey === 'population') {
      const sd = this.scene.saveData;
      for (const [gid, gn] of Object.entries(sd?.map?.grids ?? {})) {
        if (gn?.isMain) lockedPop += game.getGarrisonLocked(sd, gid).total;
      }
    }
    this.tooltipValue.setText(`当前数量：${actualValue}${lockedPop > 0 ? `（驻扎 ${lockedPop}）` : ''}`);

    let maxTextWidth = Math.max(this.tooltipTitle.width, this.tooltipValue.width);
    let bgHeight = 60;

    // 判断是否为人口，人口不显示回合收入
    if (resKey === 'population') {
      this.tooltipIncome.setVisible(false);
      this.tooltipConsume.setVisible(false);
      // 名称、数量下面加两行蓝色注释，整体居中
      this.tooltipNotes.setVisible(true);
      maxTextWidth = Math.max(maxTextWidth, this.tooltipNotes.width);
      const notesH = this.tooltipNotes.height;
      const totalH = 18 + 4 + 18 + 8 + notesH;  // 名称 + 间距 + 数量 + 间距 + 注释
      const top = -totalH / 2;
      this.tooltipTitle.setY(top);
      this.tooltipValue.setY(top + 22);
      this.tooltipNotes.setY(top + 48);
      bgHeight = Math.ceil(totalH + 24);
    } else {
      this.tooltipNotes.setVisible(false);
      const incomeValue = this.getResourceValue(resKey + '_income');
      this.tooltipIncome.setText(`回合收入：${incomeValue}`);
      this.tooltipIncome.setVisible(true);
      maxTextWidth = Math.max(maxTextWidth, this.tooltipIncome.width);

      // 回合消耗：驻扎人口 + 人口消耗每回合要付的资源（和区域 / 建筑的回合收入同一套结算，见 gameScene 第 3.8 步）。
      // 这种资源没有消耗（0）时不显示这一行。
      // 另外加上人口消耗：每个交人头税的人口消耗一份种族繁育单价（见 gameScene 第 3.9 步），这里显示满额应付数。
      const consume = (game.getGarrisonUpkeepTotal(this.scene.saveData).total[resKey] ?? 0)
        + (game.getPopulationUpkeepTotal(this.scene.saveData)[resKey] ?? 0);
      if (consume > 0) {
        this.tooltipConsume.setText(`回合消耗：${consume}`);
        this.tooltipConsume.setVisible(true);
        maxTextWidth = Math.max(maxTextWidth, this.tooltipConsume.width);

        // 四行字整体居中
        this.tooltipTitle.setY(-40);
        this.tooltipValue.setY(-18);
        this.tooltipIncome.setY(4);
        this.tooltipConsume.setY(26);
        bgHeight = 92;
      } else {
        this.tooltipConsume.setVisible(false);

        // 三行字整体居中显示
        this.tooltipTitle.setY(-26);
        this.tooltipValue.setY(-4);
        this.tooltipIncome.setY(16);
        bgHeight = 68;
      }
    }

    // 动态计算悬浮窗宽度
    const calculatedWidth = 60 + maxTextWidth + 20;
    const finalWidth = Math.max(180, calculatedWidth);

    // 让边框跟随新长度和高度
    this.tooltipBg.width = finalWidth;
    this.tooltipBg.height = bgHeight;
    this._tooltipH = bgHeight; // moveTooltip 用来保证浮窗顶部不超出屏幕
    if (this.tooltipBg.geom) {
      this.tooltipBg.geom.width = finalWidth;
      this.tooltipBg.geom.height = bgHeight;
      this.tooltipBg.updateData();
    }
    // 关键：矩形的原点偏移（origin 0, 0.5 → 高度的一半）是按旧高度缓存的，只改 height 不会刷新，
    // 高度变大后背景会整体往下偏、文字就“歪”到边框外；这里手动刷新一次显示原点，让背景始终以 y=0 为垂直中心。
    this.tooltipBg.updateDisplayOrigin?.();
  }

  showTooltip(resKey, pointer) {
    this.currentHoverRes = resKey;
    const actualValue = this.getResourceValue(resKey);

    this.updateTooltipContent(resKey, actualValue);

    this.tooltip.setVisible(true);
    this.moveTooltip(pointer);
  }

  moveTooltip(pointer) {
    // 浮窗是以 y 为垂直中心（背景 origin 0, 0.5），内容多时会往上超出屏幕：
    // 保证浮窗顶部离屏幕上沿至少 TOP_MARGIN，放不下就整体往下挪
    const TOP_MARGIN = 8;
    const halfH = (this._tooltipH ?? 60) / 2;
    this.tooltip.setPosition(pointer.x + 20, Math.max(pointer.y + 20, halfH + TOP_MARGIN));
  }

  hideTooltip() {
    this.currentHoverRes = null;
    this.tooltip.setVisible(false);
  }

  destroy() {
    if (this._onMissionWheel) this.scene.input.off('wheel', this._onMissionWheel);
    this._releaseMissionMapLock();
    if (this._missionMeasure) this._missionMeasure.destroy();
    this._actionTimer?.remove();
    this.container.destroy();
    this.missionContainer.destroy();
    this.tooltip.destroy();
  }
}