# CineWrapped

A Spotify Wrapped–style year-in-review and all-time stats dashboard for your [TMDb](https://www.themoviedb.org/) movie and TV ratings, with an interactive Story Mode and 9:16 video export.

---

## Features

- **Direct TMDb Account Sync (No CSV Required):** Connect with your TMDb API Read Access Token and one-click TMDb approval to import all your rated movies, TV series, and exact rating timestamps directly.
- **CSV Export Fallback:** Also supports uploading a manual TMDb ratings CSV export (`Movies` and `TV Shows`).
- **Interactive Story Mode & Video Export:** Step through a 7-slide Wrapped story presentation and export it directly in your browser as a **720×1280 vertical video (MP4/WebM)** or a **1080×1920 PNG summary card**.
- **Year Switcher & All-Time View:** Tap the year header to switch between any year with 5+ ratings or explore **All-Time** trends with a Year-over-Year activity & rating chart.
- **Deep Cinema Stats:**
  - Total watch time, busiest month, peak week, and year-over-year comparison
  - Rating distribution histogram (preserving half-star `.5` TMDb ratings)
  - Chronological release decade breakdown
  - **Top Genres**, **Top Directors** (including co-directors, ranked by count with average rating tiebreaker), and **Most Watched Actors** with expandable filmographies
  - **Top 5 Favorites**, non-overlapping **Bottom 5**, and **Hot Takes** (**Loved More Than Crowd** & **Tougher Critic** vs. TMDb community scores)
- **Localized Titles & Names:** Automatically displays English-localized titles (with subtle original-title context when different) and resolves Latin-script aliases for non-Latin cast/crew names.
- **Clickable TMDb Links:** Every movie, TV show, director, actor, and genre links straight to its TMDb page.
- **100% Client-Side & Private:** Runs completely in your browser with no backend server. Your session and metadata cache are saved locally in `localStorage` so refreshes never lose your place, and **Log out** wipes everything cleanly.

---

## Getting Started

### Prerequisites

- Node.js 18+
- A free **TMDb API Read Access Token (v4 Auth)** from [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api)

### Run Locally

```bash
git clone https://github.com/<you>/tmdbwrapped.git
cd tmdbwrapped
npm install
npm run dev
```

Open `http://localhost:3000`.

### Build for Production

```bash
npm run build
```

The static bundle is generated in `dist/`.

---

## Deploying to GitHub Pages

The repo ships with a workflow (`.github/workflows/deploy.yml`) that builds and deploys on every push to `main`. Production builds use relative asset paths (`base: './'`), so the site works under any repository name.

1. Fork or push the repo to your own GitHub account.
2. Open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push to `main`. The site is published at `https://<you>.github.io/<repo>/`.

---

## Tech Stack

- **React 19** + **TypeScript** + **Vite**
- **Tailwind CSS v4**
- **Recharts** for interactive charts
- **PapaParse** for CSV parsing
- **HTML5 Canvas + MediaRecorder API** for client-side Story Video & PNG export
- **TMDb API v3 & v4** (CORS-enabled, browser-direct)

---

## Disclaimer

This product uses the TMDb API but is not endorsed or certified by TMDb.

---

## License

[MIT](LICENSE)
