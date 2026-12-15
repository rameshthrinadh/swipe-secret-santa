import assert from 'node:assert/strict';
import {parseCsv,poemImport,bulkTeammateEdits} from '../src/bulk-teammates.js';
import {poemTemplateCsv,rosterCsv} from '../src/roster-export.js';
const p={user_id:'a',email:'a@company.example',gender:'woman',saved:true,gift_poem:'Original clue',name:'A, Example'};
const q={user_id:'b',email:'b@company.example',saved:false,custom_poem:'Old clue',name:'B "Example"'};
const people=[p,q];
assert.deepEqual(parseCsv(poemTemplateCsv(people)),[['Work email','Name','Custom poem'],[p.email,p.name,''],[q.email,q.name,'']]);
assert.deepEqual([...poemImport('\uFEFFWork email,Name,Custom poem\r\n A@company.example ,"A, Example","Mugs, maybe?\r\nA ""blue"" one."\r\nb@company.example,B,\r\n',people)],[['a','Mugs, maybe?\nA "blue" one.']]);
assert.throws(()=>poemImport('Work email,Custom poem\na@company.example,First\nA@company.example,Second',people),/more than once/);
assert.throws(()=>poemImport('Email,Custom poem\nbad,Surprise',people),/doesn’t match/);
assert.throws(()=>poemImport('Email,Clue poem\na@company.example,Generated',people),/Custom poem column/);
assert.throws(()=>poemImport('Email,Poem\na@company.example,',people),/Blank CSV/);
assert.throws(()=>poemImport('Email,Poem\na@company.example,"unclosed',people),/isn’t closed/);
assert.throws(()=>poemImport('Email,Poem\na@company.example,one,two',people),/number of cells/);
assert.deepEqual(bulkTeammateEdits(people,{'gender:a':'woman','gender:b':'other','custom_poem:a':'Poem A','custom_poem:b':''}),[
 {user_id:'a',custom_poem:'Poem A',previous_custom_poem:null},
 {user_id:'b',gender:'other',custom_poem:null,previous_custom_poem:'Old clue'}
]);
const [head,...out]=parseCsv(rosterCsv(people));
assert.equal(out[0][head.indexOf('Clue poem')],'Original clue');
assert.equal(out[0][head.indexOf('Custom poem')],'');
assert.equal(out[1][head.indexOf('Custom poem')],'Old clue');
console.log('PASS: custom poem CSV preview matches work emails, handles multiline cells, rejects invalid rows, and prepares only changed fields.');
