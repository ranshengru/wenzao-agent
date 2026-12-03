"""A scripted OpenAI-compatible endpoint. Not a model and not a product mode."""
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import threading


@contextmanager
def scripted_endpoint(sequence, *, fail=False):
    received = []
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            request = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            received.append(request)
            if fail:
                self.send_response(401)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"error":{"message":"fixture-secret-must-not-leak","type":"authentication_error"}}).encode())
                return
            index = len(received)-1
            if index < len(sequence):
                name, args = sequence[index]
                offered = [tool["function"]["name"] for tool in request.get("tools", [])]
                actual = next((item for item in offered if item==name or item.startswith(name+"_")), name)
                message = {"role":"assistant","content":None,"tool_calls":[{"id":f"call_{index}","type":"function","function":{"name":actual,"arguments":json.dumps(args)}}]}
                finish = "tool_calls"
            else:
                message, finish = {"role":"assistant","content":"已完成，请以工具结果和服务端独立复检为准。"}, "stop"
            response = {"id":f"fixture-{index}","object":"chat.completion","created":0,"model":"controlled-fixture",
                        "choices":[{"index":0,"message":message,"finish_reason":finish}],
                        "usage":{"prompt_tokens":1,"completion_tokens":1,"total_tokens":2}}
            body=json.dumps(response).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
    server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    thread=threading.Thread(target=server.serve_forever,daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}/v1", received
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)


SUCCESS = [("generate_design",{"params":{"pattern":"flower"}}),("inspect_design",{}),("repair_design",{}),("inspect_design",{}),("export_project",{})]
