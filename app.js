const REMOTE_BASE = 'https://raw.githubusercontent.com/wychl/nce/main/';
const LOCAL_BASE = './assets/';
const BOOK_NAMES = ['第一册', '第二册', '第三册', '第四册'];
const SPEEDS = [1, 0.75, 0.5, 1.25, 1.5];
const STORAGE_KEY = 'nce-h5-state';

const elements = {
  headerBack: document.getElementById('header-back'),
  bookSelect: document.getElementById('book-select'),
  accentButtons: [...document.querySelectorAll('[data-accent]')],
  listView: document.getElementById('list-view'),
  playerView: document.getElementById('player-view'),
  bookLabel: document.getElementById('book-label'),
  bookTitle: document.getElementById('book-title'),
  lessonCount: document.getElementById('lesson-count'),
  lessonSearch: document.getElementById('lesson-search'),
  lessonList: document.getElementById('lesson-list'),
  currentBook: document.getElementById('current-book'),
  currentTitle: document.getElementById('current-title'),
  currentNote: document.getElementById('current-note'),
  favorite: document.getElementById('favorite-btn'),
  play: document.getElementById('desktop-play'),
  back: document.getElementById('desktop-back'),
  repeat: document.getElementById('desktop-repeat'),
  forward: document.getElementById('desktop-forward'),
  speed: document.getElementById('desktop-speed'),
  seek: document.getElementById('desktop-seek'),
  timeCurrent: document.getElementById('desktop-time-current'),
  timeDuration: document.getElementById('desktop-time-duration'),
  sourceMode: document.getElementById('source-mode'),
  sourceNote: document.getElementById('source-note'),
  audioStatus: document.getElementById('audio-status'),
  audioStatusText: document.getElementById('audio-status-text'),
  audioStatusAction: document.getElementById('audio-status-action'),
  mobileAudioStatus: document.getElementById('player-audio-status'),
  mobileAudioStatusText: document.getElementById('player-audio-status-text'),
  mobileAudioStatusAction: document.getElementById('player-audio-status-action'),
  audio: document.getElementById('audio'),
  transcript: document.getElementById('transcript'),
  tabButtons: [...document.querySelectorAll('[data-transcript]')],
  follow: document.getElementById('follow-btn'),
  miniPlayer: document.getElementById('mini-player'),
  miniProgressBar: document.getElementById('mini-progress-bar'),
  miniPlay: document.getElementById('mini-play'),
  miniMeta: document.getElementById('mini-meta'),
  miniTitle: document.getElementById('mini-title'),
  miniSubtitle: document.getElementById('mini-subtitle'),
  miniNext: document.getElementById('mini-next'),
  bottomNav: document.getElementById('bottom-nav'),
  navList: document.getElementById('nav-list'),
  navPlayer: document.getElementById('nav-player'),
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
  speedIndex: 0,
  favorites: new Set(),
  following: true,
  seeking: false,
  loadToken: 0,
  audioStatus: 'idle',
  audioTimer: null,
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved.bookId) state.bookId = saved.bookId;
    if (saved.accent === 'us' || saved.accent === 'uk') state.accent = saved.accent;
    if (saved.lessonId) state.lessonId = saved.lessonId;
    if (saved.transcriptView) state.transcriptView = saved.transcriptView;
    if (saved.sourceMode === 'local' || saved.sourceMode === 'remote') state.sourceMode = saved.sourceMode;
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
    favorites: [...state.favorites],
  }));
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

function favoriteKey(unit) {
  return `${state.accent}:${state.bookId}:${unit.id}`;
}

function resourceUrl(path, type) {
  if (state.sourceMode === 'local') {
    return `${LOCAL_BASE}${path.replace(/\.(mp3|lrc)$/i, '')}${type === 'lrc' ? '.txt' : '.mp3'}`;
  }
  return `${REMOTE_BASE}${path}`;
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
  elements.bookLabel.textContent = `Book ${bookIndex(state.bookId) + 1}`;
  elements.bookTitle.textContent = BOOK_NAMES[bookIndex(state.bookId)];
  elements.lessonCount.textContent = `${units.length} 课`;
  elements.lessonList.innerHTML = filtered.map((unit) => {
    const isActive = unit.id === state.lessonId;
    const marked = state.favorites.has(favoriteKey(unit)) ? '♥' : '';
    return `<button type="button" class="lesson-item${isActive ? ' active' : ''}" data-lesson="${escapeHtml(unit.id)}">
      <span class="lesson-number">${escapeHtml(unit.id)}</span>
      <span class="lesson-title">${escapeHtml(unit.title)}</span>
      <span class="lesson-favorite">${marked}</span>
      <span class="lesson-arrow" aria-hidden="true">›</span>
    </button>`;
  }).join('') || '<div class="loading-state">没有匹配的课程</div>';
}

function renderCurrentHeader() {
  const unit = currentUnit();
  elements.currentBook.textContent = BOOK_NAMES[bookIndex(state.bookId)];
  elements.currentTitle.textContent = unit ? `${unit.id} · ${unit.title}` : '选择一课开始';
  elements.favorite.hidden = !unit;
  if (unit) {
    const marked = state.favorites.has(favoriteKey(unit));
    elements.favorite.textContent = marked ? '♥' : '♡';
    elements.favorite.classList.toggle('active', marked);
  }

  elements.miniTitle.textContent = unit ? `${unit.id} · ${unit.title}` : '选择一课';
  elements.miniPlayer.hidden = !unit;
  elements.miniNext.disabled = !unit || currentUnits().findIndex((item) => item.id === unit.id) === currentUnits().length - 1;
  elements.navPlayer.disabled = !unit;
}

function setView(view) {
  state.view = view;
  elements.listView.hidden = view !== 'list';
  elements.playerView.hidden = view !== 'player';
  elements.headerBack.hidden = view !== 'player';
  elements.navList.classList.toggle('active', view === 'list');
  elements.navPlayer.classList.toggle('active', view === 'player');
  elements.navPlayer.disabled = !state.lessonId;
  document.body.classList.toggle('player-open', view === 'player');
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function setAudioStatus(status, message = '', retry = false) {
  state.audioStatus = status;
  const panels = [
    [elements.audioStatus, elements.audioStatusText, elements.audioStatusAction],
    [elements.mobileAudioStatus, elements.mobileAudioStatusText, elements.mobileAudioStatusAction],
  ];
  if (status === 'idle') {
    for (const [panel] of panels) panel.hidden = true;
    elements.sourceNote.textContent = state.sourceMode === 'local' ? '使用你部署的 /assets 资源' : '可直接播放';
    return;
  }
  for (const [panel, text, action] of panels) {
    panel.hidden = false;
    panel.classList.toggle('is-error', status === 'error');
    panel.querySelector('.audio-status-spinner').hidden = status !== 'loading';
    text.textContent = message;
    action.hidden = !retry;
  }
  elements.sourceNote.textContent = status === 'loading' ? '正在连接音频' : '音频不可用';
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
  setPlaybackControlsDisabled(true);
  updatePlayIcons();
  elements.seek.value = '0';
  elements.seek.style.setProperty('--progress', '0%');
  elements.miniProgressBar.style.width = '0%';
  elements.timeCurrent.textContent = '0:00';
  elements.timeDuration.textContent = '0:00';
  elements.miniSubtitle.textContent = '点击打开字幕';
  elements.follow.hidden = true;
  setAudioStatus('idle');
}

function setPlaybackControlsDisabled(disabled) {
  for (const button of [elements.play, elements.back, elements.forward, elements.repeat, elements.speed, elements.miniPlay, elements.miniNext]) {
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
      <span>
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
  const previous = elements.transcript.querySelector('.cue-row.active');
  previous?.classList.remove('active');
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

async function loadTranscript(unit, token) {
  setTranscript('<div class="loading-state">正在载入同步字幕…</div>');
  try {
    const response = await fetch(resourceUrl(unit.lrc, 'lrc'));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const raw = await response.text();
    if (token !== state.loadToken) return;
    const cues = parseLrc(raw);
    if (!cues.length) throw new Error('空字幕');
    state.cues = cues;
    renderCues();
  } catch (error) {
    if (token !== state.loadToken) return;
    setTranscript(`<div class="error-state">字幕加载失败：${escapeHtml(String(error.message))}<br />请检查网络或切换到本地资源。</div>`);
  }
}

function waitForAudio(token) {
  clearAudioTimer();
  setAudioStatus('loading', '正在加载音频…');
  const ready = () => {
    if (token !== state.loadToken) return;
    clearAudioTimer();
    setAudioStatus('idle');
  };
  if (elements.audio.readyState >= 1 && Number.isFinite(elements.audio.duration) && elements.audio.duration > 0) {
    ready();
    return;
  }
  elements.audio.addEventListener('loadedmetadata', ready, { once: true });
  elements.audio.addEventListener('canplay', ready, { once: true });
  state.audioTimer = setTimeout(() => {
    if (token !== state.loadToken) return;
    setAudioStatus('error', '音频加载超时，请检查网络或切换音频源。', true);
  }, 15000);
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

  const token = state.loadToken;
  elements.audio.src = resourceUrl(unit.audio, 'mp3');
  elements.audio.load();
  waitForAudio(token);
  loadTranscript(unit, token);
  setPlaybackControlsDisabled(false);
}

function togglePlay() {
  if (elements.audio.paused) {
    if (state.audioStatus === 'error') {
      retryAudio();
      return;
    }
    elements.audio.play().catch(() => {
      setAudioStatus('error', '音频无法播放，请切换音频源后重试。', true);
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
  elements.audio.src = `${resourceUrl(unit.audio, 'mp3')}?retry=${token}`;
  elements.audio.load();
  waitForAudio(token);
}

function updatePlayIcons() {
  const playing = !elements.audio.paused && !elements.audio.ended;
  for (const button of [elements.play, elements.miniPlay]) {
    button.classList.toggle('playing', playing);
    button.setAttribute('aria-label', playing ? '暂停' : '播放');
    button.querySelector('.play-icon').textContent = playing ? '❚❚' : '▶';
  }
}

function updateTime() {
  const duration = elements.audio.duration;
  const time = elements.audio.currentTime;
  elements.timeCurrent.textContent = formatTime(time);
  elements.timeDuration.textContent = Number.isFinite(duration) ? formatTime(duration) : '0:00';
  if (!state.seeking) {
    const progress = duration ? (time / duration) * 100 : 0;
    elements.seek.value = String(time);
    elements.seek.style.setProperty('--progress', `${progress}%`);
    elements.miniProgressBar.style.width = `${progress}%`;
  }
  if (state.cues.length) {
    const nextIndex = cueIndexAt(time);
    if (nextIndex !== state.activeIndex) highlightCue(nextIndex, true);
  }
  if (!elements.audio.paused && Number.isFinite(duration)) {
    elements.miniSubtitle.textContent = `${formatTime(time)} / ${formatTime(duration)}`;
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

function showNextLesson() {
  const units = currentUnits();
  const index = units.findIndex((unit) => unit.id === state.lessonId);
  if (index < 0 || index + 1 >= units.length) return;
  openLesson(units[index + 1].id);
}

elements.bookSelect.addEventListener('change', () => changeBook(elements.bookSelect.value));

for (const button of elements.accentButtons) {
  button.addEventListener('click', () => changeAccent(button.dataset.accent));
}

elements.lessonSearch.addEventListener('input', renderLessonList);

elements.lessonList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-lesson]');
  if (button) openLesson(button.dataset.lesson);
});

elements.headerBack.addEventListener('click', () => setView('list'));
elements.navList.addEventListener('click', () => setView('list'));
elements.navPlayer.addEventListener('click', () => setView('player'));
elements.miniMeta.addEventListener('click', () => setView('player'));
elements.miniNext.addEventListener('click', showNextLesson);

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

for (const button of [elements.play, elements.miniPlay]) {
  button.addEventListener('click', togglePlay);
}
elements.back.addEventListener('click', () => seekTo(elements.audio.currentTime - 5));
elements.forward.addEventListener('click', () => seekTo(elements.audio.currentTime + 5));
elements.repeat.addEventListener('click', () => {
  state.repeat = !state.repeat;
  elements.repeat.setAttribute('aria-pressed', String(state.repeat));
});
elements.speed.addEventListener('click', () => {
  state.speedIndex = (state.speedIndex + 1) % SPEEDS.length;
  const speed = SPEEDS[state.speedIndex];
  elements.audio.playbackRate = speed;
  elements.speed.textContent = `${speed}×`;
});
elements.audioStatusAction.addEventListener('click', retryAudio);
elements.mobileAudioStatusAction.addEventListener('click', retryAudio);

elements.seek.addEventListener('pointerdown', () => { state.seeking = true; });
elements.seek.addEventListener('input', () => {
  const time = Number(elements.seek.value);
  elements.timeCurrent.textContent = formatTime(time);
  const duration = elements.audio.duration;
  const progress = duration ? (time / duration) * 100 : 0;
  elements.seek.style.setProperty('--progress', `${progress}%`);
  elements.miniProgressBar.style.width = `${progress}%`;
});
elements.seek.addEventListener('change', () => {
  state.seeking = false;
  seekTo(Number(elements.seek.value));
});

elements.audio.addEventListener('timeupdate', updateTime);
elements.audio.addEventListener('loadedmetadata', updateTime);
elements.audio.addEventListener('ended', () => {
  updatePlayIcons();
  if (state.repeat) repeatCurrent();
});
elements.audio.addEventListener('play', updatePlayIcons);
elements.audio.addEventListener('pause', updatePlayIcons);
elements.audio.addEventListener('error', () => {
  if (state.audioStatus !== 'loading') return;
  setAudioStatus('error', '音频加载失败，请检查网络或切换音频源。', true);
});
elements.audio.addEventListener('waiting', () => {
  if (elements.audio.currentTime > 0 && state.audioStatus === 'idle') {
    setAudioStatus('loading', '音频缓冲中…');
  }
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
  elements.audio.play().catch(() => {
    setAudioStatus('error', '音频无法播放，请切换音频源后重试。', true);
  });
});

elements.transcript.addEventListener('scroll', () => {
  if (!state.cues.length) return;
  const active = elements.transcript.querySelector('.cue-row.active');
  if (!active) return;
  const bounds = elements.transcript.getBoundingClientRect();
  const row = active.getBoundingClientRect();
  const visible = row.bottom > bounds.top + 40 && row.top < bounds.bottom - 40;
  if (visible) return;
  state.following = false;
  elements.follow.hidden = false;
}, { passive: true });

elements.follow.addEventListener('click', () => {
  state.following = true;
  elements.follow.hidden = true;
  if (state.activeIndex >= 0) highlightCue(state.activeIndex, true);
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
  if (state.lessonId) openLesson(state.lessonId);
});

async function init() {
  loadState();
  elements.sourceMode.value = state.sourceMode;
  setAudioStatus('idle');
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
