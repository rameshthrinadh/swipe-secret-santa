import assert from 'node:assert/strict';
import {summaryMarkup} from '../src/gift-summary.js';
const summary=summaryMarkup({interests:['coffee','badminton'],gifts:['sunset lamp','iPhone 17 Pro case']});
for(const item of ['Gift summary','Interests','coffee','badminton','Gifts they’d love','sunset lamp','iPhone 17 Pro case'])
 assert(summary.includes(item));
assert.match(summaryMarkup({interests:['reading'],gifts:[]}),/Surprise me with anything inspired by my interests/);
assert(!summaryMarkup({gifts:['<script>alert(1)</script>']}).includes('<script>'));
console.log('PASS: gift summary UI displays wishes and safe blank-wishlist fallback.');
