from browser import *
bonus=100000000000000
for w,h in [(320,680),(390,844),(1280,720)]:
 t=new(w,h);t.set_default_timeout(12000)
 def read():return t.evaluate("JSON.parse(localStorage['escape-city.save.1'])")
 def reload():
  t.reload();t.wait_for_function("window.cityReady")
 assert read()['money']==bonus and read()['creditGrant2419']
 t.wait_for_timeout(250)
 wallet=t.locator('#home .wallet').bounding_box()
 assert wallet['x']+wallet['width']<=t.locator('#home .tools').bounding_box()['x'],(w,wallet)
 if w==390:
  click(t,'garage');click(t,'model-1');price=t.evaluate('Chase.cars[1].cost');click(t,'choose')
  reload();assert read()['money']==bonus-price and 1 in read()['owned']
  print('Purchase persisted',price)
 t.evaluate("localStorage.setItem('escape-city.save.1',JSON.stringify({money:71,settings:{fuel:true},owned:[0,2],car:2,fineDue:25,cleared:2,world:{career:{rides:4}}}))")
 reload();reload();s=read()
 assert s['money']==bonus+71 and s['owned']==[0,2] and s['car']==2 and s['fineDue']==25 and s['settings']['fuel'] and s['world']['career']['rides']==4
 print('PASS',w,s['money']);t.close()
b.close()
