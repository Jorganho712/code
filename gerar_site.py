"""Monta a pasta do site (GitHub Pages) do Cyborthon.

Uso:  python gerar_site.py
Cria a pasta ../cyborthon_site com tudo que vai para https://jorganho712.github.io/code/

- O site não tem o servidor.py, então a lista de extensões vira o arquivo api/extensoes.
- Só vão para o site as extensões do VS Code cuja licença deixa publicar (os arquivos delas
  vão junto com a licença). Pokémon, In Your Face e Softify continuam só no seu computador.
- O Material Icon Theme no site pega os ícones do pacote oficial pelo jsDelivr.
"""
import json
import shutil
from pathlib import Path

import servidor

ORIGEM = Path(__file__).resolve().parent
DESTINO = ORIGEM.parent / "cyborthon_site"
GUARDADO = ORIGEM.parent / "guardado_do_site"

SO_NO_COMPUTADOR = {"vscode-pokemon.js", "in-your-face.js", "softify.js"}
IGNORAR = {"__pycache__"}
# apelido -> subpastas que vão para o site
VSCODE_NO_SITE = {
    "levelup": ["theme"],
    "coffee": ["images"],
    "ridiculous": ["media", "webview"],
}

LEIA_SITE = """# Cyborthon

**Cyborg + Python** — o editor da Equipe de Robótica Cyborg.

Editor de código para hubs **LEGO SPIKE Prime** com **Pybricks** ou com o sistema **SPIKE** original,
com Bluetooth e extensões.

**Abrir:** https://jorganho712.github.io/code/ (use Chrome ou Edge no computador, por causa do Bluetooth)

Para usar no computador com as extensões do seu VS Code, veja `LEIA-ME.md`.

## Créditos e licenças

- Editor [Monaco](https://github.com/microsoft/monaco-editor) e terminal [xterm.js](https://github.com/xtermjs/xterm.js) (MIT).
- Compilador [mpy-cross](https://github.com/pybricks/pybricks-mpy-cross) do projeto Pybricks (MIT).
- [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme) (MIT), carregado pelo jsDelivr.
- `vscode/levelup`: [Level Up Theme](https://github.com/leveluptuts/level-up-vscode-theme) (MIT, veja a licença na pasta).
- `vscode/ridiculous`: [Ridiculous Coding](https://github.com/merenut/RediculousCoding) (MIT, veja a licença na pasta).
- `vscode/coffee` e `extensions/coffee-status.js`: Coffee Status, de Tony Boland (licença na pasta).
"""


def copiar_app():
    for item in ORIGEM.rglob("*"):
        rel = item.relative_to(ORIGEM)
        if any(p in IGNORAR for p in rel.parts) or item.is_dir():
            continue
        if rel.parts[0] == "extensions" and rel.name in SO_NO_COMPUTADOR:
            continue
        alvo = DESTINO / rel
        alvo.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(item, alvo)


def lista_extensoes():
    itens = [e for e in servidor.listar_extensoes() if e["arquivo"] not in SO_NO_COMPUTADOR]
    (DESTINO / "api").mkdir(exist_ok=True)
    (DESTINO / "api" / "extensoes").write_text(json.dumps(itens, indent=1), encoding="utf-8")
    return [e["arquivo"] for e in itens]


def copiar_vscode():
    for apelido, subpastas in VSCODE_NO_SITE.items():
        base = servidor.pasta_ext_vscode(apelido)
        if base is None:
            raise SystemExit(f"Não achei a extensão '{apelido}' no VS Code deste computador.")
        tipos = servidor.EXT_VSCODE[apelido][1]
        for sub in subpastas:
            for f in (base / sub).rglob("*"):
                if not f.is_file() or f.suffix.lower() not in servidor.TIPOS_VSCODE:
                    continue
                if tipos[sub] is not None and f.suffix.lower() not in tipos[sub]:
                    continue
                alvo = DESTINO / "vscode" / apelido / sub / f.relative_to(base / sub)
                alvo.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(f, alvo)
        for lic in base.iterdir():
            if lic.is_file() and lic.name.lower().startswith(("license", "licence")):
                shutil.copy2(lic, DESTINO / "vscode" / apelido / lic.name)


def guardar_arquivos_seus(antiga, nova):
    """Arquivos que alguém colocou na pasta do site (e que o site não gera) não são apagados:
    vão para a pasta ../guardado_do_site."""
    guardados = []
    for f in antiga.rglob("*"):
        if not f.is_file():
            continue
        rel = f.relative_to(antiga)
        if not (nova / rel).exists():
            alvo = GUARDADO / rel
            alvo.parent.mkdir(parents=True, exist_ok=True)
            if alvo.exists():
                alvo = alvo.with_name(f"{alvo.stem}_{int(f.stat().st_mtime)}{alvo.suffix}")
            shutil.move(str(f), str(alvo))
            guardados.append(alvo)
    return guardados


def main():
    global DESTINO
    final = DESTINO
    DESTINO = final.with_name(final.name + "_novo")
    if DESTINO.exists():
        shutil.rmtree(DESTINO)
    DESTINO.mkdir()
    construir()
    guardados = guardar_arquivos_seus(final, DESTINO) if final.exists() else []
    if final.exists():
        shutil.rmtree(final)
    DESTINO.rename(final)
    DESTINO = final
    arquivos = [f for f in DESTINO.rglob("*") if f.is_file()]
    print(f"Site pronto em {DESTINO}")
    print(f"{len(arquivos)} arquivos, {sum(f.stat().st_size for f in arquivos) // 1024} KB")
    for g in guardados:
        print("Arquivo seu que estava na pasta do site foi guardado em:", g)


def construir():
    copiar_app()
    exts = lista_extensoes()
    copiar_vscode()
    # Programa do robô da equipe, na pasta robo/
    robo = ORIGEM.parent / "cyborg_code.py"
    if robo.exists():
        (DESTINO / "robo").mkdir(exist_ok=True)
        shutil.copy2(robo, DESTINO / "robo" / "cyborg_code.py")
    (DESTINO / ".nojekyll").write_text("", encoding="utf-8")
    (DESTINO / "README.md").write_text(LEIA_SITE, encoding="utf-8")
    print("Extensões no site:", ", ".join(exts))


if __name__ == "__main__":
    main()
