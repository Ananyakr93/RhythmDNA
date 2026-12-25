import os,time,json,tempfile,subprocess,socket,struct,base64,secrets,pathlib,urllib.request,http.client
P=pathlib.Path(__file__).resolve().parents[1]
url=os.environ.get('RHYTHMDNA_URL','http://127.0.0.1:8766/')
profile=pathlib.Path(tempfile.mkdtemp(prefix='rhythm-audit-'))
downloads=profile/'download';downloads.mkdir()
browser=subprocess.Popen([os.environ.get('CHROMIUM',r'C:\Program Files\Google\Chrome\Application\chrome.exe'),'--headless=new','--no-first-run','--disable-background-networking','--disable-sync','--remote-debugging-port=0','--user-data-dir='+str(profile),'--window-size=1450,1000','about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def wait(fn,sec=15):
 end=time.monotonic()+sec
 while time.monotonic()<end:
  try:
   v=fn()
   if v:return v
  except (OSError,ValueError):pass
  time.sleep(.08)
 raise AssertionError('timed out')
def local_json(port,path):
 c=http.client.HTTPConnection('127.0.0.1',port,timeout=2,source_address=('127.0.0.1',33000+secrets.randbelow(15000)))
 try:
  c.request('GET',path)
  return json.loads(c.getresponse().read())
 finally:c.close()
def recv(n):
 b=b''
 while len(b)<n:
  x=s.recv(n-len(b))
  if not x:raise EOFError()
  b+=x
 return b
def frame(payload):
 b=payload.encode();n=len(b);mask=secrets.token_bytes(4)
 h=bytes([129,128|n]) if n<126 else bytes([129,254])+struct.pack('!H',n) if n<65536 else bytes([129,255])+struct.pack('!Q',n)
 s.sendall(h+mask+bytes(v^mask[i%4] for i,v in enumerate(b)))
def msg():
 while True:
  a,b=recv(2);n=b&127
  if n==126:n=struct.unpack('!H',recv(2))[0]
  elif n==127:n=struct.unpack('!Q',recv(8))[0]
  mask=recv(4) if b&128 else None
  raw=recv(n)
  if mask:raw=bytes(v^mask[i%4] for i,v in enumerate(raw))
  if a&15==1:return json.loads(raw)
  if a&15==8:raise EOFError()
seq=0;events=[]
def cmd(method,**params):
 global seq
 seq+=1;i=seq;frame(json.dumps({'id':i,'method':method,'params':params}))
 while True:
  m=msg()
  if m.get('id')==i:
   if 'error' in m:raise RuntimeError(m)
   return m.get('result',{})
  events.append(m)
def ev(x):
 r=cmd('Runtime.evaluate',expression=x,returnByValue=True,awaitPromise=True)
 if 'exceptionDetails' in r:raise RuntimeError(r)
 return r['result'].get('value')
def visible(sel):return ev("!!document.querySelector("+json.dumps(sel)+")?.getClientRects().length")
def click(sel,touch=False):
 x,y=ev("(()=>{let e=document.querySelector("+json.dumps(sel)+");e.scrollIntoView({block:'center'});let r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
 if touch:
  cmd('Input.dispatchTouchEvent',type='touchStart',touchPoints=[{'x':x,'y':y}])
  cmd('Input.dispatchTouchEvent',type='touchEnd',touchPoints=[])
 else:
  cmd('Input.dispatchMouseEvent',type='mousePressed',x=x,y=y,button='left',clickCount=1)
  cmd('Input.dispatchMouseEvent',type='mouseReleased',x=x,y=y,button='left',clickCount=1)
def setting(id,v):
 ev("(()=>{let e=document.getElementById("+json.dumps(id)+");e.value="+json.dumps(v)+";e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()")
def shot(name):
 (P/'evidence'/name).write_bytes(base64.b64decode(cmd('Page.captureScreenshot',format='png')['data']))
def dl(sel,touch=False):
 before=set(downloads.glob('*.json'));click(sel,touch)
 f=wait(lambda:next(iter(set(downloads.glob('*.json'))-before),None));return json.loads(f.read_text())
def goto():
 for _ in range(4):
  cmd('Page.navigate',url=url)
  try:wait(lambda:ev("document.readyState==='complete'&&!!document.querySelector('#start')"),8);return
  except AssertionError:pass
 raise AssertionError('Could not open local app after bounded navigation retries')
try:
 port=int(wait(lambda:(profile/'DevToolsActivePort').read_text().splitlines()[0]))
 print('CDP port',port,flush=True);targets=wait(lambda:local_json(port,'/json/list'),30)
 ws=next(t['webSocketDebuggerUrl'] for t in targets if t['type']=='page')
 for _ in range(30):
  try:
   s=socket.create_connection(('127.0.0.1',port),timeout=2,source_address=('127.0.0.1',33000+secrets.randbelow(15000)));break
  except OSError:continue
 else:raise RuntimeError('CDP socket connection failed')
 s.settimeout(25)
 req=f'GET {ws.split(str(port),1)[1]} HTTP/1.1\r\nHost: localhost:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {base64.b64encode(secrets.token_bytes(16)).decode()}\r\nSec-WebSocket-Version: 13\r\n\r\n'
 s.sendall(req.encode());h=b''
 while not h.endswith(b'\r\n\r\n'):h+=recv(1)
 assert b'101' in h,h
 cmd('Runtime.enable');cmd('Page.enable');cmd('Network.enable');cmd('Page.setDownloadBehavior',behavior='allow',downloadPath=str(downloads))
 goto();assert visible('#practice');wait(lambda:ev("document.querySelector('#sessionStatus').textContent.includes('64 targets')"));print('NOTICE',ev("document.querySelector('#notice').textContent"),flush=True);wait(lambda:ev('!!navigator.serviceWorker.controller'),35);print('SW active',flush=True)
 assert ev("document.querySelector('h1').textContent.includes('Find your timing')")
 shot('windows-practice.png')
 setting('bpm','180');setting('bars','4');setting('subdivision','2');click('#start')
 begin=time.monotonic()+4/3+.12
 for i in range(32):
  due=begin+i/6
  while time.monotonic()<due:time.sleep(.002)
  cmd('Input.dispatchKeyEvent',type='keyDown',key=' ',code='Space',windowsVirtualKeyCode=32)
  cmd('Input.dispatchKeyEvent',type='keyUp',key=' ',code='Space',windowsVirtualKeyCode=32)
 wait(lambda:visible('#report'),10);data=dl('#exportReport')
 n=len(data['observations']);matches=len(data['alignment']['matched'])
 assert n>=29 and matches>=25,(n,matches)
 shot('windows-report.png');click('#loadDrill');assert 'Drill' in ev("document.querySelector('#purposeTag').textContent")
 click('[data-view="history"]');wait(lambda:ev("document.querySelectorAll('.history-row').length===1"))
 cmd('Page.reload');wait(lambda:visible('#practice'));click('[data-view="history"]')
 wait(lambda:ev("document.querySelectorAll('.history-row').length===1"));click('.history-row button');wait(lambda:visible('#report'))
 click('#loadTransfer');assert ev("document.querySelector('#purposeTag').textContent")== 'Unseen transfer'
 setting('mode','mic');click('#start');assert 'Enable microphone' in ev("document.querySelector('#notice').textContent")
 setting('mode','midi');click('#start');assert 'Enable MIDI' in ev("document.querySelector('#notice').textContent")
 setting('mode','tap')
 cmd('Network.emulateNetworkConditions',offline=True,latency=0,downloadThroughput=0,uploadThroughput=0);cmd('Page.reload');wait(lambda:visible('#practice'))
 assert ev("!!navigator.serviceWorker.controller")
 cmd('Network.emulateNetworkConditions',offline=False,latency=0,downloadThroughput=-1,uploadThroughput=-1)
 cmd('Emulation.setDeviceMetricsOverride',width=390,height=844,deviceScaleFactor=1,mobile=True)
 cmd('Emulation.setTouchEmulationEnabled',enabled=True,maxTouchPoints=1)
 setting('bpm','180');setting('bars','2');setting('subdivision','1');click('#newBaseline',True);click('#start',True)
 time.sleep(1.65);click('#tapPad',True);time.sleep(.5);click('#finish',True);wait(lambda:visible('#report'))
 d=dl('#exportReport',True);assert d['partial'] and d['observations']
 assert ev('document.documentElement.scrollWidth<=innerWidth')
 shot('windows-mobile.png')
 click('[data-view="history"]',True);wait(lambda:ev("document.querySelectorAll('.history-row').length===2"))
 a=dl('#exportAll',True);assert len(a['sessions'])==2
 errors=[m for m in events if m.get('method')=='Runtime.exceptionThrown'];assert not errors,errors
 print(json.dumps({'keyboard_observations':n,'matched':matches,'mobile_touch_events':len(d['observations']),'history_export':len(a['sessions']),'service_worker_offline_reloaded':True,'runtime_errors':len(errors)},indent=2))
finally:
 browser.terminate()
 browser.wait(timeout=10)

