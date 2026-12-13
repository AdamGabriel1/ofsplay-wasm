# Testes do playground WASM

Compara a saída do runtime WebAssembly com o `ofs` nativo, para os exemplos puros (classe A de `relatorios/06-exemplos-cobertura.md`).

## Como rodar

1. Gerar a referência (usa o `ofs` instalado, sem alterar o repositório ofsplay):
   ```sh
   ./testes/gerar-esperado.sh
   ```
   Grava `esperados/<nome>.out` (stdout) e `esperados/<nome>.code` (código de saída).

2. Comparar um runtime `.wasm` com um exemplo:
   ```sh
   node ./testes/rodar-wasm.mjs <runtime.wasm> ../../ofsplay/exemplos/hello.ofs
   ```
   Sem o `.wasm`, imprime `wasm ausente` e sai com 0. Com o `.wasm`, a função `executar` em `rodar-wasm.mjs` ainda lança erro: o contrato do runtime (como chamar e obter stdout/código) precisa ser definido antes.

## Resultado atual

- `gerar-esperado.sh`: 14 de 14 exemplos da classe A rodaram com código 0 no `ofs` nativo. Nenhum falhou.
- `rodar-wasm.mjs`: caminho de `wasm ausente` verificado. O caminho de execução ainda não foi testado (sem runtime).

## Limites

- Classe B e C ficam de fora, por dependerem de FFI, arquivo, rede ou stdin.
- A saída guardada perde quebras de linha finais (captura do shell). A comparação também as ignora.
- `hello.ofs` imprime um banner com códigos ANSI; ele está incluído na referência como saída bruta.
