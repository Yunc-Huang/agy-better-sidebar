(() => {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function span(cls, text) {
    return `<span class="hl-${cls}">${esc(text)}</span>`;
  }

  const LANG_ALIASES = {
    js: 'js', jsx: 'js', mjs: 'js', cjs: 'js', javascript: 'js',
    ts: 'ts', tsx: 'ts', typescript: 'ts',
    py: 'py', python: 'py',
    json: 'json', jsonc: 'json',
    html: 'html', htm: 'html', xml: 'html', svg: 'html',
    css: 'css', scss: 'css', less: 'css',
    sh: 'sh', bash: 'sh', zsh: 'sh', shell: 'sh', ps1: 'sh', powershell: 'sh',
    yml: 'yaml', yaml: 'yaml', toml: 'yaml', ini: 'yaml',
    md: 'md', markdown: 'md', mdx: 'md',
    c: 'c', h: 'c', cpp: 'c', hpp: 'c', cc: 'c', java: 'c', go: 'c', rs: 'c', rust: 'c',
    sql: 'sql',
  };

  const KW_JS = new Set([
    'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger',
    'default', 'delete', 'do', 'else', 'export', 'extends', 'finally', 'for', 'from',
    'function', 'if', 'import', 'in', 'instanceof', 'let', 'new', 'of', 'return',
    'static', 'super', 'switch', 'this', 'throw', 'try', 'typeof', 'var', 'void',
    'while', 'with', 'yield', 'as', 'type', 'interface', 'implements', 'enum',
    'public', 'private', 'protected', 'readonly', 'declare', 'namespace',
  ]);
  const LIT_JS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity']);

  const KW_PY = new Set([
    'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
    'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in',
    'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while',
    'with', 'yield', 'match', 'case',
  ]);
  const LIT_PY = new Set(['True', 'False', 'None']);

  const KW_C = new Set([
    'auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do', 'double',
    'else', 'enum', 'extern', 'float', 'for', 'goto', 'if', 'inline', 'int', 'long',
    'register', 'return', 'short', 'signed', 'sizeof', 'static', 'struct', 'switch',
    'typedef', 'union', 'unsigned', 'void', 'volatile', 'while', 'class', 'public',
    'private', 'protected', 'template', 'typename', 'namespace', 'using', 'new', 'delete',
    'func', 'package', 'import', 'var', 'type', 'interface', 'map', 'chan', 'go', 'defer',
    'fn', 'let', 'mut', 'pub', 'impl', 'trait', 'match', 'mod', 'use', 'crate', 'where',
    'final', 'extends', 'implements', 'throws', 'throw', 'try', 'catch', 'finally',
  ]);
  const LIT_C = new Set(['true', 'false', 'null', 'nil', 'NULL', 'nullptr', 'None', 'Some', 'Ok', 'Err']);

  const KW_SH = new Set([
    'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'until',
    'case', 'esac', 'function', 'return', 'local', 'export', 'source', 'exit',
    'param', 'foreach', 'switch', 'try', 'catch', 'finally', 'throw', 'filter',
  ]);

  const KW_SQL = new Set([
    'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
    'CREATE', 'TABLE', 'ALTER', 'DROP', 'INDEX', 'JOIN', 'LEFT', 'RIGHT', 'INNER',
    'ON', 'AS', 'AND', 'OR', 'NOT', 'NULL', 'IS', 'IN', 'ORDER', 'BY', 'GROUP',
    'HAVING', 'LIMIT', 'OFFSET', 'ASC', 'DESC', 'DISTINCT', 'COUNT', 'PRIMARY', 'KEY',
  ]);

  function detectLang(extOrLang) {
    const raw = String(extOrLang || '').trim().toLowerCase().replace(/^\./, '');
    return LANG_ALIASES[raw] || 'plain';
  }

  function highlightCLike(line, state, { keywords, literals, hashComment = false, backtickStr = false }) {
    let out = '';
    let i = 0;
    const n = line.length;

    while (i < n) {
      if (state.inBlockComment) {
        const end = line.indexOf('*/', i);
        if (end === -1) {
          out += span('cmt', line.slice(i));
          return out;
        }
        out += span('cmt', line.slice(i, end + 2));
        state.inBlockComment = false;
        i = end + 2;
        continue;
      }

      const ch = line[i];
      const two = line.slice(i, i + 2);

      if (two === '//' || (hashComment && ch === '#')) {
        out += span('cmt', line.slice(i));
        return out;
      }
      if (two === '/*') {
        const end = line.indexOf('*/', i + 2);
        if (end === -1) {
          out += span('cmt', line.slice(i));
          state.inBlockComment = true;
          return out;
        }
        out += span('cmt', line.slice(i, end + 2));
        i = end + 2;
        continue;
      }

      if (ch === '"' || ch === "'" || (backtickStr && ch === '`')) {
        const quote = ch;
        let j = i + 1;
        while (j < n) {
          if (line[j] === '\\') { j += 2; continue; }
          if (line[j] === quote) { j++; break; }
          j++;
        }
        const slice = line.slice(i, j);
        // Check if JSON-style key ("foo":)
        const rest = line.slice(j).trimStart();
        if (quote === '"' && rest.startsWith(':') && keywords.size === 0) {
          out += span('key', slice);
        } else {
          out += span('str', slice);
        }
        i = j;
        continue;
      }

      if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(line[i - 1]))) {
        const m = /^(?:0x[0-9a-fA-F_]+|0b[01_]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(line.slice(i));
        if (m) {
          out += span('num', m[0]);
          i += m[0].length;
          continue;
        }
      }

      if (/[A-Za-z_$]/.test(ch)) {
        const m = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(line.slice(i));
        const word = m[0];
        const after = line.slice(i + word.length).trimStart();
        if (keywords.has(word)) out += span('kw', word);
        else if (literals.has(word)) out += span('num', word);
        else if (after.startsWith('(')) out += span('fn', word);
        else if (/^[A-Z][A-Za-z0-9_]*$/.test(word)) out += span('type', word);
        else out += esc(word);
        i += word.length;
        continue;
      }

      out += esc(ch);
      i++;
    }
    return out;
  }

  function highlightHtml(line, state) {
    let out = '';
    let i = 0;
    const n = line.length;
    while (i < n) {
      if (state.inHtmlComment) {
        const end = line.indexOf('-->', i);
        if (end === -1) {
          out += span('cmt', line.slice(i));
          return out;
        }
        out += span('cmt', line.slice(i, end + 3));
        state.inHtmlComment = false;
        i = end + 3;
        continue;
      }
      if (line.startsWith('<!--', i)) {
        const end = line.indexOf('-->', i + 4);
        if (end === -1) {
          out += span('cmt', line.slice(i));
          state.inHtmlComment = true;
          return out;
        }
        out += span('cmt', line.slice(i, end + 3));
        i = end + 3;
        continue;
      }
      if (line[i] === '<') {
        const m = /^<\/?([A-Za-z0-9:_-]+)([^>]*?)(\/?>)/.exec(line.slice(i));
        if (m) {
          const prefix = line.slice(i, i + (m[0].startsWith('</') ? 2 : 1));
          const attrs = m[2].replace(/([A-Za-z0-9:_-]+)(\s*=\s*)("[^"]*"|'[^']*')/g, (_, k, eq, v) =>
            `${span('attr', k)}${esc(eq)}${span('str', v)}`
          );
          out += esc(prefix) + span('tag', m[1]) + attrs + esc(m[3]);
          i += m[0].length;
          continue;
        }
      }
      out += esc(line[i]);
      i++;
    }
    return out;
  }

  function highlightCss(line, state) {
    let out = '';
    let i = 0;
    const n = line.length;
    while (i < n) {
      if (state.inBlockComment) {
        const end = line.indexOf('*/', i);
        if (end === -1) {
          out += span('cmt', line.slice(i));
          return out;
        }
        out += span('cmt', line.slice(i, end + 2));
        state.inBlockComment = false;
        i = end + 2;
        continue;
      }
      if (line.startsWith('/*', i)) {
        const end = line.indexOf('*/', i + 2);
        if (end === -1) {
          out += span('cmt', line.slice(i));
          state.inBlockComment = true;
          return out;
        }
        out += span('cmt', line.slice(i, end + 2));
        i = end + 2;
        continue;
      }
      const propM = /^([a-zA-Z-]+)(\s*:)/.exec(line.slice(i));
      if (propM && (i === 0 || /\s|\{/.test(line[i - 1]))) {
        out += span('attr', propM[1]) + esc(propM[2]);
        i += propM[0].length;
        continue;
      }
      if (line[i] === '"' || line[i] === "'") {
        const q = line[i];
        let j = i + 1;
        while (j < n && line[j] !== q) {
          if (line[j] === '\\') j++;
          j++;
        }
        if (j < n) j++;
        out += span('str', line.slice(i, j));
        i = j;
        continue;
      }
      if (line[i] === '#' && /^#[0-9a-fA-F]{3,8}\b/.test(line.slice(i))) {
        const m = /^#[0-9a-fA-F]{3,8}/.exec(line.slice(i));
        out += span('num', m[0]);
        i += m[0].length;
        continue;
      }
      const numM = /^-?\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|s|ms)?\b/.exec(line.slice(i));
      if (numM && (i === 0 || /[\s:(,]/.test(line[i - 1]))) {
        out += span('num', numM[0]);
        i += numM[0].length;
        continue;
      }
      out += esc(line[i]);
      i++;
    }
    return out;
  }

  function highlightYaml(line) {
    const cmtIdx = line.indexOf('#');
    if (/^\s*#/.test(line)) return span('cmt', line);
    let code = line;
    let cmt = '';
    if (cmtIdx > 0 && /\s/.test(line[cmtIdx - 1])) {
      code = line.slice(0, cmtIdx);
      cmt = span('cmt', line.slice(cmtIdx));
    }
    const kv = /^(\s*-?\s*)([A-Za-z0-9_.-]+)(\s*:\s*)(.*)$/.exec(code);
    if (kv) {
      let val = kv[4];
      if (/^(true|false|null|~|-?\d+(?:\.\d+)?)$/i.test(val.trim())) val = span('num', val);
      else if (/^["'].*["']$/.test(val.trim())) val = span('str', val);
      else val = esc(val);
      return esc(kv[1]) + span('key', kv[2]) + esc(kv[3]) + val + cmt;
    }
    return esc(code) + cmt;
  }

  function highlightMarkdownSrc(line) {
    if (/^\s*#{1,6}\s/.test(line)) return span('kw', line);
    if (/^\s*```/.test(line)) return span('cmt', line);
    if (/^\s*>\s?/.test(line)) return span('str', line);
    if (/^\s*([-*+]|\d+\.)\s/.test(line)) {
      return line.replace(/^(\s*(?:[-*+]|\d+\.)\s)(.*)$/, (_, p, r) => span('num', p) + esc(r));
    }
    return esc(line);
  }

  function highlightLines(lines, extOrLang) {
    const lang = detectLang(extOrLang);
    const state = { inBlockComment: false, inHtmlComment: false };
    return lines.map((line) => {
      if (!line) return ' ';
      switch (lang) {
        case 'js':
        case 'ts':
          return highlightCLike(line, state, { keywords: KW_JS, literals: LIT_JS, backtickStr: true });
        case 'py':
          return highlightCLike(line, state, { keywords: KW_PY, literals: LIT_PY, hashComment: true });
        case 'json':
          return highlightCLike(line, state, { keywords: new Set(), literals: LIT_JS });
        case 'c':
          return highlightCLike(line, state, { keywords: KW_C, literals: LIT_C, backtickStr: true });
        case 'sh':
          return highlightCLike(line, state, { keywords: KW_SH, literals: LIT_JS, hashComment: true, backtickStr: true });
        case 'sql': {
          // Case-insensitive SQL keywords
          const out = highlightCLike(line, state, { keywords: new Set(), literals: LIT_JS });
          return out.replace(/\b([A-Za-z]+)\b/g, (w) => (KW_SQL.has(w.toUpperCase()) ? span('kw', w) : w));
        }
        case 'html':
          return highlightHtml(line, state);
        case 'css':
          return highlightCss(line, state);
        case 'yaml':
          return highlightYaml(line);
        case 'md':
          return highlightMarkdownSrc(line);
        default:
          return esc(line);
      }
    });
  }

  window.ftHighlighter = { highlightLines, detectLang };
})();
