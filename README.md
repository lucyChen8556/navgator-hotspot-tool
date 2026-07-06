# Navgator Hotspot Tool

Navgator Hotspot Tool is a static, frontend-only MVP for creating interactive image guides. Upload an image, place clickable hotspots, edit their copy and type, preview the walkthrough, save locally, and export a standalone HTML file that works offline.

## Features

- Upload an image.
- Click the image to add a hotspot.
- Drag hotspots to reposition them.
- Edit hotspot title, description, type, link, step order, and percent-based coordinates.
- Customize marker label, color, and size per hotspot.
- Customize the guide title used by JSON and standalone HTML exports.
- Switch between edit and preview mode.
- Move through hotspots with previous and next controls.
- Auto-save to `localStorage`.
- Export and import JSON.
- Export a single self-contained HTML viewer.

## Run

Open `index.html` in a browser. No build step or backend is required.

## Data Shape

Hotspot coordinates are stored as percentages:

```json
{
  "version": 1,
  "guideTitle": "Dashboard onboarding tour",
  "imageName": "dashboard.png",
  "imageDataUrl": "data:image/png;base64,...",
  "hotspots": [
    {
      "id": "hotspot-example",
      "title": "Settings",
      "description": "Open settings before changing permissions.",
      "type": "step",
      "url": "",
      "step": 1,
      "markerLabel": "1",
      "markerColor": "#6d28d9",
      "markerSize": 38,
      "x": 42.5,
      "y": 18.3
    }
  ]
}
```
