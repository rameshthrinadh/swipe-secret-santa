export function filterRoster(people,filter='',status='all'){
 const query=filter.toLowerCase().trim();
 return people.filter(person=>(status==='all'||status===(person.saved?'saved':'pending')) &&
   (!query||[person.name,person.email,person.team].some(v=>String(v??'').toLowerCase().includes(query))));
}

function cell(value){
 let s=String(value??'');
 // CSV quoting preserves separators and newlines but does not disarm formulas.
 if(/^[\p{White_Space}\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}

export const ROSTER_CSV_COLUMNS=['Name','Work email','Team','Gift card status','Interests','Gifts they’d love','Things to avoid','Clue poem','Custom poem','Recorded (IST)'];
export const rosterCsvValues=(p,formatDate=v=>v)=>[p.name,p.email,p.team,p.included_without_clues?'Included without clues':p.saved?'Saved':'Pending',p.saved?p.interests:'',p.saved?p.likes:'',p.saved?p.avoid:'',p.saved?p.gift_poem:(p.custom_poem??''),p.custom_poem??'',p.joined_at?formatDate(p.joined_at):''];

export function rosterCsv(people,formatDate=v=>v){
 const rows=people.map(p=>rosterCsvValues(p,formatDate));
 return '\ufeff'+[ROSTER_CSV_COLUMNS,...rows].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}

export function poemTemplateCsv(people){
 const rows=[['Work email','Name','Custom poem'],...people.filter(p=>p.user_id&&p.email).map(p=>[p.email,p.name,''])];
 return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
