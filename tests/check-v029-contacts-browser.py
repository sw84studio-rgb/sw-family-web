'''Offline Chromium DOM smoke test with synthetic fetch only. No network or real credentials.
The production CSP is not exercised: the harness imports local source via data URIs in about:blank.
'''
import base64, datetime, json, re, sys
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
now=datetime.datetime.now(datetime.timezone.utc); iso=now.isoformat();day=now.date().isoformat();expiry=(now+datetime.timedelta(minutes=9)).isoformat()
ids=['8c23db81-377b-4af0-9e69-1234567890ab','8c23db81-377b-4af0-9e69-1234567890ac'];req='8c23db81-377b-4af0-9e69-1234567890ad'
fixture=dict(ids=ids,req=req,now=iso,expiry=expiry,day=day)
setup='''f=>{const report={schema:1,captured_at:f.now,day:f.day,zone:'UTC',baseline:false,usage_available:true,apps:[{package:'test.one',label:'시험 앱',system:false,minutes:35}],added:[],removed:[]};const devices=f.ids.map((id,i)=>({id,label:'시험 기기 '+(i+1),created_at:f.now}));let pending={id:f.req,device_id:f.ids[0],app_package:'test.one',created_at:f.now,expires_at:f.expiry,state:'pending',approved_minutes:null,decided_at:null};let days=[{day:f.day,report,updated_at:f.now}];let contacts={};window.fetch=async(url,options)=>{const u=new URL(url),p=u.pathname;let data;
if(p==='/auth/v1/token')data={access_token:'synthetic-token',refresh_token:'synthetic-refresh',expires_in:3600,user:{is_anonymous:false}};
else if(p==='/auth/v1/logout')data=null;
else if(p==='/rest/v1/sw_family_devices')data=devices;
else if(p==='/rest/v1/sw_family_app_reports')data=u.search.includes(f.ids[1])?[]:[{report,updated_at:f.now}];
else if(p==='/rest/v1/sw_family_policies')data=[];
else if(p==='/rest/v1/sw_family_contacts'){if(options.method==='POST'){const v=JSON.parse(options.body);contacts[v.device_id]=v;data=[v];}else{const id=u.searchParams.get('device_id').slice(3);data=contacts[id]?[contacts[id]]:[];}}
else if(p==='/rest/v1/sw_family_time_requests')data=u.search.includes(f.ids[1])?[]:[pending];
else if(p==='/rest/v1/sw_family_usage_days')data=u.search.includes(f.ids[1])?[]:days;
else if(p==='/rest/v1/rpc/sw_family_get_pending_code')data={code:f.ids[0],label:'시험 기기',expires_at:f.expiry};
else if(p==='/rest/v1/rpc/sw_family_decide_time_request'){const v=JSON.parse(options.body);if(v.p_request_id!==f.req)throw Error('wrong request');pending={...pending,state:v.p_minutes===null?'denied':'approved',approved_minutes:v.p_minutes,decided_at:f.now};data=true;}
else if(p==='/rest/v1/rpc/sw_family_delete_usage_history'){days=[];data=true;}
else return new Response('{}',{status:404});return new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});};}'''
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=sys.argv[1] if len(sys.argv)>1 else '/usr/bin/chromium',args=['--no-sandbox'])
 for width in [390,1280]:
  page=b.new_page(viewport={'width':width,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.set_content(html);page.add_style_tag(content=(root/'style.css').read_text());page.evaluate(setup,fixture);page.evaluate('async uri=>{await import(uri)}',module('app.js'))
  page.locator('#email').fill('test@example.com');page.locator('#password').fill('test-password');page.locator('#login').click();page.wait_for_function("document.querySelector('#home-total').textContent.includes('35분')");page.wait_for_function("document.querySelector('#request-count').textContent==='(1)'")
  page.locator('#request-inbox').click();page.locator('#request-rows select').select_option('30');page.locator('#request-rows button').filter(has_text='승인').click();page.wait_for_function("document.querySelector('#request-rows').textContent.includes('승인 기록 · 30분')");assert '실제 적용 미지원' in page.locator('#request-rows').inner_text()
  page.locator('#history-details > summary').click();page.wait_for_function("document.querySelector('#history-rows').textContent.includes('35분')");page.locator('.history-day > summary').click();assert '시험 앱' in page.locator('.history-day').inner_text()
  page.locator('#delete-history').click();page.wait_for_function("document.querySelector('#history-status').textContent.includes('없습니다')")
  page.locator('[data-tab=settings]').click();page.locator('#open-contacts').click();page.wait_for_function("document.querySelector('#contacts-status').textContent.includes('조회 완료')");page.locator('#contact1').fill('010-1234-5678');page.locator('#contacts-form button').click();page.wait_for_function("document.querySelector('#contacts-status').textContent.includes('서버 저장 확인')");assert page.locator('#contact1').input_value()=='01012345678';page.locator('#contacts-close').click();assert page.locator('#contact1').input_value()=='';page.locator('#open-contacts').click();page.wait_for_function("document.querySelector('#contact1').value==='01012345678'");page.locator('#contacts-close').click();page.locator('#pair-details > summary').click();page.locator('#recover-code').click();page.wait_for_function("!document.querySelector('#codebox').hidden");assert page.locator('#code').inner_text()==ids[0]
  page.locator('#device-details').evaluate('(e)=>e.open=true');assert '앱 1개' in page.locator('#report-receipt').inner_text();page.locator('#device-select').select_option(ids[1]);page.wait_for_function("document.querySelector('#report-meta').textContent.includes('전송된 보고서가 없습니다')");page.locator('[data-tab=settings]').click();page.locator('#open-contacts').click();page.wait_for_function("document.querySelector('#contacts-status').textContent.includes('조회 완료')");assert page.locator('#contact1').input_value()=='';page.locator('[data-tab=home]').click();assert page.locator('#home-total').inner_text()=='보고서 없음';assert not page.locator('#request-rows').inner_text()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');page.locator('[data-tab=settings]').click();page.locator('#logout').click();page.wait_for_selector('#account',state='visible');assert not errors,errors;print(f'{width}px: login, request approval, history, delete, recover code, device switch, contact save/reload/isolation, logout (synthetic DOM/fetch) passed');page.close()
 b.close()
