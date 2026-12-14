begin isolation level repeatable read;

-- Use standardized descriptions, never the participant's original wording.
-- A seed varies the wording, not which wishes are attributed to the recipient.
create or replace function swipe_santa.poetic_clue(interests text, likes text, assignment_seed text)
returns text language sql immutable set search_path='' as $poem$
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
    select regexp_replace(coalesce(likes,''),'^[[:space:]]+|[[:space:]]+$','','g') wish,
           substr(md5(coalesce(assignment_seed,'')||':plain-clue'),1,2) variant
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
  ), labels as (
    select (select string_agg(label, ', ' order by id) from tags) hobbies,
           (select array_agg(label order by id) from products) gifts,
           (select string_agg(label, ', ' order by id) from broad_gifts) gift_themes
  )
  select
    case when hobbies is null then 'Here’s a little note to help you choose.'
         when variant < '55' then 'Here’s what I enjoy: ' || hobbies || '.'
         when variant < 'aa' then 'The things that make me smile: ' || hobbies || '.'
         else 'A little about me: I’m into ' || hobbies || '.' end
    || E'\n' ||
    case when wish !~ '[[:alnum:]]' or wish ~* '^(n/?a|nil|none|nothing( specific| in particular)?|no(ne)? (preference(s)?|wish ?list)|no ideas?|something|your wish|anthing|not sure|any ?thing( is (fine|okay|ok)| (you|u) wish| (will do|works))?|any gift|surprise me|open to anything)[.! ]*$'
              or wish ~* '[[:<:]](just kidding|no particular wishes|open to some good suggestions|no ideas)[[:>:]]'
         then case when hobbies is not null then 'Surprise me with anything inspired by my interests.'
                   else 'No wish list from me. A little surprise would be lovely.' end
         when gifts is not null then 'For a gift, I’d love ' || (case when cardinality(gifts)=1 then gifts[1]
           else array_to_string(gifts[1:cardinality(gifts)-1],', ') || ' or ' || gifts[cardinality(gifts)] end) || '.'
         when gift_themes is not null then 'For a gift, try something related to ' || gift_themes || '.'
         when hobbies is not null then 'Need a gift idea? Start with one of my interests.'
         else 'A small, thoughtful surprise is a good place to start.' end
    || E'\n' ||
    case when variant < '55' then 'Wrap it with cheer; I’m glad you’re here!'
         when variant < 'aa' then 'A bow and a bit of cheer are all you need this year.'
         else 'Big or small, it’s the thought that counts most of all.' end
  from input cross join labels
$poem$;
revoke all on function swipe_santa.poetic_clue(text,text,text) from public, anon, authenticated;

-- New saves already use this function. Refresh only the derived clue on older cards.
update swipe_santa.profiles p
set gift_poem=swipe_santa.poetic_clue(p.interests,p.likes,p.user_id::text)
where p.gift_poem is distinct from swipe_santa.poetic_clue(p.interests,p.likes,p.user_id::text);
commit;
