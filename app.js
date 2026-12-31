(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  let FILES = ['solution.h', 'solution.cpp', 'main.cpp'];
  const QUOTES = [
    { text: 'The purpose of computing is insight, not numbers.', author: 'RICHARD HAMMING', source: 'The Art of Doing Science and Engineering' },
    { text: 'Simplicity is prerequisite for reliability.', author: 'E. W. DIJKSTRA', source: 'On the role of scientific thought' },
    { text: 'Talk is cheap. Show me the code.', author: 'LINUS TORVALDS', source: 'Linux kernel mailing list' },
    { text: 'The function of good software is to make the complex appear to be simple.', author: 'GRADY BOOCH', source: 'Object-oriented analysis and design' },
    { text: 'Programs must be written for people to read, and only incidentally for machines to execute.', author: 'HAROLD ABELSON & GERALD SUSSMAN', source: 'Structure and Interpretation of Computer Programs' },
    { text: 'It is not enough to be busy; so are the ants. The question is: What are we busy about?', author: 'HENRY DAVID THOREAU', source: 'Walden' },
    { text: 'Well done is better than well said.', author: 'BENJAMIN FRANKLIN', source: 'Poor Richard’s Almanack' },
    { text: 'An investment in knowledge pays the best interest.', author: 'BENJAMIN FRANKLIN', source: 'The Pennsylvania Gazette' }
  ];

  const sessions = new Map();
  let navigation = 0;
  let settingCode = false;
  function session(id) {
    if (!sessions.has(id)) sessions.set(id, { views: new Map(), output: '', status: 'Ready', outputClass: 'output-content', running: false, timer: null, save: Promise.resolve() });
    return sessions.get(id);
  }
  function viewKey(id, file) { return id + '/' + file; }
  function rememberView() {
    if (!state.currentTask || !state.editor?.getHistory) return;
    session(state.currentTask.id).views.set(state.activeFile, {
      history: state.editor.getHistory(), cursor: state.editor.getCursor(),
      scroll: state.editor.getScrollInfo()
    });
  }
  function restoreView() {
    const v = state.currentTask && session(state.currentTask.id).views.get(state.activeFile);
    if (!v || !state.editor?.setHistory) return;
    state.editor.setHistory(v.history);
    state.editor.setCursor(v.cursor);
    state.editor.scrollTo(v.scroll.left, v.scroll.top);
  }
  function displayTerminal(id) {
    if (state.currentTask?.id !== id) return;
    const t = session(id);
    $('#output-content').textContent = t.output || 'Press Ctrl + Enter to compile.';
    $('#output-content').className = t.outputClass;
    $('#output-status').textContent = t.status;
    renderGrade(t.grade);
    const button = $('#run-btn');
    button.disabled = t.running;
    button.innerHTML = t.running ? '<span class="button-spinner"></span> Compiling…' : icon('play') + ' Compile';
  }
  const state = {
    tasks: [], currentTask: null, files: {}, activeFile: FILES[0], editor: null,
    collapsed: false, dragging: false, saveTimer: null, toastTimer: null,
    settings: {},
    compilerReady: false, resourceMode: 'text', activeSpecial: null,
  };

  function icon(name) {
    return `<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function notify(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.remove('hidden');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.add('hidden'), 2600);
  }

  async function api(url, options = {}) { return window.studioApi(url, options); }
  function chooseQuote() {
    const quote = QUOTES[Math.floor(Math.random() * QUOTES.length)];
    $('#quote-text').textContent = quote.text;
    $('#quote-author').textContent = quote.author;
    $('#quote-source').textContent = quote.source;
  }

  async function loadTasks() {
    const response = await api('/api/tasks');
    state.tasks = response.tasks || [];
    $('#task-count').textContent = String(state.tasks.length).padStart(2, '0');
    renderHomeTasks();
    renderTaskMenu();
  }


  function progressInfo(task) {
    const score = Number(task.score || 0);
    if (score < 0) return { score, cls: 'failed', label: 'D · 0', title: 'Last test failed' };
    if (score >= 55) return { score, cls: 'complete', label: 'C · 55', title: 'Basic functionality and both bonuses passed' };
    if (score >= 40) return { score, cls: 'advanced', label: 'D · ' + score, title: 'Advanced functionality' };
    if (score >= 30) return { score, cls: score === 30 ? 'basis' : 'advanced', label: String(score), title: `${score} points` };
    return { score: 0, cls: 'idle', label: '—', title: 'Not tested yet' };
  }

  function renderHomeTasks() {
    const list = $('#home-task-list');
    const query = ($('#task-search').value || '').trim().toLocaleLowerCase('en');
    const items = state.tasks.filter((task) => task.title.toLocaleLowerCase('en').includes(query));
    if (!items.length) {
      list.innerHTML = `<div class="empty-search">${query ? 'No matching tasks.' : 'No tasks yet.'}</div>`;
      return;
    }
    list.innerHTML = items.map((task) => {
      const index = state.tasks.findIndex((entry) => entry.id === task.id) + 1;
      const progress = progressInfo(task);
      return `<button class="task-card" type="button" data-task-id="${escapeHtml(task.id)}">
        <span class="task-number">${String(index).padStart(2, '0')}</span>
        <span class="task-card-copy"><strong>${escapeHtml(task.title)}</strong></span>
        <span class="task-progress ${progress.cls}" title="${escapeHtml(progress.title)}">${progress.label}</span>
        <span class="task-card-state">${icon('arrow-right')}</span>
      </button>`;
    }).join('');
    list.querySelectorAll('[data-task-id]').forEach((button) => {
      button.addEventListener('click', () => openTask(button.dataset.taskId));
    });
  }

  function renderTaskMenu() {
    const menu = $('#task-menu');
    menu.innerHTML = state.tasks.map((task, index) => `
      <button class="task-menu-item ${state.currentTask?.id === task.id ? 'active' : ''}" type="button" data-task-id="${escapeHtml(task.id)}">
        <span class="menu-index">${String(index + 1).padStart(2, '0')}</span>
        <span>${escapeHtml(task.title)}</span>
        <span class="menu-state ${progressInfo(task).cls}">${escapeHtml(progressInfo(task).label)}</span>
      </button>`).join('') + `
      <div class="task-menu-divider"></div>
      <button class="task-menu-item task-menu-add" type="button" data-action="new-task">${icon('plus')}<span>Create task</span></button>`;
    menu.querySelectorAll('[data-task-id]').forEach((button) => {
      button.addEventListener('click', async () => {
        closeTaskMenu();
        await openTask(button.dataset.taskId);
      });
    });
    menu.querySelector('[data-action="new-task"]')?.addEventListener('click', () => {
      closeTaskMenu(); openModal('new-task-modal'); $('#new-task-title').focus();
    });
  }

  function initEditor() {
    const input = $('#code-editor');
    const shell = document.createElement('div');
    shell.className = 'source-editor';
    input.parentNode.insertBefore(shell, input);
    const gutter = document.createElement('div');
    gutter.className = 'source-gutter'; gutter.setAttribute('aria-hidden', 'true');
    const numbers = document.createElement('pre'); gutter.appendChild(numbers);
    const area = document.createElement('div'); area.className = 'source-area';
    const paint = document.createElement('pre'); paint.className = 'source-paint';
    paint.setAttribute('aria-hidden', 'true');
    shell.append(gutter, area); area.append(paint, input);
    input.wrap = 'off'; input.spellcheck = false;
    input.style.display = 'block';
    function highlight(source) {
      const tokens = /(^[ \t]*#[^\n]*|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/gm;
      const keywords = new Set('class struct enum public private protected const static void int double float bool char auto return if else for while do switch case default break continue throw try catch new delete virtual override explicit friend namespace using template typename constexpr nullptr true false this std string vector ostream istream size_t unsigned long short signed operator'.split(' '));
      let html = '', last = 0;
      for (const match of source.matchAll(tokens)) {
        html += escapeHtml(source.slice(last, match.index));
        const t = match[0], v = t.trimStart();
        const kind = v.startsWith('//') || v.startsWith('/*') ? 'comment' :
          v.startsWith('#') ? 'directive' : v[0] === '"' || v[0] === "'" ? 'string' :
          /^\d/.test(v) ? 'number' : keywords.has(v) ? 'keyword' : '';
        html += kind ? '<span class="tok-' + kind + '">' + escapeHtml(t) + '</span>' : escapeHtml(t);
        last = match.index + t.length;
      }
      paint.innerHTML = html + escapeHtml(source.slice(last)) + '\n';
      numbers.textContent = Array.from({length: source.split('\n').length}, (_, i) => i + 1).join('\n');
      sync();
    }
    function sync() {
      paint.style.transform = 'translate(' + (-input.scrollLeft) + 'px,' + (-input.scrollTop) + 'px)';
      numbers.style.transform = 'translateY(' + (-input.scrollTop) + 'px)';
    }
    state.editor = {
      setValue(value) { input.value = value; highlight(value); },
      getValue() { return input.value; }, refresh() {}, clearHistory() {},
      scrollTo(x,y) { input.scrollLeft = x; input.scrollTop = y; sync(); }
    };
    input.addEventListener('scroll', sync);
    input.addEventListener('input', () => {
      highlight(input.value);
      if (!state.currentTask || settingCode) return;
      state.files[state.activeFile] = input.value;
      $('#save-state').innerHTML = '<span></span> Unsaved';
      scheduleSave();
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Tab') {
        e.preventDefault();
        input.setRangeText('    ', input.selectionStart, input.selectionEnd, 'end');
        input.dispatchEvent(new Event('input', {bubbles:true}));
      }
    });
    $('#editor-fallback-note').classList.add('hidden');
    highlight(input.value);
  }
  function getCode() { return state.editor ? state.editor.getValue() : ''; }
  function setCode(value) {
    if (!state.editor) return;
    settingCode = true;
    state.editor.setValue(value ?? '');
    settingCode = false;
    state.editor.clearHistory?.();
    state.editor.refresh?.();
  }

  function refreshEditor(resetScroll = false) {
    const refresh = () => {
      state.editor?.refresh?.();
      if (resetScroll) state.editor?.scrollTo?.(0, 0);
    };
    requestAnimationFrame(() => { refresh(); requestAnimationFrame(refresh); });
    setTimeout(refresh, 180);
  }

  function updateFileTabs() {
    document.querySelectorAll('.file-tab').forEach((tab) => {
      const active = tab.dataset.file
        ? (!state.activeSpecial && tab.dataset.file === state.activeFile)
        : (tab.dataset.special && tab.dataset.special === state.activeSpecial);
      tab.classList.toggle('active', !!active);
      tab.setAttribute('aria-selected', String(!!active));
    });
  }

  function showEditorPane(special = null) {
    state.activeSpecial = special;
    const embedded = $('#embedded-view');
    const wrapper = state.editor?.getWrapperElement?.();
    if (wrapper) wrapper.style.display = special ? 'none' : '';
    $('#code-editor').style.display = special ? 'none' : '';
    embedded.classList.toggle('hidden', !special);
    if (special === 'cppref') {
      $('#embedded-view-title').textContent = 'C++ reference · cppreference.com';
      $('#embedded-view-open').href = 'https://en.cppreference.com/';
      $('#embedded-frame').title = 'C++ reference';
      if ($('#embedded-frame').dataset.page !== 'cppref') {
        $('#embedded-frame').src = 'https://en.cppreference.com/';
        $('#embedded-frame').dataset.page = 'cppref';
      }
    } else if (special === 'lecture') {
      $('#embedded-view-title').textContent = 'PR1 VO · WiSe 2026';
      $('#embedded-view-open').href = '/api/lecture-pdf';
      $('#embedded-frame').title = 'PR1 lecture slides';
      if ($('#embedded-frame').dataset.page !== 'lecture') {
        $('#embedded-frame').src = '/api/lecture-pdf#view=FitH';
        $('#embedded-frame').dataset.page = 'lecture';
      }
    } else {
      refreshEditor(true);
    }
    updateFileTabs();
  }

  function switchFile(fileName) {
    if (!FILES.includes(fileName)) return;
    if (state.editor && !state.activeSpecial) state.files[state.activeFile] = getCode();
    rememberView();
    state.activeFile = fileName;
    showEditorPane(null);
    setCode(state.files[fileName] || '');
    restoreView();
    updateFileTabs();
    refreshEditor(true);
  }

  function switchSpecialTab(name) {
    if (!['cppref', 'lecture'].includes(name)) return;
    if (state.editor && !state.activeSpecial) state.files[state.activeFile] = getCode();
    showEditorPane(name);
  }

  async function openTask(taskId) {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) return;
    const ticket = ++navigation;
    rememberView();
    if (state.currentTask && !(await saveCurrent(true))) return;
    if (ticket !== navigation) return;
    try {
      const response = await api(`/api/files?task=${encodeURIComponent(taskId)}`);
      if (ticket !== navigation) return;
      state.currentTask = task;
      state.files = response.files || {};
      FILES = Object.keys(state.files).sort((a,b) => a === 'main.cpp' ? 1 : b === 'main.cpp' ? -1 : a.localeCompare(b));
      const tabs = $('.file-tabs');
      tabs.querySelectorAll('.generated-file-tab').forEach(t => t.remove());
      tabs.querySelectorAll('[data-file]').forEach(t => t.classList.add('hidden'));
      FILES.forEach(name => {
        const tab = document.createElement('button');
        tab.type = 'button'; tab.className = 'file-tab generated-file-tab';
        tab.dataset.file = name; tab.title = name;
const dot = name.lastIndexOf('.');
const stem = document.createElement('span'); stem.className = 'tab-stem'; stem.textContent = name.slice(0, dot);
const ext = document.createElement('span'); ext.className = 'tab-ext'; ext.textContent = name.slice(dot);
tab.append(stem, ext);
        tab.addEventListener('click', () => switchFile(name));
        tabs.appendChild(tab);
      });
      state.activeFile = FILES[0];
      showEditorPane(null);
      setCode(state.files[state.activeFile]);
      restoreView();
      updateFileTabs();
      $('#active-task-title').textContent = task.title;
      const index = state.tasks.findIndex((entry) => entry.id === task.id) + 1;
      $('#active-task-index').textContent = String(index).padStart(2, '0');
      renderTaskMenu();
      renderResource(task);
      displayTerminal(task.id);
      homeScreenToggle(false);
      setCollapsed(false);
      $('#task-menu').classList.add('hidden');
      $('#task-menu-btn').setAttribute('aria-expanded', 'false');
      refreshEditor(true);
    } catch (error) {
      notify(error.message);
    }
  }

  function homeScreenToggle(showHome) {
    $('#home-screen').classList.toggle('hidden', !showHome);
    $('#work-screen').classList.toggle('hidden', showHome);
  }

  function normalizeMarkdown(markdown) {
    let source = String(markdown || '').replace(/\r\n?/g, '\n').trim();
    if (!source) return '';
    // Convert bullets copied from Word/PDF/AI into standard Markdown list syntax.
    source = source.replace(/^[ \t]*[•●▪◦‣⁃–—][ \t]+/gm, '- ');
    source = source.replace(/^[ \t]*[·][ \t]+/gm, '- ');
    source = source.replace(/^[ \t]*(\d+)[.)][ \t]+/gm, '$1. ');
    // Treat short standalone labels ending with a colon as section headings.
    source = source.replace(/^([^\n#>*-]{2,72}:)\s*$/gm, (line) => `### ${line.trim().replace(/:$/, '')}`);
    return source;
  }

  function renderMarkdown(markdown) {
    const target = $('#prompt-preview');
    const source = normalizeMarkdown(markdown);
    if (!source) {
      target.innerHTML = `<div class="prompt-empty-state">${icon('file-text')}<strong>No task notes yet</strong><span>Add task notes in Markdown or LaTeX.</span></div>`;
      return;
    }
    let html = window.marked
      ? marked.parse(source, { gfm: true, breaks: true, pedantic: false, headerIds: false, mangle: false })
      : `<pre>${escapeHtml(source)}</pre>`;
    if (window.DOMPurify) html = DOMPurify.sanitize(html);
    target.innerHTML = html;
    if (window.renderMathInElement) {
      renderMathInElement(target, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\[', right: '\\]', display: true },
          { left: '\\(', right: '\\)', display: false },
          { left: '$', right: '$', display: false },
        ],
        throwOnError: false,
        strict: 'ignore',
        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option'],
      });
    }
  }

  function renderResource(task) {
    $('#resource-title').textContent = task.title;
    $('#resource-subtitle').textContent = 'Markdown task description';
    $('#resource-tabs').classList.remove('hidden');
    $('#prompt-input').value = task.prompt || '';
    setResourceMode('text');
  }
  function setResourceMode(mode) {
    if (mode === 'cppref') {
      const frame = $('#resource-reference');
      frame.src = 'https://en.cppreference.com/';
      frame.classList.remove('hidden');
      $('#resource-external').href = frame.src;
      $('#resource-external').classList.remove('hidden');
      $('#prompt-preview').classList.add('hidden');
      $('#prompt-editor').classList.add('hidden');
      $('#pdf-view').classList.add('hidden');
      state.resourceMode = 'cppref';
    } else {
      state.resourceMode = 'text';
      $('#resource-reference').classList.add('hidden');
      $('#resource-external').classList.add('hidden');
      $('#pdf-view').classList.add('hidden');
      $('#prompt-editor').classList.add('hidden');
      $('#prompt-preview').classList.remove('hidden');
      renderMarkdown(state.currentTask?.prompt || '');
    }
    document.querySelectorAll('.resource-tab').forEach(tab =>
      tab.classList.toggle('active', tab.dataset.resource === state.resourceMode));
  }
  function showPromptEditor(open) {
    if (open) {
      $('#pdf-view').classList.add('hidden');
      $('#prompt-preview').classList.add('hidden');
      $('#prompt-editor').classList.remove('hidden');
      $('#prompt-input').value = state.currentTask?.prompt || '';
      $('#prompt-input').focus();
    } else {
      $('#prompt-editor').classList.add('hidden');
      if (state.resourceMode === 'pdf') $('#pdf-view').classList.remove('hidden');
      else $('#prompt-preview').classList.remove('hidden');
    }
  }

  async function savePrompt() {
    if (!state.currentTask) return;
    const prompt = $('#prompt-input').value;
    try {
      const response = await api('/api/task/update', {
        method: 'POST', body: JSON.stringify({ id: state.currentTask.id, prompt }),
      });
      state.tasks = response.tasks || [];
      state.currentTask = state.tasks.find((task) => task.id === response.task.id) || response.task;
      renderTaskMenu(); renderHomeTasks();
      const hasPdf = !!state.currentTask.pdf_available && !!state.currentTask.pdf;
      $('#resource-tabs').classList.remove('hidden');
      $('#resource-tabs').querySelector('[data-resource="pdf"]').classList.toggle('hidden', !hasPdf);
      $('#resource-tabs').querySelector('[data-resource="text"]').classList.toggle('hidden', !prompt.trim());
      $('#open-pdf-btn').classList.toggle('hidden', !hasPdf);
      $('#resource-title').textContent = state.currentTask.title;
      setResourceMode('text');
      showPromptEditor(false);
      notify('Task description saved.');
    } catch (error) { notify(error.message); }
  }

  async function saveCurrent(quiet = false) {
    const id = state.currentTask?.id;
    if (!id) return true;
    const t = session(id);
    clearTimeout(t.timer);
    if (state.editor && !state.activeSpecial) state.files[state.activeFile] = getCode();
    const files = {...state.files};
    const job = t.save.catch(() => {}).then(() => api('/api/save', {
      method: 'POST', body: JSON.stringify({ task: id, files })
    }));
    t.save = job;
    try {
      await job;
      if (state.currentTask?.id === id) $('#save-state').innerHTML = '<span></span> Saved';
      if (!quiet) notify('Files saved.');
      return true;
    } catch (error) {
      if (state.currentTask?.id === id) $('#save-state').innerHTML = '<span></span> Save failed';
      if (!quiet) notify(error.message);
      return false;
    }
  }
  function scheduleSave() {
    const id = state.currentTask?.id;
    if (!id) return;
    const t = session(id);
    clearTimeout(t.timer);
    t.timer = setTimeout(() => { if (state.currentTask?.id === id) saveCurrent(true); }, 1400);
  }
function groupsFor(output) {
  const groups = {30:[],10:[],15:[]}; let current = 30;
  for (const line of output.split('\n')) {
    const m = line.match(/\[STAGE:(10|15)\]/);
    if (m) current = Number(m[1]);
    else if (/\[(PASS|FAIL)\]/.test(line)) groups[current].push(!line.includes('[FAIL]'));
  }
  return groups;
}
function scoreFromTests(output) {
  const groups = groupsFor(output);
  if (!groups[30].length || !groups[30].every(Boolean)) return 0;
  return [30,10,15].reduce((sum,p) => sum + (groups[p].length && groups[p].every(Boolean) ? p : 0),0);
}
function renderGrade(result) {
  const box = document.getElementById('grade-summary');
  if (!box) return;
  box.replaceChildren(); box.classList.toggle('hidden', !result);
  if (!result) return;
  const groups = groupsFor(result.output || '');
  for (const [points,name] of [[30,'Basic functionality'],[10,'Bonus 1'],[15,'Bonus 2']]) {
    const passed = groups[points].length > 0 && groups[points].every(Boolean);
    const row = document.createElement('div');
    row.className = passed ? 'grade-passed' : 'grade-failed';
    row.textContent = (passed ? '✓ ' : '✗ ') + name + ' — ' + points + ' points';
    box.appendChild(row);
  }
}
  async function runCode() {

    const id = state.currentTask?.id;
    if (!id) return;
    const t = session(id);
    if (t.running) return;
    if (state.editor && !state.activeSpecial) state.files[state.activeFile] = getCode();
    const files = {...state.files};
    t.running = true; t.status = 'Compiling'; t.output = 'Compiling with browser Clang C++20…'; t.outputClass = 'output-content';
    displayTerminal(id);
    try {
      await t.save.catch(() => {});
      const response = await api('/api/run', {method: 'POST', body: JSON.stringify({task: id, files})});
      t.output = response.output || 'No output.';
      t.outputClass = 'output-content ' + (response.ok ? 'success' : 'error');
      t.status = response.ok ? 'Complete' : response.stage === 'compile' ? 'Compilation error' : 'Error';
      const main = files['main.cpp'] || '';
      const score = response.stage === "done" ? scoreFromTests(response.output || "") : -1;
      t.grade = response; if (state.currentTask?.id === id) renderGrade(response);
      await updateTaskScore(score, id);
    } catch (error) {
      t.output = error.message; t.outputClass = 'output-content error'; t.status = 'Request error';
      await updateTaskScore(-1, id);
    } finally { t.running = false; displayTerminal(id); }
  }

  function hasEnabledZusatzBlock(source, marker, nextMarker) {
    const lines = String(source || '').split(/\r?\n/);
    const start = lines.findIndex((line) => line.includes(marker));
    if (start < 0) return false;
    let end = lines.findIndex((line, index) => index > start && /return\s+test\.finish\s*\(/.test(line));
    if (end < 0) end = lines.length;
    if (nextMarker) {
      const next = lines.findIndex((line, index) => index > start && line.includes(nextMarker));
      if (next >= 0) end = Math.min(end, next);
    }
    return lines.slice(start + 1, end).some((line) => {
      const value = line.trim();
      return value && !value.startsWith('//') && !value.startsWith('/*') && !value.startsWith('*') && !value.startsWith('*/');
    });
  }

  async function updateTaskScore(score, id = state.currentTask?.id) {
    if (!state.currentTask) return;
    try {
      const response = await api('/api/progress', {
        method: 'POST', body: JSON.stringify({ id, score }),
      });
      state.tasks = response.tasks || state.tasks;
      state.currentTask = state.tasks.find((task) => task.id === state.currentTask?.id) || state.currentTask;
      renderHomeTasks();
      renderTaskMenu();
    } catch (error) { notify(`Could not save progress: ${error.message}`); }
  }

  function setCollapsed(collapsed) {
    state.collapsed = collapsed;
    $('#work-area').classList.toggle('resource-collapsed', collapsed);
    $('#resize-handle').classList.toggle('hidden', collapsed);
    $('#expand-resource-btn').classList.toggle('hidden', !collapsed);
  }

  function installResizer() {
    const handle = $('#resize-handle');
    handle.addEventListener('pointerdown', (event) => {
      state.dragging = true;
      handle.setPointerCapture(event.pointerId);
      document.body.classList.add('resizing');
    });
    handle.addEventListener('pointermove', (event) => {
      if (!state.dragging) return;
      const rect = $('#work-area').getBoundingClientRect();
      const rightWidth = Math.max(300, Math.min(rect.width * .62, rect.right - event.clientX));
      $('#work-area').style.setProperty('--resource-width', `${rightWidth}px`);
    });
    const stop = () => { state.dragging = false; document.body.classList.remove('resizing'); };
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
  }

  function openModal(id) { $(`#${id}`).classList.remove('hidden'); }
  function closeModal(id) { $(`#${id}`).classList.add('hidden'); }
  function closeTaskMenu() {
    $('#task-menu').classList.add('hidden');
    $('#task-menu-btn').setAttribute('aria-expanded', 'false');
  }

  async function createTask() {
    const title = $('#new-task-title').value.trim();
    const prompt = $('#new-task-prompt').value;
    if (!title) { notify('Task name is required.'); $('#new-task-title').focus(); return; }
    try {
      const response = await api('/api/tasks', {
        method: 'POST', body: JSON.stringify({ title, prompt }),
      });
      state.tasks = response.tasks;
      closeModal('new-task-modal');
      $('#new-task-title').value = ''; $('#new-task-prompt').value = '';
      $('#task-count').textContent = String(state.tasks.length).padStart(2, '0');
      renderHomeTasks(); renderTaskMenu();
      await openTask(response.task.id);
      notify('Task created.');
    } catch (error) { notify(error.message); }
  }

  async function openSettings() {
    openModal('settings-modal');
    $('#compiler-info').textContent = state.compilerReady ? 'Browser WebAssembly compiler is available.' : 'WebAssembly or workers are unavailable in this browser.';
  }
  async function saveSettings() { closeModal('settings-modal'); }
  async function checkStatus() {
    try {
      const status = await api('/api/status');
      state.compilerReady = !!status.compiler_ready;
      $('#run-btn').title = state.compilerReady ? 'Compile and run C++20' : 'Browser compiler unavailable';
      $('#home-compiler-status')?.classList.toggle('missing', !state.compilerReady);
    } catch (_) { state.compilerReady = false; }
  }

  window.addEventListener('compiler-progress', event => {
    const id = state.currentTask?.id;
    if (!id || !session(id).running) return;
    const t = session(id);
    t.output = 'Loading browser C++ compiler… ' + event.detail + '%';
    displayTerminal(id);
  });
  // Home view and workspace events.
  $('#task-search').addEventListener('input', renderHomeTasks);
  $('#task-search').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') $('#home-task-list .task-card')?.click();
  });
  $('#add-task-btn').addEventListener('click', () => { openModal('new-task-modal'); $('#new-task-title').focus(); });
  $('#create-task-btn').addEventListener('click', createTask);
  $('#task-menu-btn').addEventListener('click', () => {
    const open = $('#task-menu').classList.toggle('hidden') === false;
    $('#task-menu-btn').setAttribute('aria-expanded', String(open));
  });
  $('#back-home-btn').addEventListener('click', async () => {
    await saveCurrent(true);
    state.currentTask = null;
    homeScreenToggle(true);
    await loadTasks();
  });
  $('#save-btn').addEventListener('click', () => saveCurrent(false));
  $('#run-btn').addEventListener('click', runCode);
  $('#hand-in-btn').addEventListener('click', async () => {
    const id = state.currentTask?.id;
    if (!id) return;
    if (!(await saveCurrent(true))) { notify('Could not save files.'); return; }
    const files = {...state.files};
    if (state.currentTask?.id !== id) return;
    const button = $('#hand-in-btn'); button.disabled = true;
    const t = session(id);
    t.status = 'Checking submission'; t.output = 'Compiling and running tests…'; t.outputClass = 'output-content';
    displayTerminal(id);
    try {
      const result = await api('/api/hand-in', {method:'POST', body:JSON.stringify({task:id, files})});
      t.grade = result; if (state.currentTask?.id === id) renderGrade(result);
      t.status = result.ok ? 'Submitted · ' + result.score + ' points' : 'Submission failed · ' + (result.score ?? 0) + ' points';
      t.output = result.output + '\n\nSubmission score: ' + result.score + ' / 55';
      t.outputClass = 'output-content ' + (result.ok ? 'success' : 'error');
      if (result.tasks) { state.tasks = result.tasks; renderHomeTasks(); renderTaskMenu(); }
    } catch (e) { t.status = 'Submission error'; t.output = e.message; t.outputClass = 'output-content error'; }
    finally { button.disabled = false; displayTerminal(id); }
  });
  $('#reset-task-btn').addEventListener('click', async () => {
    const id = state.currentTask?.id;
    if (!id || !confirm('Reset this task? A backup will be saved.')) return;
    const t = session(id), button = $('#reset-task-btn');
    button.disabled = true;
    try {
      clearTimeout(t.timer);
      await t.save.catch(() => {});
      const result = await api('/api/reset', {method:'POST', body:JSON.stringify({task:id})});
      t.views.clear(); t.grade = null; t.output = ''; t.status = 'Ready'; t.outputClass = 'output-content';
      if (state.currentTask?.id === id) {
        state.files = result.files;
        FILES = Object.keys(state.files).sort((a,b) => a === 'main.cpp' ? 1 : b === 'main.cpp' ? -1 : a.localeCompare(b));
        state.activeFile = FILES[0]; state.activeSpecial = null;
        setCode(state.files[state.activeFile]);
        await openTask(id); displayTerminal(id);
      }
      notify('Task reset to its starting files.');
    } catch (e) { notify(e.message); }
    finally { button.disabled = false; }
  });


  document.querySelectorAll('.file-tab[data-file]').forEach((tab) => tab.addEventListener('click', () => switchFile(tab.dataset.file)));
  document.querySelectorAll('.file-tab[data-special]').forEach((tab) => tab.addEventListener('click', () => switchSpecialTab(tab.dataset.special)));
  $('#collapse-resource-btn').addEventListener('click', () => setCollapsed(true));
  $('#expand-resource-btn').addEventListener('click', () => setCollapsed(false));
  $('#resource-tabs').querySelectorAll('[data-resource]').forEach(tab => tab.addEventListener('click', () => { setCollapsed(false); setResourceMode(tab.dataset.resource); }));
  $('#edit-prompt-btn').addEventListener('click', () => showPromptEditor(true));
  $('#save-prompt-btn').addEventListener('click', savePrompt);
  $('#cancel-prompt-btn').addEventListener('click', () => showPromptEditor(false));
  function openCurrentPdf() {
    if (!state.currentTask?.pdf_available) { notify('No PDF found for this task.'); return; }
    const tab = window.open(`/api/pdf?task=${encodeURIComponent(state.currentTask.id)}`, '_blank');
    if (tab) tab.opener = null;
  }
  $('#open-pdf-btn').addEventListener('click', openCurrentPdf);
  $('#settings-btn').addEventListener('click', openSettings);
  $('#save-settings-btn').addEventListener('click', saveSettings);
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-open-settings]')) openSettings();
    if (!event.target.closest('.task-menu-wrap')) closeTaskMenu();
  });
  document.querySelectorAll('[data-close-modal]').forEach((button) => button.addEventListener('click', () => {
    button.closest('.modal-backdrop').classList.add('hidden');
  }));
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) backdrop.classList.add('hidden');
  }));
  installResizer();
  window.addEventListener('resize', () => refreshEditor(false));

  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault(); saveCurrent(false);
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault(); runCode();
    }
    if (event.key === 'Escape') {
      closeTaskMenu();
      document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach((modal) => modal.classList.add('hidden'));
      if (!$('#prompt-editor').classList.contains('hidden')) showPromptEditor(false);
    }
    if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      event.preventDefault(); $('#task-search').focus();
    }
  });

  // Fixed typeface and size: no per-session typography controls.
  initEditor();
  chooseQuote();
  homeScreenToggle(true);
  Promise.all([loadTasks(), checkStatus()]).catch((error) => {
    $('#home-task-list').innerHTML = `<div class="loading-state">Could not start the application: ${escapeHtml(error.message)}</div>`;
  });
})();

// Resize the terminal vertically with the divider.
(() => {
  const handle = document.getElementById('compiler-resize');
  const bottom = document.querySelector('.editor-bottom');
  if (!handle || !bottom) return;
  handle.addEventListener('pointerdown', e => {
    e.preventDefault(); handle.setPointerCapture(e.pointerId);
    const start = e.clientY, height = bottom.getBoundingClientRect().height;
    const move = ev => {
      const max = Math.max(110, bottom.parentElement.clientHeight - 150);
      bottom.style.setProperty('--terminal-height', Math.max(110, Math.min(max, height + start - ev.clientY)) + 'px');
    };
    const stop = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', stop); handle.removeEventListener('pointercancel', stop); };
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', stop); handle.addEventListener('pointercancel', stop);
  });
})();
