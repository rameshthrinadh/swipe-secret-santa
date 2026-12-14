export function canSwap(a,b){
 if(!a||!b||!a.giver_id||!b.giver_id||!a.recipient_id||!b.recipient_id||!a.giver_team||!b.giver_team||!a.recipient_team||!b.recipient_team)return false;
 return a.giver_id!==b.giver_id
   &&a.giver_id!==b.recipient_id&&b.giver_id!==a.recipient_id
   &&a.giver_team!==b.recipient_team&&b.giver_team!==a.recipient_team;
}
export function compatibleSwaps(first,assignments=[]){
 return (assignments??[]).filter(candidate=>canSwap(first,candidate));
}
export function swapPreview(first,second){
 return canSwap(first,second)?first.giver+' → '+second.recipient+'; '+second.giver+' → '+first.recipient+'.':'';
}

const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function swapComparisonMarkup(first,second){
 if(!canSwap(first,second))return '';
 const items=[[first.giver,first.recipient,second.recipient],[second.giver,second.recipient,first.recipient]];
 const rows=items.map(([gifter,current,next])=>'<tr><th scope="row">'+escapeHtml(gifter)+'</th><td>'+escapeHtml(current)+'</td><td class="swapNew">'+escapeHtml(next)+'</td></tr>').join('');
 return '<div class="swapComparison"><h4>Before you swap</h4><div class="tableScroll"><table aria-label="Proposed recipient changes"><thead><tr><th scope="col">Gifter</th><th scope="col">Current recipient</th><th scope="col">New recipient</th></tr></thead><tbody>'+rows+'</tbody></table></div><p>Nothing changes until you confirm.</p></div>';
}
