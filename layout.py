from browser import *
for w,h in [(740,360),(1280,720),(360,740)]:
 t=new(w,h);click(t,'roam');t.wait_for_timeout(500)
 print(w,t.locator('#cab').bounding_box())
 click(t,'cab');click(t,'cab-toggle');click(t,'cab-reject');click(t,'cab-accept')
 print(t.locator('#gps').inner_text());t.close()
b.close()
