begin;
alter table swipe_santa.check_ins add column if not exists draft_team_id uuid references swipe_santa.teams(id) on delete set null;
alter table swipe_santa.profiles add column if not exists included_without_clues boolean not null default false;

-- Called only by the organizer's locked draw transaction, never by a read or a
-- team edit. A missing team aborts the whole draw rather than dropping people.
create or replace function swipe_santa.include_pending_signins(company_domain text) returns void
language plpgsql set search_path='' as $pending$
declare eligible_ids uuid[];
begin
 select array_agg(u.id) into eligible_ids
 from swipe_santa.check_ins c join auth.users u on u.id=c.user_id
 where not exists(select 1 from swipe_santa.profiles p where p.user_id=u.id)
   and u.email_confirmed_at is not null and split_part(lower(u.email),'@',2)=company_domain
   and exists (select 1 from auth.identities a where a.user_id=u.id and a.provider='google'
     and lower(a.identity_data->>'email')=lower(u.email) and a.identity_data->>'email_verified'='true');
 if coalesce(cardinality(eligible_ids),0)=0 then return; end if;
 if exists(select 1 from swipe_santa.check_ins c where c.user_id=any(eligible_ids) and c.draft_team_id is null) then
   raise exception 'Set a team for each pending teammate in Organizer → Teammates before drawing or reshuffling.';
 end if;
 insert into swipe_santa.profiles(user_id,name,interests,likes,avoid,team_id,included_without_clues)
 select u.id,coalesce(nullif(left(btrim(g.identity_data->>'full_name'),70),''),
   nullif(left(btrim(g.identity_data->>'name'),70),''),left(initcap(translate(split_part(u.email,'@',1),'._-','   ')),70)),
   coalesce(c.draft_interests,''),'','',c.draft_team_id,true
 from swipe_santa.check_ins c join auth.users u on u.id=c.user_id
 join lateral (
   select a.identity_data from auth.identities a where a.user_id=u.id and a.provider='google'
     and lower(a.identity_data->>'email')=lower(u.email) and a.identity_data->>'email_verified'='true'
   limit 1
 ) g on true
 where u.id=any(eligible_ids);
end
$pending$;
revoke all on function swipe_santa.include_pending_signins(text) from public,anon,authenticated;

create or replace function swipe_santa.assignment_version() returns text
language sql stable set search_path='' as $version$
  select md5(coalesce(string_agg(m.giver::text||':'||m.recipient::text,',' order by m.giver),''))
  from swipe_santa.matches m
$version$;
revoke all on function swipe_santa.assignment_version() from public, anon, authenticated;

do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 vars text := $a$ member_id uuid; edit_row jsonb; gender_value text; saved_team uuid;$a$;
 role_gate text := $a$   'swap_recipients','edit_teammate','bulk_teammate_gender') then$a$;
 admin_result text := $a$   ),'can_swap',e.phase='drawn');$a$;
 action_gate text := $a$   elsif op='swap_recipients' then$a$;
 draw_count text := $a$     select count(*) into size from swipe_santa.profiles;$a$;
 own_keys text := $a$'team_id',p.team_id) into own$a$;
 pending_keys text := $a$'user_id',c.user_id,'draft_interests',c.draft_interests,$a$;
 saved_keys text := $a$'gift_poem',p.gift_poem,'user_id',p.user_id,'team_id',p.team_id,$a$;
 edit_card text := $a$update swipe_santa.profiles set name=n,interests=i,likes=l,avoid=a,team_id=team_key where user_id=member_id;$a$;
 old_clue text := $a$when e.clue_style='summary' then jsonb_build_object('summary',swipe_santa.gift_summary(p.interests,p.likes))$a$;
 marker text;
begin
 if strpos(fn,'''reshuffle''')>0 then return; end if;
 foreach marker in array array[vars,role_gate,admin_result,action_gate,draw_count,pending_keys,saved_keys,edit_card,old_clue,own_keys] loop
   if length(fn)-length(replace(fn,marker,''))<>length(marker) then
     raise exception 'Expected Secret Santa assignment workflow not found; no changes applied.';
   end if;
 end loop;
 fn:=replace(fn,vars,vars||$a$
 draw_tries int; is_different boolean; original_size int;$a$);
 fn:=replace(fn,role_gate,$a$   'set_pending_team','reshuffle','swap_recipients','edit_teammate','bulk_teammate_gender') then$a$);
 fn:=replace(fn,admin_result,$a$   ),'can_swap',e.phase='drawn',
      'draw_version',swipe_santa.assignment_version());$a$);
 fn:=replace(fn,own_keys,$a$'team_id',p.team_id,'included_without_clues',p.included_without_clues) into own$a$);
 fn:=replace(fn,pending_keys,$a$'user_id',c.user_id,'draft_interests',c.draft_interests,
        'team_id',c.draft_team_id,'team',(select t.name from swipe_santa.teams t where t.id=c.draft_team_id),$a$);
 fn:=replace(fn,saved_keys,$a$'gift_poem',p.gift_poem,'user_id',p.user_id,'team_id',p.team_id,
        'included_without_clues',p.included_without_clues,$a$);
 fn:=replace(fn,edit_card,$a$update swipe_santa.profiles set name=n,interests=i,likes=l,avoid=a,team_id=team_key,included_without_clues=false where user_id=member_id;$a$);
 fn:=replace(fn,old_clue,$a$when p.included_without_clues and p.interests='' then
       jsonb_build_object('clue','Your recipient joined but hasn’t saved gift clues yet. A thoughtful surprise is welcome.')
     when e.clue_style='summary' then jsonb_build_object('summary',swipe_santa.gift_summary(p.interests,p.likes))$a$);
 fn:=replace(fn,draw_count,$a$     if op='draw' then perform swipe_santa.include_pending_signins(split_part(mail,'@',2)); end if;
     select count(*) into size from swipe_santa.profiles;$a$);
 fn:=replace(fn,action_gate,$a$   elsif op='set_pending_team' then
     if e.phase='revealed' then raise exception 'Teams are locked after names are revealed.'; end if;
     select t.id into team_key from swipe_santa.teams t where t.id::text=payload->>'team_id';
     if team_key is null then raise exception 'Pick a team from the organizer’s list.'; end if;
     update swipe_santa.check_ins c set draft_team_id=team_key
     where c.user_id::text=payload->>'user_id'
       and not exists(select 1 from swipe_santa.profiles p where p.user_id=c.user_id);
     if not found then raise exception 'This teammate is no longer pending.'; end if;
   elsif op='reshuffle' then
     if e.phase<>'drawn' then raise exception 'You can reshuffle only after the first draw and before names are revealed.'; end if;
     if payload->'confirm_reshuffle' is distinct from 'true'::jsonb then
       raise exception 'Confirm that you want to replace the current assignments.';
     end if;
     if swipe_santa.assignment_version() is distinct from payload->>'draw_version' then
       raise exception 'Assignments changed. Refresh them before reshuffling.';
     end if;
     if e.clues_at<=clock_now and payload->'confirm_live_reshuffle' is distinct from 'true'::jsonb then
       raise exception 'Gift clues are already visible. Confirm the live reshuffle before continuing.';
     end if;
     select count(*) into original_size from swipe_santa.matches;
     if original_size<2 or original_size<>(select count(*) from swipe_santa.profiles) then
       raise exception 'The draw does not match the current roster. No assignments changed.';
     end if;
     perform swipe_santa.include_pending_signins(split_part(mail,'@',2));
     select count(*) into size from swipe_santa.profiles;
     if exists(select 1 from swipe_santa.profiles where team_id is null) then
       raise exception 'Every teammate needs a team before reshuffling.';
     end if;
     select max(team_size) into biggest from (select count(*) team_size from swipe_santa.profiles group by team_id) t;
     if 2*biggest>size then raise exception 'There is no valid cross-team draw for this roster.'; end if;
     is_different:=false;
     for draw_tries in 1..24 loop
       with shuffled_teams as materialized (
         select id,gen_random_uuid() as order_key from swipe_santa.teams
       )
       select array_agg(p.user_id order by t.order_key,gen_random_uuid()) into people
       from swipe_santa.profiles p join shuffled_teams t on t.id=p.team_id;
       select size<>original_size or exists (
         select 1 from generate_series(1,size) as s(idx)
         join swipe_santa.matches m on m.giver=people[s.idx]
         where m.recipient<>people[1+(s.idx+biggest-1)%size]
       ) into is_different;
       exit when is_different;
     end loop;
     if not is_different then raise exception 'No different draw was found. The current assignments are unchanged.'; end if;
     -- Recheck the clock right before writing, in case a release time passed during validation.
     clock_now:=clock_timestamp();
     if e.clues_at is not null and e.reveal_at<=clock_now then
       raise exception 'Names have already been revealed. No assignments changed.';
     end if;
     if e.clues_at<=clock_now and payload->'confirm_live_reshuffle' is distinct from 'true'::jsonb then
       raise exception 'Gift clues just became visible. Confirm the live reshuffle before continuing.';
     end if;
     delete from swipe_santa.matches;
     insert into swipe_santa.matches(giver,recipient)
       select g.user_id,r.user_id from generate_series(1,size) as s(idx)
       join swipe_santa.profiles g on g.user_id=people[s.idx]
       join swipe_santa.profiles r on r.user_id=people[1+(s.idx+biggest-1)%size]
       where g.user_id<>r.user_id and g.team_id<>r.team_id;
     get diagnostics inserted=row_count;
     if inserted<>size then raise exception 'Could not complete a cross-team reshuffle. No assignments changed.'; end if;
   elsif op='swap_recipients' then$a$);
 execute fn;
end
$migration$;
commit;
