const $ = id => document.getElementById(id);

const DEFAULTS = [
  { name: "YouTube", url: "https://youtube.com", icon: "▶" },
  { name: "Discord", url: "https://discord.com/app", icon: "◉" },
  { name: "GitHub", url: "https://github.com", icon: "⌘" },
  { name: "Venice", url: "https://venice.ai", icon: "✳" },
  { name: "Mail", url: "https://mail.google.com", icon: "✉" },
  { name: "Reddit", url: "https://reddit.com", icon: "r" },
  { name: "Spotify", url: "https://open.spotify.com", icon: "♫" },
  { name: "Calendar", url: "https://calendar.google.com", icon: "▦" }
];

const get = (key, fallback) => {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
};
const set = (key, value) => localStorage.setItem(key, JSON.stringify(value));

let shortcuts = get("orbit-shortcuts", DEFAULTS);
if (!Array.isArray(shortcuts) || !shortcuts.length) shortcuts = DEFAULTS;
shortcuts = shortcuts.slice(0, 8).map((shortcut, index) => ({
  ...shortcut,
  name: shortcut.name || `Shortcut ${index + 1}`,
  url: shortcut.url || "https://example.com"
}));

let wallpapers = [];
let wallpaperIndex = 0;
let currentVideoUrl = null;
let shortcutIconUrls = [];
let rotationTimer;
let weatherTimer;
let typingTimer;
let greetingTarget = "";

let settings = {
  rotation: 0,
  font: "system",
  overlay: 42,
  clockFormat: "24",
  engine: "https://duckduckgo.com/?q=",
  city: "",
  displayName: "",
  subtitle: "A quiet place to start your day.",
  ...get("orbit-settings", {})
};

/* ------------------------------
   Clock and animated greeting
-------------------------------- */
function typeGreeting(text) {
  if (text === greetingTarget) return;
  greetingTarget = text;
  clearInterval(typingTimer);

  const element = $("greetingTitle");
  element.textContent = "";
  let index = 0;

  typingTimer = setInterval(() => {
    element.textContent += text.charAt(index++);
    if (index >= text.length) clearInterval(typingTimer);
  }, 55);
}

function tick() {
  const now = new Date();
  const is12Hour = settings.clockFormat === "12";

  $("clock").textContent = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: is12Hour
  });

  $("ampm").textContent = is12Hour
    ? now.toLocaleTimeString([], { hour: "2-digit", hour12: true }).replace(/[0-9]/g, "").trim()
    : "";

  $("date").textContent = now.toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric"
  });

  const hour = now.getHours();
  const greeting = settings.displayName
    ? `Hello, ${settings.displayName}`
    : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  typeGreeting(greeting);
  $("greetingSubtitle").textContent = settings.subtitle || "";
}

/* ------------------------------
   Helpers
-------------------------------- */
function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "#";
  } catch {
    return "#";
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function faviconUrl(value) {
  const url = safeUrl(value);
  if (url === "#") return "";

  try {
    const domain = new URL(url).hostname;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  } catch {
    return "";
  }
}

/* ------------------------------
   IndexedDB
   Keeps wallpapers and custom shortcut images locally.
-------------------------------- */
function openDB() {
  return new Promise((resolve, reject) => {
    // Version 2 adds shortcut-icons without removing the existing images store.
    const request = indexedDB.open("orbit-wallpapers", 2);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains("images")) {
        db.createObjectStore("images");
      }

      if (!db.objectStoreNames.contains("shortcut-icons")) {
        db.createObjectStore("shortcut-icons");
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function readShortcutIcon(db, index) {
  return new Promise(resolve => {
    const request = db.transaction("shortcut-icons", "readonly")
      .objectStore("shortcut-icons")
      .get(index);

    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => resolve(null);
  });
}

async function saveShortcutIcon(index, blob) {
  const db = await openDB();

  await new Promise((resolve, reject) => {
    const transaction = db.transaction("shortcut-icons", "readwrite");
    transaction.objectStore("shortcut-icons").put(blob, index);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });

  db.close();
}

async function deleteShortcutIcon(index) {
  const db = await openDB();

  await new Promise((resolve, reject) => {
    const transaction = db.transaction("shortcut-icons", "readwrite");
    transaction.objectStore("shortcut-icons").delete(index);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });

  db.close();
}

/* ------------------------------
   Shortcut icons and editor
-------------------------------- */
function revokeShortcutIconUrls() {
  shortcutIconUrls.forEach(url => URL.revokeObjectURL(url));
  shortcutIconUrls = [];
}

async function renderShortcuts() {
  const container = $("shortcuts");
  revokeShortcutIconUrls();

  // Show website favicons immediately; custom icons replace them when loaded.
  container.innerHTML = shortcuts.map((shortcut, index) => {
    const fallback = escapeHtml((shortcut.name || "↗").trim().charAt(0).toUpperCase() || "↗");
    const favicon = faviconUrl(shortcut.url);

    return `
      <a class="shortcut" href="${safeUrl(shortcut.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(shortcut.name)}">
        <span class="shortcut-icon">
          ${favicon
            ? `<img class="shortcut-image" data-shortcut-icon="${index}" src="${favicon}" alt="" loading="lazy" onerror="this.remove();this.parentElement.textContent='${fallback}'">`
            : fallback}
        </span>
        <span class="shortcut-name">${escapeHtml(shortcut.name || `Shortcut ${index + 1}`)}</span>
      </a>
    `;
  }).join("");

  try {
    const db = await openDB();
    const blobs = await Promise.all(shortcuts.map((_, index) => readShortcutIcon(db, index)));
    db.close();

    blobs.forEach((blob, index) => {
      if (!blob) return;

      const image = container.querySelector(`[data-shortcut-icon="${index}"]`);
      if (!image) return;

      const objectUrl = URL.createObjectURL(blob);
      shortcutIconUrls.push(objectUrl);
      image.src = objectUrl;
      image.onerror = () => {
        image.remove();
        image.parentElement.textContent = (shortcuts[index].name || "↗").trim().charAt(0).toUpperCase();
      };
    });
  } catch (error) {
    console.warn("Could not load custom shortcut icons:", error);
  }
}

function resizeShortcutIcon(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const image = new Image();

      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 96;
        canvas.height = 96;

        const context = canvas.getContext("2d");
        const scale = Math.max(96 / image.width, 96 / image.height);
        const width = image.width * scale;
        const height = image.height * scale;

        context.drawImage(image, (96 - width) / 2, (96 - height) / 2, width, height);
        canvas.toBlob(blob => {
          if (blob) resolve(blob);
          else reject(new Error("Could not compress this image."));
        }, "image/webp", 0.8);
      };

      image.onerror = () => reject(new Error("Could not read this image."));
      image.src = reader.result;
    };

    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function renderEditor() {
  $("shortcutEditor").innerHTML = shortcuts.map((shortcut, index) => `
    <div class="shortcut-edit">
      <span class="slot">${index + 1}</span>
      <input data-shortcut-index="${index}" data-shortcut-field="name" aria-label="Shortcut ${index + 1} name" placeholder="Name" value="${escapeHtml(shortcut.name)}">
      <input data-shortcut-index="${index}" data-shortcut-field="url" aria-label="Shortcut ${index + 1} URL" placeholder="https://" value="${escapeHtml(shortcut.url)}">
      <label class="icon-upload" title="Upload a custom icon">
        ＋
        <input type="file" data-icon-upload="${index}" accept="image/*" hidden>
      </label>
      <button class="icon-reset" type="button" data-icon-reset="${index}" title="Use website favicon" aria-label="Reset shortcut icon">↺</button>
    </div>
  `).join("");

  $("shortcutEditor").querySelectorAll("[data-shortcut-field]").forEach(input => {
    input.addEventListener("change", () => {
      const index = Number(input.dataset.shortcutIndex);
      const field = input.dataset.shortcutField;
      shortcuts[index][field] = input.value.trim();
      set("orbit-shortcuts", shortcuts);
      renderShortcuts();
    });
  });

  $("shortcutEditor").querySelectorAll("[data-icon-upload]").forEach(input => {
    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      if (!file || !file.type.startsWith("image/")) return;

      try {
        const blob = await resizeShortcutIcon(file);
        await saveShortcutIcon(Number(input.dataset.iconUpload), blob);
        await renderShortcuts();
        input.value = "";
      } catch (error) {
        alert("Could not use that image. Please try another image.");
        console.error(error);
      }
    });
  });

  $("shortcutEditor").querySelectorAll("[data-icon-reset]").forEach(button => {
    button.addEventListener("click", async () => {
      await deleteShortcutIcon(Number(button.dataset.iconReset));
      await renderShortcuts();
    });
  });
}

/* ------------------------------
   Settings panel
-------------------------------- */
function applySettings() {
  document.body.className = settings.font === "system" ? "" : `font-${settings.font}`;
  document.documentElement.style.setProperty("--overlay", Number(settings.overlay) / 100);

  $("rotation").value = settings.rotation;
  $("font").value = settings.font;
  $("overlay").value = settings.overlay;
  $("overlayValue").textContent = `${settings.overlay}%`;
  $("clockFormat").value = settings.clockFormat;
  $("engine").value = settings.engine;
  $("city").value = settings.city;
  $("displayName").value = settings.displayName;
  $("subtitle").value = settings.subtitle;

  tick();
  scheduleRotation();
}

function openPanel() {
  $("settingsPanel").classList.add("open");
  $("backdrop").classList.add("open");
  $("settingsPanel").setAttribute("aria-hidden", "false");
  renderEditor();
}

function closePanel() {
  $("settingsPanel").classList.remove("open");
  $("backdrop").classList.remove("open");
  $("settingsPanel").setAttribute("aria-hidden", "true");
}

$("settingsOpen").addEventListener("click", openPanel);
$("backdrop").addEventListener("click", closePanel);
document.querySelector(".close-panel").addEventListener("click", closePanel);

/* ------------------------------
   Quick notes
-------------------------------- */
$("notesOpen").addEventListener("click", () => {
  $("notesModal").classList.add("open");
  $("notesModal").setAttribute("aria-hidden", "false");
  $("notesText").focus();
});

function closeNotes() {
  $("notesModal").classList.remove("open");
  $("notesModal").setAttribute("aria-hidden", "true");
}

$("notesClose").addEventListener("click", closeNotes);
$("notesDone").addEventListener("click", closeNotes);
$("notesModal").addEventListener("click", event => {
  if (event.target === $("notesModal")) closeNotes();
});

$("notesText").value = get("orbit-notes", "");
$("notesText").addEventListener("input", () => {
  set("orbit-notes", $("notesText").value);
  $("notesStatus").textContent = "Saved";
});

/* ------------------------------
   Search and settings inputs
-------------------------------- */
$("searchForm").addEventListener("submit", event => {
  event.preventDefault();
  const query = $("searchInput").value.trim();
  if (query) location.href = settings.engine + encodeURIComponent(query);
});

["rotation", "font", "overlay", "clockFormat", "engine", "displayName", "subtitle"].forEach(id => {
  $(id).addEventListener("input", () => {
    settings[id] = ["overlay", "rotation"].includes(id) ? Number($(id).value) : $(id).value;
    if (id === "overlay") $("overlayValue").textContent = `${settings.overlay}%`;
    set("orbit-settings", settings);
    applySettings();
  });
});

$("weatherSave").addEventListener("click", () => {
  settings.city = $("city").value.trim();
  set("orbit-settings", settings);
  refreshWeather();
});

/* ------------------------------
   Wallpapers
-------------------------------- */
$("wallpaperUpload").addEventListener("change", async event => {
  const files = [...event.target.files].filter(file =>
    file.type.startsWith("image/") || file.type.startsWith("video/")
  );

  for (const file of files) {
    if (file.type.startsWith("image/")) {
      wallpapers.push({ type: "image", src: await compressImage(file) });
    } else {
      wallpapers.push({ type: "video", src: file });
    }
  }

  await saveWallpapers();
  wallpaperIndex = 0;
  showWallpaper();
  updateWallpaperCount();
  scheduleRotation();
  event.target.value = "";
});

$("clearWallpapers").addEventListener("click", async () => {
  wallpapers = [];
  await saveWallpapers();
  clearWallpaper();
  updateWallpaperCount();
  scheduleRotation();
});

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const max = 2000;
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Image compression failed")), "image/jpeg", 0.82);
      };
      image.onerror = reject;
      image.src = reader.result;
    };

    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function saveWallpapers() {
  const db = await openDB();

  await new Promise((resolve, reject) => {
    const transaction = db.transaction("images", "readwrite");
    transaction.objectStore("images").put(wallpapers, "list");
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });

  db.close();
}

async function loadWallpapers() {
  try {
    const db = await openDB();
    wallpapers = await new Promise(resolve => {
      const request = db.transaction("images").objectStore("images").get("list");
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => resolve([]);
    });
    db.close();

    // Keep compatibility with wallpapers saved by the earliest version.
    wallpapers = wallpapers.map(item => typeof item === "string" ? { type: "image", src: item } : item);
  } catch {
    wallpapers = [];
  }

  updateWallpaperCount();
  if (wallpapers.length) showWallpaper();
}

function clearWallpaper() {
  const video = $("wallpaperVideo");
  video.pause();
  video.removeAttribute("src");
  video.load();
  video.style.display = "none";
  $("wallpaper").style.backgroundImage = "";

  if (currentVideoUrl) {
    URL.revokeObjectURL(currentVideoUrl);
    currentVideoUrl = null;
  }
}

function showWallpaper() {
  if (!wallpapers.length) {
    clearWallpaper();
    return;
  }

  const item = wallpapers[wallpaperIndex % wallpapers.length];
  const video = $("wallpaperVideo");

  if (item.type === "video") {
    $("wallpaper").style.backgroundImage = "";
    if (currentVideoUrl) URL.revokeObjectURL(currentVideoUrl);
    currentVideoUrl = URL.createObjectURL(item.src);
    video.src = currentVideoUrl;
    video.style.display = "block";
    video.play().catch(() => {});
  } else {
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.style.display = "none";
    if (currentVideoUrl) {
      URL.revokeObjectURL(currentVideoUrl);
      currentVideoUrl = null;
    }
    $("wallpaper").style.backgroundImage = `url("${item.src}")`;
  }
}

function updateWallpaperCount() {
  const images = wallpapers.filter(item => item.type === "image").length;
  const videos = wallpapers.filter(item => item.type === "video").length;
  $("wallpaperCount").textContent = wallpapers.length
    ? `${images} images · ${videos} videos`
    : "No custom wallpapers";
}

function scheduleRotation() {
  clearInterval(rotationTimer);
  if (settings.rotation > 0 && wallpapers.length > 1) {
    rotationTimer = setInterval(() => {
      wallpaperIndex = (wallpaperIndex + 1) % wallpapers.length;
      showWallpaper();
    }, settings.rotation * 60000);
  }
}

/* ------------------------------
   Weather
-------------------------------- */
const weatherCodes = {
  0: ["Clear sky", "☀"], 1: ["Mainly clear", "🌤"], 2: ["Partly cloudy", "⛅"],
  3: ["Overcast", "☁"], 45: ["Fog", "≋"], 48: ["Fog", "≋"],
  51: ["Drizzle", "🌦"], 53: ["Drizzle", "🌦"], 55: ["Drizzle", "🌧"],
  61: ["Rain", "🌧"], 63: ["Rain", "🌧"], 65: ["Heavy rain", "🌧"],
  71: ["Snow", "❄"], 73: ["Snow", "❄"], 75: ["Snow", "❄"],
  80: ["Showers", "🌦"], 81: ["Showers", "🌧"], 82: ["Heavy showers", "🌧"],
  95: ["Thunderstorm", "⛈"]
};

async function refreshWeather() {
  clearTimeout(weatherTimer);

  try {
    let latitude;
    let longitude;
    let place = settings.city;

    if (place) {
      const geocoding = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1&language=en&format=json`
      ).then(response => response.json());

      if (!geocoding.results?.length) throw new Error("City not found");
      latitude = geocoding.results[0].latitude;
      longitude = geocoding.results[0].longitude;
      place = geocoding.results[0].name;
    } else if (navigator.geolocation) {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 7000 });
      });
      latitude = position.coords.latitude;
      longitude = position.coords.longitude;
      place = "Your location";
    } else {
      throw new Error("Location unavailable");
    }

    const data = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code&timezone=auto`
    ).then(response => response.json());

    const description = weatherCodes[data.current.weather_code] || ["Current conditions", "☁"];
    $("weatherTemp").textContent = `${Math.round(data.current.temperature_2m)}°`;
    $("weatherCondition").textContent = description[0];
    $("weatherIcon").textContent = description[1];
    $("weatherPlace").textContent = place;
  } catch {
    $("weatherTemp").textContent = "—°";
    $("weatherCondition").textContent = "Weather unavailable";
    $("weatherPlace").textContent = settings.city || "Set a city in settings";
  }

  weatherTimer = setTimeout(refreshWeather, 30 * 60 * 1000);
}

/* ------------------------------
   Keyboard shortcuts and startup
-------------------------------- */
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closePanel();
    closeNotes();
  }

  if (
    event.key === "/" &&
    document.activeElement.tagName !== "INPUT" &&
    document.activeElement.tagName !== "TEXTAREA"
  ) {
    event.preventDefault();
    $("searchInput").focus();
  }
});

set("orbit-shortcuts", shortcuts);
renderShortcuts();
tick();
setInterval(tick, 1000);
applySettings();
loadWallpapers();
refreshWeather();
