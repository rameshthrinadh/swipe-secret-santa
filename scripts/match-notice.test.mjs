import assert from 'node:assert/strict';
import {matchNoticeMarkup} from '../src/match-notice.js';
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
assert.equal(matchNoticeMarkup(undefined,safe),'');
assert.match(matchNoticeMarkup({title:'A new heading',body:'Check back at 12:59 pm IST.\n<script>'},safe),/<strong>A new heading<\/strong><p>Check back at 12:59 pm IST\.<br>&lt;script&gt;/);
console.log('PASS: Mystery Match renders escaped server-supplied copy and preserves message line breaks.');
