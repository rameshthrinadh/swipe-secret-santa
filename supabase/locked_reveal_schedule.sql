begin;
do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 old_gate text := $a$     if e.phase<>'drawn' then raise exception 'Run the draw before scheduling the reveals.'; end if;$a$;
 old_freeze text := $a$     if e.clues_at<=clock_now then
       if next_clues is distinct from e.clues_at$a$;
 draw_anchor text := $a$   elsif op='draw' then
     -- Shuffle team order$a$;
 marker text;
begin
 if strpos(fn,'Lock signups before scheduling the reveals.')>0 then return; end if;
 foreach marker in array array[old_gate,old_freeze,draw_anchor] loop
   if length(fn)-length(replace(fn,marker,''))<>length(marker) then
     raise exception 'Expected two-stage reveal workflow not found; no changes applied.';
   end if;
 end loop;
 fn:=replace(fn,old_gate,$a$     if e.phase not in ('locked','drawn') then raise exception 'Lock signups before scheduling the reveals. Released schedules cannot be changed.'; end if;$a$);
 fn:=replace(fn,old_freeze,$a$     if e.phase='drawn' and e.clues_at<=clock_now then
       if next_clues is distinct from e.clues_at$a$);
 fn:=replace(fn,draw_anchor,$a$   elsif op='draw' then
     if e.clues_at is not null and e.clues_at<=clock_now then
       raise exception 'The scheduled clue time has passed. Set a new future clue time before running the draw.';
     end if;
     -- Shuffle team order$a$);
 execute fn;
end
$migration$;
commit;
