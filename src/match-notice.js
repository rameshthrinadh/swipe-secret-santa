export function matchNoticeMarkup(notice,safe){
 if(typeof notice?.title!=='string'||typeof notice?.body!=='string')return '';
 return '<div class="sealedNote"><strong>'+safe(notice.title)+'</strong><p>'+safe(notice.body).replaceAll('\n','<br>')+'</p></div>';
}
