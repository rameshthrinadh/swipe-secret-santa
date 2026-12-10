begin;
alter table swipe_santa.event add column if not exists max_interests smallint
 check (max_interests between 1 and 150);

do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 prior_admin text := $a$'reveal','add_team','rename_team','delete_team') then$a$;
 prior_config text := $a$elsif op='configure' then$a$;
 prior_validate text := $a$if char_length(n) not between 1 and 70$a$;
 prior_status text := $a$'profile',own,'match',target,'admin',organizer,'configured',true,$a$;
 marker text;
begin
 if strpos(fn, '''set_interest_limit''') > 0 then return; end if;
 foreach marker in array array[prior_admin,prior_config,prior_validate,prior_status] loop
  if length(fn)-length(replace(fn,marker,'')) <> length(marker) then
   raise exception 'Expected Secret Santa dispatch is not installed; no changes applied.';
  end if;
 end loop;
 if strpos(fn,'pending_roster')=0 or strpos(fn,'if not organizer then')=0 then
  raise exception 'Expected organizer and roster rules not found.';
 end if;
 fn:=replace(fn,prior_admin,$a$'reveal','add_team','rename_team','delete_team','set_interest_limit') then$a$);
 fn:=replace(fn,prior_config,$a$elsif op='set_interest_limit' then
     if e.phase not in ('setup','signup') then raise exception 'Settings are locked.'; end if;
     if not (payload ? 'max_interests') then raise exception 'Enter a limit or explicitly clear it.'; end if;
     if payload->>'max_interests' is not null then
       if payload->>'max_interests' !~ '^[0-9]{1,3}$' then
         raise exception 'Enter a whole number from 1 to 150.';
       end if;
       if (payload->>'max_interests')::int not between 1 and 150 then
         raise exception 'Enter a whole number from 1 to 150.';
       end if;
     end if;
     update swipe_santa.event set max_interests=(payload->>'max_interests')::smallint where id=1 returning * into e;
   elsif op='configure' then$a$);
 fn:=replace(fn,prior_validate,$a$select count(distinct nullif(lower(trim(regexp_replace(piece,'[[:space:]]+',' ','g'))),''))
     into size from regexp_split_to_table(i,',') as parts(piece);
   if size<1 then raise exception 'Add at least one interest.'; end if;
   if e.max_interests is not null and size>e.max_interests then
     raise exception 'Choose no more than % interests.',e.max_interests;
   end if;
   if char_length(n) not between 1 and 70$a$);
 fn:=replace(fn,prior_status,$a$'profile',own,'match',target,'admin',organizer,'configured',true,'max_interests',e.max_interests,$a$);
 execute fn;
end
$migration$;

commit;
