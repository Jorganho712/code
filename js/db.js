// Banco de dados do navegador (IndexedDB): guarda arquivos e extensões do app.

const NOME = 'cyborg-ide';
const VERSAO = 1;
let promessa = null;

function abrir() {
  if (promessa) return promessa;
  promessa = new Promise((resolve, reject) => {
    const req = indexedDB.open(NOME, VERSAO);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('arquivos')) db.createObjectStore('arquivos', { keyPath: 'nome' });
      if (!db.objectStoreNames.contains('extensoes')) db.createObjectStore('extensoes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return promessa;
}

async function operar(loja, modo, fn) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(loja, modo);
    const req = fn(tx.objectStore(loja));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const db = {
  obter: (loja, chave) => operar(loja, 'readonly', (s) => s.get(chave)),
  todos: (loja) => operar(loja, 'readonly', (s) => s.getAll()),
  guardar: (loja, valor, chave) => operar(loja, 'readwrite', (s) => (chave === undefined ? s.put(valor) : s.put(valor, chave))),
  apagar: (loja, chave) => operar(loja, 'readwrite', (s) => s.delete(chave)),
};
