"""Servidor local do PyBorg Code.

Abre o app numa janela própria do Chrome ou do Edge. O servidor só aceita pedidos do
próprio computador (127.0.0.1) e só entrega arquivos: ele não grava nada.
Ele desliga sozinho alguns minutos depois que o app for fechado.

Uso:  pythonw servidor.py            (jeito normal, sem janela preta)
      python servidor.py --manter    (não desliga sozinho)
      opções: --sem-navegador  --edge  --chrome
"""
import http.server
import json
import os
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

VERSAO = "1.0.0"
PASTA = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORTA = 8765  # não mude: os arquivos do app ficam guardados por endereço
ENDERECO = f"http://{HOST}:{PORTA}/"
HOSTS_OK = {f"127.0.0.1:{PORTA}", f"localhost:{PORTA}"}
MINUTOS_OCIOSO = 5

ultimo_pedido = time.monotonic()

# Extensões do VS Code que o app usa. O servidor só lê arquivos destas pastas, só destas
# subpastas e só destes tipos. Assim as imagens, os sons e os dados vêm da instalação
# do próprio VS Code do computador.
PASTA_VSCODE = Path(os.environ.get("USERPROFILE") or Path.home()) / ".vscode" / "extensions"
EXT_VSCODE = {
    "pokemon": ("jakobhoeg.vscode-pokemon-", {"media": None, "out": {".js"}}),
    "inyourface": ("ttoowa.in-your-face-incredible-", {"assets": None}),
    "ridiculous": ("merenut.ridiculous-coding-", {"media": None, "webview": None}),
    "softify": ("mohankumarmp.softify-", {"assets": None, "webview": None}),
    "coffee": ("tabzyragu.coffee-status-", {"images": None}),
    "material": ("pkief.material-icon-theme-", {"icons": {".svg"}, "dist": {".json"}}),
    "levelup": ("leveluptutorials.theme-levelup-", {"theme": {".json"}}),
}
TIPOS_VSCODE = {
    ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
    ".png": "image/png", ".gif": "image/gif", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".wav": "audio/wav",
    ".ttf": "font/ttf", ".woff": "font/woff", ".woff2": "font/woff2", ".tscn": "text/plain; charset=utf-8",
}


def _versao(nome, prefixo):
    partes = []
    for p in nome[len(prefixo):].split("-")[0].split("."):
        partes.append(int(p) if p.isdigit() else 0)
    return partes


def pasta_ext_vscode(apelido):
    info = EXT_VSCODE.get(apelido)
    if not info or not PASTA_VSCODE.is_dir():
        return None
    prefixo = info[0]
    achadas = [p for p in PASTA_VSCODE.iterdir() if p.is_dir() and p.name.lower().startswith(prefixo)]
    if not achadas:
        return None
    return max(achadas, key=lambda p: _versao(p.name.lower(), prefixo))


def arquivo_ext_vscode(caminho):
    """'/vscode/<apelido>/<subpasta>/...' -> Path do arquivo, ou None se não for permitido."""
    from urllib.parse import unquote
    partes = [unquote(p) for p in caminho.split("/") if p]
    if len(partes) < 4 or partes[0] != "vscode":
        return None
    if any(p in ("", ".", "..") or p.startswith(".") or "\\" in p or ":" in p or "/" in p for p in partes):
        return None
    apelido, sub, resto = partes[1], partes[2], partes[3:]
    base = pasta_ext_vscode(apelido)
    if base is None:
        return None
    tipos = EXT_VSCODE[apelido][1]
    if sub not in tipos:
        return None
    raiz = (base / sub).resolve()
    alvo = raiz.joinpath(*resto).resolve()
    try:
        alvo.relative_to(raiz)
    except ValueError:
        return None
    ext = alvo.suffix.lower()
    if ext not in TIPOS_VSCODE or (tipos[sub] is not None and ext not in tipos[sub]):
        return None
    return alvo if alvo.is_file() else None


def lista_ext_vscode():
    saida = {}
    for apelido, (prefixo, _) in EXT_VSCODE.items():
        p = pasta_ext_vscode(apelido)
        saida[apelido] = p.name[len(prefixo):] if p else None
    return saida


def listar_extensoes():
    pasta = PASTA / "extensions"
    itens = []
    if pasta.is_dir():
        for f in sorted(pasta.glob("*.js")):
            itens.append({"arquivo": f.name, "tamanho": f.stat().st_size, "modificado": int(f.stat().st_mtime * 1000)})
    return itens


class Pedidos(http.server.SimpleHTTPRequestHandler):
    # O Windows às vezes informa tipos errados; fixamos aqui.
    extensions_map = {
        ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json",
        ".svg": "image/svg+xml", ".png": "image/png", ".wasm": "application/wasm", ".md": "text/plain; charset=utf-8",
        ".py": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8", "": "application/octet-stream",
    }

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(PASTA), **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def _permitido(self):
        global ultimo_pedido
        ultimo_pedido = time.monotonic()
        if self.headers.get("Host", "") not in HOSTS_OK:
            self.send_error(403)
            return False
        partes = [p for p in self.path.split("?", 1)[0].split("/") if p]
        if any(p.startswith(".") or p.startswith("%2e") for p in partes) or (partes and partes[-1] in ("servidor.py",)):
            self.send_error(404)
            return False
        return True

    def _json(self, dados):
        corpo = json.dumps(dados).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def do_GET(self):
        if not self._permitido():
            return
        caminho = self.path.split("?", 1)[0]
        if caminho == "/api/ping":
            return self._json({"app": "cyborg-ide", "versao": VERSAO})
        if caminho == "/api/extensoes":
            return self._json(listar_extensoes())
        if caminho == "/api/vscode":
            return self._json(lista_ext_vscode())
        if caminho.startswith("/vscode/"):
            return self._arquivo_vscode(caminho)
        super().do_GET()

    def _arquivo_vscode(self, caminho):
        alvo = arquivo_ext_vscode(caminho)
        if alvo is None:
            self.send_error(404)
            return
        try:
            dados = alvo.read_bytes()
        except OSError:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", TIPOS_VSCODE[alvo.suffix.lower()])
        self.send_header("Content-Length", str(len(dados)))
        self.end_headers()
        self.wfile.write(dados)

    def do_HEAD(self):
        if self._permitido():
            super().do_HEAD()

    def list_directory(self, path):
        self.send_error(404)
        return None


def ja_rodando():
    try:
        with urllib.request.urlopen(ENDERECO + "api/ping", timeout=1.5) as r:
            return json.load(r).get("app") == "cyborg-ide"
    except Exception:
        return False


def achar_navegador(preferido):
    pf = os.environ.get("ProgramFiles", r"C:\Program Files")
    pf86 = os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")
    local = os.environ.get("LOCALAPPDATA", "")
    chrome = [Path(pf, r"Google\Chrome\Application\chrome.exe"), Path(pf86, r"Google\Chrome\Application\chrome.exe"), Path(local, r"Google\Chrome\Application\chrome.exe")]
    edge = [Path(pf86, r"Microsoft\Edge\Application\msedge.exe"), Path(pf, r"Microsoft\Edge\Application\msedge.exe"), Path(local, r"Microsoft\Edge\Application\msedge.exe")]
    ordem = edge + chrome if preferido == "edge" else chrome + edge
    for exe in ordem:
        if exe.is_file():
            return exe
    return None


def abrir_janela(preferido):
    exe = achar_navegador(preferido)
    if exe:
        subprocess.Popen([str(exe), f"--app={ENDERECO}"], close_fds=True)
    else:
        webbrowser.open(ENDERECO)


def mostrar_erro(msg):
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(0, msg, "PyBorg Code", 0x10)
    except Exception:
        print(msg)


def vigiar(servidor):
    while True:
        time.sleep(30)
        if time.monotonic() - ultimo_pedido > MINUTOS_OCIOSO * 60:
            servidor.shutdown()
            return


def main():
    args = sys.argv[1:]
    preferido = "edge" if "--edge" in args else "chrome"
    abrir = "--sem-navegador" not in args
    if ja_rodando():
        if abrir:
            abrir_janela(preferido)
        return
    try:
        servidor = http.server.ThreadingHTTPServer((HOST, PORTA), Pedidos)
    except OSError:
        mostrar_erro(f"A porta {PORTA} está sendo usada por outro programa. Feche-o e abra o PyBorg Code de novo.")
        return
    if abrir:
        threading.Timer(0.3, abrir_janela, args=(preferido,)).start()
    if "--manter" not in args:
        threading.Thread(target=vigiar, args=(servidor,), daemon=True).start()
    print(f"PyBorg Code em {ENDERECO}  (Ctrl+C para parar)")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
