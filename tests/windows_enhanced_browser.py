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
 goto();wait(lambda:ev("document.querySelectorAll('#rdDrillList .rd-item').length===4"),20)
 click('[data-view="coach"]');setting('rdInstrument','Voice');setting('rdLevel','Intermediate');setting('rdGoal','recovery');click('#rdSaveProfile')
 wait(lambda:ev("document.querySelector('#rdProfileStatus').textContent.includes('saved')"))
 setting('rdDrillInstrument','All');assert ev("document.querySelectorAll('#rdDrillList .rd-item').length")==20
 setting('rdDrillInstrument','Voice');assert ev("document.querySelectorAll('#rdDrillList .rd-item').length")==4
 shot('enhanced-coach.png')
 click('#rdAssessment');assert ev("[+document.querySelector('#bpm').value,+document.querySelector('#bars').value,+document.querySelector('#subdivision').value]")==[48,12,1]
 click('#start');print('Assessment loaded and started (60 seconds)',flush=True)
 begin=time.monotonic()+5+.12
 for i in range(48):
  due=begin+i*1.25
  while time.monotonic()<due:time.sleep(.005)
  cmd('Input.dispatchKeyEvent',type='keyDown',key=' ',code='Space',windowsVirtualKeyCode=32)
  cmd('Input.dispatchKeyEvent',type='keyUp',key=' ',code='Space',windowsVirtualKeyCode=32)
 wait(lambda:visible('#report'),10);assessment=dl('#exportReport')
 assert assessment['musician']['assessment'] and len(assessment['observations'])>=45 and len(assessment['alignment']['matched'])>=45
 click('[data-view="coach"]');wait(lambda:ev("document.querySelector('#rdPlanReason').textContent.includes('most recent complete scored')"));print('Assessment matched',len(assessment['alignment']['matched']),flush=True)
 click('[data-view="setup"]');setting('rdTheme','dark');setting('rdCue','reduced');setting('rdDetail','advanced');click('#rdSaveSetup')
 wait(lambda:ev("document.documentElement.classList.contains('rd-dark')"));assert ev("document.documentElement.classList.contains('rd-cue-reduced')")
 setting('rdWizardMode','mic');click('#rdWizardGo');assert 'privacy' in ev("document.querySelector('#rdWizardStatus').textContent")
 setting('rdWizardMode','tap');click('#rdWizardGo');assert visible('#practice')
 setting('bpm','180');setting('bars','2');setting('subdivision','1')
 click('[data-view="coach"]');setting('rdExerciseName','Test pulse A');setting('rdExerciseGroup','Test group');click('#rdSaveExercise')
 wait(lambda:ev("document.querySelectorAll('#rdExerciseList .rd-item').length===1"))
 setting('rdExerciseFilter','Test group');assert ev("document.querySelectorAll('#rdExerciseList .rd-item').length===1")
 click('#rdExerciseList .rd-item button');assert visible('#practice')
 setting('rdCountIn','2');click('[data-view="coach"]');setting('rdExerciseName','Updated pulse A');click('#rdUpdateExercise');wait(lambda:ev("document.querySelector('#rdExerciseList').textContent.includes('Updated pulse A')"))
 click('#rdExerciseList .rd-item button:nth-child(2)');click('[data-view="rehearsal"]')
 wait(lambda:ev("document.querySelectorAll('#rdSetList .rd-item').length===1"))
 setting('rdSetTitle','Second section');click('#rdSetAdd');wait(lambda:ev("document.querySelectorAll('#rdSetList .rd-item').length===2"))
 setting('rdSetMode','mock');time.sleep(.2);click('#rdSetStart');assert visible('#practice')
 click('#rdGlance');assert ev("document.documentElement.classList.contains('rd-glance')")
 click('#start');assert ev("document.documentElement.classList.contains('rd-mock')")
 assert ev("getComputedStyle(document.querySelector('.capture-info')).visibility")== 'hidden'
 begin=time.monotonic()+8/3+.12
 for i in range(8):
  due=begin+i/3
  while time.monotonic()<due:time.sleep(.002)
  cmd('Input.dispatchKeyEvent',type='keyDown',key=' ',code='Space',windowsVirtualKeyCode=32)
  cmd('Input.dispatchKeyEvent',type='keyUp',key=' ',code='Space',windowsVirtualKeyCode=32)
 wait(lambda:visible('#report'),8);mock=dl('#exportReport');assert mock['musician']['performance']=='mock' and mock['musician']['countInBars']==2
 assert len(mock['alignment']['matched'])>=6
 assert visible('#rdNextSet');shot('enhanced-mock-report.png');click('#rdNextSet');assert 'Second section' in ev("document.querySelector('#rdPracticeLabel').textContent")
 click('#rdGlance');assert not ev("document.documentElement.classList.contains('rd-glance')")
 # Same saved exercise, same exact input/settings: actual second complete capture.
 click('[data-view="coach"]');click('#rdExerciseList .rd-item button');setting('rdPerformance','practice');setting('rdCountIn','1')
 click('#start');begin=time.monotonic()+4/3+.12
 for i in range(8):
  due=begin+i/3
  while time.monotonic()<due:time.sleep(.002)
  cmd('Input.dispatchKeyEvent',type='keyDown',key=' ',code='Space',windowsVirtualKeyCode=32);cmd('Input.dispatchKeyEvent',type='keyUp',key=' ',code='Space',windowsVirtualKeyCode=32)
 wait(lambda:visible('#report'),8);assert '2 compatible complete sessions' in ev("document.querySelector('#rdTrend').textContent")
 click('#rdToggleAnalytics');wait(lambda:ev("document.documentElement.classList.contains('rd-advanced-hidden')"))
 cmd('Page.reload');wait(lambda:visible('#practice'));wait(lambda:ev("document.documentElement.classList.contains('rd-dark')"))
 click('[data-view="coach"]');wait(lambda:ev("document.querySelector('#rdExerciseList').textContent.includes('Updated pulse A')"));assert ev("document.querySelector('#rdInstrument').value")=='Voice'
 click('[data-view="studio"]');click('#rdRecord');wait(lambda:visible('#rdToast'));assert 'consent' in ev("document.querySelector('#rdToast').textContent")
 print('Profile, 60-second assessment, plan, custom library, mock, transfer/history/preferences passed.',flush=True)
 # Non-musical numerical transient fixtures for decode only. Never played audibly.
 import wave,array,random
 def fixture(path,lag):
  rate=16000;n=rate*12;x=array.array('h',[0])*n;r=random.Random(11)
  for i in range(22):
   start=int((.4+i*.5+lag)*rate)
   for k in range(200):
    x[start+k]=int(r.uniform(-1,1)*19000*(1-k/200))
  with wave.open(str(path),'wb') as f:f.setparams((1,2,rate,n,'NONE','not compressed'));f.writeframes(x.tobytes())
 fa=profile/'numeric-transients-A.wav';fb=profile/'numeric-transients-B.wav';fixture(fa,0);fixture(fb,.03)
 cmd('DOM.enable')
 def upload(f):
  root=cmd('DOM.getDocument')['root']['nodeId'];node=cmd('DOM.querySelector',nodeId=root,selector='#rdAudioFile')['nodeId'];cmd('DOM.setFileInputFiles',nodeId=node,files=[str(f)])
  wait(lambda:ev("!document.querySelector('#rdAnalyze').disabled&&document.querySelector('#rdAudioStatus').textContent.includes('Opened locally')"))
 upload(fa);setting('rdAudioName','Numerical A');setting('rdTargetBpm','120');setting('rdPhase','.4');click('#rdReferenceConfirmed')
 wait(lambda:ev("Number.isFinite(document.querySelector('#rdAudioPlayer').duration)"))
 ev("document.querySelector('#rdAudioPlayer').currentTime=1;document.querySelector('#rdAudioPlayer').muted=true")
 setting('rdAnnotation','Synthetic section');click('#rdAddAnnotation');wait(lambda:ev("document.querySelector('#rdAnnotations').textContent.includes('Synthetic section')"))
 setting('rdLoopStart','1');setting('rdLoopEnd','1.6');click('#rdLoop');time.sleep(.9);assert ev("document.querySelector('#rdAudioPlayer').currentTime")<1.7;click('#rdLoop')
 click('#rdAnalyze');wait(lambda:ev("document.querySelector('#rdAudioStatus').textContent.includes('Analysis complete')"),30)
 report=dl('#rdStudioReportExport');assert len(report['detection']['onsets'])>=19 and report['report']['reference']['provided']
 click('#rdAudioSave');wait(lambda:ev("document.querySelectorAll('#rdSavedAudio option').length===2"))
 shot('enhanced-audio-studio.png')
 upload(fb);setting('rdAudioName','Numerical B');click('#rdAnalyze');wait(lambda:ev("document.querySelector('#rdAudioStatus').textContent.includes('Analysis complete')"),30);click('#rdAudioSave');wait(lambda:ev("document.querySelectorAll('#rdSavedAudio option').length===3"))
 ids=ev("Array.from(document.querySelector('#rdSavedAudio').options).filter(x=>x.value).map(x=>[x.textContent,x.value])");ids=dict(ids)
 setting('rdCompareA',ids['Numerical A']);setting('rdCompareB',ids['Numerical B']);click('#rdCompare');wait(lambda:ev("document.querySelector('#rdCompareResult').textContent.includes('Earlier / later')"),30)
 assert ev("document.querySelector('#rdCompareResult').textContent.includes('Numerical A / Numerical B')")
 for i in range(2):click('#rdEnsembleList .rd-track:nth-child('+str(i+1)+') input[type=checkbox]')
 setting('rdEnsembleReference',ids['Numerical A']);click('#rdEnsemble');wait(lambda:ev("document.querySelector('#rdEnsembleResult').textContent.includes('Reference: Numerical A')"),30)
 shot('enhanced-ensemble.png');print('Studio import/section/annotation/analysis/export, two attempts and separate-track ensemble passed.',flush=True)
 click('[data-view="setup"]');meta=dl('#rdExportStudio');assert len([i for i in meta['items'] if i['id'].startswith('audio-')])==2 and all('blob' not in i for i in meta['items'])
 # Mobile layout with touch viewport.
 cmd('Emulation.setDeviceMetricsOverride',width=390,height=844,deviceScaleFactor=1,mobile=True);cmd('Emulation.setTouchEmulationEnabled',enabled=True,maxTouchPoints=1)
 click('[data-view="coach"]',True);assert visible('#coach') and ev('document.documentElement.scrollWidth<=innerWidth');shot('enhanced-mobile-coach.png')
 click('[data-view="studio"]',True);assert visible('#studio') and ev('document.documentElement.scrollWidth<=innerWidth')
 click('[data-view="setup"]',True)
 # Isolated browser only: confirm local studio-data wipe, preserve timing journal.
 ev("setTimeout(()=>document.querySelector('#rdDeleteStudio').click(),0)");time.sleep(.15);cmd('Page.handleJavaScriptDialog',accept=True)
 wait(lambda:ev("document.querySelector('#rdPrivacyStatus').textContent.includes('All studio data deleted')"))
 click('[data-view="history"]',True);wait(lambda:ev("document.querySelectorAll('.history-row').length===3"))
 errors=[m for m in events if m.get('method')=='Runtime.exceptionThrown'];assert not errors,errors
 print(json.dumps({'assessment_observations':len(assessment['observations']),'assessment_matched':len(assessment['alignment']['matched']),'mock_matched':len(mock['alignment']['matched']),'audio_onsets':len(report['detection']['onsets']),'audio_estimate_bpm':report['report']['tempo']['bpm'],'studio_attempts':2,'mobile_no_overflow':True,'privacy_wipe_preserved_journal':True,'runtime_errors':len(errors)},indent=2))
finally:
 browser.terminate()
 browser.wait(timeout=10)


