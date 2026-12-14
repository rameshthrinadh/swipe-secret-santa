import { PGlite } from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const db=new PGlite();
const q=(s,p=[])=>db.query(s,p);
await db.exec(`create role anon; create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create table auth.identities(user_id uuid references auth.users(id),provider text,identity_data jsonb);`);
await db.exec(await readFile(new URL('./install.sql',import.meta.url),'utf8'));
const code='a'.repeat(64);
await q("update swipe_santa.event set claim_hash=$1 where id=1",[createHash('sha256').update(code).digest('hex')]);
const uid=i=>'10000000-0000-4000-8000-00000000000'+i;
for(let i=1;i<=9;i++){
 const mail=i===1?'Organizer@company.example.com':i===6?'organizer@company.example.com':'example'+i+(i===5?'@example.com':'@company.example.com');
 await q('insert into auth.users values($1,$2,now())',[uid(i),mail]);
 await q('insert into auth.identities values($1,$2,$3)',[uid(i),'google',JSON.stringify({email:i===7?'organizer@company.example.com':mail,email_verified:i!==4 && i!==6})]);
}
await q("update swipe_santa.event set admin_id=$1 where id=1",[uid(2)]);
await db.exec(await readFile(new URL('./organizer_account.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('./revealed_assignments.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('./cross_team_draw.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('./team_management.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('./admin_gift_cards.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('./interest_limit.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('./profile_edit_policy.sql',import.meta.url),'utf8'));
const timedReveal=await readFile(new URL('./timed_reveal.sql',import.meta.url),'utf8');
await db.exec(timedReveal);
await db.exec(timedReveal); // Safe retry preserves the installed function.
const poeticClues=await readFile(new URL('./poetic_clues.sql',import.meta.url),'utf8');
await db.exec(poeticClues);
await db.exec(poeticClues);
const variants=await q("select swipe_santa.poetic_clue('Coffee and books','PRIVATE-MARKER-842',n::text) as poem from generate_series(1,32) n");
assert(new Set(variants.rows.map(x=>x.poem)).size>1);
assert(variants.rows.every(x=>x.poem.includes('\n\n')&&!x.poem.includes('PRIVATE-MARKER-842')));

assert.equal((await q('select claim_hash from swipe_santa.event')).rows[0].claim_hash,null);
const actor=async(i,role='authenticated')=>{await db.exec('reset role; set role '+role);await q("select set_config('request.jwt.claim.sub',$1,false)",[i?uid(i):''])};
const call=async(op,p={})=>(await q('select public.swipe_santa_v1($1,$2) as d',[op,JSON.stringify(p)])).rows[0].d;
await actor(0,'anon');await assert.rejects(call('status'),/permission denied/);await assert.rejects(call('assignments'),/permission denied/);
await actor(4);await assert.rejects(call('status'),/verified/);
await actor(5);await assert.rejects(call('status'),/verified/);
await actor(6);await assert.rejects(call('status'),/verified/);
await actor(7);await assert.rejects(call('status'),/verified/);
await actor(2);assert.equal((await call('status')).admin,false);await assert.rejects(call('reveal'),/Organizer/);
await assert.rejects(q('select * from swipe_santa.matches'),/permission denied/);
await assert.rejects(q('select * from swipe_santa.teams'),/permission denied/);
await assert.rejects(call('add_team',{name:'Not allowed'}),/Organizer/);
await actor(1);
const empty=await call('status');
assert.equal(empty.admin,true);
await assert.rejects(call('assignments'),/sealed/);
assert.deepEqual(empty.roster,[]);
await assert.rejects(call('claim',{code}),/Unknown action/);
await call('configure',{budget:1000,signup_at:new Date(Date.now()+3600000).toISOString(),exchange_at:new Date(Date.now()+86400000).toISOString()});
await assert.rejects(call('lock'),/two/);
await call('add_team',{name:'Team A'});
await assert.rejects(call('add_team',{name:'team  a'}),/already/);
await call('add_team',{name:'Team B'});
const teams=(await call('add_team',{name:'Team C'})).teams;
const users=[1,2,3,8,9];
const teamByPlayer=new Map([[1,0],[2,0],[3,1],[8,1],[9,2]]);
const profile=i=>({name:'Member '+i,interests:'Interests '+i,likes:'Likes '+i,avoid:'Avoid '+i,team_id:teams[teamByPlayer.get(i)].id});
const temp=(await call('add_team',{name:'Temporary'})).teams.find(t=>t.name==='Temporary');
await actor(2);
await assert.rejects(call('rename_team',{team_id:temp.id,name:'No'}),/Organizer/);
await assert.rejects(call('delete_team',{team_id:temp.id}),/Organizer/);
await actor(1);
await assert.rejects(call('rename_team',{team_id:temp.id,name:' TEAM  A '}),/already/);
await assert.rejects(call('rename_team',{team_id:temp.id,name:'   '}),/1 to 60/);
assert.equal((await call('rename_team',{team_id:temp.id,name:' Renamed  Team '})).teams.find(t=>t.id===temp.id).name,'Renamed Team');
assert.equal((await call('delete_team',{team_id:temp.id})).teams.length,3);
await assert.rejects(call('delete_team',{team_id:temp.id}),/no longer/);
await actor(1);
assert.equal((await call('status')).max_interests,null);
assert.equal((await call('set_interest_limit',{max_interests:2})).max_interests,2);
for(const bad of [0,151,1.5,'no'])await assert.rejects(call('set_interest_limit',{max_interests:bad}),/whole number/);
await actor(2);
await assert.rejects(call('set_interest_limit',{max_interests:1}),/Organizer/);
assert.equal((await call('status')).max_interests,2);
await assert.rejects(call('profile',{...profile(2),interests:'A, B, C'}),/no more than 2/);
await assert.rejects(call('profile',{...profile(2),interests:' , , '}),/at least one/);
assert.equal((await call('status')).profile,null);
await actor(2);assert.equal((await call('status')).teams.length,3);
const checkedIn=await call('check_in');
assert.equal(checkedIn.pending_roster,undefined);
assert.equal(checkedIn.roster,undefined);
await assert.rejects(q('select * from swipe_santa.check_ins'),/permission denied/);
await actor(1);assert.equal((await call('status')).pending_roster.length,1);
await actor(2);await call('check_in');
await actor(1);assert.equal((await call('status')).pending_roster.length,1);

await assert.rejects(call('profile',{...profile(2),team_id:'not an option'}),/Pick your team/);
for(const i of users){
 await actor(i);
 await call('profile',{...profile(i),team_id:i===3?teams[0].id:profile(i).team_id});
 assert.equal((await call('status')).match,null);
}
await actor(2); await assert.rejects(call('set_profile_edit_policy',{allow_profile_edits:false}),/Organizer/);
await actor(1); assert.equal((await call('status')).allow_profile_edits,true);
await assert.rejects(call('set_profile_edit_policy',{allow_profile_edits:'false'}),/Choose whether/);
await call('set_profile_edit_policy',{allow_profile_edits:false});
await actor(2); assert.equal((await call('status')).allow_profile_edits,false);
await assert.rejects(call('profile',{...profile(2),likes:'Edit after save'}),/editing is turned off/);
assert.equal((await call('status')).profile.likes,'Likes 2');
await actor(1); await q('reset role'); await q('delete from swipe_santa.profiles where user_id=$1',[uid(9)]);
await actor(9);
await assert.rejects(call('profile',profile(9)),/Confirm your letter/);
assert.equal((await call('status')).profile,null);
await assert.rejects(call('profile',{...profile(9),confirm_read_only:'true'}),/Confirm your letter/);
await call('profile',{...profile(9),confirm_read_only:true});
await assert.rejects(call('profile',profile(9)),/editing is turned off/);
await actor(1); await call('set_profile_edit_policy',{allow_profile_edits:true});
await actor(2); await call('profile',profile(2));
await actor(1);await assert.rejects(call('lock'),/more than half/);
await actor(3);await call('profile',profile(3));
await actor(1);
await assert.rejects(call('delete_team',{team_id:teams[0].id}),/Only empty/);
assert.equal((await call('rename_team',{team_id:teams[0].id,name:'Team Alpha'})).roster.filter(p=>p.team==='Team Alpha').length,2);
const roster=(await call('status')).roster;
assert.equal(roster.length,5);
assert.deepEqual(Object.keys(roster[0]).sort(),['avoid','email','interests','joined_at','likes','name','team']);
assert.equal(roster[0].interests,'Interests 1');
assert.equal(roster[0].likes,'Likes 1');
assert.equal(roster[0].avoid,'Avoid 1');
assert.deepEqual((await call('status')).pending_roster,[]);
assert.equal(roster[0].email,'Organizer@company.example.com');
assert.equal(roster[1].team,'Team Alpha');
await actor(1);
assert.equal((await call('set_interest_limit',{max_interests:null})).max_interests,null);
await actor(8);
await call('profile',{...profile(8),interests:'Books, books, COFFEE, Coffee, games'});
await actor(1);await call('set_interest_limit',{max_interests:2});
await actor(8);assert.equal((await call('status')).profile.interests,'Books, books, COFFEE, Coffee, games');
await call('profile',{...profile(8),interests:'Books, books, COFFEE, Coffee'});
await call('profile',profile(8));
await actor(1);
await assert.rejects(call('draw'),/future reveal/);
assert.equal((await call('status')).phase,'signup');
const future=new Date(Date.now()+3600000).toISOString();
await actor(2);
await assert.rejects(call('draw'),/Organizer/);
await assert.rejects(call('set_reveal_at',{reveal_at:future}),/Organizer/);
await assert.rejects(q('select * from swipe_santa.matches'),/permission denied/);
await assert.rejects(q('select * from swipe_santa.profiles'),/permission denied/);
await actor(1);
for (const date of [null,'tomorrow','2027-12-25T10:00:00']) await assert.rejects(call('set_reveal_at',{reveal_at:date}),/valid reveal date/);
await assert.rejects(call('set_reveal_at',{reveal_at:'2020-01-01T00:00:00Z'}),/future reveal/);
assert.equal(Date.parse((await call('set_reveal_at',{reveal_at:future})).reveal_at),Date.parse(future));
await actor(2);
await call('profile',{...profile(2),likes:'Coffee and my one-off phrase PRIVATE-MARKER-842'});
await assert.rejects(q("select swipe_santa.poetic_clue('coffee','','example-seed')"),/permission denied/);
await q('reset role');
const preserved=async()=>({
  profiles:(await q("select to_jsonb(p)-'gift_poem' row from swipe_santa.profiles p order by user_id")).rows,
  event:(await q("select to_jsonb(e)-'reveal_at'-'clue_style' row from swipe_santa.event e order by id")).rows,
  matches:(await q("select * from swipe_santa.matches order by giver")).rows,
  teams:(await q("select * from swipe_santa.teams order by id")).rows,
  checkIns:(await q("select * from swipe_santa.check_ins order by user_id")).rows
});
const beforeBackfill=await preserved();
const storedPoems=await readFile(new URL('./stored_poems.sql',import.meta.url),'utf8');
await db.exec(storedPoems);
await db.exec(storedPoems);
assert.deepEqual(await preserved(),beforeBackfill,'Existing cards, event, matches, teams, and check-ins must be unchanged');
const easyClues=await readFile(new URL('./plain_language_poems.sql',import.meta.url),'utf8');
await db.exec(easyClues);
assert.deepEqual(await preserved(),beforeBackfill,'Clue refresh must leave existing cards, teams, matches and event untouched');
const firstRefresh=(await q('select user_id,gift_poem from swipe_santa.profiles order by user_id')).rows;
await db.exec(easyClues);
assert.deepEqual((await q('select user_id,gift_poem from swipe_santa.profiles order by user_id')).rows,firstRefresh);
const example=async(interests,wish,seed='sample')=>(await q('select swipe_santa.poetic_clue($1,$2,$3) as clue',[interests,wish,seed])).rows[0].clue;
const clearClue=await example('Reading, Badminton, Coffee','A bookmark, a mug, or chocolate. PRIVATE-MARKER-842');
assert.match(clearClue,/reading, coffee, badminton/);
assert.match(clearClue,/I’d love a bookmark, a mug or chocolates/);
assert(!clearClue.includes('PRIVATE-MARKER-842'));
for(const blank of ['',null,'   ','\n','n/a','Nothing specific','Surprise me']) {
  assert.match(await example('Reading',blank),/Surprise me with anything inspired by my interests/);
}
assert.match(await example('',null),/No wish list from me/);
assert.match(await example('Music','Something floral and woody'),/a floral or woody fragrance/);
assert.match(await example('Art','Tabel lamp'),/a small lamp/);
assert.match(await example('Reading','Any thing is fine!'),/Surprise me with anything inspired by my interests/);
const negatives=await example('Gaming','No chocolate, a mug, not coffee');
assert.match(negatives,/I’d love a mug/);
assert(!/chocolate|coffee/.test(negatives));
assert(!(await example('Gaming','me+coffee@private.test')).includes('coffee'));
const variantsNow=await Promise.all(Array.from({length:12},(_,i)=>example('Reading','bookmarks',String(i))));
assert(new Set(variantsNow).size>1);
console.log('PASS: clear gift clues, no-wish-list fallback, stable variation and privacy-preserving backfill.');
const stored=(await q('select user_id,gift_poem from swipe_santa.profiles')).rows;
assert.equal(stored.length,users.length);
assert(stored.every(x=>typeof x.gift_poem==='string' && !x.gift_poem.includes('PRIVATE-MARKER-842')));
await actor(2);
assert.equal((await call('status',{include_poems:true})).poems,undefined);
await assert.rejects(q('select gift_poem from swipe_santa.profiles'),/permission denied/);
await call('profile',{...profile(2),likes:'Plants and succulents'});
await q('reset role');
const changedPoem=(await q('select gift_poem from swipe_santa.profiles where user_id=$1',[uid(2)])).rows[0].gift_poem;
assert.notEqual(changedPoem,stored.find(x=>x.user_id===uid(2)).gift_poem);
await actor(2);
await call('profile',{...profile(2),likes:'Coffee and my one-off phrase PRIVATE-MARKER-842'});
await actor(1);
assert.equal((await call('status')).poems,undefined);
const anonymous=(await call('status',{include_poems:true})).poems;
assert.equal(anonymous.length,users.length);
assert(anonymous.every(p=>Object.keys(p).join(',')==='clue'));
assert.deepEqual(anonymous.map(p=>p.clue).sort(),stored.map(p=>p.gift_poem).sort());
await q('reset role');
const namedOrganizerPoems=await readFile(new URL('./organizer_named_poems.sql',import.meta.url),'utf8');
await db.exec(namedOrganizerPoems);
await db.exec(namedOrganizerPoems);
const eventBeforeStyle=(await q("select to_jsonb(e) as event from swipe_santa.event e")).rows;
const summaryMigration=await readFile(new URL('./gift_summary.sql',import.meta.url),'utf8');
await db.exec(summaryMigration);
await db.exec(summaryMigration);
assert.deepEqual((await q("select to_jsonb(e)-'clue_style' as event from swipe_santa.event e")).rows,eventBeforeStyle);
assert.deepEqual(await preserved(),beforeBackfill);
const summaryFixture=(await q("select swipe_santa.gift_summary('Coffee and Badminton, Member 2','a sunset lamp or an iPhone 17 Pro case, no chocolates, PRIVATE-MARKER-842') as summary")).rows[0].summary;
assert.deepEqual(summaryFixture,{interests:['coffee','badminton'],gifts:['sunset lamp','iPhone 17 Pro case']});
assert.deepEqual((await q("select swipe_santa.gift_summary('Books','  ') as summary")).rows[0].summary,{interests:['reading'],gifts:[]});
await actor(1);
const namedBeforeDraw=(await call('status')).roster;
assert.equal(namedBeforeDraw.length,users.length);
for(const p of namedBeforeDraw){
 const user=Number(p.name.split(' ').at(-1));
 assert.equal(p.gift_poem,stored.find(x=>x.user_id===uid(user)).gift_poem);
 assert(!('recipient' in p)&&!('giver' in p)&&!('team_id' in p));
}
await actor(2);
assert.equal((await call('status',{include_poems:true})).roster,undefined);
assert.equal((await call('status')).poems,undefined);
await actor(1);
const result=await call('draw'); // Single organizer action from signup.
assert.equal(result.phase,'drawn');
assert.deepEqual(Object.keys(result.match),['clue']);
assert.equal(result.assignments,undefined);
await assert.rejects(call('draw'),/cannot/);
await assert.rejects(call('lock'),/cannot/);
await assert.rejects(call('set_profile_edit_policy',{allow_profile_edits:false}),/locked/);
await assert.rejects(call('set_interest_limit',{max_interests:1}),/locked/);
await assert.rejects(call('rename_team',{team_id:teams[0].id,name:'Late rename'}),/locked/);
await assert.rejects(call('delete_team',{team_id:teams[0].id}),/locked/);
await assert.rejects(call('add_team',{name:'Late team'}),/locked/);
await assert.rejects(call('profile',{name:'change'}),/closed/);
await assert.rejects(call('assignments'),/sealed/);
await assert.rejects(call('reveal',{now:'2099-01-01T00:00:00Z'}),/sealed/);
await assert.rejects(call('set_reveal_at',{reveal_at:future}),/locked/);
// Inspect raw RPC responses under participant and organizer roles, not the DOM.
const poems=new Map();
for(const i of users){
 await actor(i);
 for(const op of ['status','check_in']){
  const s=await call(op,{reveal_at:'2020-01-01T00:00:00Z',now:'2099-01-01T00:00:00Z'});
  assert.equal(s.phase,'drawn');assert.equal(s.profile.name,'Member '+i);
  assert.deepEqual(Object.keys(s.match),['clue']);
  assert.match(s.match.clue,/^[A-Za-z]/);
  assert(s.match.clue.split('\n').length>=2);
  assert(!s.match.clue.includes('PRIVATE-MARKER-842'));
  assert.equal(s.assignments,undefined);
  if(poems.has(i))assert.equal(s.match.clue,poems.get(i));
  poems.set(i,s.match.clue);
  if(i!==1){
   assert.equal(s.roster,undefined);assert.equal(s.pending_roster,undefined);
   for(const other of users.filter(x=>x!==i)){
    assert(!JSON.stringify(s).includes('Member '+other));
    assert(!JSON.stringify(s).includes('Interests '+other));
   }
  }
 }
}
await actor(2);
await assert.rejects(call('reveal'),/Organizer/);
await assert.rejects(call('set_clue_style',{clue_style:'summary'}),/Organizer/);
await assert.rejects(q("select swipe_santa.gift_summary('coffee','')"),/permission denied/);
assert.deepEqual(Object.keys((await call('status',{clue_style:'summary'})).match),['clue']);
await actor(1);
assert.equal((await call('status')).clue_style,'poem');
await assert.rejects(call('set_clue_style',{clue_style:'raw'}),/Choose Poem/);
const styleChange=await call('set_clue_style',{clue_style:'summary'});
assert.equal(styleChange.clue_style,'summary');
assert.deepEqual(Object.keys(styleChange.match),['summary']);
assert.equal(styleChange.assignments,undefined);
for(const i of users.filter(x=>x!==1)){
 await actor(i);
 for(const op of ['status','check_in']){
  const x=await call(op,{clue_style:'poem'});
  assert.deepEqual(Object.keys(x.match),['summary']);
  assert.deepEqual(Object.keys(x.match.summary).sort(),['gifts','interests']);
  assert.equal(x.roster,undefined);
  assert.equal(x.assignments,undefined);
  assert(!JSON.stringify(x.match).match(/Member |PRIVATE-MARKER|Likes |example|Interests |Avoid /));
 }
}
await actor(1);
assert.deepEqual((await call('set_clue_style',{clue_style:'poem'})).match,{clue:poems.get(1)});
console.log('PASS: organizer-only clue settings, specific gift summaries, and no identity leaks before reveal.');
// Legacy draws may schedule once without rerunning. They are fail-closed until set.
await q('reset role');
const original=(await q('select count(*)::int n from swipe_santa.matches')).rows[0].n;
assert.equal(original,users.length);
await q('update swipe_santa.event set reveal_at=null');
await actor(1);
assert.deepEqual(Object.keys((await call('status')).match),['clue']);
await assert.rejects(call('assignments'),/sealed/);
await call('set_reveal_at',{reveal_at:future});
await assert.rejects(call('set_reveal_at',{reveal_at:future}),/locked/);
// Simulate time elapsing without a browser or admin reveal action.
await q('reset role');
await q("update swipe_santa.event set reveal_at=clock_timestamp()-interval '1 second'");
await actor(1);
assert.equal((await call('status')).phase,'revealed');
await assert.rejects(call('set_reveal_at',{reveal_at:future}),/locked/);
const named=(await call('status',{include_poems:true})).poems;
assert(named.every(p=>p.name&&p.clue&&!('giver' in p)));
assert.deepEqual(named.map(p=>p.name).sort(),users.map(i=>'Member '+i).sort());
for(const entry of named){
 const id=Number(entry.name.split(' ').at(-1));
 assert.equal(entry.clue,stored.find(x=>x.user_id===uid(id)).gift_poem);
}
const pairs=(await call('assignments')).assignments;
assert.equal(pairs.length,users.length);
assert.equal(new Set(pairs.map(x=>x.recipient)).size,users.length);
for(let index=0;index<pairs.length;index++){
 const p=pairs[index], giver=users[index], recipient=Number(p.recipient.split(' ').at(-1));
 assert.deepEqual(Object.keys(p).sort(),['giver','recipient']);
 assert.equal(p.giver,'Member '+giver);
 assert.notEqual(teamByPlayer.get(giver),teamByPlayer.get(recipient));
 await actor(giver);const s=await call('status');
 assert.equal(s.match.name,p.recipient);
 assert.equal(s.match.interests,'Interests '+recipient);
 assert.equal(poems.get(giver),stored.find(x=>x.user_id===uid(recipient)).gift_poem);
 if(recipient===2)assert.match(s.match.likes,/PRIVATE-MARKER-842/);
 assert.deepEqual(Object.keys(s.match).sort(),['avoid','interests','likes','name']);
 assert.equal(s.assignments,undefined);
}
await actor(2);await assert.rejects(call('assignments'),/Organizer/);
console.log('PASS: role isolation, profile settings, atomic cross-team assignment, only stored anonymous poems before reveal, legacy draw scheduling, automatic reveal and per-giver access.');
await db.close();
