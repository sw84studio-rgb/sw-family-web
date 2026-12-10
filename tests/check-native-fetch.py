"""Optional Chromium check. Requires Python Playwright and installed Chromium.
No Supabase requests or real user data: reads only a synthetic data: response.
Run: python tests/check-native-fetch.py [chromium executable path]
"""
from pathlib import Path
from base64 import b64encode
from playwright.sync_api import sync_playwright
import sys
root=Path(__file__).resolve().parents[1]/'web'
def uri(source):
    return 'data:text/javascript;base64,'+b64encode(source.encode()).decode()
source=(root/'api.js').read_text().replace('./schedule.js',uri((root/'schedule.js').read_text()))
with sync_playwright() as p:
    options={'executable_path':sys.argv[1]} if len(sys.argv)>1 else {}
    browser=p.chromium.launch(**options)
    page=browser.new_page()
    result=page.evaluate('''async (uri)=>{
        const {FamilyApi}=await import(uri);
        const a=new FamilyApi({url:'https://test-project.supabase.co',key:'sb_publishable_TEST'});
        // Test-only URL override: exercise native fetch without external network.
        a.url='data:application/json,%7B%22name%22%3A%22GoTrue%22%2C%22version%22%3A%22test%22%7D';
        return await a.request('', 'GET',undefined,false);
    }''',uri(source))
    assert result=={'name':'GoTrue','version':'test'},result
    print('Native Chromium fetch: synthetic JSON response received')
    browser.close()
