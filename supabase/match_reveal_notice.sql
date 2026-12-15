begin;
alter table swipe_santa.event
 add column if not exists match_notice_title text not null default 'The name stays under wraps.' check (char_length(match_notice_title) between 1 and 120),
 add column if not exists match_notice_body text not null default 'Their name and full gift details unlock {reveal_time}.' check (char_length(match_notice_body) between 1 and 600);

do $migration$
declare
 fn text:=pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 old text;
 new text;
begin
 if strpos(fn,$p$elsif op='set_match_notice' then$p$)>0 then return; end if;
 old:=$p$'set_pending_team','reshuffle','swap_recipients','edit_teammate','bulk_teammate_gender','bulk_teammate_details') then$p$;
 new:=$p$'set_pending_team','reshuffle','swap_recipients','edit_teammate','bulk_teammate_gender','bulk_teammate_details','set_match_notice') then$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected event notice integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$   elsif op='set_clue_style' then$p$;
 new:=$p$   elsif op='set_match_notice' then
     if jsonb_typeof(payload->'title') is distinct from 'string'
        or jsonb_typeof(payload->'body') is distinct from 'string' then
       raise exception 'Enter a heading and a message.';
     end if;
     n:=regexp_replace(payload->>'title','^[[:space:]]+|[[:space:]]+$','','g');
     i:=regexp_replace(payload->>'body','^[[:space:]]+|[[:space:]]+$','','g');
     if char_length(n) not between 1 and 120 or char_length(i) not between 1 and 600 then
       raise exception 'Use 1–120 characters for the heading and 1–600 for the message.';
     end if;
     update swipe_santa.event set match_notice_title=n,match_notice_body=i where id=1;
     e.match_notice_title:=n; e.match_notice_body:=i;
   elsif op='set_clue_style' then$p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected event notice integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 old:=$p$ if organizer then
    out:=out||jsonb_build_object('roster',($p$;
 new:=$p$ if organizer or (e.phase='drawn' and e.clues_at<=clock_now and target is not null) then
   out:=out||jsonb_build_object('match_notice',jsonb_build_object(
     'title',e.match_notice_title,
     'body',replace(e.match_notice_body,'{reveal_time}',
       coalesce(to_char(e.reveal_at at time zone 'Asia/Kolkata','FMDD Mon YYYY, FMHH12:MI am')||' IST','at the scheduled reveal'))
   ));
 end if;
 if organizer then
    out:=out||jsonb_build_object('match_notice_template',e.match_notice_body);
    out:=out||jsonb_build_object('roster',($p$;
 if length(fn)-length(replace(fn,old,''))<>length(old) then
   raise exception 'Expected event notice integration point not found. No changes applied.';
 end if;
 fn:=replace(fn,old,new);
 execute fn;
end
$migration$;
commit;
