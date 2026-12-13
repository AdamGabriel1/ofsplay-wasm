/* Runtime OFS para wasm32 (substitui o magma nativo). Sem assembly.
 * Saída: env.js_write (stdout) e env.js_write_err (stderr).
 * Memória: alocador por classes de potência de 2 com free-list; cresce com memory.grow.
 * ofs_free e ofs_str_release (own != 0) devolvem o bloco à lista da sua classe. */
#include <stddef.h>
#include <stdint.h>

#define IMPORT(name) __attribute__((import_module("env"), import_name(name)))
IMPORT("js_write") void js_write(const char *p, size_t n);
IMPORT("js_write_err") void js_write_err(const char *p, size_t n);

typedef int64_t i64;

extern unsigned char __heap_base;
static unsigned char *heap_top;
#define PAGE 65536u

/* ---------- saída de erro (usada pela alocação; definida aqui no topo) ---------- */

static size_t slen(const char *s);

static void fail(const char *msg) {
    js_write_err(msg, slen(msg));
    js_write_err("\n", 1);
    __builtin_trap();
}

/* ---------- libc mínima ---------- */

void *memcpy(void *d, const void *s, long long n) {
    unsigned char *a = d; const unsigned char *b = s;
    while (n--) *a++ = *b++;
    return d;
}

void *memmove(void *d, const void *s, size_t n) {
    unsigned char *a = d; const unsigned char *b = s;
    if (a < b) { while (n--) *a++ = *b++; }
    else { a += n; b += n; while (n--) *--a = *--b; }
    return d;
}

void *memset(void *d, long long c, long long n) {
    unsigned char *a = d;
    while (n--) *a++ = (unsigned char)c;
    return d;
}

size_t strlen(const char *s) {
    size_t n = 0;
    while (s[n]) n++;
    return n;
}

static size_t slen(const char *s) { return s ? strlen(s) : 0; }

/* ---------- alocação ----------
 * Cada bloco tem cabeçalho de 8 bytes: classe nos bits baixos (payload = 2^classe,
 * mínimo 16) e MAGIC_VIVO nos bits altos enquanto o bloco está em uso.
 * ofs_free só aceita ponteiro que aponte para um bloco vivo do próprio heap
 * (>= __heap_base): literais estáticos (abaixo do heap) e double free são ignorados.
 * shortcut: blocos não voltam ao sistema e a classe pode desperdiçar até ~2x.
 * Upgrade: alocador com coalescência. */
#define MIN_CLASS 4
#define MAX_CLASS 31
#define MAGIC_VIVO ((uint64_t)0xFEEDC0DEull << 32)
static void *free_list[MAX_CLASS + 1];

void *ofs_alloc(i64 size) {
    if (!heap_top) heap_top = &__heap_base;
    if (size < 0 || size > ((i64)1 << MAX_CLASS)) fail("alocacao grande demais");
    unsigned c = MIN_CLASS;
    while (((i64)1 << c) < size) c++;
    if (free_list[c]) {
        void *p = free_list[c];
        free_list[c] = *(void **)p;
        *((uint64_t *)p - 1) = c | MAGIC_VIVO;
        return p;
    }
    size_t total = 8 + ((size_t)1 << c);
    uintptr_t end = (uintptr_t)heap_top + total;
    uintptr_t cap = (uintptr_t)__builtin_wasm_memory_size(0) * PAGE;
    if (end > cap) {
        int pages = (int)((end - cap + PAGE - 1) / PAGE);
        if (__builtin_wasm_memory_grow(0, pages) == (size_t)-1) fail("memoria esgotada (limite do playground)");
    }
    unsigned char *blk = heap_top;
    heap_top += total;
    *(uint64_t *)blk = c | MAGIC_VIVO;
    return blk + 8;
}

void ofs_free(void *p) {
    if (!p || (unsigned char *)p < &__heap_base || (unsigned char *)p >= heap_top) return;
    uint64_t h = *((uint64_t *)p - 1);
    if ((h & ~(uint64_t)0xFFFFFFFFu) != MAGIC_VIVO) return; /* não vivo: double free ou não é bloco */
    unsigned c = (unsigned)(h & 0xFFu);
    *((uint64_t *)p - 1) = c; /* marca como livre */
    *(void **)p = free_list[c];
    free_list[c] = p;
}

void ofs_str_release(const char *s, i64 own) {
    if (own && s) ofs_free((void *)s);
}

/* ---------- saída ---------- */

/* Como o puts do magma nativo: cada saída de linha termina com \n. */
static void put_line(const char *p, size_t n) {
    js_write(p, n);
    js_write("\n", 1);
}

void echo_obsidian(const char *s) {
    if (s) put_line(s, slen(s));
    else put_line("null", 4);
}

void echo_newline(void) { js_write("\n", 1); }

void echo_bool(int32_t v) {
    if (v) put_line("true", 4);
    else put_line("false", 5);
}

void echo_err(const char *s) {
    if (s) js_write_err(s, slen(s));
    else js_write_err("null", 4);
    js_write_err("\n", 1);
}

/* Variantes _nn e echo_part_*: sem quebra de linha (como o printf("%s") do magma). */
void echo_obsidian_nn(const char *s) { if (s) js_write(s, slen(s)); }

void echo_part_obsidian(const char *s) {
    if (s) js_write(s, slen(s));
    else js_write("null", 4);
}

void echo_part_bool(int32_t v) {
    if (v) js_write("true", 4);
    else js_write("false", 5);
}

/* ---------- conversões ---------- */

static size_t fmt_u64(char *buf, uint64_t u) {
    char tmp[24]; size_t i = 0, k = 0;
    do { tmp[i++] = (char)('0' + u % 10); u /= 10; } while (u);
    while (i) buf[k++] = tmp[--i];
    return k;
}

static size_t fmt_stone(char *buf, i64 v) {
    size_t k = 0;
    uint64_t u = (uint64_t)v;
    if (v < 0) { buf[k++] = '-'; u = 0 - u; }
    return k + fmt_u64(buf + k, u);
}

/* %.15g seguido de ".0" quando não há '.', 'e' ou 'E' (igual ao magma nativo).
 * shortcut: dígitos obtidos por escala em double (m *= 10 / m /= 10), pode errar o
 * último dígito em valores muito pequenos/grandes ou empates; upgrade: conversão exata. */
static size_t fmt_crystal(char *buf, double v) {
    size_t k = 0;
    if (v != v) { memcpy(buf, "nan", 3); return 3; }
    if (v < 0 || (v == 0 && 1 / v < 0)) { buf[k++] = '-'; v = -v; }
    if (v > 1.7976931348623157e308) { memcpy(buf + k, "inf", 3); return k + 3; }
    if (v == 0) { buf[k++] = '0'; memcpy(buf + k, ".0", 2); return k + 2; }
    int e = 0;
    double m = v;
    while (m >= 10) { m /= 10; e++; }
    while (m < 1) { m *= 10; e--; }
    uint64_t n = (uint64_t)(m * 1e14 + 0.5);
    if (n >= 1000000000000000ull) { n = (n + 5) / 10; e++; }
    char dig[15];
    for (int i = 14; i >= 0; i--) { dig[i] = (char)('0' + n % 10); n /= 10; }
    int nd = 15;
    while (nd > 1 && dig[nd - 1] == '0') nd--;
    int dot = 0;
    if (e < -4 || e >= 15) {
        buf[k++] = dig[0];
        if (nd > 1) { buf[k++] = '.'; for (int i = 1; i < nd; i++) buf[k++] = dig[i]; }
        buf[k++] = 'e';
        buf[k++] = e < 0 ? '-' : '+';
        if (e < 0) e = -e;
        if (e < 10) buf[k++] = '0';
        k += fmt_u64(buf + k, (uint64_t)e);
        dot = 1;
    } else if (e >= 0) {
        for (int i = 0; i <= e; i++) buf[k++] = i < nd ? dig[i] : '0';
        if (nd - 1 > e) {
            buf[k++] = '.';
            dot = 1;
            for (int i = e + 1; i < nd; i++) buf[k++] = dig[i];
        }
    } else {
        buf[k++] = '0'; buf[k++] = '.'; dot = 1;
        for (int i = 0; i < -e - 1; i++) buf[k++] = '0';
        for (int i = 0; i < nd; i++) buf[k++] = dig[i];
    }
    if (!dot) { buf[k++] = '.'; buf[k++] = '0'; }
    return k;
}

void echo_stone(i64 v) {
    char buf[24];
    put_line(buf, fmt_stone(buf, v));
}

void echo_crystal(double v) {
    char buf[64];
    put_line(buf, fmt_crystal(buf, v));
}

void echo_stone_nn(i64 v) {
    char buf[24];
    js_write(buf, fmt_stone(buf, v));
}

void echo_crystal_nn(double v) {
    char buf[64];
    js_write(buf, fmt_crystal(buf, v));
}

char *ofs_stone_to_obsidian(i64 v) {
    char *s = ofs_alloc(24);
    size_t k = fmt_stone(s, v);
    s[k] = 0;
    return s;
}

char *ofs_crystal_to_obsidian(double v) {
    char *s = ofs_alloc(64);
    size_t k = fmt_crystal(s, v);
    s[k] = 0;
    return s;
}

static int is_space(char c) {
    return c == ' ' || c == '\t' || c == '\n' || c == '\v' || c == '\f' || c == '\r';
}

/* Como strtoll(s, NULL, 10): espaços, sinal, dígitos; satura em INT64_MIN/MAX. */
i64 ofs_obsidian_to_stone(const char *s) {
    if (!s) return 0;
    while (is_space(*s)) s++;
    int neg = 0;
    if (*s == '+' || *s == '-') { neg = *s == '-'; s++; }
    uint64_t lim = neg ? (uint64_t)1 << 63 : ((uint64_t)1 << 63) - 1;
    uint64_t v = 0;
    int over = 0;
    for (; *s >= '0' && *s <= '9'; s++) {
        uint64_t d = (uint64_t)(*s - '0');
        if (over || v > (lim - d) / 10) over = 1;
        else v = v * 10 + d;
    }
    if (over) return neg ? INT64_MIN : INT64_MAX;
    return neg ? (i64)(0 - v) : (i64)v;
}

/* shortcut: só decimal (sem hex, inf, nan); mantissa acumulada em double e escala por
 * potência de 10 em laço, pode errar o último bit. Upgrade: conversão correta (strtod). */
double ofs_obsidian_to_crystal(const char *s) {
    if (!s) return 0;
    while (is_space(*s)) s++;
    int neg = 0;
    if (*s == '+' || *s == '-') { neg = *s == '-'; s++; }
    double m = 0;
    int e = 0, any = 0;
    for (; *s >= '0' && *s <= '9'; s++) { m = m * 10 + (*s - '0'); any = 1; }
    if (*s == '.') {
        s++;
        for (; *s >= '0' && *s <= '9'; s++) { m = m * 10 + (*s - '0'); e--; any = 1; }
    }
    if (!any) return 0;
    if (*s == 'e' || *s == 'E') {
        s++;
        int eneg = 0, ex = 0;
        if (*s == '+' || *s == '-') { eneg = *s == '-'; s++; }
        for (; *s >= '0' && *s <= '9'; s++) if (ex < 10000) ex = ex * 10 + (*s - '0');
        e += eneg ? -ex : ex;
    }
    while (e > 0) { m *= 10; e--; }
    while (e < 0) { m /= 10; e++; }
    return neg ? -m : m;
}

/* ---------- strings (NUL-terminadas) ---------- */

i64 ofs_str_len(const char *s) { return (i64)slen(s); }

int32_t ofs_str_eq(const char *a, const char *b) {
    if (a == b) return 1;
    if (!a || !b) return 0;
    while (*a && *a == *b) { a++; b++; }
    return *a == *b;
}

char *ofs_str_concat(const char *a, const char *b) {
    size_t na = slen(a), nb = slen(b);
    char *r = ofs_alloc((i64)(na + nb + 1));
    memcpy(r, a ? a : "", na);
    memcpy(r + na, b ? b : "", nb);
    r[na + nb] = 0;
    return r;
}

char *ofs_str_concat_ex(const char *a, const char *b, i64 flags) {
    (void)flags;
    return ofs_str_concat(a, b);
}

char *ofs_str_substr(const char *s, i64 start, i64 len) {
    i64 n = (i64)slen(s);
    if (start < 0) start = 0;
    if (start > n) start = n;
    if (len < 0) len = 0;
    if (len > n - start) len = n - start;
    char *r = ofs_alloc(len + 1);
    memcpy(r, (s ? s : "") + start, (size_t)len);
    r[len] = 0;
    return r;
}

/* ASCII apenas, como o magma. Sempre aloca (mesmo para NULL) para que o retorno
 * seja liberável por ofs_str_release. */
static char *case_map(const char *s, int up) {
    size_t n = slen(s);
    char *r = ofs_alloc((i64)(n + 1));
    for (size_t i = 0; i < n; i++) {
        char c = s[i];
        if (up && c >= 'a' && c <= 'z') c -= 32;
        else if (!up && c >= 'A' && c <= 'Z') c += 32;
        r[i] = c;
    }
    r[n] = 0;
    return r;
}

char *ofs_str_upper(const char *s) { return case_map(s, 1); }
char *ofs_str_lower(const char *s) { return case_map(s, 0); }

/* shortcut: índice fora da faixa devolve -1; conferir o comportamento do magma. */
i64 ofs_str_char_at(const char *s, i64 idx) {
    i64 n = (i64)slen(s);
    if (idx < 0 || idx >= n) return -1;
    return (unsigned char)s[idx];
}

i64 ofs_str_char_at_known(const char *s, i64 idx) { return ofs_str_char_at(s, idx); }

int32_t ofs_str_contains(const char *h, const char *n) {
    size_t hn = slen(h), nn = slen(n);
    for (size_t i = 0; i + nn <= hn; i++) {
        size_t j = 0;
        while (j < nn && h[i + j] == n[j]) j++;
        if (j == nn) return 1;
    }
    return 0;
}

/* ---------- matemática ---------- */

double ofs_sqrt(double x) { return __builtin_sqrt(x); }

/* shortcut: só expoente inteiro em int32; não-inteiro devolve NaN.
 * Upgrade: exp(e*log(b)) quando precisar de expoente fracionário. */
double ofs_pow(double b, double e) {
    if (!(e >= -2147483648.0 && e <= 2147483647.0) || e != (double)(int)e)
        return __builtin_nan("");
    int n = (int)e;
    unsigned m = n < 0 ? 0u - (unsigned)n : (unsigned)n;
    double r = 1;
    while (m) {
        if (m & 1) r *= b;
        b *= b;
        m >>= 1;
    }
    return n < 0 ? 1 / r : r;
}

/* ---------- arrays: {len, cap, elem_size, data} ---------- */

typedef struct { char *data; i64 len, cap, esz; } ofs_arr; /* mesma ordem do IR: data no offset 0 */

void ofs_array_nil(void) { fail("array nil"); __builtin_unreachable(); }

void ofs_array_oob(i64 idx, i64 len) {
    (void)idx; (void)len;
    fail("indice de array fora do limite");
    __builtin_unreachable();
}

void ofs_div_zero(const char *msg) { fail(msg ? msg : "divisao por zero"); __builtin_unreachable(); }

void *ofs_array_new(i64 cap, i64 esz) {
    ofs_arr *a = ofs_alloc(sizeof *a);
    if (cap < 1) cap = 4;
    if (esz < 1) esz = 8;
    a->len = 0; a->cap = cap; a->esz = esz;
    a->data = ofs_alloc(cap * esz);
    return a;
}

/* Ponteiros de get/pop ficam inválidos após push que cresce (igual ao realloc do magma). */
void ofs_array_free(void *p) {
    ofs_arr *a = p;
    if (!a) return;
    ofs_free(a->data);
    ofs_free(a);
}

i64 ofs_array_len(void *p) { return p ? ((ofs_arr *)p)->len : 0; }
i64 ofs_array_cap(void *p) { return p ? ((ofs_arr *)p)->cap : 0; }
i64 ofs_array_elem_size(void *p) { return p ? ((ofs_arr *)p)->esz : 8; }
void *ofs_array_data(void *p) { return p ? ((ofs_arr *)p)->data : 0; }

void ofs_array_push(void *p, const void *e) {
    ofs_arr *a = p;
    if (!a) ofs_array_nil();
    if (a->len == a->cap) {
        i64 nc = a->cap * 2;
        char *nd = ofs_alloc(nc * a->esz);
        memcpy(nd, a->data, (size_t)(a->len * a->esz));
        ofs_free(a->data);
        a->data = nd;
        a->cap = nc;
    }
    memcpy(a->data + a->len * a->esz, e, (size_t)a->esz);
    a->len++;
}

void *ofs_array_get(void *p, i64 idx) {
    ofs_arr *a = p;
    if (!a) ofs_array_nil();
    if (idx < 0 || idx >= a->len) ofs_array_oob(idx, a->len);
    return a->data + idx * a->esz;
}

void ofs_array_set(void *p, i64 idx, const void *e) {
    ofs_arr *a = p;
    if (!a) ofs_array_nil();
    if (idx < 0 || idx >= a->len) ofs_array_oob(idx, a->len);
    memcpy(a->data + idx * a->esz, e, (size_t)a->esz);
}

/* O elemento removido continua válido na memória (sem free). */
void *ofs_array_pop(void *p) {
    ofs_arr *a = p;
    if (!a) ofs_array_nil();
    if (a->len <= 0) fail("pop de array vazio");
    a->len--;
    return a->data + a->len * a->esz;
}
