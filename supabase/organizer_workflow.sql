begin;
alter table swipe_santa.event add column if not exists clues_at timestamptz;

create table if not exists swipe_santa.teammate_gender (
 user_id uuid primary key references auth.users(id) on delete cascade,
 gender text check (gender in ('woman','man','non_binary','other','prefer_not_to_say'))
);
alter table swipe_santa.teammate_gender enable row level security;
revoke all on swipe_santa.teammate_gender from public,anon,authenticated;

do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 vars text := $a$ actor uuid:=auth.uid();$a$;
 clock_gate text := $a$ if e.phase='drawn' and pg_catalog.clock_timestamp()>=e.reveal_at then$a$;
 old_admin_gate text := $a$'set_clue_style','set_pending_interests') then$a$;
 action_gate text := $a$   elsif op='set_pending_interests' then$a$;
 former_schedule text := $a$   elsif op='set_reveal_at' then$a$;
 draw_check text := $a$     if op='draw' and (e.reveal_at is null or e.reveal_at<=pg_catalog.clock_timestamp()) then
       raise exception 'Set a future reveal date and time before assigning gifts.';
     end if;$a$;
 match_gate text := $a$ if e.phase in ('drawn','revealed') then
   select case when e.phase='revealed'$a$;
 status_key text := $a$'reveal_at',e.reveal_at,'clue_style',e.clue_style,$a$;
 saved_roster text := $a$'gift_poem',p.gift_poem)$a$;
 assignments_gate text := $a$ if op='assignments' then$a$;
 pending_roster text := $a$'user_id',c.user_id,'draft_interests',c.draft_interests)$a$;
 marker text;
begin
 if strpos(fn,'''assignment_admin''')>0 then return; end if;
 -- Legacy draws had already exposed clues. Do not reseal those rounds.
update swipe_santa.event set clues_at=least(clock_timestamp(),coalesce(reveal_at,clock_timestamp()))
where phase in ('drawn','revealed') and clues_at is null;

 foreach marker in array array[vars,clock_gate,old_admin_gate,action_gate,former_schedule,draw_check,match_gate,status_key,saved_roster,pending_roster,assignments_gate] loop
   if length(fn)-length(replace(fn,marker,''))<>length(marker) then
     raise exception 'Expected Secret Santa dispatch not found; no changes applied.';
   end if;
 end loop;
 fn:=replace(fn,vars,$a$ clock_now timestamptz; next_clues timestamptz; next_reveal timestamptz;
 first_giver uuid; second_giver uuid; first_recipient uuid; second_recipient uuid;
 member_id uuid; edit_row jsonb; gender_value text; saved_team uuid;
 actor uuid:=auth.uid();$a$);
 fn:=replace(fn,clock_gate,$a$ clock_now:=pg_catalog.clock_timestamp();
 if e.phase='drawn' and e.clues_at is not null and clock_now>=e.reveal_at then$a$);
 fn:=replace(fn,assignments_gate,$a$ if op='assignment_admin' then
   if not organizer then raise exception 'Organizer access required.' using errcode='42501'; end if;
   if e.phase not in ('drawn','revealed') then raise exception 'Run the draw first.'; end if;
   return jsonb_build_object('assignments',(
     select coalesce(jsonb_agg(jsonb_build_object(
       'giver_id',g.user_id,'recipient_id',r.user_id,'giver',g.name,'recipient',r.name,
       'giver_team',g.team_id,'recipient_team',r.team_id
     ) order by lower(g.name),m.giver),'[]'::jsonb)
     from swipe_santa.matches m join swipe_santa.profiles g on g.user_id=m.giver
     join swipe_santa.profiles r on r.user_id=m.recipient
   ),'can_swap',e.phase='drawn');
 end if;
 if op='assignments' then$a$);
 fn:=replace(fn,old_admin_gate,$a$'set_clue_style','set_pending_interests','set_reveal_schedule',
   'swap_recipients','edit_teammate','bulk_teammate_gender') then$a$);
 fn:=replace(fn,draw_check,'');
 -- The old single-date operation cannot bypass the separate clue gate.
 fn:=pg_catalog.regexp_replace(fn,
   $a$   elsif op='set_reveal_at' then.*?   elsif op='set_profile_edit_policy' then$a$,
   $a$   elsif op='set_reveal_at' then
     raise exception 'Use the two-date reveal schedule.';
   elsif op='set_profile_edit_policy' then$a$,'s');
 fn:=replace(fn,action_gate,$a$   elsif op='set_reveal_schedule' then
     if e.phase<>'drawn' then raise exception 'Run the draw before scheduling the reveals.'; end if;
     if coalesce(payload->>'clues_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$'
        or coalesce(payload->>'reveal_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' then
       raise exception 'Choose both reveal dates.';
     end if;
     next_clues:=(payload->>'clues_at')::timestamptz;
     next_reveal:=(payload->>'reveal_at')::timestamptz;
     if e.clues_at<=clock_now then
       if next_clues is distinct from e.clues_at then raise exception 'Gift clues are already visible; that time is locked.'; end if;
     elsif next_clues<=clock_now then
       raise exception 'Choose a future gift clue time.';
     end if;
     if next_reveal<=greatest(clock_now,next_clues) then
       raise exception 'The name reveal must be after the clue release and in the future.';
     end if;
     update swipe_santa.event set clues_at=next_clues,reveal_at=next_reveal where id=1 returning * into e;
   elsif op='swap_recipients' then
     if e.phase<>'drawn' then raise exception 'Assignments can be changed only before names are revealed.'; end if;
     if e.clues_at<=clock_now and payload->'confirm_live_swap' is distinct from 'true'::jsonb then
       raise exception 'Confirm the swap; gift clues are already visible.';
     end if;
     select m.giver,m.recipient into first_giver,first_recipient from swipe_santa.matches m where m.giver::text=payload->>'first_giver';
     select m.giver,m.recipient into second_giver,second_recipient from swipe_santa.matches m where m.giver::text=payload->>'second_giver';
     if first_giver is null or second_giver is null or first_giver=second_giver then raise exception 'Choose two different gifters from the draw.'; end if;
     if first_recipient::text is distinct from payload->>'first_recipient' or second_recipient::text is distinct from payload->>'second_recipient' then
       raise exception 'These assignments changed. Refresh and try again.';
     end if;
     if exists (
       select 1 from (values(first_giver,second_recipient),(second_giver,first_recipient)) as pair(giver,recipient)
       join swipe_santa.profiles g on g.user_id=pair.giver
       join swipe_santa.profiles p on p.user_id=pair.recipient
       where g.user_id=p.user_id or g.team_id is null or p.team_id is null or g.team_id=p.team_id
     ) then raise exception 'A swap cannot give someone themselves or a teammate.'; end if;
     delete from swipe_santa.matches where giver in (first_giver,second_giver);
     insert into swipe_santa.matches(giver,recipient) values(first_giver,second_recipient),(second_giver,first_recipient);
   elsif op='edit_teammate' then
     if e.phase='revealed' then raise exception 'Gift cards are locked after names are revealed.'; end if;
     select p.user_id,p.team_id into member_id,saved_team from swipe_santa.profiles p where p.user_id::text=payload->>'user_id';
     if not found then raise exception 'Choose a teammate with a saved card.'; end if;
     if e.phase='drawn' then
       team_key:=saved_team;
     else
       select t.id into team_key from swipe_santa.teams t where t.id::text=payload->>'team_id';
       if team_key is null then raise exception 'Pick a team.'; end if;
     end if;
     n:=trim(coalesce(payload->>'name','')); i:=trim(coalesce(payload->>'interests',''));
     l:=trim(coalesce(payload->>'likes','')); a:=trim(coalesce(payload->>'avoid',''));
     if char_length(n) not between 1 and 70 or char_length(i) not between 1 and 300 or char_length(l) not between 1 and 600 or char_length(a)>400 then
       raise exception 'Name, interests and gift ideas must be within their limits.';
     end if;
     select count(distinct nullif(lower(trim(regexp_replace(piece,'[[:space:]]+',' ','g'))),''))
       into size from regexp_split_to_table(i,',') as parts(piece);
     if size<1 then raise exception 'Add at least one interest.'; end if;
     if e.max_interests is not null and size>e.max_interests and i is distinct from (select p.interests from swipe_santa.profiles p where p.user_id=member_id) then
       raise exception 'Choose no more than % interests.',e.max_interests;
     end if;
     if (i||' '||l||' '||a) ~* '([[:alnum:]._%+-]+@[[:alnum:].-]+[.][a-z]{2,}|https?://|www[.]|[0-9][0-9 +().-]{8,}[0-9])' then
       raise exception 'Please remove contact details or links from your gift clues.';
     end if;
     update swipe_santa.profiles set name=n,interests=i,likes=l,avoid=a,team_id=team_key where user_id=member_id;
   elsif op='bulk_teammate_gender' then
     if jsonb_typeof(payload->'edits') is distinct from 'array' then raise exception 'Choose teammates to update.'; end if;
     if jsonb_array_length(payload->'edits') not between 1 and 500 then raise exception 'Update up to 500 teammates at a time.'; end if;
     if (select count(distinct entry->>'user_id') from jsonb_array_elements(payload->'edits') as entries(entry))<>jsonb_array_length(payload->'edits') then
       raise exception 'Select each teammate only once.';
     end if;
     for edit_row in select value from jsonb_array_elements(payload->'edits') loop
       if not (edit_row ? 'gender') or jsonb_typeof(edit_row->'gender') not in ('null','string') then raise exception 'Choose a gender option or clear it.'; end if;
       gender_value:=edit_row->>'gender';
       if gender_value is not null and gender_value not in ('woman','man','non_binary','other','prefer_not_to_say') then
         raise exception 'Choose a valid gender option.';
       end if;
       select u.id into member_id from auth.users u where u.id::text=edit_row->>'user_id' and
         (exists(select 1 from swipe_santa.profiles p where p.user_id=u.id) or exists(select 1 from swipe_santa.check_ins c where c.user_id=u.id));
       if not found then raise exception 'Choose a teammate from the roster.'; end if;
       if gender_value is null then
         delete from swipe_santa.teammate_gender where user_id=member_id;
       else
         insert into swipe_santa.teammate_gender(user_id,gender) values(member_id,gender_value)
         on conflict(user_id) do update set gender=excluded.gender;
       end if;
     end loop;
   elsif op='set_pending_interests' then$a$);
 fn:=replace(fn,match_gate,$a$ if e.phase='revealed' or (e.phase='drawn' and e.clues_at<=clock_now) then
   select case when e.phase='revealed'$a$);
 fn:=replace(fn,status_key,$a$'reveal_at',e.reveal_at,'clues_at',e.clues_at,
   'clues_visible',coalesce(e.phase='revealed' or (e.phase='drawn' and e.clues_at<=clock_now),false),'clue_style',e.clue_style,$a$);
 fn:=replace(fn,saved_roster,$a$'gift_poem',p.gift_poem,'user_id',p.user_id,'team_id',p.team_id,
        'gender',(select x.gender from swipe_santa.teammate_gender x where x.user_id=p.user_id))$a$);
 fn:=replace(fn,pending_roster,$a$'user_id',c.user_id,'draft_interests',c.draft_interests,
        'gender',(select x.gender from swipe_santa.teammate_gender x where x.user_id=c.user_id))$a$);
 execute fn;
end
$migration$;
commit;
