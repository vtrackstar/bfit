"""Synthetic, isolated real-browser IndexedDB checks; no production connection."""
import functools
import http.server
import os
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

def main():
    directory = Path(__file__).resolve().parent
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory))
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    worker = threading.Thread(target=server.serve_forever, daemon=True)
    worker.start()
    try:
        with sync_playwright() as p:
            engine = os.environ.get('BFIT_BROWSER', 'chromium')
            browser = getattr(p, engine).launch()
            context = browser.new_context()
            page = context.new_page()
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            result = page.evaluate("""async () => {
                const m = await import('/check-guidance-timer-shared-browser.fixture.mjs');
                return await m.runSharedTimerChecks();
            }""")
            print(f'{engine}: {result} shared timer IndexedDB assertions passed')
            context.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
        worker.join(timeout=5)

if __name__ == '__main__':
    main()
