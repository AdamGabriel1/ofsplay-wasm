/*
 * Runner da página: um worker por .wasm, uma execução por vez.
 * Se o worker passar de TEMPO_MS, é encerrado com terminate() e
 * um worker novo é criado (o antigo pode estar preso num laço).
 * O resultado segue o contrato de /api/executar do servidor.
 */
const TEMPO_MS = 5000;

export function criarRunner(urlWasm, { tempoMs = TEMPO_MS } = {}) {
  const url = new URL(urlWasm, location.href).href;
  let w = null;
  let pronto = null;
  let resolverPronto;
  let rejeitarPronto;
  let ids = 0;
  let pedido = null; // { id, inicio, saida, erros, resolver, rejeitar, timer }

  function fechar(p, acao, valor) {
    pedido = null;
    clearTimeout(p.timer);
    acao(valor);
  }

  function subir() {
    pronto = new Promise((ok, no) => {
      resolverPronto = ok;
      rejeitarPronto = no;
    });
    pronto.catch(() => {}); // quem executa é que reporta a falha
    w = new Worker(new URL("./worker-ofs.js", import.meta.url));
    w.onmessage = ({ data: m }) => {
      if (m.tipo === "pronto") return resolverPronto();
      if (m.tipo === "falha" && m.id === undefined) return rejeitarPronto(new Error(m.erro));
      const p = pedido;
      if (!p || m.id !== p.id) return; // mensagem de execução antiga
      if (m.tipo === "saida") p[m.canal === "out" ? "saida" : "erros"] += m.texto;
      else if (m.tipo === "fim") fechar(p, p.resolver, m.resultado);
      else if (m.tipo === "falha") fechar(p, p.rejeitar, new Error(m.erro));
    };
    w.onerror = (e) => rejeitarPronto(new Error(e.message || "erro no worker"));
    w.postMessage({ tipo: "carregar", url });
  }

  function expirar() {
    const p = pedido;
    w.terminate();
    subir();
    fechar(p, p.resolver, {
      codigo: null,
      duracaoMs: Math.round(performance.now() - p.inicio),
      saida: p.saida,
      erros: p.erros,
      truncado: false,
      porTempo: true,
    });
  }

  function executar(codigo) {
    if (pedido) return Promise.reject(new Error("já há uma execução em andamento"));
    return new Promise((resolver, rejeitar) => {
      const p = { id: ++ids, inicio: performance.now(), saida: "", erros: "", resolver, rejeitar, timer: null };
      pedido = p;
      pronto.then(
        () => {
          p.timer = setTimeout(expirar, tempoMs);
          w.postMessage({ tipo: "executar", id: p.id, codigo });
        },
        (e) => fechar(p, p.rejeitar, e)
      );
    });
  }

  subir();
  return {
    executar,
    get pronto() {
      return pronto;
    },
  };
}
