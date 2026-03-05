const audio = document.getElementById("audio");
const progress = document.getElementById("progress");
const timeCurrent = document.getElementById("time-current");
const timeTotal = document.getElementById("time-total");
const btnToggle = document.getElementById("btn-toggle");
const btnPrev = document.getElementById("btn-prev");
const btnNext = document.getElementById("btn-next");
const btnSpeed = document.getElementById("btn-speed");
const btnBookmark = document.getElementById("btn-bookmark");
const btnResume = document.getElementById("btn-resume");
const sleepTimerSelect = document.getElementById("sleep-timer");
const sleepStatus = document.getElementById("sleep-status");
const btnPlayHero = document.getElementById("btn-play");
const skeleton = document.getElementById("skeleton");
const trackTitle = document.getElementById("track-title");
const trackAuthor = document.getElementById("track-author");
const catalog = document.getElementById("catalog");
const playerCover = document.getElementById("player-cover");
const bookmarksEl = document.getElementById("bookmarks");

const speeds = [1, 1.25, 1.5, 2];
const API_BASE = window.location.port === "5500" ? "http://localhost:3000" : "";
let speedIndex = 0;
let playlist = [];
let currentIndex = 0;
let lastSavedAt = 0;
let sleepTimeout = null;
let sleepInterval = null;
let pendingSeek = null;

function getTrackId(track) {
  if (track && (track.id === 0 || track.id)) return String(track.id);
  if (track && track.title) return track.title.toLowerCase().replace(/\s+/g, "-");
  return String(currentIndex);
}

function progressKey(trackId) {
  return `vl-progress-${trackId}`;
}

function bookmarksKey(trackId) {
  return `vl-bookmarks-${trackId}`;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

async function loadCatalog() {
  skeleton.classList.add("active");
  try {
    // Troque o endpoint conforme o backend
    const res = await fetch(`${API_BASE}/api/audiobooks`);
    if (!res.ok) throw new Error("Falha ao carregar catalogo");
    const data = await res.json();
    playlist = Array.isArray(data) ? data : [];
  } catch (err) {
    try {
      const localRes = await fetch("assets/srcAudio.json");
      if (!localRes.ok) throw new Error("Falha ao carregar json local");
      const localData = await localRes.json();
      playlist = Array.isArray(localData) ? localData : [];
    } catch (innerErr) {
      // Fallback local
      playlist = [
        { title: "A Cidade Invisivel", author: "Maya Lopes", src: "" },
        { title: "Mar de Papel", author: "Jonas Teixeira", src: "" },
        { title: "Atlas do Silencio", author: "Lia Ramos", src: "" }
      ];
    }
  } finally {
    skeleton.classList.remove("active");
    renderCatalog();
    setTrack(0);
  }
}

function renderCatalog() {
  catalog.innerHTML = "";
  playlist.forEach((item, index) => {
    const card = document.createElement("div");
    card.className = "card";
    const coverSrc = item.cover
      ? (item.cover.startsWith("http://") || item.cover.startsWith("https://")
          ? item.cover
          : item.cover.startsWith("/")
            ? `${API_BASE}${item.cover}`
            : `assets/${item.cover}`)
      : "";
    card.innerHTML = `
      <div class="cover-mini">${coverSrc ? `<img src="${coverSrc}" alt="" />` : ""}</div>
      <div class="title">${item.title}</div>
      <div class="meta">${item.author}</div>
    `;
    card.addEventListener("click", () => setTrack(index, true));
    catalog.appendChild(card);
  });
}

function setTrack(index, autoplay = false) {
  if (playlist.length === 0) return;
  currentIndex = (index + playlist.length) % playlist.length;
  const track = playlist[currentIndex];
  trackTitle.textContent = track.title || "Sem titulo";
  trackAuthor.textContent = track.author || "Autor";
  const trackId = getTrackId(track);
  if (playerCover) {
    if (track.cover) {
      playerCover.src =
        track.cover.startsWith("http://") ||
        track.cover.startsWith("https://") ||
        track.cover.startsWith("/")
          ? `${API_BASE}${track.cover}`
          : `assets/${track.cover}`;
      playerCover.style.display = "block";
    } else {
      playerCover.removeAttribute("src");
      playerCover.style.display = "none";
    }
  }
  if (track.src) {
    audio.src =
      track.src.startsWith("http://") ||
      track.src.startsWith("https://") ||
      track.src.startsWith("blob:")
        ? track.src
        : track.src.startsWith("/")
          ? `${API_BASE}${track.src}`
          : track.src;
  } else {
    audio.src = "";
  }
  progress.value = 0;
  timeCurrent.textContent = "0:00";
  timeTotal.textContent = "0:00";
  pendingSeek = loadProgress(trackId);
  updateSavedIndicator(trackId);
  renderBookmarks(trackId);
  if (autoplay && track.src) audio.play();
}

function togglePlay() {
  if (!audio.src) return;
  if (audio.paused) {
    audio.play();
  } else {
    audio.pause();
  }
}

btnToggle.addEventListener("click", togglePlay);
btnPlayHero.addEventListener("click", togglePlay);
btnPrev.addEventListener("click", () => setTrack(currentIndex - 1, true));
btnNext.addEventListener("click", () => setTrack(currentIndex + 1, true));

btnSpeed.addEventListener("click", () => {
  speedIndex = (speedIndex + 1) % speeds.length;
  audio.playbackRate = speeds[speedIndex];
  btnSpeed.textContent = `${speeds[speedIndex]}x`;
});

btnBookmark.addEventListener("click", () => {
  if (!audio.duration) return;
  const trackId = getTrackId(playlist[currentIndex]);
  addBookmark(trackId, audio.currentTime);
  renderBookmarks(trackId);
});

btnResume.addEventListener("click", () => {
  const trackId = getTrackId(playlist[currentIndex]);
  const saved = loadProgress(trackId);
  if (saved && audio.duration) {
    audio.currentTime = saved;
  } else if (saved) {
    pendingSeek = saved;
  }
});

sleepTimerSelect.addEventListener("change", () => {
  const minutes = Number(sleepTimerSelect.value || 0);
  setSleepTimer(minutes);
});

progress.addEventListener("input", () => {
  if (!audio.duration) return;
  const seek = (progress.value / 100) * audio.duration;
  audio.currentTime = seek;
});

audio.addEventListener("timeupdate", () => {
  if (!audio.duration) return;
  progress.value = (audio.currentTime / audio.duration) * 100;
  timeCurrent.textContent = formatTime(audio.currentTime);
  maybeSaveProgress();
});

audio.addEventListener("loadedmetadata", () => {
  timeTotal.textContent = formatTime(audio.duration);
  if (pendingSeek) {
    audio.currentTime = Math.min(pendingSeek, audio.duration - 1);
    pendingSeek = null;
  }
});

audio.addEventListener("play", () => {
  btnToggle.textContent = "❚❚";
});

audio.addEventListener("pause", () => {
  btnToggle.textContent = "►";
  saveProgress();
});

audio.addEventListener("ended", () => {
  saveProgress(true);
});

window.addEventListener("beforeunload", () => {
  saveProgress();
});

loadCatalog();

function loadProgress(trackId) {
  const raw = localStorage.getItem(progressKey(trackId));
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function saveProgress(reset = false) {
  if (!playlist.length) return;
  const trackId = getTrackId(playlist[currentIndex]);
  const value = reset ? 0 : Math.floor(audio.currentTime || 0);
  localStorage.setItem(progressKey(trackId), String(value));
  updateSavedIndicator(trackId);
}

function maybeSaveProgress() {
  const now = Date.now();
  if (now - lastSavedAt < 5000) return;
  lastSavedAt = now;
  saveProgress();
}

function updateSavedIndicator(trackId) {
  const saved = loadProgress(trackId);
  if (saved && audio.duration) {
    btnResume.textContent = `Retomar em ${formatTime(saved)}`;
    btnResume.style.display = "inline";
  } else if (saved) {
    btnResume.textContent = `Retomar em ${formatTime(saved)}`;
    btnResume.style.display = "inline";
  } else {
    btnResume.textContent = "";
    btnResume.style.display = "none";
  }
}

function loadBookmarks(trackId) {
  const raw = localStorage.getItem(bookmarksKey(trackId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function saveBookmarks(trackId, items) {
  localStorage.setItem(bookmarksKey(trackId), JSON.stringify(items));
}

function addBookmark(trackId, time) {
  const items = loadBookmarks(trackId);
  const rounded = Math.floor(time);
  if (!items.includes(rounded)) {
    items.push(rounded);
    items.sort((a, b) => a - b);
    saveBookmarks(trackId, items);
  }
}

function removeBookmark(trackId, time) {
  const items = loadBookmarks(trackId).filter(t => t !== time);
  saveBookmarks(trackId, items);
}

function renderBookmarks(trackId) {
  const items = loadBookmarks(trackId);
  bookmarksEl.innerHTML = "";
  if (!items.length) return;
  items.forEach((time) => {
    const wrap = document.createElement("div");
    wrap.className = "bookmark-item";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = formatTime(time);
    btn.addEventListener("click", () => {
      if (audio.duration) {
        audio.currentTime = time;
      } else {
        pendingSeek = time;
      }
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "bookmark-remove";
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      removeBookmark(trackId, time);
      renderBookmarks(trackId);
    });

    wrap.appendChild(btn);
    wrap.appendChild(remove);
    bookmarksEl.appendChild(wrap);
  });
}

function clearSleepTimer() {
  if (sleepTimeout) clearTimeout(sleepTimeout);
  if (sleepInterval) clearInterval(sleepInterval);
  sleepTimeout = null;
  sleepInterval = null;
  sleepStatus.textContent = "";
}

function setSleepTimer(minutes) {
  clearSleepTimer();
  if (!minutes) return;
  const endAt = Date.now() + minutes * 60 * 1000;
  sleepStatus.textContent = `Dormir em ${minutes} min`;
  sleepTimeout = setTimeout(() => {
    audio.pause();
    clearSleepTimer();
  }, minutes * 60 * 1000);
  sleepInterval = setInterval(() => {
    const leftMs = endAt - Date.now();
    if (leftMs <= 0) return;
    const leftMin = Math.ceil(leftMs / 60000);
    sleepStatus.textContent = `Dormir em ${leftMin} min`;
  }, 1000);
}
