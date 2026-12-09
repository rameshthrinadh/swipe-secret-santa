begin;
create schema swipe_santa;
revoke all on schema swipe_santa from public, anon, authenticated;
grant usage on schema swipe_santa to authenticated;
create table swipe_santa.event(
 id integer primary key check(id=1), phase text not null default 'setup' check(phase in ('setup','signup','locked','drawn','revealed')),
 budget integer check(budget between 1 and 100000), signup_at timestamptz, exchange_at timestamptz,
 admin_id uuid, claim_hash text
);
insert into swipe_santa.event(id) values (1);
create table swipe_santa.profiles(
 user_id uuid primary key references auth.users(id), name text not null, interests text not null, likes text not null, avoid text not null,
 created_at timestamptz not null default now()
);
create table swipe_santa.matches(
 giver uuid primary key references swipe_santa.profiles(user_id),
 recipient uuid not null unique references swipe_santa.profiles(user_id), check(giver<>recipient)
);
alter table swipe_santa.event enable row level security;
alter table swipe_santa.profiles enable row level security;
alter table swipe_santa.matches enable row level security;
revoke all on all tables in schema swipe_santa from public, anon, authenticated;
create function swipe_santa.dispatch(op text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); mail text; e swipe_santa.event; own jsonb; target jsonb; out jsonb;
 n text; i text; l text; a text; people uuid[]; size int; pos int;
begin
 if actor is null then raise exception 'Sign in with your Swipe Google account.' using errcode='42501'; end if;
 select lower(u.email) into mail from auth.users u
 where u.id=actor and u.email_confirmed_at is not null and exists (
   select 1 from auth.identities h where h.user_id=u.id and h.provider='google'
   and lower(h.identity_data->>'email')=lower(u.email) and h.identity_data->>'email_verified'='true'
 );
 if mail is null or mail !~ '^[^@[:space:]]+@company[.]example[.]com$' then
   raise exception 'A verified @company.example.com Google account is required.' using errcode='42501';
 end if;
 if op='status' then
   select * into e from swipe_santa.event where id=1;
 else
   select * into e from swipe_santa.event where id=1 for update;
 end if;
 if op='claim' then
   if e.admin_id is not null or e.claim_hash is null or coalesce(payload->>'code','') !~ '^[a-f0-9]{64}$'
     or encode(sha256(convert_to(payload->>'code','UTF8')),'hex') is distinct from e.claim_hash then
     raise exception 'Invalid or used organizer setup code.' using errcode='42501';
   end if;
   update swipe_santa.event set admin_id=actor,claim_hash=null where id=1 returning * into e;
 elsif op in ('configure','lock','draw','reveal') then
   if actor is distinct from e.admin_id then raise exception 'Organizer access required.' using errcode='42501'; end if;
   if op='configure' then
     if e.phase not in ('setup','signup') then raise exception 'Settings are locked.'; end if;
     if (payload->>'signup_at')::timestamptz is null or (payload->>'exchange_at')::timestamptz is null or (payload->>'budget')::integer is null
        or (payload->>'signup_at')::timestamptz <= now()
        or (payload->>'exchange_at')::timestamptz <= (payload->>'signup_at')::timestamptz then
       raise exception 'Choose a future cutoff, a later exchange time, and a valid budget.';
     end if;
     update swipe_santa.event set phase='signup', budget=(payload->>'budget')::int,
       signup_at=(payload->>'signup_at')::timestamptz, exchange_at=(payload->>'exchange_at')::timestamptz
       where id=1 returning * into e;
   elsif op='lock' then
     if e.phase<>'signup' then raise exception 'Signups are not open.'; end if;
     if (select count(*) from swipe_santa.profiles)<2 then raise exception 'At least two completed profiles are required.'; end if;
     update swipe_santa.event set phase='locked' where id=1 returning * into e;
   elsif op='draw' then
     if e.phase<>'locked' then raise exception 'Lock signups first; a completed draw cannot be rerun.'; end if;
     select array_agg(p.user_id order by gen_random_uuid()) into people from swipe_santa.profiles p;
     size:=coalesce(array_length(people,1),0);
     if size<2 then raise exception 'At least two completed profiles are required.'; end if;
     for pos in 1..size loop
       insert into swipe_santa.matches(giver,recipient) values(people[pos],people[1+(pos % size)]);
     end loop;
     update swipe_santa.event set phase='drawn' where id=1 returning * into e;
   elsif op='reveal' then
     if e.phase<>'drawn' then raise exception 'Complete the draw before revealing.'; end if;
     update swipe_santa.event set phase='revealed' where id=1 returning * into e;
   end if;
 elsif op='profile' then
   if e.phase<>'signup' or now()>=e.signup_at then raise exception 'Signups are closed.'; end if;
   n:=trim(coalesce(payload->>'name','')); i:=trim(coalesce(payload->>'interests',''));
   l:=trim(coalesce(payload->>'likes','')); a:=trim(coalesce(payload->>'avoid',''));
   if char_length(n) not between 1 and 70 or char_length(i) not between 1 and 300 or char_length(l) not between 1 and 600 or char_length(a)>400 then
     raise exception 'Name, interests and gift ideas must be within their limits.';
   end if;
   if (i||' '||l||' '||a) ~* '([[:alnum:]._%+-]+@[[:alnum:].-]+[.][a-z]{2,}|https?://|[0-9][0-9 +().-]{8,}[0-9])' then
     raise exception 'Please remove contact details or links from your gift clues.';
   end if;
   insert into swipe_santa.profiles(user_id,name,interests,likes,avoid) values(actor,n,i,l,a)
   on conflict(user_id) do update set name=excluded.name, interests=excluded.interests, likes=excluded.likes, avoid=excluded.avoid;
 elsif op<>'status' then raise exception 'Unknown action.';
 end if;
 select jsonb_build_object('name',p.name,'interests',p.interests,'likes',p.likes,'avoid',p.avoid) into own
 from swipe_santa.profiles p where p.user_id=actor;
 if e.phase in ('drawn','revealed') then
   select jsonb_build_object('interests',p.interests,'likes',p.likes,'avoid',p.avoid) ||
     case when e.phase='revealed' then jsonb_build_object('name',p.name) else '{}'::jsonb end into target
   from swipe_santa.matches m join swipe_santa.profiles p on p.user_id=m.recipient where m.giver=actor;
 end if;
 out:=jsonb_build_object('phase',e.phase,'budget',e.budget,'signup_at',e.signup_at,'exchange_at',e.exchange_at,
    'profile',own,'match',target,'admin',actor is not distinct from e.admin_id,'configured',e.admin_id is not null);
 if actor is not distinct from e.admin_id then
    out:=out||jsonb_build_object('roster',(select coalesce(jsonb_agg(p.name order by p.name),'[]'::jsonb) from swipe_santa.profiles p));
 end if;
 return out;
end
$$;
revoke all on function swipe_santa.dispatch(text,jsonb) from public, anon, authenticated;
grant execute on function swipe_santa.dispatch(text,jsonb) to authenticated;
create function public.swipe_santa_v1(op text, payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as 'select swipe_santa.dispatch(op,payload)';
revoke all on function public.swipe_santa_v1(text,jsonb) from public, anon, authenticated;
grant execute on function public.swipe_santa_v1(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
