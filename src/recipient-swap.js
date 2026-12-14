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
