begin;
alter table swipe_santa.event add column if not exists reveal_at timestamptz;

-- Patch the installed dispatch, preserving its site-specific sign-in and organizer rules.
-- Every expected anchor must occur exactly once or the transaction fails.
do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 role_gate text := $a$'delete_team','set_interest_limit','set_profile_edit_policy') then$a$;
 phase_gate text := $a$ if op='assignments' then$a$;
 draw_phase text := $a$(op='draw' and e.phase<>'locked')$a$;
 draw_check text := $a$     select count(*) into size from swipe_santa.profiles;$a$;
 setup_action text := $a$   elsif op='set_profile_edit_policy' then$a$;
 manual_reveal text := $a$   elsif op='reveal' then
     if e.phase<>'drawn' then raise exception 'Complete the draw before revealing.'; end if;
     update swipe_santa.event set phase='revealed' where id=1 returning * into e;$a$;
 target_gate text := $a$ if e.phase in ('drawn','revealed') then$a$;
 status_key text := $a$'exchange_at',e.exchange_at,$a$;
 marker text;
begin
 if strpos(fn, '''set_reveal_at''')>0 then return; end if;
 foreach marker in array array[role_gate,phase_gate,draw_phase,draw_check,setup_action,manual_reveal,target_gate,status_key] loop
   if length(fn)-length(replace(fn,marker,''))<>length(marker) then
     raise exception 'Expected Secret Santa dispatch not found; no changes applied.';
   end if;
 end loop;
 fn:=replace(fn,role_gate,$a$'delete_team','set_interest_limit','set_profile_edit_policy','set_reveal_at') then$a$);
 fn:=replace(fn,phase_gate,$a$ -- Effective phase is derived from database time, never a browser value.
 if e.phase='drawn' and pg_catalog.clock_timestamp()>=e.reveal_at then
   e.phase:='revealed';
 end if;
 if op='assignments' then$a$);
 fn:=replace(fn,draw_phase,$a$(op='draw' and e.phase not in ('signup','locked'))$a$);
 fn:=replace(fn,draw_check,$a$     if op='draw' and (e.reveal_at is null or e.reveal_at<=pg_catalog.clock_timestamp()) then
       raise exception 'Set a future reveal date and time before assigning gifts.';
     end if;
     select count(*) into size from swipe_santa.profiles;$a$);
 fn:=replace(fn,setup_action,$a$   elsif op='set_reveal_at' then
     -- An older draw without a schedule may set one once; all other draws freeze it.
     if e.phase not in ('setup','signup','locked') and not (e.phase='drawn' and e.reveal_at is null) then
       raise exception 'The reveal schedule is locked once gifts are assigned.';
     end if;
     if jsonb_typeof(payload->'reveal_at') is distinct from 'string'
        or payload->>'reveal_at' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' then
       raise exception 'Choose a valid reveal date and time with a time zone.';
     end if;
     if (payload->>'reveal_at')::timestamptz<=pg_catalog.clock_timestamp() then
       raise exception 'Choose a future reveal date and time.';
     end if;
     update swipe_santa.event set reveal_at=(payload->>'reveal_at')::timestamptz where id=1 returning * into e;
   elsif op='set_profile_edit_policy' then$a$);
 fn:=replace(fn,manual_reveal,$a$   elsif op='reveal' then
     raise exception 'Names stay sealed until the scheduled reveal. They unlock automatically.' using errcode='42501';$a$);
 fn:=replace(fn,target_gate,$a$ if e.phase='revealed' then$a$);
 fn:=replace(fn,status_key,$a$'exchange_at',e.exchange_at,'reveal_at',e.reveal_at,$a$);
 execute fn;
end
$migration$;
commit;
