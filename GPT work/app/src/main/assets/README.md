# Root Ai editable UI

This folder now contains a code-built interface; the exported SVG is retained as the geometry/appearance reference, not displayed as a flattened screen.

## Runtime files
- `index.html` — seven screen layouts and independent controls.
- `ui.css` — exact 360 × 772 design coordinate system, typography, color, glass effects, dimensions and positions.
- `ui.js` — page navigation, stable element IDs, and small editing API.
- `background.png` — supplied clean background image, used directly as the screen background.

## Screen elements
- Dashboard: title, main glass panel, five navigation buttons.
- API: API key field, toggle, Generate button, MCP toggle and panel.
- Server and Setting: title, main glass panel and navigation buttons.
- Chat: title, chat panel, new-chat control and Conversations bar.
- Models: title, main panel and Import Models control.
- Log: Root Ai wordmark, Log title and log panel.

Each visible element receives a stable screen-scoped ID and `data-editable="true"`. Navigation buttons are independent controls and keep the original five fixed rail positions, leaving a gap where the current screen's own icon belongs.

## Editing examples
- Change a title: `RootAiUI.setText('dashboard-element-...', 'New title')` (or edit the text in index.html).
- Change a component style: select its ID in `ui.css` or use `RootAiUI.element(id)`.
- Glass blur and color are controlled by `--glass-blur`, `--glass`, `--glass-opacity`.
- Page navigation: `RootAiUI.show('api')`.

The vector source `Root Ai - Complete UI and Flow.svg` and previous SVG artwork are preserved as references/backups. No Android build or installation was performed.
