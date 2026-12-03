"""Crew Clock web prototype server. Python stdlib only.

Serves the static app and keeps one shared demo state in memory, so every
phone on the Wi-Fi sees the same team. Phones listen on /api/events (SSE)
and change state with POST /api/action.

Run:  python3 server.py   (then open the printed LAN URL on a phone)
"""
import json, os, queue, random, socket, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PORT", 5190))
ROOT = os.path.dirname(os.path.abspath(__file__))

FAKES = [  # (first, last, joined)
    ("Marcus", "Bell", 1), ("Jaden", "Ortiz", 1), ("Eli", "Park", 1), ("Noah", "Reyes", 1),
    ("Caleb", "Brooks", 1), ("Owen", "Diaz", 1), ("Luke", "Hayes", 1), ("Ty", "Nguyen", 1),
    ("Ben", "Carter", 1), ("Sam", "Lopez", 1), ("Isaac", "Moore", 1), ("Leo", "Grant", 0),
    ("Cole", "Murphy", 0), ("Ryan", "Price", 0), ("Gabe", "Wood", 0), ("Max", "Kim", 0),
    ("Drew", "Ellis", 0),
]


def fresh_state():
    return {
        "team": {"name": "Westside Baseball", "sport": "Baseball", "level": "Varsity",
                 "color": "red", "code": "WSB482", "coach": "Coach Wilson"},
        "alarm": {"h": 4, "m": 45, "pm": False, "title": "Morning lift", "days": [1, 3, 5],
                  "where": "Weight room", "sound": "Stadium horn", "snooze": False},
        "members": {},  # device id -> {first, last, role, joinedAt}
        "fakes": [{"first": f, "last": l, "joined": bool(j)} for f, l, j in FAKES],
        "ring": None,   # {"at": ms, "fakeUp": [ms offset or None per fake]}
        "up": {},       # device id -> ms
    }


state = fresh_state()
lock = threading.Lock()
listeners = set()


def now_ms():
    return int(time.time() * 1000)


def broadcast():
    data = json.dumps(state)
    for q in list(listeners):
        q.put(data)


def apply(action, body):
    """Mutate shared state. Returns an error string or None."""
    global state
    if action == "join":
        state["members"][body["id"]] = {
            "first": str(body.get("first", ""))[:30], "last": str(body.get("last", ""))[:30],
            "role": body.get("role", "player"), "joinedAt": now_ms()}
    elif action == "leave":
        state["members"].pop(body["id"], None)
        state["up"].pop(body["id"], None)
    elif action == "team":
        state["team"].update({k: body[k] for k in ("name", "sport", "level", "color", "coach") if k in body})
    elif action == "alarm":
        state["alarm"].update({k: body[k] for k in ("h", "m", "pm", "title", "days", "where", "sound", "snooze") if k in body})
    elif action == "ring":
        # Each joined fake teammate wakes 3 to 45 s after the ring; two oversleep.
        offs = [random.randint(3000, 45000) if f["joined"] else None for f in state["fakes"]]
        joined = [i for i, f in enumerate(state["fakes"]) if f["joined"]]
        for i in random.sample(joined, min(2, len(joined))):
            offs[i] = None
        state["ring"] = {"at": now_ms(), "fakeUp": offs}
        state["up"] = {}
    elif action == "up":
        if state["ring"] and body["id"] not in state["up"]:
            state["up"][body["id"]] = now_ms()
    elif action == "endRing":
        state["ring"] = None
    elif action == "reset":
        state = fresh_state()
    else:
        return "unknown action"
    return None


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):
        if args and "/api/action" in str(args[0]):
            super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path == "/server.py":
            return self.send_error(404)
        if self.path.startswith("/api/state"):
            with lock:
                body = json.dumps(state).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            return self.wfile.write(body)
        if self.path.startswith("/api/events"):
            return self.events()
        return super().do_GET()

    def events(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        q = queue.Queue()
        with lock:
            listeners.add(q)
            q.put(json.dumps(state))
        try:
            while True:
                try:
                    data = q.get(timeout=15)
                    self.wfile.write(f"data: {data}\n\n".encode())
                except queue.Empty:
                    self.wfile.write(b": ping\n\n")  # keeps iOS from dropping the stream
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            with lock:
                listeners.discard(q)

    def do_POST(self):
        if not self.path.startswith("/api/action"):
            return self.send_error(404)
        try:
            n = int(self.headers.get("Content-Length", 0))
            if n > 10_000:
                return self.send_error(413)
            body = json.loads(self.rfile.read(n) or b"{}")
            with lock:
                err = apply(body.get("action"), body)
                if not err:
                    broadcast()
        except (ValueError, KeyError, TypeError) as e:
            err = f"bad request: {e}"
        self.send_response(400 if err else 204)
        self.end_headers()
        if err:
            self.wfile.write(err.encode())


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    server.daemon_threads = True
    print(f"Crew Clock running.\n  This Mac:  http://localhost:{PORT}\n  Phones:    http://{lan_ip()}:{PORT}", flush=True)
    server.serve_forever()
