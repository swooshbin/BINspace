import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconCheck,
  IconClose,
  IconCopy,
  IconDoc,
  IconDownload,
  IconExpand,
  IconList,
  IconSearch,
} from '../icons';
import { parseDelimitedTable } from '../docParser';
import { fmtSize } from '../utils';
import { useToast } from './Toast';

// 安全高亮搜索词 + 提示词变量（{{var}} / [param] / --flag）
function renderInlineTokens(text, searchQuery = '', highlightVars = true) {
  if (!text) return null;
  const q = searchQuery.trim();
  const parts = [];
  // 先拆分内联代码 `code`、粗体 **b**、斜体 *i*、删除线 ~~s~~、链接 [t](u)、提示词变量 {{x}} / --flag
  const tokenRe =
    /(`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\{\{[^}\n]{1,60}\}\}|--[a-zA-Z][a-zA-Z0-9_-]*(?:\s+[^\s,.;，。；]+)?)/g;

  const applySearch = (str, keyBase) => {
    if (!q) return str;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(${escaped})`, 'gi');
    const segs = str.split(re);
    if (segs.length === 1) return str;
    return segs.map((seg, i) =>
      i % 2 === 1 ? (
        <mark key={`${keyBase}-m-${i}`} className="ap-mark">
          {seg}
        </mark>
      ) : (
        seg
      )
    );
  };

  let last = 0;
  let match;
  let idx = 0;
  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(<span key={`t-${idx++}`}>{applySearch(text.slice(last, match.index), `t-${idx}`)}</span>);
    }
    const raw = match[0];
    if (raw.startsWith('`')) {
      parts.push(
        <code key={`c-${idx++}`} className="ap-inline-code">
          {applySearch(raw.slice(1, -1), `c-${idx}`)}
        </code>
      );
    } else if (raw.startsWith('**')) {
      parts.push(<strong key={`b-${idx++}`}>{applySearch(raw.slice(2, -2), `b-${idx}`)}</strong>);
    } else if (raw.startsWith('~~')) {
      parts.push(<del key={`d-${idx++}`}>{applySearch(raw.slice(2, -2), `d-${idx}`)}</del>);
    } else if (raw.startsWith('*')) {
      parts.push(<em key={`i-${idx++}`}>{applySearch(raw.slice(1, -1), `i-${idx}`)}</em>);
    } else if (raw.startsWith('[') && match[2] && match[3]) {
      parts.push(
        <a key={`a-${idx++}`} className="ap-link" href={match[3]} target="_blank" rel="noreferrer">
          {applySearch(match[2], `a-${idx}`)}
        </a>
      );
    } else if (highlightVars && (raw.startsWith('{{') || raw.startsWith('--'))) {
      parts.push(
        <span key={`v-${idx++}`} className={`ap-var ${raw.startsWith('--') ? 'flag' : ''}`}>
          {applySearch(raw, `v-${idx}`)}
        </span>
      );
    } else {
      parts.push(<span key={`r-${idx++}`}>{applySearch(raw, `r-${idx}`)}</span>);
    }
    last = tokenRe.lastIndex;
  }
  if (last < text.length) {
    parts.push(<span key={`e-${idx++}`}>{applySearch(text.slice(last), `e-${idx}`)}</span>);
  }
  return parts;
}

function CodeBlockCard({ lang, code, searchQuery, onCopy }) {
  const [copied, setCopied] = useState(false);
  const highlightVars = !lang || /^(prompt|prompts|text|txt)$/i.test(lang);
  const handleCopy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      onCopy?.('片段已复制');
      setTimeout(() => setCopied(false), 1600);
    });
  };
  return (
    <div className="ap-code-card">
      <div className="ap-code-head">
        <span className="ap-code-lang">{lang || 'PROMPT'}</span>
        <button type="button" className={`ap-copy-mini ${copied ? 'ok' : ''}`} onClick={handleCopy}>
          {copied ? <IconCheck width="13" height="13" /> : <IconCopy width="13" height="13" />}
          <span>{copied ? '已复制' : '复制片段'}</span>
        </button>
      </div>
      <pre className="ap-code-pre">
        <code>{renderInlineTokens(code, searchQuery, highlightVars)}</code>
      </pre>
    </div>
  );
}

/** Apple Newsroom 风格 Markdown 区块渲染器 */
function MarkdownBody({ text, searchQuery, onToast }) {
  const blocks = useMemo(() => {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const out = [];
    let i = 0;
    let headingIdx = 0;

    while (i < lines.length) {
      const line = lines[i];

      // 1. 围栏代码块
      const fence = /^\s*```([a-zA-Z0-9_+-]*)\s*$/.exec(line);
      if (fence) {
        const lang = fence[1] || '';
        const buf = [];
        i++;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
          buf.push(lines[i]);
          i++;
        }
        i++;
        out.push({ type: 'code', lang, code: buf.join('\n') });
        continue;
      }

      // 2. 空行
      if (!line.trim()) {
        i++;
        continue;
      }

      // 3. 分割线
      if (/^\s*(?:[-*_]\s*){3,}$/.test(line)) {
        out.push({ type: 'hr' });
        i++;
        continue;
      }

      // 4. 标题
      const hm = /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line);
      if (hm) {
        out.push({
          type: 'heading',
          level: hm[1].length,
          id: `doc-sec-${headingIdx++}`,
          text: hm[2],
        });
        i++;
        continue;
      }

      // 5. 引用块 / Prompt 提示框
      if (/^\s*>\s?/.test(line)) {
        const buf = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          buf.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        out.push({ type: 'quote', text: buf.join('\n') });
        continue;
      }

      // 6. GFM 表格
      if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
        const splitRow = (r) =>
          r
            .trim()
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim());
        const header = splitRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
          rows.push(splitRow(lines[i]));
          i++;
        }
        out.push({ type: 'table', header, rows });
        continue;
      }

      // 7. 无序 / 任务列表
      if (/^\s*[-*+]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          const content = lines[i].replace(/^\s*[-*+]\s+/, '');
          const task = /^\[( |x|X)\]\s+(.*)$/.exec(content);
          items.push(task ? { task: true, checked: task[1].toLowerCase() === 'x', text: task[2] } : { text: content });
          i++;
        }
        out.push({ type: 'ul', items });
        continue;
      }

      // 8. 有序列表
      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
          i++;
        }
        out.push({ type: 'ol', items });
        continue;
      }

      // 9. 普通段落（合并连续非空普通行）
      const pBuf = [line];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,4}\s|```|\s*>\s?|\s*[-*+]\s+|\s*\d+\.\s+|\s*(?:[-*_]\s*){3,}$)/.test(lines[i])
      ) {
        pBuf.push(lines[i]);
        i++;
      }
      out.push({ type: 'p', text: pBuf.join('\n') });
    }
    return out;
  }, [text]);

  return (
    <div className="ap-prose">
      {blocks.map((b, idx) => {
        if (b.type === 'hr') return <hr key={idx} className="ap-hr" />;
        if (b.type === 'heading') {
          const Tag = `h${Math.min(b.level + 1, 5)}`;
          return (
            <Tag key={idx} id={b.id} className={`ap-h ap-h${b.level}`}>
              {renderInlineTokens(b.text, searchQuery)}
            </Tag>
          );
        }
        if (b.type === 'code') {
          return <CodeBlockCard key={idx} lang={b.lang} code={b.code} searchQuery={searchQuery} onCopy={onToast} />;
        }
        if (b.type === 'quote') {
          return (
            <blockquote key={idx} className="ap-quote">
              <div className="ap-quote-body">
                {b.text.split('\n').map((l, li) => (
                  <p key={li}>{renderInlineTokens(l, searchQuery)}</p>
                ))}
              </div>
              <button
                type="button"
                className="ap-quote-copy"
                title="复制此段提示词"
                onClick={() => navigator.clipboard.writeText(b.text).then(() => onToast?.('已复制此段提示词'))}
              >
                <IconCopy width="13" height="13" />
              </button>
            </blockquote>
          );
        }
        if (b.type === 'table') {
          return (
            <div key={idx} className="ap-table-wrap">
              <table className="ap-table">
                <thead>
                  <tr>
                    {b.header.map((cell, ci) => (
                      <th key={ci}>{renderInlineTokens(cell, searchQuery)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((row, ri) => (
                    <tr key={ri}>
                      {b.header.map((_, ci) => (
                        <td key={ci}>{renderInlineTokens(row[ci] || '', searchQuery)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (b.type === 'ul') {
          return (
            <ul key={idx} className="ap-list">
              {b.items.map((it, ii) => (
                <li key={ii} className={it.task ? 'is-task' : ''}>
                  {it.task && <span className={`ap-check ${it.checked ? 'on' : ''}`}>{it.checked ? '✓' : ''}</span>}
                  <span>{renderInlineTokens(it.text, searchQuery)}</span>
                </li>
              ))}
            </ul>
          );
        }
        if (b.type === 'ol') {
          return (
            <ol key={idx} className="ap-list ordered">
              {b.items.map((it, ii) => (
                <li key={ii}>{renderInlineTokens(it, searchQuery)}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={idx} className="ap-p">
            {b.text.split('\n').map((line, li, arr) => (
              <span key={li}>
                {renderInlineTokens(line, searchQuery)}
                {li < arr.length - 1 && <br />}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

/** 纯文本 / 提示词智能排版（识别章节标题 + 段落 + 提示词参数高亮） */
function PlainPromptBody({ text, searchQuery }) {
  const blocks = useMemo(() => {
    const raw = text.replace(/\r\n/g, '\n');
    const paras = raw.split(/\n{2,}/);
    let headingIdx = 0;
    return paras
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        const lines = p.split('\n');
        const first = lines[0].trim();
        const isSection =
          first.length <= 46 &&
          /^(?:[一二三四五六七八九十]+[、.．]|第[一二三四五六七八九十\d]+[章节部分]|(?:\d+\.)\s+[^\s]|【[^】]{2,24}】)/.test(
            first
          );
        if (isSection && lines.length === 1) {
          return { type: 'heading', id: `doc-sec-${headingIdx++}`, text: first };
        }
        if (isSection && lines.length > 1) {
          return {
            type: 'section-para',
            id: `doc-sec-${headingIdx++}`,
            heading: first,
            body: lines.slice(1).join('\n'),
          };
        }
        return { type: 'p', text: p };
      });
  }, [text]);

  return (
    <div className="ap-prose">
      {blocks.map((b, idx) => {
        if (b.type === 'heading') {
          return (
            <h3 key={idx} id={b.id} className="ap-h ap-h2">
              {renderInlineTokens(b.text, searchQuery)}
            </h3>
          );
        }
        if (b.type === 'section-para') {
          return (
            <section key={idx} className="ap-section-block">
              <h3 id={b.id} className="ap-h ap-h2">
                {renderInlineTokens(b.heading, searchQuery)}
              </h3>
              <p className="ap-p">
                {b.body.split('\n').map((line, li, arr) => (
                  <span key={li}>
                    {renderInlineTokens(line, searchQuery)}
                    {li < arr.length - 1 && <br />}
                  </span>
                ))}
              </p>
            </section>
          );
        }
        return (
          <p key={idx} className="ap-p">
            {b.text.split('\n').map((line, li, arr) => (
              <span key={li}>
                {renderInlineTokens(line, searchQuery)}
                {li < arr.length - 1 && <br />}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

/** CSV / TSV 表格 Apple Keynote 风格视图 */
function TableBody({ text, delimiter, searchQuery }) {
  const rows = useMemo(() => parseDelimitedTable(text, delimiter), [text, delimiter]);
  if (!rows.length) return <p className="muted">表格文档为空</p>;
  const header = rows[0];
  const body = rows.slice(1, 500);
  return (
    <div className="ap-table-wrap spacious">
      <div className="ap-table-meta">
        共 {rows.length - 1} 行 · {header.length} 列{rows.length > 501 ? '（预览前 500 行）' : ''}
      </div>
      <table className="ap-table">
        <thead>
          <tr>
            <th className="row-num">#</th>
            {header.map((cell, ci) => (
              <th key={ci}>{renderInlineTokens(cell, searchQuery, false)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, ri) => (
            <tr key={ri}>
              <td className="row-num">{ri + 1}</td>
              {header.map((_, ci) => (
                <td key={ci}>{renderInlineTokens(row[ci] || '', searchQuery, false)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 源码视图（带等宽行号，超大文档按需展开） */
function SourceBody({ text, searchQuery, expanded, onExpand }) {
  const allLines = useMemo(() => text.replace(/\r\n/g, '\n').split('\n'), [text]);
  const limit = expanded ? allLines.length : 1500;
  const shown = allLines.slice(0, limit);
  const hiddenCount = allLines.length - shown.length;
  return (
    <>
      <div className="ap-source">
        {shown.map((line, idx) => (
          <div key={idx} className="ap-source-line">
            <span className="ap-ln">{idx + 1}</span>
            <span className="ap-lc">{line ? renderInlineTokens(line, searchQuery, false) : '\u00a0'}</span>
          </div>
        ))}
      </div>
      {hiddenCount > 0 && (
        <div className="ap-expand-bar">
          <span>还有 {hiddenCount.toLocaleString()} 行未展开（点击顶部「复制全文」已包含完整内容）</span>
          <button type="button" className="btn sm" onClick={onExpand}>
            展开全部源码
          </button>
        </div>
      )}
    </>
  );
}

/**
 * Apple.com 风格实时文档预览阅读器
 * 支持：排版阅读/源码切换、毛玻璃吸顶控制栏、实时阅读进度条、字号/纸张外观调节、正文检索、智能目录导览、一键复制与专注全屏阅读
 */
export default function AppleDocViewer({
  doc,
  title = '',
  categoryName = '',
  fileSize = 0,
  downloadUrl = '',
  compact = false,
  onClose,
}) {
  const toast = useToast();
  const [viewMode, setViewMode] = useState('read'); // read | source
  const [fontSize, setFontSize] = useState('md'); // sm | md | lg
  const [paper, setPaper] = useState('auto'); // auto | warm | obsidian
  const [wide, setWide] = useState(false);
  const [aaOpen, setAaOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [tocOpen, setTocOpen] = useState(true);
  const [activeHeading, setActiveHeading] = useState('');
  const [progress, setProgress] = useState(0);
  const [copiedAll, setCopiedAll] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [showFullDoc, setShowFullDoc] = useState(false);

  const scrollRef = useRef(null);
  const aaRef = useRef(null);

  const format = doc?.format || 'text';
  const isPdf = format === 'pdf';
  const text = doc?.text || '';
  const PREVIEW_CHAR_LIMIT = 100000;
  const isTruncated = !showFullDoc && text.length > PREVIEW_CHAR_LIMIT;
  const visibleText = isTruncated ? text.slice(0, PREVIEW_CHAR_LIMIT) : text;
  const headings = doc?.headings || [];
  const hasToc = !isPdf && !compact && viewMode === 'read' && headings.length >= 2;

  useEffect(() => {
    setShowFullDoc(false);
  }, [doc]);

  useEffect(() => {
    if (headings.length) setActiveHeading(headings[0].id);
  }, [headings]);

  // 点击外部关闭 Aa 菜单
  useEffect(() => {
    if (!aaOpen) return;
    const onDown = (e) => !aaRef.current?.contains(e.target) && setAaOpen(false);
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [aaOpen]);

  // 专注模式 ESC 退出
  useEffect(() => {
    if (!focusMode) return;
    const onKey = (e) => e.key === 'Escape' && setFocusMode(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode]);

  // 实时阅读进度条 & 滚动监听当前章节
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || isPdf) return;
    const onScroll = () => {
      const max = scroller.scrollHeight - scroller.clientHeight;
      setProgress(max > 10 ? Math.min(1, Math.max(0, scroller.scrollTop / max)) : 1);
      if (headings.length) {
        const topOffset = scroller.getBoundingClientRect().top + 110;
        let current = headings[0].id;
        for (const h of headings) {
          const el = scroller.querySelector(`#${CSS.escape(h.id)}`);
          if (el && el.getBoundingClientRect().top <= topOffset) current = h.id;
        }
        setActiveHeading(current);
      }
    };
    onScroll();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [headings, isPdf, viewMode, focusMode]);

  const matchCount = useMemo(() => {
    const q = searchQ.trim();
    if (!q || !text) return 0;
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    return (text.match(re) || []).length;
  }, [text, searchQ]);

  const copyAll = () => {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedAll(true);
      toast('完整文档内容已复制到剪贴板');
      setTimeout(() => setCopiedAll(false), 1800);
    });
  };

  const jumpToHeading = (id) => {
    const scroller = scrollRef.current;
    const el = scroller?.querySelector(`#${CSS.escape(id)}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveHeading(id);
    }
  };

  const extUpper = (doc?.ext || 'TXT').toUpperCase();
  const pdfSrc = doc?.blobUrl || doc?.remoteUrl || downloadUrl;

  const readerShell = (
    <div
      className={`ap-reader paper-${paper} fs-${fontSize} ${wide ? 'is-wide' : ''} ${compact ? 'is-compact' : ''} ${
        focusMode ? 'is-focus' : ''
      }`}
    >
      {/* Apple 官网风格毛玻璃吸顶交互控制栏 */}
      <div className="ap-bar">
        <div className="ap-bar-left">
          <span className="ap-format-pill">
            <IconDoc width="13" height="13" />
            <span>{extUpper}</span>
          </span>
          <span className="ap-bar-title" title={title}>
            {title || '实时文档预览'}
          </span>
          {!isPdf && doc?.charCount > 0 && (
            <span className="ap-bar-meta">
              {doc.charCount.toLocaleString()} 字 · 约 {doc.readMin} 分钟
            </span>
          )}
        </div>

        <div className="ap-bar-right">
          {!isPdf && (
            <div className="segmented sm ap-seg" role="tablist">
              <button type="button" className={viewMode === 'read' ? 'active' : ''} onClick={() => setViewMode('read')}>
                排版阅读
              </button>
              <button
                type="button"
                className={viewMode === 'source' ? 'active' : ''}
                onClick={() => setViewMode('source')}
              >
                源码
              </button>
            </div>
          )}

          {!isPdf && (
            <button
              type="button"
              className={`ap-tool-btn ${searchOpen ? 'active' : ''}`}
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setSearchQ('');
              }}
              title="在文档内搜索"
              aria-label="在文档内搜索"
            >
              <IconSearch width="15" height="15" />
            </button>
          )}

          {hasToc && (
            <button
              type="button"
              className={`ap-tool-btn ${tocOpen ? 'active' : ''}`}
              onClick={() => setTocOpen((v) => !v)}
              title="切换目录导览"
              aria-label="切换目录导览"
            >
              <IconList width="15" height="15" />
            </button>
          )}

          {!isPdf && (
            <div className="ap-aa-wrap" ref={aaRef}>
              <button
                type="button"
                className={`ap-tool-btn aa ${aaOpen ? 'active' : ''}`}
                onClick={() => setAaOpen((v) => !v)}
                title="阅读排版与外观设置"
                aria-label="排版设置"
              >
                Aa
              </button>
              {aaOpen && (
                <div className="ap-aa-popover">
                  <div className="ap-aa-row">
                    <span>字号</span>
                    <div className="ap-aa-group">
                      {[
                        ['sm', '小'],
                        ['md', '标准'],
                        ['lg', '大'],
                      ].map(([k, label]) => (
                        <button
                          key={k}
                          type="button"
                          className={fontSize === k ? 'active' : ''}
                          onClick={() => setFontSize(k)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="ap-aa-row">
                    <span>画布</span>
                    <div className="ap-aa-group">
                      {[
                        ['auto', '跟随'],
                        ['warm', '暖纸'],
                        ['obsidian', '纯黑'],
                      ].map(([k, label]) => (
                        <button
                          key={k}
                          type="button"
                          className={paper === k ? 'active' : ''}
                          onClick={() => setPaper(k)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="ap-aa-row">
                    <span>版心</span>
                    <div className="ap-aa-group">
                      <button type="button" className={!wide ? 'active' : ''} onClick={() => setWide(false)}>
                        精致
                      </button>
                      <button type="button" className={wide ? 'active' : ''} onClick={() => setWide(true)}>
                        宽幅
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {!isPdf && text && (
            <button type="button" className={`ap-copy-btn ${copiedAll ? 'ok' : ''}`} onClick={copyAll}>
              {copiedAll ? <IconCheck width="14" height="14" /> : <IconCopy width="14" height="14" />}
              <span>{copiedAll ? '已复制' : '复制全文'}</span>
            </button>
          )}

          {downloadUrl && (
            <a className="ap-tool-btn" href={downloadUrl} download={title || undefined} target="_blank" rel="noreferrer" title="下载原文档">
              <IconDownload width="15" height="15" />
            </a>
          )}

          {!compact && (
            <button
              type="button"
              className={`ap-tool-btn ${focusMode ? 'active' : ''}`}
              onClick={() => setFocusMode((v) => !v)}
              title={focusMode ? '退出专注阅读 (Esc)' : '专注全屏阅读'}
              aria-label="专注全屏阅读"
            >
              {focusMode ? <IconClose width="15" height="15" /> : <IconExpand width="15" height="15" />}
            </button>
          )}

          {onClose && !focusMode && (
            <button type="button" className="ap-tool-btn" onClick={onClose} title="关闭预览" aria-label="关闭预览">
              <IconClose width="15" height="15" />
            </button>
          )}
        </div>

        {/* Apple 极细顶部阅读进度线 */}
        {!isPdf && (
          <div className="ap-progress" aria-hidden="true">
            <i style={{ transform: `scaleX(${progress})` }} />
          </div>
        )}
      </div>

      {/* 文档内搜索条 */}
      {searchOpen && !isPdf && (
        <div className="ap-find-bar">
          <IconSearch width="14" height="14" />
          <input
            autoFocus
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="在文档中查找关键词、参数或段落…"
            onKeyDown={(e) => e.key === 'Escape' && (setSearchQ(''), setSearchOpen(false))}
          />
          {searchQ && <span className="ap-find-count">{matchCount} 处匹配</span>}
          <button
            type="button"
            className="ap-find-close"
            onClick={() => {
              setSearchQ('');
              setSearchOpen(false);
            }}
          >
            完成
          </button>
        </div>
      )}

      {/* 主体阅读舞台 */}
      {isPdf ? (
        <div className="ap-pdf-stage">
          {pdfSrc ? (
            <>
              <iframe title={title || 'PDF 预览'} src={`${pdfSrc}#view=FitH`} className="ap-pdf-frame" />
              <a className="ap-pdf-open-pill" href={pdfSrc} target="_blank" rel="noreferrer">
                新窗口打开 PDF
              </a>
            </>
          ) : (
            <div className="ap-empty">无法加载 PDF 预览</div>
          )}
        </div>
      ) : (
        <div className={`ap-stage ${hasToc && tocOpen ? 'with-toc' : ''}`}>
          <div className="ap-scroll" ref={scrollRef}>
            <article className="ap-article">
              {/* Apple Newsroom 风格文章眉标与主标题 */}
              {!compact && (
                <header className="ap-hero">
                  <div className="ap-eyebrow">
                    <span>PROMPT DOCUMENT</span>
                    <i>·</i>
                    <span>{extUpper}</span>
                    {categoryName && (
                      <>
                        <i>·</i>
                        <span>{categoryName}</span>
                      </>
                    )}
                    {fileSize > 0 && (
                      <>
                        <i>·</i>
                        <span>{fmtSize(fileSize)}</span>
                      </>
                    )}
                  </div>
                  {title && <h2 className="ap-hero-title">{title}</h2>}
                  {doc?.parseWarning && <div className="ap-warn">{doc.parseWarning}</div>}
                </header>
              )}

              {compact && doc?.parseWarning && <div className="ap-warn">{doc.parseWarning}</div>}

              {!text.trim() ? (
                <div className="ap-empty">
                  <p>{doc?.parseWarning ? '当前格式未能提取纯文本，可点击右上角下载原文档查看。' : '文档暂无文本内容'}</p>
                </div>
              ) : viewMode === 'source' ? (
                <SourceBody
                  text={text}
                  searchQuery={searchQ}
                  expanded={showFullDoc}
                  onExpand={() => setShowFullDoc(true)}
                />
              ) : format === 'markdown' ? (
                <MarkdownBody text={visibleText} searchQuery={searchQ} onToast={toast} />
              ) : format === 'csv' || format === 'tsv' ? (
                <TableBody text={visibleText} delimiter={format === 'tsv' ? '\t' : ','} searchQuery={searchQ} />
              ) : format === 'json' || format === 'code' ? (
                <CodeBlockCard lang={extUpper} code={visibleText} searchQuery={searchQ} onCopy={toast} />
              ) : (
                <PlainPromptBody text={visibleText} searchQuery={searchQ} />
              )}

              {viewMode !== 'source' && isTruncated && (
                <div className="ap-expand-bar">
                  <span>为保持流畅体验，当前已展示前 {(PREVIEW_CHAR_LIMIT / 1000).toFixed(0)}k 字符（复制全文包含 100% 完整文档）</span>
                  <button type="button" className="btn sm" onClick={() => setShowFullDoc(true)}>
                    展开剩余全文
                  </button>
                </div>
              )}
            </article>
          </div>

          {/* Apple HIG 风格右侧粘性章节导览 */}
          {hasToc && tocOpen && (
            <aside className="ap-toc" aria-label="文档目录">
              <div className="ap-toc-title">本页目录</div>
              <nav className="ap-toc-list">
                {headings.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className={`ap-toc-item lvl-${h.level} ${activeHeading === h.id ? 'active' : ''}`}
                    onClick={() => jumpToHeading(h.id)}
                  >
                    <span>{h.text}</span>
                  </button>
                ))}
              </nav>
            </aside>
          )}
        </div>
      )}
    </div>
  );

  if (focusMode) {
    return (
      <div className="ap-focus-overlay" role="dialog" aria-modal="true" aria-label="专注文档阅读">
        {readerShell}
      </div>
    );
  }

  return readerShell;
}
