# Ontario Places

A small, dependency-free web app for tracking places you want to visit in **Ontario, Canada**.

Fill in a place, note its **price** and **opening hours**, and it shows up in your list with a live
**"Open now / Closed now"** badge and a **pin on the map**. Not sure where to start? Tap one of the
built-in **suggested places** to add it instantly.

## Features

- **Add places** — name, category, price, opening/closing time, and the days it's open.
- **Live open status** — each place shows *Open now*, *Closed now*, or *Hours n/a*, updated every minute (handles overnight hours too).
- **Interactive map** — every place you save is geocoded and pinned on a Leaflet + OpenStreetMap map; click a pin for details, or "Show on map" from any card.
- **Suggested places** — 16 popular Ontario spots (CN Tower, Niagara Falls, Algonquin Park, Parliament Hill, and more) you can add in one tap.
- **Search & manage** — search your list, edit or delete entries, or clear everything.
- **Saved locally** — your places persist in the browser via `localStorage` (no account, no backend).

## Running it

It's a static site — no build step. Just open `index.html`, or serve the folder:

```bash
# Python 3
python3 -m http.server 8000
# then open http://localhost:8000
```

> The map tiles and address lookup (geocoding) need an internet connection.
> Address lookup uses the free OpenStreetMap Nominatim service; if an address can't be
> found, the place is still saved (just without a map pin).

## Files

Everything lives in a **single file** — `index.html` — with the CSS and JavaScript
(including the app logic and the curated suggestions) inlined. The only external
dependency is Leaflet, loaded from a CDN.

| File | Purpose |
| --- | --- |
| `index.html` | The whole app: markup, styles, and scripts in one file |

## Tech

- [Leaflet](https://leafletjs.com/) for the map
- [OpenStreetMap](https://www.openstreetmap.org/) tiles + [Nominatim](https://nominatim.org/) geocoding
- Vanilla HTML/CSS/JS — no framework, no build tooling

Map data © OpenStreetMap contributors.
