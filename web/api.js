import {contactNumber,readContacts} from './contacts.js';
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
function defaultStorage(){try{return globalThis.localStorage||null;}catch{return null;}}
function errorDetail(text){
  if(!text)return '';
  try{
    const value=JSON.parse(text);
    if(value&&typeof value==='object')return [value.message,value.details,value.hint,value.code?`코드 ${value.code}`:''].filter(x=>typeof x==='string'&&x.trim()).join(' · ').slice(0,360);
  }catch{}
  return String(text).replace(/\s+/g,' ').slice(0,240);
}
export class FamilyApi {
  // Native browser fetch requires its global receiver, even when stored on an instance.
  constructor(config, transport=globalThis.fetch.bind(globalThis), storage=defaultStorage()){
    Object.assign(this,validateConfig(config));
    this.transport=transport;this.storage=storage;
    this.storageKey='sw-family-parent-session-v1:'+this.url;
    this.access=null;this.refreshToken=null;this.expiresAt=0;this.refreshPromise=null;
    this.onSessionExpired=null;this.sessionExpiredNotified=false;this.sessionPersisted=false;
  }
  hasStoredSession(){try{return !!this.storage?.getItem(this.storageKey);}catch{return false;}}
  _storedRefreshToken(){
    try{
      const raw=this.storage?.getItem(this.storageKey);if(!raw)return null;
      const value=JSON.parse(raw);
      return typeof value?.refresh_token==='string'&&value.refresh_token.length>0&&value.refresh_token.length<=4096?value.refresh_token:null;
    }catch{return null;}
  }
  _saveSession(result){
    if(typeof result?.access_token!=='string'||!result.access_token)throw Error('로그인 세션 응답이 올바르지 않습니다.');
    if(typeof result?.refresh_token!=='string'||!result.refresh_token)throw Error('로그인 유지용 세션을 받지 못했습니다. 다시 로그인하세요.');
    this.access=result.access_token;this.refreshToken=result.refresh_token;
    const expiresIn=Number(result.expires_in);
    const expiresAt=Number(result.expires_at);
    this.expiresAt=Number.isFinite(expiresAt)&&expiresAt>0?expiresAt*1000:Date.now()+(Number.isFinite(expiresIn)&&expiresIn>0?expiresIn:3600)*1000;
    this.sessionExpiredNotified=false;this.sessionPersisted=false;
    try{
      if(this.storage){this.storage.setItem(this.storageKey,JSON.stringify({refresh_token:this.refreshToken,saved_at:Date.now()}));this.sessionPersisted=true;}
    }catch{this.sessionPersisted=false;}
  }
  _clearSession(){
    this.access=null;this.refreshToken=null;this.expiresAt=0;this.sessionPersisted=false;
    try{this.storage?.removeItem(this.storageKey);}catch{}
  }
  _notifyExpired(){
    this._clearSession();
    if(!this.sessionExpiredNotified){this.sessionExpiredNotified=true;this.onSessionExpired?.();}
  }
  async refreshSession(){
    if(this.refreshPromise)return this.refreshPromise;
    const refreshToken=this.refreshToken||this._storedRefreshToken();
    if(!refreshToken){this._clearSession();return false;}
    this.refreshPromise=(async()=>{
      const ctl=new AbortController();const timeout=setTimeout(()=>ctl.abort(),15000);
      try{
        const res=await this.transport(this.url+'/auth/v1/token?grant_type=refresh_token',{
          method:'POST',headers:{apikey:this.key,Accept:'application/json','Content-Type':'application/json'},
          body:JSON.stringify({refresh_token:refreshToken}),redirect:'error',cache:'no-store',signal:ctl.signal
        });
        const text=await res.text();
        if(!res.ok){
          const detail=errorDetail(text);
          if(res.status===400||res.status===401){this._clearSession();return false;}
          const err=new Error(`로그인 세션 갱신 실패 (HTTP ${res.status})${detail?' · '+detail:''}`);err.status=res.status;err.serverMessage=detail;throw err;
        }
        const result=text?JSON.parse(text):null;
        if(!result?.access_token||!result?.refresh_token||result.user?.is_anonymous===true){this._clearSession();return false;}
        this._saveSession(result);return true;
      }finally{clearTimeout(timeout);}
    })();
    try{return await this.refreshPromise;}finally{this.refreshPromise=null;}
  }
  async restoreSession(){
    if(this.access)return true;
    if(!this.hasStoredSession())return false;
    return await this.refreshSession();
  }
  async _accessToken(){
    if(this.access&&(!this.expiresAt||this.expiresAt-Date.now()>60000))return this.access;
    return await this.refreshSession()?this.access:null;
  }
  async request(path, method='GET', body, authenticated=true, prefer=null, retryAuth=true){
    const token=authenticated?await this._accessToken():null;
    if(authenticated&&!token)throw Error('먼저 보호자로 로그인하세요.');
    const headers={apikey:this.key,Accept:'application/json'};
    if(prefer)headers.Prefer=prefer;
    if(authenticated)headers.Authorization=`Bearer ${token}`;
    if(body!==undefined)headers['Content-Type']='application/json';
    const ctl=new AbortController();const timeout=setTimeout(()=>ctl.abort(),15000);
    try {
      const res=await this.transport(this.url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',cache:'no-store',signal:ctl.signal});
      if(authenticated&&token!==this.access)throw Error('이전 로그인 응답이므로 무시했습니다.');
      const text=await res.text();
      if(authenticated&&token!==this.access)throw Error('이전 로그인 응답이므로 무시했습니다.');
      if(!res.ok){
        if(authenticated&&res.status===401&&retryAuth&&token===this.access){
          const refreshed=await this.refreshSession();
          if(refreshed)return await this.request(path,method,body,true,prefer,false);
        }
        if(authenticated&&res.status===401)this._notifyExpired();
        const detail=errorDetail(text);
        const err=new Error(`서버 요청 실패 (HTTP ${res.status})${detail?' · '+detail:''}`);err.status=res.status;err.serverMessage=detail;throw err;
      }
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
  async register(email,password){await this.request('/auth/v1/signup','POST',{email,password},false);}
  async login(email,password){
    const result=await this.request('/auth/v1/token?grant_type=password','POST',{email,password},false);
    if(!result?.access_token||result.user?.is_anonymous!==false)throw Error('이메일 인증을 마친 보호자 계정이 필요합니다.');
    this._saveSession(result);
  }
  async logout(){
    try{if(this.access)await this.request('/auth/v1/logout?scope=local','POST',{});}
    finally{this._clearSession();}
  }
  async devices(){return await this.request('/rest/v1/sw_family_devices?select=id,label,created_at&order=created_at.desc');}
  async createCode(label){
    const value=String(label).trim();if(!value||Array.from(value).length>60)throw Error('기기 이름은 1~60자로 입력하세요.');
    const code=await this.request('/rest/v1/rpc/sw_family_create_code','POST',{p_label:value});
    if(!validId(code))throw Error('등록번호 응답 형식이 올바르지 않습니다.');return code;
  }
  async usageHistory(id){
    if(!validId(id))throw Error('기기 식별자 오류');
    const rows=await this.request('/rest/v1/sw_family_usage_days?select=day,report,updated_at&device_id=eq.'+id+'&order=day.desc&limit=7');
    if(!Array.isArray(rows)||rows.length>7)throw Error('날짜별 기록 응답 오류');return rows;
  }
  async deleteUsageHistory(id){
    if(!validId(id))throw Error('기기 식별자 오류');
    if(await this.request('/rest/v1/rpc/sw_family_delete_usage_history','POST',{p_device_id:id})!==true)throw Error('기록 삭제 결과 확인 실패');
  }
  async pendingCode(){
    const r=await this.request('/rest/v1/rpc/sw_family_get_pending_code','POST',{});
    if(r===null)return null;
    if(!r||!validId(r.code)||typeof r.label!=='string'||r.label.length>120||typeof r.expires_at!=='string'||!Number.isFinite(Date.parse(r.expires_at)))throw Error('등록번호 응답 오류');
    return r;
  }
  async timeRequests(id){
    if(!validId(id))throw Error('기기 식별자 오류');
    const rows=await this.request('/rest/v1/sw_family_time_requests?select=id,device_id,app_package,created_at,expires_at,state,approved_minutes,decided_at&device_id=eq.'+id+'&order=created_at.desc&limit=20');
    if(!Array.isArray(rows)||rows.length>20||rows.some(r=>!validId(r.id)||r.device_id!==id||![null,'pending','approved','denied','expired'].includes(r.state)||r.state===null||!(r.app_package===null||(typeof r.app_package==='string'&&r.app_package.length<=255))||!Number.isFinite(Date.parse(r.created_at))||!Number.isFinite(Date.parse(r.expires_at))||!(r.approved_minutes===null||[5,10,15,30,60].includes(r.approved_minutes))||(r.state==='approved')!==(r.approved_minutes!==null)||((r.state==='approved'||r.state==='denied')&&!Number.isFinite(Date.parse(r.decided_at)))))throw Error('추가시간 요청 응답 오류');
    return rows;
  }
  async decideTimeRequest(id,minutes){
    if(!validId(id)||!(minutes===null||[5,10,15,30,60].includes(minutes)))throw Error('승인 정보 오류');
    const ok=await this.request('/rest/v1/rpc/sw_family_decide_time_request','POST',{p_request_id:id,p_minutes:minutes});
    if(ok!==true)throw Error('요청 처리 결과를 확인하지 못했습니다.');
  }
  async appReport(id){if(!validId(id))throw Error('기기 식별자가 올바르지 않습니다.');const rows=await this.request('/rest/v1/sw_family_app_reports?select=report,updated_at&device_id=eq.'+id);if(!Array.isArray(rows)||rows.length>1)throw Error('보고서 응답 오류');return rows[0]||null;}
  async deleteAppReport(id){if(!validId(id))throw Error('기기 식별자가 올바르지 않습니다.');await this.request('/rest/v1/sw_family_app_reports?device_id=eq.'+id,'DELETE');if(await this.appReport(id))throw Error('보고서가 삭제되지 않았습니다.');}
  async contacts(id){if(!validId(id))throw Error('기기 식별자 오류');return readContacts(await this.request('/rest/v1/sw_family_contacts?select=device_id,contact1,contact2&device_id=eq.'+id),id);}
  async saveContacts(id,first,second){if(!validId(id))throw Error('기기 식별자 오류');const contact1=contactNumber(first),contact2=contactNumber(second);const rows=await this.request('/rest/v1/sw_family_contacts?on_conflict=device_id','POST',{device_id:id,contact1,contact2},true,'resolution=merge-duplicates,return=representation');if(!Array.isArray(rows)||rows.length!==1)throw Error('저장 확인 실패');const result=readContacts(rows,id);if(result.contact1!==contact1||result.contact2!==contact2)throw Error('저장 확인 실패');return result;}
  async policy(id){if(!validId(id))throw Error('기기 식별자 오류');const rows=await this.request('/rest/v1/sw_family_policies?select=device_id,daily_limit,pause_requested,bed_weekday,bed_weekend,study,school&device_id=eq.'+id);if(!Array.isArray(rows)||rows.length>1||rows.some(r=>r.device_id!==id))throw Error('정책 응답 오류');return rows.length?validatePolicy(rows[0]):null;}
  async touchInternetPolicy(id){if(!validId(id))throw Error('기기 식별자 오류');const rows=await this.request('/rest/v1/sw_family_internet_rules?select=device_id,mode,domains,allowed_domains,use_time_schedule&device_id=eq.'+id);if(!Array.isArray(rows)||rows.length>1||rows.some(r=>r.device_id!==id))throw Error('인터넷 정책 응답 오류');if(!rows.length)return false;const p=rows[0];const saved=await this.request('/rest/v1/sw_family_internet_rules?on_conflict=device_id','POST',{device_id:id,mode:p.mode,domains:p.domains,allowed_domains:p.allowed_domains,use_time_schedule:p.use_time_schedule},true,'resolution=merge-duplicates,return=representation');if(!Array.isArray(saved)||saved.length!==1||saved[0].device_id!==id)throw Error('인터넷 정책 버전 갱신 실패');return true;}
  async savePolicy(id,policy){if(!validId(id))throw Error('기기 식별자 오류');const p=validatePolicy(policy);const rows=await this.request('/rest/v1/sw_family_policies?on_conflict=device_id','POST',{device_id:id,...p},true,'resolution=merge-duplicates,return=representation');if(!Array.isArray(rows)||rows.length!==1||rows[0].device_id!==id||JSON.stringify(validatePolicy(rows[0]))!==JSON.stringify(p))throw Error('서버 저장 확인 실패');return p;}
  async remove(id){if(!validId(id))throw Error('기기 식별자가 올바르지 않습니다.');await this.request('/rest/v1/sw_family_devices?id=eq.'+id,'DELETE');const remaining=await this.devices();if(remaining.some(d=>d.id===id))throw Error('서버에서 연결이 해제되지 않았습니다.');return remaining;}
}
