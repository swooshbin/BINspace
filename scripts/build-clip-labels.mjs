// 预计算关键词 / 分类的 CLIP 文本向量，生成 src/clip-text-embeds.json（浏览器端只需下载视觉模型）。
// 用法：
//   npm i --no-save @huggingface/transformers
//   npm run build:labels
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TAG_LABELS, CATEGORY_PROMPTS } from '../src/autotag-labels.js';
import { int8ToB64, normalize } from '../src/autotag-core.js';

export const MODEL_ID = 'Xenova/clip-vit-base-patch32';
const TEMPLATES = ['{}', 'a picture of {}', 'an image showing {}'];

const tf = await import(process.env.TRANSFORMERS_PATH || '@huggingface/transformers');
const { AutoTokenizer, CLIPTextModelWithProjection } = tf;
const tokenizer = await AutoTokenizer.from_pretrained(MODEL_ID);
const textModel = await CLIPTextModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'q8' });

async function embed(desc) {
  const texts = TEMPLATES.map((t) => t.replace('{}', desc));
  const inputs = tokenizer(texts, { padding: true, truncation: true });
  const { text_embeds } = await textModel(inputs);
  const [n, dim] = text_embeds.dims;
  const avg = new Float32Array(dim);
  for (let i = 0; i < n; i++) {
    const v = normalize(text_embeds.data.subarray(i * dim, (i + 1) * dim));
    for (let j = 0; j < dim; j++) avg[j] += v[j] / n;
  }
  const v = normalize(avg);
  const max = Math.max(...v.map(Math.abs));
  return int8ToB64(Int8Array.from(v, (x) => Math.round((x / max) * 127)));
}

const out = { model: MODEL_ID, tags: [], categories: {} };
for (const t of TAG_LABELS) out.tags.push({ zh: t.zh, group: t.group, v: await embed(t.en) });
for (const [kind, map] of Object.entries(CATEGORY_PROMPTS)) {
  out.categories[kind] = {};
  for (const [name, desc] of Object.entries(map)) out.categories[kind][name] = await embed(desc);
}
const file = fileURLToPath(new URL('../src/clip-text-embeds.json', import.meta.url));
writeFileSync(file, JSON.stringify(out));
console.log(`wrote ${out.tags.length} tags →`, file);
