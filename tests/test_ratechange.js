// Unit test for Speedline's ratechange guard (ignoring out-of-range rates such as 0 during scrub).
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const contentJs = fs.readFileSync(path.join(__dirname, '..', 'extension', 'content.js'), 'utf8');
assert(contentJs.includes('SPEEDLINE_MIN') && contentJs.includes('SPEEDLINE_MAX'), 'SPEEDLINE bounds present');
assert(
  contentJs.includes('if (!(m.playbackRate >= SPEEDLINE_MIN && m.playbackRate <= SPEEDLINE_MAX)) return;'),
  'onRateChange must ignore out-of-range playbackRate (e.g. 0 while dragging scrub bar)'
);

function simulateOnRateChange({ playbackRate, expectedRate, wantedRate, min = 0.25, max = 16 }) {
  if (playbackRate === expectedRate) return { action: 'ignore-own', wantedRate };
  if (!(playbackRate >= min && playbackRate <= max)) return { action: 'ignore-out-of-range', wantedRate };
  if (playbackRate === 1 && wantedRate !== 1) return { action: 'restore', wantedRate };
  return { action: 'accept', wantedRate: playbackRate };
}

assert.deepStrictEqual(
  simulateOnRateChange({ playbackRate: 0, expectedRate: null, wantedRate: 2.0 }),
  { action: 'ignore-out-of-range', wantedRate: 2.0 }
);
assert.deepStrictEqual(
  simulateOnRateChange({ playbackRate: 25, expectedRate: null, wantedRate: 2.0 }),
  { action: 'ignore-out-of-range', wantedRate: 2.0 }
);
assert.deepStrictEqual(
  simulateOnRateChange({ playbackRate: 1.5, expectedRate: null, wantedRate: 2.0 }),
  { action: 'accept', wantedRate: 1.5 }
);
assert.deepStrictEqual(
  simulateOnRateChange({ playbackRate: 1, expectedRate: null, wantedRate: 2.0 }),
  { action: 'restore', wantedRate: 2.0 }
);

console.log('✅ Speedline ratechange tests passed.');
