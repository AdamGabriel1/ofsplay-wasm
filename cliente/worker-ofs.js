/*
 * Worker que roda o interpretador OFS (.wasm), isolado da página.
 * Cada execução instancia o módulo do zero. O texto do programa vai
 * para a memória linear via `ofs_alloc(len)` e é executado por
 * `ofs_run(ptr) -> i64` (texto terminado em NUL; BigInt no JS). Retorno < 0 = erro de compilação; a
 * mensagem sai de `ofs_erro() -> ptr` (string C terminada em NUL).
 */
"use strict";

const LIMITE_BYTES = 64 * 1024; // mesmo teto do servidor (stdout + stderr somados)

let modulo = null;

class Cortado extends Error {}
class Saida extends Error {
  constructor(codigo) { super("exit"); this.codigo = codigo; }
}

async function carregar(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} ao buscar o wasm`);
  modulo = await WebAssembly.compile(await r.arrayBuffer());
}

// Lê a string C apontada por ptr, sem passar do teto de bytes.
function lerC(mem, ptr) {
  const v = new Uint8Array(mem.buffer);
  let fim = ptr;
  while (fim < v.length && v[fim] !== 0 && fim - ptr < LIMITE_BYTES) fim++;
  return new TextDecoder().decode(v.subarray(ptr, fim));
}

function rodar(id, fonte) {
  let bytes = 0;
  let truncado = false;
  let mem = null;
  const texto = { out: "", err: "" };
  const decod = { out: new TextDecoder(), err: new TextDecoder() };

  // Lança Cortado ao estourar o teto: a exceção sai do wasm e encerra main().
  function escreve(canal) {
    return (ptr, n) => {
      const cabe = LIMITE_BYTES - bytes;
      const pedaco = new Uint8Array(mem.buffer, ptr, Math.min(n, cabe)).slice();
      bytes += pedaco.length;
      const parte = decod[canal].decode(pedaco, { stream: true });
      texto[canal] += parte;
      if (parte) self.postMessage({ tipo: "saida", id, canal, texto: parte });
      if (n > cabe) {
        truncado = true;
        throw new Cortado();
      }
    };
  }

  const inst = new WebAssembly.Instance(modulo, {
    env: {
      js_write: escreve("out"),
      js_write_err: escreve("err"),
      // exit do OFS: interrompe a execução e vira o código de saída
      js_exit: (c) => { throw new Saida(c); },
      agora: () => Date.now(),
      aleatorio: () => Math.random(),
    },
  });
  const x = inst.exports;
  if (typeof x.ofs_run !== "function" || typeof x.ofs_alloc !== "function") {
    throw new Error("o .wasm não exporta ofs_run e ofs_alloc");
  }
  mem = x.memory;

  let codigo = null;
  let falha = "";
  let erroCompilacao = "";
  const t0 = performance.now();
  try {
    const bytes = new TextEncoder().encode(fonte);
    const ptr = Number(x.ofs_alloc(BigInt(bytes.length + 1)));
    new Uint8Array(mem.buffer, ptr, bytes.length + 1).set([...bytes, 0]);
    const r = Number(x.ofs_run(ptr));
    if (r < 0) {
      erroCompilacao = typeof x.ofs_erro === "function" && x.ofs_erro()
        ? lerC(mem, x.ofs_erro())
        : `erro de compilação (código ${r})\n`;
    } else {
      codigo = r;
    }
  } catch (e) {
    if (e instanceof Saida) codigo = e.codigo;
    else if (!(e instanceof Cortado)) falha = `${e}\n`;
  }
  const duracaoMs = Math.round(performance.now() - t0);
  texto.out += decod.out.decode();
  texto.err += decod.err.decode() + falha + erroCompilacao;

  return {
    codigo: truncado ? null : codigo,
    duracaoMs,
    saida: texto.out,
    erros: texto.err,
    truncado,
    porTempo: false,
  };
}

self.onmessage = async ({ data: m }) => {
  try {
    if (m.tipo === "carregar") {
      await carregar(m.url);
      self.postMessage({ tipo: "pronto" });
    } else if (m.tipo === "executar") {
      self.postMessage({ tipo: "fim", id: m.id, resultado: rodar(m.id, m.codigo) });
    }
  } catch (erro) {
    self.postMessage({ tipo: "falha", id: m.id, erro: String(erro) });
  }
};
