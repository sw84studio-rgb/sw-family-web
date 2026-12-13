'''Offline Chromium integration for automatic parent-session restore; synthetic data only.'''
import base64, datetime, json, re
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'web'
cache={}
def module(name):
    if name in cache:return cache[name]
    s=(root/name).read_text()
    s=re.sub(r"(?m)^import\s+(['\"])\./([^'\"]+)\1\s*;",lambda m:'import '+json.dumps(module(m[2]))+';',s)
    s=re.sub(r"(?<=from )(['\"])\./([^'\"]+)\1",lambda m:json.dumps(module(m[2])),s)
    cache[name]='data:text/javascript;base64,'+base64.b64encode(s.encode()).decode()
    return cache[name]
html=(root/'index.html').read_text()
html=re.sub(r'<meta[^>]*http-equiv="Content-Security-Policy"[^>]*>','',html)
html=re.sub(r'<script[^>]*>\s*</script>','',html)
html=re.sub(r'<link[^>]*>','',html)
html=re.sub(r'<img[^>]*>','',html)
now=datetime.datetime.now(datetime.timezone.utc).isoformat();day=now[:10]
id='8c23db81-377b-4af0-9e69-1234567890ab'
setup=f'''()=>{{
 const store=new Map([['sw-family-parent-session-v1:https://yvdvsgvautqoozixalyh.supabase.co',JSON.stringify({{refresh_token:'saved-refresh'}})]]);
 Object.defineProperty(window,'localStorage',{{configurable:true,value:{{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)}}}});
 window.__store=store;window.__calls=[];
 const report={{schema:1,captured_at:{json.dumps(now)},day:{json.dumps(day)},zone:'UTC',baseline:false,usage_available:true,apps:[],added:[],removed:[]}};
 window.fetch=async(url,options={{}})=>{{const u=new URL(url);window.__calls.push(u.pathname+u.search);let data=[];
  if(u.pathname==='/auth/v1/token'&&u.searchParams.get('grant_type')==='refresh_token')data={{access_token:'restored-access',refresh_token:'rotated-refresh',expires_in:3600,user:{{is_anonymous:false}}}};
  else if(u.pathname==='/rest/v1/sw_family_devices')data=[{{id:{json.dumps(id)},label:'온유폰',created_at:{json.dumps(now)}}}];
  else if(u.pathname==='/rest/v1/sw_family_app_reports')data=[{{report,updated_at:{json.dumps(now)}}}];
  else if(u.pathname==='/rest/v1/sw_family_time_requests'||u.pathname==='/rest/v1/sw_family_usage_days')data=[];
  else if(u.pathname==='/auth/v1/logout')data=null;
  return new Response(data===null?null:JSON.stringify(data),{{status:200,headers:{{'Content-Type':'application/json'}}}});
 }};
}}'''
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width in [390,1280]:
  page=b.new_page(viewport={'width':width,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.set_content(html);page.add_style_tag(content=(root/'style.css').read_text());page.evaluate(setup);page.evaluate('async uri=>{await import(uri)}',module('app.js'))
  page.wait_for_function("document.querySelector('#status').textContent.includes('자동 로그인 완료')")
  assert page.locator('#panel').is_visible() and page.locator('#account').is_hidden()
  assert page.evaluate("window.__calls.some(x=>x.includes('grant_type=refresh_token'))")
  stored=page.evaluate("JSON.parse(window.__store.get('sw-family-parent-session-v1:https://yvdvsgvautqoozixalyh.supabase.co')).refresh_token")
  assert stored=='rotated-refresh'
  page.locator('[data-tab=settings]').click();page.locator('#logout').click();page.wait_for_selector('#account',state='visible')
  assert page.evaluate("window.__store.get('sw-family-parent-session-v1:https://yvdvsgvautqoozixalyh.supabase.co')===undefined")
  assert not errors,errors
  print(f'{width}px: stored session restore, token rotation, automatic dashboard load and logout clear passed')
  page.close()
 b.close()
