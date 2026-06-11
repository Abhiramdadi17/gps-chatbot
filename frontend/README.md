# GeoLife Dashboard

React + Vite dashboard and AI chatbot for the GeoLife GPS Trajectories dataset.

## Prerequisites

- Node.js 18+
- FastAPI backend running at `http://localhost:8000`

## Setup

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Pages

| Page | Route | Description |
|------|-------|-------------|
| Dashboard | `/dashboard` | Stats cards, transport mode donut, daily pattern bar chart, top-10 users |
| Explorer | `/explorer` | Browse trajectories by user, click a row to visualize the GPS route on a Leaflet map |
| Chat | `/chat` | AI chatbot powered by Claude — asks real questions against the Supabase data |

## Stack

- React 18 + Vite
- TailwindCSS (dark theme)
- Recharts (pie, bar charts)
- Leaflet + react-leaflet (map, dark CARTO tiles)
- React Router v6
