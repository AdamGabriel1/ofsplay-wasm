// Teste do worker com o mock: roda worker-ofs.js num contexto vm
// (self/fetch simulados) e confere o contrato de /api/executar.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const worker = fs.readFileSync(path.join(aqui, "..", "worker-ofs.js"), "utf8");

function subirWorker() {
  const mensagens = [];
  let aoReceber;
  const self = { postMessage: (m) => mensagens.push(m), onmessage: null };
  const ctx = vm.createContext({
    self,
    fetch: async (url) => {
      const dados = fs.readFileSync(path.resolve(aqui, url));
      return { ok: true, arrayBuffer: async () => dados.buffer.slice(dados.byteOffset, dados.byteOffset + dados.length) };
    },
    TextEncoder, TextDecoder, WebAssembly, performance,
  });
  vm.runInContext(worker, ctx);
  const enviar = (m) => self.onmessage({ data: m });
  const esperar = () => new Promise((ok) => { aoReceber = ok; });
  self.postMessage = (m) => { mensagens.push(m); if (aoReceber && (m.tipo === "fim" || m.tipo === "falha" || m.tipo === "pronto")) aoReceber(m); };
  return { enviar, esperar, mensagens };
}

const WASM_TESTE = process.env.OFS_INTERP_WASM ?? "ofs_run_mock.wasm";
const REAL = Boolean(process.env.OFS_INTERP_WASM);
// com o interpretador real, o texto precisa ser um programa OFS valido
const prog = (t) => (REAL ? `core main() { echo("${t}"); }` : t);
const saidaEsperada = (t) => (REAL ? t + "\n" : t);
const afirma = (cond, msg) => { if (!cond) throw new Error("FALHOU: " + msg); console.log("ok -", msg); };

async function executar(w, codigo) {
  const p = w.esperar();
  w.enviar({ tipo: "executar", id: 1, codigo });
  return p;
}

// 1. eco: programa vai pela memória linear e a saída volta
{
  const w = subirWorker();
  const p = w.esperar();
  w.enviar({ tipo: "carregar", url: WASM_TESTE });
  await p;
  const m = await executar(w, prog("ola, mundo"));
  if (m.tipo !== "fim") console.log("MENSAGEM:", JSON.stringify(m));
afirma(m.tipo === "fim" && m.id === 1, "fim com id da execução");
  const r = m.resultado;
  afirma(r.saida === saidaEsperada("ola, mundo"), "saída ecoa o programa pela memória linear");
  afirma(r.codigo === 0 && r.erros === "" && r.truncado === false && r.porTempo === false, "codigo 0, erros vazio, sem corte");
  afirma(typeof r.duracaoMs === "number", "duracaoMs numérico");
}

// 2. erro de compilação vira `erros`, codigo null
{
  const w = subirWorker();
  const p = w.esperar();
  w.enviar({ tipo: "carregar", url: WASM_TESTE });
  await p;
  const r = (await executar(w, "!x")).resultado;
  afirma(REAL ? /ERRO SINTATICO/.test(r.erros) : r.erros === "linha 1: erro de sintaxe\n", "erro de compilação em erros");
  afirma(r.codigo === null && r.saida === "", "codigo null e saída vazia na compilação");
}

// 3. wasm sem ofs_run: falha explícita
{
  const w = subirWorker();
  const p = w.esperar();
  w.enviar({ tipo: "carregar", url: "../../viabilidade/hello.wasm" });
  await p.catch(() => {});
  const m = await executar(w, "x");
  afirma(m.tipo === "falha" && /ofs_run/.test(m.erro), "wasm sem ofs_run gera falha");
}
console.log("todos passaram");
