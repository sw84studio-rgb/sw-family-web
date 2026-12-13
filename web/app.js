import './interaction-guard.js';
import {createMapPanel} from './naver-map-panel.js';
import {acceptReportResponse} from './report-refresh.js';
import {openContacts,closeContacts} from './contacts-ui.js';
import {openPolicy,closePolicy} from './schedule-ui.js';
import {openInternet,closeInternet} from './internet-ui.js';
import {config} from './config.js';
import {FamilyApi} from './api.js';
import {readReport,isCountedApp,filterApps,summarizeApps,reportReceipt,readUsageHistory} from './report.js';
const $=id=>document.getElementById(id);
const locationMap=createMapPanel(document,window);
// Confirmation links may return an auth fragment. Do not retain or consume its tokens.
if(location.hash && /(?:access_token|refresh_token|error_description)=/.test(location.hash)){history.replaceState(null,'',location.pathname+location.search);}
let api=null,busy=false,expires=0,clock=null,selected=null,report=null,activeDevice=null,deviceRows=[],reportEpoch=0,polling=false,reportReadError="",requestRows=[],requestError="",requestSequence=0,historyRows=[],historyError="",historySequence=0,activeTab="home";
function status(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error);}
function explainError(error){
 const message=error instanceof Error?error.message:String(error||'');
 if(error?.name==='AbortError')return 'Supabase 응답 시간 초과(15초). 프로젝트 상태와 네트워크를 확인하세요.';
 const match=message.match(/HTTP (\d{3})/);
 if(match){
  const code=Number(match[1]);
  const detail=typeof error?.serverMessage==='string'&&error.serverMessage?` · ${error.serverMessage}`:'';
  if(code===400)return '요청 형식 오류(HTTP 400). 서버가 반환한 원인'+detail;
  if(code===401)return '인증 거부(HTTP 401). 로그인 정보, 이메일 인증 또는 공개 API 키를 확인하세요.'+detail;
  if(code===403)return '권한 거부(HTTP 403). RLS/GRANT 설정을 확인하세요.'+detail;
  if(code===404)return '요청 경로 또는 데이터베이스 테이블을 찾지 못했습니다(HTTP 404). 배포 주소와 DB 스키마를 확인하세요.'+detail;
  if(code>=500)return `Supabase 서버 오류(HTTP ${code}). 잠시 후 다시 시도하세요.`+detail;
  return `Supabase가 요청에 응답했지만 처리하지 못했습니다(HTTP ${code}).`+detail;
 }
 if(/Illegal invocation/i.test(message))return '웹 내부 통신 함수 오류입니다. 브라우저 설정이나 Supabase SQL을 변경하지 마세요.';
 if(error instanceof TypeError||/Failed to fetch|NetworkError|Load failed/i.test(message))return '브라우저가 Supabase에 연결하지 못했습니다. DNS, VPN, 광고 차단, CORS 또는 네트워크를 확인하세요.';
 return message||'요청에 실패했습니다. 입력값, 네트워크 및 서버 설정을 확인하세요.';
}
function clearCode(){clearInterval(clock);clock=null;expires=0;$('code').textContent='';$('codebox').hidden=true;}
function closeReport(){reportEpoch++;requestSequence++;historySequence++;historyRows=[];historyError="";requestRows=[];requestError="";selected=null;report=null;reportReadError="";renderRequests();renderHistory();$('report-panel').hidden=true;$('app-rows').replaceChildren();$('report-meta').textContent='';$('report-changes').textContent='';$('report-summary').textContent='';$('app-search').value='';$('include-system').checked=false;renderHome();renderDevice();}
function showAccount(){const logged=!!api?.access;$('account').hidden=logged;$('panel').hidden=!logged;if(!logged){closePolicy();closeContacts();closeInternet();closeReport();clearCode();$('devices').replaceChildren();$('label').value='';activeDevice=null;deviceRows=[];$('device-select').replaceChildren();renderDevice();switchTab('home');}}
function controls(){document.querySelectorAll('#account button,#account input,#panel button,#panel input,#panel select').forEach(x=>{if(!x.closest('#schedule-panel')&&!x.closest('#contacts-panel'))x.disabled=busy||!api;});}
async function run(task){if(busy||!api)return;busy=true;reportEpoch++;controls();status('서버 확인 중…');try{await task();}catch(e){status(explainError(e),true);showAccount();}finally{busy=false;controls();}}
function switchTab(tab){
 activeTab=tab;
 if(tab!=='home')locationMap.close();
 if(tab!=='settings'){closeContacts();closePolicy();}
 if(tab!=='internet')closeInternet();
 for(const el of document.querySelectorAll('.tab-pane'))el.hidden=el.id!=='tab-'+tab;
 for(const el of document.querySelectorAll('#dashboard-nav button')){if(el.dataset.tab===tab)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');}
 if(tab==='internet'){
  if(activeDevice&&api?.access)openInternet(api,activeDevice);
  else status('먼저 관리할 자녀 기기를 선택하세요.',true);
 }
}
function renderHistory(){
 const host=$('history-rows');const expanded=new Set([...host.querySelectorAll('details[open]')].map(x=>x.dataset.day));host.replaceChildren();$('history-status').textContent=historyError||(!selected?'등록된 기기를 선택하세요.':historyRows.length?'기록된 날짜 '+historyRows.length+'개':'저장된 날짜별 기록이 없습니다.');
 const max=Math.max(1,...historyRows.map(x=>x.total??0));
 for(const r of historyRows){const line=document.createElement('details');line.className='history-day';line.dataset.day=r.day;line.open=expanded.has(r.day);const title=document.createElement('summary');title.textContent=r.day+' · '+(r.total===null?'사용량 미확인':Math.floor(r.total/60)+'시간 '+r.total%60+'분');line.append(title);
 if(r.total!==null){const bar=document.createElement('progress');bar.className='app-usage-bar';bar.max=max;bar.value=r.total;bar.setAttribute('aria-label',r.day+' 사용량 상대 비교');line.append(bar);}
 for(const a of r.apps){const row=document.createElement('div');row.className='history-app';const name=document.createElement('span');name.textContent=a.label;const time=document.createElement('small');time.textContent=a.minutes+'분';row.append(name,time);line.append(row);}host.append(line);}
}
async function refreshHistory(){
 if(!api?.access||!selected){historyRows=[];historyError='';renderHistory();return;}
 const id=selected.id,token=api.access,seq=++historySequence;const accept=()=>seq===historySequence&&api.access===token&&selected?.id===id&&activeDevice?.id===id;
 try{const rows=readUsageHistory(await api.usageHistory(id));if(accept()){historyRows=rows;historyError='';renderHistory();}}
 catch(e){if(accept()){historyRows=[];historyError='날짜별 기록 조회 실패 · '+explainError(e);renderHistory();}}
}
function renderRequests(){
 const host=$('request-rows');const durations=new Map([...host.querySelectorAll('select[data-request]')].map(x=>[x.dataset.request,x.value]));host.replaceChildren();
 const now=Date.now(),pending=requestRows.filter(r=>r.state==='pending'&&Date.parse(r.expires_at)>now).length;
 $('request-count').textContent=pending?'('+pending+')':'';
 $('request-inbox').textContent=pending?'요청 '+pending:'요청';
 $('request-status').textContent=requestError?requestError:activeDevice?(requestRows.length?'최근 요청 '+requestRows.length+'건':'추가시간 요청 없음'):'등록된 기기를 선택하세요.';
 for(const r of requestRows){
  const line=document.createElement('div');line.className='request-item';
  const label=document.createElement('strong');label.textContent=r.app_package===null?'전체 사용시간':(report?.apps.find(a=>a.package===r.app_package)?.label||r.app_package);
  const meta=document.createElement('small');const expired=r.state==='pending'&&Date.parse(r.expires_at)<=now;
  const state=expired?'만료':({pending:'승인 대기',approved:'승인 기록 · '+r.approved_minutes+'분 (실제 적용 미지원)',denied:'거절',expired:'만료'})[r.state];
  meta.textContent=state+' · 요청 '+new Date(r.created_at).toLocaleString('ko-KR')+(r.decided_at?' · 처리 '+new Date(r.decided_at).toLocaleString('ko-KR'):'');line.append(label,meta);
  if(r.state==='pending'&&!expired){const actions=document.createElement('div');actions.className='request-actions';const duration=document.createElement('select');duration.setAttribute('aria-label','추가 승인 시간');for(const m of [5,10,15,30,60]){const o=document.createElement('option');o.value=String(m);o.textContent=m+'분';duration.append(o);}duration.dataset.request=r.id;duration.value=durations.get(r.id)||'15';const approve=document.createElement('button');approve.textContent='승인';const deny=document.createElement('button');deny.className='secondary';deny.textContent='거절';for(const [button,accept] of [[approve,true],[deny,false]])button.addEventListener('click',()=>run(async()=>{if(activeDevice?.id!==r.device_id)throw Error('선택 기기가 변경되었습니다.');if(Date.parse(r.expires_at)<=Date.now()){await refreshRequests();throw Error('이미 만료된 요청입니다.');}await api.decideTimeRequest(r.id,accept?Number(duration.value):null);await refreshRequests();status(accept?'승인 기록 저장 · 실제 제한 적용은 미지원':'거절 기록 저장');}));actions.append(duration,approve,deny);line.append(actions);}
  host.append(line);
 }
}
async function refreshRequests(){
 if(!api?.access||!selected){requestRows=[];requestError='';renderRequests();return;}
 const id=selected.id,token=api.access,sequence=++requestSequence;
 const accept=()=>sequence===requestSequence&&api.access===token&&selected?.id===id&&activeDevice?.id===id;
 try{const rows=await api.timeRequests(id);if(accept()){requestRows=rows;requestError='';renderRequests();}}
 catch(e){if(accept()){requestRows=[];requestError='요청 조회 실패 · '+explainError(e);renderRequests();}}
}
function showCode(code,expiry){
 clearCode();expires=expiry;$('code').textContent=code;$('codebox').hidden=false;$('pair-details').open=true;
 const tick=()=>{const left=Math.max(0,Math.ceil((expires-Date.now())/1000));if(left===0){clearCode();return;}$('expiry').textContent=`남은 시간 ${Math.floor(left/60)}분 ${String(left%60).padStart(2,'0')}초 · 실제 만료는 서버 기준`;};
 tick();if(expires>0)clock=setInterval(tick,1000);
}
function originalIcon(a){if(!a.icon_png)return null;const img=document.createElement('img');img.className='original-app-icon';img.alt='';img.width=44;img.height=44;img.loading='lazy';img.src='data:image/png;base64,'+a.icon_png;img.addEventListener('error',()=>img.remove(),{once:true});return img;}
function renderDevice(){
 const current=report&&selected?.id===activeDevice?.id?report:null;
 const battery=current?.battery??null;const info=current?.device_info??null;const loc=reportReadError?null:(info?.location??null);
 $('device-model').textContent=info?`${info.manufacturer} ${info.model} · Android ${info.android}`:'기기 정보 보고서 없음';
 $('device-screen').textContent=info?.screen_interactive===true?'활성':info?.screen_interactive===false?'비활성':'확인 불가';
 $('device-location').textContent=reportReadError?'조회 실패 · 위치 숨김':loc?`${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`:info?.location_shared===false?'공유 꺼짐':'확인 불가';
 $('location-meta').textContent=reportReadError?'서버에서 현재 공유 상태를 확인할 수 없습니다.':loc?`마지막 확인 위치 · 추정 오차 반경 약 ${Math.round(loc.accuracy_m)}m · 측정 ${new Date(loc.measured_at).toLocaleString('ko-KR')} · 실시간 아님`:'좌표 미수신 · 위치 권한/공유 및 확장 서버 규칙 확인';
 locationMap.update(!reportReadError&&current&&activeDevice?{deviceId:activeDevice.id,location:loc}:null);
 const permission=v=>v===true?'허용':v===false?'미허용':'확인 불가';
 $('device-permissions').textContent=info?`사용량 ${permission(info.usage_permission)} · 알림 ${permission(info.notification_permission)} · 위치 ${permission(info.location_permission)} · 백그라운드 위치 ${permission(info.background_location_permission)}`:'권한 정보 보고서 없음';
 $('device-battery').textContent=battery?`${battery.level}% · ${battery.charging?'충전 중':'충전 안 함'}`:'확인 불가';
 $('battery-meta').textContent=battery?`기기 조회 ${new Date(report.captured_at).toLocaleString('ko-KR')} · 실시간 아님`:'추가 공유 보고서 필요 · 확장 서버 규칙 및 기기 공유 상태 확인';
 const receipt=reportReceipt(current);
 $('device-note').textContent=activeDevice?(reportReadError?'보고서 조회 실패 · 이전 정보일 수 있음':receipt?(receipt.stale?'이전 보고서 · 현재 접속 여부 미확인':'최근 보고서 수신 · 현재 접속 여부 미확인'):'등록된 기기 · 보고서 미수신'):'연결된 기기가 없습니다.';
 $('report-receipt').textContent=reportReadError?'서버 조회 실패 · '+reportReadError:receipt?`서버에서 조회된 항목: 앱 ${receipt.apps}개 · 사용량 ${receipt.usage?'수신':'미확인'} · 원본 아이콘 ${receipt.icons}개 · 배터리 ${receipt.battery?'수신':'미수신'} · 기기 정보 ${receipt.device?'수신':'미수신'} · 위치 ${receipt.location?'수신':'미수신'}`:'아직 확인된 보고서가 없습니다.';
 $('last-report').textContent=report&&selected?.id===activeDevice?.id?new Date(report.updated_at).toLocaleString('ko-KR'):'보고서 없음';
 const date=activeDevice?new Date(activeDevice.created_at):null;
 $('device-detail').textContent=activeDevice?activeDevice.label+' · 등록 '+(Number.isNaN(date.getTime())?'확인 불가':date.toLocaleString('ko-KR')):'등록된 기기를 선택하세요.';
 $('apps-empty').hidden=!!activeDevice;
}
function todayFor(zone){try{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;}catch{return null;}}
function renderHome(){
 const rows=$('home-rows');rows.replaceChildren();let text='보고서 없음',meta='자녀 기기에서 자동 공유를 시작하거나 수동 전송하면 표시됩니다.';
 if(report){const current=report.day===todayFor(report.zone);const list=report.apps.filter(a=>isCountedApp(a)&&a.minutes!==null&&a.minutes>0).sort((a,b)=>b.minutes-a.minutes||a.label.localeCompare(b.label,'ko'));
  if(!current){text='오늘 보고서 없음';meta='최근 보고서 기준일: '+report.day+' · 앱 관리에서 확인';}
  else if(!report.usage_available){text='사용량 확인 불가';meta='기기에서 사용량 접근 권한을 확인하세요.';}
  else{const known=report.apps.filter(a=>isCountedApp(a)&&a.minutes!==null);const total=list.reduce((n,a)=>n+a.minutes,0);text=known.length?Math.floor(total/60)+'시간 '+total%60+'분':'사용량 확인 불가';meta='관리 앱 제외 · 일반 앱 집계 합계 (실제 화면시간과 다를 수 있음) · '+new Date(report.captured_at).toLocaleString('ko-KR');for(const a of list){const line=document.createElement('div');line.className='home-app';const info=document.createElement('div');info.className='home-app-info';const label=document.createElement('button');label.type='button';label.className='app-name-link';label.textContent=a.label;label.addEventListener('click',()=>{$('app-search').value=a.package;renderReport();switchTab('apps');});const bar=document.createElement('progress');bar.className='app-usage-bar';bar.max=Math.max(1,list[0].minutes);bar.value=a.minutes;bar.setAttribute('aria-label',a.label+' 사용량 상대 비교');info.append(label,bar);const time=document.createElement('span');time.textContent=Math.floor(a.minutes/60)+'시간 '+a.minutes%60+'분';const icon=originalIcon(a);if(icon)line.append(icon);line.append(info,time);rows.append(line);}}
 }
 $('home-total').textContent=text;$('home-meta').textContent=reportReadError?'서버 조회 실패 · 이전 정보일 수 있음 · '+meta:meta;
 if(!rows.children.length){const p=document.createElement('p');p.className='hint';p.textContent='오늘 사용한 앱 정보가 아직 없습니다.';rows.append(p);}
}
async function loadReport(d){closeReport();if(!d)return;selected=d;$('report-title').textContent=d.label+' · 앱 보고서';$('report-panel').hidden=false;const token=api.access,epoch=reportEpoch;const accept=()=>!!api.access&&api.access===token&&reportEpoch===epoch&&selected?.id===d.id&&activeDevice?.id===d.id;try{const next=readReport(await api.appReport(d.id));if(!accept())return;report=next;renderReport();}catch(e){if(!accept())return;reportReadError=explainError(e);$('report-meta').textContent='보고서 조회 실패: '+reportReadError;renderHome();renderDevice();}if(accept())await Promise.all([refreshRequests(),refreshHistory()]);}
async function list(rows){closePolicy();closeContacts();closeInternet();closeReport();const container=$('devices');container.replaceChildren();if(!Array.isArray(rows))throw Error('기기 목록 형식 오류');deviceRows=rows;const old=activeDevice?.id;activeDevice=rows.find(d=>d.id===old)||rows[0]||null;const select=$('device-select');select.replaceChildren();if(!rows.length){const opt=document.createElement('option');opt.textContent='연결된 기기 없음';opt.value='';select.append(opt);const p=document.createElement('p');p.className='hint';p.textContent='연결된 기기가 없습니다.';container.append(p);}
 for(const d of rows){const opt=document.createElement('option');opt.value=d.id;opt.textContent=d.label;select.append(opt);const line=document.createElement('div');line.className='device';const title=document.createElement('strong');title.textContent=d.label;const button=document.createElement('button');button.className='secondary';button.textContent='연결 해제';button.addEventListener('click',()=>{if(!confirm('연결을 해제하면 이 기기의 최신 보고서와 시간표가 삭제될 수 있습니다. 단순 등록번호 확인을 위해 해제하지 마세요. 계속하시겠습니까?'))return;run(async()=>{await list(await api.remove(d.id));status('기기 연결 해제 완료');});});line.append(title,button);container.append(line);}
 if(activeDevice)select.value=activeDevice.id;renderDevice();await loadReport(activeDevice);if(activeTab==='internet'&&activeDevice)openInternet(api,activeDevice);
}
function renderReport(){renderHome();renderDevice();
 $('report-meta').textContent=report?`기기 조회: ${new Date(report.captured_at).toLocaleString('ko-KR')} · 서버 저장: ${new Date(report.updated_at).toLocaleString('ko-KR')} · 사용량 기준일 ${report.day} (${report.zone}) · 실시간 아님 · ${report.usage_available?'대략적 집계':'사용량 확인 불가'}`:'전송된 보고서가 없습니다.';
 $('report-changes').textContent=report?(report.baseline?`이전 기기 조회 대비 목록 추가 ${report.added.length}개: ${report.added.join(', ')||'없음'} / 목록 제외 ${report.removed.length}개: ${report.removed.join(', ')||'없음'}`:'첫 조회: 비교 기준 설정'):' ';
 const summary=summarizeApps(report);$('report-summary').textContent=summary?`일반 앱 ${summary.total}개 · 사용량 확인 ${summary.known}개 · 사용 시간 상위: ${summary.top.map(a=>a.label+' '+a.minutes+'분').join(', ')||'확인 불가'} (중복 사용량 합산하지 않음)` : '';
 const rows=$('app-rows');rows.replaceChildren();const list=report?filterApps(report.apps,$('app-search').value,$('include-system').checked):[];
 $('app-count').textContent=`표시 ${list.length}개 / 전체 ${report?.apps.length||0}개`;
 for(const a of list){const line=document.createElement('div');line.className='device';const info=document.createElement('div');const name=document.createElement('strong');name.textContent=a.label+(a.system?' [시스템]':'');const sub=document.createElement('small');sub.textContent=a.package;info.append(name,sub);const time=document.createElement('span');time.textContent=a.minutes===null?'확인 불가':`${Math.floor(a.minutes/60)}시간 ${a.minutes%60}분`;const icon=originalIcon(a);if(icon)line.append(icon);line.append(info,time);rows.append(line);}
}
$('app-search').addEventListener('input',renderReport);$('include-system').addEventListener('change',renderReport);$('close-report').addEventListener('click',()=>switchTab('home'));
$('delete-report').addEventListener('click',()=>{if(!selected||!confirm('서버의 최신 앱 보고서를 삭제할까요? 자동 공유가 켜져 있으면 다음 동기화에서 다시 생성될 수 있습니다.'))return;run(async()=>{await api.deleteAppReport(selected.id);report=null;renderReport();status('서버 보고서 삭제 완료');});});
try{api=new FamilyApi(config);api.onSessionExpired=()=>{showAccount();controls();status('로그인 세션이 만료되었습니다. 다시 로그인하세요.',true);};status('보호자 로그인 확인 중…');}catch(e){status(e.message,true);}
showAccount();controls();
$('server-check').addEventListener('click',()=>run(async()=>{
 const health=await api.checkServer();
 status(`인증 서버 정상 · ${health.name} ${health.version} 응답 확인 · 데이터베이스 쿼리는 보호자 로그인 후 별도 검사`);
}));
$('database-check').addEventListener('click',()=>run(async()=>{
 await api.checkDatabase();
 status('데이터베이스 조회 경로 정상 · 보호자 인증 SELECT 요청 성공 · LIMIT 0으로 실제 행은 읽지 않았습니다. RLS의 실제 데이터 격리는 별도 검증이 필요합니다.');
}));
$('login-form').addEventListener('submit',e=>{e.preventDefault();const email=$('email').value.trim(),password=$('password').value;$('password').value='';run(async()=>{await api.login(email,password);showAccount();await list(await api.devices());status(api.sessionPersisted?'로그인 완료 · 다음 방문부터 자동 로그인':'로그인 완료 · 브라우저 저장소를 사용할 수 없어 자동 로그인이 유지되지 않습니다.',!api.sessionPersisted);});});
$('register').addEventListener('click',()=>{if(!$('login-form').reportValidity())return;const email=$('email').value.trim(),password=$('password').value;$('password').value='';run(async()=>{await api.register(email,password);status('가입 요청 완료. 이메일 인증 후 다시 로그인하세요.');});});
$('logout').addEventListener('click',()=>run(async()=>{try{await api.logout();status('로그아웃 완료');}catch{status('로컬 로그아웃 완료. 서버 세션 종료는 확인되지 않았습니다.',true);}finally{showAccount();}}));
$('refresh').addEventListener('click',()=>run(async()=>{await list(await api.devices());status('등록 목록 갱신 완료');}));
$('generate').addEventListener('click',()=>{const name=$('label').value.trim();if(!name){status('기기 이름을 입력하세요.',true);return;}run(async()=>{clearCode();const code=await api.createCode(name);showCode(code,Date.now()+600000);status('일회용 등록번호 발급 완료');});});
$('recover-code').addEventListener('click',()=>run(async()=>{clearCode();const r=await api.pendingCode();if(!r||Date.parse(r.expires_at)<=Date.now()){status('유효한 미사용 등록번호가 없습니다. 이미 연결된 기기는 재등록할 필요가 없습니다.');return;}$('label').value=r.label;showCode(r.code,Date.parse(r.expires_at));status('미사용 등록번호 확인 완료');}));
$('request-inbox').addEventListener('click',()=>{switchTab('home');$('time-requests').open=true;$('time-requests').scrollIntoView({block:'nearest'});run(async()=>{await refreshRequests();status(requestError||'추가시간 요청 조회 완료',!!requestError);});});
$('refresh-requests').addEventListener('click',()=>run(async()=>{await refreshRequests();status(requestError||'추가시간 요청 조회 완료',!!requestError);}));
$('delete-history').addEventListener('click',()=>{if(!selected||!confirm('선택 기기의 날짜별 사용 기록만 삭제할까요? 자녀 기기에서 기록 공유를 계속하면 다시 생성될 수 있습니다.'))return;run(async()=>{await api.deleteUsageHistory(selected.id);await refreshHistory();status('날짜별 기록 삭제 요청 성공 · 최신 보고서와 정책 유지');});});
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('code').textContent);status('등록번호 복사 완료');}catch{status('복사할 수 없습니다. 번호를 길게 눌러 복사하세요.',true);}});

for(const b of document.querySelectorAll('#dashboard-nav button'))b.addEventListener('click',()=>switchTab(b.dataset.tab));
$('home-apps').addEventListener('click',()=>{$('app-search').value='';renderReport();switchTab('apps');});
$('quick-refresh').addEventListener('click',()=>run(async()=>{await list(await api.devices());status('기기 및 보고서 새로고침 완료');}));
$('device-select').addEventListener('change',()=>run(async()=>{activeDevice=deviceRows.find(d=>d.id===$('device-select').value)||null;closePolicy();closeContacts();closeInternet();renderDevice();await loadReport(activeDevice);if(activeTab==='internet'&&activeDevice)openInternet(api,activeDevice);status('선택 기기 조회 완료');}));
$('open-contacts').addEventListener('click',()=>{if(!activeDevice){status('먼저 관리할 기기를 선택하세요.',true);return;}closePolicy();closeInternet();openContacts(api,activeDevice);});
$('open-schedule').addEventListener('click',()=>{if(!activeDevice){status('먼저 관리할 기기를 선택하세요.',true);return;}closeContacts();closeInternet();openPolicy(api,activeDevice);});

// Only refresh the active authenticated view; never call writes from the polling path.
async function pollReport(){
 if(document.hidden||busy||polling||!api?.access||!selected||selected.id!==activeDevice?.id)return;
 const id=selected.id,token=api.access,epoch=reportEpoch;polling=true;
 const accept=()=>acceptReportResponse({id,token,epoch},{busy,loggedIn:!!api.access,token:api.access,epoch:reportEpoch,selectedId:selected?.id,activeId:activeDevice?.id});
 try{const next=readReport(await api.appReport(id));if(accept()){reportReadError="";report=next;renderReport();}}
 catch(e){if(accept()){reportReadError=explainError(e);$('report-meta').textContent='자동 조회 실패 · 이전 보고서일 수 있음: '+reportReadError;renderHome();renderDevice();}}
 finally{polling=false;if(accept())await Promise.all([refreshRequests(),refreshHistory()]);}
}
setInterval(pollReport,60000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)locationMap.close();else if(api&&!api.access&&api.hasStoredSession())restoreParentLogin();else pollReport();});

async function restoreParentLogin(){
 if(!api)return;
 if(!api.hasStoredSession()){status('보호자로 로그인하세요.');return;}
 status('저장된 로그인 확인 중…');
 try{
  const restored=await api.restoreSession();
  if(!restored){showAccount();controls();status('로그인 세션이 만료되었습니다. 다시 로그인하세요.',true);return;}
  showAccount();controls();
  await list(await api.devices());
  status(api.sessionPersisted?'자동 로그인 완료':'로그인 완료 · 이 브라우저에서는 자동 로그인 저장을 사용할 수 없습니다.');
 }catch(e){
  showAccount();controls();
  status('자동 로그인 확인 실패 · 네트워크를 확인한 뒤 새로고침하세요. '+explainError(e),true);
 }
}
restoreParentLogin();
