begin;
do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 old_delete text := $a$     delete from swipe_santa.matches;
     insert into swipe_santa.matches(giver,recipient)$a$;
begin
 if strpos(fn,'delete from swipe_santa.matches where giver=any(people);')>0 then return; end if;
 if strpos(fn,'''reshuffle''')=0
    or length(fn)-length(replace(fn,old_delete,''))<>length(old_delete) then
   raise exception 'Expected Secret Santa reshuffle handler not found; no changes applied.';
 end if;
 fn:=replace(fn,old_delete,$a$     -- Only replace the original givers from this draw. Supabase rejects
     -- unqualified deletes. A mismatched row count rolls the transaction back.
     delete from swipe_santa.matches where giver=any(people);
     get diagnostics inserted=row_count;
     if inserted<>original_size then
       raise exception 'The existing draw no longer matches the roster. No assignments changed.';
     end if;
     insert into swipe_santa.matches(giver,recipient)$a$);
 execute fn;
end
$migration$;
commit;
