begin;
do $migration$
declare
 fn text:=pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 old text;
 new text;
begin
 if strpos(fn,$p$select g.gender into n$p$)>0
    and strpos(fn,$p$elsif op='set_self_clue_signoff' then$p$)=0 then return; end if;
 -- Stop accepting teammate overrides and derive only the matched recipient's line.
 -- Leave previous private preferences intact but unused.
 old:=$p$ elsif op='set_self_clue_signoff' then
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
$p$;
 new:=$p$$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected clue sign-off integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$ if organizer or (e.phase in ('locked','drawn') and (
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
$p$;
 new:=$p$ if organizer then
   out:=out||jsonb_build_object('clue_signoff_lines',jsonb_build_object(
     'elf','Your mystery elf','snow_gal',e.signoff_snow_gal,'snow_guy',e.signoff_snow_guy
   ));
 end if;
 if e.phase='drawn' and e.clue_style='poem' and target ? 'clue' then
   select g.gender into n
     from swipe_santa.matches m join swipe_santa.teammate_gender g on g.user_id=m.recipient
     where m.giver=actor;
   out:=out||jsonb_build_object('match_clue_signoff',case n
     when 'woman' then e.signoff_snow_gal
     when 'man' then e.signoff_snow_guy
     else 'Your mystery elf'
   end);
 end if;
$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected clue sign-off integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 execute fn;
end
$migration$;
commit;
