begin;

create table if not exists swipe_santa.check_ins (
 user_id uuid primary key references auth.users(id) on delete cascade,
 first_seen_at timestamptz not null default now()
);
alter table swipe_santa.check_ins enable row level security;
revoke all on swipe_santa.check_ins from public, anon, authenticated;

-- Extend the existing RPC, retaining the installation's organizer allowlist.
do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 prior_status text := $a$if op in ('status','assignments') then$a$;
 prior_action text := $a$elsif op<>'status' then raise exception 'Unknown action.';$a$;
 prior_roster text := $a$'joined_at',p.created_at,'team',t.name)$a$;
 prior_end text := $a$left join swipe_santa.teams t on t.id=p.team_id
    ));
 end if;$a$;
 marker text;
begin
 if strpos(fn, '''pending_roster''') > 0 then return; end if;
 foreach marker in array array[prior_status,prior_action,prior_roster,prior_end] loop
  if length(fn)-length(replace(fn,marker,'')) <> length(marker) then
   raise exception 'Expected Secret Santa dispatch is not installed; no changes applied.';
  end if;
 end loop;
 if strpos(fn,'if organizer then')=0 or strpos(fn,'email_verified')=0 then
  raise exception 'Expected sign-in rules not found.';
 end if;
 fn:=replace(fn,prior_status,$a$if op in ('status','assignments','check_in') then$a$);
 fn:=replace(fn,prior_action,$a$elsif op='check_in' then
   if e.phase in ('setup','signup') and not exists(select 1 from swipe_santa.profiles where user_id=actor) then
     insert into swipe_santa.check_ins(user_id) values(actor) on conflict (user_id) do nothing;
   end if;
 elsif op<>'status' then raise exception 'Unknown action.';$a$);
 fn:=replace(fn,prior_roster,$a$'joined_at',p.created_at,'team',t.name,'interests',p.interests,'likes',p.likes,'avoid',p.avoid)$a$);
 fn:=replace(fn,prior_end,$a$left join swipe_santa.teams t on t.id=p.team_id
    ),'pending_roster',(
      select coalesce(jsonb_agg(jsonb_build_object('name',initcap(translate(split_part(u.email,'@',1),'._-','   ')),
        'email',u.email,'joined_at',c.first_seen_at) order by lower(u.email)),'[]'::jsonb)
      from swipe_santa.check_ins c join auth.users u on u.id=c.user_id
      where not exists(select 1 from swipe_santa.profiles p where p.user_id=c.user_id)
    ));
 end if;$a$);
 execute fn;
end
$migration$;

commit;
