export const POEM_LIMIT=1500;
export const CSV_LIMIT_BYTES=5*1024*1024;

export function parseCsv(text){
 const s=String(text).replace(/^\uFEFF/,'');
 const rows=[];
 let row=[],field='',quoted=false,closed=false;
 const pushField=()=>{row.push(field);field='';closed=false};
 const pushRow=()=>{pushField();if(row.some(v=>v.trim()))rows.push(row);row=[]};
 for(let j=0;j<s.length;j++){
  const c=s[j];
  if(quoted){
   if(c==='"'){if(s[j+1]==='"'){field+='"';j++}else{quoted=false;closed=true}}
   else if(c==='\r'){field+='\n';if(s[j+1]==='\n')j++}
   else field+=c;
  }else if(c===',')pushField();
  else if(c==='\n'||c==='\r'){pushRow();if(c==='\r'&&s[j+1]==='\n')j++}
  else if(closed)throw Error('Check the CSV: text follows a closing quote.');
  else if(c==='"'){if(field)throw Error('Check the CSV: quote the whole cell, not just part of it.');quoted=true}
  else field+=c;
 }
 if(quoted)throw Error('Check the CSV: a quoted cell isn’t closed.');
 if(row.length||field||closed)pushRow();
 return rows;
}

export function poemImport(text,roster){
 const [header,...rows]=parseCsv(text);
 if(!header)throw Error('The CSV is empty.');
 const columns=header.map(x=>x.trim().toLowerCase().replace(/[_-]+/g,' '));
 const emailIndexes=columns.flatMap((v,i)=>['work email','email'].includes(v)?[i]:[]);
 const poemIndexes=columns.flatMap((v,i)=>['custom poem','poem'].includes(v)?[i]:[]);
 if(emailIndexes.length!==1||poemIndexes.length!==1)throw Error('Use one Work email column and one Custom poem column.');
 const [emailIndex]=emailIndexes,[poemIndex]=poemIndexes;
 const known=new Map(roster.filter(x=>x.user_id&&x.email).map(x=>[x.email.trim().toLowerCase(),x]));
 const result=new Map();
 for(let i=0;i<rows.length;i++){
  const row=rows[i],label='Data row '+(i+1)+': ';
  if(row.length!==columns.length)throw Error(label+'the number of cells does not match the headings.');
  const poem=row[poemIndex].trim();
  if(!poem)continue;
  const email=row[emailIndex].trim().toLowerCase();
  const teammate=known.get(email);
  if(!teammate)throw Error(label+'the work email doesn’t match a teammate.');
  if(result.has(teammate.user_id))throw Error(label+'a teammate appears more than once.');
  if(poem.length>POEM_LIMIT)throw Error(label+'keep the poem within 1,500 characters.');
  result.set(teammate.user_id,poem);
 }
 if(!result.size)throw Error('No custom poems found. Blank CSV cells leave poems unchanged.');
 if(result.size>500)throw Error('Upload up to 500 custom poems at a time.');
 return result;
}

export function bulkTeammateEdits(roster,form){
 const edits=[];
 for(const person of roster){
  if(!person.user_id)continue;
  const id=person.user_id, g='gender:'+id, p='custom_poem:'+id;
  const edit={user_id:id};
  if(Object.hasOwn(form,g)&&form[g]!== (person.gender??''))edit.gender=form[g]||null;
  if(Object.hasOwn(form,p)&&(form[p].trim()||null)!==(person.custom_poem??null)){
   edit.custom_poem=form[p].trim()||null;
   edit.previous_custom_poem=person.custom_poem??null;
  }
  if(Object.keys(edit).length>1)edits.push(edit);
 }
 return edits;
}
