#version 450
// Fragmento da malha 3D (gpu3d_vulkan): Lambert + ambiente, textura (set 0,
// binding 0) vezes a cor da draw. Mesmo resultado do gpu3d_gles: a difusa ja
// esta na direcao da luz (luz.xyz), entao max(dot(n, luz.xyz), 0) e a parcela difusa.
layout(location = 0) in vec3 v_nrm;
layout(location = 1) in vec2 v_uv;
layout(set = 0, binding = 0) uniform sampler2D u_tex;
layout(location = 0) out vec4 o_cor;
layout(push_constant) uniform Push {
    mat4 mvp;
    vec4 nc0;
    vec4 nc1;
    vec4 nc2;
    vec4 luz;
} pc;
void main() {
    vec3 n = normalize(v_nrm);
    float l = max(dot(n, pc.luz.xyz), 0.0);
    vec3 cor = vec3(pc.nc0.w, pc.nc1.w, pc.nc2.w);
    vec4 t = texture(u_tex, v_uv) * vec4(cor, 1.0);
    o_cor = vec4(t.rgb * (pc.luz.w + l), t.a);
}
