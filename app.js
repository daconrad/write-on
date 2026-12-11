(function () {
  'use strict';

  const BOT_SVG = `<svg width="11" height="11" viewBox="0 0 16 16" fill="none">
    <rect x="2.5" y="4.5" width="11" height="8.5" rx="2" stroke="currentColor" stroke-width="1.4"/>
    <path d="M8 2V4.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="6" cy="8.5" r="1.1" fill="currentColor"/>
    <circle cx="10" cy="8.5" r="1.1" fill="currentColor"/>
  </svg>`;

  // ---- Subtle Web Audio Feedback ----
  const Sound = (function () {
    let ctx = null;
    function getCtx() {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) ctx = new AudioCtx();
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }

    function click() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.03);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.035);
    }

    function chime() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      [587.33, 880].forEach((freq, i) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.065);
        gain.gain.setValueAtTime(0.001, now + i * 0.065);
        gain.gain.linearRampToValueAtTime(0.04, now + i * 0.065 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.065 + 0.22);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now + i * 0.065);
        osc.stop(now + i * 0.065 + 0.24);
      });
    }

    function pop() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.14);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    return { click, chime, pop };
  })();

  // ---- Helpers ----
  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function uid(prefix = 'id') {
    return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function startsWithVowelSound(str) {
    const clean = (str || '').trim().replace(/^[^a-zA-Z]+/, '');
    if (!clean) return false;
    const lower = clean.toLowerCase();
    if (/^(honest|hour|heir|honor)/.test(lower)) return true;
    if (/^(uni|use|user|useful|usual|euro|one|once)/.test(lower)) return false;
    return /^[aeiou]/.test(lower);
  }

  function fixArticleAgreement(segments, altIdx) {
    if (altIdx <= 0) return;
    const prev = segments[altIdx - 1];
    const alt = segments[altIdx];
    if (!prev || prev.type !== 'text' || !alt || alt.type !== 'alt') return;
    const activeText = alt.options[alt.activeIndex]?.text || '';
    const match = prev.text.match(/(^|[\s(\["'“–—-])(a|an|A|An)(\s+)$/);
    if (!match) return;
    const article = match[2];
    const isCap = article[0] === 'A';
    const wantAn = startsWithVowelSound(activeText);
    const nextArticle = wantAn ? (isCap ? 'An' : 'an') : (isCap ? 'A' : 'a');
    if (nextArticle !== article) {
      prev.text =
        prev.text.slice(0, prev.text.length - match[2].length - match[3].length) +
        nextArticle +
        match[3];
    }
  }

  function getBlockPlainText(block, { excludeGhosts = false } = {}) {
    const variant = block.paraVariants[block.activeParaIndex] || block.paraVariants[0];
    if (!variant) return '';
    return variant.segments
      .map(seg => {
        if (seg.type === 'text') return seg.text;
        if (seg.type === 'alt') return seg.options[seg.activeIndex]?.text || '';
        if (seg.type === 'ghost') return excludeGhosts ? '' : seg.text;
        return '';
      })
      .join('');
  }

  function countWords(text) {
    const trimmed = text.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).filter(Boolean).length;
  }

  // ---- Application State ----
  // Placeholder until the document store boots and opens a .md file.
  let doc = clone(window.WRITE_ON_BLANK_DOC);
  let undoStack = [];
  let redoStack = [];

  const ui = {
    chromeOn: false,
    annotationsOn: true,
    markdownMode: false,
    altSidebarOpen: false,
    stashOpen: false,
    labOpen: false,
    // Active target in Left Alternatives Sidebar
    altTarget: null, // { blockId, scope: 'word'|'sentence'|'paragraph', altId? }
    liveDraft: '', // live typing preview in alt sidebar
    hoveredAlt: null, // { blockId, altId }
    hoveredParaBlockId: null,
    // Context menu target
    ctxTarget: null, // { blockId, startOffset, endOffset, text, ghostId?, altId? }
    // Active Lab diagnostic
    activeDiag: null, // { type, title, marksByBlock, totalCount }
    // Active Trim Preview
    activeTrim: null, // { percent, title, cutsByBlock, totalWords, walkIndex }
  };

  // ---- Document Store (.md files on disk via server.py) ----
  // Each document is a Markdown file. The readable body holds the text with the
  // active alternatives applied (ghosted passages left out). Alternatives, ghosts
  // and Stash ride along in a trailing HTML comment, which Markdown renderers
  // hide. If the body is edited outside Write_On, the edited body wins.
  const META_OPEN = '<!-- write-on';
  const META_CLOSE = '-->';
  const AUTOSAVE_INTERVAL_MS = 60 * 1000; // autosave every 60 seconds when there are changes

  const store = {
    backend: null, // serverBackend or a folder backend (see below)
    pendingHandle: null, // remembered folder that needs a click to re-grant access
    available: false, // true once a backend can save
    name: null, // current file name, e.g. "my-essay.md"
    folder: '',
    dirty: false,
    saveTimer: null,
    saveChain: Promise.resolve()
  };

  function hashString(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
    return h.toString(16);
  }

  function getDocTitle(d = doc) {
    return (getBlockPlainText(d.blocks[0] || { paraVariants: [] }, { excludeGhosts: true }) || '').trim() || 'Untitled';
  }

  function slugify(text) {
    return (text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'untitled';
  }

  function docToCleanMarkdown(d = doc) {
    return d.blocks
      .map(b => (b.isHeading ? '# ' : '') + getBlockPlainText(b, { excludeGhosts: true }))
      .join('\n\n');
  }

  function markdownToDoc(text) {
    const paras = text.trim().split(/\n{2,}/).filter(p => p.trim());
    if (!paras.length) paras.push('');
    return {
      version: 1,
      blocks: paras.map((p, idx) => {
        const isHeading = /^#{1,6} /.test(p);
        return {
          id: uid('b'),
          isHeading: isHeading || idx === 0,
          activeParaIndex: 0,
          paraVariants: [{ author: 'human', segments: [{ type: 'text', text: isHeading ? p.replace(/^#{1,6} /, '') : p }] }]
        };
      }),
      stash: []
    };
  }

  function serializeDoc(d = doc) {
    const body = docToCleanMarkdown(d);
    const meta = { format: 'write-on', version: 1, bodyHash: hashString(body.trim()), doc: d };
    // Escape "-->" so the JSON can never close the comment early.
    const json = JSON.stringify(meta).replace(/-->/g, '--\\u003e');
    return `${body}\n\n${META_OPEN}\n${json}\n${META_CLOSE}\n`;
  }

  // Older files call the Stash "overflow"; read either key.
  function normalizeDoc(d) {
    if (!Array.isArray(d.stash)) d.stash = Array.isArray(d.overflow) ? d.overflow : [];
    delete d.overflow;
    return d;
  }

  function parseDocFile(text) {
    return normalizeDoc(parseDocFileRaw(text));
  }

  function parseDocFileRaw(text) {
    const metaIdx = text.lastIndexOf(META_OPEN);
    let body = text;
    let meta = null;
    if (metaIdx !== -1) {
      const closeIdx = text.indexOf(META_CLOSE, metaIdx + META_OPEN.length);
      if (closeIdx !== -1) {
        try {
          meta = JSON.parse(text.slice(metaIdx + META_OPEN.length, closeIdx).trim());
          body = text.slice(0, metaIdx);
        } catch (_) {
          meta = null;
        }
      }
    }
    if (meta && meta.doc && Array.isArray(meta.doc.blocks) && meta.doc.blocks.length) {
      if (meta.bodyHash === hashString(body.trim())) return meta.doc;
      // Body was edited in another editor: take the new text, keep the Stash.
      const fresh = markdownToDoc(body);
      fresh.stash = normalizeDoc(meta.doc).stash;
      return fresh;
    }
    return markdownToDoc(body);
  }

  async function api(method, path, body) {
    const res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  // Two interchangeable backends with the same shape:
  //   list() -> [{ name, title, modified (seconds), size }], newest first
  //   read(name) -> text
  //   create(title, content) -> { name }
  //   write(name, content, renameTo?) -> { name }
  //
  // serverBackend: server.py writes to its documents folder (local use).
  // folderBackend: the browser's File System Access API writes straight into a
  // folder the user picks (static hosting such as Vercel; Chrome/Edge only).
  const serverBackend = {
    kind: 'server',
    async list() {
      const data = await api('GET', '/api/docs');
      store.folder = data.folder || '';
      return data.docs || [];
    },
    async read(name) {
      return (await api('GET', `/api/docs/${encodeURIComponent(name)}`)).content;
    },
    create(title, content) {
      return api('POST', '/api/docs', { title, content });
    },
    write(name, content, renameTo) {
      const payload = { content };
      if (renameTo) payload.rename_to = renameTo;
      return api('PUT', `/api/docs/${encodeURIComponent(name)}`, payload);
    }
  };

  const SAFE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,150}\.md$/;

  function titleFromText(text) {
    for (const line of text.split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('<!--')) continue;
      return t.replace(/^#+/, '').trim() || null;
    }
    return null;
  }

  function makeFolderBackend(dir) {
    async function exists(name) {
      try {
        await dir.getFileHandle(name);
        return true;
      } catch (_) {
        return false;
      }
    }
    async function uniqueName(base, exclude) {
      let candidate = `${base}.md`;
      let n = 2;
      while (candidate !== exclude && (await exists(candidate))) candidate = `${base}-${n++}.md`;
      return candidate;
    }
    async function writeFile(name, content) {
      const fh = await dir.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      await w.write(content);
      await w.close();
    }
    return {
      kind: 'folder',
      async list() {
        store.folder = dir.name;
        const docs = [];
        for await (const entry of dir.values()) {
          if (entry.kind !== 'file' || !SAFE_NAME_RE.test(entry.name)) continue;
          const file = await entry.getFile();
          const text = await file.text();
          docs.push({
            name: entry.name,
            title: titleFromText(text) || entry.name.slice(0, -3),
            modified: file.lastModified / 1000,
            size: file.size
          });
        }
        return docs.sort((x, y) => y.modified - x.modified);
      },
      async read(name) {
        return (await (await dir.getFileHandle(name)).getFile()).text();
      },
      async create(title, content) {
        const name = await uniqueName(slugify(title));
        await writeFile(name, content);
        return { name };
      },
      async write(name, content, renameTo) {
        const target = renameTo ? await uniqueName(slugify(renameTo), name) : name;
        await writeFile(target, content);
        if (target !== name) {
          try { await dir.removeEntry(name); } catch (_) {}
        }
        return { name: target };
      }
    };
  }

  // The picked folder's handle (not any document) is remembered in IndexedDB so
  // the app can reopen the same folder next visit. Documents live only on disk.
  const HANDLE_DB = 'write-on-folder';
  function idb(mode, fn) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(HANDLE_DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore('handles');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        try {
          const tx = open.result.transaction('handles', mode);
          const req = fn(tx.objectStore('handles'));
          tx.oncomplete = () => resolve(req.result);
          tx.onerror = () => reject(tx.error);
        } catch (err) {
          reject(err);
        }
      };
    });
  }
  const loadSavedFolder = () => idb('readonly', s => s.get('docs-folder')).catch(() => null);
  const rememberFolder = handle => idb('readwrite', s => s.put(handle, 'docs-folder')).catch(() => {});

  const folderPickerSupported = typeof window.showDirectoryPicker === 'function';

  // Marks the document as changed. The autosave timer below writes it to disk;
  // Ctrl/Cmd+S, the Save button, switching documents and closing the tab save at once.
  function persist() {
    store.dirty = true;
    updateSaveState();
  }

  setInterval(() => {
    if (store.dirty && store.available && store.name) saveNow();
  }, AUTOSAVE_INTERVAL_MS);

  // Small "unsaved" marker next to the word count while changes wait for autosave.
  function updateSaveState() {
    if (el && el.wordCountBtn) el.wordCountBtn.classList.toggle('unsaved', store.dirty && store.available);
  }

  // Saves are chained so two writes to the same file never race.
  function saveNow() {
    clearTimeout(store.saveTimer);
    store.saveChain = store.saveChain.then(async () => {
      if (!store.available || !store.name || !store.dirty) return;
      store.dirty = false;
      // Name files after their title while they still carry a placeholder name.
      const title = getDocTitle();
      const renameTo = /^untitled(-\d+)?\.md$/.test(store.name) && slugify(title) !== 'untitled' ? title : null;
      try {
        const info = await store.backend.write(store.name, serializeDoc(), renameTo);
        store.name = info.name;
      } catch (err) {
        store.dirty = true;
        showToast(`Could not save ${store.name}: ${err.message}`);
      }
      updateSaveState();
    });
    return store.saveChain;
  }

  function resetEditorState() {
    undoStack = [];
    redoStack = [];
    clearModes();
    closeAltSidebar();
    if (ui.markdownMode) {
      ui.markdownMode = false;
      el.toggleMarkdownBtn.classList.remove('active');
      el.markdownView.classList.add('hidden');
      el.canvas.classList.remove('hidden');
    }
  }

  function notSavingMessage() {
    return folderPickerSupported
      ? 'Not saving yet: open Documents and choose a folder for your .md files'
      : 'Not saving: run server.py, or use Chrome or Edge to save to a folder';
  }

  async function createDocument(sourceDoc, { toastMsg } = {}) {
    if (!store.available) {
      showToast(notSavingMessage());
      return false;
    }
    await saveNow();
    const newDoc = clone(sourceDoc);
    try {
      const info = await store.backend.create(getDocTitle(newDoc), serializeDoc(newDoc));
      doc = newDoc;
      store.name = info.name;
      store.dirty = false;
      resetEditorState();
      renderAll();
      showToast(toastMsg || `Created ${info.name}`);
      return true;
    } catch (err) {
      showToast(`Could not create document: ${err.message}`);
      return false;
    }
  }

  async function openDocument(name) {
    await saveNow();
    try {
      const text = await store.backend.read(name);
      doc = parseDocFile(text);
      store.name = name;
      store.dirty = false;
      resetEditorState();
      renderAll();
      return true;
    } catch (err) {
      showToast(`Could not open ${name}: ${err.message}`);
      return false;
    }
  }

  function listDocuments() {
    return store.backend.list();
  }

  // Switch to a backend and open its newest document. Unsaved work typed before
  // a folder was chosen becomes a new document instead of being thrown away.
  async function useBackend(backend) {
    const keepCurrent = store.dirty && !store.available;
    store.backend = backend;
    store.available = true;
    store.name = null;
    const docs = await listDocuments();
    if (keepCurrent) {
      store.dirty = false;
      await createDocument(doc, { toastMsg: `Saved your draft to ${store.folder}` });
    } else if (docs.length) {
      await openDocument(docs[0].name);
    } else {
      await createDocument(window.WRITE_ON_SAMPLE_DOC, { toastMsg: 'Created your first document from the sample essay' });
    }
  }

  // Called from a click (browsers only show permission prompts on user gestures).
  async function chooseFolder({ reconnect = false } = {}) {
    try {
      let handle = reconnect ? store.pendingHandle : null;
      if (handle) {
        if ((await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') return false;
      } else {
        handle = await window.showDirectoryPicker({ id: 'write-on-docs', mode: 'readwrite' });
      }
      await saveNow();
      store.pendingHandle = null;
      await rememberFolder(handle);
      await useBackend(makeFolderBackend(handle));
      return true;
    } catch (err) {
      if (err && err.name === 'AbortError') return false;
      showToast(`Could not use that folder: ${err.message}`);
      return false;
    }
  }

  async function bootStore() {
    // 1. Local server.py (writes to its documents folder).
    try {
      await serverBackend.list();
      await useBackend(serverBackend);
      return;
    } catch (_) {}

    // 2. A folder picked in this browser before, if it still has permission.
    if (folderPickerSupported) {
      const handle = await loadSavedFolder();
      if (handle) {
        let perm = 'prompt';
        try { perm = await handle.queryPermission({ mode: 'readwrite' }); } catch (_) {}
        if (perm === 'granted') {
          try {
            await useBackend(makeFolderBackend(handle));
            return;
          } catch (_) {}
        } else {
          store.pendingHandle = handle; // needs a click to re-grant access
        }
      }
    }

    // 3. Nothing to save to yet: show the sample in memory until a folder is chosen.
    store.available = false;
    doc = clone(window.WRITE_ON_SAMPLE_DOC);
    store.dirty = false;
    renderAll();
    showToast(store.pendingHandle
      ? `Open Documents and reconnect “${store.pendingHandle.name}” to keep saving`
      : notSavingMessage());
  }

  // Flush unsaved edits when the tab is hidden or closed.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && store.dirty) saveNow();
  });
  window.addEventListener('beforeunload', (e) => {
    if (!store.available || !store.name || !store.dirty) return;
    clearTimeout(store.saveTimer);
    if (store.backend.kind !== 'server') {
      // Folder writes are async and may not finish while the tab closes, so ask
      // the browser to confirm leaving while unsaved changes exist.
      saveNow();
      e.preventDefault();
      e.returnValue = '';
      return;
    }
    try {
      fetch(`/api/docs/${encodeURIComponent(store.name)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: serializeDoc() }),
        keepalive: true
      }).catch(() => {});
    } catch (_) {}
  });

  function pushUndo() {
    undoStack.push(clone(doc));
    if (undoStack.length > 60) undoStack.shift();
    redoStack = [];
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push(clone(doc));
    doc = undoStack.pop();
    persist();
    clearModes();
    renderAll();
    showToast('Undid last change');
  }

  function redo() {
    if (!redoStack.length) return;
    undoStack.push(clone(doc));
    doc = redoStack.pop();
    persist();
    clearModes();
    renderAll();
    showToast('Redid change');
  }

  // ---- DOM Refs ----
  const el = {
    body: document.body,
    wordCountBtn: document.getElementById('word-count-btn'),
    wordCountText: document.getElementById('word-count-text'),
    toggleAnnotationsBtn: document.getElementById('toggle-annotations-btn'),
    toggleMarkdownBtn: document.getElementById('toggle-markdown-btn'),
    shortcutsBtn: document.getElementById('shortcuts-btn'),
    altSidebar: document.getElementById('alt-sidebar'),
    altTabs: document.querySelectorAll('.alt-tab'),
    altEmpty: document.getElementById('alt-empty-state'),
    altList: document.getElementById('alt-list'),
    altAddRow: document.getElementById('alt-add-row'),
    altNewInput: document.getElementById('alt-new-input'),
    altAiBtn: document.getElementById('alt-ai-btn'),
    canvas: document.getElementById('document-canvas'),
    markdownView: document.getElementById('markdown-view'),
    stashSidebar: document.getElementById('stash-sidebar'),
    stashList: document.getElementById('stash-list'),
    stashAddBtn: document.getElementById('stash-add-btn'),
    stashBtn: document.getElementById('stash-btn'),
    labBtn: document.getElementById('lab-btn'),
    labPopover: document.getElementById('lab-popover'),
    labFilterInput: document.getElementById('lab-filter-input'),
    labExplainBtn: document.getElementById('lab-explain-btn'),
    labItems: document.querySelectorAll('.lab-item'),
    trimBtns: document.querySelectorAll('.trim-btn'),
    diagBar: document.getElementById('diag-bar'),
    diagTitle: document.getElementById('diag-title'),
    diagStats: document.getElementById('diag-stats'),
    diagHint: document.getElementById('diag-hint'),
    diagApplyBtn: document.getElementById('diag-apply-btn'),
    diagDoneBtn: document.getElementById('diag-done-btn'),
    trimBar: document.getElementById('trim-bar'),
    trimTitle: document.getElementById('trim-title'),
    trimStats: document.getElementById('trim-stats'),
    trimWalkControls: document.getElementById('trim-walk-controls'),
    trimWalkCounter: document.getElementById('trim-walk-counter'),
    trimWalkKeep: document.getElementById('trim-walk-keep'),
    trimWalkCut: document.getElementById('trim-walk-cut'),
    trimWalkNext: document.getElementById('trim-walk-next'),
    trimMakeCutsBtn: document.getElementById('trim-make-cuts-btn'),
    trimWalkBtn: document.getElementById('trim-walk-btn'),
    trimDoneBtn: document.getElementById('trim-done-btn'),
    saveBtn: document.getElementById('save-btn'),
    openBtn: document.getElementById('open-btn'),
    docList: document.getElementById('doc-list'),
    docFolder: document.getElementById('doc-folder'),
    docFolderBtn: document.getElementById('doc-folder-btn'),
    ctxMenu: document.getElementById('context-menu'),
    ctxAltLabel: document.getElementById('ctx-alt-label'),
    ctxAiLabel: document.getElementById('ctx-ai-label'),
    ctxGhostLabel: document.getElementById('ctx-ghost-label'),
    fileModal: document.getElementById('file-modal'),
    fileInput: document.getElementById('file-input'),
    shortcutsModal: document.getElementById('shortcuts-modal'),
    toast: document.getElementById('toast')
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2400);
  }

  function clearModes() {
    ui.activeDiag = null;
    ui.activeTrim = null;
    el.diagBar.classList.add('hidden');
    el.trimBar.classList.add('hidden');
    el.trimWalkControls.classList.add('hidden');
  }

  // ---- Word Count ----
  function updateWordCount() {
    const full = doc.blocks.map(b => getBlockPlainText(b, { excludeGhosts: true })).join('\n\n');
    const words = countWords(full);
    const chars = full.replace(/\n\n/g, '\n').length;
    el.wordCountText.textContent = `${words} words ${chars} chars`;
  }

  // ---- Render Document Canvas ----
  function renderDocument() {
    el.canvas.innerHTML = '';
    // The whole canvas is one editing host so a selection can span paragraphs
    // (drag across them, or Ctrl/Cmd+A). Trim and Lab modes are read-only.
    const editable = !ui.activeTrim && !ui.activeDiag;
    el.canvas.contentEditable = editable ? 'true' : 'false';
    el.canvas.spellcheck = false;

    doc.blocks.forEach((block, blockIdx) => {
      const blockEl = document.createElement('div');
      blockEl.className = 'doc-block' + (block.isHeading ? ' is-heading' : '');
      blockEl.dataset.blockId = block.id;

      const hasParaAlts = block.paraVariants.length > 1;
      if (hasParaAlts) {
        blockEl.classList.add('has-para-alts');
        if (ui.altSidebarOpen && ui.altTarget?.blockId === block.id && ui.altTarget?.scope === 'paragraph') {
          blockEl.classList.add('para-alt-focused');
        }

        const gutter = document.createElement('div');
        gutter.className = 'para-alt-gutter';
        gutter.contentEditable = 'false';
        gutter.title = 'Paragraph alternatives (hover & press ← / → or click)';

        const dots = document.createElement('div');
        dots.className = 'para-alt-dots';
        block.paraVariants.forEach((_, idx) => {
          const d = document.createElement('span');
          d.className = 'para-alt-dot' + (idx === block.activeParaIndex ? ' active' : '');
          dots.appendChild(d);
        });

        const line = document.createElement('div');
        line.className = 'para-alt-line';

        gutter.appendChild(dots);
        gutter.appendChild(line);
        gutter.addEventListener('click', (e) => {
          e.stopPropagation();
          openAltSidebar({ blockId: block.id, scope: 'paragraph' });
        });
        blockEl.appendChild(gutter);
      }

      // Hover tracking for paragraph alternatives
      blockEl.addEventListener('mouseenter', () => {
        if (block.paraVariants.length > 1) {
          ui.hoveredParaBlockId = block.id;
        }
      });
      blockEl.addEventListener('mouseleave', () => {
        if (ui.hoveredParaBlockId === block.id) {
          ui.hoveredParaBlockId = null;
        }
      });

      // Drag & drop from Stash
      blockEl.addEventListener('dragover', (e) => {
        if (e.dataTransfer.types.includes('text/x-writeon-stash')) {
          e.preventDefault();
          const rect = blockEl.getBoundingClientRect();
          const after = e.clientY > rect.top + rect.height / 2;
          blockEl.classList.toggle('drop-target-after', after);
          blockEl.classList.toggle('drop-target-before', !after);
        }
      });
      blockEl.addEventListener('dragleave', () => {
        blockEl.classList.remove('drop-target-before', 'drop-target-after');
      });
      blockEl.addEventListener('drop', (e) => {
        const stashId = e.dataTransfer.getData('text/x-writeon-stash');
        if (!stashId) return;
        e.preventDefault();
        const after = blockEl.classList.contains('drop-target-after');
        blockEl.classList.remove('drop-target-before', 'drop-target-after');
        insertStashAt(stashId, after ? blockIdx + 1 : blockIdx);
      });

      const contentEl = document.createElement('div');
      contentEl.className = 'block-content';
      contentEl.dataset.blockId = block.id;

      // In Trim Preview or Diagnostic mode, render annotated read-overlay
      if (ui.activeTrim) {
        contentEl.contentEditable = 'false';
        renderTrimBlock(contentEl, block);
      } else if (ui.activeDiag) {
        contentEl.contentEditable = 'false';
        renderDiagBlock(contentEl, block);
      } else {
        // Editing is handled once on the canvas (see "Editing across paragraphs").
        renderEditableBlock(contentEl, block);
      }

      blockEl.appendChild(contentEl);
      el.canvas.appendChild(blockEl);
    });

    updateWordCount();
  }

  function renderEditableBlock(contentEl, block) {
    const variant = block.paraVariants[block.activeParaIndex] || block.paraVariants[0];
    if (!variant) return;

    variant.segments.forEach((seg) => {
      if (seg.type === 'text') {
        contentEl.appendChild(document.createTextNode(seg.text));
      } else if (seg.type === 'alt') {
        const span = document.createElement('span');
        span.className = 'alt-span' + (seg.activeIndex > 0 ? ' is-variant' : '');
        if (ui.altSidebarOpen && ui.altTarget?.altId === seg.id) {
          span.classList.add('alt-active-focus');
        }
        span.dataset.altId = seg.id;
        span.dataset.blockId = block.id;

        const isLivePreview =
          ui.altSidebarOpen &&
          ui.altTarget?.altId === seg.id &&
          ui.liveDraft.length > 0;
        const displayText = isLivePreview
          ? ui.liveDraft
          : (seg.options[seg.activeIndex]?.text || '');

        const textSpan = document.createElement('span');
        textSpan.className = 'alt-text';
        textSpan.textContent = displayText;
        span.appendChild(textSpan);

        if (seg.options.length > 1) {
          const dots = document.createElement('span');
          dots.className = 'alt-dots';
          dots.contentEditable = 'false';
          seg.options.forEach((_, idx) => {
            const dot = document.createElement('span');
            dot.className = 'alt-dot' + (idx === seg.activeIndex ? ' active' : '');
            dots.appendChild(dot);
          });
          span.appendChild(dots);
        }

        span.addEventListener('mouseenter', () => {
          ui.hoveredAlt = { blockId: block.id, altId: seg.id };
        });
        span.addEventListener('mouseleave', () => {
          if (ui.hoveredAlt?.altId === seg.id) ui.hoveredAlt = null;
        });
        span.addEventListener('click', () => {
          if (ui.altSidebarOpen) {
            openAltSidebar({ blockId: block.id, scope: seg.scope || 'word', altId: seg.id });
          }
        });

        contentEl.appendChild(span);
      } else if (seg.type === 'ghost') {
        const g = document.createElement('span');
        g.className = 'ghost-span';
        g.dataset.ghostId = seg.id;
        g.dataset.blockId = block.id;
        g.title = 'Ghosted text — right-click to Revive it';
        g.textContent = seg.text;
        contentEl.appendChild(g);
      }
    });
  }

  function renderTrimBlock(contentEl, block) {
    const text = getBlockPlainText(block, { excludeGhosts: false });
    const cuts = ui.activeTrim.cutsByBlock.get(block.id) || [];
    if (!cuts.length) {
      contentEl.textContent = text;
      return;
    }

    const flatCuts = getAllTrimCuts();
    const walkCutId = ui.activeTrim.walkIndex >= 0 ? flatCuts[ui.activeTrim.walkIndex]?.id : null;

    let pos = 0;
    cuts.forEach((cut) => {
      if (cut.start > pos) {
        contentEl.appendChild(document.createTextNode(text.slice(pos, cut.start)));
      }
      const sp = document.createElement('span');
      sp.className = cut.kept ? 'trim-kept-span' : 'trim-cut-span';
      if (cut.id === walkCutId) sp.classList.add('trim-walk-current');
      sp.textContent = text.slice(cut.start, cut.end);
      sp.title = cut.kept ? 'Keeping this — click to fade again' : 'Click to keep this';
      sp.addEventListener('click', () => {
        cut.kept = !cut.kept;
        Sound.click();
        updateTrimBar();
        renderDocument();
      });
      contentEl.appendChild(sp);
      pos = cut.end;
    });
    if (pos < text.length) {
      contentEl.appendChild(document.createTextNode(text.slice(pos)));
    }
  }

  function renderDiagBlock(contentEl, block) {
    const text = getBlockPlainText(block, { excludeGhosts: false });
    const marks = ui.activeDiag.marksByBlock.get(block.id) || [];
    if (!marks.length) {
      contentEl.textContent = text;
      return;
    }
    let pos = 0;
    marks.forEach((mk) => {
      if (mk.start > pos) {
        contentEl.appendChild(document.createTextNode(text.slice(pos, mk.start)));
      }
      const sp = document.createElement('span');
      sp.className = `diag-mark diag-${ui.activeDiag.type}`;
      sp.textContent = text.slice(mk.start, mk.end);
      sp.title = mk.reason;
      contentEl.appendChild(sp);
      pos = mk.end;
    });
    if (pos < text.length) {
      contentEl.appendChild(document.createTextNode(text.slice(pos)));
    }
  }

  // Sync user typing inside a contenteditable block back into doc.blocks
  function syncBlockFromDom(blockId, contentEl) {
    const block = doc.blocks.find(b => b.id === blockId);
    if (!block) return;
    const variant = block.paraVariants[block.activeParaIndex];
    if (!variant) return;

    const existingAlts = new Map();
    const existingGhosts = new Map();
    variant.segments.forEach(s => {
      if (s.type === 'alt') existingAlts.set(s.id, s);
      if (s.type === 'ghost') existingGhosts.set(s.id, s);
    });

    const newSegments = [];
    function pushText(t) {
      if (!t) return;
      if (newSegments.length && newSegments[newSegments.length - 1].type === 'text') {
        newSegments[newSegments.length - 1].text += t;
      } else {
        newSegments.push({ type: 'text', text: t });
      }
    }

    contentEl.childNodes.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) {
        pushText(node.textContent);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.classList.contains('alt-span')) {
          const orig = existingAlts.get(node.dataset.altId);
          const textNode = node.querySelector('.alt-text');
          const txt = textNode ? textNode.textContent : node.textContent;
          if (orig) {
            orig.options[orig.activeIndex].text = txt;
            newSegments.push(orig);
          } else {
            pushText(txt);
          }
        } else if (node.classList.contains('ghost-span')) {
          const orig = existingGhosts.get(node.dataset.ghostId);
          if (orig) {
            orig.text = node.textContent;
            newSegments.push(orig);
          } else {
            newSegments.push({ type: 'ghost', id: uid('gh'), text: node.textContent });
          }
        } else {
          pushText(node.textContent);
        }
      }
    });

    variant.segments = newSegments.length ? newSegments : [{ type: 'text', text: '' }];
    persist();
    updateWordCount();
  }

  function handleBlockKeydown(e, block, contentEl) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      pushUndo();
      const idx = doc.blocks.findIndex(b => b.id === block.id);
      const sel = window.getSelection();
      let afterText = '';
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const afterRange = document.createRange();
        afterRange.setStart(range.endContainer, range.endOffset);
        afterRange.setEndAfter(contentEl.lastChild || contentEl);
        afterText = afterRange.toString();
        afterRange.deleteContents();
        syncBlockFromDom(block.id, contentEl);
      }
      const newBlock = {
        id: uid('b'),
        isHeading: false,
        activeParaIndex: 0,
        paraVariants: [{ author: 'human', segments: [{ type: 'text', text: afterText }] }]
      };
      doc.blocks.splice(idx + 1, 0, newBlock);
      persist();
      renderDocument();
      const nextEl = el.canvas.querySelector(`.block-content[data-block-id="${newBlock.id}"]`);
      if (nextEl) {
        el.canvas.focus({ preventScroll: true });
        placeCaretAtStart(nextEl);
      }
    } else if (e.key === 'Backspace') {
      const sel = window.getSelection();
      if (sel && sel.isCollapsed && getCaretOffsetInBlock(contentEl) === 0) {
        const idx = doc.blocks.findIndex(b => b.id === block.id);
        if (idx > 0) {
          e.preventDefault();
          pushUndo();
          const prevBlock = doc.blocks[idx - 1];
          const prevVar = prevBlock.paraVariants[prevBlock.activeParaIndex];
          const curVar = block.paraVariants[block.activeParaIndex];
          const joinPos = getBlockPlainText(prevBlock).length;
          prevVar.segments = prevVar.segments.concat(curVar.segments);
          doc.blocks.splice(idx, 1);
          persist();
          renderDocument();
          const prevEl = el.canvas.querySelector(`.block-content[data-block-id="${prevBlock.id}"]`);
          if (prevEl) {
            el.canvas.focus({ preventScroll: true });
            placeCaretAtOffset(prevEl, joinPos);
          }
        } else {
          e.preventDefault(); // nothing before the first paragraph
        }
      }
    } else if (e.key === 'Delete') {
      // Forward-delete at the end of a paragraph joins the next one into it.
      const sel = window.getSelection();
      const len = contentEl.textContent.length;
      if (sel && sel.isCollapsed && getCaretOffsetInBlock(contentEl) >= len) {
        e.preventDefault();
        const idx = doc.blocks.findIndex(b => b.id === block.id);
        if (idx < doc.blocks.length - 1) {
          pushUndo();
          const nextBlock = doc.blocks[idx + 1];
          const curVar = block.paraVariants[block.activeParaIndex];
          const nextVar = nextBlock.paraVariants[nextBlock.activeParaIndex];
          const joinPos = getBlockPlainText(block).length;
          curVar.segments = mergeTextSegments(curVar.segments.concat(nextVar.segments));
          doc.blocks.splice(idx + 1, 1);
          persist();
          renderDocument();
          focusBlockAt(block.id, joinPos);
        }
      }
    }
  }

  function placeCaretAtStart(node) {
    const r = document.createRange();
    r.selectNodeContents(node);
    r.collapse(true);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }

  function placeCaretAtOffset(container, targetOffset) {
    let remaining = targetOffset;
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (n.parentElement && n.parentElement.closest('.alt-dots')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let node;
    while ((node = walker.nextNode())) {
      if (remaining <= node.textContent.length) {
        const r = document.createRange();
        r.setStart(node, remaining);
        r.collapse(true);
        const s = window.getSelection();
        s.removeAllRanges();
        s.addRange(r);
        return;
      }
      remaining -= node.textContent.length;
    }
    const r = document.createRange();
    r.selectNodeContents(container);
    r.collapse(false);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }

  function getCaretOffsetInBlock(contentEl) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return -1;
    const range = sel.getRangeAt(0);
    if (!contentEl.contains(range.startContainer)) return -1;
    const pre = document.createRange();
    pre.selectNodeContents(contentEl);
    pre.setEnd(range.startContainer, range.startOffset);
    // Exclude .alt-dots text (they have no text anyway)
    return pre.toString().length;
  }


  // ---- Editing across paragraphs ----
  // The browser edits text inside one paragraph natively. Anything that would
  // change paragraph structure (Enter, joining, deleting or typing over a
  // selection that spans paragraphs, multi-paragraph paste) goes through the
  // document model and re-renders, so the DOM never drifts from doc.blocks.

  function blockContentEls() {
    return [...el.canvas.querySelectorAll('.block-content')];
  }

  function focusBlockAt(blockId, offset) {
    const target = el.canvas.querySelector(`.block-content[data-block-id="${blockId}"]`);
    if (!target) return;
    el.canvas.focus({ preventScroll: true });
    placeCaretAtOffset(target, offset);
  }

  function offsetInContent(contentEl, node, offset) {
    const pre = document.createRange();
    pre.selectNodeContents(contentEl);
    pre.setEnd(node, offset);
    return pre.toString().length;
  }

  // Map a DOM point (possibly between paragraphs, e.g. after Ctrl+A) to
  // { blockId, offset }. Start points snap forward, end points snap backward.
  function resolvePoint(node, offset, isStart) {
    const els = blockContentEls();
    if (!els.length) return null;
    const ordered = isStart ? els : els.slice().reverse();
    for (const ce of ordered) {
      const r = document.createRange();
      r.selectNodeContents(ce);
      let cmp;
      try { cmp = r.comparePoint(node, offset); } catch (_) { continue; }
      if (cmp === 0) return { blockId: ce.dataset.blockId, offset: offsetInContent(ce, node, offset) };
      if (isStart && cmp < 0) return { blockId: ce.dataset.blockId, offset: 0 };
      if (!isStart && cmp > 0) return { blockId: ce.dataset.blockId, offset: ce.textContent.length };
    }
    return null;
  }

  // Current selection in model terms, or null when it is outside the page.
  function getModelSelection() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    if (!el.canvas.contains(range.commonAncestorContainer)) return null;
    const start = resolvePoint(range.startContainer, range.startOffset, true);
    const end = resolvePoint(range.endContainer, range.endOffset, false);
    if (!start || !end) return null;
    const si = doc.blocks.findIndex(b => b.id === start.blockId);
    const ei = doc.blocks.findIndex(b => b.id === end.blockId);
    if (si < 0 || ei < 0) return null;
    return { start, end, si, ei, collapsed: range.collapsed, multi: si !== ei };
  }

  function segText(seg) {
    if (seg.type === 'alt') return seg.options[seg.activeIndex]?.text || '';
    return seg.text || '';
  }

  function mergeTextSegments(segments) {
    const out = [];
    segments.forEach(seg => {
      const last = out[out.length - 1];
      if (seg.type === 'text' && last && last.type === 'text') last.text += seg.text;
      else out.push(seg);
    });
    return out.length ? out : [{ type: 'text', text: '' }];
  }

  // The part of a paragraph's segments between two plain-text offsets.
  // Alternatives cut in the middle become plain text of their active option.
  function sliceSegments(segments, from, to) {
    const out = [];
    let pos = 0;
    segments.forEach(seg => {
      const t = segText(seg);
      const a = pos;
      const b = pos + t.length;
      pos = b;
      const lo = Math.max(from, a);
      const hi = Math.min(to, b);
      if (hi <= lo && !(t.length === 0 && a >= from && a < to)) return;
      if (lo === a && hi === b) {
        out.push(clone(seg));
      } else if (seg.type === 'ghost') {
        out.push({ type: 'ghost', id: uid('gh'), text: t.slice(lo - a, hi - a) });
      } else {
        out.push({ type: 'text', text: t.slice(lo - a, hi - a) });
      }
    });
    return out.filter(seg => seg.type !== 'text' || seg.text);
  }

  function activeSegments(block) {
    return block.paraVariants[block.activeParaIndex].segments;
  }

  // Plain text of the selection, paragraphs separated by blank lines.
  function modelSelectionText(ms) {
    const parts = [];
    for (let i = ms.si; i <= ms.ei; i++) {
      const text = getBlockPlainText(doc.blocks[i]);
      const from = i === ms.si ? ms.start.offset : 0;
      const to = i === ms.ei ? ms.end.offset : text.length;
      parts.push(text.slice(from, to));
    }
    return parts.join('\n\n');
  }

  // Delete the selected text in the model. Returns the caret position.
  function deleteModelSelection(ms) {
    const startBlock = doc.blocks[ms.si];
    const endBlock = doc.blocks[ms.ei];
    const endLen = getBlockPlainText(endBlock).length;
    const before = sliceSegments(activeSegments(startBlock), 0, ms.start.offset);
    const after = sliceSegments(activeSegments(endBlock), ms.end.offset, endLen);
    startBlock.paraVariants[startBlock.activeParaIndex].segments = mergeTextSegments(before.concat(after));
    doc.blocks.splice(ms.si + 1, ms.ei - ms.si);
    return { blockId: startBlock.id, offset: ms.start.offset };
  }

  // Insert plain text (may contain blank-line paragraph breaks) at a caret.
  function insertTextAt(caret, text) {
    const idx = doc.blocks.findIndex(b => b.id === caret.blockId);
    const block = doc.blocks[idx];
    const segs = activeSegments(block);
    const len = getBlockPlainText(block).length;
    const before = sliceSegments(segs, 0, caret.offset);
    const after = sliceSegments(segs, caret.offset, len);
    const paras = text.replace(/\r\n?/g, '\n').split(/\n{2,}/);
    if (paras.length === 1) {
      block.paraVariants[block.activeParaIndex].segments =
        mergeTextSegments(before.concat([{ type: 'text', text: paras[0] }], after));
      return { blockId: block.id, offset: caret.offset + paras[0].length };
    }
    block.paraVariants[block.activeParaIndex].segments =
      mergeTextSegments(before.concat([{ type: 'text', text: paras[0] }]));
    const newBlocks = paras.slice(1).map((p, i, arr) => ({
      id: uid('b'),
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [{
        author: 'human',
        segments: mergeTextSegments(i === arr.length - 1 ? [{ type: 'text', text: p }].concat(after) : [{ type: 'text', text: p }])
      }]
    }));
    doc.blocks.splice(idx + 1, 0, ...newBlocks);
    const last = newBlocks[newBlocks.length - 1];
    return { blockId: last.id, offset: paras[paras.length - 1].length };
  }

  function commitModelEdit(caret) {
    persist();
    renderDocument();
    if (ui.altSidebarOpen) closeAltSidebar();
    focusBlockAt(caret.blockId, caret.offset);
  }

  function editingActive() {
    return el.canvas.isContentEditable && !ui.markdownMode;
  }

  el.canvas.addEventListener('keydown', (e) => {
    if (!editingActive() || e.isComposing) return;
    const ms = getModelSelection();
    if (!ms) return;

    // Any edit over a selection goes through the model, so a paragraph element
    // is never deleted by the browser (and selections can span paragraphs).
    if (!ms.collapsed) {
      const printable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Enter' || printable) {
        e.preventDefault();
        pushUndo();
        let caret = deleteModelSelection(ms);
        if (e.key === 'Enter') caret = insertTextAt(caret, '\n\n');
        else if (printable) caret = insertTextAt(caret, e.key);
        commitModelEdit(caret);
      }
      return;
    }

    const block = doc.blocks[ms.si];
    const contentEl = el.canvas.querySelector(`.block-content[data-block-id="${block.id}"]`);
    if (contentEl) handleBlockKeydown(e, block, contentEl);
  });

  // Keep a collapsed caret inside a paragraph. Browsers can park it just past a
  // paragraph (for example after an alternative's dots at the end of a line),
  // where typed text would land outside the document model.
  document.addEventListener('selectionchange', () => {
    if (!editingActive()) return;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return;
    const node = sel.anchorNode;
    if (!node || !el.canvas.contains(node)) return;
    const elNode = node.nodeType === 1 ? node : node.parentElement;
    // Caret parked after an alternative's dots: move it to the end of its text.
    if (node.nodeType === 1 && node.classList.contains('alt-span') && sel.anchorOffset > 1) {
      const r = document.createRange();
      r.selectNodeContents(node.querySelector('.alt-text'));
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
      return;
    }
    if (elNode.closest('.block-content') && !elNode.closest('.alt-dots')) return;
    const blockEl = elNode.closest('.doc-block');
    let target = null;
    let atEnd = true;
    if (blockEl) {
      target = blockEl.querySelector('.block-content');
      const r = document.createRange();
      r.selectNodeContents(target);
      atEnd = elNode.closest('.alt-dots') ? true : r.comparePoint(node, sel.anchorOffset) >= 0;
    } else {
      const pt = resolvePoint(node, sel.anchorOffset, true);
      if (pt) {
        target = el.canvas.querySelector(`.block-content[data-block-id="${pt.blockId}"]`);
        atEnd = false;
      }
    }
    if (!target) return;
    if (elNode.closest('.alt-dots')) {
      // Just after the alternative's text, which is where the caret visually is.
      const altText = elNode.closest('.alt-span').querySelector('.alt-text');
      const r = document.createRange();
      r.selectNodeContents(altText);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
      return;
    }
    const r = document.createRange();
    r.selectNodeContents(target);
    r.collapse(!atEnd);
    sel.removeAllRanges();
    sel.addRange(r);
  });

  // Native typing inside one paragraph: copy the DOM back into the model.
  el.canvas.addEventListener('input', () => {
    if (!editingActive()) return;
    const els = blockContentEls();
    // If the browser changed paragraph structure anyway, rebuild from the model.
    const strayText = [...el.canvas.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (els.length !== doc.blocks.length || strayText) {
      renderDocument();
      return;
    }
    const ms = getModelSelection();
    if (ms) {
      for (let i = ms.si; i <= ms.ei; i++) {
        const ce = els[i];
        if (ce) syncBlockFromDom(ce.dataset.blockId, ce);
      }
    } else {
      els.forEach(ce => syncBlockFromDom(ce.dataset.blockId, ce));
    }
  });

  el.canvas.addEventListener('paste', (e) => {
    if (!editingActive()) return;
    e.preventDefault();
    const text = e.clipboardData?.getData('text/plain') || '';
    const ms = getModelSelection();
    if (!ms || !text) return;
    pushUndo();
    let caret = ms.collapsed ? { blockId: ms.start.blockId, offset: ms.start.offset } : deleteModelSelection(ms);
    caret = insertTextAt(caret, text);
    commitModelEdit(caret);
  });

  function copySelection(e) {
    const ms = getModelSelection();
    if (!ms || ms.collapsed) return null;
    e.preventDefault();
    e.clipboardData.setData('text/plain', modelSelectionText(ms));
    return ms;
  }

  el.canvas.addEventListener('copy', (e) => {
    if (!editingActive()) return;
    copySelection(e);
  });

  el.canvas.addEventListener('cut', (e) => {
    if (!editingActive()) return;
    const ms = copySelection(e);
    if (!ms) return;
    pushUndo();
    commitModelEdit(deleteModelSelection(ms));
  });

  // Dragging selected text around would move DOM nodes behind the model's back.
  el.canvas.addEventListener('dragstart', (e) => {
    if (e.target.closest && e.target.closest('.stash-item')) return;
    if (editingActive() && !e.dataTransfer.types.includes('text/x-writeon-stash')) e.preventDefault();
  });
  el.canvas.addEventListener('drop', (e) => {
    if (editingActive() && !e.dataTransfer.types.includes('text/x-writeon-stash')) e.preventDefault();
  });

  function getSelectionInBlock() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    const startBlockEl = (range.startContainer.nodeType === 1
      ? range.startContainer
      : range.startContainer.parentElement)?.closest('.block-content');
    const endBlockEl = (range.endContainer.nodeType === 1
      ? range.endContainer
      : range.endContainer.parentElement)?.closest('.block-content');
    if (!startBlockEl || startBlockEl !== endBlockEl) return null;

    const blockId = startBlockEl.dataset.blockId;
    const preStart = document.createRange();
    preStart.selectNodeContents(startBlockEl);
    preStart.setEnd(range.startContainer, range.startOffset);
    const startOffset = preStart.toString().length;

    const preEnd = document.createRange();
    preEnd.selectNodeContents(startBlockEl);
    preEnd.setEnd(range.endContainer, range.endOffset);
    const endOffset = preEnd.toString().length;

    const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    const ghostEl = startEl?.closest('.ghost-span');
    const altEl = startEl?.closest('.alt-span');

    return {
      blockId,
      startOffset,
      endOffset,
      text: range.toString(),
      ghostId: ghostEl?.dataset.ghostId || null,
      altId: altEl?.dataset.altId || null
    };
  }

  // ---- Cycling Alternatives Inline ----
  function cycleInlineAlt(blockId, altId, delta) {
    const block = doc.blocks.find(b => b.id === blockId);
    if (!block) return;
    const variant = block.paraVariants[block.activeParaIndex];
    const segIdx = variant.segments.findIndex(s => s.type === 'alt' && s.id === altId);
    if (segIdx < 0) return;
    const seg = variant.segments[segIdx];
    if (seg.options.length <= 1) return;

    seg.activeIndex = (seg.activeIndex + delta + seg.options.length) % seg.options.length;
    fixArticleAgreement(variant.segments, segIdx);
    Sound.click();
    persist();
    renderDocument();
    if (ui.altSidebarOpen && ui.altTarget?.altId === altId) {
      renderAltSidebar();
    }
    const span = el.canvas.querySelector(`.alt-span[data-alt-id="${altId}"]`);
    if (span) {
      span.classList.add('alt-flash');
      setTimeout(() => span.classList.remove('alt-flash'), 240);
    }
  }

  function cycleParaAlt(blockId, delta) {
    const block = doc.blocks.find(b => b.id === blockId);
    if (!block || block.paraVariants.length <= 1) return;
    block.activeParaIndex = (block.activeParaIndex + delta + block.paraVariants.length) % block.paraVariants.length;
    Sound.click();
    persist();
    renderDocument();
    if (ui.altSidebarOpen && ui.altTarget?.blockId === blockId && ui.altTarget?.scope === 'paragraph') {
      renderAltSidebar();
    }
  }

  // ---- Wrapping Selection into an Alt or Ghost ----
  function findWordBoundsAt(text, offset) {
    let start = offset;
    let end = offset;
    while (start > 0 && /[a-zA-Z0-9'’-]/.test(text[start - 1])) start--;
    while (end < text.length && /[a-zA-Z0-9'’-]/.test(text[end])) end++;
    return { start, end };
  }

  function findSentenceBoundsAt(text, offset) {
    const re = /[^.!?]+[.!?]+|[^.!?]+$/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const sStart = m.index;
      const sEnd = m.index + m[0].length;
      if (offset >= sStart && offset <= sEnd) {
        const leadingSpaces = m[0].match(/^\s*/)[0].length;
        return { start: sStart + leadingSpaces, end: sEnd };
      }
    }
    return { start: 0, end: text.length };
  }

  function wrapRangeAsSegment(blockId, startOffset, endOffset, makeSegmentFn) {
    const block = doc.blocks.find(b => b.id === blockId);
    if (!block || startOffset >= endOffset) return null;
    const variant = block.paraVariants[block.activeParaIndex];

    // Flatten non-overlapping text/segments across [startOffset, endOffset]
    const newSegments = [];
    let cursor = 0;
    let collected = '';
    let createdSeg = null;

    for (const seg of variant.segments) {
      const segText = seg.type === 'alt' ? (seg.options[seg.activeIndex]?.text || '') : seg.text;
      const segStart = cursor;
      const segEnd = cursor + segText.length;
      cursor = segEnd;

      if (segEnd <= startOffset || segStart >= endOffset) {
        newSegments.push(seg);
        continue;
      }

      // Overlaps target range
      if (segStart < startOffset) {
        newSegments.push({ type: 'text', text: segText.slice(0, startOffset - segStart) });
      }
      const sliceStart = Math.max(0, startOffset - segStart);
      const sliceEnd = Math.min(segText.length, endOffset - segStart);
      collected += segText.slice(sliceStart, sliceEnd);

      if (segEnd >= endOffset) {
        createdSeg = makeSegmentFn(collected);
        newSegments.push(createdSeg);
        if (segEnd > endOffset) {
          newSegments.push({ type: 'text', text: segText.slice(endOffset - segStart) });
        }
      }
    }

    if (!createdSeg && collected) {
      createdSeg = makeSegmentFn(collected);
      newSegments.push(createdSeg);
    }

    variant.segments = newSegments;
    return createdSeg;
  }

  function ensureAltForSelection(target, preferredScope) {
    if (!target) return null;
    const block = doc.blocks.find(b => b.id === target.blockId);
    if (!block) return null;

    if (preferredScope === 'paragraph') {
      return { blockId: block.id, scope: 'paragraph' };
    }

    if (target.altId) {
      const variant = block.paraVariants[block.activeParaIndex];
      const existing = variant.segments.find(s => s.type === 'alt' && s.id === target.altId);
      if (existing) {
        return { blockId: block.id, scope: existing.scope || preferredScope || 'word', altId: existing.id };
      }
    }

    const fullText = getBlockPlainText(block);
    let { startOffset, endOffset } = target;
    let scope = preferredScope || 'word';

    if (startOffset === endOffset) {
      if (scope === 'sentence') {
        const b = findSentenceBoundsAt(fullText, startOffset);
        startOffset = b.start;
        endOffset = b.end;
      } else {
        const b = findWordBoundsAt(fullText, startOffset);
        startOffset = b.start;
        endOffset = b.end;
      }
    } else {
      const selected = fullText.slice(startOffset, endOffset).trim();
      if (!preferredScope) {
        scope = selected.includes(' ') ? 'sentence' : 'word';
      }
    }

    if (startOffset >= endOffset) return null;
    pushUndo();
    const created = wrapRangeAsSegment(block.id, startOffset, endOffset, (txt) => ({
      type: 'alt',
      id: uid('alt'),
      scope,
      activeIndex: 0,
      options: [{ text: txt, author: 'human' }]
    }));
    if (!created) return null;
    persist();
    return { blockId: block.id, scope, altId: created.id };
  }

  // ---- Left Alternatives Sidebar ----
  function openAltSidebar(targetSpec, { focusInput = true } = {}) {
    if (!ui.chromeOn) setChrome(true);
    ui.altTarget = targetSpec;
    ui.liveDraft = '';
    ui.altSidebarOpen = true;
    el.altSidebar.classList.add('open');
    renderAltSidebar();
    renderDocument();
    if (focusInput && targetSpec) {
      setTimeout(() => el.altNewInput.focus(), 60);
    }
  }

  function closeAltSidebar() {
    ui.altSidebarOpen = false;
    ui.liveDraft = '';
    el.altSidebar.classList.remove('open');
    el.altNewInput.value = '';
    cleanupSingleOptionAlts();
    renderDocument();
  }

  // If an alt span only has 1 option left, unwrap it so the underline disappears (like in the video!)
  function cleanupSingleOptionAlts() {
    let changed = false;
    doc.blocks.forEach(block => {
      block.paraVariants.forEach(variant => {
        const out = [];
        variant.segments.forEach(seg => {
          if (seg.type === 'alt' && seg.options.length <= 1) {
            const txt = seg.options[0]?.text || '';
            if (out.length && out[out.length - 1].type === 'text') {
              out[out.length - 1].text += txt;
            } else {
              out.push({ type: 'text', text: txt });
            }
            changed = true;
          } else {
            out.push(seg);
          }
        });
        variant.segments = out;
      });
    });
    if (changed) persist();
  }

  function renderAltSidebar() {
    const scope = ui.altTarget?.scope || 'word';
    el.altTabs.forEach(t => t.classList.toggle('active', t.dataset.scope === scope));
    el.altList.innerHTML = '';

    if (!ui.altTarget) {
      el.altEmpty.classList.remove('hidden');
      el.altAddRow.classList.add('hidden');
      return;
    }

    const block = doc.blocks.find(b => b.id === ui.altTarget.blockId);
    if (!block) return;

    el.altEmpty.classList.add('hidden');
    el.altAddRow.classList.remove('hidden');

    if (scope === 'paragraph') {
      el.altNewInput.placeholder = 'add paragraph variation...';
      block.paraVariants.forEach((pv, idx) => {
        const text = pv.segments.map(s => (s.type === 'alt' ? s.options[s.activeIndex]?.text : s.text)).join('');
        const li = createAltListItem({
          text: text.length > 90 ? text.slice(0, 90) + '…' : text,
          author: pv.author || 'human',
          active: idx === block.activeParaIndex,
          canDelete: block.paraVariants.length > 1,
          onSelect: () => {
            block.activeParaIndex = idx;
            Sound.click();
            persist();
            renderAltSidebar();
            renderDocument();
          },
          onDelete: () => {
            pushUndo();
            block.paraVariants.splice(idx, 1);
            block.activeParaIndex = Math.min(block.activeParaIndex, block.paraVariants.length - 1);
            persist();
            renderAltSidebar();
            renderDocument();
          }
        });
        el.altList.appendChild(li);
      });
    } else {
      el.altNewInput.placeholder = scope === 'sentence' ? 'type sentence variation...' : 'type an alternative...';
      const variant = block.paraVariants[block.activeParaIndex];
      const segIdx = variant.segments.findIndex(s => s.type === 'alt' && s.id === ui.altTarget.altId);
      const seg = variant.segments[segIdx];
      if (!seg) return;

      seg.options.forEach((opt, idx) => {
        const li = createAltListItem({
          text: opt.text,
          author: opt.author || 'human',
          active: idx === seg.activeIndex && ui.liveDraft.length === 0,
          canDelete: seg.options.length > 1,
          onSelect: () => {
            seg.activeIndex = idx;
            fixArticleAgreement(variant.segments, segIdx);
            Sound.click();
            persist();
            renderAltSidebar();
            renderDocument();
          },
          onDelete: () => {
            pushUndo();
            seg.options.splice(idx, 1);
            seg.activeIndex = Math.min(seg.activeIndex, seg.options.length - 1);
            fixArticleAgreement(variant.segments, segIdx);
            persist();
            renderAltSidebar();
            renderDocument();
          }
        });
        el.altList.appendChild(li);
      });
    }
  }

  function createAltListItem({ text, author, active, canDelete, onSelect, onDelete }) {
    const li = document.createElement('li');
    li.className = 'alt-item' + (active ? ' active' : '');

    if (author === 'ai') {
      const bot = document.createElement('span');
      bot.className = 'alt-bot-point';
      bot.title = 'AI suggestion (bot-point)';
      bot.innerHTML = BOT_SVG;
      li.appendChild(bot);
    } else {
      const bullet = document.createElement('span');
      bullet.className = 'alt-bullet';
      li.appendChild(bullet);
    }

    const txt = document.createElement('span');
    txt.className = 'alt-item-text';
    txt.textContent = text;
    li.appendChild(txt);

    if (canDelete) {
      const del = document.createElement('button');
      del.className = 'alt-item-delete';
      del.textContent = '×';
      del.title = 'Remove alternative';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        onDelete();
      });
      li.appendChild(del);
    }

    li.addEventListener('click', onSelect);
    return li;
  }

  function commitNewAlt(text, author = 'human') {
    const clean = text.trim();
    if (!clean || !ui.altTarget) return;
    const block = doc.blocks.find(b => b.id === ui.altTarget.blockId);
    if (!block) return;

    pushUndo();
    if (ui.altTarget.scope === 'paragraph') {
      block.paraVariants.push({ author, segments: [{ type: 'text', text: clean }] });
      block.activeParaIndex = block.paraVariants.length - 1;
    } else {
      const variant = block.paraVariants[block.activeParaIndex];
      const segIdx = variant.segments.findIndex(s => s.type === 'alt' && s.id === ui.altTarget.altId);
      if (segIdx >= 0) {
        const seg = variant.segments[segIdx];
        seg.options.push({ text: clean, author });
        seg.activeIndex = seg.options.length - 1;
        fixArticleAgreement(variant.segments, segIdx);
      }
    }

    ui.liveDraft = '';
    el.altNewInput.value = '';
    Sound.click();
    persist();
    renderAltSidebar();
    renderDocument();
  }

  function triggerAiAlternatives(targetSpec) {
    if (!targetSpec) return;
    const block = doc.blocks.find(b => b.id === targetSpec.blockId);
    if (!block) return;

    let baseText = '';
    let existing = [];
    if (targetSpec.scope === 'paragraph') {
      baseText = getBlockPlainText(block);
      existing = block.paraVariants.map(pv => ({
        text: pv.segments.map(s => (s.type === 'alt' ? s.options[s.activeIndex]?.text : s.text)).join('')
      }));
    } else {
      const variant = block.paraVariants[block.activeParaIndex];
      const seg = variant.segments.find(s => s.type === 'alt' && s.id === targetSpec.altId);
      if (!seg) return;
      baseText = seg.options[seg.activeIndex]?.text || '';
      existing = seg.options;
    }

    const suggestions = window.WriteOnAI.generateAlternatives(baseText, targetSpec.scope, existing);
    if (!suggestions.length) {
      showToast('No additional AI suggestions found');
      return;
    }

    pushUndo();
    if (targetSpec.scope === 'paragraph') {
      suggestions.forEach(s => block.paraVariants.push({ author: 'ai', segments: [{ type: 'text', text: s }] }));
    } else {
      const variant = block.paraVariants[block.activeParaIndex];
      const seg = variant.segments.find(s => s.type === 'alt' && s.id === targetSpec.altId);
      suggestions.forEach(s => seg.options.push({ text: s, author: 'ai' }));
    }

    Sound.chime();
    persist();
    openAltSidebar(targetSpec, { focusInput: false });
  }

  // ---- Ghosting / Reviving ----
  function ghostSelection(target) {
    if (!target) return;
    if (target.ghostId) {
      reviveGhost(target.blockId, target.ghostId);
      return;
    }
    if (target.startOffset >= target.endOffset) {
      showToast('Highlight text first to ghost it');
      return;
    }
    pushUndo();
    wrapRangeAsSegment(target.blockId, target.startOffset, target.endOffset, (txt) => ({
      type: 'ghost',
      id: uid('gh'),
      text: txt
    }));
    Sound.click();
    persist();
    renderDocument();
  }

  function reviveGhost(blockId, ghostId) {
    const block = doc.blocks.find(b => b.id === blockId);
    if (!block) return;
    pushUndo();
    const variant = block.paraVariants[block.activeParaIndex];
    const out = [];
    variant.segments.forEach(seg => {
      if (seg.type === 'ghost' && seg.id === ghostId) {
        if (out.length && out[out.length - 1].type === 'text') {
          out[out.length - 1].text += seg.text;
        } else {
          out.push({ type: 'text', text: seg.text });
        }
      } else {
        out.push(seg);
      }
    });
    variant.segments = out;
    Sound.click();
    persist();
    renderDocument();
  }

  // ---- Right Stash Sidebar ----
  function setStashOpen(open) {
    ui.stashOpen = open;
    el.stashSidebar.classList.toggle('open', open);
    el.stashBtn.classList.toggle('active', open);
    if (open) renderStash();
  }

  function renderStash() {
    el.stashList.innerHTML = '';
    doc.stash.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'stash-item';
      card.draggable = true;
      card.dataset.stashId = item.id;

      card.addEventListener('dragstart', (e) => {
        card.classList.add('dragging');
        e.dataTransfer.setData('text/x-writeon-stash', item.id);
        e.dataTransfer.effectAllowed = 'copyMove';
      });
      card.addEventListener('dragend', () => card.classList.remove('dragging'));

      const actions = document.createElement('div');
      actions.className = 'stash-item-actions';

      const useBtn = document.createElement('button');
      useBtn.className = 'stash-mini-btn';
      useBtn.textContent = '↵';
      useBtn.title = 'Insert into page (Ctrl+Enter)';
      useBtn.addEventListener('click', () => insertStashAt(item.id, doc.blocks.length));

      const delBtn = document.createElement('button');
      delBtn.className = 'stash-mini-btn del';
      delBtn.textContent = '×';
      delBtn.title = 'Remove from Stash';
      delBtn.addEventListener('click', () => {
        pushUndo();
        doc.stash = doc.stash.filter(o => o.id !== item.id);
        persist();
        renderStash();
      });

      actions.appendChild(useBtn);
      actions.appendChild(delBtn);

      const editor = document.createElement('div');
      editor.className = 'stash-item-editor';
      editor.contentEditable = 'true';
      editor.spellcheck = false;
      editor.textContent = item.text;
      editor.addEventListener('input', () => {
        item.text = editor.textContent;
        persist();
      });
      editor.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          insertStashAt(item.id, doc.blocks.length);
        }
      });

      card.appendChild(actions);
      card.appendChild(editor);
      el.stashList.appendChild(card);
    });
  }

  function stashSelection(target) {
    if (!target || target.startOffset >= target.endOffset) {
      setStashOpen(!ui.stashOpen);
      return;
    }
    const text = target.text.trim();
    if (!text) return;

    pushUndo();
    doc.stash.unshift({ id: uid('ov'), text });
    // Remove stashed text from the document
    const block = doc.blocks.find(b => b.id === target.blockId);
    if (block) {
      const full = getBlockPlainText(block);
      const remaining = (full.slice(0, target.startOffset) + full.slice(target.endOffset)).replace(/\s{2,}/g, ' ').trim();
      if (remaining) {
        block.paraVariants[block.activeParaIndex].segments = [{ type: 'text', text: remaining }];
      } else if (doc.blocks.length > 1) {
        doc.blocks = doc.blocks.filter(b => b.id !== block.id);
      } else {
        block.paraVariants[block.activeParaIndex].segments = [{ type: 'text', text: '' }];
      }
    }

    Sound.click();
    persist();
    if (!ui.chromeOn) setChrome(true);
    setStashOpen(true);
    renderDocument();
    showToast('Stashed');
  }

  function insertStashAt(stashId, blockIndex) {
    const item = doc.stash.find(o => o.id === stashId);
    if (!item) return;
    pushUndo();
    doc.blocks.splice(blockIndex, 0, {
      id: uid('b'),
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [{ author: 'human', segments: [{ type: 'text', text: item.text }] }]
    });
    doc.stash = doc.stash.filter(o => o.id !== stashId);
    Sound.click();
    persist();
    renderStash();
    renderDocument();
    showToast('Moved from Stash into page');
  }

  // ---- The Lab (Diagnostics & Trim Preview) ----
  function setLabOpen(open) {
    ui.labOpen = open;
    el.labPopover.classList.toggle('hidden', !open);
    el.labBtn.classList.toggle('active', open);
    if (open) {
      el.labFilterInput.value = '';
      el.labItems.forEach(li => li.classList.remove('hidden'));
      el.labFilterInput.focus();
    }
  }

  function runLabDiagnostic(diagType, label) {
    clearModes();
    setLabOpen(false);
    const blockTexts = doc.blocks.map(b => ({
      id: b.id,
      text: getBlockPlainText(b),
      isHeading: b.isHeading
    }));
    const { marksByBlock, totalCount } = window.WriteOnAI.runDiagnostic(diagType, blockTexts);
    ui.activeDiag = { type: diagType, title: label, marksByBlock, totalCount };

    el.diagTitle.textContent = label;
    el.diagStats.textContent = totalCount === 0
      ? 'Nothing flagged — looks clean.'
      : `${totalCount} ${totalCount === 1 ? 'spot' : 'spots'} marked`;
    el.diagHint.textContent = totalCount > 0 ? 'Hover any marked span to see why.' : '';
    el.diagApplyBtn.classList.toggle('hidden', !(diagType === 'typos' && totalCount > 0));
    el.diagBar.classList.remove('hidden');
    Sound.chime();
    renderDocument();
  }

  function applyTypoFixes() {
    if (!ui.activeDiag || ui.activeDiag.type !== 'typos') return;
    pushUndo();
    for (const [blockId, marks] of ui.activeDiag.marksByBlock.entries()) {
      const block = doc.blocks.find(b => b.id === blockId);
      if (!block) continue;
      let text = getBlockPlainText(block);
      // Apply from end to start so offsets stay valid
      [...marks].reverse().forEach(mk => {
        if (mk.replacement !== undefined) {
          text = text.slice(0, mk.start) + mk.replacement + text.slice(mk.end);
        }
      });
      block.paraVariants[block.activeParaIndex].segments = [{ type: 'text', text }];
    }
    Sound.click();
    clearModes();
    persist();
    renderDocument();
    showToast('Fixed punctuation and typos');
  }

  function getAllTrimCuts() {
    if (!ui.activeTrim) return [];
    const list = [];
    doc.blocks.forEach(b => {
      const cuts = ui.activeTrim.cutsByBlock.get(b.id) || [];
      cuts.forEach(c => list.push({ ...c, blockId: b.id, ref: c }));
    });
    return list;
  }

  function startTrimPreview(percent, label) {
    el.trimBtns.forEach(b => b.classList.toggle('active', Number(b.dataset.trim) === percent));
    setLabOpen(false);
    clearModes();
    if (percent === 0) {
      renderDocument();
      return;
    }

    const blockTexts = doc.blocks.map(b => ({
      id: b.id,
      text: getBlockPlainText(b),
      isHeading: b.isHeading
    }));
    const { cutsByBlock, totalWords } = window.WriteOnAI.computeTrimCuts(blockTexts, percent);
    ui.activeTrim = {
      percent,
      title: label,
      cutsByBlock,
      totalWords,
      walkIndex: -1
    };

    Sound.chime();
    el.trimBar.classList.remove('hidden');
    updateTrimBar();
    renderDocument();
  }

  function updateTrimBar() {
    if (!ui.activeTrim) return;
    const { totalWords, cutsByBlock, title } = ui.activeTrim;
    let activeCutWords = 0;
    for (const [blockId, cuts] of cutsByBlock.entries()) {
      const block = doc.blocks.find(b => b.id === blockId);
      if (!block) continue;
      const text = getBlockPlainText(block);
      cuts.forEach(c => {
        if (!c.kept) activeCutWords += countWords(text.slice(c.start, c.end));
      });
    }
    const nextWords = Math.max(0, totalWords - activeCutWords);
    const pct = totalWords > 0 ? Math.round((activeCutWords / totalWords) * 100) : 0;
    el.trimTitle.textContent = title;
    el.trimStats.textContent = `${totalWords} → ${nextWords} words · -${pct}%`;

    const all = getAllTrimCuts();
    if (ui.activeTrim.walkIndex >= 0 && all.length > 0) {
      el.trimWalkControls.classList.remove('hidden');
      el.trimWalkCounter.textContent = `${ui.activeTrim.walkIndex + 1} of ${all.length}`;
    } else {
      el.trimWalkControls.classList.add('hidden');
    }
  }

  function commitTrimCuts() {
    if (!ui.activeTrim) return;
    pushUndo();
    for (const [blockId, cuts] of ui.activeTrim.cutsByBlock.entries()) {
      const block = doc.blocks.find(b => b.id === blockId);
      if (!block) continue;
      const activeCuts = cuts.filter(c => !c.kept);
      if (!activeCuts.length) continue;
      let text = getBlockPlainText(block);
      [...activeCuts].reverse().forEach(c => {
        text = text.slice(0, c.start) + text.slice(c.end);
      });
      text = text.replace(/\s{2,}/g, ' ').replace(/\s+([.,!?;:])/g, '$1').trim();
      block.paraVariants[block.activeParaIndex].segments = [{ type: 'text', text }];
    }
    doc.blocks = doc.blocks.filter(b => getBlockPlainText(b).trim().length > 0);
    Sound.click();
    clearModes();
    el.trimBtns.forEach(b => b.classList.toggle('active', b.dataset.trim === '0'));
    persist();
    renderDocument();
    showToast('Applied cuts (Ctrl+Z to undo)');
  }

  // ---- Chrome, Annotations & Markdown ----
  function setChrome(on) {
    ui.chromeOn = on;
    el.body.classList.toggle('chrome-on', on);
    el.body.classList.toggle('chrome-off', !on);
    if (!on) {
      closeAltSidebar();
      setStashOpen(false);
      setLabOpen(false);
    }
  }

  function toggleMarkdownMode() {
    ui.markdownMode = !ui.markdownMode;
    el.toggleMarkdownBtn.classList.toggle('active', ui.markdownMode);
    if (ui.markdownMode) {
      clearModes();
      const md = docToCleanMarkdown();
      el.markdownView.value = md;
      el.canvas.classList.add('hidden');
      el.markdownView.classList.remove('hidden');
      el.markdownView.focus();
    } else {
      // Sync back if edited
      const raw = el.markdownView.value.trim();
      if (raw) {
        const currentMd = docToCleanMarkdown();
        if (raw !== currentMd) {
          pushUndo();
          const paras = raw.split(/\n{2,}/);
          doc.blocks = paras.map((p, idx) => {
            const isHeading = p.startsWith('# ');
            const clean = isHeading ? p.slice(2) : p;
            return {
              id: uid('b'),
              isHeading: isHeading || (idx === 0 && doc.blocks[0]?.isHeading),
              activeParaIndex: 0,
              paraVariants: [{ author: 'human', segments: [{ type: 'text', text: clean }] }]
            };
          });
          persist();
        }
      }
      el.markdownView.classList.add('hidden');
      el.canvas.classList.remove('hidden');
      renderDocument();
    }
  }

  // ---- Save / Export / Import / Post to X ----
  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportJson() {
    const titleSlug = (getBlockPlainText(doc.blocks[0] || {}) || 'write-on')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'write-on';
    downloadFile(`${titleSlug}.writeon.json`, JSON.stringify(doc, null, 2), 'application/json');
    showToast(`Saved ${titleSlug}.writeon.json`);
  }

  function exportMarkdown() {
    const titleSlug = (getBlockPlainText(doc.blocks[0] || {}) || 'write-on')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'write-on';
    const md = docToCleanMarkdown();
    downloadFile(`${titleSlug}.md`, md, 'text/markdown');
    showToast(`Exported ${titleSlug}.md`);
  }

  // ---- Context Menu ----
  function hideContextMenu() {
    el.ctxMenu.classList.add('hidden');
  }

  function showContextMenu(x, y, target) {
    ui.ctxTarget = target;
    const shortLabel = target.text && target.text.trim().length > 0 && target.text.trim().length <= 18
      ? `"${target.text.trim()}"`
      : 'selection';
    el.ctxAltLabel.textContent = `Alternatives for ${shortLabel}`;
    el.ctxAiLabel.textContent = `AI alternatives for ${shortLabel}`;
    el.ctxGhostLabel.textContent = target.ghostId ? 'Revive it' : 'Ghost it';

    el.ctxMenu.classList.remove('hidden');
    const mw = el.ctxMenu.offsetWidth;
    const mh = el.ctxMenu.offsetHeight;
    const left = Math.min(x, window.innerWidth - mw - 12);
    const top = Math.min(y, window.innerHeight - mh - 12);
    el.ctxMenu.style.left = `${Math.max(8, left)}px`;
    el.ctxMenu.style.top = `${Math.max(8, top)}px`;
  }

  // ---- Event Wiring ----
  el.wordCountBtn.addEventListener('click', () => {
    Sound.click();
    setChrome(!ui.chromeOn);
  });

  el.toggleAnnotationsBtn.addEventListener('click', () => {
    ui.annotationsOn = !ui.annotationsOn;
    el.body.classList.toggle('annotations-on', ui.annotationsOn);
    el.toggleAnnotationsBtn.classList.toggle('active', ui.annotationsOn);
    Sound.click();
  });

  el.toggleMarkdownBtn.addEventListener('click', () => {
    Sound.click();
    toggleMarkdownMode();
  });

  el.shortcutsBtn.addEventListener('click', () => {
    el.shortcutsModal.classList.remove('hidden');
  });

  // Alternatives Sidebar events
  el.altTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const nextScope = tab.dataset.scope;
      if (!ui.altTarget) return;
      if (nextScope === 'paragraph') {
        openAltSidebar({ blockId: ui.altTarget.blockId, scope: 'paragraph' });
      } else {
        const block = doc.blocks.find(b => b.id === ui.altTarget.blockId);
        if (!block) return;
        const variant = block.paraVariants[block.activeParaIndex];
        const existingAlt = variant.segments.find(s => s.type === 'alt' && s.scope === nextScope)
          || variant.segments.find(s => s.type === 'alt');
        if (existingAlt) {
          openAltSidebar({ blockId: block.id, scope: nextScope, altId: existingAlt.id });
        } else {
          const spec = ensureAltForSelection({ blockId: block.id, startOffset: 0, endOffset: 0, text: '' }, nextScope);
          if (spec) openAltSidebar(spec);
        }
      }
    });
  });

  el.altNewInput.addEventListener('input', () => {
    ui.liveDraft = el.altNewInput.value;
    renderDocument();
  });

  el.altNewInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitNewAlt(el.altNewInput.value, 'human');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeAltSidebar();
    } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && el.altNewInput.value === '' && ui.altTarget) {
      e.preventDefault();
      const delta = e.key === 'ArrowUp' ? -1 : 1;
      if (ui.altTarget.scope === 'paragraph') {
        cycleParaAlt(ui.altTarget.blockId, delta);
      } else if (ui.altTarget.altId) {
        cycleInlineAlt(ui.altTarget.blockId, ui.altTarget.altId, delta);
      }
    }
  });

  el.altAiBtn.addEventListener('click', () => {
    triggerAiAlternatives(ui.altTarget);
  });

  // Stash events
  el.stashBtn.addEventListener('click', () => {
    Sound.click();
    setStashOpen(!ui.stashOpen);
  });

  el.stashAddBtn.addEventListener('click', () => {
    pushUndo();
    const item = { id: uid('ov'), text: '' };
    doc.stash.unshift(item);
    persist();
    renderStash();
    const first = el.stashList.querySelector('.stash-item-editor');
    if (first) first.focus();
  });

  // Lab events
  el.labBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    Sound.click();
    setLabOpen(!ui.labOpen);
  });

  el.labExplainBtn.addEventListener('click', () => {
    el.labExplainBtn.classList.toggle('active');
    const show = el.labExplainBtn.classList.contains('active');
    document.querySelectorAll('.lab-item-desc').forEach(d => d.classList.toggle('hidden', !show));
  });

  el.labFilterInput.addEventListener('input', () => {
    const q = el.labFilterInput.value.trim().toLowerCase();
    el.labItems.forEach(li => {
      const txt = li.textContent.toLowerCase();
      li.classList.toggle('hidden', q && !txt.includes(q));
    });
  });

  el.labItems.forEach(li => {
    li.addEventListener('click', () => {
      const name = li.querySelector('.lab-item-name').textContent;
      runLabDiagnostic(li.dataset.diag, name);
    });
  });

  el.trimBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const pct = Number(btn.dataset.trim);
      const label = btn.querySelector('.trim-label').textContent;
      startTrimPreview(pct, label);
    });
  });

  el.diagApplyBtn.addEventListener('click', applyTypoFixes);
  el.diagDoneBtn.addEventListener('click', () => {
    clearModes();
    renderDocument();
  });

  el.trimMakeCutsBtn.addEventListener('click', commitTrimCuts);
  el.trimDoneBtn.addEventListener('click', () => {
    clearModes();
    el.trimBtns.forEach(b => b.classList.toggle('active', b.dataset.trim === '0'));
    renderDocument();
  });

  el.trimWalkBtn.addEventListener('click', () => {
    const all = getAllTrimCuts();
    if (!all.length) return;
    ui.activeTrim.walkIndex = 0;
    updateTrimBar();
    renderDocument();
    const cur = el.canvas.querySelector('.trim-walk-current');
    if (cur) cur.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  el.trimWalkKeep.addEventListener('click', () => {
    const all = getAllTrimCuts();
    if (!all.length || ui.activeTrim.walkIndex < 0) return;
    all[ui.activeTrim.walkIndex].ref.kept = true;
    ui.activeTrim.walkIndex = (ui.activeTrim.walkIndex + 1) % all.length;
    Sound.click();
    updateTrimBar();
    renderDocument();
    const cur = el.canvas.querySelector('.trim-walk-current');
    if (cur) cur.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  el.trimWalkCut.addEventListener('click', () => {
    const all = getAllTrimCuts();
    if (!all.length || ui.activeTrim.walkIndex < 0) return;
    all[ui.activeTrim.walkIndex].ref.kept = false;
    ui.activeTrim.walkIndex = (ui.activeTrim.walkIndex + 1) % all.length;
    Sound.click();
    updateTrimBar();
    renderDocument();
    const cur = el.canvas.querySelector('.trim-walk-current');
    if (cur) cur.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  el.trimWalkNext.addEventListener('click', () => {
    const all = getAllTrimCuts();
    if (!all.length || ui.activeTrim.walkIndex < 0) return;
    ui.activeTrim.walkIndex = (ui.activeTrim.walkIndex + 1) % all.length;
    Sound.click();
    updateTrimBar();
    renderDocument();
    const cur = el.canvas.querySelector('.trim-walk-current');
    if (cur) cur.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  // Bottom-left actions
  async function saveToFileNow() {
    if (!store.available || !store.name) {
      showToast(notSavingMessage());
      return;
    }
    store.dirty = true;
    await saveNow();
    if (!store.dirty) showToast(`Saved ${store.name}`);
  }

  el.saveBtn.addEventListener('click', saveToFileNow);
  el.openBtn.addEventListener('click', openFileModal);

  // File modal actions
  // ---- Documents modal ----
  function formatModified(ts) {
    const d = new Date(ts * 1000);
    const sameDay = d.toDateString() === new Date().toDateString();
    return sameDay
      ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  }

  async function renderDocList() {
    const list = el.docList;
    list.innerHTML = '';
    // The folder button appears whenever we are not on server.py and the browser can pick folders.
    const usingServer = store.available && store.backend.kind === 'server';
    el.docFolderBtn.classList.toggle('hidden', usingServer || !folderPickerSupported);
    el.docFolderBtn.textContent = store.pendingHandle && !store.available
      ? `Reconnect folder “${store.pendingHandle.name}”`
      : store.available ? 'Change documents folder...' : 'Choose a folder for your documents...';
    el.docFolderBtn.classList.toggle('primary', !store.available);
    if (!store.available) {
      el.docFolder.textContent = folderPickerSupported
        ? 'Not saving yet. Choose a folder and each document is saved there as a .md file.'
        : 'Not saving. Run python3 server.py, or open this page in Chrome or Edge to save to a folder.';
      return;
    }
    let docs = [];
    try {
      await saveNow();
      docs = await listDocuments();
    } catch (err) {
      el.docFolder.textContent = `Could not list documents: ${err.message}`;
      return;
    }
    el.docFolder.textContent = usingServer
      ? `Saved as .md files in ${store.folder}`
      : `Saved as .md files in the folder “${store.folder}”`;
    docs.forEach(info => {
      const li = document.createElement('li');
      li.className = 'doc-list-item' + (info.name === store.name ? ' current' : '');
      const title = document.createElement('span');
      title.className = 'doc-list-title';
      title.textContent = info.title;
      const meta = document.createElement('span');
      meta.className = 'doc-list-meta';
      meta.textContent = `${info.name} · ${formatModified(info.modified)}`;
      li.append(title, meta);
      li.addEventListener('click', async () => {
        if (info.name !== store.name) await openDocument(info.name);
        el.fileModal.classList.add('hidden');
      });
      list.appendChild(li);
    });
  }

  el.docFolderBtn.addEventListener('click', async () => {
    const reconnect = !!store.pendingHandle && !store.available;
    if (await chooseFolder({ reconnect })) el.fileModal.classList.add('hidden');
    else renderDocList();
  });

  function openFileModal() {
    el.fileModal.classList.remove('hidden');
    renderDocList();
  }

  // New blank document, with its "Untitled" title selected so typing replaces it.
  async function newDocument() {
    if (!(await createDocument(window.WRITE_ON_BLANK_DOC))) return;
    el.fileModal.classList.add('hidden');
    const title = el.canvas.querySelector('.block-content');
    if (title) {
      el.canvas.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(title);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  document.getElementById('doc-new-btn').addEventListener('click', newDocument);

  document.getElementById('doc-sample-btn').addEventListener('click', async () => {
    if (await createDocument(window.WRITE_ON_SAMPLE_DOC, { toastMsg: "Created a copy of Jason Fried's sample essay" })) {
      el.fileModal.classList.add('hidden');
    }
  });

  document.getElementById('doc-import-btn').addEventListener('click', () => el.fileInput.click());
  document.getElementById('doc-export-md-btn').addEventListener('click', () => {
    exportMarkdown();
    el.fileModal.classList.add('hidden');
  });
  document.getElementById('doc-export-json-btn').addEventListener('click', () => {
    exportJson();
    el.fileModal.classList.add('hidden');
  });

  el.fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      let imported;
      try {
        const text = String(reader.result || '');
        if (file.name.endsWith('.json')) {
          const parsed = JSON.parse(text);
          if (!parsed || !Array.isArray(parsed.blocks)) throw new Error('not a Write_On file');
          imported = normalizeDoc(parsed);
        } else {
          imported = parseDocFile(text);
        }
      } catch (err) {
        showToast('Could not parse file');
        return;
      }
      if (store.available) {
        // Imports become a new .md document in the documents folder.
        if (await createDocument(imported, { toastMsg: `Imported ${file.name}` })) {
          el.fileModal.classList.add('hidden');
        }
      } else {
        doc = imported;
        resetEditorState();
        el.fileModal.classList.add('hidden');
        renderAll();
        showToast(`Opened ${file.name} (not saved yet: choose a folder in Documents)`);
      }
    };
    reader.readAsText(file);
    el.fileInput.value = '';
  });

  // Modal close handlers
  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close)?.classList.add('hidden');
    });
  });
  document.querySelectorAll('.modal-backdrop').forEach(bg => {
    bg.addEventListener('click', (e) => {
      if (e.target === bg) bg.classList.add('hidden');
    });
  });

  // Right-click Context Menu on Editor
  el.canvas.addEventListener('contextmenu', (e) => {
    if (ui.activeTrim || ui.activeDiag) return;
    const blockEl = e.target.closest('.block-content');
    if (!blockEl) return;
    e.preventDefault();

    let target = getSelectionInBlock();
    const ghostEl = e.target.closest('.ghost-span');
    const altEl = e.target.closest('.alt-span');

    if (!target || target.blockId !== blockEl.dataset.blockId) {
      target = {
        blockId: blockEl.dataset.blockId,
        startOffset: 0,
        endOffset: 0,
        text: altEl ? (altEl.querySelector('.alt-text')?.textContent || '') : (ghostEl ? ghostEl.textContent : ''),
        ghostId: ghostEl?.dataset.ghostId || null,
        altId: altEl?.dataset.altId || null
      };
    } else {
      if (ghostEl) target.ghostId = ghostEl.dataset.ghostId;
      if (altEl && !target.text) {
        target.altId = altEl.dataset.altId;
        target.text = altEl.querySelector('.alt-text')?.textContent || '';
      }
    }

    showContextMenu(e.clientX, e.clientY, target);
  });

  el.ctxMenu.addEventListener('click', (e) => {
    const item = e.target.closest('.ctx-item');
    if (!item) return;
    const action = item.dataset.action;
    const target = ui.ctxTarget;
    hideContextMenu();
    if (!target) return;

    if (action === 'alternatives') {
      const spec = ensureAltForSelection(target);
      if (spec) openAltSidebar(spec);
    } else if (action === 'ai-alternatives') {
      const spec = ensureAltForSelection(target);
      if (spec) triggerAiAlternatives(spec);
    } else if (action === 'ghost') {
      ghostSelection(target);
    } else if (action === 'stash') {
      stashSelection(target);
    }
  });

  // Click outside popovers to dismiss
  document.addEventListener('click', (e) => {
    if (!el.ctxMenu.contains(e.target)) hideContextMenu();
    if (ui.labOpen && !el.labPopover.contains(e.target) && !el.labBtn.contains(e.target)) {
      setLabOpen(false);
    }
  });

  // Global Keyboard Shortcuts & Hover Arrow Cycling
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    const inInput = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);

    // Hover + Left/Right arrow cycling (the signature Write_On interaction!)
    if (!inInput && !mod && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      if (ui.hoveredAlt) {
        e.preventDefault();
        cycleInlineAlt(ui.hoveredAlt.blockId, ui.hoveredAlt.altId, delta);
        return;
      }
      if (ui.hoveredParaBlockId && document.activeElement?.getAttribute('contenteditable') !== 'true') {
        e.preventDefault();
        cycleParaAlt(ui.hoveredParaBlockId, delta);
        return;
      }
    }

    // Select the whole document (not the whole page) unless typing in a field.
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a' && !inInput &&
        !ui.markdownMode && el.canvas.isContentEditable &&
        !(document.activeElement?.isContentEditable && !el.canvas.contains(document.activeElement))) {
      e.preventDefault();
      el.canvas.focus({ preventScroll: true });
      const r = document.createRange();
      r.selectNodeContents(el.canvas);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      return;
    }

    // New document: Ctrl+Alt+N (Cmd+Option+N on Mac). Ctrl/Cmd+N and
    // Ctrl/Cmd+Shift+N belong to the browser. e.code is used because Option+N
    // on a Mac produces a dead key rather than "n".
    if (mod && e.altKey && !e.shiftKey && e.code === 'KeyN') {
      e.preventDefault();
      newDocument();
      return;
    }

    if (mod && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      const sel = getSelectionInBlock();
      if (sel) {
        const spec = ensureAltForSelection(sel);
        if (spec) openAltSidebar(spec);
      } else if (ui.altSidebarOpen) {
        closeAltSidebar();
      } else {
        // Open on first alt in doc for convenience
        const firstBlock = doc.blocks.find(b => b.paraVariants[b.activeParaIndex].segments.some(s => s.type === 'alt'));
        if (firstBlock) {
          const seg = firstBlock.paraVariants[firstBlock.activeParaIndex].segments.find(s => s.type === 'alt');
          openAltSidebar({ blockId: firstBlock.id, scope: seg.scope || 'word', altId: seg.id });
        } else {
          openAltSidebar(null);
        }
      }
      return;
    }

    if (mod && e.shiftKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      const sel = getSelectionInBlock();
      if (sel) {
        const spec = ensureAltForSelection(sel);
        if (spec) triggerAiAlternatives(spec);
      } else if (ui.altTarget) {
        triggerAiAlternatives(ui.altTarget);
      }
      return;
    }

    if (mod && !e.shiftKey && e.key.toLowerCase() === 'g') {
      e.preventDefault();
      const sel = getSelectionInBlock();
      if (sel) ghostSelection(sel);
      return;
    }

    if (mod && e.shiftKey && e.key.toLowerCase() === 'o') {
      e.preventDefault();
      const sel = getSelectionInBlock();
      if (sel && sel.startOffset < sel.endOffset) {
        stashSelection(sel);
      } else {
        if (!ui.chromeOn) setChrome(true);
        setStashOpen(!ui.stashOpen);
      }
      return;
    }

    if (mod && !e.shiftKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      if (!ui.chromeOn) setChrome(true);
      setLabOpen(!ui.labOpen);
      return;
    }

    if (mod && !e.shiftKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveToFileNow();
      return;
    }

    if (mod && !e.shiftKey && e.key.toLowerCase() === 'z' && !inInput) {
      e.preventDefault();
      undo();
      return;
    }

    if (mod && e.shiftKey && e.key.toLowerCase() === 'z' && !inInput) {
      e.preventDefault();
      redo();
      return;
    }

    if (e.key === 'Escape') {
      hideContextMenu();
      if (ui.labOpen) setLabOpen(false);
      else if (ui.altSidebarOpen) closeAltSidebar();
      else if (ui.activeTrim || ui.activeDiag) {
        clearModes();
        renderDocument();
      }
      document.querySelectorAll('.modal-backdrop').forEach(m => m.classList.add('hidden'));
    }
  });

  function renderAll() {
    renderDocument();
    updateSaveState();
    if (ui.altSidebarOpen) renderAltSidebar();
    if (ui.stashOpen) renderStash();
  }

  // Initial render (starts clean with chrome-off, click word count top-left to turn on),
  // then open the most recent .md document from disk.
  renderAll();
  bootStore();
})();
