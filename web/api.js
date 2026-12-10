import {validatePolicy} from './schedule.js';
export function validateConfig(c) {
  const url = String(c.url || '').trim().replace(/\/+$/,'').toLowerCase();
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || url.includes('your-project')) throw Error('전용 Supabase URL을 설정하세요.');
  const key = String(c.key || '').trim();
  let allowed=/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
  if(!allowed) try {
    const parts=key.split('.');
    allowed=parts.length===3 && JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon';
  } catch {allowed=false;}
  if(!allowed) throw Error('공개 API 키를 설정하세요. 비밀 키는 사용할 수 없습니다.');
  return {url,key};
}
export function validId(id){return typeof id==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);}
export class FamilyApi {
  // Native browser fetch requires its global receiver, even when stored on an instance.
  constructor(config, transport=globalThis.fetch.bind(globalThis)){Object.assign(this,validateConfig(config));this.transport=transport;this.access=null;this.onSessionExpired=null;}
  async request(path, method='GET', body, authenticated=true, prefer=null){
    if(authenticated&&!this.access)throw Error('먼저 보호자로 로그인하세요.');
    const token=authenticated?this.access:null;
    const headers={apikey:this.key,Accept:'application/json'};
    if(prefer)headers.Prefer=prefer;
    if(authenticated)headers.Authorization=`Bearer ${token}`;
    if(body!==undefined)headers['Content-Type']='application/json';
    const ctl=new AbortController();const timeout=setTimeout(()=>ctl.abort(),15000);
    try {
      const res=await this.transport(this.url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',cache:'no-store',signal:ctl.signal});
      if(authenticated&&token!==this.access)throw Error('이전 로그인 응답이므로 무시했습니다.');
      if(!res.ok){if(authenticated&&res.status===401){this.access=null;this.onSessionExpired?.();}throw Error(`서버 요청 실패 (HTTP ${res.status}). 로그인 또는 서버 설정을 확인하세요.`);}
      const text=await res.text();
      if(authenticated&&token!==this.access)throw Error('이전 로그인 응답이므로 무시했습니다.');
      return text?JSON.parse(text):null;
    } finally {clearTimeout(timeout);}
  }
  async checkServer(){
    const result=await this.request('/auth/v1/health','GET',undefined,false);
    if(!result||typeof result!=='object'||Array.isArray(result)||result.name!=='GoTrue'||typeof result.version!=='string'||!result.version)throw Error('인증 서버 Health 응답 형식 오류');
    return {name:result.name,version:result.version,description:typeof result.description==='string'?result.description:''};
  }
  async checkDatabase(){
    const rows=await this.request('/rest/v1/sw_family_devices?select=id&limit=0');
    if(!Array.isArray(rows)||rows.length!==0)throw Error('데이터베이스 읽기 전용 검사 응답 형식 오류');
    return {table:'sw_family_devices',rowsReturned:0};
  }
  async register(email,password){
    await this.request('/auth/v1/signup','POST',{email,password},false);
  }
  async login(email,password){
    const result=await this.request('/auth/v1/token?grant_type=password','POST',{email,password},false);
    if(!result?.access_token || result.user?.is_anonymous!==false)throw Error('이메일 인증을 마친 보호자 계정이 필요합니다.');
    this.access=result.access_token;
  }
  async logout(){try{if(this.access)await this.request('/auth/v1/logout?scope=local','POST',{});}finally{this.access=null;}}
  async devices(){return await this.request('/rest/v1/sw_family_devices?select=id,label,created_at&order=created_at.desc');}
  async createCode(label){
    const value=String(label).trim();if(!value||Array.from(value).length>60)throw Error('기기 이름은 1~60자로 입력하세요.');
    const code=await this.request('/rest/v1/rpc/sw_family_create_code','POST',{p_label:value});
    if(!validId(code))throw Error('등록번호 응답 형식이 올바르지 않습니다.');return code;
  }
  async appReport(id){if(!validId(id))throw Error('기기 식별자가 올바르지 않습니다.');const rows=await this.request('/rest/v1/sw_family_app_reports?select=report,updated_at&device_id=eq.'+id);if(!Array.isArray(rows)||rows.length>1)throw Error('보고서 응답 오류');return rows[0]||null;}
  async deleteAppReport(id){if(!validId(id))throw Error('기기 식별자가 올바르지 않습니다.');await this.request('/rest/v1/sw_family_app_reports?device_id=eq.'+id,'DELETE');if(await this.appReport(id))throw Error('보고서가 삭제되지 않았습니다.');}
  async policy(id){if(!validId(id))throw Error('기기 식별자 오류');const rows=await this.request('/rest/v1/sw_family_policies?select=device_id,daily_limit,pause_requested,bed_weekday,bed_weekend,study,school&device_id=eq.'+id);if(!Array.isArray(rows)||rows.length>1||rows.some(r=>r.device_id!==id))throw Error('정책 응답 오류');return rows.length?validatePolicy(rows[0]):null;}
  async savePolicy(id,policy){if(!validId(id))throw Error('기기 식별자 오류');const p=validatePolicy(policy);const rows=await this.request('/rest/v1/sw_family_policies?on_conflict=device_id','POST',{device_id:id,...p},true,'resolution=merge-duplicates,return=representation');if(!Array.isArray(rows)||rows.length!==1||rows[0].device_id!==id||JSON.stringify(validatePolicy(rows[0]))!==JSON.stringify(p))throw Error('서버 저장 확인 실패');return p;}
  async remove(id){if(!validId(id))throw Error('기기 식별자가 올바르지 않습니다.');await this.request('/rest/v1/sw_family_devices?id=eq.'+id,'DELETE');const remaining=await this.devices();if(remaining.some(d=>d.id===id))throw Error('서버에서 연결이 해제되지 않았습니다.');return remaining;}
}
