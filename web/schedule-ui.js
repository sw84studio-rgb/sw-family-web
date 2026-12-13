import {slots,labels,validatePolicy,parseTime,formatTime,preset,evaluateSchedule} from './schedule.js';
import {parseMinutes} from './time-limit.js';
const $=id=>document.getElementById(id);
let selected=null,api=null,busy=false,epoch=0;
const form=$('schedule-form');
for(const k of slots){
 const field=document.createElement('fieldset');const title=document.createElement('legend');title.textContent=labels[k];field.append(title);
 const days=document.createElement('div');days.className='schedule-days';
 for(const [i,name] of ['월','화','수','목','금','토','일'].entries()){
  const l=document.createElement('label');const c=document.createElement('input');c.type='checkbox';c.id=`${k}-day-${i}`;l.append(c,document.createTextNode(name));days.append(l);
 }field.append(days);
 const times=document.createElement('div');times.className='schedule-times';for(const [suffix,name] of [['start','시작'],['end','종료']]){const l=document.createElement('label');l.textContent=name;const c=document.createElement('input');c.type='time';c.required=true;c.id=`${k}-${suffix}`;l.append(c);times.append(l);}field.append(times);$('schedule-slots').append(field);
}
function fill(p){$('schedule-daily').value=p.daily_limit??'';$('schedule-pause').checked=p.pause_requested;for(const k of slots){for(let i=0;i<7;i++)$(`${k}-day-${i}`).checked=!!(p[k][0]&(1<<i));$(`${k}-start`).value=formatTime(p[k][1]);$(`${k}-end`).value=formatTime(p[k][2]);}}
function read(){const p={daily_limit:parseMinutes($('schedule-daily').value),pause_requested:$('schedule-pause').checked};for(const k of slots){let mask=0;for(let i=0;i<7;i++)if($(`${k}-day-${i}`).checked)mask|=1<<i;p[k]=[mask,parseTime($(`${k}-start`).value),parseTime($(`${k}-end`).value)];}return validatePolicy(p);}
function message(s){$('schedule-status').textContent=s;}
function controls(){for(const el of form.querySelectorAll('input,button,select'))el.disabled=busy||!selected;}
export function closePolicy(){epoch++;selected=null;api=null;busy=false;fill(preset('off'));$('schedule-preset').value='off';$('schedule-panel').hidden=true;message('');controls();}
export async function openPolicy(client,device){closePolicy();selected=device;api=client;const own=epoch;busy=true;controls();$('schedule-title').textContent=device.label+' · 시간표 및 제한 요청';$('schedule-panel').hidden=false;message('서버 확인 중…');try{const p=await client.policy(device.id);if(own!==epoch)return;fill(p??preset('off'));message(p?'저장된 설정을 불러왔습니다. 실제 잠금은 작동하지 않습니다.':'저장된 설정이 없습니다. 원하는 보호 수준을 선택하세요.');}catch(e){if(own===epoch){message('정책 조회 실패 · 추가 SQL, 로그인 또는 연결 확인 필요. 저장 불가.');selected=null;}}finally{if(own===epoch){busy=false;controls();}}}
$('schedule-close').addEventListener('click',closePolicy);
$('schedule-preset').addEventListener('change',()=>{if(selected){fill(preset($('schedule-preset').value));message('프리셋 변경 · 저장 전에는 서버에 반영되지 않습니다.');}});
form.addEventListener('input',()=>{if(!busy&&selected)message('수정됨 · 저장 전입니다.');});
$('schedule-preview').addEventListener('click',()=>{try{const p=read(),now=new Date(),r=evaluateSchedule(p,(now.getDay()+6)%7,now.getHours()*60+now.getMinutes());message('이 아이폰의 현재 시각 기준: '+(r.modes.map(k=>labels[k]).join(', ')||'일정 없음')+(r.pause?' · 일시 제한 요청':'')+' · 실제 기기 적용 아님');}catch{message('시간 또는 한도를 확인하세요.');}});
form.addEventListener('submit',async e=>{e.preventDefault();if(!selected||busy)return;let p;try{p=read();}catch{message('시간 또는 한도를 확인하세요.');return;}const own=epoch,client=api,d=selected;busy=true;controls();try{await client.savePolicy(d.id,p);let internetUpdated=false;try{internetUpdated=await client.touchInternetPolicy(d.id);}catch{}if(own===epoch)message(internetUpdated?'시간표 저장 확인 · 인터넷 시간표 적용이 켜져 있으면 자녀 기기에 자동 반영됩니다.':'시간표 저장 확인 · 인터넷 정책을 아직 만들지 않았거나 버전 갱신이 확인되지 않았습니다.');}catch{if(own===epoch)message('저장 확인 실패 · 서버 상태를 다시 조회하세요.');}finally{if(own===epoch){busy=false;controls();}}});
closePolicy();
