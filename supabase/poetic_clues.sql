begin;
-- Never echo participant text. Deterministically pick a random-looking sample per
-- assignment, so refreshing does not disclose increasingly many theme clues.
create or replace function swipe_santa.poetic_clue(interests text, likes text, assignment_seed text)
returns text language sql immutable set search_path='' as $poem$
  with themes(rank, pattern, verses) as (values
    (1,'[[:<:]](coffee|espresso|tea|matcha|chai)[[:>:]]', ARRAY[E'A little warmth to start the day,\nSomething slow to sip along the way.',E'What wakes me when the mornings freeze?\nA fragrant cup and time at ease.',E'A kettle sings, the windows glow;\nI like a quiet cup when flakes of snow fall slow.']),
    (2,'[[:<:]](books?|reading|novels?|fiction|poetry|manga)[[:>:]]', ARRAY[E'Where pages turn and worlds unfold,\nI like a tale worth being told.',E'A quiet chair, a lamp turned low,\nAnd somewhere new for my thoughts to go.',E'No ticket needed, no suitcase to pack;\nA good story can take me there and back.']),
    (3,'[[:<:]](plants?|gardening|succulents?|bonsai)[[:>:]]', ARRAY[E'A little green beside the light\nWould make my quiet corner bright.',E'I like a leaf, a bit of sun,\nAnd growing something just for fun.',E'When winter puts the world to bed,\nGive me a growing thing instead.']),
    (4,'[[:<:]](music|guitar|vinyl|concerts?|piano|singing|jazz)[[:>:]]', ARRAY[E'A tune to carry through the day\nCould chase the winter grey away.',E'A little rhythm, a melody,\nAnd winter sounds just right to me.',E'Some like silence by the fire;\nI’d set the evening to a choir.']),
    (5,'[[:<:]](trekking|hiking|camping|outdoors|cycling|travel)[[:>:]]', ARRAY[E'Where trails wind underneath the sky,\nSomething useful might catch my eye.',E'I’m happiest beyond the door,\nWith fresh air and a trail to explore.',E'A little something for the road\nWould fit right in my winter load.']),
    (6,'[[:<:]](gaming|games?|puzzles?|chess|lego|jigsaws?)[[:>:]]', ARRAY[E'A playful challenge, piece by piece,\nIs how I like to find my peace.',E'I like a puzzle with a twist,\nAnd one more move I can’t resist.',E'A mystery piece, a clever play,\nThat’s how I could spend a winter day.']),
    (7,'[[:<:]](art|painting|drawing|sketching|crafts?|journaling|stationery)[[:>:]]', ARRAY[E'A splash of colour, a line or two,\nSomething that lets me make things new.',E'A blank page holds a world of cheer,\nAnd room for all I’ll make this year.',E'I like to make things with my hands,\nWith marks and colours, sketches and plans.']),
    (8,'[[:<:]](cooking|baking|chocolate|snacks?|spices?)[[:>:]]', ARRAY[E'A little treat, a dash of cheer,\nSomething good to share this year.',E'A pinch of this, a spoon of that,\nI like the warmth where good food’s at.',E'What’s better than a gift with a bow?\nA little flavour to warm up the snow.']),
    (9,'[[:<:]](cricket|badminton|football|yoga|fitness|gym|running|sports?)[[:>:]]', ARRAY[E'A little spark to keep me moving,\nSomething small I’d put to use.',E'A winter chill won’t keep me still;\nI like a challenge and a little thrill.',E'A gift that joins me on the move\nWould find a place in my winter groove.']),
    (10,'[[:<:]](movies?|cinema|films?|tv|anime)[[:>:]]', ARRAY[E'A story on a silver screen\nMakes winter evenings feel serene.',E'Turn the lights low and let it play;\nA good film can make my day.',E'With snacks and stories on the screen,\nI like a cosy winter scene.'])
  ),
  eligible as (
    select rank,verses
    from themes
    where (coalesce(interests,'') || ' ' || coalesce(likes,'')) ~* pattern
    order by pg_catalog.md5(assignment_seed || ':theme:' || rank::text),rank
    limit 2
  ),
  picked as (
    select rank, (select v.line from unnest(eligible.verses) with ordinality as v(line,n)
      order by pg_catalog.md5(assignment_seed || ':verse:' || eligible.rank::text || ':' || v.n::text),v.n
      limit 1) verse
    from eligible
  )
  select coalesce(
    (select string_agg(verse,E'\n\n' order by pg_catalog.md5(assignment_seed || ':theme:' || rank::text),rank) from picked),
    (select v.line from unnest(ARRAY[
      E'No grand surprise or shiny show,\nJust a little thought wrapped up with a bow.',
      E'Big or small, let kindness show;\nThat’s enough to warm the snow.',
      E'It’s not the ribbon or the price;\nA small surprise would do quite nice.'
    ]) with ordinality as v(line,n)
    order by pg_catalog.md5(assignment_seed || ':fallback:' || v.n::text),v.n limit 1)
  )
$poem$;
revoke all on function swipe_santa.poetic_clue(text,text,text) from public, anon, authenticated;
do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 old_target text := $a$ if e.phase='revealed' then
   select jsonb_build_object('interests',p.interests,'likes',p.likes,'avoid',p.avoid) ||
     case when e.phase='revealed' then jsonb_build_object('name',p.name) else '{}'::jsonb end into target$a$;
begin
 if strpos(fn,'swipe_santa.poetic_clue(')>0 then return; end if;
 if strpos(fn,'''set_reveal_at''')=0
    or length(fn)-length(replace(fn,old_target,''))<>length(old_target) then
   raise exception 'Expected timed reveal dispatch not found; no changes applied.';
 end if;
 fn:=replace(fn,old_target,$a$ if e.phase in ('drawn','revealed') then
   select case when e.phase='revealed'
     then jsonb_build_object('name',p.name,'interests',p.interests,'likes',p.likes,'avoid',p.avoid)
     else jsonb_build_object('clue',swipe_santa.poetic_clue(p.interests,p.likes,m.giver::text||':'||m.recipient::text))
     end into target$a$);
 execute fn;
end
$migration$;
commit;
