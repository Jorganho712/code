// Material Icon Theme (PKief) — os mesmos ícones e as mesmas regras do VS Code.
// Lê o material-icons.json e os .svg da extensão instalada no seu VS Code.

// No seu computador: arquivos do seu VS Code. No site: o mesmo pacote (licença MIT) pelo jsDelivr.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const BASE = LOCAL ? new URL('vscode/material/', document.baseURI).href : 'https://cdn.jsdelivr.net/npm/material-icon-theme@5.41.0/';

export default {
  nome: 'Material Icon Theme',
  descricao: 'Material Design Icons for Visual Studio Code',

  async ativar(app) {
    const resp = await fetch(BASE + 'dist/material-icons.json');
    if (!resp.ok) throw new Error('Não achei o Material Icon Theme no VS Code deste computador.');
    const tema = await resp.json();
    const defs = tema.iconDefinitions || {};
    const fileNames = Object.fromEntries(Object.entries(tema.fileNames || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const fileExtensions = Object.fromEntries(Object.entries(tema.fileExtensions || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const languageIds = tema.languageIds || {};

    // extensão do arquivo -> id da linguagem (o editor sabe isso, como o VS Code)
    const linguagemPorExt = {};
    for (const l of app.editor.monaco.languages.getLanguages()) {
      for (const e of l.extensions || []) if (!(e.toLowerCase() in linguagemPorExt)) linguagemPorExt[e.toLowerCase()] = l.id;
    }

    const caminho = (def) => {
      const d = defs[def];
      if (!d || !d.iconPath) return null;
      return BASE + d.iconPath.replace(/^(\.\/)?(\.\.\/)+/, '');
    };

    // Mesma ordem do VS Code: nome do arquivo > extensão (a mais comprida primeiro) > linguagem > padrão
    function iconeDe(nome) {
      const n = nome.toLowerCase().split(/[\\/]/).pop();
      if (fileNames[n]) return fileNames[n];
      const partes = n.split('.');
      for (let i = 1; i < partes.length; i++) {
        const ext = partes.slice(i).join('.');
        if (fileExtensions[ext]) return fileExtensions[ext];
      }
      if (partes.length > 1) {
        const lang = linguagemPorExt['.' + partes[partes.length - 1]];
        if (lang && languageIds[lang]) return languageIds[lang];
      }
      return tema.file;
    }

    app.ui.iconeArquivo((nome) => {
      const src = caminho(iconeDe(nome));
      return src ? `<img class="mat-icone" src="${src}" width="16" height="16" alt="" draggable="false">` : null;
    });
    app.ui.estilo('.mat-icone { display: block; flex: none; width: 16px; height: 16px; }');
  },
};
