import { ROSTER_CSV_COLUMNS, rosterCsvValues } from './roster-export.js';
import { POEM_LIMIT } from './bulk-teammates.js';

export function bulkGiftGrid(roster,safe,date){
 const customIndex=ROSTER_CSV_COLUMNS.indexOf('Custom poem');
 return '<table class="bulkGiftGrid"><caption class="srOnly">Teammate details in CSV export order</caption><colgroup>'+ROSTER_CSV_COLUMNS.map((_,i)=>'<col class="bulkCol'+i+'">').join('')+'</colgroup><thead><tr>'+ROSTER_CSV_COLUMNS.map(label=>'<th scope="col">'+safe(label)+'</th>').join('')+'</tr></thead><tbody>'+
  roster.filter(p=>p.user_id).map(p=>'<tr>'+rosterCsvValues(p,date).map((value,i)=>{
   if(i===0)return '<th scope="row">'+safe(value)+'</th>';
   if(i===customIndex)return '<td><textarea aria-label="Custom poem for '+safe(p.name)+'" maxlength="'+POEM_LIMIT+'" rows="4" name="custom_poem:'+safe(p.user_id)+'" placeholder="Use the generated clue">'+safe(value)+'</textarea></td>';
   return '<td class="bulkGiftText">'+safe(value)+'</td>';
  }).join('')+'</tr>').join('')+'</tbody></table>';
}

export function bulkGenderGrid(roster,safe,genderOptions){
 return '<table class="bulkGenderGrid"><caption class="srOnly">Gender settings</caption><thead><tr><th scope="col">Name</th><th scope="col">Gender</th></tr></thead><tbody>'+
  roster.filter(p=>p.user_id).map(p=>'<tr><th scope="row">'+safe(p.name)+'</th><td><select aria-label="Gender for '+safe(p.name)+'" name="gender:'+safe(p.user_id)+'">'+genderOptions(p.gender)+'</select></td></tr>').join('')+'</tbody></table>';
}
