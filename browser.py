import threading,http.server,functools
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(http.server.SimpleHTTPRequestHandler,directory="web"))
threading.Thread(target=server.serve_forever,daemon=True).start()
from playwright.sync_api import sync_playwright
import sys
p=sync_playwright().start()
b=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM'),args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
def new(w,h):
 t=b.new_page(viewport={'width':w,'height':h},has_touch=w<1000)
 t.set_default_timeout(5500)
 t.on('pageerror',lambda e:print('ERROR',e,e.stack[:230]))
 t.goto(f'http://127.0.0.1:{server.server_port}/');t.wait_for_function('window.cityReady')
 return t
def click(t,cmd):
 el=t.locator('[data-go="'+cmd+'"]:visible').first
 el.tap() if t.viewport_size['width']<1000 else el.click()
if __name__=='__main__':
 t=new(390,844);t.screenshot(path='menu.jpg');click(t,'roam');t.wait_for_timeout(700)
 print(t.locator('#cab').bounding_box());t.screenshot(path='initial.jpg')
 click(t,'cab');click(t,'cab-toggle');print(t.locator('#panel').inner_text());t.screenshot(path='offer.jpg')
 click(t,'cab-accept');print(t.locator('#gps').inner_text());b.close()
