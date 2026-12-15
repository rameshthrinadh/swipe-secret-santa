import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {bulkGiftGrid,bulkGenderGrid} from '../src/bulk-editor.js';
import {ROSTER_CSV_COLUMNS,rosterCsv} from '../src/roster-export.js';
import {parseCsv} from '../src/bulk-teammates.js';
const roster=[
 {user_id:'a',name:'A & Team',email:'a@example.test',team:'Product',saved:true,interests:'Coffee',likes:'A ceramic mug',avoid:'Perfume',gift_poem:'Coffee\nA mug',custom_poem:'Fresh <clue>',joined_at:'2026-12-15',gender:'woman'},
 {user_id:'b',name:'B Teammate',email:'b@example.test',saved:false}
];
const safe=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const markup=bulkGiftGrid(roster,safe,s=>'IST '+s);
const columns=[...markup.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map(m=>m[1]);
assert.deepEqual(columns,ROSTER_CSV_COLUMNS);
const [csvHeader,csvFirst]=parseCsv(rosterCsv(roster,s=>'IST '+s));
assert.deepEqual(csvHeader,columns);
for(const v of csvFirst.slice(0,8))assert.ok(markup.includes(safe(v)));
assert.match(markup,/<th scope="row">A &amp; Team<\/th>/);
assert.match(markup,/name="custom_poem:a"[^>]+>Fresh &lt;clue&gt;</);
assert.match(markup,/name="custom_poem:b"/);
assert.ok(!markup.includes('name="gender:'));
assert.match(bulkGenderGrid(roster,safe,()=>'<option>Not set</option>'),/name="gender:a"/);
const css=await readFile(new URL('../dist/style.css',import.meta.url),'utf8');
assert.match(css,/\.bulkEditorScroll tbody th:first-child\{position:sticky;left:0/);
assert.match(css,/\.bulkEditorScroll thead th\{position:sticky;top:0/);
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
assert.match(html,/<dialog id="bulkTeammatesDialog" aria-labelledby="bulkEditorTitle">/);
console.log('PASS: the full-screen bulk editor matches export columns, pins names, and preserves poem and gender editing.');
