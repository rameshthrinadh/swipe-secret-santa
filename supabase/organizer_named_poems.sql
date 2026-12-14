begin;
-- Only the existing organizer roster receives the author-to-poem link. Leave
-- the individual match payload and timed organizer assignment gate untouched.
do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 prior_roster text := $a$'joined_at',p.created_at,'team',t.name,'interests',p.interests,'likes',p.likes,'avoid',p.avoid)$a$;
begin
 if strpos(fn,'''gift_poem'',p.gift_poem')>0 then return; end if;
 if strpos(fn,'''include_poems''')=0
    or strpos(fn,$a$ if organizer then
    out:=out||jsonb_build_object('roster',$a$)=0
    or length(fn)-length(replace(fn,prior_roster,''))<>length(prior_roster) then
   raise exception 'Expected organizer-only Santa roster not found; no changes applied.';
 end if;
 fn:=replace(fn,prior_roster,$a$'joined_at',p.created_at,'team',t.name,'interests',p.interests,'likes',p.likes,'avoid',p.avoid,'gift_poem',p.gift_poem)$a$);
 execute fn;
end
$migration$;
commit;
