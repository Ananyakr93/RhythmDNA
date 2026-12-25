"""Zero-dependency loopback-only server for the local RhythmDNA app."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import argparse, webbrowser, functools, sys, threading, io
from urllib.parse import urlsplit
from build_shell import shell
ROOT=Path(__file__).resolve().parents[1]/"web"
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--port",type=int,default=8766);p.add_argument("--no-browser",action="store_true");args=p.parse_args()
 compiled=shell(ROOT)
 class Handler(SimpleHTTPRequestHandler):
  protocol_version='HTTP/1.1'
  extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'}
  def send_head(self):
   if urlsplit(self.path).path in ("/","/index.html"):
    self.send_response(200)
    self.send_header("Content-Type","text/html; charset=utf-8")
    self.send_header("Content-Length",str(len(compiled)))
    self.end_headers()
    return io.BytesIO(compiled)
   return super().send_head()
  def end_headers(self):
   self.send_header("Cache-Control","no-cache")
   self.send_header("X-Content-Type-Options","nosniff")
   self.send_header("Referrer-Policy","no-referrer")
   super().end_headers()
 class LocalServer(ThreadingHTTPServer):
  def handle_error(self, request, client_address):
   if isinstance(sys.exc_info()[1], (ConnectionResetError, ConnectionAbortedError, BrokenPipeError)):return
   super().handle_error(request, client_address)
 try: server=LocalServer(("127.0.0.1",args.port),functools.partial(Handler,directory=str(ROOT)))
 except OSError as e: print("Cannot open localhost port:",e,"\nClose another RhythmDNA server or choose --port. Changing port creates a separate local browser history.");return 1
 url=f"http://127.0.0.1:{args.port}/"
 print("RhythmDNA is running locally:",url, "\nKeep this window open. Ctrl+C stops the server.\nNothing is uploaded.",flush=True)
 if not args.no_browser: threading.Timer(.25,lambda:webbrowser.open(url+'?v=musician-2')).start()
 try:server.serve_forever()
 except KeyboardInterrupt:print("\nServer stopped.")
 finally:server.server_close()
 return 0
if __name__=="__main__":sys.exit(main())

