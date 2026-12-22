// 通用文本文档本地实时解析器：支持 UTF-8 / GB18030 / UTF-16 自动解码、Markdown、TXT、JSON、CSV/TSV、YAML、代码、DOCX、RTF、PDF
// 全部在浏览器本地零延迟完成，无需后端服务。

const TEXT_EXTS = new Set([
  'txt', 'md', 'markdown', 'mdx', 'prompt', 'prompts', 'text', 'log', 'rst', 'org', 'adoc',
  'json', 'jsonl', 'yaml', 'yml', 'toml', 'xml', 'csv', 'tsv', 'ini', 'cfg', 'conf', 'env',
  'html', 'htm', 'css', 'scss', 'less', 'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx',
  'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'cpp', 'h', 'hpp', 'cs', 'php',
  'sh', 'bash', 'zsh', 'ps1', 'bat', 'sql', 'graphql', 'gql', 'tex', 'srt', 'vtt', 'svg',
]);

const RICH_DOC_EXTS = new Set(['docx', 'rtf', 'pdf', 'doc', 'odt']);

export const ALL_DOC_EXTS = new Set([...TEXT_EXTS, ...RICH_DOC_EXTS]);

export const DOC_ACCEPT_ATTR = [
  '.txt', '.md', '.markdown', '.mdx', '.prompt', '.prompts', '.doc', '.docx', '.pdf', '.rtf', '.odt',
  '.json', '.jsonl', '.yaml', '.yml', '.toml', '.csv', '.tsv', '.xml', '.html', '.htm',
  '.log', '.ini', '.cfg', '.conf', '.sql', '.py', '.js', '.jsx', '.ts', '.tsx', '.css',
  '.sh', '.tex', '.srt', '.vtt',
  'text/*', 'application/pdf', 'application/json', 'application/xml', 'application/rtf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
].join(',');

export function getFileExt(name = '') {
  const m = /\.([a-z0-9]+)(?:\?.*)?$/i.exec(name || '');
  return m ? m[1].toLowerCase() : '';
}

export function isDocumentFile(file) {
  if (!file) return false;
  const ext = getFileExt(file.name);
  if (ALL_DOC_EXTS.has(ext) && ext !== 'svg') return true;
  const type = (file.type || '').toLowerCase();
  if (type.startsWith('text/')) return true;
  if (
    type === 'application/pdf' ||
    type === 'application/json' ||
    type === 'application/xml' ||
    type === 'application/rtf' ||
    type === 'application/msword' ||
    type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    type === 'application/x-yaml' ||
    type === 'application/javascript'
  ) {
    return true;
  }
  return false;
}

// 本地缓存：上传后或读取过的文件内容直接复用，实现 0ms 瞬时预览
const docCache = new Map();
export function cacheParsedDoc(key, parsed) {
  if (key && parsed) docCache.set(key, parsed);
}
export function getCachedDoc(key) {
  return key ? docCache.get(key) || null : null;
}

/** 自动检测编码（UTF-16 BOM / UTF-8 / GB18030）解码文本，避免中文 Windows TXT 乱码 */
export function decodeTextBuffer(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(bytes.subarray(3));
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('gb18030').decode(bytes);
    } catch {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }
}

/** 纯浏览器原生 ZIP 解压（使用 DecompressionStream('deflate-raw')，零第三方依赖）提取 DOCX 内指定 XML */
async function readZipEntryText(buffer, targetPath) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  // 从末尾查找 End of Central Directory (0x06054b50)
  const minOffset = Math.max(0, bytes.length - 65558);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('无效的 ZIP/DOCX 文件结构');

  const cdCount = view.getUint16(eocd + 10, true);
  let cdOff = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');

  for (let idx = 0; idx < cdCount; idx++) {
    if (cdOff + 46 > bytes.length || view.getUint32(cdOff, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOff + 10, true);
    const compSize = view.getUint32(cdOff + 20, true);
    const nameLen = view.getUint16(cdOff + 28, true);
    const extraLen = view.getUint16(cdOff + 30, true);
    const commentLen = view.getUint16(cdOff + 32, true);
    const localOff = view.getUint32(cdOff + 42, true);
    const name = dec.decode(bytes.subarray(cdOff + 46, cdOff + 46 + nameLen));
    cdOff += 46 + nameLen + extraLen + commentLen;

    if (name !== targetPath) continue;

    if (view.getUint32(localOff, true) !== 0x04034b50) throw new Error('DOCX 条目头损坏');
    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const slice = bytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      return dec.decode(slice);
    }
    if (method === 8) {
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('当前浏览器不支持原生 DOCX 解压');
      }
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(slice);
      writer.close();
      const ab = await new Response(ds.readable).arrayBuffer();
      return dec.decode(ab);
    }
    throw new Error(`不支持的 DOCX 压缩方式 (${method})`);
  }
  return null;
}

/** 将 DOCX word/document.xml 转换为结构化 Markdown，保留标题层级、加粗、斜体、列表与表格 */
async function parseDocxToMarkdown(buffer) {
  const xmlText = await readZipEntryText(buffer, 'word/document.xml');
  if (!xmlText) throw new Error('DOCX 中未找到正文内容');
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const body = doc.getElementsByTagNameNS('*', 'body')[0] || doc.documentElement;
  const blocks = [];

  const getParagraphText = (p) => {
    const runs = p.getElementsByTagNameNS('*', 'r');
    let out = '';
    for (const r of runs) {
      const rPr = r.getElementsByTagNameNS('*', 'rPr')[0];
      const isBold = Boolean(rPr?.getElementsByTagNameNS('*', 'b')[0]);
      const isItalic = Boolean(rPr?.getElementsByTagNameNS('*', 'i')[0]);
      let chunk = '';
      for (const child of r.childNodes) {
        const ln = child.localName || child.nodeName;
        if (ln === 't') chunk += child.textContent || '';
        else if (ln === 'tab') chunk += '\t';
        else if (ln === 'br') chunk += '\n';
      }
      if (!chunk) continue;
      if (isBold && isItalic) out += `***${chunk}***`;
      else if (isBold) out += `**${chunk}**`;
      else if (isItalic) out += `*${chunk}*`;
      else out += chunk;
    }
    return out.trim();
  };

  for (const node of body.childNodes) {
    const ln = node.localName || node.nodeName;
    if (ln === 'p') {
      const text = getParagraphText(node);
      if (!text) continue;
      const pPr = node.getElementsByTagNameNS('*', 'pPr')[0];
      const pStyle = pPr?.getElementsByTagNameNS('*', 'pStyle')[0];
      const styleVal = pStyle?.getAttribute('w:val') || pStyle?.getAttribute('val') || '';
      const hasNum = Boolean(pPr?.getElementsByTagNameNS('*', 'numPr')[0]);
      const hm = /^(?:Heading|标题|Title)(\d)?$/i.exec(styleVal);
      if (hm) {
        const lvl = Math.min(Math.max(Number(hm[1] || 1), 1), 4);
        blocks.push(`${'#'.repeat(lvl)} ${text.replace(/\*\*/g, '')}`);
      } else if (hasNum) {
        blocks.push(`- ${text}`);
      } else {
        blocks.push(text);
      }
    } else if (ln === 'tbl') {
      const rows = [...node.getElementsByTagNameNS('*', 'tr')].map((tr) =>
        [...tr.getElementsByTagNameNS('*', 'tc')].map((tc) =>
          [...tc.getElementsByTagNameNS('*', 'p')]
            .map(getParagraphText)
            .filter(Boolean)
            .join(' ')
            .replace(/\|/g, '\\|')
        )
      );
      if (rows.length) {
        const colCount = Math.max(...rows.map((r) => r.length), 1);
        const padRow = (r) => Array.from({ length: colCount }, (_, i) => r[i] || '');
        const head = padRow(rows[0]);
        const mdRows = [
          `| ${head.join(' | ')} |`,
          `| ${head.map(() => '---').join(' | ')} |`,
          ...rows.slice(1).map((r) => `| ${padRow(r).join(' | ')} |`),
        ];
        blocks.push(mdRows.join('\n'));
      }
    }
  }
  return blocks.join('\n\n');
}

/** 轻量 RTF 解析为可读段落文本（支持 Unicode \uN 与中文编码转义） */
function parseRtfToText(raw) {
  let s = raw.replace(/\r\n/g, '\n');
  // 移除 fonttbl / colortbl / stylesheet 等头部控制组
  s = s.replace(/\{\\\*?[^{}]*(?:fonttbl|colortbl|stylesheet|info|pict)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/gi, '');
  // 还原 Unicode \uXXXX?
  s = s.replace(/\\u(-?\d+)\??/g, (_, n) => {
    const code = Number(n);
    return String.fromCharCode(code < 0 ? code + 65536 : code);
  });
  // 还原十六进制字节序列（常见 GBK 汉字）
  s = s.replace(/(?:\\'[0-9a-f]{2})+/gi, (seq) => {
    const hexes = seq.match(/[0-9a-f]{2}/gi) || [];
    const arr = new Uint8Array(hexes.map((h) => parseInt(h, 16)));
    return decodeTextBuffer(arr.buffer);
  });
  s = s
    .replace(/\\par[d]?\b\s?/gi, '\n')
    .replace(/\\line\b\s?/gi, '\n')
    .replace(/\\tab\b\s?/gi, '\t')
    .replace(/\\([\\{}])/g, '$1')
    .replace(/\\[a-z]+-?\d*\s?/gi, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s;
}

/** 轻量 CSV / TSV 解析（支持引号包裹与内部逗号/换行） */
export function parseDelimitedTable(text, delimiter = ',') {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

/** 检测文档渲染格式 */
export function detectDocFormat(ext = '', text = '') {
  const e = (ext || '').toLowerCase();
  if (e === 'pdf') return 'pdf';
  if (e === 'docx') return 'markdown';
  if (e === 'md' || e === 'markdown' || e === 'mdx') return 'markdown';
  if (e === 'json' || e === 'jsonl') return 'json';
  if (e === 'csv') return 'csv';
  if (e === 'tsv') return 'tsv';
  if (
    [
      'yaml', 'yml', 'toml', 'xml', 'html', 'htm', 'css', 'scss', 'js', 'jsx', 'ts', 'tsx',
      'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'cpp', 'sh', 'bash', 'sql', 'graphql', 'ini', 'cfg', 'conf',
    ].includes(e)
  ) {
    return 'code';
  }
  // 纯文本如果包含明显 Markdown 标题或围栏代码块，也按富文本排版展示
  if (/^#{1,4}\s+.+/m.test(text) || /^```/m.test(text)) return 'markdown';
  return 'text';
}

/** 计算字数、行数与预计阅读时长 */
export function computeTextStats(text = '') {
  const clean = text.trim();
  if (!clean) return { charCount: 0, lineCount: 0, readMin: 1 };
  const lineCount = clean.split(/\r?\n/).length;
  // 中文按字符算，英文按单词算，合并为自然字数
  const cjk = (clean.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
  const latinWords = (clean.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').match(/[A-Za-z0-9_-]+/g) || []).length;
  const charCount = cjk + latinWords || clean.replace(/\s+/g, '').length;
  const readMin = Math.max(1, Math.round(charCount / 360));
  return { charCount, lineCount, readMin };
}

/** 提取适合展示在卡片上的清爽摘要（去除 Markdown 符号） */
export function makeExcerpt(text = '', maxLen = 220) {
  const plain = text
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```[^\n]*\n?|\n?```/g, '').trim())
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_~`>]+/g, '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen).trim()}…`;
}

/** 面向提示词/文档内容的零延迟本地关键词自动提取 */
const PROMPT_TAG_RULES = [
  ['Midjourney', /\bmidjourney\b|\b--ar\b|\b--v\s*\d|\b--stylize\b|\b--chaos\b|\bmj\b/i],
  ['Sora', /\bsora\b|视频生成|text-to-video|文生视频/i],
  ['Runway', /\brunway\b|gen-?3|gen-?2/i],
  ['Stable Diffusion', /stable\s*diffusion|\bsdxl\b|\bflux\b|\bcomfyui\b|\blora\b|negative prompt/i],
  ['系统提示词', /system\s*prompt|系统提示词|role:\s*system|你是一个|你是资深|扮演/i],
  ['分镜脚本', /分镜|镜头|景别|运镜|camera|shot|storyboard|推镜|拉镜|特写/i],
  ['视觉风格', /光影|构图|色调|赛博朋克|极简|电影感|写实|胶片|cinematic|lighting|minimalist|editorial/i],
  ['摄影人像', /人像|肖像|摄影|景深|portrait|photography|studio lighting|85mm|35mm/i],
  ['产品设计', /产品|工业设计|包装|材质|渲染|product|industrial|packaging|3d render|octane|c4d|blender/i],
  ['品牌创意', /品牌|广告|创意|campaign|brand|nike|运动|海报|视觉营销/i],
  ['文案写作', /文案|标题|小红书|公众号|脚本|文章|写作|copywriting|storytelling/i],
  ['UI设计', /\bui\b|\bux\b|界面|交互|网页|apple|glassmorphism|design system|figma/i],
  ['工作流', /workflow|工作流|步骤|step\s*1|agent|mcp|技能|skill/i],
  ['结构化模板', /\{\{[^}]+\}\}|\[[^\]]{2,20}\]|<[a-z_]+>/i],
  ['代码规范', /\b(function|const|import|class|def|SELECT|CREATE TABLE)\b/],
  ['数据表格', /csv|tsv|字段|指标|表格/i],
];

export function extractDocTags(text = '', filename = '', ext = '') {
  const sample = `${filename}\n${text.slice(0, 6000)}`;
  const found = [];
  for (const [label, re] of PROMPT_TAG_RULES) {
    if (re.test(sample)) found.push(label);
    if (found.length >= 6) break;
  }
  const e = (ext || '').toLowerCase();
  if (e === 'md' || e === 'markdown') found.push('Markdown');
  else if (e === 'docx' || e === 'doc') found.push('Word文档');
  else if (e === 'pdf') found.push('PDF文档');
  else if (e === 'json' || e === 'jsonl') found.push('JSON');
  else if (e === 'csv' || e === 'tsv') found.push('表格数据');
  else if (e === 'yaml' || e === 'yml') found.push('YAML');
  if (!found.length) found.push('提示词');
  return [...new Set(found)].slice(0, 6);
}

/** 提取大纲目录（支持 Markdown 标题、中文章节编号与 JSON 顶级字段） */
export function extractHeadings(text = '', format = 'markdown') {
  const headings = [];
  if (format === 'markdown') {
    let inFence = false;
    const lines = text.split(/\r?\n/);
    let idx = 0;
    for (const line of lines) {
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const m = /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line);
      if (m) {
        const clean = m[2].replace(/[*_`~]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
        if (clean) headings.push({ id: `doc-sec-${idx++}`, level: m[1].length, text: clean });
      }
    }
  } else if (format === 'text') {
    const lines = text.split(/\r?\n/);
    let idx = 0;
    for (const line of lines) {
      const t = line.trim();
      if (!t || t.length > 46) continue;
      if (/^(?:[一二三四五六七八九十]+[、.．]|第[一二三四五六七八九十\d]+[章节部分]|(?:\d+\.)\s+[^\s]|【[^】]{2,24}】)/.test(t)) {
        headings.push({ id: `doc-sec-${idx++}`, level: 2, text: t.replace(/^【|】$/g, '') });
      }
    }
  } else if (format === 'json') {
    try {
      const obj = JSON.parse(text);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        Object.keys(obj)
          .slice(0, 24)
          .forEach((k, i) => headings.push({ id: `doc-sec-${i}`, level: 2, text: k }));
      }
    } catch {}
  }
  return headings;
}

/** 统一解析本地 File 或 Blob/ArrayBuffer 为可视化预览结构 */
export async function parseDocumentFile(file) {
  const ext = getFileExt(file.name) || 'txt';
  if (ext === 'pdf' || file.type === 'application/pdf') {
    const blobUrl = URL.createObjectURL(file);
    return {
      ext: 'pdf',
      format: 'pdf',
      text: '',
      blobUrl,
      charCount: 0,
      lineCount: 0,
      readMin: 1,
      excerpt: `PDF 文档 · ${file.name}`,
      tags: extractDocTags('', file.name, 'pdf'),
      headings: [],
    };
  }

  const buffer = await file.arrayBuffer();
  return parseDocumentBuffer(buffer, file.name, ext);
}

export async function parseDocumentBuffer(buffer, filename = 'document.txt', forcedExt = '') {
  const ext = (forcedExt || getFileExt(filename) || 'txt').toLowerCase();
  if (ext === 'pdf') {
    const blobUrl = URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }));
    return {
      ext: 'pdf',
      format: 'pdf',
      text: '',
      blobUrl,
      charCount: 0,
      lineCount: 0,
      readMin: 1,
      excerpt: `PDF 文档 · ${filename}`,
      tags: extractDocTags('', filename, 'pdf'),
      headings: [],
    };
  }

  let text = '';
  let format = 'text';
  let parseWarning = '';

  if (ext === 'docx') {
    try {
      text = await parseDocxToMarkdown(buffer);
      format = 'markdown';
    } catch (e) {
      parseWarning = e.message || 'DOCX 解析异常，已切换纯文本提取';
      text = decodeTextBuffer(buffer).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ' ');
      format = 'text';
    }
  } else if (ext === 'odt') {
    try {
      const xmlText = await readZipEntryText(buffer, 'content.xml');
      if (xmlText) {
        const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
        text = [...doc.getElementsByTagNameNS('*', 'p')]
          .map((p) => p.textContent?.trim())
          .filter(Boolean)
          .join('\n\n');
        format = 'text';
      }
    } catch {
      parseWarning = 'ODT 解析失败';
      text = '';
    }
  } else if (ext === 'rtf') {
    text = parseRtfToText(decodeTextBuffer(buffer));
    format = 'text';
  } else if (ext === 'doc') {
    // 旧版二进制 .doc 提取可见文本段落
    const raw = decodeTextBuffer(buffer);
    text = raw
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\uFFFD]+/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length >= 2 && /[\u4e00-\u9fffA-Za-z0-9]/.test(l))
      .join('\n');
    parseWarning = '旧版 .doc 二进制格式仅提取可读文本，建议另存为 .docx 或 .md 获得最佳排版效果';
    format = 'text';
  } else {
    text = decodeTextBuffer(buffer);
    format = detectDocFormat(ext, text);
    if (format === 'json') {
      try {
        text = JSON.stringify(JSON.parse(text), null, 2);
      } catch {}
    }
  }

  const stats = computeTextStats(text);
  const headings = extractHeadings(text, format);
  const excerpt = makeExcerpt(text);
  const tags = extractDocTags(text, filename, ext);

  return {
    ext,
    format,
    text,
    parseWarning,
    ...stats,
    excerpt,
    tags,
    headings,
  };
}

/** 从远程 URL 读取并缓存解析结果 */
export async function fetchAndParseDocument(url, filename = '', forcedExt = '') {
  const cacheKey = url;
  const hit = getCachedDoc(cacheKey);
  if (hit) return hit;

  const ext = (forcedExt || getFileExt(url) || getFileExt(filename) || 'txt').toLowerCase();
  if (ext === 'pdf') {
    const parsed = {
      ext: 'pdf',
      format: 'pdf',
      text: '',
      remoteUrl: url,
      charCount: 0,
      lineCount: 0,
      readMin: 1,
      excerpt: `PDF 文档`,
      tags: ['PDF文档'],
      headings: [],
    };
    cacheParsedDoc(cacheKey, parsed);
    return parsed;
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`文档加载失败 (${res.status})`);
  const buf = await res.arrayBuffer();
  const parsed = await parseDocumentBuffer(buf, filename || url, ext);
  cacheParsedDoc(cacheKey, parsed);
  return parsed;
}
