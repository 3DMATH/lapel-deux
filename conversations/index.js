// conversations/index.js -- registry of available conversation maps.
//
// Add a new conversation by creating ./your-map.js, then importing
// it here and adding to the MAPS array. The default export is what
// app.js loads first; the registry lets a UI switcher list them all.

import camping from './camping.js';
import moodCheckin from './mood-checkin.js';
import decisionHelper from './decision-helper.js';
import fieldGuide from './field-guide.js';
import voiceCuesheet from './voice-cuesheet.js';

export const MAPS = [
  camping,
  moodCheckin,
  decisionHelper,
  fieldGuide,
  voiceCuesheet,
];

export const DEFAULT_MAP_ID = camping.id;

export function getMap(id) {
  return MAPS.find(m => m.id === id) ?? null;
}

export function listMaps() {
  return MAPS.map(({ id, title, description }) => ({ id, title, description }));
}

export default camping;
