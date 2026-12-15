begin;
do $migration$
declare
 fn text:=pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 perms text:=$patch$'set_pending_interests','set_reveal_schedule',$patch$;
 old_schedule text:=$patch$   elsif op='set_reveal_schedule' then
     if e.phase not in ('locked','drawn') then raise exception 'Lock signups before scheduling the reveals. Released schedules cannot be changed.'; end if;
     if coalesce(payload->>'clues_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$'
        or coalesce(payload->>'reveal_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' then
       raise exception 'Choose both reveal dates.';
     end if;
     next_clues:=(payload->>'clues_at')::timestamptz;
     next_reveal:=(payload->>'reveal_at')::timestamptz;
     if e.phase='drawn' and e.clues_at<=clock_now then
       if next_clues is distinct from e.clues_at then raise exception 'Gift clues are already visible; that time is locked.'; end if;
     elsif next_clues<=clock_now then
       raise exception 'Choose a future gift clue time.';
     end if;
     if next_reveal<=greatest(clock_now,next_clues) then
       raise exception 'The name reveal must be after the clue release and in the future.';
     end if;
     update swipe_santa.event set clues_at=next_clues,reveal_at=next_reveal where id=1 returning * into e;
$patch$;
 new_schedule text:=$patch$   elsif op='set_reveal_schedule' then
     if e.phase not in ('locked','drawn') then raise exception 'Lock signups before scheduling the reveals. Released schedules cannot be changed.'; end if;
     if not (payload ? 'clues_at') then
       if e.clues_at is null then raise exception 'Set the gift clue time first.'; end if;
       if coalesce(payload->>'reveal_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' then
         raise exception 'Choose a name reveal date and time.';
       end if;
       next_reveal:=(payload->>'reveal_at')::timestamptz;
       if next_reveal<=greatest(clock_now,e.clues_at) then
         raise exception 'The name reveal must be after the clue release and in the future.';
       end if;
       update swipe_santa.event set reveal_at=next_reveal where id=1 returning * into e;
     else
       if coalesce(payload->>'clues_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$'
          or coalesce(payload->>'reveal_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' then
         raise exception 'Choose both reveal dates.';
       end if;
       next_clues:=(payload->>'clues_at')::timestamptz;
       next_reveal:=(payload->>'reveal_at')::timestamptz;
       if e.phase='drawn' and e.clues_at<=clock_now then
         if next_clues is distinct from e.clues_at then raise exception 'Gift clues are already visible; that time is locked.'; end if;
       elsif next_clues<=clock_now then
         raise exception 'Choose a future gift clue time.';
       end if;
       if next_reveal<=greatest(clock_now,next_clues) then
         raise exception 'The name reveal must be after the clue release and in the future.';
       end if;
       update swipe_santa.event set clues_at=next_clues,reveal_at=next_reveal where id=1 returning * into e;
     end if;
   elsif op='set_clue_at' then
     if coalesce(payload->>'clues_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' then
       raise exception 'Choose a gift clue date and time.';
     end if;
     next_clues:=(payload->>'clues_at')::timestamptz;
     if e.phase in ('setup','signup','locked') and next_clues<=clock_now then
       raise exception 'Choose a future gift clue time before the draw.';
     end if;
     if e.reveal_at is not null and next_clues>=e.reveal_at then
       raise exception 'The gift clue time must be before the name reveal.';
     end if;
     update swipe_santa.event set clues_at=next_clues where id=1;
     -- Preserve the effective 'revealed' phase computed from the server clock.
     e.clues_at:=next_clues;
$patch$;
begin
 if strpos(fn,$patch$elsif op='set_clue_at' then$patch$)>0 then return; end if;
 if length(fn)-length(replace(fn,perms,''))<>length(perms)
    or length(fn)-length(replace(fn,old_schedule,''))<>length(old_schedule) then
   raise exception 'Expected reveal scheduling workflow not found; no changes applied.';
 end if;
 fn:=replace(fn,perms,perms||$patch$'set_clue_at',$patch$);
 execute replace(fn,old_schedule,new_schedule);
end
$migration$;
commit;
