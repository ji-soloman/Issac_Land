/**
 * 存档快照导出 / 读取（时代存档）
 *
 * 非 GM 玩家每次进入新时代时，自动把当前存档打包成一份加密的 txt 下载下来（见 gameScene.checkEraPromotion）；
 * GM 在左下角 GM 面板点【读取玩家存档】上传这份 txt，就能查看对方当时的状态。
 *
 * 文件格式（纯文本）：
 *   第 1 行：HUANYOU-SAVE-1（文件标识）
 *   第 2 行起：Base64（每行 76 个字符），内容是 [16 字节随机数 iv][32 字节校验码 mac][密文]
 *
 * 加密方式（纯 JS 实现，不依赖浏览器的 crypto.subtle，http / 局域网打开游戏也能用）：
 *   密文 = 明文(UTF-8 的 JSON) XOR 密钥流，密钥流 = SHA-256(密钥 + iv + 块序号) 逐块拼接
 *   校验码 = SHA-256(密钥 + SHA-256(密钥 + iv + 密文))
 * 读取时先核对校验码：文件里任何一个字被改过，校验都会失败，读取时直接提示"文件被修改过"。
 *
 * 注意：密钥写在游戏代码里，只能防止玩家直接打开 txt 改数值；懂编程、去翻游戏源码的人理论上仍然可以伪造。
 * 想换密钥直接改 SECRET（换了以后，旧密钥导出的文件就读不了了）。
 */

const MAGIC = 'HUANYOU-SAVE-1';
const SECRET = '幻游·时代存档·请勿修改·HY2026';

// ── SHA-256（纯 JS）─────────────────────────────────────────────
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** SHA-256：输入 Uint8Array，返回 32 字节 Uint8Array */
function sha256(bytes) {
  const len = bytes.length;
  const bitLen = len * 8;
  const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
  view.setUint32(padded.length - 4, bitLen >>> 0);

  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const w15 = W[i - 15], w2 = W[i - 2];
      const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
      const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) ov.setUint32(i * 4, H[i]);
  return out;
}

// ── 工具 ────────────────────────────────────────────────────────
const enc = new TextEncoder();
const dec = new TextDecoder();
const KEY = enc.encode(SECRET);

function concat(...parts) {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function randomBytes(n) {
  const out = new Uint8Array(n);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(out);
  else for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
  return out;
}

/** 密钥流异或：data XOR (SHA-256(KEY + iv + 块序号) 逐块拼接)，加密解密是同一个操作 */
function xorStream(data, iv) {
  const out = new Uint8Array(data.length);
  const counter = new Uint8Array(4);
  const cv = new DataView(counter.buffer);
  for (let block = 0, off = 0; off < data.length; block++, off += 32) {
    cv.setUint32(0, block);
    const ks = sha256(concat(KEY, iv, counter));
    const n = Math.min(32, data.length - off);
    for (let i = 0; i < n; i++) out[off + i] = data[off + i] ^ ks[i];
  }
  return out;
}

function calcMac(iv, cipher) {
  return sha256(concat(KEY, sha256(concat(KEY, iv, cipher))));
}

function toBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function fromBase64(text) {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ── 对外接口 ────────────────────────────────────────────────────

/** 把任意可 JSON 化的对象加密成 txt 文本 */
export function encryptSnapshot(obj) {
  const plain = enc.encode(JSON.stringify(obj));
  const iv = randomBytes(16);
  const cipher = xorStream(plain, iv);
  const mac = calcMac(iv, cipher);
  const b64 = toBase64(concat(iv, mac, cipher));
  const lines = b64.match(/.{1,76}/g) ?? [];
  return [MAGIC, ...lines].join('\r\n');
}

/**
 * 解密 txt 文本，返回原对象。
 * 出错时抛出 Error，message 是给玩家看的提示（不是幻游的存档文件 / 文件被修改过或已损坏）。
 */
export function decryptSnapshot(text) {
  const lines = String(text ?? '').trim().split(/\r?\n/);
  if (lines[0]?.trim() !== MAGIC) throw new Error('不是幻游的存档文件');
  let raw;
  try {
    raw = fromBase64(lines.slice(1).join('').replace(/\s+/g, ''));
  } catch (e) {
    throw new Error('文件内容被修改过或已损坏');
  }
  if (raw.length < 48) throw new Error('文件内容被修改过或已损坏');
  const iv = raw.subarray(0, 16);
  const mac = raw.subarray(16, 48);
  const cipher = raw.subarray(48);
  const expect = calcMac(iv, cipher);
  for (let i = 0; i < 32; i++) {
    if (mac[i] !== expect[i]) throw new Error('文件内容被修改过或已损坏');
  }
  try {
    return JSON.parse(dec.decode(xorStream(cipher, iv)));
  } catch (e) {
    throw new Error('文件内容被修改过或已损坏');
  }
}

/** 让浏览器下载一个文本文件 */
export function downloadText(fileName, text, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
}

/** 弹出系统的选择文件窗口，读取选中的 txt；取消选择时返回 null */
export function pickTextFile(accept = '.txt') {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) { resolve(null); return; }
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, text: String(reader.result ?? '') });
      reader.onerror = () => resolve(null);
      reader.readAsText(file, 'utf-8');
    });
    input.click();
  });
}

/** 文件名里不能用的字符替换掉 */
function safeName(s) {
  return String(s ?? '').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) || '玩家';
}

/** 把对象 / 字典转成 [key, value] 列表；不是对象（undefined / null / 数字等）时返回空列表，旧存档缺字段也不会报错 */
function entriesOf(obj) {
  return obj && typeof obj === 'object' ? Object.entries(obj) : [];
}

/** 一个格点上的区域、建筑、奇观、建造倒计时（只取存档里的原始 key，名字由查看面板再去翻译） */
function gridDetail(id, g) {
  const cr = g?.createRegion;
  return {
    id,
    terrain: g?.terrain ?? '',
    region: g?.region ?? '',
    buildings: entriesOf(g?.buildings).filter(([, v]) => v).map(([k]) => k),
    wonder: g?.wonder ?? '',
    // 区域建造 / 升级倒计时：{ target, num, upgrade, from }
    createRegion: cr && typeof cr === 'object'
      ? { target: cr.targetRegion ?? '', num: Number(cr.num) || 0, upgrade: !!cr.upgrade, from: cr.from ?? '' }
      : null,
    // 建筑建造倒计时：[{ key, num }]
    createBuilding: entriesOf(g?.createBuilding).map(([k, v]) => ({ key: k, num: Number(v?.num) || 0 })),
  };
}

/**
 * 从存档里整理出时代存档附带的明细（format 2 起导出时写进 payload.details）：
 *   turn            当前回合
 *   cities          每座主城：自己的区域 / 建筑 / 建造倒计时，以及它拥有的分城（subCities，每个分城同样带区域 / 建筑 / 倒计时）
 *   orphanSubCities 所属主城已经不在存档里的分城（一般不会有，兜底显示）
 *   training        兵组训练倒计时 [{ key, unitKey, round }]
 *   researching     科技研究倒计时 [{ techId, round }]
 *   academy         学派进度 [{ school, categories: { 分支: 等级 } }]，没有学派时为空列表
 *   dungeon         副本进度 { cleared: { 关卡id: 通关次数 } }，没打过副本时 cleared 为空对象
 * 任何字段在存档里不存在时都给空值，不会报错——GM 读取旧版本导出的文件（没有 details）时，
 * 也是用这个函数从文件里完整的存档（payload.save）现算一份。
 */
export function buildEraDetails(saveData) {
  const d = saveData && typeof saveData === 'object' ? saveData : {};
  const grids = d.map?.grids && typeof d.map.grids === 'object' ? d.map.grids : {};
  const mainIds = Object.keys(grids).filter(id => grids[id]?.isMain);

  const cities = mainIds.map(id => {
    const g = grids[id];
    return {
      ...gridDetail(id, g),
      name: g?.name ?? '',
      population: Number(g?.population) || 0,
      subCities: Object.keys(grids)
        .filter(sid => sid !== id && !grids[sid]?.isMain && String(grids[sid]?.hasMain ?? '') === String(id))
        .map(sid => gridDetail(sid, grids[sid])),
    };
  });

  const orphanSubCities = Object.keys(grids)
    .filter(sid => {
      const owner = grids[sid]?.hasMain;
      return owner != null && owner !== '' && !grids[sid]?.isMain && !mainIds.includes(String(owner));
    })
    .map(sid => ({ ...gridDetail(sid, grids[sid]), owner: String(grids[sid].hasMain) }));

  return {
    turn: Number(d.process?.turn) || 0,
    cities,
    orphanSubCities,
    training: entriesOf(d.military_training).map(([k, v]) => ({ key: k, unitKey: v?.unitKey ?? '', round: Number(v?.round) || 0 })),
    researching: entriesOf(d.tech_tree?.researching).map(([k, v]) => ({ techId: k, round: Number(v) || 0 })),
    academy: entriesOf(d.academy?.schools).map(([k, v]) => ({
      school: k,
      categories: Object.fromEntries(entriesOf(v?.categories).map(([ck, lv]) => [ck, Number(lv) || 0])),
    })),
    dungeon: {
      cleared: Object.fromEntries(entriesOf(d.storage?.dungeon?.cleared).map(([k, v]) => [k, Number(v) || 0])),
    },
  };
}

/**
 * 生成时代存档快照并下载（非 GM 玩家进入新时代时调用）。
 * @param {object} saveData 当前存档
 * @param {string} eraName  新时代的名称（文件名用）
 */
export function exportEraSnapshot(saveData, eraName) {
  // format 2：在完整存档（save）之外，额外附带一份整理好的明细（details，见 buildEraDetails）。
  // 读取时兼容 format 1（没有 details 的旧文件）：直接从 save 现算。
  const payload = {
    format: 2,
    exportedAt: new Date().toISOString(),
    era: saveData?.process?.era ?? '',
    eraName: eraName ?? '',
    turn: saveData?.process?.turn ?? 0,
    save: JSON.parse(JSON.stringify(saveData ?? {})),
  };
  try {
    payload.details = buildEraDetails(payload.save);
  } catch (e) {
    console.error('整理时代存档明细出错，只导出完整存档', e); // 明细出错也不影响导出本身
  }
  const fileName = `幻游存档_${safeName(saveData?.name)}_${safeName(eraName)}_第${payload.turn}回合.txt`;
  downloadText(fileName, encryptSnapshot(payload));
  return fileName;
}
