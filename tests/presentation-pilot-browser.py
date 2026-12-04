"""Run from the repository root with Python Playwright and Google Chrome installed."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--artifacts', type=Path, default=Path('../动态组件试点验收'))
args = parser.parse_args()
args.artifacts.mkdir(parents=True, exist_ok=True)

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.js': 'text/javascript'}
    def log_message(self, *unused):
        pass

with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=Path.cwd())) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    root = f'http://127.0.0.1:{server.server_port}/tests/fixtures/presentation-pilot.html'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome')
        context = browser.new_context(viewport={'width':1440, 'height':900}, record_video_dir=str(args.artifacts))
        page = context.new_page()
        q = page.locator
        def add(params=''):
            page.goto(root+params)
            q('[data-id=pressure]').wait_for()
            q('#patch').click()
        add()
        q('[data-id=personal-caffeine][aria-pressed=true]').wait_for()
        q('#position').press('ArrowRight')
        q('#zoom').press('ArrowRight')
        transform=q('#nodes').get_attribute('style')
        page.wait_for_timeout(600)
        q('#open').click()
        q('#state').get_by_text('动画已就绪').wait_for()
        frame=page.frame_locator('#player iframe')
        frame.get_by_role('button',name='播放',exact=True).click()
        page.wait_for_timeout(900)
        frame.get_by_role('button',name='暂停',exact=True).click()
        frame.get_by_role('button',name='下一幕').click()
        q('#step').get_by_text('第 2 幕',exact=False).wait_for()
        page.screenshot(path=args.artifacts/'播放器与来源.png')
        q('#back').click()
        assert q('#nodes').get_attribute('style')==transform
        q('[data-id=personal-caffeine][aria-pressed=true]').wait_for()
        page.reload()
        q('#open').wait_for()
        assert q('#nodes').get_attribute('style')==transform
        q('#view').select_option('original')
        assert not q('[data-id=personal-caffeine]').count()
        q('#view').select_option('personal')
        q('[data-id=personal-caffeine][aria-pressed=true]').wait_for()
        page.screenshot(path=args.artifacts/'恢复后的动态节点.png')
        video=page.video
        context.close()
        video.save_as(str(args.artifacts/'动态组件操作.webm'))

        page=browser.new_page()
        q=page.locator
        for params in ('?bad-mode','?unknown','?wrong-case'):
            add(params)
            q('[data-id=personal-caffeine]').wait_for()
            assert q('#open').is_hidden()
            assert 'Mock 来源' in q('#source').inner_text()
        add('?bad-source')
        assert q('[data-id=personal-caffeine]').count()==0
        assert q('#state').inner_text()=='补丁已拒绝'
        add('?formal')
        q('[data-id=caffeine][aria-pressed=true]').wait_for()
        assert not q('[data-id=personal-caffeine]').count()

        player='**/assets/motion-lab.html?view=player'
        script='**/assets/motion-lab/scene-animation.js'
        page.route(script,lambda r:r.fulfill(status=404,body=''))
        add('?missing-asset')
        q('#open').click()
        q('#state[data-reason=resource-unavailable]').wait_for()
        assert q('#explanation').is_visible() and 'Mock 来源' in q('#source').inner_text()
        page.unroute(script)

        def suppress_ready(route):
            response=route.fetch()
            source=response.text().replace('if(productPlayer) parent.postMessage','if(false) parent.postMessage')
            route.fulfill(response=response,body=source)
        page.route(player,suppress_ready)
        add('?short-timeout')
        q('#open').click()
        q('#state[data-reason=ready-timeout]').wait_for()
        assert q('#explanation').is_visible() and 'Mock 来源' in q('#source').inner_text()
        browser.close()
    server.shutdown()
print('PASS playback, pause, chapter, return and restore; view isolation; invalid mode/ID/case/source; production dedupe; 404 and timeout fallbacks')
