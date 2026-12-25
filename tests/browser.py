import os,time,json,tempfile,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).parents[1]
out=ROOT/'evidence'
url='http://127.0.0.1:8766'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or (('/tmp/rhythmdna-chromium') if Path('/tmp/rhythmdna-chromium').exists() else None),args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=browser.new_context(viewport={'width':1450,'height':1000},accept_downloads=True);page=ctx.new_page()
 errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
 page.goto(url);expect(page.get_by_text('Find your timing.')).to_be_visible()
 page.screenshot(path=str(out/'01_practice.png'),full_page=True)
 page.locator('#bpm').fill('180');page.locator('#bars').select_option('4');page.locator('#subdivision').select_option('2')
 page.locator('#start').click()
 # Browser's actual space key event timestamps are captured; no JS injection into app.
 start=time.monotonic()+4*60/180+.12
 for i in range(32):
  due=start+i*60/180/2-(.035 if i%2 else 0)
  while time.monotonic()<due:time.sleep(min(.003,due-time.monotonic()))
  page.keyboard.press('Space')
 expect(page.locator('#results')).to_be_visible(timeout=7000)
 expect(page.locator('#report')).to_be_visible()
 # The report must contain actual capture events, no synthetic metrics.
 with page.expect_download() as dl:page.locator('#exportReport').click()
 f=dl.value.path();data=json.loads(Path(f).read_text())
 assert len(data['observations'])>=28,data['observations']
 assert data['alignment'] and len(data['alignment']['matched'])>=25,data
 assert 'sub:1' in data['fingerprint']['estimates'],data['fingerprint']
 (out/'browser_session.json').write_text(json.dumps(data,indent=2))
 print('desktop actual automated keyboard capture:',len(data['observations']),'matches:',len(data['alignment']['matched']),'median abs ms:',data['fingerprint']['medianAbsoluteMs'],'subdivision bias:',data['fingerprint']['estimates']['sub:1'])
 page.screenshot(path=str(out/'02_actual_report.png'),full_page=True)
 page.locator('#loadDrill').click();expect(page.locator('#practice')).to_be_visible();assert 'Drill' in page.locator('#purposeTag').inner_text()
 page.locator('button[data-view="history"]').click();expect(page.locator('#historyList .history-row')).to_have_count(1)
 page.reload();page.locator('button[data-view="history"]').click();expect(page.locator('#historyList .history-row')).to_have_count(1)
 page.locator('#historyList button').click();expect(page.locator('#results')).to_be_visible()
 with page.expect_download() as dl:page.locator('#exportReport').click()
 assert json.loads(Path(dl.value.path()).read_text())['id']==data['id']
 # Transfer plumbing: distinct pattern, same tempo, capture real event and partial save.
 page.locator('#loadTransfer').click();expect(page.locator('#purposeTag')).to_have_text('Unseen transfer')
 expect(page.locator('#variant')).to_have_value('skip-first')
 # Test mic permission path without pretending physical capture was verified.
 page.locator('#mode').select_option('mic');expect(page.locator('#micOptions')).to_be_visible()
 page.locator('#start').click();expect(page.locator('#notice')).to_contain_text('Enable microphone')
 page.locator('#mode').select_option('midi');page.locator('#start').click();expect(page.locator('#notice')).to_contain_text('Enable MIDI')
 # Offline app-shell load via service worker.
 page.locator('button[data-view="practice"]').click();page.evaluate('navigator.serviceWorker.ready')
 page.wait_for_function('!!navigator.serviceWorker.controller',timeout=7000)
 assert page.evaluate('''async()=>{const c=new AudioContext();await c.audioWorklet.addModule('./src/worklet.mjs');const node=new AudioWorkletNode(c,'rhythm-onsets');node.disconnect();await c.close();return true}''')
 ctx.set_offline(True);page.reload(wait_until='domcontentloaded');expect(page.locator('#practice')).to_be_visible();ctx.set_offline(False)
 # Mobile actual touch event capture.
 mob=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1,accept_downloads=True);m=mob.new_page();m.on('pageerror',lambda e:errors.append(str(e)))
 m.goto(url);m.locator('#bpm').fill('180');m.locator('#bars').select_option('2');m.locator('#subdivision').select_option('1')
 m.locator('#start').tap();m.wait_for_timeout(1550);m.locator('#tapPad').tap();m.wait_for_timeout(400);m.locator('#finish').tap()
 expect(m.locator('#report')).to_be_visible();m.screenshot(path=str(out/'03_mobile.png'),full_page=True)
 with m.expect_download() as dl:m.locator('#exportReport').tap()
 md=json.loads(Path(dl.value.path()).read_text());assert md['partial'] and md['observations'],md
 assert m.evaluate('document.documentElement.scrollWidth<=innerWidth'),m.evaluate('[document.documentElement.scrollWidth,innerWidth]')
 # Explicit delete confirmation.
 m.locator('button[data-view="history"]').tap();m.on('dialog',lambda d:d.accept());m.locator('#clearHistory').tap();expect(m.locator('#historyStatus')).to_contain_text('No sessions')
 assert not errors,errors
 assert all(x.startswith(url) for x in requests),requests
 print('PASS desktop keyboard, settings, drill/transfer load, IndexedDB reload, export, unsupported-input guard, service worker offline reload, mobile touch/partial, deletion and width; no page errors or external requests')
 browser.close()
