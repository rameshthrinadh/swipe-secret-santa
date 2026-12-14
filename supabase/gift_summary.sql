begin;
alter table swipe_santa.event add column if not exists clue_style text not null default 'poem'
  check (clue_style in ('poem','summary'));

-- Only curated label strings can reach a gifter. Never forward the recipient's
-- free text, links, contact details, or identity fields before reveal.
create or replace function swipe_santa.gift_summary(interests text, likes text)
returns jsonb language sql immutable set search_path='' as $clue$
  with interest_catalog(id,label,pattern) as (values
    (1,'reading','[[:<:]](book(s)?|reading|novel(s)?|fiction|poetry|manga|kindle)[[:>:]]'),
    (2,'coffee','[[:<:]](coffee|espresso|cappuccino|latte)[[:>:]]'),
    (3,'tea','[[:<:]](tea|chai|matcha)[[:>:]]'),
    (4,'cooking and baking','[[:<:]](cook(ing)?|bak(e|ing)|chef|spices?|kitchen)[[:>:]]'),
    (5,'food and snacks','[[:<:]](food(ie)?s?|snack(s)?|chocolate(s)?|desserts?|sweets?)[[:>:]]'),
    (6,'gaming','[[:<:]](gam(e|es|ing)|esports|nintendo|playstation|xbox)[[:>:]]'),
    (7,'puzzles','[[:<:]](puzzles?|chess|sudoku|lego|jigsaws?)[[:>:]]'),
    (8,'films and shows','[[:<:]](movies?|cinema|films?|tv|anime|netflix|shows?)[[:>:]]'),
    (9,'music','[[:<:]](music|guitar|piano|singing|concerts?|vinyl|karaoke)[[:>:]]'),
    (10,'art and crafts','[[:<:]](art|crafts?|drawing|painting|sketch(ing)?|crochet(ing)?|knit(ting)?)[[:>:]]'),
    (11,'journaling and stationery','[[:<:]](journal(s|ing)?|stationery|notebooks?|pens?|planners?)[[:>:]]'),
    (12,'fitness','[[:<:]](fitness|running|gym|yoga|workouts?|pilates|swimming)[[:>:]]'),
    (13,'sports','[[:<:]]sports?[[:>:]]'),
    (27,'cricket','[[:<:]]cricket[[:>:]]'),
    (28,'badminton','[[:<:]]badminton[[:>:]]'),
    (29,'football','[[:<:]](football|soccer)[[:>:]]'),
    (30,'basketball','[[:<:]]basketball[[:>:]]'),
    (31,'tennis','[[:<:]]tennis[[:>:]]'),
    (14,'the outdoors','[[:<:]](outdoors?|hiking|trek(king)?|camp(ing)?|cycling)[[:>:]]'),
    (15,'travel','[[:<:]](travel(ling|ing)?|trips?|backpacking)[[:>:]]'),
    (16,'plants and gardening','[[:<:]](plants?|garden(ing)?|succulents?|bonsai)[[:>:]]'),
    (17,'tech','[[:<:]](tech|gadgets?|coding|electronics|computers?)[[:>:]]'),
    (18,'photography','[[:<:]](photography|cameras?|photos?)[[:>:]]'),
    (19,'fashion','[[:<:]](fashion|clothes|clothing|sneakers?|shoes?|accessories)[[:>:]]'),
    (20,'skincare','[[:<:]](skincare|skin care|makeup|beauty)[[:>:]]'),
    (21,'fragrance','[[:<:]](fragrances?|perfumes?|colognes?|candles?)[[:>:]]'),
    (22,'collecting','[[:<:]](collect(ing|ibles)|figurines?|action figures?)[[:>:]]'),
    (23,'bikes and cars','[[:<:]](bikes?|motorcycles?|cars?|automotive)[[:>:]]'),
    (24,'home décor','[[:<:]](d[eé]cor|interior design|home design)[[:>:]]'),
    (25,'pets','[[:<:]](pets?|cats?|dogs?|animals?)[[:>:]]'),
    (26,'dance','[[:<:]](danc(e|ing))[[:>:]]')
  ), gift_catalog(id,label,pattern) as (values
    (1,'a book','[[:<:]](books?|novels?|manga|paperbacks?)[[:>:]]'),
    (2,'a bookmark','[[:<:]](bookmarks?)[[:>:]]'),
    (3,'a book light','[[:<:]](book lights?|reading lights?)[[:>:]]'),
    (4,'coffee','[[:<:]](coffee( beans)?|espresso)[[:>:]]'),
    (5,'tea','[[:<:]](tea|chai|matcha)[[:>:]]'),
    (6,'a mug','[[:<:]](mugs?|cups?|tumblers?)[[:>:]]'),
    (7,'a water bottle','[[:<:]](water bottles?|sipper( bottles?)?|flasks?)[[:>:]]'),
    (8,'chocolates','[[:<:]](chocolate(s)?)[[:>:]]'),
    (9,'snacks','[[:<:]](snacks?|cookies|treats?|sweets?)[[:>:]]'),
    (10,'a notebook','[[:<:]](notebooks?|diar(y|ies)|journals?|planners?)[[:>:]]'),
    (11,'stationery','[[:<:]](stationery|pens?|brush markers?)[[:>:]]'),
    (12,'art supplies','[[:<:]](art supplies|paints?|sketchbooks?)[[:>:]]'),
    (13,'a craft kit','[[:<:]](craft kits?|crochet kits?|yarn)[[:>:]]'),
    (14,'a small plant','[[:<:]](plants?|succulents?|bonsai)[[:>:]]'),
    (15,'a planter','[[:<:]](planters?|plant pots?)[[:>:]]'),
    (16,'a puzzle','[[:<:]](puzzles?|jigsaws?|sudoku)[[:>:]]'),
    (17,'a board or card game','[[:<:]](board games?|card games?|chess|uno)[[:>:]]'),
    (18,'a building set','[[:<:]](lego|building (sets?|blocks))[[:>:]]'),
    (19,'a collectible','[[:<:]](figurines?|action figures?|collectibles|funko|miniature toys?)[[:>:]]'),
    (20,'headphones','[[:<:]](headphones|earphones|earbuds)[[:>:]]'),
    (21,'a tech accessory','[[:<:]](chargers?|power banks?|phone stands?|cables?|keyboards?|mouse pads?|gadgets?)[[:>:]]'),
    (22,'a kitchen accessory','[[:<:]](kitchen|spices?|baking (kits?|supplies)|cookbooks?|aprons?|cookware)[[:>:]]'),
    (23,'sports gear','[[:<:]](sports gear|cricket|badminton|football|basketball|racquets?|rackets?|shuttlecocks?)[[:>:]]'),
    (24,'a fitness accessory','[[:<:]](gym|yoga mats?|resistance bands?|fitness accessories)[[:>:]]'),
    (25,'a travel accessory','[[:<:]](luggage tags?|packing cubes?|travel pouches?|backpacks?|travel accessories)[[:>:]]'),
    (26,'an outdoor accessory','[[:<:]](camping gear|trekking gear|headlamps?|hiking socks)[[:>:]]'),
    (27,'a scented candle','[[:<:]](candles?)[[:>:]]'),
    (28,'fragrance','[[:<:]](perfumes?|fragrances?|colognes?)[[:>:]]'),
    (29,'skincare','[[:<:]](skincare|skin care|moisturizers?|moisturisers?|lip balms?)[[:>:]]'),
    (30,'socks','[[:<:]](socks)[[:>:]]'),
    (31,'jewellery','[[:<:]](jewel(le)?ry|bracelets?|necklaces?|earrings?)[[:>:]]'),
    (32,'a bag','[[:<:]](tote( bags?)?|bags?|handbags?)[[:>:]]'),
    (33,'a wallet','[[:<:]](wallets?)[[:>:]]'),
    (34,'clothing','[[:<:]](t[- ]?shirts?|hoodies?|shirts?|jackets?|scarves|scarfs?|hats?|caps?)[[:>:]]'),
    (35,'a gift card','[[:<:]](gift cards?|vouchers?)[[:>:]]'),
    (36,'a desk accessory','[[:<:]](desk accessories|desk organizers?|desk organisers?|desk mats?)[[:>:]]'),
    (37,'a decoration','[[:<:]](home d[eé]cor|decorative items?|ornaments?|picture frames?|photo frames?)[[:>:]]'),
    (38,'a keychain','[[:<:]](key[ -]?chains?|keyrings?)[[:>:]]'),
    (39,'a soft toy','[[:<:]](soft toys?|plushies|plushie|teddy bears?)[[:>:]]'),
    (40,'a music accessory','[[:<:]](guitar picks?|vinyl( records)?|records?)[[:>:]]'),
    (41,'flowers','[[:<:]](flowers?|bouquets?)[[:>:]]'),
    (42,'a watch','[[:<:]](watches|watch|smart ?watch(es)?)[[:>:]]'),
    (42,'a small lamp','[[:<:]](lamps?)[[:>:]]'),
    (43,'a Bluetooth speaker','[[:<:]](speakers?)[[:>:]]'),
    (44,'a phone case','[[:<:]](phone cases?)[[:>:]]'),
    (45,'a bedside clock','[[:<:]](bedside clocks?|digital clocks?)[[:>:]]'),
    (46,'a cushion','[[:<:]](pillows?|cushions?)[[:>:]]'),
    (47,'a laptop tray','[[:<:]](laptop (bed )?(tables?|trays?|stands?))[[:>:]]'),
    (48,'makeup','[[:<:]](lipstick|lip and cheek tint|makeup)[[:>:]]'),
    (49,'a novelty gift','[[:<:]](novelty (items?|gifts?))[[:>:]]'),
    (50,'a fantasy-themed gift','[[:<:]](harry potter)[[:>:]]'),
    (51,'a toy car','[[:<:]](toy cars?|hot ?wheels)[[:>:]]'),
    (52,'a soft drink','[[:<:]](diet coke|soft drinks?)[[:>:]]'),
    (53,'a drying rack','[[:<:]](cloth(es)? drying stands?|drying racks?)[[:>:]]'),
    (54,'a floral or woody fragrance','[[:<:]]floral[[:>:]].*[[:<:]]woody[[:>:]]')
  ), input as (
    select regexp_replace(coalesce(likes,''),'^[[:space:]]+|[[:space:]]+$','','g') wish
  ), parts as (
    select btrim(line) line from input,
      lateral regexp_split_to_table(wish,E'[,;\\n]+') as item(line)
  ), positive_wish as (
    select line from parts
    where line !~* '[[:<:]](no|not|never|dont|don.t|avoid|except|without|allergic|hate|skip|rather than|instead of|other than|anything but)[[:>:]]'
      and line !~* '[[:alnum:]_.+-]+@[[:alnum:].-]+|https?://|www[.]'
  ), tags as (
    select id,label from interest_catalog where regexp_replace(coalesce(interests,''),'[[:alnum:]_.+-]+@[[:alnum:].-]+|(https?://|www[.])[^[:space:],;]+','','gi') ~* pattern
  ), products as (
    select id,label from gift_catalog
    where exists (select 1 from positive_wish where line ~* pattern)
      and not exists (
        select 1 from parts where line ~* pattern and line !~* '[[:alnum:]_.+-]+@[[:alnum:].-]+|https?://|www[.]'
        and line ~* '[[:<:]](no|not|never|dont|don.t|avoid|except|without|allergic|hate|skip|rather than|instead of|other than|anything but)[[:>:]]'
      )
  ), broad_gifts as (
    select id,label from interest_catalog where exists (select 1 from positive_wish where line ~* pattern)
      and not exists (
        select 1 from parts where line ~* pattern
        and line ~* '[[:<:]](no|not|never|dont|don.t|avoid|except|without|allergic|hate|skip|rather than|instead of|other than|anything but)[[:>:]]'
      )

  ), named_products(id,label,pattern,generic_id) as (values
    (1,'PlayStation 5','[[:<:]](ps5|playstation 5)[[:>:]]',null::int),
    (2,'LEGO set','[[:<:]](lego)[[:>:]]',17),
    (3,'Groot miniature','[[:<:]](groot)[[:>:]]',18),
    (4,'Hot Wheels car','[[:<:]](hot ?wheels)[[:>:]]',51),
    (5,'Diet Coke','[[:<:]](diet coke)[[:>:]]',52),
    (6,'Earth Rhythm lip and cheek tint in Brandy','[[:<:]](earth rhyt(h)?m.*(lip|cheek).*brandy)[[:>:]]',48),
    (7,'Noise Pulse 2 smartwatch','[[:<:]](noise pulse 2)[[:>:]]',41),
    (8,'sunset lamp','[[:<:]](sunset lamps?)[[:>:]]',42),
    (9,'iPhone 17 Pro case','[[:<:]](phone cases?.*iphone ?17 ?pro|iphone ?17 ?pro cases?)[[:>:]]',44),
    (10,'leather jacket','[[:<:]](leather jackets?)[[:>:]]',34),
    (11,'insulated water bottle','[[:<:]](insulated (sipper|water bottle|flask))[[:>:]]',7),
    (12,'lumbar support cushion','[[:<:]]((back support|lumbar support) (pillows?|cushions?))[[:>:]]',46),
    (13,'digital bedside clock','[[:<:]](digital bedside clocks?)[[:>:]]',45),
    (14,'mini Bluetooth speaker','[[:<:]](mini bluetooth speakers?)[[:>:]]',43),
    (15,'foldable drying rack','[[:<:]](foldable (cloth(es)? drying stands?|drying racks?))[[:>:]]',53),
    (16,'Harry Potter-themed gift','[[:<:]](harry potter)[[:>:]]',50),
    (17,'reading light','[[:<:]](reading lights?)[[:>:]]',3),
    (18,'table lamp','[[:<:]]((table|tabel) lamps?)[[:>:]]',42)
  ), matches as (
    select id,label,generic_id from named_products
    where exists (select 1 from positive_wish where line ~* pattern)
      and not exists (select 1 from parts where line ~* pattern
        and line ~* '[[:<:]](no|not|never|dont|don.t|avoid|except|without|allergic|hate|skip|rather than|instead of|other than|anything but)[[:>:]]')
  ), gift_results as (
    select id,label from matches
    union all
    select p.id+100,p.label from products p where not exists (select 1 from matches m where m.generic_id=p.id)
  ), result as (
    select coalesce((select jsonb_agg(label order by id) from tags),'[]'::jsonb) hobbies,
      coalesce((select jsonb_agg(label order by id) from gift_results),'[]'::jsonb) gifts,
      coalesce((select jsonb_agg(label order by id) from broad_gifts),'[]'::jsonb) themes,
      wish !~ '[[:alnum:]]' or wish ~* '[[:<:]]just kidding[[:>:]]' as no_wish
    from input
  )
  select jsonb_build_object(
    'interests',hobbies,
    'gifts',case when no_wish then '[]'::jsonb when gifts<>'[]'::jsonb then gifts else themes end
  ) from result
$clue$;
revoke all on function swipe_santa.gift_summary(text,text) from public, anon, authenticated;

do $migration$
declare
 fn text := pg_catalog.pg_get_functiondef('swipe_santa.dispatch(text,jsonb)'::regprocedure);
 role_gate text := $a$'set_profile_edit_policy','set_reveal_at') then$a$;
 action_gate text := $a$   elsif op='set_reveal_at' then$a$;
 status_key text := $a$'exchange_at',e.exchange_at,'reveal_at',e.reveal_at,$a$;
 clue_key text := $a$else jsonb_build_object('clue',p.gift_poem)$a$;
 marker text;
begin
 if strpos(fn,'''set_clue_style''')>0 then return; end if;
 foreach marker in array array[role_gate,action_gate,status_key,clue_key] loop
   if length(fn)-length(replace(fn,marker,''))<>length(marker) then
     raise exception 'Expected timed Secret Santa dispatch not found; no changes applied.';
   end if;
 end loop;
 fn:=replace(fn,role_gate,$a$'set_profile_edit_policy','set_reveal_at','set_clue_style') then$a$);
 fn:=replace(fn,action_gate,$a$   elsif op='set_clue_style' then
     if coalesce(payload->>'clue_style','') not in ('poem','summary') then
       raise exception 'Choose Poem or Gift summary.';
     end if;
     update swipe_santa.event set clue_style=payload->>'clue_style' where id=1 returning * into e;
   elsif op='set_reveal_at' then$a$);
 fn:=replace(fn,status_key,$a$'exchange_at',e.exchange_at,'reveal_at',e.reveal_at,'clue_style',e.clue_style,$a$);
 fn:=replace(fn,clue_key,$a$when e.clue_style='summary' then jsonb_build_object('summary',swipe_santa.gift_summary(p.interests,p.likes))
     else jsonb_build_object('clue',p.gift_poem)$a$);
 execute fn;
end
$migration$;
commit;
