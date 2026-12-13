/* Stubs de sistema para o interpretador em wasm32 (playground).
 * Nenhuma operação real é feita: funções que retornam erro avisam via env.js_write_err
 * "nao suportado no playground: <nome>". exit/_exit chamam env.js_exit e param.
 * Lista conferida com o código do interpretador: relatorios/14-simbolos-runtime-interp.md
 * não existe, então a lista veio do pedido; conferir depois. */
#include <stddef.h>
#include <stdint.h>

#define IMPORT(name) __attribute__((import_module("env"), import_name(name)))
IMPORT("js_write") void js_write(const char *p, size_t n);
IMPORT("js_write_err") void js_write_err(const char *p, size_t n);
IMPORT("js_exit") void js_exit(int32_t code);
IMPORT("agora") double agora(void); /* segundos desde a época, dado pelo host */

size_t strlen(const char *s); /* definida em runtime.c */

typedef int64_t i64;
struct timespec_wasm { i64 tv_sec; int32_t tv_nsec; };

static void nao_suportado(const char *nome) {
    static const char pre[] = "nao suportado no playground: ";
    js_write_err(pre, sizeof pre - 1);
    js_write_err(nome, strlen(nome));
    js_write_err("\n", 1);
}

/* ---------- carga dinâmica ---------- */
void *dlopen(const char *arq, int modo) { (void)arq; (void)modo; nao_suportado("dlopen"); return 0; }
void *dlsym(void *h, const char *nome) { (void)h; (void)nome; nao_suportado("dlsym"); return 0; }
int dlclose(void *h) { (void)h; nao_suportado("dlclose"); return -1; }

/* ---------- processos ---------- */
int system(const char *cmd) { (void)cmd; nao_suportado("system"); return -1; }
int fork(void) { nao_suportado("fork"); return -1; }
int pipe(int fds[2]) { (void)fds; nao_suportado("pipe"); return -1; }
int waitpid(int pid, int *st, int opt) { (void)pid; (void)st; (void)opt; nao_suportado("waitpid"); return -1; }
int kill(int pid, int sig) { (void)pid; (void)sig; nao_suportado("kill"); return -1; }
long long raise(long long sig) { (void)sig; nao_suportado("raise"); return -1; }
int prctl(int op, ...) { (void)op; nao_suportado("prctl"); return -1; }
int getppid(void) { nao_suportado("getppid"); return -1; }
long long getpid(void) { nao_suportado("getpid"); return -1; }

void _exit(int code) { nao_suportado("_exit"); js_exit(code ? code : 1); __builtin_trap(); }
static void erro_flush(void);
/* exit: sai de verdade; antes descarrega o texto de erro acumulado no stderr */
void exit(long long code) { erro_flush(); js_exit((int)(code ? code : 1)); __builtin_trap(); }

/* ---------- descritores e arquivos ---------- */
int dup(int fd) { (void)fd; nao_suportado("dup"); return -1; }
int dup2(int a, int b) { (void)a; (void)b; nao_suportado("dup2"); return -1; }
int mkdir(const char *p, unsigned mode) { (void)p; (void)mode; nao_suportado("mkdir"); return -1; }
long long rmdir(const char *p) { (void)p; nao_suportado("rmdir"); return -1; }
long long remove(const char *p) { (void)p; nao_suportado("remove"); return -1; }
char *getcwd(char *buf, size_t n) { (void)buf; (void)n; nao_suportado("getcwd"); return 0; }

/* Arquivos: só o caminho permitido pelo playground usa estas funções; aqui tudo falha. */
void *fopen(const char *p, const char *m) { (void)p; (void)m; nao_suportado("fopen"); return 0; }
long long fread(void *b, long long s, long long n, void *f) { (void)b; (void)s; (void)n; (void)f; nao_suportado("fread"); return 0; }
long long fwrite(const void *b, long long s, long long n, void *f) { (void)b; (void)s; (void)n; (void)f; nao_suportado("fwrite"); return 0; }
int fclose(void *f) { (void)f; nao_suportado("fclose"); return -1; }
int fseek(void *f, long off, int wh) { (void)f; (void)off; (void)wh; nao_suportado("fseek"); return -1; }
long long ftell(void *f) { (void)f; nao_suportado("ftell"); return -1; }
int fputs(const char *s, void *f) { (void)s; (void)f; nao_suportado("fputs"); return -1; }

/* ---------- ambiente e tempo (mínimo permitido) ---------- */
char *getenv(const char *nome) { (void)nome; static char vazio[1]; return vazio; }

int clock_gettime(int clk, void *ts) {
    (void)clk;
    struct timespec_wasm *t = ts;
    double s = agora();
    t->tv_sec = (i64)s;
    t->tv_nsec = (int32_t)((s - (double)t->tv_sec) * 1e9);
    return 0;
}

int usleep(unsigned us) { (void)us; nao_suportado("usleep"); return -1; }

/* ---- ponte de E/S do interpretador (driver wasm) ---- */
/* write(fd, buf, n): fd 1 vai para saida, fd 2 para o buffer de erro (ofs_erro). */
static char erro_buf[4096];
static unsigned long erro_len;
long long write(long long fd, const void *buf, long long n) {
    if (fd == 2) {
        const char *p = buf;
        for (unsigned long i = 0; i < n && erro_len < sizeof(erro_buf) - 1; i++) erro_buf[erro_len++] = p[i];
        erro_buf[erro_len] = 0;
        return n;
    }
    js_write(buf, n);
    return n;
}
long long fflush(void *f) { (void)f; return 0; }
void __ofs_str_forget(void *s) { (void)s; }
/* ofs_erro(): texto acumulado dos erros de compilacao (C com NUL, ou vazio) */
const char *ofs_erro(void) { erro_buf[erro_len] = 0; return erro_buf; }
static void erro_flush(void) { if (erro_len) js_write_err(erro_buf, erro_len); erro_len = 0; }
/* Modos do ofs fora do playground (refract, fossil): recusados antes de rodar.
 * ofs_run e um wrapper: o IR gerado exporta como ofs_run_ir (build.sh/postprocess). */
static int modo_recusado;
void ofs_modo(const char *m, long long n) {
    modo_recusado = 1;
    erro_len = 0;
    const char *pre = "modo '";
    const char *pos = "' nao suportado no playground: use o ofs na sua maquina\n";
    for (const char *q = pre; *q; q++) write(2, q, 1);
    write(2, m, n);
    for (const char *q = pos; *q; q++) write(2, q, 1);
}
long long ofs_run_ir(const char *fonte);
long long ofs_run(const char *fonte) {
    if (modo_recusado) return -1;
    return ofs_run_ir(fonte);
}
