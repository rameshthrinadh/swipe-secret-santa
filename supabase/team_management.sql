create or replace function swipe_santa.dispatch(op text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); mail text; organizer boolean; e swipe_santa.event; own jsonb; target jsonb; out jsonb;
 n text; i text; l text; a text; people uuid[]; size int; biggest int; inserted int; team_key uuid; team_name text;
begin
 if actor is null then raise exception 'Sign in with your Swipe Google account.' using errcode='42501'; end if;
 select lower(u.email) into mail from auth.users u
 where u.id=actor and u.email_confirmed_at is not null and exists (
   select 1 from auth.identities h where h.user_id=u.id and h.provider='google'
   and lower(h.identity_data->>'email')=lower(u.email) and h.identity_data->>'email_verified'='true'
 );
 if mail is null or mail !~ '^[^@[:space:]]+@company[.]example[.]com$' then
   raise exception 'A verified @company.example.com Google account is required.' using errcode='42501';
 end if;
 organizer := mail = 'organizer@company.example.com';
 if op in ('status','assignments') then
   select * into e from swipe_santa.event where id=1;
 else
   select * into e from swipe_santa.event where id=1 for update;
 end if;
 if op='assignments' then
   if not organizer then raise exception 'Organizer access required.' using errcode='42501'; end if;
   if e.phase<>'revealed' then raise exception 'Assignments stay sealed until reveal day.' using errcode='42501'; end if;
   return jsonb_build_object('assignments',(
     select coalesce(jsonb_agg(jsonb_build_object('giver',g.name,'recipient',r.name) order by lower(g.name),m.giver),'[]'::jsonb)
     from swipe_santa.matches m
     join swipe_santa.profiles g on g.user_id=m.giver
     join swipe_santa.profiles r on r.user_id=m.recipient
   ));
 elsif op in ('configure','lock','draw','reveal','add_team','rename_team','delete_team') then
   if not organizer then raise exception 'Organizer access required.' using errcode='42501'; end if;
   if op in ('lock','draw') then
     if (op='lock' and e.phase<>'signup') or (op='draw' and e.phase<>'locked') then
       raise exception 'Lock signups first; a completed draw cannot be rerun.';
     end if;
     select count(*) into size from swipe_santa.profiles;
     if size<2 then raise exception 'At least two completed profiles are required.'; end if;
     if exists(select 1 from swipe_santa.profiles where team_id is null) then
       raise exception 'Every teammate needs to select a team before signups can be locked.';
     end if;
     select max(team_size) into biggest from (select count(*) team_size from swipe_santa.profiles group by team_id) t;
     if 2*biggest>size then
       raise exception 'One team has more than half the signups. More people from other teams need to join before the draw.';
     end if;
   end if;
   if op in ('add_team','rename_team','delete_team') then
     if e.phase not in ('setup','signup') then raise exception 'Teams are locked.'; end if;
     if op<>'add_team' then
       select id into team_key from swipe_santa.teams where id::text=payload->>'team_id' for update;
       if team_key is null then raise exception 'That team is no longer on the list.'; end if;
     end if;
     if op='delete_team' then
       if exists(select 1 from swipe_santa.profiles where team_id=team_key) then
         raise exception 'This team still has teammates. Only empty teams can be deleted.';
       end if;
       delete from swipe_santa.teams where id=team_key;
     else
       team_name:=trim(regexp_replace(coalesce(payload->>'name',''),'[[:space:]]+',' ','g'));
       if char_length(team_name) not between 1 and 60 then raise exception 'Enter a team name from 1 to 60 characters.'; end if;
       begin
         if op='add_team' then insert into swipe_santa.teams(name) values(team_name);
         else update swipe_santa.teams set name=team_name where id=team_key;
         end if;
       exception when unique_violation then raise exception 'That team is already on the list.';
       end;
     end if;
   elsif op='configure' then
     if e.phase not in ('setup','signup') then raise exception 'Settings are locked.'; end if;
     if (payload->>'signup_at')::timestamptz is null or (payload->>'exchange_at')::timestamptz is null or (payload->>'budget')::integer is null
        or (payload->>'signup_at')::timestamptz <= now()
        or (payload->>'exchange_at')::timestamptz <= (payload->>'signup_at')::timestamptz then
       raise exception 'Choose a future cutoff, a later exchange time, and a valid budget.';
     end if;
     update swipe_santa.event set phase='signup', budget=(payload->>'budget')::int,
       signup_at=(payload->>'signup_at')::timestamptz, exchange_at=(payload->>'exchange_at')::timestamptz
       where id=1 returning * into e;
   elsif op='lock' then
     update swipe_santa.event set phase='locked' where id=1 returning * into e;
   elsif op='draw' then
     -- Shuffle team order and member order. Each team's contiguous block has at most
     -- biggest entries. Rotating by biggest cannot map a position into its own block,
     -- including across the wrap, because biggest <= size/2.
     with shuffled_teams as materialized (
       select id,gen_random_uuid() as order_key from swipe_santa.teams
     )
     select array_agg(p.user_id order by t.order_key,gen_random_uuid()) into people
     from swipe_santa.profiles p join shuffled_teams t on t.id=p.team_id;
     insert into swipe_santa.matches(giver,recipient)
      select g.user_id,r.user_id
      from generate_series(1,size) p(pos)
      join swipe_santa.profiles g on g.user_id=people[p.pos]
      join swipe_santa.profiles r on r.user_id=people[1+(p.pos+biggest-1)%size]
      where g.team_id<>r.team_id;
     get diagnostics inserted = row_count;
     if inserted<>size then raise exception 'Could not complete a cross-team draw. No assignments were saved.'; end if;
     update swipe_santa.event set phase='drawn' where id=1 returning * into e;
   elsif op='reveal' then
     if e.phase<>'drawn' then raise exception 'Complete the draw before revealing.'; end if;
     update swipe_santa.event set phase='revealed' where id=1 returning * into e;
   end if;
 elsif op='profile' then
   if e.phase<>'signup' or now()>=e.signup_at then raise exception 'Signups are closed.'; end if;
   if (select count(*) from swipe_santa.teams)<2 then raise exception 'The organizer needs to add at least two teams before signup.'; end if;
   select id into team_key from swipe_santa.teams where id::text = payload->>'team_id';
   if team_key is null then raise exception 'Pick your team from the organizer’s list.'; end if;
   n:=trim(coalesce(payload->>'name','')); i:=trim(coalesce(payload->>'interests',''));
   l:=trim(coalesce(payload->>'likes','')); a:=trim(coalesce(payload->>'avoid',''));
   if char_length(n) not between 1 and 70 or char_length(i) not between 1 and 300 or char_length(l) not between 1 and 600 or char_length(a)>400 then
     raise exception 'Name, interests and gift ideas must be within their limits.';
   end if;
   if (i||' '||l||' '||a) ~* '([[:alnum:]._%+-]+@[[:alnum:].-]+[.][a-z]{2,}|https?://|[0-9][0-9 +().-]{8,}[0-9])' then
     raise exception 'Please remove contact details or links from your gift clues.';
   end if;
   insert into swipe_santa.profiles(user_id,name,interests,likes,avoid,team_id) values(actor,n,i,l,a,team_key)
   on conflict(user_id) do update set name=excluded.name, interests=excluded.interests, likes=excluded.likes, avoid=excluded.avoid, team_id=excluded.team_id;
 elsif op<>'status' then raise exception 'Unknown action.';
 end if;
 select jsonb_build_object('name',p.name,'interests',p.interests,'likes',p.likes,'avoid',p.avoid,'team_id',p.team_id) into own
 from swipe_santa.profiles p where p.user_id=actor;
 if e.phase in ('drawn','revealed') then
   select jsonb_build_object('interests',p.interests,'likes',p.likes,'avoid',p.avoid) ||
     case when e.phase='revealed' then jsonb_build_object('name',p.name) else '{}'::jsonb end into target
   from swipe_santa.matches m join swipe_santa.profiles p on p.user_id=m.recipient where m.giver=actor;
 end if;
 out:=jsonb_build_object('phase',e.phase,'budget',e.budget,'signup_at',e.signup_at,'exchange_at',e.exchange_at,
    'profile',own,'match',target,'admin',organizer,'configured',true,
    'teams',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) order by lower(t.name)),'[]'::jsonb) from swipe_santa.teams t));
 if organizer then
    out:=out||jsonb_build_object('roster',(
      select coalesce(jsonb_agg(jsonb_build_object('name',p.name,'email',u.email,'joined_at',p.created_at,'team',t.name)
        order by lower(p.name), p.user_id),'[]'::jsonb)
      from swipe_santa.profiles p join auth.users u on u.id=p.user_id left join swipe_santa.teams t on t.id=p.team_id
    ));
 end if;
 return out;
end
$$;
