const CDN_BASE = 'https://cdn.jsdelivr.net/gh/wychl/nce@main/';
const REMOTE_BASE = 'https://raw.githubusercontent.com/wychl/nce/main/';
const LOCAL_BASE = './assets/';
const BOOK_NAMES = ['第一册', '第二册', '第三册', '第四册'];
const STORAGE_KEY = 'nce-h5-state';
const THEME_KEY = '{{SECRET_jqiu4k3j}}';

const elements = {
  headerBack: document.getElementById('header-back'),
  themeToggle: document.getElementById('theme-toggle'),
  themeLabel: document.getElementById('theme-label'),
  moreToggle: document.getElementById('more-toggle'),
  moreMenu: document.getElementById('more-menu'),
  bookSelect: document.getElementById('book-select'),
  accentButtons: [...document.querySelectorAll('[data-accent]')],
  listView: document.getElementById('list-view'),
  playerView: document.getElementById('player-view'),
  bookLabel: document.getElementById('book-label'),
  bookTitle: document.getElementById('book-title'),
  lessonCount: document.getElementById('lesson-count'),
  lessonSearch: document.getElementById('lesson-search'),
  searchClear: document.getElementById('search-clear'),
  lessonList: document.getElementById('lesson-list'),
  currentBook: document.getElementById('current-book'),
  currentTitle: document.getElementById('current-title'),
  favorite: document.getElementById('favorite-btn'),
  tabButtons: [...document.querySelectorAll('[data-transcript]')],
  follow: document.getElementById('follow-btn'),
  audioStatus: document.getElementById('player-audio-status'),
  audioStatusText: document.getElementById('player-audio-status-text'),
  audioStatusAction: document.getElementById('player-audio-status-action'),
  audio: document.getElementById('audio'),
  transcriptShell: document.querySelector('.transcript-shell'),
  transcriptToolbar: document.querySelector('.transcript-toolbar'),
  transcript: document.getElementById('transcript'),
  playerDock: document.getElementById('player-dock'),
  dockProgress: document.querySelector('.dock-progress'),
  seek: document.getElementById('seek'),
  prev: document.getElementById('prev-btn'),
  back: document.getElementById('back-btn'),
  play: document.getElementById('play-btn'),
  forward: document.getElementById('forward-btn'),
  next: document.getElementById('next-btn'),
  dockTitle: document.getElementById('dock-title'),
  dockLesson: document.getElementById('dock-lesson'),
  dockTime: document.getElementById('dock-time'),
  repeat: document.getElementById('repeat-btn'),
  speed: document.getElementById('speed-select'),
  sourceMode: document.getElementById('source-mode'),
  dockStatus: document.getElementById('dock-audio-status'),
  dockStatusText: document.getElementById('dock-status-text'),
  dockStatusAction: document.getElementById('dock-status-action'),
};

const state = {
  catalog: null,
  bookId: 'NCE1',
  accent: 'uk',
  lessonId: null,
  view: 'list',
  cues: [],
  activeIndex: -1,
  transcriptView: 'both',
  sourceMode: 'remote',
  repeat: false,
  favorites: new Set(),
  following: true,
  seeking: false,
  loadToken: 0,
  audioStatus: 'idle',
  audioTimer: null,
  audioSourceIndex: 0,
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved.bookId) state.bookId = saved.bookId;
    if (saved.accent === 'us' || saved.accent === 'uk') state.accent = saved.accent;
    if (saved.lessonId) state.lessonId = saved.lessonId;
    if (saved.transcriptView) state.transcriptView = saved.transcriptView;
    if (saved.sourceMode === 'local' || saved.sourceMode === 'remote') state.sourceMode = saved.sourceMode;
    state.speed = typeof saved.speed === 'number' && [0.5, 0.75, 1, 1.25, 1.5].includes(saved.speed) ? saved.speed : 1;
    if (Array.isArray(saved.favorites)) state.favorites = new Set(saved.favorites);
  } catch {
    // Ignore malformed local state.
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    bookId: state.bookId,
    accent: state.accent,
    lessonId: state.lessonId,
    transcriptView: state.transcriptView,
    sourceMode: state.sourceMode,
    speed: Number(elements.speed.value),
    favorites: [...state.favorites],
  }));
}

function loadTheme() {
  let theme = localStorage.getItem(THEME_KEY);
  if (theme !== 'dark' && theme !== 'light') {
    theme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').setAttribute('content', theme === 'light' ? '#f3f1eb' : '#080807');
  elements.themeToggle.setAttribute('aria-label', theme === 'light' ? '切换深色模式' : '切换浅色模式');
  elements.themeLabel.textContent = theme === 'light' ? '切换深色模式' : '切换浅色模式';
}

function toggleTheme() {
  const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
  document.querySelector('meta[name="theme-color"]').setAttribute('content', theme === 'light' ? '#f3f1eb' : '#080807');
  elements.themeToggle.setAttribute('aria-label', theme === 'light' ? '切换深色模式' : '切换浅色模式');
  elements.themeLabel.textContent = theme === 'light' ? '切换深色模式' : '切换浅色模式';
}

function bookIndex(bookId) {
  return Number(bookId.replace('NCE', '')) - 1;
}

function currentBook() {
  return state.catalog?.books[state.bookId];
}

function currentUnits() {
  return currentBook()?.accent[state.accent] || [];
}

function currentUnit() {
  return currentUnits().find((unit) => unit.id === state.lessonId) || null;
}

function currentLessonIndex() {
  return currentUnits().findIndex((unit) => unit.id === state.lessonId);
}

function favoriteKey(unit) {
  return `${state.accent}:${state.bookId}:${unit.id}`;
}

function encodedCdnPath(path) {
  return path.split('/').map((segment) => encodeURIComponent(segment)).join('/');
}

function resourceUrl(path, type, sourceIndex = state.audioSourceIndex) {
  if (state.sourceMode === 'local') {
    const directory = path.replace(/\.(mp3|lrc)$/i, '');
    return `${LOCAL_BASE}${directory}/${type === 'lrc' ? 'subtitles.txt' : 'audio.mp3'}`;
  }
  if (sourceIndex === 0) return `${CDN_BASE}${encodedCdnPath(path)}`;
  return `${REMOTE_BASE}${encodedCdnPath(path)}`;
}

function sourceCount() {
  return state.sourceMode === 'local' ? 1 : 2;
}

function currentAudioUrl(unit) {
  return resourceUrl(unit.audio, 'mp3', state.audioSourceIndex);
}

function parseLrc(raw) {
  const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/);
  const cues = [];
  const timePattern = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const line of lines) {
    const stamps = [...line.matchAll(timePattern)];
    if (!stamps.length) continue;
    const content = line.replace(timePattern, '').trim();
    if (!content) continue;
    const parts = content.split('|');
    const en = parts[0]?.trim() || '';
    const zh = parts.length > 1 ? parts.slice(1).join('|').trim() : '';
    if (!en && !zh) continue;
    for (const stamp of stamps) {
      const minutes = Number(stamp[1]);
      const seconds = Number(stamp[2]);
      const fraction = Number((stamp[3] || '0').padEnd(3, '0')) / 1000;
      cues.push({ start: minutes * 60 + seconds + fraction, en, zh });
    }
  }

  cues.sort((left, right) => left.start - right.start);
  for (let index = 0; index < cues.length; index += 1) {
    cues[index].end = index + 1 < cues.length ? cues[index + 1].start : cues[index].start + 5;
    cues[index].time = formatTime(cues[index].start);
  }
  return cues;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, '0')}`;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function renderBookSelect() {
  elements.bookSelect.value = state.bookId;
}

function renderAccents() {
  for (const button of elements.accentButtons) {
    button.classList.toggle('active', button.dataset.accent === state.accent);
  }
}

function renderLessonList() {
  const query = elements.lessonSearch.value.trim().toLowerCase();
  const units = currentUnits();
  const filtered = units.filter((unit) => `${unit.id} ${unit.title}`.toLowerCase().includes(query));
  elements.bookLabel.textContent = `BOOK ${bookIndex(state.bookId) + 1}`;
  elements.bookTitle.textContent = BOOK_NAMES[bookIndex(state.bookId)];
  elements.lessonCount.textContent = query ? `找到 ${filtered.length} 课` : `${units.length} 课`;
  elements.searchClear.hidden = !query;
  elements.lessonList.innerHTML = filtered.map((unit) => {
    const isActive = unit.id === state.lessonId;
    const marked = state.favorites.has(favoriteKey(unit)) ? '♥' : '';
    return `<button type="button" class="lesson-row${isActive ? ' active' : ''}" data-lesson="${escapeHtml(unit.id)}">
      <span class="lesson-number">${escapeHtml(unit.id)}</span>
      <span class="lesson-title">${escapeHtml(unit.title)}</span>
      <span class="lesson-favorite">${marked}</span>
      <span class="lesson-arrow" aria-hidden="true">→</span>
    </button>`;
  }).join('') || '<div class="loading-state">没有匹配的课程</div>';
}

function renderCurrentHeader() {
  const unit = currentUnit();
  const index = currentLessonIndex();
  elements.currentBook.textContent = BOOK_NAMES[bookIndex(state.bookId)];
  elements.currentTitle.textContent = unit ? `${unit.id} · ${unit.title}` : '选择一课开始';
  elements.favorite.hidden = !unit;
  if (unit) {
    const marked = state.favorites.has(favoriteKey(unit));
    elements.favorite.textContent = marked ? '♥' : '♡';
    elements.favorite.classList.toggle('active', marked);
  }

  elements.dockLesson.textContent = unit ? `${unit.id} · ${unit.title}` : '选择一课';
  elements.playerDock.hidden = !unit;
  elements.prev.disabled = !unit || index <= 0;
  elements.next.disabled = !unit || index === currentUnits().length - 1;
}

function setView(view) {
  state.view = view;
  elements.listView.hidden = view !== 'list';
  elements.playerView.hidden = view !== 'player';
  elements.headerBack.hidden = view !== 'player';
  document.body.classList.toggle('player-open', view === 'player');
  document.querySelector('.topbar').classList.remove('is-hidden');
  elements.transcriptToolbar.classList.remove('is-hidden');
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function setAudioStatus(status, message = '', retry = false) {
  state.audioStatus = status;
  const panels = [
    [elements.audioStatus, elements.audioStatusText, elements.audioStatusAction],
    [elements.dockStatus, elements.dockStatusText, elements.dockStatusAction],
  ];
  if (status === 'idle') {
    for (const [panel] of panels) panel.hidden = true;
    return;
  }
  for (const [panel, text, action] of panels) {
    panel.hidden = false;
    panel.classList.toggle('is-error', status === 'error');
    panel.querySelector('.audio-status-spinner')?.toggleAttribute('hidden', status !== 'loading');
    text.textContent = message;
    action.hidden = !retry;
  }
}

function clearAudioTimer() {
  if (!state.audioTimer) return;
  clearTimeout(state.audioTimer);
  state.audioTimer = null;
}

function resetPlayer() {
  clearAudioTimer();
  elements.audio.pause();
  elements.audio.removeAttribute('src');
  elements.audio.load();
  state.activeIndex = -1;
  state.cues = [];
  state.following = true;
  setControlsDisabled(true);
  updatePlayIcon();
  elements.seek.value = '0';
  elements.seek.style.setProperty('--progress', '0%');
  elements.dockTime.textContent = '0:00 / 0:00';
  elements.follow.hidden = true;
  setAudioStatus('idle');
}

function setControlsDisabled(disabled) {
  for (const button of [elements.play, elements.back, elements.forward, elements.prev, elements.next, elements.repeat, elements.speed]) {
    button.disabled = disabled;
  }
  elements.seek.disabled = disabled;
}

function setTranscript(html) {
  elements.transcript.dataset.view = state.transcriptView;
  elements.transcript.innerHTML = html;
}

function renderCues() {
  if (!state.cues.length) {
    setTranscript('<div class="loading-state">暂时没有找到同步字幕</div>');
    return;
  }
  setTranscript(state.cues.map((cue, index) => `
    <button type="button" class="cue-row" data-cue="${index}">
      <span class="cue-time">${cue.time}</span>
      <span class="cue-text">
        <span class="cue-en">${escapeHtml(cue.en)}</span>
        ${cue.zh ? `<span class="cue-zh">${escapeHtml(cue.zh)}</span>` : ''}
      </span>
    </button>
  `).join(''));
  highlightCue(0, false);
}

function highlightCue(index, scroll = true) {
  if (!state.cues.length) return;
  const nextIndex = Math.max(0, Math.min(index, state.cues.length - 1));
  if (state.activeIndex === nextIndex && !scroll) return;
  elements.transcript.querySelector('.cue-row.active')?.classList.remove('active');
  const next = elements.transcript.querySelector(`[data-cue="${nextIndex}"]`);
  next?.classList.add('active');
  state.activeIndex = nextIndex;
  if (scroll && next && state.following) {
    next.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
}

function cueIndexAt(time) {
  let low = 0;
  let high = state.cues.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (state.cues[middle].start <= time) low = middle + 1;
    else high = middle - 1;
  }
  return high;
}

function setMoreMenu(open) {
  elements.moreMenu.hidden = !open;
  elements.moreToggle.setAttribute('aria-expanded', String(open));
}

function waitForAudio(token, unit) {
  clearAudioTimer();
  setAudioStatus('loading', state.audioSourceIndex === 0 ? '正在加载音频…' : '正在切换备用音源…');
  let metadataFailed = false;
  const ready = () => {
    if (token !== state.loadToken) return;
    clearAudioTimer();
    setAudioStatus('idle');
  };
  const failed = () => {
    if (token !== state.loadToken || metadataFailed) return;
    metadataFailed = true;
    clearAudioTimer();
    if (state.sourceMode !== 'local' && state.audioSourceIndex < sourceCount() - 1) {
      state.audioSourceIndex += 1;
      loadAudio(unit, token, true);
      return;
    }
    setAudioStatus('error', '音频加载失败，请重试。', true);
  };
  if (elements.audio.readyState >= 1 && Number.isFinite(elements.audio.duration) && elements.audio.duration > 0) {
    ready();
    return;
  }
  elements.audio.addEventListener('loadedmetadata', ready, { once: true });
  elements.audio.addEventListener('canplay', ready, { once: true });
  elements.audio.addEventListener('error', failed, { once: true });
  state.audioTimer = setTimeout(() => {
    if (token !== state.loadToken) return;
    failed();
  }, 15000);
}

function loadAudio(unit, token, resetPosition = false) {
  const position = resetPosition ? 0 : elements.audio.currentTime;
  clearAudioTimer();
  elements.audio.src = currentAudioUrl(unit);
  elements.audio.load();
  if (position > 0) {
    elements.audio.addEventListener('loadedmetadata', () => {
      if (token === state.loadToken) seekTo(position);
    }, { once: true });
  }
  waitForAudio(token, unit);
}

async function loadTranscriptWithFallback(unit, token) {
  setTranscript('<div class="loading-state">正在载入同步字幕…</div>');
  for (let index = 0; index < sourceCount(); index += 1) {
    try {
      const response = await fetch(resourceUrl(unit.lrc, 'lrc', index));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const raw = await response.text();
      if (token !== state.loadToken) return;
      const cues = parseLrc(raw);
      if (!cues.length) throw new Error('空字幕');
      state.cues = cues;
      renderCues();
      return;
    } catch {
      if (token !== state.loadToken) return;
      if (index === sourceCount() - 1) setTranscript('<div class="error-state">同步字幕加载失败，请检查网络后重试。</div>');
    }
  }
}

function openLesson(lessonId) {
  const unit = currentUnits().find((item) => item.id === lessonId);
  if (!unit || !state.catalog) return;

  state.lessonId = lessonId;
  state.loadToken += 1;
  saveState();
  renderLessonList();
  renderCurrentHeader();
  resetPlayer();
  setView('player');

  state.audioSourceIndex = 0;
  const token = state.loadToken;
  loadAudio(unit, token);
  loadTranscriptWithFallback(unit, token);
  setControlsDisabled(false);
  elements.speed.value = String(state.speed || 1);
  elements.audio.playbackRate = state.speed || 1;
}

function togglePlay() {
  if (elements.audio.paused) {
    if (state.audioStatus === 'error') {
      retryAudio();
      return;
    }
    elements.audio.play().catch(() => {
      setAudioStatus('error', '音频无法播放，请重试。', true);
    });
  } else {
    elements.audio.pause();
  }
}

function retryAudio() {
  const unit = currentUnit();
  if (!unit) return;
  state.loadToken += 1;
  const token = state.loadToken;
  state.audioSourceIndex = 0;
  loadAudio(unit, token);
  loadTranscriptWithFallback(unit, token);
}

function updatePlayIcon() {
  const playing = !elements.audio.paused && !elements.audio.ended;
  elements.play.classList.toggle('playing', playing);
  elements.play.setAttribute('aria-label', playing ? '暂停' : '播放');
  elements.play.querySelector('.play-icon').textContent = playing ? '❚❚' : '▶';
}

function updateTime() {
  const duration = elements.audio.duration;
  const time = elements.audio.currentTime;
  const progress = duration ? (time / duration) * 100 : 0;
  if (Number.isFinite(duration) && duration > 0 && elements.seek.max !== String(duration)) elements.seek.max = String(duration);
  elements.dockTime.textContent = `${formatTime(time)} / ${formatTime(duration)}`;
  if (!state.seeking) {
    elements.seek.value = String(time);
    elements.seek.style.setProperty('--progress', `${progress}%`);
  }
  if (state.cues.length) {
    const nextIndex = cueIndexAt(time);
    if (nextIndex !== state.activeIndex) highlightCue(nextIndex, true);
  }
}

function seekTo(time) {
  if (!Number.isFinite(elements.audio.duration)) return;
  elements.audio.currentTime = Math.max(0, Math.min(time, elements.audio.duration));
}

function repeatCurrent() {
  if (state.activeIndex < 0 || !state.cues[state.activeIndex]) return;
  seekTo(state.cues[state.activeIndex].start);
  elements.audio.play().catch(() => {});
}

function showAdjacentLesson(offset) {
  const units = currentUnits();
  const index = currentLessonIndex() + offset;
  if (index < 0 || index >= units.length) return;
  openLesson(units[index].id);
}

function changeBook(bookId) {
  if (bookId === state.bookId || !state.catalog?.books[bookId]) return;
  state.bookId = bookId;
  state.lessonId = null;
  state.loadToken += 1;
  saveState();
  renderBookSelect();
  renderLessonList();
  renderCurrentHeader();
  resetPlayer();
  setTranscript('<div class="empty-state"><div class="empty-glyph" aria-hidden="true">≋</div><p>选择一课开始</p><span>跟随音频，逐句高亮</span></div>');
  setView('list');
}

function changeAccent(accent) {
  if (accent === state.accent) return;
  state.accent = accent;
  state.lessonId = null;
  state.loadToken += 1;
  saveState();
  renderAccents();
  renderLessonList();
  renderCurrentHeader();
  resetPlayer();
  setTranscript('<div class="empty-state"><div class="empty-glyph" aria-hidden="true">≋</div><p>已切换口音</p><span>从列表中选择一课</span></div>');
  setView('list');
}

elements.themeToggle.addEventListener('click', toggleTheme);
elements.moreToggle.addEventListener('click', () => setMoreMenu(elements.moreMenu.hidden));
document.addEventListener('click', (event) => {
  if (!elements.moreMenu.hidden && !event.target.closest('.header-actions')) setMoreMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setMoreMenu(false);
});

let lastScrollY = window.scrollY;
window.addEventListener('scroll', () => {
  const currentScrollY = window.scrollY;
  const scrollingDown = currentScrollY > lastScrollY;
  const nearTop = currentScrollY < 24;
  document.querySelector('.topbar').classList.toggle('is-hidden', scrollingDown && currentScrollY > 80 && !nearTop);
  if (state.view === 'player') {
    elements.transcriptToolbar.classList.toggle('is-hidden', scrollingDown && currentScrollY > 120 && !nearTop);
  } else {
    elements.transcriptToolbar.classList.remove('is-hidden');
  }
  lastScrollY = currentScrollY;
}, { passive: true });

elements.bookSelect.addEventListener('change', () => changeBook(elements.bookSelect.value));
for (const button of elements.accentButtons) {
  button.addEventListener('click', () => {
    setMoreMenu(false);
    changeAccent(button.dataset.accent);
  });
}
elements.lessonSearch.addEventListener('input', renderLessonList);
elements.searchClear.addEventListener('click', () => {
  elements.lessonSearch.value = '';
  renderLessonList();
  elements.lessonSearch.focus();
});
elements.lessonList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-lesson]');
  if (button) openLesson(button.dataset.lesson);
});

elements.headerBack.addEventListener('click', () => setView('list'));
elements.dockTitle.addEventListener('click', () => setView('player'));
elements.prev.addEventListener('click', () => showAdjacentLesson(-1));
elements.next.addEventListener('click', () => showAdjacentLesson(1));
elements.play.addEventListener('click', togglePlay);
elements.back.addEventListener('click', () => seekTo(elements.audio.currentTime - 5));
elements.forward.addEventListener('click', () => seekTo(elements.audio.currentTime + 5));
elements.repeat.addEventListener('click', () => {
  state.repeat = !state.repeat;
  elements.repeat.setAttribute('aria-pressed', String(state.repeat));
});
elements.speed.addEventListener('change', () => {
  state.speed = Number(elements.speed.value);
  elements.audio.playbackRate = state.speed;
  saveState();
});
elements.audioStatusAction.addEventListener('click', retryAudio);
elements.dockStatusAction.addEventListener('click', retryAudio);

elements.seek.addEventListener('pointerdown', () => { state.seeking = true; });
elements.seek.addEventListener('input', () => {
  const time = Number(elements.seek.value);
  const progress = elements.audio.duration ? (time / elements.audio.duration) * 100 : 0;
  elements.dockTime.textContent = `${formatTime(time)} / ${formatTime(elements.audio.duration)}`;
  elements.seek.style.setProperty('--progress', `${progress}%`);
});
elements.seek.addEventListener('change', () => {
  state.seeking = false;
  seekTo(Number(elements.seek.value));
});

elements.audio.addEventListener('timeupdate', updateTime);
elements.audio.addEventListener('loadedmetadata', updateTime);
elements.audio.addEventListener('ended', () => {
  updatePlayIcon();
  if (state.repeat) repeatCurrent();
});
elements.audio.addEventListener('play', updatePlayIcon);
elements.audio.addEventListener('pause', updatePlayIcon);
elements.audio.addEventListener('error', () => {
  if (state.audioStatus !== 'loading') return;
  setAudioStatus('error', '音频加载失败，请重试。', true);
});
elements.audio.addEventListener('waiting', () => {
  if (elements.audio.currentTime > 0 && state.audioStatus === 'idle') setAudioStatus('loading', '音频缓冲中…');
});
elements.audio.addEventListener('playing', () => {
  if (state.audioStatus === 'loading' || state.audioStatus === 'error') setAudioStatus('idle');
});

elements.transcript.addEventListener('click', (event) => {
  const button = event.target.closest('[data-cue]');
  if (!button) return;
  const index = Number(button.dataset.cue);
  state.following = true;
  elements.follow.hidden = true;
  highlightCue(index, true);
  seekTo(state.cues[index].start);
});
elements.transcript.addEventListener('scroll', () => {
  if (!state.cues.length) return;
  const active = elements.transcript.querySelector('.cue-row.active');
  if (!active) return;
  const bounds = elements.transcript.getBoundingClientRect();
  const row = active.getBoundingClientRect();
  if (row.bottom > bounds.top + 40 && row.top < bounds.bottom - 40) return;
  state.following = false;
  elements.follow.hidden = false;
}, { passive: true });
elements.follow.addEventListener('click', () => {
  state.following = true;
  elements.follow.hidden = true;
  if (state.activeIndex >= 0) highlightCue(state.activeIndex, true);
});

elements.favorite.addEventListener('click', () => {
  const unit = currentUnit();
  if (!unit) return;
  const key = favoriteKey(unit);
  if (state.favorites.has(key)) state.favorites.delete(key);
  else state.favorites.add(key);
  saveState();
  renderLessonList();
  renderCurrentHeader();
});

for (const button of elements.tabButtons) {
  button.addEventListener('click', () => {
    state.transcriptView = button.dataset.transcript;
    for (const tab of elements.tabButtons) tab.classList.toggle('active', tab === button);
    elements.transcript.dataset.view = state.transcriptView;
    saveState();
  });
}

elements.sourceMode.addEventListener('change', () => {
  state.sourceMode = elements.sourceMode.value;
  saveState();
  elements.audioSourceIndex = 0;
  if (state.lessonId) openLesson(state.lessonId);
});

async function init() {
  loadState();
  loadTheme();
  elements.sourceMode.value = state.sourceMode;
  elements.speed.value = String(state.speed || 1);
  for (const tab of elements.tabButtons) tab.classList.toggle('active', tab.dataset.transcript === state.transcriptView);
  elements.transcript.dataset.view = state.transcriptView;

  try {
    const response = await fetch('./data/catalog.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.catalog = await response.json();
  } catch (error) {
    setTranscript(`<div class="error-state">目录加载失败：${escapeHtml(String(error.message))}</div>`);
    return;
  }

  if (!state.catalog.books[state.bookId]) state.bookId = 'NCE1';
  if (!currentUnits().some((unit) => unit.id === state.lessonId)) state.lessonId = null;
  renderBookSelect();
  renderAccents();
  renderLessonList();
  renderCurrentHeader();
  setView(state.lessonId ? 'player' : 'list');

  if (state.lessonId) openLesson(state.lessonId);
}

init();
