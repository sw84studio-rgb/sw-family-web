'''Chromium CSP/sandbox integration using ONLY synthetic coordinates and a mocked SDK. No external requests.'''
import datetime, mimetypes, json
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'web'
origin='https://sw84studio-rgb.github.io';prefix=origin+'/sw-family-web/'
now=datetime.datetime.now(datetime.timezone.utc).isoformat();day=now[:10]
ids=['8c23db81-377b-4af0-9e69-1234567890ab','8c23db81-377b-4af0-9e69-1234567890ac']
fixture={'ids':ids,'now':now,'day':day}
setup='''f=>{if(window!==window.top)return;const report={schema:1,captured_at:f.now,day:f.day,zone:'UTC',baseline:false,usage_available:true,apps:[],added:[],removed:[],device_info:{manufacturer:'fixture',model:'fixture',android:'14',sdk:34,screen_interactive:true,location_shared:true,location_permission:true,background_location_permission:true,location:{lat:35,lng:127,accuracy_m:12,measured_at:f.now}}};const devices=f.ids.map((id,i)=>({id,label:'시험 기기 '+(i+1),created_at:f.now}));window.swTestReportMode='normal';window.swTestPoll=null;const originalInterval=window.setInterval.bind(window);window.setInterval=(fn,ms,...args)=>{if(ms===60000)window.swTestPoll=fn;return originalInterval(fn,ms,...args);};window.fetch=async(url)=>{const u=new URL(url);let data;switch(u.pathname){case '/auth/v1/token':data={access_token:'synthetic-token',refresh_token:'synthetic-refresh',expires_in:3600,user:{is_anonymous:false}};break;case '/auth/v1/logout':data=null;break;case '/rest/v1/sw_family_devices':data=devices;break;case '/rest/v1/sw_family_app_reports':if(window.swTestReportMode==='failure')return new Response('{}',{status:503});data=u.search.includes(f.ids[1])?[]:[{report:window.swTestReportMode==='revoked'?{...report,device_info:{...report.device_info,location_shared:false,location:undefined}}:report,updated_at:f.now}];break;default:data=[];}return new Response(JSON.stringify(data),{status:200});};}'''
stub='''(()=>{let isolated=false;try{void parent.document.body}catch{isolated=true}document.body.dataset.isolated=String(isolated);const fake={LatLng:class{constructor(lat,lng){this.lat=lat;this.lng=lng}},Map:class{constructor(id,o){document.body.dataset.coord=o.center.lat+','+o.center.lng;}setMapTypeId(t){document.body.dataset.type=t}setCenter(){}},Marker:class{},Circle:class{},MapTypeId:{NORMAL:'normal',SATELLITE:'satellite'}};window.naver={maps:fake};window.swFamilyInitMap();})();'''
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width in [390,1280]:
  page=b.new_page(viewport={'width':width,'height':844});requests=[];errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.add_init_script('('+setup+')('+json.dumps(fixture)+');')
  def route(r):
   url=r.request.url
   if url.startswith(prefix):
    name=url[len(prefix):].split('?')[0] or 'index.html';f=root/name
    if f.is_file() and f.resolve().is_relative_to(root.resolve()):return r.fulfill(status=200,content_type=mimetypes.guess_type(name)[0] or 'application/octet-stream',body=f.read_bytes())
   if url.startswith('https://oapi.map.naver.com/openapi/v3/maps.js?'):
    requests.append(url);return r.fulfill(status=200,content_type='application/javascript',body=stub)
   return r.abort()
  page.route('**/*',route);page.goto(prefix);page.locator('#email').fill('test@example.com');page.locator('#password').fill('test-password');page.locator('#login').click();page.wait_for_selector('#dashboard-nav',state='visible');page.locator('#device-details').evaluate('(e)=>e.open=true');page.wait_for_selector('#naver-map-open',state='visible');assert requests==[]
  page.locator('#naver-map-open').click();page.wait_for_function("document.querySelector('#naver-map-status').textContent.includes('초기화 완료')",timeout=10000);assert len(requests)==1 and 'ncpKeyId=hor01h38gh' in requests[0];frame=page.frame_locator('#naver-map-host iframe');assert frame.locator('body').get_attribute('data-isolated')=='true';assert frame.locator('body').get_attribute('data-coord')=='35,127';frame.locator('#satellite').click();assert frame.locator('body').get_attribute('data-type')=='satellite';page.evaluate("async()=>{window.swTestReportMode='failure';await window.swTestPoll()}");page.wait_for_function("document.querySelector('#device-location').textContent.includes('위치 숨김')");assert page.locator('#naver-map-host iframe').count()==0;assert '35.00000' not in page.locator('#device-location').inner_text();page.evaluate("async()=>{window.swTestReportMode='revoked';await window.swTestPoll()}");page.wait_for_function("document.querySelector('#device-location').textContent==='공유 꺼짐'");assert page.locator('#naver-map-open').is_hidden();page.locator('#device-select').select_option(ids[1]);page.wait_for_selector('#naver-map-open',state='hidden');assert page.locator('#naver-map-host iframe').count()==0;assert len(requests)==1;assert not errors,errors;print(f'{width}px: lazy load, real CSP, opaque frame, synthetic map marker, satellite control, failed-read/consent-revoked cleanup and device-switch passed');page.close()
 b.close()
