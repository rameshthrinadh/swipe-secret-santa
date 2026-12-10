begin;
alter table swipe_santa.event add column if not exists allow_profile_edits boolean not null default true;

do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 role_gate text := $a$'delete_team','set_interest_limit') then$a$;
 settings_action text := $a$elsif op='set_interest_limit' then$a$;
 profile_action text := $a$if e.phase<>'signup' or now()>=e.signup_at then raise exception 'Signups are closed.'; end if;$a$;
 status_value text := $a$'configured',true,'max_interests',e.max_interests,$a$;
 marker text;
begin
 if strpos(fn, '''set_profile_edit_policy''')>0 then return; end if;
 foreach marker in array array[role_gate,settings_action,profile_action,status_value] loop
   if length(fn)-length(replace(fn,marker,''))<>length(marker) then
     raise exception 'Expected Secret Santa dispatch not found; no changes applied.';
   end if;
 end loop;
 fn:=replace(fn,role_gate,$a$'delete_team','set_interest_limit','set_profile_edit_policy') then$a$);
 fn:=replace(fn,settings_action,$a$elsif op='set_profile_edit_policy' then
     if e.phase not in ('setup','signup') then raise exception 'Settings are locked.'; end if;
     if jsonb_typeof(payload->'allow_profile_edits') is distinct from 'boolean' then
       raise exception 'Choose whether teammates can edit after saving.';
     end if;
     update swipe_santa.event set allow_profile_edits=(payload->>'allow_profile_edits')::boolean where id=1 returning * into e;
   elsif op='set_interest_limit' then$a$);
 fn:=replace(fn,profile_action,profile_action||$a$
   if not e.allow_profile_edits then
     if exists(select 1 from swipe_santa.profiles where user_id=actor) then
       raise exception 'Your gift card is saved and editing is turned off.';
     end if;
     if payload->'confirm_read_only' is distinct from 'true'::jsonb then
       raise exception 'Confirm your letter before saving without edits.';
     end if;
   end if;$a$);
 fn:=replace(fn,status_value,$a$'configured',true,'max_interests',e.max_interests,'allow_profile_edits',e.allow_profile_edits,$a$);
 execute fn;
end
$migration$;
commit;
