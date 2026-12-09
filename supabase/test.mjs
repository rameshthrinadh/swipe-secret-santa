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
await actor(2);assert.equal((await call('status')).teams.length,3);
await assert.rejects(call('profile',{...profile(2),team_id:'not an option'}),/Pick your team/);
for(const i of users){
 await actor(i);
 await call('profile',{...profile(i),team_id:i===3?teams[0].id:profile(i).team_id});
 assert.equal((await call('status')).match,null);
}
await actor(1);await assert.rejects(call('lock'),/more than half/);
await actor(3);await call('profile',profile(3));
await actor(1);const roster=(await call('status')).roster;
assert.equal(roster.length,5);
assert.deepEqual(Object.keys(roster[0]).sort(),['email','joined_at','name','team']);
assert.equal(roster[0].email,'Organizer@company.example.com');
assert.equal(roster[1].team,'Team A');
await call('lock');await assert.rejects(call('add_team',{name:'Late team'}),/locked/);await assert.rejects(call('profile',{name:'change'}),/closed/);await call('draw');await assert.rejects(call('draw'),/cannot/);await assert.rejects(call('assignments'),/sealed/);
const hints=new Map();for(const i of users){
 await actor(i);const s=await call('status');
 assert.equal(s.profile.name,'Member '+i);
 assert.deepEqual(Object.keys(s.match).sort(),['avoid','interests','likes']);
 assert.notEqual(s.match.interests,'Interests '+i);
 assert.notEqual(teamByPlayer.get(i),teamByPlayer.get(Number(s.match.interests.split(' ').at(-1))));hints.set(i,s.match.interests);
 if(i!==1)assert.equal(s.roster,undefined);
}
assert.equal(new Set(hints.values()).size,5);
await actor(2);await assert.rejects(call('reveal'),/Organizer/);
await actor(1);await call('reveal');
const pairs=(await call('assignments')).assignments;
assert.equal(pairs.length,5);
assert.equal(new Set(pairs.map(x=>x.recipient)).size,5);
for(let index=0;index<pairs.length;index++){
 const p=pairs[index];
 assert.deepEqual(Object.keys(p).sort(),['giver','recipient']);
 assert.equal(p.giver,'Member '+users[index]);
 assert.equal(p.recipient,hints.get(users[index]).replace('Interests','Member'));
}
await actor(2);await assert.rejects(call('assignments'),/Organizer/);
for(const i of users){await actor(i);const s=await call('status');assert.equal(s.match.name,hints.get(i).replace('Interests','Member'));assert.equal(s.match.email,undefined);assert.equal(s.assignments,undefined);}
console.log('PASS: company verification, verified organizer allowlist, isolated roster, no direct table access, signup, team creation, unbalanced roster rejection, unique cross-team draw, irreversible lock, anonymous hints, per-giver reveal, organizer-only assignments after reveal');
await db.close();
