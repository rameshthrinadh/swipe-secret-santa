import { letterHeading, confirmSealedLetter, flyLetter } from './santa-letter.js';
import { createClient } from '@supabase/supabase-js';
import { url, key, companyDomain } from './config.js';
import { setupPlayground } from './playground.js';
import { suggestedInterests, ideasFor } from './gift-ideas.js';
import { filterRoster, rosterCsv, poemTemplateCsv } from './roster-export.js';
import { poemImport, bulkTeammateEdits, CSV_LIMIT_BYTES } from './bulk-teammates.js';
import { bulkGiftGrid, bulkGenderGrid } from './bulk-editor.js';
import { matchNoticeMarkup } from './match-notice.js';
import { summaryMarkup } from './gift-summary.js';
import { animateMysteryLetter } from './mystery-letter.js';
import { swapPreview, swapComparisonMarkup, compatibleSwaps } from './recipient-swap.js';

// Let Supabase use browser storage so sign-in survives closing a tab.
const auth = url && key ? createClient(url,key,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}) : null;
const el = id => document.getElementById(id);
const panel=el('app'), notice=el('notice'), hero=document.querySelector('.hero');
const { tone, shake, reduce } = setupPlayground();
const mail=el('mailDialog'), adminPage=el('adminPage'), adminPanel=el('adminApp'), world=el('world');
const adminButton=el('openAdmin'), bulkDialog=el('bulkTeammatesDialog');
let mailMode='exchange';
function openGiftSection(mode){
 if(mode!==mailMode&&dirty){
  if(!window.confirm('Leave without saving your gift clues?'))return;
  dirty=false;
 }
 const animate=mode==='recipient'&&(!mail.open||mailMode!==mode);
 mailMode=mode;
 note('',false);render();
 if(!mail.open)mail.showModal();
 if(animate)animateMysteryLetter(mail,reduce);
 refresh();
}
el('openMail').addEventListener('click',()=>openGiftSection('exchange'));
el('openRecipient').addEventListener('click',()=>openGiftSection('recipient'));
adminButton.addEventListener('click',()=>{
 if(data?.admin!==true)return;
 history.pushState(null,'','#organizer');
 syncAdmin();renderOrganizer(data);el('adminTitle').focus();refresh();
});
el('closeAdmin').addEventListener('click',()=>{
 if(adminDirty&&!window.confirm('Leave without saving your settings?'))return;
 adminDirty=false;teamEdit=null;rosterEdit=null;teammateEdit=null;
 const u=new URL(location.href);u.hash='';history.pushState(null,'',u);syncAdmin();adminButton.focus();
});
window.addEventListener('popstate',()=>{syncAdmin();if(!adminPage.hidden)renderOrganizer(data)});


if(new URLSearchParams(location.search).has('code') || new URLSearchParams(location.search).has('error_description')){
 try{if(sessionStorage.getItem('santa-return-to-recipient')==='1')mailMode='recipient';sessionStorage.removeItem('santa-return-to-recipient')}catch{}
 mail.showModal();
}
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const googleName=()=>{
 const metadata=session?.user?.user_metadata;
 return [metadata?.full_name,metadata?.name].find(v=>typeof v==='string'&&v.trim())?.trim().slice(0,70)??'';
};
const btn=(id,label)=>'<button class="button primary" id="'+id+'">'+label+'</button>';
const date=s=>s?new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(s))+' IST':'';
const money=n=>n?new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n):'';
const localDate=s=>s?new Date(new Date(s).getTime()+330*60000).toISOString().slice(0,16):'';
const indianIso=s=>new Date(s+'+05:30').toISOString();
let session, data, opened=false, sawName=false, working=false, dirty=false, revision=0;
let swapFeedback='';
let adminTab='overview', adminDirty=false, teammatesFilter='', assignments=null, assignmentVersion=null, assignmentChangesEnabled=false, assignmentPending=false, assignmentError=false;
let profileNeedsConfirmation=false;
let teamEdit=null, checkedInUser=null, rosterStatus='all', rosterEdit=null, teammateEdit=null;
let bulkDirty=false, bulkTrigger=null;
const interestOptions=suggestedInterests;
let giftFilter='all';
const interestKey=value=>value.trim().replace(/\s+/g,' ').toLowerCase();
const chosenInterests=v=>v.split(',').map(x=>x.trim()).filter(Boolean);
const interestCount=v=>new Set(chosenInterests(v).map(interestKey)).size;

function note(t='',admin=!adminPage.hidden){(admin?(bulkDialog.open?el('bulkEditorStatus'):el('adminNotice')):notice).textContent=t}
function syncAdmin(){
 const visible=!!session&&data?.admin===true;
 adminButton.hidden=!visible;
 const show=visible&&location.hash==='#organizer';
 if(show&&mail.open)mail.close();
 if(!show&&bulkDialog.open)closeBulkEditor(true,false);
 adminPage.hidden=!show;
 world.hidden=show;
 if(!visible){adminPanel.replaceChildren();assignments=null;assignmentPending=false;assignmentError=false;adminDirty=false;adminTab='overview';teammatesFilter='';teamEdit=null;rosterStatus='all';rosterEdit=null;teammateEdit=null}

}
function enableActions(disabled){
 for(const root of [panel,adminPanel,bulkDialog]) root.querySelectorAll('button').forEach(x=>x.disabled=disabled);
}
const act = async (op,payload={})=>{
 const {data:x,error}=await auth.rpc('swipe_santa_v1',{op,payload});
 if(error)throw error;
 return x;
};
const click=(id,fn)=>el(id)?.addEventListener('click',fn);
const submit=(id,fn)=>el(id)?.addEventListener('submit',e=>{e.preventDefault();fn(Object.fromEntries(new FormData(e.currentTarget)))});
async function change(op,payload={},message=''){
 if(working)return;
 working=true;
 const request=++revision, isAdmin=!adminPage.hidden;
 enableActions(true);
 try{
  const next=await act(op,payload);
  if(request!==revision)return;
  if(op==='profile'){await flyLetter(mail,reduce);if(request!==revision)return;profileNeedsConfirmation=false}
  if(op==='swap_recipients')swapFeedback=message;
  data=next;if(isAdmin){adminDirty=false;if(op==='rename_team')teamEdit=null;if(op==='set_pending_interests')rosterEdit=null;if(op==='edit_teammate')teammateEdit=null;if(op==='bulk_teammate_details')closeBulkEditor(true,false);if(op==='swap_recipients'||op==='reshuffle'){assignments=null;assignmentVersion=null}}else dirty=false;note(message,isAdmin);render();if(op==='bulk_teammate_details')el(bulkTrigger)?.focus();if(op==='profile')el('savedGiftTitle')?.focus();
 }catch(e){
  if(request===revision){
   if(op==='profile'&&e.message==='Confirm your letter before saving without edits.')profileNeedsConfirmation=true;
   if(op==='profile'&&e.message==='Your gift card is saved and editing is turned off.'){
    try{const latest=await act('status');if(request===revision){data=latest;dirty=false;render()}}catch{}
   }
   if(request===revision){
    note(e.message||'That didn’t work. Try again.',isAdmin);
    if(op==='swap_recipients'&&el('swapStatus'))el('swapStatus').textContent=e.message||'Swap failed. Refresh assignments and try again.';
   }
  }
 }
 finally{if(request===revision){working=false;enableActions(false);if(isAdmin&&op==='add_team'&&!adminDirty)renderOrganizer(data)}}
}
function savedGiftCard(profile){
 if(profile.included_without_clues)return '<div class="sealedNote"><strong>You’re in the draw.</strong><p>You haven’t saved a gift clue card.</p></div>';
 return '<article class="letterPaper savedGiftCard" aria-labelledby="savedGiftTitle" id="savedGiftTitle" tabindex="-1">'+letterHeading('SENT & SEALED')+'<p>My name is <strong>'+safe(profile.name)+'</strong>.</p><section><h4>A few things I love</h4><p>'+safe(profile.interests)+'</p></section><section><h4>If you’re looking for gift ideas</h4><p>'+safe(profile.likes)+'</p></section><section><h4>One little thing to skip</h4><p>'+safe(profile.avoid||'Nothing comes to mind!')+'</p></section><p class="letterSignoff">Happy gifting,<br><strong>'+safe(profile.name)+'</strong></p></article>';
}
function render(){
 mail.classList.remove('letterMode');
 el('exchangeHeading').textContent=mailMode==='recipient'?'My Mystery Match':'My Letter to Santa';
 el('phaseHelp').textContent=mailMode==='recipient'?'Your Secret Santa assignment.':'A little mystery for Swipe teammates.';
 el('logout').hidden=!session;
 syncAdmin();
 if(!auth){panel.innerHTML='<h3>The elves are setting up.</h3><p>The gift exchange isn’t connected yet. The winter village is open.</p>';return}
 if(!session){
  panel.innerHTML='<span class="tag">SWIPE ONLY</span><h3>Hey, Santa.</h3><p>Use your <strong>@'+safe(companyDomain)+'</strong> Google account to get in.</p>'+btn('login','Continue with Google');
  click('login',async()=>{note();el('login').disabled=true;try{if(mailMode==='recipient')sessionStorage.setItem('santa-return-to-recipient','1');else sessionStorage.removeItem('santa-return-to-recipient')}catch{}const {error}=await auth.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/',queryParams:{hd:companyDomain,prompt:'select_account'}}});if(error){note(error.message);el('login').disabled=false}});
  return;
 }
 if(!data){panel.innerHTML='<h3>Checking your sign-in.</h3><p>Only Swipe Google accounts can join.</p>'+btn('retry','Try again');click('retry',refresh);return}
 const d=data,p=d.profile,m=d.match, teams=Array.isArray(d.teams)?d.teams:[];
 const phaseName={setup:'COMING SOON',signup:'SIGNUPS OPEN',locked:'SIGNUPS CLOSED',drawn:'MATCHES SEALED',revealed:'NAMES REVEALED'};
 el('phaseHelp').textContent=[d.exchange_at?'Exchange: '+date(d.exchange_at):'A little mystery for Swipe teammates.',d.budget?'Budget: '+money(d.budget):''].filter(Boolean).join(' · ');
 let h='<span class="tag">'+phaseName[d.phase]+'</span>';
 if(mailMode==='exchange'){
 if(d.phase==='setup'){h+='<h3>The elves are setting up.</h3><p>Check back when signups open.</p>'}
 if(p&&d.allow_profile_edits===false&&['signup','locked'].includes(d.phase)){
  mail.classList.add('letterMode');h=savedGiftCard(p);
 }else if(d.phase==='signup'&&new Date(d.signup_at)>new Date()&&teams.length<2){
  h+='<h3>Team list coming soon.</h3><p>Once the organizer adds at least two teams, you can pick yours and save your clues.</p>'+btn('refresh','Check again');
 } else if(d.phase==='signup'&&new Date(d.signup_at)>new Date()){
  const options=teams.map(team=>'<option value="'+safe(team.id)+'"'+(p?.team_id===team.id?' selected':'')+'>'+safe(team.name)+'</option>').join('');
  mail.classList.add('letterMode');
  h='<form id="profile" class="letterPaper">'+letterHeading(p?'EDIT YOUR LETTER':'WRITE TO SANTA')+'<div class="letterIdentity"><label>My name is<input name="name" aria-label="Your name" maxlength="70" required value="'+safe(p?.name??googleName())+'"></label><label>I’m on team<select name="team_id" aria-label="Your team" required><option value="">Pick your team</option>'+options+'</select></label></div><fieldset class="interestPicker"><legend>A few things I love</legend><div class="row interestChoices">'+interestOptions.map(k=>'<button class="chip" type="button" aria-pressed="false" aria-label="'+safe(k)+'" data-chip="'+safe(k)+'">'+safe(k)+'</button>').join('')+'</div><label for="interests">Your interests</label><input id="interests" aria-describedby="interestLimitHint" name="interests" maxlength="300" required value="'+safe(p?.interests??d.draft_interests)+'" placeholder="Pick a few or write your own"><small>Separate your own ideas with commas.</small>'+(!p&&d.draft_interests?'<small>Your organizer suggested these interests. Edit or remove them before saving.</small>':'')+'<small id="interestLimitHint" aria-live="polite"></small></fieldset><label>If you’re looking for gift ideas…<textarea name="likes" maxlength="600" required placeholder="A cozy read, good coffee, a little desk plant…">'+safe(p?.likes)+'</textarea></label><label>One little thing to skip <small>(optional)</small><textarea name="avoid" maxlength="400" placeholder="Something you’d rather not receive">'+safe(p?.avoid)+'</textarea></label><p class="letterSignoff">Happy gifting,<br><strong id="letterSignature">'+safe(p?.name??googleName())+'</strong></p><div class="letterFooter"><small>Signups close '+safe(date(d.signup_at))+'. No links or contact details, please.'+(d.allow_profile_edits===false?' Once sent, this letter can’t be edited.':'')+'</small><button class="button primary">Save my clues</button></div></form>';
 } else if(d.phase==='signup'||d.phase==='locked'){
  h+='<h3>'+ (p?'Your clues are tucked away.':'Signups are closed.')+'</h3><p>'+ (p?'Check back after the draw.':'You don’t have a saved gift card.')+'</p>'+btn('refresh','Check again');
 }
 if(d.phase==='drawn'||d.phase==='revealed'){
  if(p){mail.classList.add('letterMode');h=savedGiftCard(p)+btn('viewRecipient','My Mystery Match')}
  else h+='<h3>No saved gift card.</h3><p>The signup list is closed.</p>';
 }
 }else if(d.phase==='drawn'&&p){
  if(d.clues_visible===false){h+='<div class="sealedNote"><strong>Gifts are assigned.</strong><p>'+(d.clues_at?'Anonymous gift clues open '+safe(date(d.clues_at))+'.':'Your organizer hasn’t scheduled the clue release yet.')+'</p></div>'+btn('refresh','Check again')}
  else {
  if(m?.summary){
   mail.classList.add('letterMode');
   h+=summaryMarkup(m.summary);
  }else if(typeof m?.clue==='string'&&m.clue.trim()){
   mail.classList.add('letterMode');
   h+='<article class="letterPaper" aria-label="Anonymous gift clues">'+letterHeading('A CLUE FROM YOUR RECIPIENT')+m.clue.split(/\n\n/).map(stanza=>'<p>'+stanza.split('\n').map(safe).join('<br>')+'</p>').join('')+'<p class="letterSignoff">Thank you,<br><strong>'+safe(d.match_clue_signoff||'Your mystery elf')+'</strong></p></article>';
  }
  h+=matchNoticeMarkup(d.match_notice,safe)+btn('refresh','Check again');
  }
 }else if(d.phase==='revealed'){
  if(!m)h+='<h3>No match this time.</h3><p>You had to save your clues before the draw to join.</p>';
  else if(!opened)h+='<div class="gift" id="parcel"><span class="giftIcon" aria-hidden="true">🎁</span><h3>Special delivery.</h3><p>Drag the ribbon or press the button to open it.</p>'+btn('unwrap','Pull the ribbon')+'</div>';
  else {
   h+='<h3>'+(sawName&&m.name?'You’re gifting to '+safe(m.name)+'.':'Your mystery match.')+'</h3>';
   if(d.phase==='revealed'&&!sawName)h+='<div class="frost" id="frost" aria-hidden="true">❄ &nbsp; Wipe here to reveal the name &nbsp; ❄</div>'+btn('revealName','Reveal name');
   h+='<div class="details">'+[['Interests',m.interests],['Would love',m.likes],['Avoid',m.avoid]].filter(k=>k[1]).map(k=>'<section><strong>'+k[0]+'</strong>'+safe(k[1])+'</section>').join('')+'</div>'+giftIdeasMarkup(m.interests);
  }
 }else if(d.phase==='drawn')h+='<h3>No match this time.</h3><p>You had to save a gift card before the draw to join.</p>';
 else h+='<h3>No assignment yet.</h3><p>Check back after the organizer assigns gifts.</p>'+btn('refresh','Check again');
 if(mailMode==='exchange'&&d.own_clue_signoff&&d.clue_signoff_lines){
  h+='<details class="sealedNote"><summary>Choose your Secret Santa sign-off</summary><p>Optional. Only your assigned gifter sees this line on the anonymous poem. It doesn’t change your saved letter.</p><form id="clueSignoffChoiceForm" class="form"><label>Your sign-off<select name="choice">'+['elf','snow_gal','snow_guy'].map(key=>'<option value="'+key+'"'+(d.own_clue_signoff===key?' selected':'')+'>'+safe(d.clue_signoff_lines[key])+'</option>').join('')+'</select></label><div><button class="button primary">Save sign-off</button></div></form></details>';
 }
 if(!adminDirty)renderOrganizer(d);
 if(dirty)return;
 panel.innerHTML=h;
 const interestField=el('interests'), chips=[...panel.querySelectorAll('[data-chip]')];
 const limit=d.max_interests;
 const hint=el('interestLimitHint');
 function updateChips(){
  if(!interestField)return;
  const selected=new Set(chosenInterests(interestField.value).map(interestKey));
  const count=selected.size, over=limit!=null&&count>limit;
  chips.forEach(b=>{
   const picked=selected.has(interestKey(b.dataset.chip));
   b.setAttribute('aria-pressed',String(picked));
   b.setAttribute('aria-disabled',String(!picked&&limit!=null&&count>=limit));
  });
  interestField.setCustomValidity(over?'Choose no more than '+limit+' interests.':count===0?'Add at least one interest.':'');
  if(hint)hint.textContent=limit==null?count+' selected':count+' of '+limit+' selected'+(over?' · Remove '+(count-limit)+' to save.':'');
 }
 chips.forEach(b=>b.addEventListener('click',()=>{
  const list=chosenInterests(interestField.value),key=interestKey(b.dataset.chip);
  const removing=list.some(v=>interestKey(v)===key);
  if(!removing&&limit!=null&&interestCount(interestField.value)>=limit){
   if(hint)hint.textContent='Limit reached. Remove an interest to add another.';
   return;
  }
  const next=(removing?list.filter(v=>interestKey(v)!==key):list.concat(b.dataset.chip)).join(', ');
  if(next.length<=300){interestField.value=next;dirty=true;updateChips()}
 }));
 interestField?.addEventListener('input',updateChips);
 updateChips();
 el('giftIdeaFilter')?.addEventListener('change',e=>{
  giftFilter=e.target.value;
  el('giftIdeaItems').innerHTML=giftIdeaList(ideasFor(m?.interests),giftFilter);
 });
 panel.querySelectorAll('input,textarea,select').forEach(x=>x.addEventListener('input',()=>dirty=true));
 el('profile')?.elements.namedItem('name')?.addEventListener('input',e=>{el('letterSignature').textContent=e.target.value.trim()||'Your name'});
 submit('profile',async p=>{
  if(working||document.querySelector('.sealDialog[open]'))return;
  const mustConfirm=d.allow_profile_edits===false||profileNeedsConfirmation;
  if(mustConfirm&&!await confirmSealedLetter())return;
  change('profile',{...p,confirm_read_only:mustConfirm},'Your letter is on its way.');
 });
 submit('clueSignoffChoiceForm',p=>change('set_self_clue_signoff',{choice:p.choice},'Your sign-off is saved.'));
 click('viewRecipient',()=>openGiftSection('recipient'));
 click('refresh',()=>refresh(true));
 const unwrap=()=>{if(opened)return;opened=true;el('parcel')?.classList.add('opening');tone(523);setTimeout(render,reduce?0:480)};
 click('unwrap',unwrap);
 const parcel=el('parcel');let start=null;
 parcel?.addEventListener('pointerdown',e=>{start=e.clientX;});
 parcel?.addEventListener('pointerup',e=>{if(start!==null&&Math.abs(e.clientX-start)>40)unwrap();start=null});
 const show=()=>{if(!m?.name||sawName)return;sawName=true;hero.classList.add('celebrate');shake();tone(660);render()};
 click('revealName',show);
 const frost=el('frost');let wiped=0,frostX=null;
 frost?.addEventListener('pointerdown',e=>{frostX=e.clientX;frost.setPointerCapture(e.pointerId)});
 frost?.addEventListener('pointermove',e=>{if(frostX===null)return;wiped+=Math.abs(e.clientX-frostX);frostX=e.clientX;frost.style.setProperty('--frost',String(Math.max(0,.7-wiped/320)));if(wiped>220)show()});
 for(const name of ['pointerup','pointercancel'])frost?.addEventListener(name,()=>{frostX=null});
}
function giftIdeaList(categories,filter){
 const selected=filter==='all'?categories:categories.filter(([name])=>name===filter);
 return selected.flatMap(([name,,ideas])=>ideas.map(idea=>'<li><strong>'+safe(idea)+'</strong><small>'+safe(name)+'</small></li>')).join('');
}
function giftIdeasMarkup(interests){
 const categories=ideasFor(interests);
 if(!categories.length)return '<section class="ideaBox"><h4>Gift ideas</h4><p>No suggested categories match these clues. Start with their wish list above.</p></section>';
 if(!categories.some(([name])=>name===giftFilter))giftFilter='all';
 return '<section class="ideaBox"><h4>Gift ideas</h4><p>Starter ideas based on the clues. Check their wish list, avoid list, and budget.</p><label>Filter by interest<select id="giftIdeaFilter"><option value="all">All matching interests</option>'+categories.map(([name])=>'<option'+(giftFilter===name?' selected':'')+'>'+safe(name)+'</option>').join('')+'</select></label><ul id="giftIdeaItems" class="ideaGrid" aria-live="polite">'+giftIdeaList(categories,giftFilter)+'</ul></section>';
}
const tabs=[...adminPage.querySelectorAll('[data-tab]')];
function selectAdminTab(tab,focus=false){
 if(data?.admin!==true||adminPage.hidden||working)return;
 if(tab===adminTab){if(focus)el('adminTab-'+tab)?.focus();return}
 if(adminDirty&&!window.confirm('Switch tabs without saving your settings?'))return;
 adminDirty=false;teamEdit=null;rosterEdit=null;teammateEdit=null;adminTab=tab;note('',true);renderOrganizer(data);
 if(focus)el('adminTab-'+tab)?.focus();
 if(tab==='poems')refresh();
}
tabs.forEach((button,index)=>{
 button.addEventListener('click',()=>selectAdminTab(button.dataset.tab));
 button.addEventListener('keydown',event=>{
  const to={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
  if(to===undefined)return;
  event.preventDefault();selectAdminTab(tabs[to].dataset.tab,true);
 });
});
const genderChoices=[['','Not set'],['woman','Woman'],['man','Man'],['non_binary','Non-binary'],['other','Other'],['prefer_not_to_say','Prefer not to say']];
const genderName=v=>genderChoices.find(([id])=>id===(v??''))?.[1]??'Not set';
const genderOptions=v=>genderChoices.map(([id,label])=>'<option value="'+id+'"'+(id===(v??'')?' selected':'')+'>'+label+'</option>').join('');
function downloadCsv(filename,csv){
 const file=new Blob([csv],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(file),link=document.createElement('a');
 link.href=url;link.download=filename;
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function rosterRows(people,filter,status='all',canDraft=false,canEdit=false,teams=[]){
 const visible=filterRoster(people,filter,status);
 return visible.length?visible.map(person=>{
  const card=person.saved?'<details class="rosterCard"><summary>View gift card</summary><dl><dt>Interests</dt><dd>'+safe(person.interests||'Not listed')+'</dd><dt>Gifts they’d love</dt><dd>'+safe(person.likes||'Not listed')+'</dd><dt>Things to avoid</dt><dd>'+safe(person.avoid||'None listed')+'</dd>'+(person.gift_poem?'<dt>'+(person.custom_poem?'Custom poem':'Clue poem')+'</dt><dd>'+safe(person.gift_poem).replaceAll('\n','<br>')+'</dd>':'')+'</dl></details>':(person.draft_interests?'<span class="muted">Draft: '+safe(person.draft_interests)+'</span>':'<span class="muted">Not yet saved</span>')+(canDraft&&person.user_id?'<br><button type="button" class="quiet" data-draft-interests="'+safe(person.user_id)+'" aria-label="Edit interests for '+safe(person.name)+'">Edit interests</button>':'');
  const teamCell=!person.saved&&person.user_id&&teams.length?'<form data-pending-team="'+safe(person.user_id)+'"><label class="srOnly">Team for '+safe(person.name)+'</label><select aria-label="Team for '+safe(person.name)+'" name="team_id" required><option value="">Select team</option>'+teams.map(t=>'<option value="'+safe(t.id)+'"'+(t.id===person.team_id?' selected':'')+'>'+safe(t.name)+'</option>').join('')+'</select> <button type="submit" class="quiet">Save team</button></form>':safe(person.team||'Not selected');
  return '<tr><th scope="row">'+safe(person.name)+'</th><td>'+safe(person.email)+'</td><td>'+teamCell+ '</td><td>'+safe(genderName(person.gender))+'</td><td><span class="rosterStatus '+(person.saved?'saved':'pending')+'">'+(person.included_without_clues?'Included · no saved clues':person.saved?'Saved':'Pending')+'</span></td><td>'+card+(!person.saved&&person.custom_poem?'<details class="rosterCard"><summary>View custom poem</summary><p>'+safe(person.custom_poem).replaceAll('\n','<br>')+'</p></details>':'')+(canEdit&&person.saved&&person.user_id?'<br><button type="button" class="quiet" data-edit-teammate="'+safe(person.user_id)+'">Edit details</button>':'')+'</td><td>'+safe(date(person.joined_at))+'</td></tr>';
 }).join(''):'<tr><td colspan="7">'+(people.length?'No teammates match those filters.':'No sign-ins or saved gift cards yet.')+'</td></tr>';
}
async function loadAssignments(){
 if(assignmentPending||data?.admin!==true||!['drawn','revealed'].includes(data.phase)||adminPage.hidden||adminTab!=='assignments')return;
 const actor=session.user.id;
 assignmentPending=true;assignmentError=false;
 try{
  const result=await act('clues_visible' in data?'assignment_admin':'assignments');
  if(session?.user.id!==actor||data?.admin!==true)return;
  assignments=Array.isArray(result?.assignments)?result.assignments:[];
  assignmentVersion=result?.draw_version??null;
  assignmentChangesEnabled=result?.can_swap===true;
 }catch{
  if(session?.user.id!==actor||data?.admin!==true)return;
  assignmentError=true;
 }finally{
  if(session?.user.id===actor&&data?.admin===true){
   assignmentPending=false;
   if(adminTab==='assignments'&&!adminPage.hidden)renderOrganizer(data);
  }
 }
}

function closeBulkEditor(force=false,restore=true){
 if(!bulkDialog.open)return;
 if(!force&&(working||(bulkDirty&&!window.confirm('Discard unsaved teammate edits?'))))return;
 bulkDialog.close();
 bulkDialog.replaceChildren();
 bulkDirty=false;adminDirty=false;
 if(restore)el(bulkTrigger)?.focus();
}
bulkDialog.addEventListener('cancel',e=>{e.preventDefault();closeBulkEditor()});

function openBulkEditor(roster,trigger){
 if(working||bulkDialog.open||(adminDirty&&!window.confirm('Discard unsaved teammate edits?')))return;
 rosterEdit=null;teammateEdit=null;adminDirty=false;bulkDirty=false;bulkTrigger=trigger;
 note('',true);renderOrganizer(data);
 bulkDialog.innerHTML='<form id="bulkTeammatesForm" class="bulkEditorForm">'
  +'<header class="bulkEditorHeader"><div><h2 id="bulkEditorTitle" tabindex="-1">Bulk edit teammates</h2><p>Scroll across to see all CSV columns. Names stay pinned.</p></div><button type="button" id="closeBulkEditor" class="quiet">Close</button></header>'
  +'<div class="bulkEditorTools"><div class="bulkEditorViews" role="group" aria-label="Editor view"><button type="button" id="bulkViewGifts" class="quiet" aria-pressed="true">Gift details</button><button type="button" id="bulkViewGender" class="quiet" aria-pressed="false">Gender</button></div>'
  +'<div id="bulkPoemTools" class="bulkPoemImport"><label>Upload poems (CSV)<input id="poemCsv" type="file" accept=".csv,text/csv,text/plain" aria-describedby="poemCsvHelp"></label><button type="button" class="quiet" id="downloadPoemTemplate">Download CSV template</button><button type="button" class="quiet" id="jumpToPoems">Jump to custom poems</button><small id="poemCsvHelp">Match by work email. Review the import, then save. Keep poems anonymous.</small></div></div>'
  +'<div id="bulkGiftScroll" class="bulkEditorScroll" tabindex="0" role="region" aria-label="Gift details, scroll horizontally and vertically">'+bulkGiftGrid(roster,safe,date)+'</div>'
  +'<div id="bulkGenderScroll" class="bulkEditorScroll" tabindex="0" role="region" aria-label="Gender editor" hidden>'+bulkGenderGrid(roster,safe,genderOptions)+'</div>'
  +'<footer class="bulkEditorFooter"><div><small id="bulkResetHint">Clear a custom poem and save to use the generated clue.</small><p id="bulkEditorStatus" role="status"></p></div><div class="row"><button type="button" class="quiet" id="cancelBulkTeammates">Cancel</button><button class="button primary">Save changes</button></div></footer></form>';
 bulkDialog.showModal();
 adminDirty=true;el('bulkEditorTitle').focus();
 for(const id of ['closeBulkEditor','cancelBulkTeammates'])click(id,()=>closeBulkEditor());
 function setMode(gender){
  el('bulkGiftScroll').hidden=gender;el('bulkGenderScroll').hidden=!gender;
  el('bulkPoemTools').hidden=gender;el('bulkResetHint').hidden=gender;
  el('bulkViewGifts').setAttribute('aria-pressed',String(!gender));el('bulkViewGender').setAttribute('aria-pressed',String(gender));
 }
 click('bulkViewGifts',()=>setMode(false));click('bulkViewGender',()=>setMode(true));
 click('jumpToPoems',()=>{
  const scroll=el('bulkGiftScroll'),header=scroll.querySelector('thead th:nth-child(9)'),name=scroll.querySelector('thead th:first-child');
  if(header&&name)scroll.scrollLeft+=header.getBoundingClientRect().left-scroll.getBoundingClientRect().left-name.getBoundingClientRect().width;
 });
 click('downloadPoemTemplate',()=>downloadCsv('swipe-secret-santa-custom-poems.csv',poemTemplateCsv(roster)));
 el('bulkTeammatesForm').addEventListener('input',e=>{if(e.target.id!=='poemCsv')bulkDirty=true});
 el('poemCsv').addEventListener('change',async e=>{
  const input=e.currentTarget,file=input.files?.[0];
  if(!file||working)return;
  input.value='';
  const revisionAtUpload=revision, upload=Symbol();
  input.poemUpload=upload;
  try{
   if(file.size>CSV_LIMIT_BYTES)throw Error('Choose a CSV smaller than 5 MB.');
   const csv=await file.text();
   if(!input.isConnected||input.poemUpload!==upload||working||revision!==revisionAtUpload)return;
   const imported=poemImport(csv,roster),form=el('bulkTeammatesForm');
   const fields=[...imported].map(([id,poem])=>[form.elements.namedItem('custom_poem:'+id),poem]);
   if(fields.some(([field])=>!field))throw Error('Reopen the editor and upload the CSV again.');
   fields.forEach(([field,poem])=>{field.value=poem});
   bulkDirty=true;
   note(imported.size+' '+(imported.size===1?'poem loaded':'poems loaded')+'. Review, then select Save changes.',true);
  }catch(error){if(input.isConnected&&input.poemUpload===upload)note(error.message||'Couldn’t read this CSV.',true)}
 });
 submit('bulkTeammatesForm',p=>{
  const edits=bulkTeammateEdits(roster,p);
  if(!edits.length){note('No changes to save.',true);return}
  if(edits.length>500){note('Save up to 500 teammates at a time.',true);return}
  if(edits.some(e=>Object.hasOwn(e,'custom_poem'))&&data.phase==='drawn'&&data.clues_visible&&data.clue_style==='poem'&&!window.confirm('Gift clues are already visible. Save these poem changes and update what affected gifters see?'))return;
  change('bulk_teammate_details',{edits},'Saved changes for '+edits.length+' teammate'+(edits.length===1?'.':'s.'));
 });
}

function renderOrganizer(d){
 if(d?.admin!==true||adminPage.hidden)return;
 tabs.forEach(button=>{
  const selected=button.dataset.tab===adminTab;
  button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;
 });
 adminPanel.setAttribute('aria-labelledby','adminTab-'+adminTab);
 const people=Array.isArray(d.roster)?d.roster:[];
 const teams=Array.isArray(d.teams)?d.teams:[];
 const pending=Array.isArray(d.pending_roster)?d.pending_roster:[];
 const pendingWithoutTeam=pending.filter(p=>!p.team_id).length;
 const roster=[...people.map(p=>({...p,saved:true})),...pending.map(p=>({...p,saved:false}))];
 const counts=new Map(teams.map(t=>[t.name,0]));
 for(const p of people)if(p.team)counts.set(p.team,(counts.get(p.team)||0)+1);
 const missing=people.filter(p=>!p.team).length, largest=Math.max(0,...counts.values());
 const drawCounts=new Map(counts);
 for(const p of pending)if(p.team)drawCounts.set(p.team,(drawCounts.get(p.team)||0)+1);
 const drawTotal=people.length+pending.length,drawLargest=Math.max(0,...drawCounts.values());
 const signupOpen=d.phase==='signup'&&new Date(d.signup_at)>new Date();
 const canDraft=d.phase==='setup'||d.phase==='signup';
 const twoDates='clues_visible' in d,canEdit=twoDates&&d.phase!=='revealed';
 const phase={setup:'Not open yet',signup:signupOpen?'Signups open':'Cutoff reached',locked:'Signups locked',drawn:'Draw complete',revealed:'Names revealed'}[d.phase];
 const summary='<dl class="eventSummary"><div><dt>Gift budget</dt><dd>'+safe(money(d.budget)||'Not set')+'</dd></div><div><dt>Signup cutoff (IST)</dt><dd>'+safe(date(d.signup_at)||'Not set')+'</dd></div><div><dt>Gift exchange (IST)</dt><dd>'+safe(date(d.exchange_at)||'Not set')+'</dd></div><div><dt>Gift clues (IST)</dt><dd>'+safe(date(d.clues_at)||'Not set')+'</dd></div><div><dt>Name reveal (IST)</dt><dd>'+safe(date(d.reveal_at)||'Not set')+'</dd></div></dl>';
 let h='';
 if(adminTab==='overview'){
  h='<span class="tag">'+phase+'</span><h2>Exchange overview</h2><p><strong>'+people.length+'</strong> '+(people.length===1?'teammate has':'teammates have')+' saved their gift clues.</p>'+summary;
  h+='<div class="row organizerActions">';
  if(d.phase==='setup')h+=teams.length<2?btn('goTeams','Add teams'):btn('goSettings','Set up the exchange');
  if(d.phase==='signup')h+=btn('lock','Lock signups');
  if(['signup','locked'].includes(d.phase))h+=btn('draw','Run assignment draw');
  if(d.phase==='locked')h+=btn('goSettings','Set reveal dates');
  if(d.phase==='drawn')h+=btn('goSettings','Set reveal dates')+btn('goAssignments','Manage assignments');
  if(d.phase==='revealed')h+=btn('goAssignments','View assignments');
  h+='</div>';
  if(['signup','locked'].includes(d.phase)&&pendingWithoutTeam)h+='<p class="muted">Set a team for each pending sign-in in Teammates before the draw.</p>';
  if(d.phase==='signup'&&teams.length<2)h+='<p class="muted">Add at least two teams before teammates can sign up.</p>'+btn('goTeams','Add teams');
  else if(d.phase==='signup'&&people.length<2)h+='<p class="muted">You need two completed gift cards to lock signups.</p>';
  else if(d.phase==='signup'&&missing)h+='<p class="muted">'+missing+' still need to select a team.</p>';
  else if(d.phase==='signup'&&largest*2>people.length)h+='<p class="muted">One team has more than half the signups. More people from other teams need to join before the draw.</p>';
 }
 if(adminTab==='teammates'){
  const editing=canDraft&&pending.find(p=>p.user_id===rosterEdit);
  const saved=canEdit&&people.find(p=>p.user_id===teammateEdit);
  const editForm=saved?'<form id="teammateDetailsForm" class="form organizerForm"><h3>Edit '+safe(saved.name)+'</h3><label>Name<input id="editTeammateName" name="name" maxlength="70" required value="'+safe(saved.name)+'"></label>'
   +(d.phase==='drawn'?'<small class="muted">Team is locked after the draw.</small>':'<label>Team<select name="team_id" required><option value="">Pick a team</option>'+teams.map(t=>'<option value="'+safe(t.id)+'"'+(t.id===saved.team_id?' selected':'')+'>'+safe(t.name)+'</option>').join('')+'</select></label>')
   +'<label>Interests<input name="interests" maxlength="300" required value="'+safe(saved.interests)+'"></label><label>Gifts they’d love<textarea name="likes" maxlength="600" required>'+safe(saved.likes)+'</textarea></label><label>Things to avoid<textarea name="avoid" maxlength="400">'+safe(saved.avoid)+'</textarea></label>'
   +(d.clues_visible?'<small class="muted">Their gifter can already see the clues. Saving updates what they see.</small>':'')
   +'<div class="row"><button class="button primary">Save teammate details</button><button type="button" class="quiet" id="cancelTeammateDetails">Cancel</button></div></form>':'';
  const draftForm=editing?'<form id="draftInterestsForm" class="form organizerForm"><label>Draft interests for '+safe(editing.name)+'<input id="draftInterestsInput" name="interests" maxlength="300" value="'+safe(editing.draft_interests)+'" placeholder="e.g. Reading, coffee"></label><small class="muted">Separate interests with commas. Leave blank to clear the draft. They can edit it before saving their own card.'+(d.phase==='signup'&&!signupOpen?' The signup cutoff has passed. Extend it in Settings if they still need to submit.':'')+'</small><div class="row"><button class="button primary">Save draft</button><button type="button" id="cancelDraftInterests" class="quiet">Cancel</button></div></form>':'';
  h='<h2>The nice list</h2><p><strong>'+people.length+' saved</strong> · <strong>'+pending.length+' pending</strong>. Pending teammates are included in the next draw or reshuffle. Set their teams first; they don’t need to save clues.</p>' +draftForm+editForm+'<div class="organizerToolbar"><label>Find a teammate<input id="teammatesFilter" placeholder="Name, work email, or team" value="'+safe(teammatesFilter)+'"></label><label>Card status<select id="rosterStatus"><option value="all"'+(rosterStatus==='all'?' selected':'')+'>All</option><option value="saved"'+(rosterStatus==='saved'?' selected':'')+'>Saved</option><option value="pending"'+(rosterStatus==='pending'?' selected':'')+'>Pending</option></select></label><button class="quiet" id="refreshRoster">Refresh roster</button><button type="button" class="button primary" id="exportRoster" title="Export the current teammate filter results as CSV">Export CSV</button>'+ (twoDates&&roster.length?'<button type="button" class="quiet" id="openBulkTeammates">Bulk edit teammates</button>':'') +'</div><div class="tableScroll"><table class="rosterTable"><caption class="srOnly">Secret Santa gift card completion</caption><thead><tr><th scope="col">Name</th><th scope="col">Work email</th><th scope="col">Team</th><th scope="col">Gender</th><th scope="col">Status</th><th scope="col">Gift card</th><th scope="col">Recorded</th></tr></thead><tbody id="rosterRows">'+rosterRows(roster,teammatesFilter,rosterStatus,canDraft,canEdit,canEdit?teams:[])+'</tbody></table></div>';
 }
 if(adminTab==='teams'){
  h='<h2>Teams</h2><p>Participants choose from this list. The draw always goes across teams.</p>';
  const editable=d.phase==='setup'||d.phase==='signup';
  if(editable)h+='<p class="muted">Rename any team before lock. Only empty teams can be deleted.</p><form id="addTeamForm" class="form organizerForm"><label>Team name<input name="name" maxlength="60" required placeholder="e.g. Product"></label><div><button class="button primary">Add team</button></div></form>';
  else h+='<p class="muted">The team list is locked.</p>';
  h+='<ul class="teamList">'+teams.map(t=>{
   const count=counts.get(t.name)||0;
   if(editable&&teamEdit===t.id)return '<li><form id="renameTeamForm" class="form"><label>New team name<input id="renameTeamName" name="name" maxlength="60" required value="'+safe(t.name)+'"></label><div class="row"><button class="button primary">Save name</button><button type="button" id="cancelTeamEdit" class="quiet">Cancel</button></div></form></li>';
   return '<li><strong>'+safe(t.name)+'</strong><span>'+count+' signed up</span>'+(editable?'<div class="row teamActions"><button type="button" class="quiet" data-rename-team="'+safe(t.id)+'" aria-label="Rename '+safe(t.name)+'">Rename</button><button type="button" class="quiet" data-delete-team="'+safe(t.id)+'" aria-label="Delete '+safe(t.name)+'"'+(count?' aria-disabled="true" title="Only empty teams can be deleted"':'')+'>Delete</button></div>':'')+'</li>';
  }).join('')+'</ul>';
  if(!teams.length)h+='<p class="muted">No teams yet. Add at least two.</p>';
  if(missing)h+='<p class="muted">'+missing+' teammates still need to choose a team.</p>';
 }
 if(adminTab==='poems'){
  h='<h2>Clue poems</h2><p>'+(d.phase==='revealed'?'Each saved poem, labeled by recipient.':'Anonymous preview. Organizers can see poem authors in Teammates; assignment pairs stay sealed until reveal.')+'</p>'+btn('refreshPoems','Refresh poems')+(roster.length?'<button type="button" class="quiet" id="manageCustomPoems">Upload or edit custom poems</button>':'');
  if(!Array.isArray(d.poems))h+='<p role="status">Loading saved poems…</p>';
  else if(!d.poems.length)h+='<p>No poems yet. They’re saved when teammates submit their gift cards.</p>';
  else h+='<p><strong>'+d.poems.length+'</strong> saved '+(d.poems.length===1?'poem':'poems')+'.</p><div class="teamList">'+d.poems.map((p,i)=>'<article class="letterPaper" aria-label="'+safe(p.name||('Anonymous poem '+(i+1)))+'">'+letterHeading(p.name?'RECIPIENT: '+safe(p.name):'ANONYMOUS POEM '+(i+1))+String(p.clue??'').split(/\n\n/).map(stanza=>'<p>'+stanza.split('\n').map(safe).join('<br>')+'</p>').join('')+'<p class="letterSignoff">Thank you.</p></article>').join('')+'</div>';
 }
 if(adminTab==='assignments'){
  h='<h2>Assignments</h2>';
  if(!['drawn','revealed'].includes(d.phase))h+='<p>Run the draw from Overview first. Then you can check or swap assignments here.</p>';
  else if(d.phase==='drawn'&&!twoDates)h+='<p>Assignments are sealed.</p>';
  else if(assignmentError)h+='<p>Couldn’t load the assignments.</p>'+btn('retryAssignments','Try again');
  else if(!assignments)h+='<p role="status">Loading assignments…</p>';
  else {
   h+='<p>'+assignments.length+' assignments. Only organizers can see this full list.</p><button type="button" class="quiet" id="refreshAssignments">Refresh assignments</button>';
   if(twoDates&&d.phase==='drawn'&&assignmentChangesEnabled){
    if(assignmentVersion)h+='<div class="sealedNote"><strong>Reshuffle the draw</strong><p>'+(pendingWithoutTeam?'Set teams for '+pendingWithoutTeam+' pending teammate'+(pendingWithoutTeam===1?'':'s')+' in Teammates first.':d.clues_visible?'Replaces the current pairings and updates the clues gifters already see. Tell the team before reshuffling.':'Creates a new cross-team draw and includes pending teammates with a team.')+'</p><button type="button" class="quiet" id="reshuffleDraw"'+(pendingWithoutTeam?' disabled':'')+'>Reshuffle assignments</button></div>';
    const opts='<option value="">Choose a gifter</option>'+assignments.map(x=>'<option value="'+safe(x.giver_id)+'">'+safe(x.giver)+' → '+safe(x.recipient)+'</option>').join('');
    h+='<form id="swapForm" class="form organizerForm"><h3>Swap two recipients</h3><label>First gifter<select name="first_giver" required>'+opts+'</select></label><label>Second gifter<select name="second_giver" required disabled><option value="">Choose a compatible gifter</option></select></label><small class="muted">The second list only shows swaps that keep both pairings across teams. '+(d.clues_visible?'Clues are already visible. Tell the affected gifters before changing their recipients.':'No clue changes are visible to gifters until the clue release.')+'</small><div id="swapPreview" aria-live="polite" aria-atomic="true"></div><p id="swapStatus" role="status">'+safe(swapFeedback)+'</p><div><button class="button primary" id="confirmSwap" aria-disabled="true" disabled>Confirm swap</button></div></form>';
   }
   h+='<div class="tableScroll"><table><caption class="srOnly">Gift assignments</caption><thead><tr><th scope="col">Gifter</th><th scope="col">Recipient</th></tr></thead><tbody>'+assignments.map(pair=>'<tr><th scope="row">'+safe(pair.giver)+'</th><td>'+safe(pair.recipient)+'</td></tr>').join('')+'</tbody></table></div>';
  }
 }
 if(adminTab==='settings'){
  h='<h2>Event settings</h2>';
  if(typeof d.match_notice_template==='string'&&d.match_notice)h+='<form id="matchNoticeForm" class="form organizerForm"><h3>My Mystery Match message</h3><p>Edit the notice below the anonymous gift clues. It disappears when names are revealed.</p><label>Heading<input name="title" required maxlength="120" value="'+safe(d.match_notice.title)+'"></label><label>Message<textarea name="body" required maxlength="600" rows="3">'+safe(d.match_notice_template)+'</textarea></label><small class="muted">Use <code>{reveal_time}</code> to insert the current name reveal date and time in IST.</small><div><button class="button primary">Save message</button></div><small class="muted">Saved preview</small>'+matchNoticeMarkup(d.match_notice,safe)+'</form><hr>';
  if(d.clue_signoff_lines)h+='<form id="clueSignoffLinesForm" class="form organizerForm"><h3>Mystery Match sign-offs</h3><p>Customize the lines teammates can opt into. Everyone else signs as '+safe(d.clue_signoff_lines.elf)+'.</p><label>Sign-off for women<input name="snow_gal" required maxlength="100" value="'+safe(d.clue_signoff_lines.snow_gal)+'"></label><label>Sign-off for men<input name="snow_guy" required maxlength="100" value="'+safe(d.clue_signoff_lines.snow_guy)+'"></label><small class="muted">Shown only on the assigned gifter’s anonymous poem. This doesn’t share genders from the admin roster.</small><div><button class="button primary">Save sign-offs</button></div></form><hr>';
  if(['poem','summary'].includes(d.clue_style))h+='<form id="clueStyleForm" class="form organizerForm"><label>What gifters see before reveal<select name="clue_style" required><option value="poem"'+(d.clue_style==='poem'?' selected':'')+'>Poem</option><option value="summary"'+(d.clue_style==='summary'?' selected':'')+'>Gift summary</option></select></label><small class="muted">Choose a short poem or a list of interests and gift ideas. Names stay hidden until the reveal. You can switch formats after the draw.</small><div><button class="button primary">Save clue format</button></div></form><hr>';
  if(twoDates)h+='<form id="clueTimeForm" class="form organizerForm"><label>Show anonymous gift clues (IST)<input type="datetime-local" name="clues_at" required value="'+safe(localDate(d.clues_at))+'"></label><small class="muted">'+(d.phase==='revealed'?'Changing this time won’t hide names that have already been revealed.':d.phase==='drawn'?'A future time hides clues on the next refresh until they reopen. The name reveal and assignments stay the same.':'Set this now or after the draw. Nothing is shown before the draw.')+'</small><div><button class="button primary">Save gift clue time</button></div></form><hr>';
  if(twoDates&&['locked','drawn'].includes(d.phase))h+='<form id="revealForm" class="form organizerForm"><label>Reveal recipient names (IST)<input type="datetime-local" name="reveal_at" required value="'+safe(localDate(d.reveal_at))+'"></label><small class="muted">Set the gift clue time first. Names unlock after clues.</small><div><button class="button primary">Save name reveal time</button></div></form><hr>';
  else if(d.phase==='revealed')h+='<p>Names revealed '+safe(date(d.reveal_at))+'.</p>';
  else h+='<p>Lock signups to set the name reveal time.</p>';
  if(d.phase==='setup'||d.phase==='signup')h+='<p>Set the budget and dates. No one likes a mystery deadline.</p><form id="configure" class="form organizerForm"><label>Budget (₹)<input type="number" name="budget" min="1" max="100000" required value="'+safe(d.budget)+'"></label><label>Signup cutoff (IST)<input type="datetime-local" name="signup_at" required value="'+safe(localDate(d.signup_at))+'"></label><label>Gift exchange (IST)<input type="datetime-local" name="exchange_at" required value="'+safe(localDate(d.exchange_at))+'"></label><div><button class="button primary">'+(d.phase==='setup'?'Open signups':'Save settings')+'</button></div></form>';
  if(d.phase==='setup'||d.phase==='signup')h+='<hr><form id="interestLimitForm" class="form organizerForm"><label>Maximum interests per teammate<input type="number" inputmode="numeric" name="max_interests" min="1" max="150" step="1" placeholder="No limit" value="'+safe(d.max_interests??'')+'"></label><small class="muted">Leave blank for no limit. Counts chips and typed interests together. Existing cards stay saved.</small><div><button class="button primary">Save interest limit</button></div></form>';
  else h+='<p>Signup settings are locked now that signups have closed.</p>'+summary+'<p>Maximum interests: '+safe(d.max_interests??'No limit')+'</p>';
  if(d.phase==='setup'||d.phase==='signup')h+='<hr><form id="profileEditPolicy" class="form organizerForm"><label class="profilePolicyToggle"><input type="checkbox" name="allow_profile_edits"'+(d.allow_profile_edits!==false?' checked':'')+'> Allow teammates to edit after saving</label><small class="muted">Turn this off to make saved cards read-only. This includes cards that are already saved.</small><div><button class="button primary">Save editing setting</button></div></form>';

 }
 adminPanel.innerHTML=h;
 if(adminTab==='assignments'&&(d.phase==='revealed'||(twoDates&&d.phase==='drawn'))&&!assignments&&!assignmentError)void loadAssignments();
 click('retryAssignments',()=>{assignmentError=false;renderOrganizer(data)});
 click('refreshAssignments',()=>{if(adminDirty&&!window.confirm('Discard the selected swap?'))return;adminDirty=false;assignments=null;assignmentError=false;renderOrganizer(data)});
 click('reshuffleDraw',()=>{
  if(!assignmentChangesEnabled||!assignmentVersion||pendingWithoutTeam||d.phase!=='drawn')return;
  const live=d.clues_visible===true;
  if(!window.confirm(live?'Replace the current assignments? Gift clues are already visible and will change. Tell the team before you continue.':'Replace the current assignments with a new cross-team draw?'))return;
  change('reshuffle',{draw_version:assignmentVersion,confirm_reshuffle:true,confirm_live_reshuffle:live},'Assignments reshuffled. Reveal dates are unchanged.');
 });
 const swapForm=el('swapForm');
 if(swapForm){
  const firstSelect=swapForm.elements.namedItem('first_giver'),secondSelect=swapForm.elements.namedItem('second_giver');
  const paintSwap=()=>{
   const first=assignments?.find(x=>x.giver_id===firstSelect.value),second=assignments?.find(x=>x.giver_id===secondSelect.value);
   const preview=swapPreview(first,second);
   const confirmButton=el('confirmSwap'),container=el('swapPreview');
   confirmButton.disabled=!preview;
   confirmButton.setAttribute('aria-disabled',String(!preview));
   if(preview)container.innerHTML=swapComparisonMarkup(first,second);
   else container.textContent=!first?'Pick the first gifter to see valid swaps.':secondSelect.disabled?'No valid cross-team swaps for this gifter.':'Pick a second gifter to see what will change.';
  };
  firstSelect.addEventListener('change',()=>{
   adminDirty=true;swapFeedback='';el('swapStatus').textContent='';
   const first=assignments?.find(x=>x.giver_id===firstSelect.value),choices=compatibleSwaps(first,assignments);
   secondSelect.replaceChildren(new Option('Choose a compatible gifter',''),...choices.map(x=>new Option(x.giver+' → '+x.recipient,x.giver_id)));
   secondSelect.disabled=!choices.length;
   paintSwap();
  });
  secondSelect.addEventListener('change',()=>{adminDirty=true;swapFeedback='';el('swapStatus').textContent='';paintSwap()});
  paintSwap();
 }
 submit('swapForm',p=>{
  if(!assignmentChangesEnabled)return;
  const first=assignments?.find(q=>q.giver_id===p.first_giver),second=assignments?.find(q=>q.giver_id===p.second_giver);
  const preview=swapPreview(first,second);
  if(!preview){el('swapStatus').textContent='Choose two compatible gifters.';return}
  if(!window.confirm(preview+(d.clues_visible?' Their visible clues will change. Please tell both gifters.':' Confirm the swap?')))return;
  change('swap_recipients',{first_giver:first.giver_id,second_giver:second.giver_id,first_recipient:first.recipient_id,second_recipient:second.recipient_id,confirm_live_swap:d.clues_visible===true},'Swap saved. '+preview);
 });
 click('goSettings',()=>selectAdminTab('settings',true));
 click('goTeams',()=>selectAdminTab('teams',true));
 el('addTeamForm')?.addEventListener('input',()=>adminDirty=true);
 submit('addTeamForm',p=>change('add_team',{name:p.name},'Team added.'));
 if(adminTab==='teams'){
  const cancelEdit=()=>{const buttonId=teamEdit;teamEdit=null;adminDirty=false;note('',true);renderOrganizer(data);[...adminPanel.querySelectorAll('[data-rename-team]')].find(b=>b.dataset.renameTeam===buttonId)?.focus()};
  click('cancelTeamEdit',cancelEdit);
  submit('renameTeamForm',p=>change('rename_team',{team_id:teamEdit,name:p.name},'Team renamed.'));
  adminPanel.querySelectorAll('[data-rename-team]').forEach(b=>b.addEventListener('click',()=>{
   if(working||teamEdit===b.dataset.renameTeam)return;
   if(adminDirty&&!window.confirm('Discard your unsaved team changes?'))return;
   teamEdit=b.dataset.renameTeam;adminDirty=true;note('',true);renderOrganizer(data);el('renameTeamName')?.select();
  }));
  adminPanel.querySelectorAll('[data-delete-team]').forEach(b=>b.addEventListener('click',()=>{
   if(working||b.getAttribute('aria-disabled')==='true')return;
   if(adminDirty){note('Save or cancel your team changes before deleting a team.',true);return}
   const team=teams.find(t=>t.id===b.dataset.deleteTeam);
   if(team&&window.confirm('Delete “'+team.name+'”?'))change('delete_team',{team_id:team.id},'Team deleted.');
  }));
 }
 if(adminTab==='overview'){
  if(people.length<2||missing||largest*2>people.length)el('lock')?.setAttribute('aria-disabled','true');
  if(drawTotal<2||missing||pendingWithoutTeam||drawLargest*2>drawTotal)el('draw')?.setAttribute('aria-disabled','true');
 }
 click('goAssignments',()=>selectAdminTab('assignments',true));
 el('teammatesFilter')?.addEventListener('input',e=>{teammatesFilter=e.target.value;el('rosterRows').innerHTML=rosterRows(roster,teammatesFilter,rosterStatus,canDraft,canEdit,canEdit?teams:[])});
 el('rosterStatus')?.addEventListener('change',e=>{rosterStatus=e.target.value;el('rosterRows').innerHTML=rosterRows(roster,teammatesFilter,rosterStatus,canDraft,canEdit,canEdit?teams:[])});
 el('rosterRows')?.addEventListener('click',e=>{
  const button=e.target.closest('[data-draft-interests]');
  if(!button||working||!canDraft||!pending.some(p=>p.user_id===button.dataset.draftInterests))return;
  if(adminDirty&&!window.confirm('Discard your unsaved interests?'))return;
  adminDirty=false;teammateEdit=null;rosterEdit=button.dataset.draftInterests;note('',true);renderOrganizer(data);el('draftInterestsInput')?.focus();
 });
 el('draftInterestsForm')?.addEventListener('input',()=>adminDirty=true);
 click('cancelDraftInterests',()=>{
  const previous=rosterEdit;adminDirty=false;rosterEdit=null;renderOrganizer(data);
  [...adminPanel.querySelectorAll('[data-draft-interests]')].find(b=>b.dataset.draftInterests===previous)?.focus();
 });
 submit('draftInterestsForm',p=>change('set_pending_interests',{user_id:rosterEdit,interests:p.interests},p.interests.trim()?'Draft interests saved.':'Draft interests cleared.'));
 el('rosterRows')?.addEventListener('click',e=>{
  const button=e.target.closest('[data-edit-teammate]');
  if(!button||!canEdit||working||!people.some(p=>p.user_id===button.dataset.editTeammate))return;
  if(adminDirty&&!window.confirm('Discard unsaved teammate edits?'))return;
  rosterEdit=null;teammateEdit=button.dataset.editTeammate;adminDirty=false;renderOrganizer(data);el('editTeammateName')?.focus();
 });
 click('openBulkTeammates',()=>openBulkEditor(roster,'openBulkTeammates'));
 click('manageCustomPoems',()=>openBulkEditor(roster,'manageCustomPoems'));
 click('cancelTeammateDetails',()=>{adminDirty=false;teammateEdit=null;renderOrganizer(data)});
 el('teammateDetailsForm')?.addEventListener('input',()=>adminDirty=true);
 submit('teammateDetailsForm',p=>change('edit_teammate',{...p,user_id:teammateEdit},'Teammate details saved.'));
 el('rosterRows')?.addEventListener('submit',e=>{
  const form=e.target.closest('[data-pending-team]');
  if(!form)return;
  e.preventDefault();
  if(!canEdit||working||!pending.some(p=>p.user_id===form.dataset.pendingTeam))return;
  if(adminDirty&&!window.confirm('Discard the other unsaved edits?'))return;
  change('set_pending_team',{user_id:form.dataset.pendingTeam,team_id:new FormData(form).get('team_id')},'Team saved for the pending teammate.');
 });
 el('profileEditPolicy')?.addEventListener('input',()=>adminDirty=true);
 submit('profileEditPolicy',p=>change('set_profile_edit_policy',{allow_profile_edits:p.allow_profile_edits==='on'},p.allow_profile_edits==='on'?'Teammates can edit saved cards.':'Saved gift cards are now read-only.'));
 el('interestLimitForm')?.addEventListener('input',()=>adminDirty=true);
 submit('interestLimitForm',p=>change('set_interest_limit',{max_interests:p.max_interests===''?null:Number(p.max_interests)},'Interest limit saved.'));
 el('clueSignoffLinesForm')?.addEventListener('input',()=>adminDirty=true);
 submit('clueSignoffLinesForm',p=>change('set_signoff_lines',{snow_gal:p.snow_gal,snow_guy:p.snow_guy},'Sign-offs saved.'));
 el('matchNoticeForm')?.addEventListener('input',()=>adminDirty=true);
 submit('matchNoticeForm',p=>change('set_match_notice',{title:p.title,body:p.body},'Mystery Match message saved.'));
 el('clueStyleForm')?.addEventListener('input',()=>adminDirty=true);
 submit('clueStyleForm',p=>change('set_clue_style',{clue_style:p.clue_style},'Clue format saved.'));
 el('revealForm')?.addEventListener('input',()=>adminDirty=true);
 el('clueTimeForm')?.addEventListener('input',()=>adminDirty=true);
 submit('clueTimeForm',p=>{try{change('set_clue_at',{clues_at:indianIso(p.clues_at)},'Gift clue time saved.')}catch{note('Enter a valid gift clue date and time.',true)}});
 submit('revealForm',p=>{try{change('set_reveal_schedule',{reveal_at:indianIso(p.reveal_at)},'Name reveal time saved.')}catch{note('Enter a valid name reveal date and time.',true)}});
 el('configure')?.addEventListener('input',()=>adminDirty=true);
 submit('configure',p=>{try{change('configure',{...p,signup_at:indianIso(p.signup_at),exchange_at:indianIso(p.exchange_at)},'Settings saved.')}catch{note('Enter valid dates and times.',true)}});
 for(const [id,question,done] of [
  ['lock','Lock the list? No more signups or gift card edits.','Signups locked.'],
  ['draw','Run the draw now? This closes signups and assigns one person from another team to each gifter. If reveal dates are already scheduled, those times still apply.','Draw complete. Check the reveal dates in Settings.']
 ])click(id,()=>{if(el(id)?.getAttribute('aria-disabled')!=='true'&&window.confirm(question))change(id,{},done)});
 click('refreshRoster',()=>refresh(true));
 click('exportRoster',()=>{
  if(!session||data?.admin!==true||adminPage.hidden||adminTab!=='teammates')return;
  const rows=filterRoster(roster,teammatesFilter,rosterStatus);
  if(!rows.length){note('No teammates match those filters.',true);return}
  const file=new Blob([rosterCsv(rows,date)],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(file),link=document.createElement('a');
  link.href=url;link.download='swipe-secret-santa-teammates-'+new Date().toISOString().slice(0,10)+'.csv';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  note('CSV ready: '+rows.length+' '+(rows.length===1?'teammate.':'teammates.'),true);
 });
 click('refreshPoems',()=>refresh(true));
}
async function refresh(explicit=false){
 if(!session||working||(!explicit&&(dirty||adminDirty)))return;
 const request=revision;
 try{
  const actor=session.user.id;
  const x=await act(checkedInUser===actor?'status':'check_in',!adminPage.hidden&&data?.admin===true&&adminTab==='poems'?{include_poems:true}:{});
  if(request!==revision||working||(!explicit&&(dirty||adminDirty)))return;
  checkedInUser=actor;
  const changed=JSON.stringify(x)!==JSON.stringify(data);
  data=x;
  if(changed||explicit)render();
  if(explicit)note(!adminPage.hidden?(adminTab==='poems'?'Poems refreshed.':'Roster refreshed.'):'Up to date.');
 }catch(e){
  if(request!==revision||working)return;
  if(e.code==='42501'){data=null;render()}
  note(e.message||'Couldn’t check your sign-in.');
 }
}
click('logout',async()=>{
 revision++;working=false;session=null;profileNeedsConfirmation=false;checkedInUser=null;data=null;opened=false;sawName=false;dirty=false;giftFilter='all';adminDirty=false;note('',true);note('',false);render();
 const {error}=await auth.auth.signOut({scope:'local'});
 if(error){mail.showModal();note('Sign-out didn’t finish. Refresh and try again.',false)}
});
if(!auth)render();
auth?.auth.onAuthStateChange((event,s)=>{
 setTimeout(()=>{if(!s&&event!=='INITIAL_SESSION'&&event!=='SIGNED_OUT')return;const same=session?.user.id===s?.user.id;session=s;if(!same){revision++;working=false;data=null;opened=false;sawName=false;dirty=false;giftFilter='all';render()}if(s)refresh();else render()},0);
});
setInterval(()=>{if(!document.hidden)refresh()},20000);
const authError=new URLSearchParams(location.search).get('error_description')??new URLSearchParams(location.hash.slice(1)).get('error_description');
if(authError)note('Google sign-in didn’t finish. Please try again with your Swipe account.');
if(new URLSearchParams(location.search).has('code'))setTimeout(()=>{const u=new URL(location.href);u.searchParams.delete('code');history.replaceState(null,'',u)},3500);
