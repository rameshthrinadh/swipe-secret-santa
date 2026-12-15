begin;
-- Keep organizer overrides separate so existing generated poems and gift cards are unchanged.
create table if not exists swipe_santa.custom_poems (
 user_id uuid primary key references auth.users(id) on delete cascade,
 poem text not null check (char_length(poem) between 1 and 1500)
);
alter table swipe_santa.custom_poems enable row level security;
revoke all on table swipe_santa.custom_poems from public, anon, authenticated;
do $migration$
declare
 fn text:=pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 old text;
 new text;
begin
 if strpos(fn,$p$elsif op in ('bulk_teammate_gender','bulk_teammate_details') then$p$)>0 then return; end if;
 old:=$p$ member_id uuid; edit_row jsonb; gender_value text; saved_team uuid;$p$;
 new:=$p$ member_id uuid; edit_row jsonb; gender_value text; saved_team uuid; poem_value text; normalized_name text;$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected custom poem integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$'set_pending_team','reshuffle','swap_recipients','edit_teammate','bulk_teammate_gender') then$p$;
 new:=$p$'set_pending_team','reshuffle','swap_recipients','edit_teammate','bulk_teammate_gender','bulk_teammate_details') then$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected custom poem integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$   elsif op='bulk_teammate_gender' then
     if jsonb_typeof(payload->'edits') is distinct from 'array' then raise exception 'Choose teammates to update.'; end if;
     if jsonb_array_length(payload->'edits') not between 1 and 500 then raise exception 'Update up to 500 teammates at a time.'; end if;
     if (select count(distinct entry->>'user_id') from jsonb_array_elements(payload->'edits') as entries(entry))<>jsonb_array_length(payload->'edits') then
       raise exception 'Select each teammate only once.';
     end if;
     for edit_row in select value from jsonb_array_elements(payload->'edits') loop
       if not (edit_row ? 'gender') or jsonb_typeof(edit_row->'gender') not in ('null','string') then raise exception 'Choose a gender option or clear it.'; end if;
       gender_value:=edit_row->>'gender';
       if gender_value is not null and gender_value not in ('woman','man','non_binary','other','prefer_not_to_say') then
         raise exception 'Choose a valid gender option.';
       end if;
       select u.id into member_id from auth.users u where u.id::text=edit_row->>'user_id' and
         (exists(select 1 from swipe_santa.profiles p where p.user_id=u.id) or exists(select 1 from swipe_santa.check_ins c where c.user_id=u.id));
       if not found then raise exception 'Choose a teammate from the roster.'; end if;
       if gender_value is null then
         delete from swipe_santa.teammate_gender where user_id=member_id;
       else
         insert into swipe_santa.teammate_gender(user_id,gender) values(member_id,gender_value)
         on conflict(user_id) do update set gender=excluded.gender;
       end if;
     end loop;
$p$;
 new:=$p$   elsif op in ('bulk_teammate_gender','bulk_teammate_details') then
     if jsonb_typeof(payload->'edits') is distinct from 'array' then raise exception 'Choose teammates to update.'; end if;
     if jsonb_array_length(payload->'edits') not between 1 and 500 then raise exception 'Update up to 500 teammates at a time.'; end if;
     if (select count(distinct entry->>'user_id') from jsonb_array_elements(payload->'edits') as entries(entry))<>jsonb_array_length(payload->'edits') then
       raise exception 'Select each teammate only once.';
     end if;
     for edit_row in select value from jsonb_array_elements(payload->'edits') loop
       if jsonb_typeof(edit_row) is distinct from 'object'
          or (not (edit_row ? 'gender') and (op='bulk_teammate_gender' or not (edit_row ? 'custom_poem'))) then
         raise exception 'Choose a gender option or custom poem to update.';
       end if;
       select u.id into member_id from auth.users u where u.id::text=edit_row->>'user_id' and
         (exists(select 1 from swipe_santa.profiles p where p.user_id=u.id) or exists(select 1 from swipe_santa.check_ins c where c.user_id=u.id));
       if not found then raise exception 'Choose a teammate from the roster.'; end if;
       if edit_row ? 'gender' then
         if jsonb_typeof(edit_row->'gender') not in ('null','string') then raise exception 'Choose a gender option or clear it.'; end if;
         gender_value:=edit_row->>'gender';
         if gender_value is not null and gender_value not in ('woman','man','non_binary','other','prefer_not_to_say') then
           raise exception 'Choose a valid gender option.';
         end if;
         if gender_value is null then
           delete from swipe_santa.teammate_gender where user_id=member_id;
         else
           insert into swipe_santa.teammate_gender(user_id,gender) values(member_id,gender_value)
           on conflict(user_id) do update set gender=excluded.gender;
         end if;
       end if;
       if op='bulk_teammate_details' and edit_row ? 'custom_poem' then
         if jsonb_typeof(edit_row->'custom_poem') not in ('null','string')
            or not (edit_row ? 'previous_custom_poem')
            or jsonb_typeof(edit_row->'previous_custom_poem') not in ('null','string') then
           raise exception 'Enter a custom poem or clear it. Refresh the roster and try again.';
         end if;
         if (select c.poem from swipe_santa.custom_poems c where c.user_id=member_id)
            is distinct from edit_row->>'previous_custom_poem' then
           raise exception 'A custom poem changed while you were editing. Refresh the roster before saving.';
         end if;
         poem_value:=nullif(regexp_replace(edit_row->>'custom_poem','^[[:space:]]+|[[:space:]]+$','','g'),'');
         if poem_value is not null then
           if char_length(poem_value)>1500 then raise exception 'Keep each custom poem within 1,500 characters.'; end if;
           if poem_value ~* '([[:alnum:]._%+-]+@[[:alnum:].-]+[.][a-z]{2,}|https?://|www[.]|[0-9][0-9 +().-]{8,}[0-9])' then
             raise exception 'Remove contact details and links from custom poems.';
           end if;
           select trim(regexp_replace(lower(p.name),'[^[:alnum:]]+',' ','g')) into normalized_name
             from swipe_santa.profiles p where p.user_id=member_id;
           if normalized_name like '% %' and strpos(' '||trim(regexp_replace(lower(poem_value),'[^[:alnum:]]+',' ','g'))||' ',' '||normalized_name||' ')>0 then
             raise exception 'Remove the recipient’s name from their custom poem.';
           end if;
           insert into swipe_santa.custom_poems(user_id,poem) values(member_id,poem_value)
           on conflict(user_id) do update set poem=excluded.poem;
         else
           delete from swipe_santa.custom_poems where user_id=member_id;
         end if;
       end if;
     end loop;
$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected custom poem integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$     when p.included_without_clues and p.interests='' then$p$;
 new:=$p$     when e.clue_style='poem' and c.poem is not null then jsonb_build_object('clue',c.poem)
     when p.included_without_clues and p.interests='' then$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected custom poem integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$   from swipe_santa.matches m join swipe_santa.profiles p on p.user_id=m.recipient where m.giver=actor;$p$;
 new:=$p$   from swipe_santa.matches m join swipe_santa.profiles p on p.user_id=m.recipient
   left join swipe_santa.custom_poems c on c.user_id=p.user_id where m.giver=actor;$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected custom poem integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$'gift_poem',p.gift_poem,'user_id',p.user_id$p$;
 new:=$p$'gift_poem',coalesce(cp.poem,p.gift_poem),'custom_poem',cp.poem,'user_id',p.user_id$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected custom poem integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$      from swipe_santa.profiles p join auth.users u on u.id=p.user_id left join swipe_santa.teams t on t.id=p.team_id$p$;
 new:=$p$      from swipe_santa.profiles p join auth.users u on u.id=p.user_id left join swipe_santa.teams t on t.id=p.team_id
      left join swipe_santa.custom_poems cp on cp.user_id=p.user_id$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected custom poem integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$'email',u.email,'joined_at',c.first_seen_at,'user_id',c.user_id,'draft_interests',c.draft_interests,$p$;
 new:=$p$'email',u.email,'joined_at',c.first_seen_at,'user_id',c.user_id,'draft_interests',c.draft_interests,'custom_poem',cp.poem,$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected custom poem integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$      from swipe_santa.check_ins c join auth.users u on u.id=c.user_id
      where not exists$p$;
 new:=$p$      from swipe_santa.check_ins c join auth.users u on u.id=c.user_id
      left join swipe_santa.custom_poems cp on cp.user_id=c.user_id
      where not exists$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected custom poem integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$jsonb_build_object('clue',p.gift_poem) ||$p$;
 new:=$p$jsonb_build_object('clue',coalesce(cp.poem,p.gift_poem)) ||$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected custom poem integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$     from swipe_santa.profiles p
   ));$p$;
 new:=$p$     from swipe_santa.profiles p left join swipe_santa.custom_poems cp on cp.user_id=p.user_id
   ));$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected custom poem integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 execute fn;
end
$migration$;
commit;
