// app.js -- DOM wiring + entry point. The only file that touches the page.

import { Lapel } from './engine.js';
import { isSupported } from './speech.js';
import { MAPS, DEFAULT_MAP_ID, getMap } from './conversations/index.js';
import { MCPBridge, MockTransport, HttpTransport, C2D2Transport } from './mcp-bridge.js';

// One bridge per app instance, shared across map switches.
// Default transport stack: C2D2Transport(MockTransport).
//   - MockTransport handles the action tools (log_note etc.) in-browser
//   - C2D2Transport wraps it: encodes args via walkie, enriches every
//     result with VRGB primitives, exposes c2d2_locate / c2d2_compare.
// This is the substrate-worker pre-MCP layer: cheap deterministic
// perception over whatever the underlying transport reaches.
//
// To wire to real tools, set ?bridge=http://localhost:8765 -- C2D2 still
// wraps the HTTP transport, so geometric perception comes free.
const bridge = new MCPBridge(new C2D2Transport(new MockTransport()));

const params = new URLSearchParams(location.search);
const httpEndpoint = params.get('bridge');
if (httpEndpoint) {
  bridge.setTransport(new C2D2Transport(new HttpTransport(httpEndpoint)));
}

// Expose for DevTools poking: lapelBridge.transport.log shows mock calls.
window.lapelBridge = bridge;

const indicator = document.getElementById('indicator');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const banner = document.getElementById('banner');
const bannerText = document.getElementById('banner-text');
const mapSelect = document.getElementById('mapSelect');

function showBanner(message) {
  bannerText.textContent = message;
  banner.hidden = false;
}

function hideBanner() {
  banner.hidden = true;
}

// Surface uncaught errors to the banner so silent failures aren't silent.
window.addEventListener('error', (e) => {
  showBanner('error: ' + (e?.message ?? e));
});
window.addEventListener('unhandledrejection', (e) => {
  showBanner('error: ' + (e?.reason?.message ?? e?.reason ?? e));
});

if (!isSupported()) {
  showBanner('Web Speech API not available. Try Chrome, Edge, or Safari (latest).');
  startBtn.disabled = true;
}

for (const m of MAPS) {
  const opt = document.createElement('option');
  opt.value = m.id;
  opt.textContent = m.title;
  mapSelect.appendChild(opt);
}
mapSelect.value = DEFAULT_MAP_ID;

let lapel = null;

function buildLapel(mapId) {
  const map = getMap(mapId);
  if (!map) return null;
  return new Lapel(map, {
    onState: (state) => {
      indicator.dataset.state = state;
    },
    onError: (err) => {
      showBanner(err.message);
      console.error(err);
    },
  }, { bridge });
}

lapel = buildLapel(DEFAULT_MAP_ID);

mapSelect.addEventListener('change', () => {
  if (lapel) lapel.stop();
  startBtn.disabled = false;
  stopBtn.disabled = true;
  hideBanner();
  indicator.dataset.state = 'idle';
  lapel = buildLapel(mapSelect.value);
});

startBtn.addEventListener('click', () => {
  try {
    hideBanner();
    if (!lapel) lapel = buildLapel(mapSelect.value);
    lapel.reset();
    startBtn.disabled = true;
    stopBtn.disabled = false;
    lapel.start().catch((err) => {
      showBanner('start: ' + (err?.message ?? err));
      startBtn.disabled = false;
      stopBtn.disabled = true;
    });
  } catch (err) {
    showBanner('start: ' + (err?.message ?? err));
    startBtn.disabled = false;
    stopBtn.disabled = true;
  }
});

stopBtn.addEventListener('click', () => {
  if (lapel) lapel.stop();
  startBtn.disabled = false;
  stopBtn.disabled = true;
});
