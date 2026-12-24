from browser import *
t=b.new_page(viewport={'width':1280,'height':720})
t.set_default_timeout(10000)
t.on('pageerror',lambda e:print('ERROR',e))
t.route('**/adsbygoogle.js*',lambda r:r.fulfill(content_type='application/javascript',body="""const q=window.adsbygoogle;window.adsbygoogle={push(a){if(a.onReady)a.onReady();else{a.beforeReward(()=>a.beforeAd());window.testAd=a}}};q.forEach(o=>window.adsbygoogle.push(o))"""))
t.route('**/index.html',lambda r:r.fulfill(content_type='text/html',body=open('web/index.html').read().replace('<head>','<head><meta name="h5-publisher" content="ca-pub-0000000000000000">')))
t.goto(f'http://127.0.0.1:{server.server_port}/index.html')
def balance():
 return t.evaluate("JSON.parse(localStorage['escape-city.save.1']||'{}').money||0")
def ready():
 t.wait_for_function('window.cityReady && !document.querySelector(".earn").disabled')
ready()
for end in ["testAd.adDismissed();testAd.adBreakDone({breakStatus:'dismissed'})","testAd.adBreakDone({breakStatus:'noAdPreloaded'})"]:
 click(t,'earn');t.evaluate(end);assert balance()-100000000000000==0
 t.reload();ready()
print('PASS skip and no fill')
for i in range(5):
 if i==4:click(t,'roam')
 click(t,'earn')
 t.evaluate("testAd.adViewed();testAd.adBreakDone({breakStatus:'viewed'});testAd.adBreakDone({breakStatus:'viewed'})")
 print('balance',balance())
 assert balance()-100000000000000==10*(i+1)
assert t.locator('#cabDock .earn').is_disabled()
assert not t.locator('#race').evaluate('e=>e.inert')
t.reload();t.wait_for_function('window.cityReady')
assert t.locator('#home .earn').is_disabled() and balance()-100000000000000==50
print('PASS daily cap, reload, resume')
b.close()
