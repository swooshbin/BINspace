// 通用文本文档本地实时解析器：
// 支持 UTF-8 / GB18030 / UTF-16 自动解码，支持 Markdown、TXT、DOCX、DOC、RTF、ODT、PDF、
// JSON、CSV/TSV、YAML、XML、HTML、XLSX/PPTX/EPUB 与各类代码/脚本/无后缀文本文件。
// 全部在浏览器本地零延迟完成，带超时与容错兜底，绝不阻塞上传。

const TEXT_EXTS = new Set([
  'txt', 'md', 'markdown', 'mdx', 'prompt', 'prompts', 'text', 'log', 'rst', 'org', 'adoc', 'nfo',
  'json', 'jsonl', 'ndjson', 'yaml', 'yml', 'toml', 'xml', 'csv', 'tsv', 'ini', 'cfg', 'conf', 'env',
  'properties', 'html', 'htm', 'mhtml', 'mht', 'css', 'scss', 'less', 'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx',
  'vue', 'svelte', 'astro', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'cpp', 'h', 'hpp', 'cs', 'php',
  'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'sql', 'graphql', 'gql', 'prisma', 'tex', 'bib',
  'srt', 'vtt', 'ass', 'ssa', 'sub', 'lrc', 'diff', 'patch', 'dockerfile', 'gitignore', 'editorconfig',
]);

const RICH_DOC_EXTS = new Set(['docx', 'docm', 'dotx', 'rtf', 'pdf', 'doc', 'wps', 'odt', 'xlsx', 'pptx', 'epub', 'pages']);

export const ALL_DOC_EXTS = new Set([...TEXT_EXTS, ...RICH_DOC_EXTS]);

const KNOWN_BINARY_EXTS = new Set([
  'exe', 'dll', 'so', 'dylib', 'dmg', 'iso', 'img', 'bin', 'msi', 'apk', 'ipa', 'deb', 'rpm',
  'zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg', 'wma',
  'psd', 'ai', 'sketch', 'fig', 'blend', 'fbx', 'obj', 'glb', 'gltf', 'ttf', 'otf', 'woff', 'woff2',
]);

export const DOC_ACCEPT_ATTR = [
  '.txt', '.md', '.markdown', '.mdx', '.prompt', '.prompts', '.doc', '.docx', '.docm', '.pdf', '.rtf', '.odt', '.wps',
  '.xlsx', '.pptx', '.epub', '.pages', '.json', '.jsonl', '.yaml', '.yml', '.toml', '.csv', '.tsv', '.xml',
  '.html', '.htm', '.log', '.ini', '.cfg', '.conf', '.sql', '.py', '.js', '.jsx', '.ts', '.tsx', '.css',
  '.sh', '.tex', '.srt', '.vtt', '.ass', '.lrc',
  'text/*', 'application/pdf', 'application/json', 'application/xml', 'application/rtf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
].join(',');

export function getFileExt(name = '') {
  const clean = String(name || '').split(/[?#]/)[0];
  const base = clean.split(/[/\\]/).pop() || '';
  const m = /\.([a-z0-9]{1,12})$/i.exec(base);
  return m ? m[1].toLowerCase() : '';
}

export function isDocumentFile(file) {
  if (!file) return false;
  const name = file.name || '';
  const ext = getFileExt(name);
  if (ALL_DOC_EXTS.has(ext)) return true;
  const type = (file.type || '').toLowerCase();
  if (type.startsWith('text/')) return true;
  if (
    type === 'application/pdf' ||
    type === 'application/json' ||
    type === 'application/xml' ||
    type === 'application/rtf' ||
    type === 'application/msword' ||
    type.includes('wordprocessingml') ||
    type.includes('spreadsheetml') ||
    type.includes('presentationml') ||
    type.includes('opendocument') ||
    type === 'application/x-yaml' ||
    type === 'application/javascript' ||
    type === 'application/typescript'
  ) {
    return true;
  }
  // 无后缀文本文件（如 README / LICENSE / prompt）也允许直接作为提示词文档拖入
  if (!ext && !type.startsWith('image/') && !type.startsWith('video/') && !type.startsWith('audio/')) {
    return file.size <= 10 * 1024 * 1024;
  }
  if (ext && !KNOWN_BINARY_EXTS.has(ext) && !type.startsWith('image/') && !type.startsWith('video/') && !type.startsWith('audio/')) {
    // 未知小文本类后缀（如 .prompt2 / .v1 / .tpl）同样允许
    return !/\.(png|jpe?g|webp|gif|avif|bmp|svg|mp4|mov|webm|mkv|m4v|ogv|avi)$/i.test(name) && file.size <= 5 * 1024 * 1024;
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

/** 无背压死锁的原生 deflate-raw 解压（支持任意体积 DOCX / XLSX / PPTX / ODT） */
async function inflateRawBytes(slice) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器不支持原生 ZIP 解压');
  }
  const stream = new Blob([slice]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(stream).arrayBuffer();
}

/** 纯浏览器原生 ZIP 列表与读取器（支持大小写不敏感与批量匹配） */
async function readZipEntries(buffer, matcher) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 22) throw new Error('文件过小，不是有效的压缩文档');

  const minOffset = Math.max(0, bytes.length - 65558);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('无效的 ZIP/Office 文档结构');

  const cdCount = view.getUint16(eocd + 10, true);
  let cdOff = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');
  const results = [];

  for (let idx = 0; idx < cdCount; idx++) {
    if (cdOff + 46 > bytes.length || view.getUint32(cdOff, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOff + 10, true);
    const compSize = view.getUint32(cdOff + 20, true);
    const nameLen = view.getUint16(cdOff + 28, true);
    const extraLen = view.getUint16(cdOff + 30, true);
    const commentLen = view.getUint16(cdOff + 32, true);
    const localOff = view.getUint32(cdOff + 42, true);
    const rawName = dec.decode(bytes.subarray(cdOff + 46, cdOff + 46 + nameLen));
    const normName = rawName.replace(/^\/+/, '').replace(/\\/g, '/');
    cdOff += 46 + nameLen + extraLen + commentLen;

    if (!matcher(normName.toLowerCase())) continue;

    if (localOff + 30 > bytes.length || view.getUint32(localOff, true) !== 0x04034b50) continue;
    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    if (dataStart + compSize > bytes.length) continue;
    const slice = bytes.subarray(dataStart, dataStart + compSize);

    let text = '';
    if (method === 0) {
      text = dec.decode(slice);
    } else if (method === 8) {
      const ab = await inflateRawBytes(slice);
      text = dec.decode(ab);
    } else {
      continue;
    }
    results.push({ name: normName, text });
  }
  return results;
}

/** 递归将 DOCX word/document.xml（含 sdt 内容控件、超链接、修订插入、表格、列表）转换为结构化 Markdown */
async function parseDocxToMarkdown(buffer) {
  const entries = await readZipEntries(buffer, (n) => n === 'word/document.xml');
  const xmlText = entries[0]?.text;
  if (!xmlText) throw new Error('DOCX 中未找到正文内容');
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const body = doc.getElementsByTagNameNS('*', 'body')[0] || doc.documentElement;
  const blocks = [];

  const extractRunText = (r) => {
    const rPr = [...r.childNodes].find((c) => (c.localName || c.nodeName) === 'rPr');
    const hasFlag = (tag) => {
      if (!rPr) return false;
      const el = rPr.getElementsByTagNameNS('*', tag)[0];
      if (!el) return false;
      const val = el.getAttribute('w:val') ?? el.getAttribute('val');
      return val !== '0' && val !== 'false';
    };
    const isBold = hasFlag('b');
    const isItalic = hasFlag('i');
    let chunk = '';
    for (const child of r.childNodes) {
      const ln = child.localName || child.nodeName;
      if (ln === 't') chunk += child.textContent || '';
      else if (ln === 'tab') chunk += '\t';
      else if (ln === 'br' || ln === 'cr') chunk += '\n';
      else if (ln === 'noBreakHyphen') chunk += '-';
    }
    if (!chunk) return '';
    if (isBold && isItalic) return `***${chunk}***`;
    if (isBold) return `**${chunk}**`;
    if (isItalic) return `*${chunk}*`;
    return chunk;
  };

  const getParagraphText = (p) => {
    let out = '';
    const walkInline = (node) => {
      for (const child of node.childNodes) {
        const ln = child.localName || child.nodeName;
        if (ln === 'del' || ln === 'pPr' || ln === 'bookmarkStart' || ln === 'bookmarkEnd') continue;
        if (ln === 'r') out += extractRunText(child);
        else if (ln === 'hyperlink' || ln === 'ins' || ln === 'smartTag' || ln === 'sdt' || ln === 'sdtContent') {
          walkInline(child);
        }
      }
    };
    walkInline(p);
    return out.trim();
  };

  const walkBlocks = (container) => {
    for (const node of container.childNodes) {
      const ln = node.localName || node.nodeName;
      if (ln === 'p') {
        const text = getParagraphText(node);
        if (!text) continue;
        const pPr = [...node.childNodes].find((c) => (c.localName || c.nodeName) === 'pPr');
        const pStyle = pPr?.getElementsByTagNameNS('*', 'pStyle')[0];
        const styleVal = pStyle?.getAttribute('w:val') || pStyle?.getAttribute('val') || '';
        const hasNum = Boolean(pPr?.getElementsByTagNameNS('*', 'numPr')[0]);
        const outlineLvl = pPr?.getElementsByTagNameNS('*', 'outlineLvl')[0];
        const outlineVal = outlineLvl?.getAttribute('w:val') ?? outlineLvl?.getAttribute('val');
        const hm = /^(?:Heading|标题|Title|Subtitle|a\d)?(\d)?$/i.exec(styleVal);
        if (/^(?:Heading|标题|Title)/i.test(styleVal) && hm) {
          const lvl = Math.min(Math.max(Number(hm[1] || 1), 1), 4);
          blocks.push(`${'#'.repeat(lvl)} ${text.replace(/\*{1,3}/g, '')}`);
        } else if (outlineVal !== undefined && outlineVal !== null && Number(outlineVal) <= 3) {
          const lvl = Math.min(Math.max(Number(outlineVal) + 1, 1), 4);
          blocks.push(`${'#'.repeat(lvl)} ${text.replace(/\*{1,3}/g, '')}`);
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
      } else if (ln === 'sdt' || ln === 'sdtContent' || ln === 'txbxContent' || ln === 'ins') {
        walkBlocks(node);
      }
    }
  };

  walkBlocks(body);
  // 兜底：如果特殊嵌套结构导致上面未提取到任何块，直接提取全部 w:p 文本
  if (!blocks.length) {
    const allP = [...doc.getElementsByTagNameNS('*', 'p')]
      .map((p) => p.textContent?.trim())
      .filter(Boolean);
    return allP.join('\n\n');
  }
  return blocks.join('\n\n');
}

/** 轻量 PPTX 提取（按幻灯片顺序输出 Markdown 章节） */
async function parsePptxToMarkdown(buffer) {
  const slides = await readZipEntries(buffer, (n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  slides.sort((a, b) => {
    const na = Number(/slide(\d+)\.xml/i.exec(a.name)?.[1] || 0);
    const nb = Number(/slide(\d+)\.xml/i.exec(b.name)?.[1] || 0);
    return na - nb;
  });
  const parser = new DOMParser();
  const sections = [];
  slides.forEach((s, idx) => {
    const doc = parser.parseFromString(s.text, 'application/xml');
    const paras = [...doc.getElementsByTagNameNS('*', 'p')]
      .map((p) =>
        [...p.getElementsByTagNameNS('*', 't')]
          .map((t) => t.textContent || '')
          .join('')
          .trim()
      )
      .filter(Boolean);
    if (paras.length) {
      sections.push(`## 第 ${idx + 1} 页\n\n${paras.join('\n\n')}`);
    }
  });
  return sections.join('\n\n');
}

/** 轻量 XLSX 提取（读取共享字符串与首个工作表转为 Markdown 表格） */
async function parseXlsxToMarkdown(buffer) {
  const entries = await readZipEntries(
    buffer,
    (n) => n === 'xl/sharedstrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n)
  );
  const parser = new DOMParser();
  const sstEntry = entries.find((e) => e.name.toLowerCase() === 'xl/sharedstrings.xml');
  const shared = [];
  if (sstEntry) {
    const sdoc = parser.parseFromString(sstEntry.text, 'application/xml');
    for (const si of sdoc.getElementsByTagNameNS('*', 'si')) {
      const txt = [...si.getElementsByTagNameNS('*', 't')].map((t) => t.textContent || '').join('');
      shared.push(txt);
    }
  }
  const sheets = entries
    .filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const out = [];
  sheets.slice(0, 5).forEach((sh, sIdx) => {
    const doc = parser.parseFromString(sh.text, 'application/xml');
    const rows = [...doc.getElementsByTagNameNS('*', 'row')].slice(0, 200).map((row) =>
      [...row.getElementsByTagNameNS('*', 'c')].map((cell) => {
        const type = cell.getAttribute('t');
        const v = cell.getElementsByTagNameNS('*', 'v')[0]?.textContent || '';
        const isTxt = [...cell.getElementsByTagNameNS('*', 't')].map((t) => t.textContent || '').join('');
        const val = type === 's' ? shared[Number(v)] || '' : type === 'inlineStr' ? isTxt : v || isTxt;
        return String(val).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
      })
    ).filter((r) => r.some(Boolean));
    if (!rows.length) return;
    const cols = Math.max(...rows.map((r) => r.length), 1);
    const pad = (r) => Array.from({ length: cols }, (_, i) => r[i] || '');
    const head = pad(rows[0]);
    const md = [
      sheets.length > 1 ? `## 工作表 ${sIdx + 1}\n` : '',
      `| ${head.join(' | ')} |`,
      `| ${head.map(() => '---').join(' | ')} |`,
      ...rows.slice(1).map((r) => `| ${pad(r).join(' | ')} |`),
    ]
      .filter(Boolean)
      .join('\n');
    out.push(md);
  });
  return out.join('\n\n');
}

/** 轻量旧版二进制 .doc / .wps 文本提取（同时支持 UTF-16LE 中文与 ASCII/GBK 段落） */
function parseLegacyDocToText(buffer) {
  const bytes = new Uint8Array(buffer);
  // 检测是否是伪装为 .doc 的 RTF 或 HTML 或 ZIP(DOCX)
  const headAscii = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(32, bytes.length)));
  if (headAscii.startsWith('{\\rtf')) return parseRtfToText(decodeTextBuffer(buffer));
  if (/^\s*<(?:!doctype|html|xml|\?xml)/i.test(headAscii)) {
    const html = decodeTextBuffer(buffer);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body?.innerText || doc.body?.textContent || '').trim();
  }

  // 从 OLE2 二进制中提取连续 UTF-16LE 可读中文/英文段落
  const u16 = new TextDecoder('utf-16le').decode(bytes);
  const runs = [];
  const re = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffefA-Za-z0-9 ,.;:!?'"()\[\]{}\-—–·/\\@#%&*+=~`<>，。！？、；：“”‘’（）【】《》\t\r\n]{6,}/g;
  let m;
  while ((m = re.exec(u16)) !== null) {
    const seg = m[0].replace(/\r\n?/g, '\n').trim();
    // 过滤 OLE 内部元数据关键字
    if (
      seg.length >= 6 &&
      !/^(?:Root Entry|WordDocument|1Table|0Table|SummaryInformation|DocumentSummaryInformation|CompObj|Microsoft Word|Normal|Heading|Times New Roman|Calibri|SimSun|宋体|微软雅黑)+$/i.test(
        seg
      ) &&
      (/[\u4e00-\u9fff]{2,}/.test(seg) || /[A-Za-z]{4,}\s+[A-Za-z]{2,}/.test(seg))
    ) {
      runs.push(seg);
    }
  }
  if (runs.length) {
    return [...new Set(runs)].join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  // 回退纯文本提取
  return decodeTextBuffer(buffer)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\uFFFD]+/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 4 && /[\u4e00-\u9fffA-Za-z0-9]/.test(l))
    .join('\n');
}

/** 轻量 RTF 解析为可读段落文本（支持 Unicode \uN 与中文编码转义） */
function parseRtfToText(raw) {
  let s = raw.replace(/\r\n/g, '\n');
  s = s.replace(/\{\\\*?[^{}]*(?:fonttbl|colortbl|stylesheet|info|pict)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/gi, '');
  s = s.replace(/\\u(-?\d+)\??/g, (_, n) => {
    const code = Number(n);
    return String.fromCharCode(code < 0 ? code + 65536 : code);
  });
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
  if (e === 'docx' || e === 'docm' || e === 'dotx' || e === 'pptx' || e === 'xlsx') return 'markdown';
  if (e === 'md' || e === 'markdown' || e === 'mdx') return 'markdown';
  if (e === 'json' || e === 'jsonl' || e === 'ndjson') return 'json';
  if (e === 'csv') return 'csv';
  if (e === 'tsv') return 'tsv';
  if (
    [
      'yaml', 'yml', 'toml', 'xml', 'html', 'htm', 'css', 'scss', 'less', 'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx',
      'vue', 'svelte', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'cpp', 'h', 'hpp', 'cs', 'php',
      'sh', 'bash', 'zsh', 'ps1', 'bat', 'sql', 'graphql', 'gql', 'ini', 'cfg', 'conf', 'properties',
    ].includes(e)
  ) {
    return 'code';
  }
  if (/^#{1,4}\s+.+/m.test(text) || /^```/m.test(text)) return 'markdown';
  return 'text';
}

/** 计算字数、行数与预计阅读时长 */
export function computeTextStats(text = '') {
  const clean = text.trim();
  if (!clean) return { charCount: 0, lineCount: 0, readMin: 1 };
  const lineCount = clean.split(/\r?\n/).length;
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
  else if (e === 'docx' || e === 'doc' || e === 'docm' || e === 'wps') found.push('Word文档');
  else if (e === 'pdf') found.push('PDF文档');
  else if (e === 'json' || e === 'jsonl') found.push('JSON');
  else if (e === 'csv' || e === 'tsv' || e === 'xlsx') found.push('表格数据');
  else if (e === 'pptx') found.push('演示文稿');
  else if (e === 'yaml' || e === 'yml') found.push('YAML');
  if (!found.length) found.push('提示词');
  return [...new Set(found)].slice(0, 6);
}

/** 提取大纲目录（支持 Markdown 标题、中文章节编号与 JSON 顶级字段） */
export function extractHeadings(text = '', format = 'markdown') {
  const headings = [];
  const sample = text.length > 200000 ? text.slice(0, 200000) : text;
  if (format === 'markdown') {
    let inFence = false;
    const lines = sample.split(/\r?\n/);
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
    const lines = sample.split(/\r?\n/);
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
      const obj = JSON.parse(sample);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        Object.keys(obj)
          .slice(0, 24)
          .forEach((k, i) => headings.push({ id: `doc-sec-${i}`, level: 2, text: k }));
      }
    } catch {}
  }
  return headings;
}

function isZipMagic(buffer) {
  if (buffer.byteLength < 4) return false;
  const b = new Uint8Array(buffer, 0, 4);
  return b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05);
}

/** 带超时的异步包装，避免任何异常文档导致解析卡死 */
function withTimeout(promise, ms = 12000) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, rej) => {
      timer = setTimeout(() => rej(new Error('文档本地解析超时，已回退基础预览')), ms);
    }),
  ]).finally(() => clearTimeout(timer));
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

  try {
    const buffer = await file.arrayBuffer();
    return await withTimeout(parseDocumentBuffer(buffer, file.name, ext), 12000);
  } catch (e) {
    return {
      ext,
      format: 'text',
      text: '',
      parseWarning: e?.message || '文档暂无法直接解析正文，仍可正常上传与下载原文档',
      charCount: 0,
      lineCount: 0,
      readMin: 1,
      excerpt: `${ext.toUpperCase()} 文档 · ${file.name}`,
      tags: extractDocTags('', file.name, ext),
      headings: [],
    };
  }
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
  const zipDoc = isZipMagic(buffer);

  if (ext === 'docx' || ext === 'docm' || ext === 'dotx' || ((ext === 'doc' || ext === 'wps') && zipDoc)) {
    try {
      text = await parseDocxToMarkdown(buffer);
      format = 'markdown';
    } catch (e) {
      parseWarning = e.message || 'DOCX 解析异常，已切换文本提取模式';
      text = parseLegacyDocToText(buffer);
      format = 'text';
    }
  } else if (ext === 'pptx' && zipDoc) {
    try {
      text = await parsePptxToMarkdown(buffer);
      format = 'markdown';
    } catch (e) {
      parseWarning = e.message || 'PPTX 解析异常';
      text = '';
    }
  } else if (ext === 'xlsx' && zipDoc) {
    try {
      text = await parseXlsxToMarkdown(buffer);
      format = 'markdown';
    } catch (e) {
      parseWarning = e.message || 'XLSX 解析异常';
      text = '';
    }
  } else if (ext === 'odt' && zipDoc) {
    try {
      const entries = await readZipEntries(buffer, (n) => n === 'content.xml');
      if (entries[0]?.text) {
        const doc = new DOMParser().parseFromString(entries[0].text, 'application/xml');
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
  } else if (ext === 'epub' && zipDoc) {
    try {
      const entries = await readZipEntries(buffer, (n) => /\.(x?html|htm)$/.test(n));
      const parser = new DOMParser();
      text = entries
        .slice(0, 30)
        .map((e) => {
          const d = parser.parseFromString(e.text, 'text/html');
          return (d.body?.innerText || d.body?.textContent || '').trim();
        })
        .filter(Boolean)
        .join('\n\n');
      format = 'text';
    } catch {
      parseWarning = 'EPUB 解析失败';
      text = '';
    }
  } else if (ext === 'rtf') {
    text = parseRtfToText(decodeTextBuffer(buffer));
    format = 'text';
  } else if (ext === 'doc' || ext === 'wps' || ext === 'pages') {
    text = parseLegacyDocToText(buffer);
    if (!text) {
      parseWarning = `当前 .${ext} 为专有二进制格式，建议另存为 .docx / .md / .txt 获得最佳 Apple 排版预览效果（仍支持上传与下载）`;
    } else if (ext === 'doc' || ext === 'wps') {
      parseWarning = `旧版 .${ext} 二进制格式已自动提取可读正文，如需保留完整标题与表格排版建议另存为 .docx 或 .md`;
    }
    format = 'text';
  } else {
    text = decodeTextBuffer(buffer);
    format = detectDocFormat(ext, text);
    if (format === 'json' && text.length <= 500000) {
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
      excerpt: 'PDF 文档',
      tags: ['PDF文档'],
      headings: [],
    };
    cacheParsedDoc(cacheKey, parsed);
    return parsed;
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`文档加载失败 (${res.status})`);
  const buf = await res.arrayBuffer();
  const parsed = await withTimeout(parseDocumentBuffer(buf, filename || url, ext), 12000);
  cacheParsedDoc(cacheKey, parsed);
  return parsed;
}
