// 纯计算部分（无模型依赖）：把图像向量与预计算的关键词文本向量比对，选出关键词与分类。
import { GROUP_RULES, MAX_TAGS } from './autotag-labels.js';

function b64ToInt8(b64) {
  const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const out = new Int8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = (bin.charCodeAt(i) << 24) >> 24;
  return out;
}

export function int8ToB64(arr) {
  let s = '';
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i] & 0xff);
  return typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64');
}

export function normalize(v) {
  let n = 0;
  for (let i = 0; i < v.length; i++) n += v[i] * v[i];
  n = Math.sqrt(n) || 1;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n;
  return out;
}

const decodeVec = (b64) => normalize(Float32Array.from(b64ToInt8(b64)));
const dot = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

function softmax(xs, scale = 100) {
  const m = Math.max(...xs);
  const e = xs.map((x) => Math.exp((x - m) * scale));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / sum);
}

// 解码预计算向量（只做一次）
export function prepareEmbeds(json) {
  return {
    tags: json.tags.map((t) => ({ zh: t.zh, group: t.group, vec: decodeVec(t.v) })),
    categories: Object.fromEntries(
      Object.entries(json.categories).map(([kind, m]) => [
        kind,
        Object.entries(m).map(([name, v]) => ({ name, vec: decodeVec(v) })),
      ])
    ),
  };
}

/**
 * @param {Float32Array} imageVec 已归一化的图像向量（多帧可先平均再归一化）
 * @param {object} embeds prepareEmbeds() 的结果
 * @param {'video'|'image'} kind
 * @param {string[]} categoryNames 当前大类下实际存在的分类名
 */
export function scoreImage(imageVec, embeds, kind = 'image', categoryNames = []) {
  const groups = {};
  for (const t of embeds.tags) (groups[t.group] ||= []).push({ zh: t.zh, sim: dot(imageVec, t.vec) });

  const picked = [];
  const allScored = [];
  for (const [g, list] of Object.entries(groups)) {
    const rule = GROUP_RULES[g] || { max: 1, min: 0.3, minSim: 0.24 };
    const probs = softmax(list.map((x) => x.sim));
    const ranked = list
      .map((x, i) => ({ ...x, p: probs[i], group: g }))
      .sort((a, b) => b.p - a.p);
    allScored.push(...ranked);
    ranked
      .slice(0, rule.max)
      .filter((x) => x.p >= rule.min && x.sim >= (rule.minSim || 0))
      .forEach((x) => picked.push(x));
  }

  // 保底：若阈值过严导致少于 2 个标签，从余弦相似度最高的候选中补足
  if (picked.length < 2) {
    const have = new Set(picked.map((x) => x.zh));
    for (const x of allScored.sort((a, b) => b.sim - a.sim)) {
      if (have.has(x.zh)) continue;
      picked.push(x);
      have.add(x.zh);
      if (picked.length >= 3) break;
    }
  }

  const tags = [...new Set(picked.sort((a, b) => b.sim - a.sim).map((x) => x.zh))].slice(0, MAX_TAGS);

  let category = null;
  const cands = (embeds.categories[kind] || []).filter((c) => categoryNames.includes(c.name));
  if (cands.length) {
    const sims = cands.map((c) => dot(imageVec, c.vec));
    const probs = softmax(sims);
    let best = 0;
    probs.forEach((p, i) => p > probs[best] && (best = i));
    category = { name: cands[best].name, p: probs[best], sim: sims[best] };
  }
  return { tags, category, debug: picked };
}
