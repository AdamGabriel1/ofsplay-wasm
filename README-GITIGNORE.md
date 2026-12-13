# .gitignore do ofsplay-wasm

## Regras

- `*.wasm` ignora todos os binários WebAssembly. A maioria é saída de build
  (`llc` + `wasm-ld` a partir de `.ll`/`.o`) e pode ser regenerada.
- Exceções para fixtures que os testes leem e que não têm um passo de build
  documentado no repositório:
  - `!cliente/teste/ofs_run_mock.wasm`: padrão de `cliente/teste.html` e de
    `cliente/teste/ofs_run.teste.mjs` (`OFS_INTERP_WASM`). Fonte: `ofs_run_mock.c`.
  - `!viabilidade/hello.wasm`: usado pelo caso "wasm sem ofs_run" em
    `ofs_run.teste.mjs`, que espera uma falha explícita.
- `*.core` ignora core dumps.
- `target/`, `node_modules/`, `*.o` seguem as regras padrão.

## Decisões

| Arquivo | Decisão | Motivo |
|---|---|---|
| `cliente/teste/ofs_run_mock.wasm` | versionar | fixture lida pelos testes; sem ele, o teste falha num clone limpo |
| `viabilidade/hello.wasm` | versionar | fixture do caso de falha sem `ofs_run` |
| `cliente/teste/escreve.wasm`, `cliente/teste/loop.wasm` | manter ignorado | nenhuma referência nos testes ou no HTML; sem uso atual |
| `interp/build/saida/interp.wasm` e demais `build/` | manter ignorado | saída de `build.sh`, regenerável |
| `spike-min/min.wasm`, `investigacao/*.wasm` | manter ignorado | artefatos de investigação, regeneráveis a partir de `.c`/`.ll` |

Nada foi apagado. Os arquivos ignorados continuam no disco.

## Pendências

- `escreve.wasm` e `loop.wasm` não têm fonte nem uso. Se forem úteis, adicionar
  `!cliente/teste/*.wasm` e a fonte correspondente.
- `ofs_run_mock.wasm` não tem comando de build documentado. Se o `.c` mudar, o
  binário precisa ser regenerado à mão. Falta um script ou uma linha no README.

## Validação

`git check-ignore -v` confirma que as duas fixtures agora não são ignoradas, e que
`escreve.wasm` e `spike-min/min.wasm` seguem ignorados.
