/* Cabecalho de apoio do wlwin.ofs (lido pelo xenolith): memfd_create so existe em
 * <sys/mman.h> com _GNU_SOURCE. O define fica aqui, no arquivo, e nao numa variavel de
 * ambiente do usuario (OFS_XENOLITH_CFLAGS). */
#define _GNU_SOURCE 1
#include <sys/mman.h>
