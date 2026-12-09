// Evergreen ideas, not product listings. Only categories matching the given clues appear.
export const interestIdeas=[
 ['Books',/\b(book\w*|reading|novel\w*|manga|fiction)\b/i,['A paperback from their favourite genre','A clip-on reading light']],
 ['Coffee & tea',/\b(coffee|tea|espresso|chai|matcha)\b/i,['A coffee or tea sampler','A reusable travel cup']],
 ['Cooking',/\b(cook\w*|bak\w*|food\w*|chef|spices?)\b/i,['A small spice sampler','A kitchen timer']],
 ['Gaming',/\b(gam\w*|esports|nintendo|playstation|xbox)\b/i,['A deck-sized party game','A controller stand']],
 ['Movies & TV',/\b(movie\w*|cinema|tv|film\w*|anime|netflix)\b/i,['A film-trivia card deck','A movie-night popcorn bowl']],
 ['Music',/\b(music|guitar|piano|singing|concert\w*|vinyl)\b/i,['A compact music-themed notebook','A desk stand for headphones']],
 ['Art & crafts',/\b(art|craft\w*|draw\w*|paint\w*|sketch\w*|crochet|knit\w*)\b/i,['A pocket sketchbook','A small set of brush pens']],
 ['Fitness',/\b(fitness|runn\w*|gym|yoga|workout\w*|cricket|football|sport\w*)\b/i,['A quick-dry gym towel','A reusable water bottle']],
 ['Outdoors',/\b(outdoors?|hiking|trek\w*|camp\w*|cycl\w*)\b/i,['A compact headlamp','A dry pouch for small essentials']],
 ['Travel',/\b(travel\w*|trip\w*|backpack\w*)\b/i,['A sturdy luggage tag','A small packing cube']],
 ['Plants',/\b(plant\w*|garden\w*|succulent\w*)\b/i,['A small planter','A set of plant markers']],
 ['Tech',/\b(tech\w*|gadget\w*|coding|electronics|computer\w*)\b/i,['A cable organiser','A foldable phone stand']]
];
export const suggestedInterests=interestIdeas.map(([name])=>name);
export const ideasFor=clue=>interestIdeas.filter(([,pattern])=>pattern.test(String(clue??'')));
