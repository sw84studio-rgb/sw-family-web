import {validId} from './api.js';

export const MODES = Object.freeze({OFF:'off', BLOCK_ALL:'block_all', BLOCK_LIST:'block_list', ALLOW_LIST:'allow_list'});

export function domain(raw){
 let s=String(raw).trim().toLowerCase().replace(/\.$/,'');
 if(!s||s.length>253||/[\s/:?#@%\\]/.test(s)||!s.includes('.')||/^[0-9.]+$/.test(s))throw Error('도메인 이름만 입력하세요.');
 try{s=new URL('https://'+s).hostname;}catch{throw Error('도메인 형식 오류');}
 if(s.length>253||!s.includes('.')||/^[0-9.]+$/.test(s)||s.split('.').some(x=>!(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))))throw Error('도메인 형식 오류');
 return s;
}
export function parseRules(raw){
 if(typeof raw!=='string'||raw.length>32000)throw Error('규칙 형식 오류');
 const list=[...new Set(raw.split(/\r\n|[\n\r]/).filter(s=>s.trim()).map(domain))];
 if(list.length>100)throw Error('최대 100개 규칙');return list;
}
export function covers(rule,name){return name===rule||name.endsWith('.'+rule);}
export function checkRules(raw,serverUrl){const list=parseRules(raw);const host=new URL(serverUrl).hostname;if(list.some(x=>covers(x,host)))throw Error('관리 서버는 차단·허용 목록에 등록할 수 없습니다.');return list;}
function validatePolicy(p,id,serverUrl){
 if(!p||p.device_id!==id||!Object.values(MODES).includes(p.mode)||!Number.isSafeInteger(Number(p.revision))||Number(p.revision)<0)throw Error('인터넷 정책 응답 오류');
 return {device_id:id,mode:p.mode,blocked_domains:checkRules(p.domains??'',serverUrl),allowed_domains:checkRules(p.allowed_domains??'',serverUrl),use_time_schedule:p.use_time_schedule===true,revision:Number(p.revision),updated_at:p.updated_at??null};
}
export async function readPolicy(api,id){
 if(!validId(id))throw Error('기기 식별자 오류');
 const rows=await api.request('/rest/v1/sw_family_internet_rules?select=device_id,mode,domains,allowed_domains,use_time_schedule,revision,updated_at&device_id=eq.'+id);
 if(!Array.isArray(rows)||rows.length>1||rows.some(r=>r.device_id!==id))throw Error('정책 응답 오류');
 if(!rows.length)return {device_id:id,mode:MODES.OFF,blocked_domains:[],allowed_domains:[],use_time_schedule:false,revision:0,updated_at:null};
 return validatePolicy(rows[0],id,api.url);
}
export async function savePolicy(api,id,policy){
 if(!validId(id)||!Object.values(MODES).includes(policy.mode))throw Error('정책 입력 오류');
 const blocked=checkRules((policy.blocked_domains||[]).join('\n'),api.url);
 const allowed=checkRules((policy.allowed_domains||[]).join('\n'),api.url);
 const body={device_id:id,mode:policy.mode,domains:blocked.join('\n'),allowed_domains:allowed.join('\n'),use_time_schedule:policy.use_time_schedule===true};
 const rows=await api.request('/rest/v1/sw_family_internet_rules?on_conflict=device_id','POST',body,true,'resolution=merge-duplicates,return=representation');
 if(!Array.isArray(rows)||rows.length!==1||rows[0].device_id!==id||rows[0].mode!==body.mode||rows[0].domains!==body.domains||rows[0].allowed_domains!==body.allowed_domains||rows[0].use_time_schedule!==body.use_time_schedule)throw Error('서버 저장 확인 실패');
 return validatePolicy(rows[0],id,api.url);
}
export async function readStatus(api,id){
 if(!validId(id))throw Error('기기 식별자 오류');
 const rows=await api.request('/rest/v1/sw_family_internet_status?select=device_id,mode,applied_revision,service_state,last_error,last_heartbeat,updated_at&device_id=eq.'+id);
 if(!Array.isArray(rows)||rows.length>1||rows.some(r=>r.device_id!==id))throw Error('기기 적용 상태 응답 오류');
 return rows[0]||null;
}
export async function readEvents(api,id){
 if(!validId(id))throw Error('기기 식별자 오류');
 const rows=await api.request('/rest/v1/sw_family_internet_events?select=id,device_id,domain,app_label,decision,created_at&device_id=eq.'+id+'&order=created_at.desc&limit=50');
 if(!Array.isArray(rows)||rows.length>50||rows.some(r=>r.device_id!==id||typeof r.domain!=='string'||!['blocked','allowed'].includes(r.decision)||!Number.isFinite(Date.parse(r.created_at))))throw Error('접속 기록 응답 오류');
 return rows;
}
