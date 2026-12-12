// Map SDK stays in an opaque sandbox; only the explicitly selected coordinate is shared.
export function mapLocation(entry){
 const p=entry?.location;
 if(typeof entry?.deviceId!=="string"||!entry.deviceId||!p||!Number.isFinite(p.lat)||Math.abs(p.lat)>90||!Number.isFinite(p.lng)||Math.abs(p.lng)>180||!Number.isFinite(p.accuracy_m)||p.accuracy_m<0||typeof p.measured_at!=="string"||!Number.isFinite(Date.parse(p.measured_at)))return null;
 return {deviceId:entry.deviceId,lat:p.lat,lng:p.lng,accuracy_m:p.accuracy_m,measured_at:p.measured_at};
}
export function createMapPanel(doc,win){
 const open=doc.getElementById('naver-map-open'), closeButton=doc.getElementById('naver-map-close'), host=doc.getElementById('naver-map-host'), status=doc.getElementById('naver-map-status');
 let current=null,frame=null,timeout=null,sent=false;
 const readyText=()=>current?'마지막 위치 수신 · 지도 열기를 눌러 확인하세요.':'수신된 위치 없음 · 위치 공유 및 서버 수신 상태 확인';
 function close(){win.clearTimeout(timeout);timeout=null;frame=null;sent=false;host.replaceChildren();host.hidden=true;closeButton.hidden=true;open.hidden=!current;status.textContent=readyText();}
 function update(entry){const next=mapLocation(entry);if(JSON.stringify(next)!==JSON.stringify(current)){current=next;close();}else if(!frame){open.hidden=!current;status.textContent=readyText();}}
 open.addEventListener('click',()=>{
  if(!current||frame||doc.getElementById('tab-device').hidden||doc.getElementById('panel').hidden)return;
  frame=doc.createElement('iframe');frame.title='네이버 지도 — 마지막 확인 위치';frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('referrerpolicy','origin');frame.className='naver-location-frame';frame.src='naver-map-frame.html';
  host.hidden=false;closeButton.hidden=false;open.hidden=true;status.textContent='지도 불러오는 중…';host.replaceChildren(frame);
  timeout=win.setTimeout(()=>{close();status.textContent='지도 응답 시간 초과 · 다시 열어 주세요.';},20000);
 });
 closeButton.addEventListener('click',close);
 win.addEventListener('message',event=>{
  if(!frame||event.source!==frame.contentWindow||event.origin!=='null'||!event.data||typeof event.data!=='object')return;
  if(event.data.type==='sw-map-ready'&&!sent&&current){sent=true;const {lat,lng,accuracy_m}=current;frame.contentWindow.postMessage({type:'sw-map-coordinate',lat,lng,accuracy_m},'*');}
  else if(sent&&event.data.type==='sw-map-initialized'){win.clearTimeout(timeout);status.textContent='지도 초기화 완료 · 마지막 측정 위치 (실시간 아님)';}
  else if(event.data.type==='sw-map-error'){const reason=event.data.reason;close();status.textContent=reason==='auth'?'네이버 지도 인증 실패 · Client ID 및 등록 도메인 확인':reason==='network'?'지도 SDK 다운로드 실패 · 네트워크 또는 차단 설정 확인':reason==='sdk'?'지도 SDK 초기화 실패 · 브라우저 환경 확인':reason==='coordinate'?'지도 입력값 확인 실패':'지도 불러오기 실패 · 네트워크 및 SDK 환경 확인';}
 });
 return {update,close};
}
