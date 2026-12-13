'''Optional Chromium UI smoke test with synthetic data only; no real Supabase or user data.'''
import datetime,json,mimetypes,sys
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'web'
ids=['8c23db81-377b-4af0-9e69-1234567890ab','8c23db81-377b-4af0-9e69-1234567890ac']
now=datetime.datetime.now(datetime.timezone.utc);iso=now.isoformat();day=now.date().isoformat()
records=[dict(id=i,label='시험기기 '+str(n+1),created_at=iso) for n,i in enumerate(ids)]
def reply(route):
 u=urlparse(route.request.url); p=u.path
 headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,DELETE,OPTIONS','access-control-allow-headers':'*'}
 if u.hostname=='sw-family.test':
  f=root/(p.lstrip('/') or 'index.html')
  if not f.is_file():route.fulfill(status=404,body='');return
  route.fulfill(status=200,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream',body=f.read_bytes());return
 if u.hostname and u.hostname.endswith('.supabase.co'):
  if route.request.method=='OPTIONS':route.fulfill(status=204,headers=headers,body='');return
  if p=='/auth/v1/token':value={'access_token':'synthetic-token','refresh_token':'synthetic-refresh','expires_in':3600,'user':{'is_anonymous':False}}
  elif p=='/auth/v1/logout':value=None
  elif p=='/rest/v1/sw_family_devices':value=[] if 'limit=0' in u.query else records
  elif p=='/rest/v1/sw_family_app_reports':
   value=[] if ids[1] in u.query else [{'updated_at':iso,'report':dict(schema=1,captured_at=iso,day=day,zone='UTC',baseline=False,usage_available=True,apps=[dict(package='test.one',label='시험 앱',system=False,minutes=35)],added=[],removed=[])}]
  elif p=='/rest/v1/sw_family_policies':value=[]
  elif p=='/rest/v1/sw_family_internet_rules':
   value=[dict(device_id=ids[0],mode='block_list',domains='bad.example',allowed_domains='school.example',use_time_schedule=True,revision=2,updated_at=iso)]
   if route.request.method=='POST':
    body=json.loads(route.request.post_data or '{}');value=[dict(**body,revision=3,updated_at=iso)]
  elif p=='/rest/v1/sw_family_internet_status':value=[dict(device_id=ids[0],mode='block_list',applied_revision=2,service_state='차단 목록 DNS 필터 적용',last_error=None,last_heartbeat=iso,updated_at=iso)]
  elif p=='/rest/v1/sw_family_internet_events':value=[dict(id=1,device_id=ids[0],domain='naver.com',app_label='카카오톡',decision='allowed',created_at=iso)]
  elif p=='/rest/v1/rpc/sw_family_create_code':value=ids[0]
  else:route.fulfill(status=404,headers=headers,body='{}');return
  route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps(value));return
 route.abort()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=sys.argv[1] if len(sys.argv)>1 else '/usr/bin/chromium',args=['--no-sandbox'])
 for width in [390,1280]:
  page=b.new_page(viewport={'width':width,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/*',reply)
  page.goto('https://sw-family.test/',wait_until='load',timeout=12000);page.locator('#email').fill('test@example.com');page.locator('#password').fill('test-password');page.locator('#login').click();page.wait_for_function("document.querySelector('#home-total').textContent.includes('35분')");assert page.locator('#home-rows').inner_text().find('시험 앱')>=0
  page.locator('#device-details').evaluate('(e)=>e.open=true');assert '미연동' in page.locator('#device-details').inner_text();assert '앱 1개' in page.locator('#report-receipt').inner_text();assert '배터리 미수신' in page.locator('#report-receipt').inner_text()
  page.locator('[data-tab=apps]').click();assert page.locator('#app-rows').is_visible();assert '시험 앱' in page.locator('#app-rows').inner_text()
  page.locator('[data-tab=internet]').click();page.wait_for_selector('#internet-events .internet-event');assert 'naver.com' in page.locator('#internet-events').inner_text();assert page.locator('#internet-use-time-schedule').is_checked();page.locator('#internet-events button').click();page.wait_for_function("document.querySelector('#internet-status').textContent.includes('서버 저장 확인')")
  page.locator('[data-tab=settings]').click();page.locator('#open-schedule').click();page.wait_for_function("document.querySelector('#schedule-status').textContent.includes('저장된 설정이 없습니다')");page.locator('#schedule-close').click()
  page.locator('#device-select').select_option(ids[1]);page.wait_for_function("document.querySelector('#report-meta').textContent.includes('전송된 보고서가 없습니다')");page.locator('[data-tab=home]').click();assert page.locator('#home-total').inner_text()=='보고서 없음'
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.locator('[data-tab=settings]').click();page.locator('#logout').click();page.wait_for_selector('#account',state='visible');assert not errors,errors;page.close();print(f'{width}px: login, report, tabs, switch device, policy, logout passed (mock)')
 b.close()
