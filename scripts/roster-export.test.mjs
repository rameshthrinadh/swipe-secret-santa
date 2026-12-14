import assert from 'node:assert/strict';
import { filterRoster, rosterCsv } from '../src/roster-export.js';

const roster=[
 {name:'Mīra, "Gift Elf"',email:'mira@demo.example',team:'Product',saved:true,interests:'Books, puzzles',likes:' \t=1+1',avoid:'Line one\nLine two',joined_at:'2026-12-14T13:00:00Z',recipient:'Must not be exported',gift_poem:'Dear Santa,\n"Bring a book."'},
 {name:'+Demo',email:'demo@demo.example',team:null,saved:false,interests:'Do not export stale values',gift_poem:'Do not export stale poem',joined_at:null},
 {name:'Another',team:'Engineering',saved:true,likes:'＝1+1',avoid:'\tplain'}
];
assert.equal(filterRoster(roster,' product ','saved').length,1);
assert.deepEqual(filterRoster(roster,'DEMO','pending'),[roster[1]]);
assert.deepEqual(filterRoster(roster,'engineering','pending'),[]);
const csv=rosterCsv(roster,x=>'IST '+x);
assert(csv.startsWith('\ufeff"Name",'));
assert(csv.includes('"Mīra, ""Gift Elf"""'));
assert(csv.includes('"Books, puzzles"'));
assert(csv.includes('"\' \t=1+1"'));
assert(csv.includes('"\'＝1+1"'));
assert(csv.includes('"\'\tplain"'));
assert(csv.includes('"\' +Demo"')||csv.includes('"\'+'+'Demo"'));
assert(csv.includes('"Line one\nLine two"'));
assert(csv.includes('"Clue poem"'));
assert(csv.includes('"Dear Santa,\n""Bring a book."""'));
assert(csv.includes('"Pending","","","","",""'));
assert(!csv.includes('Do not export stale poem'));
assert(!csv.includes('Must not be exported'));
assert(!csv.includes('Do not export stale values'));
assert(csv.endsWith('\r\n'));
console.log('PASS: teammate CSV respects filters, includes saved poems, preserves newlines, and excludes recipient info.');
