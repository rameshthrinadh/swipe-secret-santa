begin;
alter table swipe_santa.profiles add column if not exists gift_poem text;

create or replace function swipe_santa.save_profile_poem() returns trigger
language plpgsql set search_path='' as $poem$
begin
 if tg_op='UPDATE' then
   if new.interests is not distinct from old.interests and new.likes is not distinct from old.likes
      and old.gift_poem is not null then
     new.gift_poem:=old.gift_poem;
     return new;
   end if;
 end if;
 new.gift_poem:=swipe_santa.poetic_clue(new.interests,new.likes,new.user_id::text);
 return new;
end
$poem$;
revoke all on function swipe_santa.save_profile_poem() from public, anon, authenticated;

drop trigger if exists swipe_santa_save_profile_poem on swipe_santa.profiles;
create trigger swipe_santa_save_profile_poem
before insert or update of interests,likes on swipe_santa.profiles
for each row execute function swipe_santa.save_profile_poem();

-- Backfill existing saved profiles. Do not disclose names, rearrange matches,
-- change event phase, or overwrite a poem from a prior successful run.
update swipe_santa.profiles p
set gift_poem=swipe_santa.poetic_clue(p.interests,p.likes,p.user_id::text)
where gift_poem is null;
alter table swipe_santa.profiles alter column gift_poem set not null;

do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 prior_clue text := $a$else jsonb_build_object('clue',swipe_santa.poetic_clue(p.interests,p.likes,m.giver::text||':'||m.recipient::text))$a$;
 prior_status text := $a$ return out;$a$;
 marker text;
begin
 if strpos(fn,'''include_poems''')>0 then return; end if;
 foreach marker in array array[prior_clue,prior_status] loop
   if length(fn)-length(replace(fn,marker,''))<>length(marker) then
     raise exception 'Expected randomized poetic-clue dispatch not found; no changes applied.';
   end if;
 end loop;
 fn:=replace(fn,prior_clue,$a$else jsonb_build_object('clue',p.gift_poem)$a$);
 fn:=replace(fn,prior_status,$a$ if organizer and op in ('status','check_in') and payload->'include_poems'='true'::jsonb then
   out:=out||jsonb_build_object('poems',(
     select coalesce(jsonb_agg(jsonb_build_object('clue',p.gift_poem) ||
       (case when e.phase='revealed' then jsonb_build_object('name',p.name) else '{}'::jsonb end)
       order by (case when e.phase='revealed' then lower(p.name) else pg_catalog.md5(p.user_id::text||':poem-list') end),p.user_id),'[]'::jsonb)
     from swipe_santa.profiles p
   ));
 end if;
 return out;$a$);
 execute fn;
end
$migration$;
commit;
