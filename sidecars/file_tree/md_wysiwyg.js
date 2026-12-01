(() => {
  function serializeInline(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.nodeValue.replace(/\u00a0/g, ' ');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();
    if (tag === 'br') return '\n';
    if (tag === 'img') {
      const alt = node.getAttribute('alt') || '';
      const src = node.getAttribute('data-md-src') || node.getAttribute('src') || '';
      return `![${alt}](${src})`;
    }

    const inner = Array.from(node.childNodes).map(serializeInline).join('');
    if (tag === 'strong' || tag === 'b') {
      return inner.trim() ? `**${inner}**` : '';
    }
    if (tag === 'em' || tag === 'i') {
      return inner.trim() ? `*${inner}*` : '';
    }
    if (tag === 'del' || tag === 's' || tag === 'strike') {
      return inner.trim() ? `~~${inner}~~` : '';
    }
    if (tag === 'code') {
      return `\`${inner.replace(/`/g, '\\`')}\``;
    }
    if (tag === 'a') {
      const href = node.getAttribute('href') || '';
      return href ? `[${inner}](${href})` : inner;
    }
    return inner;
  }

  function serializeList(listEl, ordered, indent = '') {
    const lines = [];
    let index = 1;
    for (const child of listEl.children) {
      if (child.tagName.toLowerCase() !== 'li') continue;
      const isTask = child.classList.contains('md-task-item');
      const box = isTask ? child.querySelector('.md-task-box') : null;
      const checked = box?.classList.contains('checked');

      const inlineParts = [];
      const nestedBlocks = [];
      for (const n of child.childNodes) {
        if (n.nodeType === Node.ELEMENT_NODE) {
          const t = n.tagName.toLowerCase();
          if (n.classList.contains('md-task-box')) continue;
          if (t === 'ul') {
            nestedBlocks.push(serializeList(n, false, indent + '  '));
            continue;
          }
          if (t === 'ol') {
            nestedBlocks.push(serializeList(n, true, indent + '  '));
            continue;
          }
        }
        inlineParts.push(serializeInline(n));
      }

      const text = inlineParts.join('').replace(/\n+/g, ' ').trim();
      const prefix = isTask
        ? `${indent}- [${checked ? 'x' : ' '}] `
        : ordered
          ? `${indent}${index++}. `
          : `${indent}- `;
      lines.push(prefix + text);
      for (const nb of nestedBlocks) {
        if (nb) lines.push(nb);
      }
    }
    return lines.join('\n');
  }

  function serializeTable(tableEl) {
    const rows = Array.from(tableEl.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.children).map((cell) =>
        Array.from(cell.childNodes).map(serializeInline).join('').replace(/\|/g, '\\|').trim()
      )
    );
    if (rows.length === 0) return '';
    const colCount = Math.max(...rows.map((r) => r.length));
    const padRow = (r) => Array.from({ length: colCount }, (_, idx) => r[idx] || '');
    const header = `| ${padRow(rows[0]).join(' | ')} |`;
    const sep = `| ${Array(colCount).fill('---').join(' | ')} |`;
    const body = rows.slice(1).map((r) => `| ${padRow(r).join(' | ')} |`);
    return [header, sep, ...body].join('\n');
  }

  function serializeBlock(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.nodeValue.replace(/\u00a0/g, ' ').trim();
      return txt || '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();

    if (/^h[1-6]$/.test(tag)) {
      const lvl = Number(tag[1]);
      const text = Array.from(node.childNodes).map(serializeInline).join('').trim();
      return text ? `${'#'.repeat(lvl)} ${text}` : '';
    }

    if (tag === 'hr') return '---';

    if (node.classList.contains('md-code-block')) {
      const lang = node.querySelector('.md-code-lang')?.textContent?.trim() || '';
      const code = node.querySelector('pre code, pre')?.textContent?.replace(/\u00a0/g, ' ') || '';
      return `\`\`\`${lang}\n${code.replace(/\n$/, '')}\n\`\`\``;
    }

    if (tag === 'pre') {
      const codeEl = node.querySelector('code') || node;
      const code = codeEl.textContent?.replace(/\u00a0/g, ' ') || '';
      return `\`\`\`\n${code.replace(/\n$/, '')}\n\`\`\``;
    }

    if (tag === 'blockquote') {
      const inner = Array.from(node.childNodes)
        .map((n) => (n.nodeType === Node.ELEMENT_NODE && n.tagName.toLowerCase() === 'p'
          ? Array.from(n.childNodes).map(serializeInline).join('')
          : serializeInline(n)))
        .join('\n')
        .split('\n')
        .map((l) => `> ${l.trimEnd()}`)
        .join('\n');
      return inner;
    }

    if (tag === 'ul') return serializeList(node, false);
    if (tag === 'ol') return serializeList(node, true);
    if (tag === 'table') return serializeTable(node);

    if (tag === 'p' || tag === 'div') {
      // If div contains block children, serialize each block
      const hasBlockChild = Array.from(node.children).some((c) =>
        /^(p|div|h[1-6]|ul|ol|blockquote|pre|table|hr)$/i.test(c.tagName) || c.classList.contains('md-code-block')
      );
      if (hasBlockChild) {
        return Array.from(node.childNodes).map(serializeBlock).filter(Boolean).join('\n\n');
      }
      const text = Array.from(node.childNodes).map(serializeInline).join('').replace(/\n+$/, '');
      return text;
    }

    return Array.from(node.childNodes).map(serializeInline).join('').trim();
  }

  function htmlToMarkdown(rootEl) {
    const blocks = [];
    for (const child of rootEl.childNodes) {
      const block = serializeBlock(child);
      if (block) blocks.push(block);
    }
    return blocks.join('\n\n') + (blocks.length ? '\n' : '');
  }

  function createWysiwygEditor({ initialHtml, onChange, onSave }) {
    const root = document.createElement('div');
    root.className = 'wysiwyg-wrap';

    const toolbar = document.createElement('div');
    toolbar.className = 'wysiwyg-toolbar';
    toolbar.innerHTML = `
      <select class="wysiwyg-select" data-wcmd="heading" title="段落格式">
        <option value="p">正文</option>
        <option value="h1">标题 1</option>
        <option value="h2">标题 2</option>
        <option value="h3">标题 3</option>
      </select>
      <span class="wysiwyg-sep"></span>
      <button type="button" class="wysiwyg-btn" data-wcmd="bold" title="加粗 (Ctrl+B)"><b>B</b></button>
      <button type="button" class="wysiwyg-btn" data-wcmd="italic" title="斜体 (Ctrl+I)"><i>I</i></button>
      <button type="button" class="wysiwyg-btn" data-wcmd="strikeThrough" title="删除线"><s>S</s></button>
      <button type="button" class="wysiwyg-btn" data-wcmd="inlineCode" title="行内代码"><code>&lt;/&gt;</code></button>
      <span class="wysiwyg-sep"></span>
      <button type="button" class="wysiwyg-btn" data-wcmd="insertUnorderedList" title="无序列表">• 列表</button>
      <button type="button" class="wysiwyg-btn" data-wcmd="insertOrderedList" title="有序列表">1. 列表</button>
      <button type="button" class="wysiwyg-btn" data-wcmd="taskList" title="任务清单">☑ 任务</button>
      <button type="button" class="wysiwyg-btn" data-wcmd="blockquote" title="引用块">❝</button>
      <button type="button" class="wysiwyg-btn" data-wcmd="codeBlock" title="代码块">{ }</button>
      <button type="button" class="wysiwyg-btn" data-wcmd="insertHorizontalRule" title="分割线">—</button>
      <button type="button" class="wysiwyg-btn" data-wcmd="createLink" title="插入链接">🔗</button>
    `;

    const surface = document.createElement('div');
    surface.className = 'wysiwyg-surface md-preview';
    surface.contentEditable = 'true';
    surface.spellcheck = false;
    surface.innerHTML = initialHtml && initialHtml.trim() ? initialHtml : '<p><br></p>';

    const emitChange = () => {
      const md = htmlToMarkdown(surface);
      onChange?.(md);
    };

    const exec = (cmd, val = null) => {
      surface.focus();
      document.execCommand(cmd, false, val);
      emitChange();
    };

    toolbar.addEventListener('mousedown', (e) => {
      // Keep selection in contentEditable when clicking toolbar buttons
      if (e.target.tagName !== 'SELECT') {
        e.preventDefault();
      }
    });

    toolbar.querySelector('[data-wcmd="heading"]').addEventListener('change', (e) => {
      exec('formatBlock', `<${e.target.value}>`);
    });

    toolbar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-wcmd]');
      if (!btn) return;
      const cmd = btn.dataset.wcmd;
      if (cmd === 'bold' || cmd === 'italic' || cmd === 'strikeThrough' || cmd === 'insertUnorderedList' || cmd === 'insertOrderedList' || cmd === 'insertHorizontalRule') {
        exec(cmd);
      } else if (cmd === 'blockquote') {
        exec('formatBlock', '<blockquote>');
      } else if (cmd === 'inlineCode') {
        const sel = window.getSelection();
        const text = sel?.toString() || 'code';
        exec('insertHTML', `<code>${text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</code>&nbsp;`);
      } else if (cmd === 'codeBlock') {
        exec('insertHTML', '<div class="md-code-block"><div class="md-code-lang" contenteditable="true">text</div><pre><code>// 在此输入代码</code></pre></div><p><br></p>');
      } else if (cmd === 'taskList') {
        exec('insertHTML', '<ul><li class="md-task-item"><span class="md-task-box" contenteditable="false"></span>待办事项</li></ul>');
      } else if (cmd === 'createLink') {
        const url = window.prompt('输入链接地址 (https://...):', 'https://');
        if (url && /^https?:\/\//i.test(url.trim())) {
          exec('createLink', url.trim());
        }
      }
    });

    // Clickable task checkboxes in WYSIWYG mode
    surface.addEventListener('click', (e) => {
      const box = e.target.closest('.md-task-box');
      if (!box) return;
      e.preventDefault();
      const checked = box.classList.toggle('checked');
      box.textContent = checked ? '✓' : '';
      emitChange();
    });

    // Typora-style live Markdown block shortcuts on Space
    surface.addEventListener('keyup', (e) => {
      if (e.key !== ' ') return;
      const sel = window.getSelection();
      if (!sel || !sel.isCollapsed || !sel.anchorNode) return;
      const node = sel.anchorNode;
      if (node.nodeType !== Node.TEXT_NODE) return;
      const parent = node.parentElement;
      if (!parent || !['P', 'DIV'].includes(parent.tagName) || parent.closest('.md-code-block')) return;
      const text = node.nodeValue || '';

      const applyBlock = (tagName) => {
        node.nodeValue = '';
        document.execCommand('formatBlock', false, `<${tagName}>`);
        emitChange();
      };

      if (/^#\s$/.test(text)) applyBlock('h1');
      else if (/^##\s$/.test(text)) applyBlock('h2');
      else if (/^###\s$/.test(text)) applyBlock('h3');
      else if (/^>\s$/.test(text)) applyBlock('blockquote');
      else if (/^[-*]\s$/.test(text)) {
        node.nodeValue = '';
        document.execCommand('insertUnorderedList');
        emitChange();
      } else if (/^1\.\s$/.test(text)) {
        node.nodeValue = '';
        document.execCommand('insertOrderedList');
        emitChange();
      }
    });

    surface.addEventListener('input', emitChange);
    surface.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        emitChange();
        onSave?.();
      }
    });

    root.appendChild(toolbar);
    root.appendChild(surface);

    return {
      element: root,
      focus: () => surface.focus(),
      getMarkdown: () => htmlToMarkdown(surface),
    };
  }

  window.ftMdWysiwyg = { createWysiwygEditor, htmlToMarkdown };
})();
