begin;
alter table swipe_santa.event
 add column if not exists signoff_snow_gal text not null default 'Your mystery snow gal' check (char_length(signoff_snow_gal) between 1 and 100),
 add column if not exists signoff_snow_guy text not null default 'Your mystery snow guy' check (char_length(signoff_snow_guy) between 1 and 100);

-- Sharing a gendered sign-off is voluntary and separate from private organizer gender entries.
create table if not exists swipe_santa.clue_signoff_choices (
 user_id uuid primary key references auth.users(id) on delete cascade,
 choice text not null check (choice in ('snow_gal','snow_guy'))
);
alter table swipe_santa.clue_signoff_choices enable row level security;
revoke all on table swipe_santa.clue_signoff_choices from public,anon,authenticated;

do $migration$
declare
 fn text:=pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 old text;
 new text;
begin
 if strpos(fn,$p$elsif op='set_signoff_lines' then$p$)>0 then return; end if;
 old:=$p$'bulk_teammate_details','set_match_notice') then$p$;
 new:=$p$'bulk_teammate_details','set_match_notice','set_signoff_lines') then$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected clue sign-off integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$   elsif op='set_match_notice' then$p$;
 new:=$p$   elsif op='set_signoff_lines' then
     if jsonb_typeof(payload->'snow_gal') is distinct from 'string'
        or jsonb_typeof(payload->'snow_guy') is distinct from 'string' then
       raise exception 'Enter both sign-off lines.';
     end if;
     n:=regexp_replace(payload->>'snow_gal','^[[:space:]]+|[[:space:]]+$','','g');
     i:=regexp_replace(payload->>'snow_guy','^[[:space:]]+|[[:space:]]+$','','g');
     if char_length(n) not between 1 and 100 or char_length(i) not between 1 and 100 then
       raise exception 'Keep both sign-offs between 1 and 100 characters.';
     end if;
     if position(chr(10) in n||i)>0 or position(chr(13) in n||i)>0 then
       raise exception 'Use one line for each sign-off.';
     end if;
     update swipe_santa.event set signoff_snow_gal=n,signoff_snow_guy=i where id=1;
     e.signoff_snow_gal:=n;
     e.signoff_snow_guy:=i;
   elsif op='set_match_notice' then$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected clue sign-off integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$ elsif op='check_in' then$p$;
 new:=$p$ elsif op='set_self_clue_signoff' then
   if e.phase not in ('locked','drawn') or not (
      exists(select 1 from swipe_santa.profiles p where p.user_id=actor)
      or exists(select 1 from swipe_santa.check_ins c where c.user_id=actor)
   ) then raise exception 'This sign-off is available to teammates before names are revealed.' using errcode='42501'; end if;
   n:=payload->>'choice';
   if n is null or n not in ('elf','snow_gal','snow_guy') then
     raise exception 'Choose one of the sign-offs.';
   end if;
   if n='elf' then
     delete from swipe_santa.clue_signoff_choices where user_id=actor;
   else
     insert into swipe_santa.clue_signoff_choices(user_id,choice) values(actor,n)
     on conflict(user_id) do update set choice=excluded.choice;
   end if;
 elsif op='check_in' then$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected clue sign-off integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$ return out;$p$;
 new:=$p$ if organizer or (e.phase in ('locked','drawn') and (
    own is not null or exists(select 1 from swipe_santa.check_ins c where c.user_id=actor)
 )) then
   out:=out||jsonb_build_object('clue_signoff_lines',jsonb_build_object(
     'elf','Your mystery elf','snow_gal',e.signoff_snow_gal,'snow_guy',e.signoff_snow_guy
   ));
 end if;
 if e.phase in ('locked','drawn') and (
    own is not null or exists(select 1 from swipe_santa.check_ins c where c.user_id=actor)
 ) then
   out:=out||jsonb_build_object('own_clue_signoff',coalesce(
     (select c.choice from swipe_santa.clue_signoff_choices c where c.user_id=actor),'elf'));
 end if;
 if e.phase='drawn' and e.clue_style='poem' and target ? 'clue' then
   select c.choice into n
     from swipe_santa.matches m join swipe_santa.clue_signoff_choices c on c.user_id=m.recipient
     where m.giver=actor;
   out:=out||jsonb_build_object('match_clue_signoff',case n
     when 'snow_gal' then e.signoff_snow_gal
     when 'snow_guy' then e.signoff_snow_guy
     else 'Your mystery elf'
   end);
 end if;
 return out;$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected clue sign-off integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 execute fn;
end
$migration$;
commit;
