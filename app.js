const REMOTE_BASE = 'https://raw.githubusercontent.com/wychl/nce/main/';
const LOCAL_BASE = './assets/';
const BOOK_NAMES = ['第一册', '第二册', '第三册', '第四册'];
const SPEEDS = [1, 0.75, 0.5, 1.25, 1.5];
const STORAGE_KEY = 'nce-h5-state';

const elements = {
  bookTabs: document.querySelector('.book-tabs'),
  accentButtons: [...document.querySelectorAll('[data-accent]')],
  bookLabel: document.getElementById('book-label'),
  bookTitle: document.getElementById('book-title'),
  lessonCount: document.getElementById('lesson-count'),
  lessonSearch: document.getElementById('lesson-search'),
  lessonList: document.getElementById('lesson-list'),
  currentBook: document.getElementById('current-book'),
  currentTitle: document.getElementById('current-title'),
  currentNote: document.getElementById('current-note'),
  favorite: document.getElementById('favorite-btn'),
  play: document.getElementById('play-btn'),
  back: document.getElementById('back-btn'),
  forward: document.getElementById('forward-btn'),
  repeat: document.getElementById('repeat-btn'),
  speed: document.getElementById('speed-btn'),
  seek: document.getElementById('seek'),
  timeCurrent: document.getElementById('time-current'),
  timeDuration: document.getElementById('time-duration'),
  sourceMode: document.getElementById('source-mode'),
  sourceNote: document.getElementById('source-note'),
  audio: document.getElementById('audio'),
  transcript: document.getElementById('transcript'),
  tabButtons: [...document.querySelectorAll('[data-transcript]')],
  follow: document.getElementById('follow-btn'),
};

const state = {
  catalog: null,
  bookId: 'NCE1',
  accent: 'uk',
  lessonId: null,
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

function renderBooks() {
  elements.bookTabs.innerHTML = BOOK_NAMES.map((name, index) => {
    const id = `NCE${index + 1}`;
    return `<button type="button" class="book-tab${id === state.bookId ? ' active' : ''}" data-book="${id}">${name}</button>`;
  }).join('');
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
}

function resetPlayer() {
  elements.audio.pause();
  elements.audio.removeAttribute('src');
  elements.audio.load();
  state.activeIndex = -1;
  state.cues = [];
  state.following = true;
  elements.play.disabled = true;
  elements.back.disabled = true;
  elements.forward.disabled = true;
  elements.repeat.disabled = true;
  elements.speed.disabled = true;
  elements.seek.disabled = true;
  elements.play.classList.remove('playing');
  elements.play.setAttribute('aria-label', '播放');
  elements.play.querySelector('.play-icon').textContent = '▶';
  elements.seek.value = '0';
  elements.seek.style.setProperty('--progress', '0%');
  elements.timeCurrent.textContent = '0:00';
  elements.timeDuration.textContent = '0:00';
  elements.follow.hidden = true;
  elements.sourceNote.textContent = '可直接播放';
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

async function selectLesson(lessonId) {
  const unit = currentUnits().find((item) => item.id === lessonId);
  if (!unit || !state.catalog) return;

  state.lessonId = lessonId;
  state.loadToken += 1;
  const token = state.loadToken;
  saveState();
  renderLessonList();
  renderCurrentHeader();
  resetPlayer();
  setTranscript('<div class="loading-state">正在载入同步字幕…</div>');

  const audioUrl = resourceUrl(unit.audio, 'mp3');
  const lrcUrl = resourceUrl(unit.lrc, 'lrc');
  elements.audio.src = audioUrl;
  elements.audio.load();

  try {
    const response = await fetch(lrcUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const raw = await response.text();
    if (token !== state.loadToken) return;
    const cues = parseLrc(raw);
    if (!cues.length) throw new Error(' Empty subtitles');
    state.cues = cues;
    renderCues();
    elements.play.disabled = false;
    elements.back.disabled = false;
    elements.forward.disabled = false;
    elements.repeat.disabled = false;
    elements.speed.disabled = false;
    elements.seek.disabled = false;
  } catch (error) {
    if (token !== state.loadToken) return;
    setTranscript(`<div class="error-state">字幕加载失败：${escapeHtml(String(error.message))}<br />请检查网络或切换到本地资源。</div>`);
  }
}

async function togglePlay() {
  if (elements.audio.paused) {
    try {
      await elements.audio.play();
    } catch {
      elements.sourceNote.textContent = '音频无法播放，可尝试切换音频源';
    }
  } else {
    elements.audio.pause();
  }
}

function updatePlayState() {
  const playing = !elements.audio.paused && !elements.audio.ended;
  elements.play.classList.toggle('playing', playing);
  elements.play.setAttribute('aria-label', playing ? '暂停' : '播放');
  elements.play.querySelector('.play-icon').textContent = playing ? '❚❚' : '▶';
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

elements.bookTabs.addEventListener('click', (event) => {
  const button = event.target.closest('[data-book]');
  if (!button || button.dataset.book === state.bookId) return;
  state.bookId = button.dataset.book;
  state.lessonId = null;
  state.loadToken += 1;
  saveState();
  renderBooks();
  renderLessonList();
  renderCurrentHeader();
  resetPlayer();
  setTranscript('<div class="empty-state"><div class="empty-glyph" aria-hidden="true">≋</div><p>从列表中选择一课</p><span>跟随音频，逐句高亮</span></div>');
});

for (const button of elements.accentButtons) {
  button.addEventListener('click', () => {
    const accent = button.dataset.accent;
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
  });
}

elements.lessonSearch.addEventListener('input', renderLessonList);

elements.lessonList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-lesson]');
  if (button) selectLesson(button.dataset.lesson);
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

elements.play.addEventListener('click', togglePlay);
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

elements.seek.addEventListener('pointerdown', () => { state.seeking = true; });
elements.seek.addEventListener('input', () => {
  const time = Number(elements.seek.value);
  elements.timeCurrent.textContent = formatTime(time);
  const duration = elements.audio.duration;
  elements.seek.style.setProperty('--progress', `${duration ? (time / duration) * 100 : 0}%`);
});
elements.seek.addEventListener('change', () => {
  state.seeking = false;
  seekTo(Number(elements.seek.value));
});

elements.audio.addEventListener('timeupdate', updateTime);
elements.audio.addEventListener('loadedmetadata', updateTime);
elements.audio.addEventListener('ended', () => {
  updatePlayState();
  if (state.repeat) repeatCurrent();
});
elements.audio.addEventListener('play', updatePlayState);
elements.audio.addEventListener('pause', updatePlayState);
elements.audio.addEventListener('error', () => {
  elements.sourceNote.textContent = '音频加载失败，可切换音频源';
});

elements.transcript.addEventListener('click', (event) => {
  const button = event.target.closest('[data-cue]');
  if (!button) return;
  const index = Number(button.dataset.cue);
  state.following = true;
  elements.follow.hidden = true;
  highlightCue(index, true);
  seekTo(state.cues[index].start);
  elements.audio.play().catch(() => {});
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
  elements.sourceNote.textContent = state.sourceMode === 'local'
    ? '使用你部署的 /assets 资源'
    : '可直接播放';
  saveState();
  if (state.lessonId) selectLesson(state.lessonId);
});

async function init() {
  loadState();
  elements.sourceMode.value = state.sourceMode;
  elements.sourceNote.textContent = state.sourceMode === 'local'
    ? '使用你部署的 /assets 资源'
    : '可直接播放';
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
  renderBooks();
  renderAccents();
  renderLessonList();
  renderCurrentHeader();

  if (state.lessonId) await selectLesson(state.lessonId);
}

init();
