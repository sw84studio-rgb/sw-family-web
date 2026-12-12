import {contactInput} from './contacts.js';
const $=id=>document.getElementById(id);let epoch=0,selected=null,api=null,busy=false;
const form=$('contacts-form');
function controls(){for(const el of form.querySelectorAll('input,button'))el.disabled=busy||!selected;}
function message(s){$('contacts-status').textContent=s;}
export function closeContacts(){epoch++;selected=null;api=null;busy=false;$('contact1').value='';$('contact2').value='';$('contacts-panel').hidden=true;message('');controls();}
export async function openContacts(client,device){closeContacts();selected=device;api=client;const own=epoch;busy=true;controls();$('contacts-title').textContent=device.label+' · 보호자 연락처';$('contacts-panel').hidden=false;message('서버 확인 중…');try{const p=await client.contacts(device.id);if(own!==epoch)return;$('contact1').value=p.contact1??'';$('contact2').value=p.contact2??'';message('등록 연락처 조회 완료');}catch{if(own===epoch){message('연락처 조회 실패 · 서버 설정 확인 필요. 저장 불가.');selected=null;}}finally{if(own===epoch){busy=false;controls();}}}
$('contacts-close').addEventListener('click',closeContacts);
form.addEventListener('submit',async e=>{e.preventDefault();if(!selected||busy)return;let first,second;try{first=contactInput($('contact1').value);second=contactInput($('contact2').value);}catch(e){message(e.message);return;}const own=epoch,client=api,id=selected.id;busy=true;controls();try{await client.saveContacts(id,first,second);if(own===epoch){$('contact1').value=first??'';$('contact2').value=second??'';message('서버 저장 확인 · 자녀 앱에서 연락처 새로고침');}}catch{if(own===epoch)message('저장 확인 실패 · 다시 조회하세요.');}finally{if(own===epoch){busy=false;controls();}}});
closeContacts();
