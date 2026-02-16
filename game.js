import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// =========================
// SUPABASE (PASTE YOURS)
// =========================
const SUPABASE_URL = "https://vnrehfmsganxwonxoscs.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_xmvvOutUGFmCw0G_oH5HaA_SGSmpBYf"; // sb_publishable...

const SUPABASE_ENABLED =
  SUPABASE_URL.startsWith("http") &&
  SUPABASE_ANON_KEY.length > 20 &&
  !SUPABASE_URL.includes("PASTE_") &&
  !SUPABASE_ANON_KEY.includes("PASTE_");

// =========================
// DOM
// =========================
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const hudSub = document.getElementById("hudSub");
const hudChip = document.getElementById("hudChip");

const joyBase = document.getElementById("joyBase");
const joyStick = document.getElementById("joyStick");
const btnOpen = document.getElementById("btnOpen");
const btnQuit = document.getElementById("btnQuit");

const roomPanel = document.getElementById("roomPanel");
const roomTitle = document.getElementById("roomTitle");
const roomBody = document.getElementById("roomBody");
const roomCloseBtn = document.getElementById("roomCloseBtn");
const roomExitBtn = document.getElementById("roomExitBtn");

const modal = document.getElementById("modal");
const modalInner = document.getElementById("modalInner");

const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isTouchDevice = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
const isMobileView = () => matchMedia("(max-width: 900px)").matches || isTouchDevice;

function setHudSub(text) { if (hudSub) hudSub.textContent = text; }
function setHudChip(textOrNull) {
  if (!hudChip) return;
  if (!textOrNull) { hudChip.hidden = true; return; }
  hudChip.hidden = false;
  hudChip.textContent = textOrNull;
}

// =========================
// HELPERS
// =========================
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
function drawRoundedRect(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
function drawSoftShadow(x, y, r, alpha = 0.30) {
  ctx.save();
  const sy = y + r * 0.85;
  const rx = r * 1.25;
  const ry = r * 0.52;
  const g = ctx.createRadialGradient(x, sy, 0, x, sy, rx * 1.35);
  g.addColorStop(0, `rgba(0,0,0,${alpha})`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, sy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function enableCarouselDrag(carousel) {
  let down = false;
  let startX = 0;
  let startScroll = 0;
  let dragged = false;

  carousel.addEventListener("pointerdown", (e) => {
    down = true;
    dragged = false;
    startX = e.clientX;
    startScroll = carousel.scrollLeft;
    carousel.setPointerCapture(e.pointerId);
  });

  carousel.addEventListener("pointermove", (e) => {
    if (!down) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 6) dragged = true;
    carousel.scrollLeft = startScroll - dx;
  });

  const end = () => { down = false; };
  carousel.addEventListener("pointerup", end);
  carousel.addEventListener("pointercancel", end);

  // stop "click open modal" when user was dragging
  carousel.addEventListener("click", (e) => {
    if (dragged) {
      e.preventDefault();
      e.stopPropagation();
      dragged = false;
    }
  }, true);
}
// =========================
// MOBILE CANVAS FIT
// =========================
function applyMobileCanvasFit() {
  const isMobile = isMobileView();
  if (!isMobile) {
    canvas.style.removeProperty("width");
    canvas.style.removeProperty("height");
    return;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const baseW = canvas.width;
  const baseH = canvas.height;
  const aspect = baseW / baseH;

  let cssW = vw;
  let cssH = cssW / aspect;
  if (cssH > vh) { cssH = vh; cssW = cssH * aspect; }

  canvas.style.width = `${Math.floor(cssW)}px`;
  canvas.style.height = `${Math.floor(cssH)}px`;
}
applyMobileCanvasFit();
window.addEventListener("resize", applyMobileCanvasFit);

// =========================
// INPUT (Keyboard)
// =========================
const Keys = new Set();
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  Keys.add(k);
  if (["w", "a", "s", "d"].includes(k)) e.preventDefault();
});
window.addEventListener("keyup", (e) => Keys.delete(e.key.toLowerCase()));

// one-press keys
const justPressed = new Set();
window.addEventListener("keydown", (e) => { if (!e.repeat) justPressed.add(e.key.toLowerCase()); });
function pressedOnce(k) {
  if (!justPressed.has(k)) return false;
  justPressed.delete(k);
  return true;
}

// =========================
// INPUT (Joystick)
// =========================
const touchMove = { x: 0, y: 0, active: false };
let joyCenter = { x: 0, y: 0 };
const JOY_RADIUS = 46;

function updateJoyCenter() {
  const r = joyBase.getBoundingClientRect();
  joyCenter.x = r.left + r.width / 2;
  joyCenter.y = r.top + r.height / 2;
}
function setJoystick(dx, dy) {
  const len = Math.hypot(dx, dy);
  const scale = len > JOY_RADIUS ? (JOY_RADIUS / len) : 1;
  const cx = dx * scale;
  const cy = dy * scale;

  joyStick.style.transform = `translate(${cx}px, ${cy}px)`;
  touchMove.x = cx / JOY_RADIUS;
  touchMove.y = cy / JOY_RADIUS;
  touchMove.active = true;
}
function resetJoystick() {
  joyStick.style.transform = "translate(0px, 0px)";
  joyBase.classList.remove("dragging");
  touchMove.x = 0; touchMove.y = 0; touchMove.active = false;
}

if (joyBase && joyStick) {
  joyBase.addEventListener("pointerdown", (e) => {
    if (!isMobileView()) return;
    joyBase.setPointerCapture(e.pointerId);
    joyBase.classList.add("dragging");
    updateJoyCenter();
    setJoystick(e.clientX - joyCenter.x, e.clientY - joyCenter.y);
  });
  joyBase.addEventListener("pointermove", (e) => {
    if (!touchMove.active) return;
    setJoystick(e.clientX - joyCenter.x, e.clientY - joyCenter.y);
  });
  joyBase.addEventListener("pointerup", resetJoystick);
  joyBase.addEventListener("pointercancel", resetJoystick);
}

// =========================
// MODAL
// =========================
function openCustomModal(title, html) {
  modal.classList.add("show");
  modalInner.innerHTML = `
    <div class="modal-header">
      <div class="modal-title">${title}</div>
      <button class="modal-close" id="closeBtn">Close</button>
    </div>
    <div class="modal-content">${html}</div>
    <div style="opacity:.7;margin-top:10px;font-size:12px;">Tip: press Esc to close</div>
  `;
  modalInner.querySelector("#closeBtn").onclick = closeModal;
}
function closeModal() {
  modal.classList.remove("show");
  modalInner.innerHTML = "";
}
modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

// Esc to close modal / exit room
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (modal.classList.contains("show")) closeModal();
    else if (player.mode === "ROOM") exitRoom();
  }
});

// =========================
// MAP (keep local as map.jpg)
// =========================
const mapImg = new Image();
mapImg.src = "./map.jpg";

const off = document.createElement("canvas");
const offCtx = off.getContext("2d", { willReadFrequently: true });
let mapPixels = null;
let MAP_W = 1920;
let MAP_H = 1080;

function buildPixelBuffer() {
  MAP_W = mapImg.naturalWidth || 1920;
  MAP_H = mapImg.naturalHeight || 1080;
  off.width = MAP_W;
  off.height = MAP_H;
  offCtx.drawImage(mapImg, 0, 0, MAP_W, MAP_H);
  mapPixels = offCtx.getImageData(0, 0, MAP_W, MAP_H).data;
}
function getPixel(x, y) {
  if (!mapPixels) return null;
  const ix = Math.floor(clamp(x, 0, MAP_W - 1));
  const iy = Math.floor(clamp(y, 0, MAP_H - 1));
  const i = (iy * MAP_W + ix) * 4;
  return [mapPixels[i], mapPixels[i + 1], mapPixels[i + 2], mapPixels[i + 3]];
}

// Grey hall test
function isHallPixelBasic(x, y) {
  const p = getPixel(x, y);
  if (!p) return true;
  const [r, g, b] = p;
  const rg = Math.abs(r - g);
  const gb = Math.abs(g - b);
  const greyish = rg < 18 && gb < 18;
  const bright = (r + g + b) / 3;
  return greyish && bright > 140 && bright < 235;
}

// allow hall + dark text + arrows
function isHallWalkable(x, y) {
  const p = getPixel(x, y);
  if (!p) return true;

  if (isHallPixelBasic(x, y)) return true;

  const [r, g, b] = p;
  const bright = (r + g + b) / 3;
  const rg = Math.abs(r - g);
  const gb = Math.abs(g - b);
  const greyish = rg < 22 && gb < 22;

  // dark printed text on hall
  if (greyish && bright < 90) return true;

  // colored arrow: allow if nearby is hall
  if (bright < 175) {
    const offs = [[3, 0], [-3, 0], [0, 3], [0, -3], [5, 0], [-5, 0], [0, 5], [0, -5]];
    let hallHits = 0;
    for (const [dx, dy] of offs) if (isHallPixelBasic(x + dx, y + dy)) hallHits++;
    if (hallHits >= 3) return true;
  }

  return false;
}

function hallCircleOK(cx, cy, radius) {
  const pts = [
    [0, 0],
    [radius, 0], [-radius, 0], [0, radius], [0, -radius],
    [radius * 0.7, radius * 0.7],
    [radius * 0.7, -radius * 0.7],
    [-radius * 0.7, radius * 0.7],
    [-radius * 0.7, -radius * 0.7],
  ];
  for (const [dx, dy] of pts) {
    if (!isHallWalkable(cx + dx, cy + dy)) return false;
  }
  return true;
}

function findNearestHallSpot(x, y, r) {
  if (hallCircleOK(x, y, r)) return { x, y };
  const maxRad = 80;
  for (let rad = 2; rad <= maxRad; rad += 2) {
    for (let a = 0; a < 360; a += 20) {
      const ang = (a * Math.PI) / 180;
      const nx = x + Math.cos(ang) * rad;
      const ny = y + Math.sin(ang) * rad;
      if (hallCircleOK(nx, ny, r)) return { x: nx, y: ny };
    }
  }
  return { x, y };
}

// =========================
// ROOMS
// =========================
const ROOMS = [
  {
    id: "toilet", name: "Toilet",
    rect: { x: 476, y: 235, w: 114, h: 133 },
    door: { x: 455, y: 252, w: 36, h: 50 },
    spawn: { x: 535, y: 295 },
    exit: { x: 455, y: 295 },
    type: "empty"
  },
  {
    id: "cafe", name: "Jarome Cafe",
    rect: { x: 534, y: 369, w: 56, h: 96 },
    door: { x: 540, y: 452, w: 60, h: 34 },
    spawn: { x: 562, y: 410 },
    exit: { x: 562, y: 470 },
    type: "menu"
  },
  {
    id: "classroom", name: "AJ Mike's Classroom",
    rect: { x: 592, y: 235, w: 235, h: 230 },
    door: { x: 610, y: 452, w: 95, h: 34 },
    spawn: { x: 710, y: 350 },
    exit: { x: 660, y: 470 },
    type: "quest"
  },
  {
    id: "inter", name: "Inter Center",
    rect: { x: 710, y: 235, w: 531, h: 134 },
    door: { x: 920, y: 350, w: 120, h: 36 },
    spawn: { x: 980, y: 300 },
    exit: { x: 980, y: 385 },
    type: "link"
  },
  {
    id: "museum", name: "Museum",
    rect: { x: 1242, y: 235, w: 198, h: 350 },
    door: { x: 1218, y: 490, w: 40, h: 90 },
    spawn: { x: 1340, y: 410 },
    exit: { x: 1218, y: 535 },
    type: "museum"
  },
  {
    id: "library", name: "Library",
    rect: { x: 692, y: 710, w: 549, h: 173 },
    door: { x: 860, y: 685, w: 240, h: 40 },
    spawn: { x: 980, y: 795 },
    exit: { x: 980, y: 685 },
    type: "quest"
  },
];

function roomById(id) { return ROOMS.find(r => r.id === id) || null; }

// =========================
// INTERNET CONTENT (NO LOCAL)
// =========================
// Tip: you can paste ANY https image URL here.
// Make sure it ends with jpg/png/webp etc.
const QUEST_PHOTOS = [
  { label: "Quest Photo 1", src: "https://images.unsplash.com/photo-1518791841217-8f162f1e1131?auto=format&fit=crop&w=1200&q=80" },
  { label: "Quest Photo 2", src: "https://images.unsplash.com/photo-1519052537078-e6302a4968d4?auto=format&fit=crop&w=1200&q=80" },
  { label: "Quest Photo 3", src: "https://images.unsplash.com/photo-1543852786-1cf6624b9987?auto=format&fit=crop&w=1200&q=80" },
  { label: "Quest Photo 4", src: "https://images.unsplash.com/photo-1548247416-ec66f4900b2e?auto=format&fit=crop&w=1200&q=80" },
];

const QUEST_VIDEOS = [
  { label: "Quest Video 1", src: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" },
  { label: "Quest Video 2", src: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" },
];

// thumbnails for video tiles
const VIDEO_THUMB = "https://images.unsplash.com/photo-1526481280695-3c687fd5432c?auto=format&fit=crop&w=1200&q=80";

const CAFE_MENU = [
  { item: "Americano", price: "฿60" },
  { item: "Latte", price: "฿75" },
  { item: "Matcha", price: "฿85" },
  { item: "Croissant", price: "฿55" },
];

const MUSEUM_PHOTOS = [
  { label: "Museum Photo 1", src: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80" },
  { label: "Museum Photo 2", src: "https://images.unsplash.com/photo-1452626038306-9aae5e071dd3?auto=format&fit=crop&w=1200&q=80" },
  { label: "Museum Photo 3", src: "https://images.unsplash.com/photo-1496307653780-42ee777d4833?auto=format&fit=crop&w=1200&q=80" },
];

const MUSEUM_VIDEOS = [
  { label: "Museum Video 1", src: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" },
  { label: "Museum Video 2", src: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" },
];

// =========================
// ROOM PANEL
// =========================
roomCloseBtn?.addEventListener("click", () => hideRoomPanel());
roomExitBtn?.addEventListener("click", () => { if (player.mode === "ROOM") exitRoom(); });

function showRoomPanel(roomId) {
  const room = roomById(roomId);
  if (!room) return;

  roomTitle.textContent = room.name;

  if (room.type === "empty") {
    roomBody.innerHTML = `
      <div class="room-card">
        <h3>Nothing inside</h3>
        <p>This room is just for exploration. ✅</p>
      </div>
    `;
  }


  if (room.type === "menu") {
    const rows = CAFE_MENU.map(m => `
      <div style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08)">
        <div style="font-weight:950">${m.item}</div>
        <div style="opacity:.9">${m.price}</div>
      </div>
    `).join("");
    roomBody.innerHTML = `
      <div class="room-card">
        <h3>Cafe Menu</h3>
        <p>Replace with your real menu later.</p>
        <div style="margin-top:10px">${rows}</div>
      </div>
    `;
  }

  if (room.type === "quest") {
    roomBody.innerHTML = `
      <div class="room-card">
        <h3>Quest Photos</h3>
        <p>Swipe left/right, or open the album.</p>
        <div id="questPhotos" class="carousel"></div>
        <div class="room-action">
          <button class="btn btn-primary" id="btnQuestPhotos">Open Album</button>
        </div>
      </div>

      <div class="room-card">
        <h3>Quest Videos</h3>
        <p>Swipe left/right, or open the videos.</p>
        <div id="questVideos" class="carousel"></div>
        <div class="room-action">
          <button class="btn btn-secondary" id="btnQuestVideos">Open Videos</button>
        </div>
      </div>
    `;

    const pWrap = roomBody.querySelector("#questPhotos");
    pWrap.innerHTML = QUEST_PHOTOS.map(p => `
      <div class="tile" data-type="img" data-src="${p.src}" data-label="${p.label}">
        <img src="${p.src}" alt="${p.label}" loading="lazy" />
        <div class="tile-meta">🖼 ${p.label}</div>
      </div>
    `).join("");

    const vWrap = roomBody.querySelector("#questVideos");
    vWrap.innerHTML = QUEST_VIDEOS.map(v => `
      <div class="tile video" data-type="vid" data-src="${v.src}" data-label="${v.label}">
        <img src="${VIDEO_THUMB}" alt="${v.label}" loading="lazy" />
        <div class="tile-meta">▶ ${v.label}</div>
      </div>
    `).join("");

    roomBody.querySelector("#btnQuestPhotos")?.addEventListener("click", () =>
      openGalleryModal(`${room.name} • Photos`, QUEST_PHOTOS)
    );
    roomBody.querySelector("#btnQuestVideos")?.addEventListener("click", () =>
      openVideoGalleryModal(`${room.name} • Videos`, QUEST_VIDEOS)
    );

    roomBody.querySelectorAll(".tile").forEach(el => {
      el.addEventListener("click", () => {
        const type = el.getAttribute("data-type");
        const src = el.getAttribute("data-src");
        const label = el.getAttribute("data-label");
        if (type === "img") openImageModal(label, src);
        else openVideoModal(label, src);
      });
    });
  }

  if (room.type === "link") {
    roomBody.innerHTML = `
      <div class="room-card">
        <h3>Bangkok University Link</h3>
        <p>Click to open Bangkok University homepage.</p>
        <div class="room-action">
          <a class="btn btn-link" href="https://www.bu.ac.th/" target="_blank" rel="noopener">Open Website</a>
        </div>
      </div>
    `;
  }

  if (room.type === "museum") {
    roomBody.innerHTML = `
      <div class="room-card">
        <h3>Photo Sessions</h3>
        <p>Swipe left/right to browse.</p>
        <div id="museumPhotos" class="carousel"></div>
      </div>

      <div class="room-card">
        <h3>Video Sessions</h3>
        <p>Swipe left/right to browse.</p>
        <div id="museumVideos" class="carousel"></div>
      </div>
    `;

    const pWrap = roomBody.querySelector("#museumPhotos");
    pWrap.innerHTML = MUSEUM_PHOTOS.map(p => `
      <div class="tile" data-type="img" data-src="${p.src}" data-label="${p.label}">
        <img src="${p.src}" alt="${p.label}" loading="lazy" />
        <div class="tile-meta">🖼 ${p.label}</div>
      </div>
    `).join("");

    const vWrap = roomBody.querySelector("#museumVideos");
    vWrap.innerHTML = MUSEUM_VIDEOS.map(v => `
      <div class="tile video" data-type="vid" data-src="${v.src}" data-label="${v.label}">
        <img src="${VIDEO_THUMB}" alt="${v.label}" loading="lazy" />
        <div class="tile-meta">▶ ${v.label}</div>
      </div>
    `).join("");

    roomBody.querySelectorAll(".tile").forEach(el => {
      el.addEventListener("click", () => {
        const type = el.getAttribute("data-type");
        const src = el.getAttribute("data-src");
        const label = el.getAttribute("data-label");
        if (type === "img") openImageModal(label, src);
        else openVideoModal(label, src);
      });
    });
  }

  roomPanel.hidden = false;
}

function hideRoomPanel() {
  roomPanel.hidden = true;
}

function openImageModal(title, src) {
  openCustomModal(title, `
    <div style="display:flex;justify-content:center">
      <img src="${src}" alt="${title}" style="max-width:100%;max-height:70vh;border-radius:12px" />
    </div>
  `);
}

function openVideoModal(title, src) {
  openCustomModal(title, `
    <div style="display:flex;justify-content:center">
      <video src="${src}" controls autoplay playsinline style="max-width:100%;max-height:70vh;border-radius:12px"></video>
    </div>
  `);
}

function openGalleryModal(title, items) {
  const tiles = items.map(p => `
    <div class="tile" data-src="${p.src}" data-label="${p.label}">
      <img src="${p.src}" alt="${p.label}" loading="lazy" />
      <div class="tile-meta">🖼 ${p.label}</div>
    </div>
  `).join("");

  openCustomModal(title, `
    <div style="opacity:.9;margin-bottom:8px">Swipe left/right to browse.</div>
    <div class="carousel">${tiles}</div>
  `);

  modalInner.querySelectorAll(".tile").forEach(el => {
    el.addEventListener("click", () =>
      openImageModal(el.getAttribute("data-label"), el.getAttribute("data-src"))
    );
  });
}

function openVideoGalleryModal(title, items) {
  const tiles = items.map(v => `
    <div class="tile video" data-src="${v.src}" data-label="${v.label}">
      <img src="${VIDEO_THUMB}" alt="${v.label}" loading="lazy" />
      <div class="tile-meta">▶ ${v.label}</div>
    </div>
  `).join("");

  openCustomModal(title, `
    <div style="opacity:.9;margin-bottom:8px">Swipe left/right to browse.</div>
    <div class="carousel">${tiles}</div>
  `);

  modalInner.querySelectorAll(".tile").forEach(el => {
    el.addEventListener("click", () =>
      openVideoModal(el.getAttribute("data-label"), el.getAttribute("data-src"))
    );
  });
}

// =========================
// PLAYER + CAMERA
// =========================
const player = {
  id: crypto.randomUUID(),
  name: `Guest-${Math.floor(Math.random() * 9000 + 1000)}`,
  x: 460, y: 300,
  r: 16,
  speed: 250,
  mode: "HALL",
  roomId: null
};
const camera = { x: 0, y: 0 };

function getMobileZoomToFill() {
  const cssW = window.innerWidth;
  const cssH = window.innerHeight;
  const baseW = canvas.width;
  const baseH = canvas.height;
  return Math.max(cssW / baseW, cssH / baseH);
}

function drawLabelPill(text, cx, cy) {
  ctx.save();
  ctx.font = "900 13px system-ui, Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const padX = 10;
  const w = ctx.measureText(text).width + padX * 2;
  const h = 24;

  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = 1;

  drawRoundedRect(cx - w / 2, cy - h / 2, w, h, 999);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#111";
  ctx.fillText(text, cx, cy);
  ctx.restore();
}

// =========================
// ENTER / EXIT
// =========================
function enterRoom(roomId) {
  const room = roomById(roomId);
  if (!room) return;

  player.mode = "ROOM";
  player.roomId = roomId;
  player.x = room.spawn.x;
  player.y = room.spawn.y;

  showRoomPanel(roomId);
  syncMobileButtons(null);
  networkSendImmediate();
}

function exitRoom() {
  const room = roomById(player.roomId);

  player.mode = "HALL";
  player.roomId = null;

  if (room) {
    const p = findNearestHallSpot(room.exit.x, room.exit.y, player.r);
    player.x = p.x;
    player.y = p.y;
  }

  hideRoomPanel();
  networkSendImmediate();
}

function findNearbyDoor() {
  if (player.mode !== "HALL") return null;
  const zone = { x: player.x - 26, y: player.y - 26, w: 52, h: 52 };
  for (const room of ROOMS) if (rectsOverlap(zone, room.door)) return room;
  return null;
}

// =========================
// MOVEMENT
// =========================
function tryMove(dx, dy) {
  const nx = player.x + dx;
  const ny = player.y + dy;

  if (player.mode === "ROOM") {
    const room = roomById(player.roomId);
    if (!room) return;
    const r = player.r;
    player.x = clamp(nx, room.rect.x + r, room.rect.x + room.rect.w - r);
    player.y = clamp(ny, room.rect.y + r, room.rect.y + room.rect.h - r);
    return;
  }

  const r = player.r;
  const cx = clamp(nx, r, MAP_W - r);
  const cy = clamp(ny, r, MAP_H - r);
  if (!hallCircleOK(cx, cy, r)) return;
  player.x = cx;
  player.y = cy;
}

// =========================
// MOBILE BUTTON SYNC (IMPORTANT FIX)
// =========================
function syncMobileButtons(nearDoor) {
  if (!btnOpen || !btnQuit) return;
  if (!isMobileView()) return;

  const mobileUI = document.getElementById("mobile-ui");
  if (mobileUI) mobileUI.classList.toggle("room-mode", player.mode === "ROOM");

  if (player.mode === "HALL") {
    btnQuit.style.display = "none";
    btnOpen.disabled = !nearDoor;
  } else {
    btnOpen.disabled = true;
    btnQuit.style.display = "block";
    resetJoystick(); // stop joystick from stealing touch
  }
}

btnOpen?.addEventListener("click", () => {
  if (!isMobileView()) return;
  if (player.mode !== "HALL") return;
  const room = findNearbyDoor();
  if (room) enterRoom(room.id);
});
btnQuit?.addEventListener("click", () => {
  if (!isMobileView()) return;
  if (player.mode === "ROOM") exitRoom();
});

// =========================
// MULTIPLAYER (Supabase Presence)
// =========================
const net = {
  enabled: SUPABASE_ENABLED,
  connected: false,
  others: new Map(),
  lastSent: 0,
  sendHz: 12,
  supabase: null,
  channel: null,
};

function connectMultiplayer() {
  if (!net.enabled) return;

  net.supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  net.channel = net.supabase.channel("imiverse:c6", {
    config: { presence: { key: player.id } }
  });

  net.channel.on("presence", { event: "sync" }, () => {
    const state = net.channel.presenceState();
    net.others.clear();
    for (const [id, arr] of Object.entries(state)) {
      if (id === player.id) continue;
      const st = arr?.[arr.length - 1];
      if (st) net.others.set(id, st);
    }
  });

  net.channel.subscribe(async (status) => {
    if (status === "SUBSCRIBED") {
      net.connected = true;
      await net.channel.track({
        id: player.id,
        name: player.name,
        x: player.x,
        y: player.y,
        mode: player.mode,
        roomId: player.roomId,
        ts: Date.now()
      });
    } else if (status === "CLOSED" || status === "CHANNEL_ERROR") {
      net.connected = false;
      net.others.clear();
    }
  });

  window.addEventListener("beforeunload", () => {
    try { net.channel?.untrack(); } catch { }
  });
}

function networkSendImmediate() {
  if (!net.enabled || !net.connected || !net.channel) return;
  net.channel.track({
    id: player.id,
    name: player.name,
    x: player.x,
    y: player.y,
    mode: player.mode,
    roomId: player.roomId,
    ts: Date.now()
  });
}

function networkTick(nowMs) {
  if (!net.enabled || !net.connected || !net.channel) return;
  const interval = 1000 / net.sendHz;
  if (nowMs - net.lastSent < interval) return;
  net.lastSent = nowMs;
  networkSendImmediate();
}

// =========================
// RENDER
// =========================
function drawWorld(timeSec, dt) {
  const mobile = isMobileView();
  const fillScale = getMobileZoomToFill();
  const cameraZoom = mobile ? clamp(fillScale * 1.35, 1.05, 2.25) : 1.0;

  const viewW = canvas.width / cameraZoom;
  const viewH = canvas.height / cameraZoom;

  const tx = clamp(player.x - viewW / 2, 0, MAP_W - viewW);
  const ty = clamp(player.y - viewH / 2, 0, MAP_H - viewH);

  const smooth = mobile ? 0.12 : 0.18;
  const k = prefersReducedMotion ? 1 : (1 - Math.pow(1 - smooth, dt * 60));
  camera.x += (tx - camera.x) * k;
  camera.y += (ty - camera.y) * k;

  ctx.save();
  ctx.scale(cameraZoom, cameraZoom);
  ctx.translate(-camera.x, -camera.y);

  if (mapImg.complete) ctx.drawImage(mapImg, 0, 0, MAP_W, MAP_H);
  else {
    ctx.fillStyle = "#f3f3f3";
    ctx.fillRect(0, 0, MAP_W, MAP_H);
  }

  // Door highlight
  const nearDoor = findNearbyDoor();
  if (nearDoor) {
    ctx.save();
    ctx.fillStyle = "rgba(109, 92, 255, 0.18)";
    ctx.strokeStyle = "rgba(109, 92, 255, 0.60)";
    ctx.lineWidth = 2;
    drawRoundedRect(nearDoor.door.x, nearDoor.door.y, nearDoor.door.w, nearDoor.door.h, 10);
    ctx.fill();
    ctx.stroke();
    drawLabelPill("ENTER", nearDoor.door.x + nearDoor.door.w / 2, nearDoor.door.y - 16);
    ctx.restore();
  }

  // other players
  for (const st of net.others.values()) {
    const bob = prefersReducedMotion ? 0 : Math.sin(timeSec * 5.2 + (st.x + st.y) * 0.002) * 1.5;
    drawSoftShadow(st.x, st.y + bob * 0.25, player.r * 0.95, 0.26);

    ctx.save();
    ctx.shadowColor = "rgba(255,120,190,0.45)";
    ctx.shadowBlur = 18;

    ctx.fillStyle = "rgba(255,120,190,0.95)";
    ctx.beginPath();
    ctx.arc(st.x, st.y + bob * 0.25, player.r * 0.95, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    drawLabelPill(st.name || "Guest", st.x, st.y - player.r - 12);

    if (st.mode === "ROOM" && st.roomId) {
      const r = roomById(st.roomId);
      if (r) drawLabelPill(`in ${r.name}`, st.x, st.y + player.r + 18);
    }
    ctx.restore();
  }

  // YOU
  const bob = prefersReducedMotion ? 0 : Math.sin(timeSec * 6.0) * 2.0;
  drawSoftShadow(player.x, player.y + bob * 0.25, player.r, 0.30);

  const grad = ctx.createRadialGradient(player.x - 6, player.y - 8, 4, player.x, player.y, player.r + 10);
  grad.addColorStop(0, "#6d86ff");
  grad.addColorStop(1, "#2f52ff");

  ctx.save();
  ctx.shadowColor = "rgba(109,92,255,0.55)";
  ctx.shadowBlur = 22;

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(player.x, player.y + bob * 0.25, player.r, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#111";
  ctx.font = "950 15px system-ui, Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText("YOU", player.x, (player.y + bob * 0.25) - player.r - 8);
  ctx.restore();

  ctx.restore();
  syncMobileButtons(nearDoor);
  return nearDoor;
}

// =========================
// MAIN LOOP
// =========================
let last = performance.now();
function loop(now) {
  const dt = (now - last) / 1000;
  last = now;

  let vx = 0, vy = 0;

  if (isMobileView()) {
    vx = touchMove.x;
    vy = touchMove.y;
  } else {
    if (Keys.has("w")) vy -= 1;
    if (Keys.has("s")) vy += 1;
    if (Keys.has("a")) vx -= 1;
    if (Keys.has("d")) vx += 1;

    const len = Math.hypot(vx, vy);
    if (len > 0) { vx /= len; vy /= len; }
  }

  tryMove(vx * player.speed * dt, vy * player.speed * dt);

  const nearDoor = findNearbyDoor();
  if (!isMobileView() && player.mode === "HALL" && pressedOnce("i") && nearDoor) enterRoom(nearDoor.id);

  // HUD text
  if (player.mode === "HALL") {
    setHudSub(isMobileView()
      ? "Move with joystick • Walk to a door to enable OPEN"
      : "Move with WASD • Press I at a door to enter");

    if (nearDoor) setHudChip(isMobileView() ? `Tap OPEN: ${nearDoor.name}` : `Press I: ${nearDoor.name}`);
    else {
      if (net.enabled) setHudChip(net.connected ? `Online: ${net.others.size + 1}` : "Connecting…");
      else setHudChip("Offline");
    }
  } else {
    const room = roomById(player.roomId);
    setHudSub(room ? `Inside: ${room.name}` : "Inside room");
    setHudChip(isMobileView() ? "Tap QUIT to exit" : "Press Esc to exit");
  }

  networkTick(now);
  drawWorld(now / 1000, dt);
  requestAnimationFrame(loop);
}

// =========================
// INIT
// =========================
mapImg.onload = () => {
  buildPixelBuffer();
  connectMultiplayer();

  const mobileUI = document.getElementById("mobile-ui");
  if (mobileUI) {
    mobileUI.style.display = isMobileView() ? "block" : "none";
    window.addEventListener("resize", () => {
      mobileUI.style.display = isMobileView() ? "block" : "none";
      resetJoystick();
    });
  }

  requestAnimationFrame(loop);
};

mapImg.onerror = () => {
  connectMultiplayer();
  requestAnimationFrame(loop);
};