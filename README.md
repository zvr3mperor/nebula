# Orbit — lightweight personal start page

Plain HTML, CSS and JavaScript. No framework, package manager, build step or runtime dependencies.

## Run locally
From this folder run:

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`.

## Features
- Responsive mobile-first layout.
- Live clock, date, weather, web search and eight editable shortcuts.
- Quick notes saved locally.
- Upload image and video wallpapers (MP4, WebM, and browser-supported video formats).
- Optional wallpaper rotation, font presets, overlay darkness, clock format, search engine, weather city and greeting.
- Uploaded media, settings and notes remain in this browser on this device.

## Lightweight design
- No JavaScript libraries or frameworks.
- No external font downloads.
- No remote default wallpaper; starts with a CSS gradient.
- Uploaded images are resized and compressed before storage.
- Videos are stored in IndexedDB and played muted, inline and on loop. For best browser compatibility use MP4 (H.264) or WebM.

## Weather
Weather uses the free Open-Meteo API and requires internet access. Set a city in Settings, or leave it blank to request device location.

## Publish on GitHub Pages
Create a repository, upload the contents of this folder, then enable **Settings → Pages → Deploy from a branch** and choose `main` / root.
