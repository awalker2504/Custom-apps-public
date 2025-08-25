# Credit Collapse Risk Tracker — PWA (UK-Centric)

A mobile-friendly, installable PWA that tracks macro stress indicators with **UK auto-fetch**, **history logging**, and **mini charts**.

## Features
- **UK data auto-fetch** (click "Fetch UK Data"):
  - Bank of England Bank Rate via FRED (`BOEBASE`) — provide your FRED API key.
  - ONS CPIH (proxy for CPI) via ONS beta API.
- **History logging** with manual **Snapshot** and optional **daily auto-snapshot**.
- **Mini line charts** per indicator from local history (no external libraries).
- **Profiles**, import/export JSON.
- **PWA**: install to home screen, offline-capable via service worker.

## Getting Started
1. Unzip the package and open `index.html` in a modern browser (mobile or desktop).
2. Click **Install App** (or use browser menu) to add it to your device.
3. Paste your **FRED API key** in the box and click **Save Keys**.
4. Hit **Fetch UK Data** to pull Bank Rate & CPI; statuses and charts will update.
5. Toggle **Auto-snapshot** to log a daily data point for each indicator.

## Notes
- All data & settings are local (`localStorage`). No server required.
- You can edit thresholds, add indicators, or wire more UK sources in `app.js`.
- This tool is for informational purposes only; not financial advice.

## Extend Data Sources (Ideas)
- UK yield curve (2Y vs 10Y gilts) via a market-data API of your choice.
- GBP/USD 90-day % change from a free FX API.
- UK sovereign CDS (requires a market-data provider with permission).
