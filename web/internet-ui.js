import {domain,covers,MODES,readPolicy,savePolicy,readStatus,readEvents} from './internet-rules.js';
const $=id=>document.getElementById(id);
let epoch=0,client=null,device=null,policy=null,statusRow=null,events=[],busy=false,ready=false,pollTimer=null;
function message(s,error=false){$('internet-status').textContent=s;$('internet-status').classList.toggle('error',error);}
function modeLabel(mode){return ({off:'제한 없음',block_all:'전체 인터넷 차단',block_list:'특정 사이트 차단',allow_list:'허용한 사이트만 접속'})[mode]||'확인 불가';}
function renderRules(kind){
 const list=kind==='blocked'?policy?.blocked_domains||[]:policy?.allowed_domains||[];
 const host=$(kind==='blocked'?'internet-blocked-list':'internet-allowed-list');host.replaceChildren();
 for(const value of list){
  const row=document.createElement('div');row.className='internet-rule-row';
  const name=document.createElement('strong');name.textContent=value;
  const remove=document.createElement('button');remove.type='button';remove.className='secondary';remove.textContent='삭제';remove.disabled=busy||!ready;
  remove.addEventListener('click',()=>updateList(kind,list.filter(x=>x!==value)));
  row.append(name,remove);host.append(row);
 }
 if(!list.length){const p=document.createElement('p');p.className='hint';p.textContent='등록된 도메인 없음';host.append(p);}
}
function renderStatus(){
 const host=$('internet-device-status');host.replaceChildren();
 if(!statusRow){host.textContent='자녀 기기 적용 응답 없음 · 자녀 앱에서 인터넷 보호를 켜야 합니다.';host.classList.add('stale');return;}
 const heartbeat=Date.parse(statusRow.last_heartbeat||statusRow.updated_at||'');
 const fresh=Number.isFinite(heartbeat)&&Date.now()-heartbeat<45000;
 const applied=Number(statusRow.applied_revision)===Number(policy?.revision);
 const line=document.createElement('strong');
 line.textContent=fresh&&applied?'기기 적용 확인':fresh?'기기 연결 · 정책 적용 대기':'기기 응답 오래됨';
 host.classList.toggle('stale',!fresh||!applied);host.replaceChildren(line);
 const sub=document.createElement('span');sub.textContent=`기기 정책: ${modeLabel(statusRow.mode)} · 적용 버전 ${statusRow.applied_revision} / 서버 버전 ${policy?.revision??0}`;host.append(sub);
 const time=document.createElement('small');time.textContent=Number.isFinite(heartbeat)?'마지막 응답 '+new Date(heartbeat).toLocaleString('ko-KR'):'응답 시각 확인 불가';host.append(time);
 if(statusRow.last_error){const err=document.createElement('small');err.className='error-text';err.textContent='기기 오류: '+statusRow.last_error;host.append(err);}
}
function renderEvents(){
 const host=$('internet-events');host.replaceChildren();
 if(!events.length){const p=document.createElement('p');p.className='hint';p.textContent='아직 보고된 DNS 접속 시도가 없습니다.';host.append(p);return;}
 for(const item of events){
  const row=document.createElement('div');row.className='internet-event';
  const main=document.createElement('div');main.className='internet-event-main';
  const domainText=document.createElement('strong');domainText.textContent=item.domain;
  const meta=document.createElement('small');meta.textContent=(item.app_label||'앱 확인 불가')+' · '+new Date(item.created_at).toLocaleString('ko-KR');
  main.append(domainText,meta);
  const side=document.createElement('div');side.className='internet-event-side';
  const badge=document.createElement('span');badge.className='event-state '+(item.decision==='blocked'?'blocked':'allowed');badge.textContent=item.decision==='blocked'?'차단':'허용';side.append(badge);
  if(item.decision==='allowed'&&policy?.mode!==MODES.BLOCK_ALL&&!policy?.blocked_domains.some(x=>covers(x,item.domain))){
   const block=document.createElement('button');block.type='button';block.className='secondary';block.textContent='즉시 차단';block.disabled=busy||!ready;
   block.addEventListener('click',()=>quickBlock(item.domain));side.append(block);
  }
  row.append(main,side);host.append(row);
 }
}
function render(){
 const mode=$('internet-mode');mode.value=policy?.mode||MODES.OFF;mode.disabled=busy||!ready;$('internet-use-time-schedule').checked=policy?.use_time_schedule===true;$('internet-use-time-schedule').disabled=busy||!ready;
 const showBlocked=policy?.mode===MODES.BLOCK_LIST||policy?.mode===MODES.ALLOW_LIST;
 const showAllowed=policy?.mode===MODES.ALLOW_LIST;
 $('internet-blocked-domain').disabled=busy||!ready;$('internet-allowed-domain').disabled=busy||!ready;
 $('internet-blocked-add').disabled=busy||!ready;$('internet-allowed-add').disabled=busy||!ready;
 $('internet-blocked-form').hidden=!showBlocked;$('internet-allowed-form').hidden=!showAllowed;
 renderRules('blocked');renderRules('allowed');renderStatus();renderEvents();
}
export function closeInternet(){epoch++;client=null;device=null;policy=null;statusRow=null;events=[];busy=false;ready=false;if(pollTimer!==null)clearInterval(pollTimer);pollTimer=null;$('internet-mode').value=MODES.OFF;$('internet-blocked-domain').value='';$('internet-allowed-domain').value='';message('');render();}
async function refreshLive(own){
 if(own!==epoch||!client||!device||document.hidden||busy)return;
 try{
  const [p,s,e]=await Promise.all([readPolicy(client,device.id),readStatus(client,device.id),readEvents(client,device.id)]);
  if(own!==epoch)return;policy=p;statusRow=s;events=e;render();
 }catch(e){if(own===epoch){statusRow=null;message('실시간 접속 기록 조회 실패 · '+e.message,true);renderStatus();}}
}
export async function openInternet(api,d){
 closeInternet();client=api;device=d;const own=epoch;busy=true;ready=false;message(d.label+' · 인터넷 정책 조회 중…');render();
 try{
  policy=await readPolicy(api,d.id);if(own!==epoch)return;ready=true;message('정책 조회 완료 · 기기 적용 여부 확인 중');
  await refreshLive(own);
 }catch(e){if(own===epoch)message('조회 실패 · SQL 및 서버 연결 확인 · '+e.message,true);}
 finally{if(own===epoch){busy=false;render();if(ready){pollTimer=setInterval(()=>refreshLive(own),3000);}}}
}
async function persist(next){
 if(busy||!ready||!device||!client)return;
 const own=epoch;busy=true;render();message('인터넷 정책 저장 중…');
 try{
  policy=await savePolicy(client,device.id,next);if(own!==epoch)return;
  statusRow=null;message('서버 저장 확인 · 자녀 기기 적용 응답 대기');
 }catch(e){if(own===epoch)message('정책 저장 실패 · '+e.message,true);}
 finally{if(own===epoch){busy=false;render();}}
}
async function updateList(kind,next){
 const current=policy||{mode:MODES.BLOCK_LIST,blocked_domains:[],allowed_domains:[],use_time_schedule:false};
 await persist({...current,[kind==='blocked'?'blocked_domains':'allowed_domains']:next});
}
async function quickBlock(value){
 try{
  const name=domain(value);const list=policy?.blocked_domains||[];
  if(!list.some(x=>covers(x,name)))await persist({...policy,mode:policy.mode===MODES.OFF?MODES.BLOCK_LIST:policy.mode,blocked_domains:[...list,name]});
 }catch(e){message(e.message,true);}
}
$('internet-use-time-schedule').addEventListener('change',()=>{if(policy)persist({...policy,use_time_schedule:$('internet-use-time-schedule').checked});});
$('internet-mode').addEventListener('change',()=>{if(policy)persist({...policy,mode:$('internet-mode').value});});
$('internet-blocked-form').addEventListener('submit',e=>{e.preventDefault();if(!ready||busy)return;try{const value=domain($('internet-blocked-domain').value);const list=policy?.blocked_domains||[];if(list.some(x=>covers(x,value)))throw Error('이미 이 도메인 또는 상위 도메인이 차단 목록에 있습니다.');$('internet-blocked-domain').value='';updateList('blocked',[...list,value]);}catch(e){message(e.message,true);}});
$('internet-allowed-form').addEventListener('submit',e=>{e.preventDefault();if(!ready||busy)return;try{const value=domain($('internet-allowed-domain').value);const list=policy?.allowed_domains||[];if(list.some(x=>covers(x,value)))throw Error('이미 이 도메인 또는 상위 도메인이 허용 목록에 있습니다.');$('internet-allowed-domain').value='';updateList('allowed',[...list,value]);}catch(e){message(e.message,true);}});
