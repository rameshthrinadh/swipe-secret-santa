begin;
alter table swipe_santa.event add column if not exists assignment_changes_enabled boolean not null default false;

do $migration$
declare
 fn text:=pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 capability text:=$a$'can_swap',e.phase='drawn',$a$;
 swap_branch text:=$a$   elsif op='swap_recipients' then$a$;
 reshuffle_branch text:=$a$   elsif op='reshuffle' then$a$;
 marker text;
begin
 if strpos(fn,'e.assignment_changes_enabled')>0 then return; end if;
 foreach marker in array array[capability,swap_branch,reshuffle_branch] loop
   if length(fn)-length(replace(fn,marker,''))<>length(marker) then
     raise exception 'Expected assignment workflow not found; no changes applied.';
   end if;
 end loop;
 fn:=replace(fn,capability,$a$'can_swap',e.phase='drawn' and e.assignment_changes_enabled,$a$);
 fn:=replace(fn,swap_branch,swap_branch||$a$
     if not e.assignment_changes_enabled then raise exception 'Assignment changes are paused.' using errcode='42501'; end if;$a$);
 fn:=replace(fn,reshuffle_branch,reshuffle_branch||$a$
     if not e.assignment_changes_enabled then raise exception 'Assignment changes are paused.' using errcode='42501'; end if;$a$);
 execute fn;
end
$migration$;
commit;
