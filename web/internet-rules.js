import {validId} from './api.js';
export function domain(raw){
 let s=String(raw).trim().toLowerCase().replace(/\.$/,'');
 if(!s||s.length>253||/[\s/:?#@%\\]/.test(s)||!s.includes('.')||/^[0-9.]+$/.test(s))throw Error('도메인 이름만 입력하세요.');
 // URL parser provides IDN conversion. Reject numeric addresses, not just dotted decimals.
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
export function checkRules(raw,serverUrl){const list=parseRules(raw);const host=new URL(serverUrl).hostname;if(list.some(x=>covers(x,host)))throw Error('관리 서버는 차단할 수 없습니다.');return list;}
export async function readRules(api,id){if(!validId(id))throw Error('기기 식별자 오류');const rows=await api.request('/rest/v1/sw_family_internet_rules?select=device_id,domains&device_id=eq.'+id);if(!Array.isArray(rows)||rows.length>1||rows.some(r=>r.device_id!==id))throw Error('정책 응답 오류');return rows.length?checkRules(rows[0].domains,api.url):[];}
export async function saveRules(api,id,rules){if(!validId(id))throw Error('기기 식별자 오류');const domains=checkRules(rules.join('\n'),api.url).join('\n');const rows=await api.request('/rest/v1/sw_family_internet_rules?on_conflict=device_id','POST',{device_id:id,domains},true,'resolution=merge-duplicates,return=representation');if(!Array.isArray(rows)||rows.length!==1||rows[0].device_id!==id||rows[0].domains!==domains)throw Error('저장 응답 오류');return domains?domains.split('\n'):[];}
