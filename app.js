"use strict";

/* Aplikacja muzyczna — wersja webowa/PWA na iOS i Androida.
   Katalog: publiczne iTunes Search API (oficjalne wydania). W aplikacji grają
   Kliknięcie utworu gra pełną wersję bezpośrednio w aplikacji (osadzony
   oficjalny odtwarzacz), przycisk „30 s” gra podgląd z katalogu,
   a własne pliki MP3 grają w całości z biblioteki użytkownika.
   Biblioteka użytkownika zapisuje się lokalnie na urządzeniu (localStorage). */

const APP_VERSION = "1.8.1";
const STORE_KEY = "aplikacja-muzyczna-v1";
const POPULAR_ARTISTS = ["sanah", "Dawid Podsiadło", "Taco Hemingway", "Juice WRLD", "Billie Eilish", "The Weeknd", "Mata", "Daria Zawiałow"];

const appEl = document.getElementById("app");
const audio = document.getElementById("audio");

let store = loadStore();
let queue = [];
let queueIndex = -1;
let shuffle = false;
let repeat = false;
let currentView = "home";

function loadStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return {
      liked: raw.liked || [],
      followed: raw.followed || [],
      playlists: raw.playlists || [],
      recent: raw.recent || [],
      lastSeenVersion: raw.lastSeenVersion || null,
    };
  } catch {
    return { liked: [], followed: [], playlists: [], recent: [], lastSeenVersion: null };
  }
}
function saveStore() { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 2600);
}

/* iTunes Search API przez JSONP (działa bez klucza i bez CORS). */
let jsonpCounter = 0;
function itunes(path, params) {
  return new Promise((resolve, reject) => {
    const cb = "__itunes_cb_" + (++jsonpCounter);
    const script = document.createElement("script");
    const qs = new URLSearchParams({ ...params, callback: cb });
    const timer = setTimeout(() => { cleanup(); reject(new Error("timeout")); }, 12000);
    function cleanup() { clearTimeout(timer); delete window[cb]; script.remove(); }
    window[cb] = (data) => { cleanup(); resolve(data.results || []); };
    script.onerror = () => { cleanup(); reject(new Error("network")); };
    script.src = "https://itunes.apple.com/" + path + "?" + qs.toString();
    document.head.appendChild(script);
  });
}
const searchTracks = (term, limit = 50) =>
  itunes("search", { term, entity: "song", media: "music", country: "PL", limit });
const searchArtists = (term, limit = 12) =>
  itunes("search", { term, entity: "musicArtist", media: "music", country: "PL", limit });
const lookupArtist = (id, entity, limit = 200) =>
  itunes("lookup", { id, entity, country: "PL", limit });

function normalizeTrack(t) {
  return {
    id: t.trackId,
    title: t.trackName,
    artist: t.artistName,
    artistId: t.artistId,
    album: t.collectionName || "",
    artwork: (t.artworkUrl100 || "").replace("100x100", "300x300"),
    preview: t.previewUrl || "",
    appleUrl: t.trackViewUrl || "",
    durationMs: t.trackTimeMillis || 0,
  };
}
const isLiked = (id) => store.liked.some((t) => t.id === id);
const isFollowed = (id) => store.followed.some((a) => a.id === id);

function trackRow(track, index) {
  const playing = queue[queueIndex] && queue[queueIndex].id === track.id && !audio.paused;
  return `<div class="track ${playing ? "playing" : ""}" data-play="${index}" role="button" tabindex="0">
    <img src="${esc(track.artwork)}" alt="" loading="lazy">
    <div class="meta">
      <div class="title">${esc(track.title)}</div>
      <div class="artist">${esc(track.artist)}${track.album ? " · " + esc(track.album) : ""}</div>
    </div>
    <button class="full-btn" data-full="${track.id}" title="Podgląd 30 sekund">30 s</button>
    <button class="icon-btn ${isLiked(track.id) ? "liked" : ""}" data-like="${track.id}" title="Polub" aria-label="Polub">♥</button>
    <button class="icon-btn" data-add="${track.id}" title="Dodaj do playlisty" aria-label="Dodaj do playlisty">＋</button>
  </div>`;
}

let visibleTracks = [];
function bindTrackRows(tracks) {
  visibleTracks = tracks;
  appEl.querySelectorAll("[data-play]").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-like],[data-add],[data-full]")) return;
      playFullQueue(tracks, Number(el.dataset.play));
    });
  });
  appEl.querySelectorAll("[data-like]").forEach((el) => {
    el.addEventListener("click", () => toggleLike(Number(el.dataset.like)));
  });
  appEl.querySelectorAll("[data-add]").forEach((el) => {
    el.addEventListener("click", () => addToPlaylistPrompt(Number(el.dataset.add)));
  });
  appEl.querySelectorAll("[data-full]").forEach((el) => {
    el.addEventListener("click", () => {
      const track = tracks.find((t) => String(t.id) === el.dataset.full);
      if (track) playQueue(tracks, tracks.indexOf(track));
    });
  });
}
function findVisible(id) { return visibleTracks.find((t) => t.id === id) || queue.find((t) => t.id === id); }

function toggleLike(id) {
  if (isLiked(id)) {
    store.liked = store.liked.filter((t) => t.id !== id);
    toast("Usunięto z polubionych");
  } else {
    const track = findVisible(id);
    if (!track) return;
    store.liked.unshift(track);
    toast("Dodano do polubionych");
  }
  saveStore();
  render(currentView, true);
}

function addToPlaylistPrompt(trackId) {
  const track = findVisible(trackId);
  if (!track) return;
  if (!store.playlists.length) {
    const name = prompt("Nazwa nowej playlisty:");
    if (!name) return;
    store.playlists.push({ id: Date.now(), name, tracks: [] });
  }
  const names = store.playlists.map((p, i) => `${i + 1}. ${p.name}`).join("\n");
  const choice = prompt("Dodaj do playlisty (wpisz numer):\n" + names, "1");
  const playlist = store.playlists[Number(choice) - 1];
  if (!playlist) return;
  if (!playlist.tracks.some((t) => t.id === track.id)) playlist.tracks.push(track);
  saveStore();
  toast(`Dodano do playlisty „${playlist.name}”`);
}


/* Pełne wersje utworów.
   Katalog daje tylko 30-sekundowe podglądy, więc pełną wersję otwieramy
   w oficjalnym źródle (YouTube), a własne pliki MP3 użytkownika grają
   w całości bezpośrednio w aplikacji. */
function openFullVersion(track) {
  const query = encodeURIComponent(`${track.artist} ${track.title} official audio`);
  window.open(`https://www.youtube.com/results?search_query=${query}`, "_blank");
  toast("Otwieram pełną wersję na YouTube");
}

const LOCAL_DB = "aplikacja-muzyczna-pliki";
function openLocalDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(LOCAL_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function localFilesAll() {
  const db = await openLocalDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction("files").objectStore("files").getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}
async function localFilePut(record) {
  const db = await openLocalDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").put(record);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
async function localFileDelete(id) {
  const db = await openLocalDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
let localTracks = [];
async function refreshLocalTracks() {
  try {
    const files = await localFilesAll();
    localTracks = files.map((f) => ({
      id: f.id,
      title: f.title,
      artist: "Mój plik",
      album: "Pełna wersja",
      artwork: "",
      preview: URL.createObjectURL(f.blob),
      local: true,
    }));
  } catch {
    localTracks = [];
  }
  return localTracks;
}
async function addLocalFiles(fileList) {
  const files = [...fileList].filter((f) => f.type.startsWith("audio/") || /\.(mp3|m4a|aac|ogg|wav|flac)$/i.test(f.name));
  if (!files.length) { toast("Nie wybrano plików audio"); return; }
  for (const file of files) {
    await localFilePut({
      id: "local-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      title: file.name.replace(/\.[^.]+$/, ""),
      blob: file,
    });
  }
  await refreshLocalTracks();
  toast(`Dodano ${files.length} plik(i) — grają w całości`);
  render("library", true);
}
function localTrackRow(track, index) {
  return `<div class="track" data-local-play="${index}" role="button" tabindex="0">
    <div class="playlist-cover">♪</div>
    <div class="meta">
      <div class="title">${esc(track.title)}</div>
      <div class="artist">Mój plik · pełna wersja</div>
    </div>
    <button class="icon-btn" data-local-delete="${esc(track.id)}" title="Usuń plik" aria-label="Usuń plik">🗑</button>
  </div>`;
}
function bindLocalRows() {
  appEl.querySelectorAll("[data-local-play]").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-local-delete]")) return;
      playQueue(localTracks, Number(el.dataset.localPlay));
    });
  });
  appEl.querySelectorAll("[data-local-delete]").forEach((el) => {
    el.addEventListener("click", async () => {
      await localFileDelete(el.dataset.localDelete);
      await refreshLocalTracks();
      toast("Usunięto plik");
      render("library", true);
    });
  });
}


/* Pełny odtwarzacz w aplikacji.
   Oficjalna pełna wersja utworu gra w osadzonym odtwarzaczu wewnątrz
   aplikacji (bez przechodzenia do YouTube), a kolejka przechodzi sama
   do następnych utworów z listy. Identyfikator nagrania wyszukujemy
   w publicznych instancjach Invidious/Piped i cache'ujemy lokalnie. */
let fullQueue = [];
let fullIndex = -1;
let ytPlayer = null;
let ytApiPromise = null;

function loadYtApi() {
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(); };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });
  return ytApiPromise;
}
function normText(t) {
  return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
function scoreVideo(video, track) {
  const title = normText(video.title);
  const author = normText(video.author);
  let score = 0;
  if (title.includes(normText(track.title))) score += 5;
  if (author.includes(normText(track.artist))) score += 4;
  if (/vevo|official/.test(author)) score += 2;
  if (/official audio|official video|official music video/.test(title)) score += 2;
  if (/live|cover|karaoke|sped up|slowed|remix|instrumental/.test(title)) score -= 3;
  if (track.durationMs && video.lengthSeconds) {
    const diff = Math.abs(video.lengthSeconds * 1000 - track.durationMs);
    if (diff < 8000) score += 3; else if (diff > 60000) score -= 2;
  }
  return score;
}
async function fetchJsonTimeout(url, ms = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error("http " + res.status);
    return await res.json();
  } finally { clearTimeout(timer); }
}
async function resolveVideoId(track) {
  const cacheKey = "yt-cache-v1";
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem(cacheKey) || "{}"); } catch {}
  const key = normText(track.artist) + "|" + normText(track.title);
  if (cache[key]) return cache[key];
  const query = encodeURIComponent(`${track.artist} ${track.title} official audio`);
  const candidates = [];
  // 1) Publiczne instancje Invidious z otwartym API (lista na żywo + znana instancja).
  let instances = ["https://yt.chocolatemoo53.com"];
  try {
    const list = await fetchJsonTimeout("https://api.invidious.io/instances.json?sort_by=health", 5000);
    for (const [, meta] of list) {
      if (meta && meta.type === "https" && meta.api && meta.cors && meta.uri) instances.push(meta.uri.replace(/\/$/, ""));
    }
  } catch {}
  for (const base of [...new Set(instances)].slice(0, 6)) {
    try {
      const results = await fetchJsonTimeout(`${base}/api/v1/search?q=${query}&type=video`);
      for (const r of results || []) {
        if (r.type === "video" && r.videoId) candidates.push({ videoId: r.videoId, title: r.title, author: r.author, lengthSeconds: r.lengthSeconds });
      }
      if (candidates.length) break;
    } catch {}
  }
  // 2) Piped jako zapas.
  if (!candidates.length) {
    try {
      const data = await fetchJsonTimeout(`https://pipedapi.kavin.rocks/search?q=${query}&filter=videos`);
      for (const item of data.items || []) {
        const m = String(item.url || "").match(/[?&]v=([\w-]{11})/);
        if (m) candidates.push({ videoId: m[1], title: item.title, author: item.uploaderName, lengthSeconds: item.duration });
      }
    } catch {}
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => scoreVideo(b, track) - scoreVideo(a, track));
  const best = candidates[0].videoId;
  cache[key] = best;
  try { localStorage.setItem(cacheKey, JSON.stringify(cache)); } catch {}
  return best;
}
async function playFullQueue(tracks, index) {
  fullQueue = tracks;
  fullIndex = index;
  await playFullCurrent();
}
async function playFullCurrent() {
  const track = fullQueue[fullIndex];
  if (!track) return;
  audio.pause();
  document.getElementById("btn-play").textContent = "▶";
  const modal = document.getElementById("full-player");
  modal.hidden = false;
  document.getElementById("full-title").textContent = track.title;
  document.getElementById("full-artist").textContent = track.artist + " · pełna wersja";
  const frame = document.getElementById("full-frame");
  frame.innerHTML = `<p class="empty">Ładowanie pełnej wersji…</p>`;
  store.recent = [track, ...store.recent.filter((t) => t.id !== track.id)].slice(0, 30);
  saveStore();
  const videoId = track.local ? null : await resolveVideoId(track).catch(() => null);
  if (fullQueue[fullIndex] !== track) return; // użytkownik zmienił utwór w międzyczasie
  if (!videoId) {
    frame.innerHTML = `<div style="text-align:center">
      <p class="empty">Nie udało się znaleźć pełnej wersji do odtworzenia w aplikacji.</p>
      <button class="btn" id="full-fallback-yt">Otwórz na YouTube</button>
      <button class="btn secondary" id="full-fallback-preview">Zagraj podgląd 30 s</button>
    </div>`;
    document.getElementById("full-fallback-yt").addEventListener("click", () => openFullVersion(track));
    document.getElementById("full-fallback-preview").addEventListener("click", () => {
      modal.hidden = true;
      playQueue(fullQueue, fullIndex);
    });
    return;
  }
  frame.innerHTML = `<div id="yt-player"></div>`;
  const watchdog = setTimeout(() => {
    if (fullQueue[fullIndex] !== track) return;
    if (!ytPlayer || !ytPlayer.getPlayerState || ytPlayer.getPlayerState() === -1) {
      frame.innerHTML = `<div style="text-align:center">
        <p class="empty">Odtwarzacz nie wystartował. Spróbuj ponownie albo otwórz pełną wersję na YouTube.</p>
        <button class="btn" id="full-retry">Spróbuj ponownie</button>
        <button class="btn secondary" id="full-fallback-yt">Otwórz na YouTube</button>
        <button class="btn secondary" id="full-fallback-preview">Zagraj podgląd 30 s</button>
      </div>`;
      document.getElementById("full-retry").addEventListener("click", () => playFullCurrent());
      document.getElementById("full-fallback-yt").addEventListener("click", () => openFullVersion(track));
      document.getElementById("full-fallback-preview").addEventListener("click", () => {
        document.getElementById("full-player").hidden = true;
        playQueue(fullQueue, fullIndex);
      });
    }
  }, 10000);
  await loadYtApi();
  if (ytPlayer && ytPlayer.destroy) { try { ytPlayer.destroy(); } catch {} }
  ytPlayer = new YT.Player("yt-player", {
    videoId,
    playerVars: { autoplay: 1, playsinline: 1, rel: 0 },
    events: {
      onReady: (event) => { clearTimeout(watchdog); event.target.playVideo(); },
      onStateChange: (event) => {
        if (event.data === YT.PlayerState.ENDED) fullNext(true);
      },
      onError: () => {
        frame.innerHTML = `<div style="text-align:center">
          <p class="empty">To nagranie nie pozwala na odtwarzanie w aplikacji.</p>
          <button class="btn" id="full-fallback-yt">Otwórz na YouTube</button>
        </div>`;
        document.getElementById("full-fallback-yt").addEventListener("click", () => openFullVersion(track));
      },
    },
  });
}
function fullNext(auto = false) {
  if (!fullQueue.length) return;
  if (auto && repeat) { playFullCurrent(); return; }
  fullIndex = shuffle
    ? Math.floor(Math.random() * fullQueue.length)
    : (fullIndex + 1) % fullQueue.length;
  playFullCurrent();
}
document.getElementById("full-next").addEventListener("click", () => fullNext());
document.getElementById("full-prev").addEventListener("click", () => {
  if (!fullQueue.length) return;
  fullIndex = (fullIndex - 1 + fullQueue.length) % fullQueue.length;
  playFullCurrent();
});
document.getElementById("full-close").addEventListener("click", () => {
  if (ytPlayer && ytPlayer.stopVideo) { try { ytPlayer.stopVideo(); } catch {} }
  document.getElementById("full-player").hidden = true;
});

/* Odtwarzacz */
function playQueue(tracks, index) {
  queue = tracks.filter((t) => t.preview);
  const track = tracks[index];
  queueIndex = queue.findIndex((t) => t.id === track.id);
  if (queueIndex < 0) { toast("Brak podglądu tego utworu"); return; }
  playCurrent();
}
function playCurrent() {
  const track = queue[queueIndex];
  if (!track) return;
  audio.src = track.preview;
  audio.play().catch(() => toast("Nie udało się odtworzyć podglądu"));
  document.getElementById("player").hidden = false;
  document.getElementById("player-art").src = track.artwork;
  document.getElementById("player-title").textContent = track.title;
  document.getElementById("player-artist").textContent = track.artist;
  document.getElementById("btn-play").textContent = "⏸";
  if (!track.local) {
    store.recent = [track, ...store.recent.filter((t) => t.id !== track.id)].slice(0, 30);
    saveStore();
  }
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title, artist: track.artist, album: track.album,
      artwork: track.artwork ? [{ src: track.artwork, sizes: "300x300" }] : [],
    });
  }
}
function nextTrack(auto = false) {
  if (!queue.length) return;
  if (auto && repeat) { audio.currentTime = 0; audio.play(); return; }
  queueIndex = shuffle
    ? Math.floor(Math.random() * queue.length)
    : (queueIndex + 1) % queue.length;
  playCurrent();
}
audio.addEventListener("ended", () => nextTrack(true));
audio.addEventListener("timeupdate", () => {
  const bar = document.getElementById("progress-bar");
  if (audio.duration) bar.style.width = (audio.currentTime / audio.duration * 100) + "%";
});
document.getElementById("btn-play").addEventListener("click", () => {
  if (audio.paused) { audio.play(); document.getElementById("btn-play").textContent = "⏸"; }
  else { audio.pause(); document.getElementById("btn-play").textContent = "▶"; }
});
document.getElementById("btn-next").addEventListener("click", () => nextTrack());
document.getElementById("btn-prev").addEventListener("click", () => {
  if (!queue.length) return;
  queueIndex = (queueIndex - 1 + queue.length) % queue.length;
  playCurrent();
});
document.getElementById("btn-shuffle").addEventListener("click", (e) => {
  shuffle = !shuffle; e.currentTarget.classList.toggle("on", shuffle);
  toast(shuffle ? "Losowanie włączone" : "Losowanie wyłączone");
});
document.getElementById("btn-repeat").addEventListener("click", (e) => {
  repeat = !repeat; e.currentTarget.classList.toggle("on", repeat);
  toast(repeat ? "Powtarzanie włączone" : "Powtarzanie wyłączone");
});


/* Publiczne pełne utwory (Openverse: Jamendo, Wikimedia Commons i inne
   źródła na licencjach Creative Commons) oraz radio na żywo.
   Grają natywnym odtwarzaczem audio w aplikacji, od początku do końca,
   z kolejką i sterowaniem z ekranu blokady. */
const RADIO_STATIONS = [
  { name: "RMF FM", url: "https://rs101-krk.rmfstream.pl/rmf_fm" },
  { name: "Radio ZET", url: "https://r.dcs.redcdn.pl/sc/o2/Eurozet/live/audio.livx?audio=5" },
  { name: "ESKA Gorąca 20", url: "https://waw.ic.smcdn.pl/6130-1.mp3" },
  { name: "ESKA Do Pracy", url: "https://waw.ic.smcdn.pl/6140-1.mp3" },
  { name: "Radio Plus", url: "https://pl02.cdn.eurozet.pl/plu-waw.mp3?redirected=02" },
  { name: "ESKA2 Trójmiasto", url: "https://ic2.smcdn.pl/1170-1.mp3" },
];
const PUBLIC_GENRES = [
  { label: "🇵🇱 Polska muzyka", queries: ["polska muzyka", "polska piosenka", "polish music"] },
  { label: "🇵🇱 Polski hip-hop", queries: ["polish hip hop", "polski rap", "polska rap"] },
  { label: "🇵🇱 Polski pop", queries: ["polish pop", "polski pop", "polska pop"] },
  { label: "🇵🇱 Polski rock", queries: ["polish rock", "polski rock", "polska rock"] },
  { label: "Pop", queries: ["pop"] },
  { label: "Hip hop", queries: ["hip hop"] },
  { label: "Electronic", queries: ["electronic"] },
  { label: "Chill", queries: ["chill"] },
];
let publicTracks = [];

async function fetchPublicTracks(queries) {
  const list = Array.isArray(queries) ? queries : [queries];
  const seen = new Set();
  const merged = [];
  for (const query of list) {
    try {
      const url = "https://api.openverse.org/v1/audio/?" + new URLSearchParams({
        q: query, category: "music", page_size: "20", filter_dead: "true",
      });
      const res = await fetch(url);
      if (!res.ok) continue;
      const data = await res.json();
      for (const r of data.results || []) {
        if (r.url && r.duration > 60000 && !seen.has(r.id)) { seen.add(r.id); merged.push(r); }
      }
    } catch {}
  }
  const polishScore = (r) => (/[ąćęłńóśźż]/i.test((r.title || "") + " " + (r.creator || "")) ? 2 : 0)
    + (/polsk|polska|polish/i.test((r.title || "") + " " + (r.creator || "")) ? 1 : 0);
  merged.sort((a, b) => polishScore(b) - polishScore(a));
  return merged
    .map((r) => ({
      id: "ov-" + r.id,
      title: r.title || "Bez tytułu",
      artist: r.creator || "Nieznany wykonawca",
      album: "Pełny utwór · licencja " + String(r.license || "CC").toUpperCase(),
      artwork: "",
      preview: r.url,
      publicTrack: true,
    }));
}
function publicTrackRow(track, index) {
  return `<div class="track" data-public-play="${index}" role="button" tabindex="0">
    <div class="playlist-cover">▶</div>
    <div class="meta">
      <div class="title">${esc(track.title)}</div>
      <div class="artist">${esc(track.artist)} · ${esc(track.album)}</div>
    </div>
  </div>`;
}
function bindPublicRows() {
  appEl.querySelectorAll("[data-public-play]").forEach((el) => {
    el.addEventListener("click", () => playQueue(publicTracks, Number(el.dataset.publicPlay)));
  });
}
async function loadPublicTracks(queries) {
  const box = document.getElementById("public-tracks");
  if (!box) return;
  box.innerHTML = `<p class="empty">Ładowanie pełnych utworów…</p>`;
  try {
    publicTracks = await fetchPublicTracks(queries);
    box.innerHTML = publicTracks.length
      ? publicTracks.map(publicTrackRow).join("")
      : `<p class="empty">Brak pełnych utworów dla tej kategorii.</p>`;
    bindPublicRows();
  } catch {
    box.innerHTML = `<p class="empty">Nie udało się wczytać publicznych utworów. Sprawdź połączenie.</p>`;
  }
}
function playRadio(station) {
  playQueue([{
    id: "radio-" + station.name,
    title: station.name,
    artist: "Radio na żywo",
    album: "Pełne piosenki przez cały dzień",
    artwork: "",
    preview: station.url,
    publicTrack: true,
  }], 0);
}

/* Widoki */
async function viewHome() {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Dzień dobry" : hour < 18 ? "Cześć" : "Dobry wieczór";
  appEl.innerHTML = `
    <h1>${greeting}</h1>
    <p class="greeting">Artyści, wyszukiwarka i Twoja własna biblioteka.</p>
    <div class="chips">${POPULAR_ARTISTS.map((a) => `<button class="chip" data-artist-name="${esc(a)}">${esc(a)}</button>`).join("")}</div>
    <h2>Radio na żywo — pełne piosenki</h2>
    <div class="chips">${RADIO_STATIONS.map((r, i) => `<button class="chip" data-radio="${i}">📻 ${esc(r.name)}</button>`).join("")}</div>
    <h2>Polscy artyści — pełne utwory</h2>
    <p class="greeting">Niezależni polscy artyści z publicznego źródła (Openverse, licencje Creative Commons). Grają w aplikacji od początku do końca, jeden po drugim.</p>
    <div class="chips">${PUBLIC_GENRES.map((g, i) => `<button class="chip" data-genre="${i}">${esc(g.label)}</button>`).join("")}</div>
    <div id="public-tracks"><p class="empty">Ładowanie pełnych utworów…</p></div>
    <h2>Popularne utwory</h2>
    <div id="home-tracks"><p class="empty">Ładowanie…</p></div>`;
  appEl.querySelectorAll("[data-artist-name]").forEach((el) =>
    el.addEventListener("click", () => openArtistByName(el.dataset.artistName)));
  appEl.querySelectorAll("[data-radio]").forEach((el) =>
    el.addEventListener("click", () => playRadio(RADIO_STATIONS[Number(el.dataset.radio)])));
  appEl.querySelectorAll("[data-genre]").forEach((el) =>
    el.addEventListener("click", () => loadPublicTracks(PUBLIC_GENRES[Number(el.dataset.genre)].queries)));
  loadPublicTracks(PUBLIC_GENRES[0].queries);
  try {
    const results = await searchTracks("sanah Dawid Podsiadło Taco Hemingway", 25);
    const tracks = results.map(normalizeTrack).filter((t) => t.preview);
    const box = document.getElementById("home-tracks");
    if (!box) return;
    box.innerHTML = tracks.map(trackRow).join("") || `<p class="empty">Brak utworów.</p>`;
    bindTrackRows(tracks);
  } catch {
    const box = document.getElementById("home-tracks");
    if (box) box.innerHTML = `<p class="empty">Nie udało się wczytać utworów. Sprawdź połączenie i odśwież.</p>`;
  }
}

function viewSearch() {
  appEl.innerHTML = `
    <h1>Szukaj</h1>
    <p class="greeting">Wpisz wykonawcę albo tytuł utworu.</p>
    <input id="search-input" class="search-box" type="search" placeholder="Czego chcesz posłuchać?" autocomplete="off">
    <div id="search-results"></div>`;
  const input = document.getElementById("search-input");
  input.focus();
  let timer;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => runSearch(input.value.trim()), 350);
  });
}
async function runSearch(term) {
  const box = document.getElementById("search-results");
  if (!box) return;
  if (!term) { box.innerHTML = ""; return; }
  box.innerHTML = `<p class="empty">Szukanie…</p>`;
  try {
    const [artists, songs] = await Promise.all([searchArtists(term), searchTracks(term)]);
    const tracks = songs.map(normalizeTrack).filter((t) => t.preview);
    box.innerHTML = `
      ${artists.length ? `<h2>Artyści</h2><div class="grid">${artists.map((a) => `
        <button class="card" data-artist-id="${a.artistId}" data-artist-label="${esc(a.artistName)}">
          <div class="name">${esc(a.artistName)}</div>
          <div class="sub">${esc(a.primaryGenreName || "Artysta")}</div>
        </button>`).join("")}</div>` : ""}
      <h2>Utwory</h2>
      ${tracks.length ? tracks.map(trackRow).join("") : `<p class="empty">Nie znaleziono utworów.</p>`}`;
    box.querySelectorAll("[data-artist-id]").forEach((el) =>
      el.addEventListener("click", () => openArtist(Number(el.dataset.artistId), el.dataset.artistLabel)));
    bindTrackRows(tracks);
  } catch {
    box.innerHTML = `<p class="empty">Błąd wyszukiwania. Spróbuj ponownie.</p>`;
  }
}

async function openArtistByName(name) {
  const artists = await searchArtists(name, 1).catch(() => []);
  if (artists[0]) openArtist(artists[0].artistId, artists[0].artistName);
  else toast("Nie znaleziono artysty");
}

async function openArtist(artistId, artistName) {
  currentView = "artist";
  setActiveTab(null);
  appEl.innerHTML = `<button class="back-btn" id="back">← Wróć</button><p class="empty">Ładowanie artysty…</p>`;
  document.getElementById("back").addEventListener("click", () => render("search"));
  try {
    const [songs, albums] = await Promise.all([
      lookupArtist(artistId, "song", 200),
      lookupArtist(artistId, "album", 200),
    ]);
    const tracks = songs.filter((r) => r.wrapperType === "track").map(normalizeTrack).filter((t) => t.preview);
    const releases = albums.filter((r) => r.wrapperType === "collection");
    const art = tracks[0]?.artwork || "";
    appEl.innerHTML = `
      <button class="back-btn" id="back">← Wróć</button>
      <div class="artist-head">
        ${art ? `<img src="${esc(art)}" alt="">` : ""}
        <div>
          <h1>${esc(artistName)}</h1>
          <p class="muted">${tracks.length} utworów · ${releases.length} wydań</p>
          <button class="btn ${isFollowed(artistId) ? "secondary" : ""}" id="follow">
            ${isFollowed(artistId) ? "Obserwujesz" : "Obserwuj"}
          </button>
        </div>
      </div>
      <h2>Popularne utwory</h2>
      <div id="artist-tracks">${tracks.slice(0, 40).map(trackRow).join("") || `<p class="empty">Brak utworów.</p>`}</div>
      ${tracks.length > 40 ? `<button class="btn secondary" id="more">Pokaż więcej utworów (${tracks.length - 40})</button>` : ""}
      <h2>Dyskografia</h2>
      <div class="grid">${releases.map((r) => `
        <button class="card" data-album-id="${r.collectionId}" data-album-name="${esc(r.collectionName)}" data-artist-id="${artistId}" data-artist-name="${esc(artistName)}">
          <img src="${esc((r.artworkUrl100 || "").replace("100x100", "300x300"))}" alt="" loading="lazy">
          <div class="name">${esc(r.collectionName)}</div>
          <div class="sub">${esc((r.releaseDate || "").slice(0, 4))} · ${r.trackCount || ""} utworów</div>
        </button>`).join("")}</div>`;
    document.getElementById("back").addEventListener("click", () => render("search"));
    document.getElementById("follow").addEventListener("click", () => {
      if (isFollowed(artistId)) store.followed = store.followed.filter((a) => a.id !== artistId);
      else store.followed.unshift({ id: artistId, name: artistName, artwork: art });
      saveStore();
      openArtist(artistId, artistName);
    });
    appEl.querySelectorAll("[data-album-id]").forEach((el) =>
      el.addEventListener("click", () => openAlbum(Number(el.dataset.albumId), el.dataset.albumName, Number(el.dataset.artistId), el.dataset.artistName)));
    bindTrackRows(tracks.slice(0, 40));
    const more = document.getElementById("more");
    if (more) more.addEventListener("click", () => {
      document.getElementById("artist-tracks").innerHTML = tracks.map(trackRow).join("");
      bindTrackRows(tracks);
      more.remove();
    });
  } catch {
    appEl.innerHTML = `<button class="back-btn" onclick="location.reload()">← Odśwież</button>
      <p class="empty">Nie udało się wczytać artysty.</p>`;
  }
}

async function openAlbum(collectionId, collectionName, artistId, artistName) {
  currentView = "album";
  setActiveTab(null);
  appEl.innerHTML = `<button class="back-btn" id="back">← Wróć do artysty</button><p class="empty">Ładowanie albumu…</p>`;
  document.getElementById("back").addEventListener("click", () => openArtist(artistId, artistName));
  try {
    const results = await lookupArtist(collectionId, "song", 200);
    const tracks = results.filter((r) => r.wrapperType === "track").map(normalizeTrack).filter((t) => t.preview);
    const art = tracks[0]?.artwork || "";
    appEl.innerHTML = `
      <button class="back-btn" id="back">← Wróć do artysty</button>
      <div class="artist-head">
        ${art ? `<img src="${esc(art)}" alt="">` : ""}
        <div>
          <h1>${esc(collectionName)}</h1>
          <p class="muted">${esc(artistName)} · ${tracks.length} utworów</p>
          ${tracks.length ? `<button class="btn" id="play-album">▶ Odtwórz album</button>` : ""}
        </div>
      </div>
      <div>${tracks.map(trackRow).join("") || `<p class="empty">Brak utworów w tym wydaniu.</p>`}</div>`;
    document.getElementById("back").addEventListener("click", () => openArtist(artistId, artistName));
    const playBtn = document.getElementById("play-album");
    if (playBtn) playBtn.addEventListener("click", () => playQueue(tracks, 0));
    bindTrackRows(tracks);
  } catch {
    appEl.innerHTML = `<button class="back-btn" id="back">← Wróć do artysty</button><p class="empty">Nie udało się wczytać albumu.</p>`;
    document.getElementById("back").addEventListener("click", () => openArtist(artistId, artistName));
  }
}

function viewLibrary() {
  const playlistRows = store.playlists.map((p) => `
    <div class="playlist-row" data-playlist="${p.id}">
      <div class="playlist-cover">♪</div>
      <div class="meta"><div class="title"><strong>${esc(p.name)}</strong></div>
      <div class="artist muted">${p.tracks.length} utworów</div></div>
    </div>`).join("");
  appEl.innerHTML = `
    <h1>Twoja biblioteka</h1>
    <p class="greeting">Polubione, playlisty i obserwowani artyści — zapisane na tym urządzeniu.</p>
    <button class="btn" id="new-playlist">＋ Nowa playlista</button>
    <h2>Moje pliki MP3 — pełne wersje</h2>
    <p class="greeting">Dodaj własne pliki audio z telefonu. Zapisują się na tym urządzeniu i grają w całości, nie jako urywki.</p>
    <label class="btn secondary" for="local-files-input" style="display:inline-block;cursor:pointer">＋ Dodaj pliki MP3</label>
    <input id="local-files-input" type="file" accept="audio/*,.mp3,.m4a,.aac,.ogg,.wav,.flac" multiple hidden>
    <div id="local-files">${localTracks.length ? localTracks.map(localTrackRow).join("") : `<p class="empty">Nie masz jeszcze własnych plików.</p>`}</div>
    <h2>Playlisty</h2>
    ${playlistRows || `<p class="empty">Nie masz jeszcze playlist.</p>`}
    <h2>Polubione utwory</h2>
    <div id="liked">${store.liked.length ? store.liked.map(trackRow).join("") : `<p class="empty">Kliknij ♥ przy utworze, żeby go tu dodać.</p>`}</div>
    <h2>Obserwowani artyści</h2>
    ${store.followed.length ? `<div class="chips">${store.followed.map((a) =>
      `<button class="chip" data-followed="${a.id}" data-name="${esc(a.name)}">${esc(a.name)}</button>`).join("")}</div>`
      : `<p class="empty">Nikogo jeszcze nie obserwujesz.</p>`}
    <h2>Ostatnio odtwarzane</h2>
    <div id="recent">${store.recent.length ? store.recent.map(trackRow).join("") : `<p class="empty">Jeszcze nic tu nie ma.</p>`}</div>
    <div class="footer">
      <span>Wersja aplikacji ${APP_VERSION}</span>
      <button class="btn secondary" id="check-updates">Sprawdź aktualizacje</button>
    </div>`;
  document.getElementById("new-playlist").addEventListener("click", () => {
    const name = prompt("Nazwa playlisty:");
    if (!name) return;
    store.playlists.push({ id: Date.now(), name, tracks: [] });
    saveStore();
    render("library", true);
  });
  appEl.querySelectorAll("[data-playlist]").forEach((el) =>
    el.addEventListener("click", () => openPlaylist(Number(el.dataset.playlist))));
  appEl.querySelectorAll("[data-followed]").forEach((el) =>
    el.addEventListener("click", () => openArtist(Number(el.dataset.followed), el.dataset.name)));
  document.getElementById("check-updates").addEventListener("click", () => checkForUpdates(true));
  document.getElementById("local-files-input").addEventListener("change", (e) => addLocalFiles(e.target.files));
  bindLocalRows();
  if (!localTracks.length) refreshLocalTracks().then(() => {
    const box = document.getElementById("local-files");
    if (box && localTracks.length) { box.innerHTML = localTracks.map(localTrackRow).join(""); bindLocalRows(); }
  });
  bindTrackRows([...store.liked, ...store.recent]);
}

function openPlaylist(id) {
  const playlist = store.playlists.find((p) => p.id === id);
  if (!playlist) return;
  currentView = "playlist";
  setActiveTab("library");
  appEl.innerHTML = `
    <button class="back-btn" id="back">← Biblioteka</button>
    <h1>${esc(playlist.name)}</h1>
    <p class="greeting">${playlist.tracks.length} utworów</p>
    ${playlist.tracks.length ? `<button class="btn" id="play-all">▶ Odtwórz</button>` : ""}
    <div>${playlist.tracks.map(trackRow).join("") || `<p class="empty">Playlista jest pusta. Dodaj utwory przyciskiem ＋.</p>`}</div>`;
  document.getElementById("back").addEventListener("click", () => render("library"));
  const playAll = document.getElementById("play-all");
  if (playAll) playAll.addEventListener("click", () => playQueue(playlist.tracks, 0));
  bindTrackRows(playlist.tracks);
}

/* Aktualizacje: porównanie wersji z version.json na serwerze. */
async function checkForUpdates(manual = false) {
  try {
    const res = await fetch("https://raw.githubusercontent.com/komputerowy/aplikacja-muzyczna/main/version.json?ts=" + Date.now(), { cache: "no-store" });
    const data = await res.json();
    if (data.version && data.version !== APP_VERSION) {
      const inApp = location.hostname === "appassets.androidplatform.net" || location.protocol === "file:";
      if (inApp) showBanner(`Dostępna jest aktualizacja ${data.version}`, "Pobierz APK", () => window.open("https://github.com/komputerowy/aplikacja-muzyczna/releases/latest", "_blank"));
      else showBanner(`Dostępna jest aktualizacja ${data.version}`, "Odśwież", () => location.reload());
    } else if (manual) {
      toast(`Masz najnowszą wersję (${APP_VERSION})`);
    }
  } catch {
    if (manual) toast("Nie udało się sprawdzić aktualizacji");
  }
}
function showBanner(text, buttonLabel, onClick) {
  const banner = document.getElementById("update-banner");
  banner.innerHTML = `<span>${esc(text)}</span><button id="banner-btn">${esc(buttonLabel)}</button>`;
  banner.hidden = false;
  document.getElementById("banner-btn").addEventListener("click", onClick);
}
function announceUpdateOnce() {
  if (store.lastSeenVersion && store.lastSeenVersion !== APP_VERSION) {
    showBanner(`Aplikacja została zaktualizowana do wersji ${APP_VERSION}`, "Rozumiem", () => {
      document.getElementById("update-banner").hidden = true;
    });
  }
  store.lastSeenVersion = APP_VERSION;
  saveStore();
}

/* Nawigacja */
function setActiveTab(view) {
  document.querySelectorAll(".tab").forEach((t) =>
    t.classList.toggle("active", t.dataset.view === view));
}
function render(view, keepScroll = false) {
  currentView = view;
  setActiveTab(view);
  const y = window.scrollY;
  if (view === "home") viewHome();
  else if (view === "search") viewSearch();
  else if (view === "library") viewLibrary();
  if (keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
}
document.querySelectorAll(".tab").forEach((tab) =>
  tab.addEventListener("click", () => render(tab.dataset.view)));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) checkForUpdates();
});

if ("serviceWorker" in navigator && location.hostname !== "appassets.androidplatform.net") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
announceUpdateOnce();
checkForUpdates();
render("home");
