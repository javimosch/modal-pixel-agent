#!/usr/bin/env python3
"""Timing proxy between a harness and the endpoint, so every harness is measured the same way.
usage: proxy.py <upstream-url> <run-dir> <port-file>   writes requests.jsonl (one line per request) and tools.log"""
import http.server, json, sys, time, threading, urllib.request, urllib.error

UP, RUN, PORTFILE = sys.argv[1].rstrip('/'), sys.argv[2], sys.argv[3]
lock = threading.Lock()

def append(name, text):
    with lock, open(f'{RUN}/{name}', 'a') as f:
        f.write(text)

class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_GET(self): self.forward(None)

    def do_POST(self): self.forward(self.rfile.read(int(self.headers.get('Content-Length', 0))))

    def forward(self, body):
        rec = {'start': time.time()}
        if body and self.path.endswith('/chat/completions'):
            q = json.loads(body)
            if q.get('stream'):
                q['stream_options'] = {**(q.get('stream_options') or {}), 'include_usage': True}
            rec.update(model=q.get('model'), max_tokens=q.get('max_tokens') or q.get('max_completion_tokens'),
                       temperature=q.get('temperature'), reasoning_effort=q.get('reasoning_effort'),
                       template_kwargs=q.get('chat_template_kwargs'), messages=len(q.get('messages', [])))
            body = json.dumps(q).encode()
        head = {k: v for k, v in self.headers.items() if k.lower() not in ('host', 'content-length', 'accept-encoding', 'connection')}
        try:
            r = urllib.request.urlopen(urllib.request.Request(UP + self.path, body, head), timeout=1800)
        except urllib.error.HTTPError as e:
            r = e
        except Exception as e:
            append('requests.jsonl', json.dumps({**rec, 'end': time.time(), 'error': str(e)}) + '\n')
            return self.send_error(502)
        rec['status'] = r.status
        self.send_response(r.status)
        self.send_header('Content-Type', r.headers.get('Content-Type', 'application/json'))
        self.end_headers()  # HTTP/1.0: end of body = connection close
        tools, plain = {}, b''
        try:
            for line in r:
                self.wfile.write(line); self.wfile.flush()
                if not line.startswith(b'data:'):
                    plain += line
                    continue
                if line[5:].strip() == b'[DONE]':
                    continue
                d = json.loads(line[5:])
                if d.get('usage'):
                    rec['usage'] = d['usage']
                for c in d.get('choices') or []:
                    delta = c.get('delta') or {}
                    if delta and any(delta.get(k) for k in ('content', 'reasoning', 'reasoning_content', 'tool_calls')):
                        rec.setdefault('first_token', time.time())
                    for t in delta.get('tool_calls') or []:
                        name = (t.get('function') or {}).get('name')
                        if name:
                            tools[t.get('index', 0)] = name
                    if c.get('finish_reason'):
                        rec['finish'] = c['finish_reason']
            if plain.lstrip().startswith(b'{') and self.path.endswith('/chat/completions'):
                rec['usage'] = json.loads(plain).get('usage')
        except Exception as e:
            rec['error'] = str(e)
        rec['end'] = time.time()
        rec['tools'] = list(tools.values())
        if body:
            append('requests.jsonl', json.dumps(rec) + '\n')
            append('tools.log', ''.join(n + '\n' for n in rec['tools']))

srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H)
open(PORTFILE, 'w').write(str(srv.server_address[1]))
srv.serve_forever()
