// Render only the server's curated, anonymous labels.
const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const summaryMarkup=summary=>{
 const list=values=>Array.isArray(values)?values.filter(v=>typeof v==='string'&&v.trim()):[];
 const interests=list(summary?.interests),gifts=list(summary?.gifts);
 const bullets=items=>'<ul>'+items.map(item=>'<li>'+escapeHtml(item)+'</li>').join('')+'</ul>';
 const giftText=interests.length?'Surprise me with anything inspired by my interests.':'No wish list. A thoughtful surprise is welcome.';
 return '<article class="letterPaper recipientSummary" aria-label="Anonymous gift summary"><h3>Gift summary</h3>'
   +(interests.length?'<section><h4>Interests</h4>'+bullets(interests)+'</section>':'')
   +'<section><h4>Gifts they’d love</h4>'+(gifts.length?bullets(gifts):'<p>'+giftText+'</p>')+'</section></article>';
};
