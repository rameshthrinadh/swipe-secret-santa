begin;
alter table swipe_santa.check_ins add column if not exists draft_interests text
  check (char_length(draft_interests) between 1 and 300);

-- Drafts are not profiles and cannot enter the draw. Mutation requests already
-- take the event row lock, serializing edits with participant saves and locking.
do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 role_gate text := $a$'set_reveal_at','set_clue_style') then$a$;
 action_gate text := $a$   elsif op='set_clue_style' then$a$;
 status_key text := $a$'profile',own,'match',target,$a$;
 pending_key text := $a$'email',u.email,'joined_at',c.first_seen_at)$a$;
 saved_profile text := $a$   on conflict(user_id) do update set name=excluded.name, interests=excluded.interests, likes=excluded.likes, avoid=excluded.avoid, team_id=excluded.team_id;$a$;
 marker text;
begin
 if strpos(fn,'''set_pending_interests''')>0 then return; end if;
 foreach marker in array array[role_gate,action_gate,status_key,pending_key,saved_profile] loop
   if length(fn)-length(replace(fn,marker,''))<>length(marker) then
     raise exception 'Expected Secret Santa dispatch not found; no changes applied.';
   end if;
 end loop;
 fn:=replace(fn,role_gate,$a$'set_reveal_at','set_clue_style','set_pending_interests') then$a$);
 fn:=replace(fn,action_gate,$a$   elsif op='set_pending_interests' then
     if e.phase not in ('setup','signup') then
       raise exception 'Draft interests can only be edited before the event is locked.';
     end if;
     if jsonb_typeof(payload->'interests') is distinct from 'string' then
       raise exception 'Enter interests, or clear the field to remove the draft.';
     end if;
     i:=nullif(regexp_replace(payload->>'interests','^[[:space:]]+|[[:space:]]+$','','g'),'');
     if char_length(i)>300 then raise exception 'Keep draft interests within 300 characters.'; end if;
     if i ~* '([[:alnum:]._%+-]+@[[:alnum:].-]+[.][a-z]{2,}|https?://|www[.]|[0-9][0-9 +().-]{8,}[0-9])' then
       raise exception 'Please remove contact details or links from your gift clues.';
     end if;
     if i is not null then
       select count(distinct nullif(lower(trim(regexp_replace(piece,'[[:space:]]+',' ','g'))),''))
         into size from regexp_split_to_table(i,',') as parts(piece);
       if size<1 then raise exception 'Add at least one interest or clear the draft.'; end if;
       if e.max_interests is not null and size>e.max_interests then
         raise exception 'Choose no more than % interests.',e.max_interests;
       end if;
     end if;
     update swipe_santa.check_ins c set draft_interests=i
     where c.user_id::text=payload->>'user_id'
       and not exists(select 1 from swipe_santa.profiles p where p.user_id=c.user_id);
     if not found then raise exception 'This teammate does not have a pending gift card.'; end if;
   elsif op='set_clue_style' then$a$);
 fn:=replace(fn,saved_profile,saved_profile||$a$
   update swipe_santa.check_ins set draft_interests=null where user_id=actor and draft_interests is not null;$a$);
 fn:=replace(fn,status_key,$a$'profile',own,'match',target,
   'draft_interests',case when own is null and e.phase='signup' and clock_timestamp()<e.signup_at
     then (select c.draft_interests from swipe_santa.check_ins c where c.user_id=actor) end,$a$);
 fn:=replace(fn,pending_key,$a$'email',u.email,'joined_at',c.first_seen_at,'user_id',c.user_id,'draft_interests',c.draft_interests)$a$);
 execute fn;
end
$migration$;
commit;
