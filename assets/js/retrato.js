/* Luz do retrato da abertura, em WebGL2. O primeiro quadro é idêntico às fotos já iluminadas, então
   a troca não se percebe. Depois a faixa segue o ponteiro, o toque e a rolagem, e volta aos olhos.
   O desenho corre em um worker, que é este mesmo arquivo; em file://, onde não há worker, corre na
   página. A foto e os mapas (normal, relevo e luminância, um por quadrante) vêm de
   retrato-mapas.js como data:, o único jeito de virar textura também em file://. */
(function () {
  'use strict';

  var VERT = '#version 300 es\nin vec2 p;out vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  var FRAG = `#version 300 es
precision highp float;uniform sampler2D uCor,uMapa;uniform vec2 uPonteiro;uniform float uY;in vec2 uv;out vec4 o;
const float MEIA=.056,SUAVE=.010,CURVA=.10,AMB=.066,GANHO=2.9,APLAINA=.6,VAZA=.24;
float q(vec2 p,vec2 c){p=clamp(p,vec2(.0015),vec2(.9985));return texture(uMapa,(p+c)*.5).r;}
void main(){vec4 t=texture(uCor,uv);float a=t.a;vec3 foto=a>.003?t.rgb/a:vec3(0.);foto=pow(foto,vec3(2.2));
float h=q(uv,vec2(0.,1.)),bf=q(uv,vec2(1.,1.));
vec3 N;N.x=q(uv,vec2(0.))*2.-1.;N.y=q(uv,vec2(1.,0.))*2.-1.;N.z=sqrt(max(0.,1.-N.x*N.x-N.y*N.y));
// a faixa acompanha o relevo: curva-se sobre o rosto, como luz de fresta
float y=uv.y-uY-CURVA*(h-.56),d=abs(y)-MEIA;
float faixa=1.-smoothstep(-SUAVE,SUAVE,d),vaza=exp(-max(d,0.)*26.)*VAZA,centro=1.-smoothstep(0.,MEIA,abs(y));
vec3 luz=mix(vec3(.98,.88,.36),vec3(.95,.98,.9),pow(centro,.7));
float ndl=max(dot(N,normalize(vec3(uPonteiro.x*.6+.18,uPonteiro.y*.3-.05,.85))),0.);ndl=mix(1.,ndl*1.12,.8);
float lum=dot(foto,vec3(.3,.6,.1)),plano=mix(1.,.42/max(bf,.16),APLAINA*smoothstep(.02,.12,lum)),preto=smoothstep(0.,.03,lum);
vec3 cor=foto*AMB*vec3(.86,.93,1.08)+foto*plano*luz*(faixa*GANHO*mix(.8,1.,preto)+vaza)*ndl;
cor=1.-exp(-cor*1.18);cor=pow(cor,vec3(1./2.2));o=vec4(cor*a,a);}`;

  /* === o desenho ===
     Só conversa por mensagens, no worker ou na página. Recebe { largura }, { repouso,
     ponteiro } e { visivel }; avisa "vivo", "caiu" (a placa pode voltar) ou "desistiu". */
  function acender(tela, mapas, densidade, avisar) {
    var gl, locais = {}, fotos, perdas = 0, vivo, fim;
    var largura = 0, visivel = true, rodando, antes = 0, lentos = 0;
    var repouso = 0, ponteiro, ate = 0, y = null, px = 0, py = 0;
    var esperar = (n, f) => requestAnimationFrame(() => { n > 1 ? esperar(n - 1, f) : f(); });

    function desistir() { if (!fim) { fim = true; vivo = false; avisar('desistiu'); } }
    // vira ImageBitmap já pronto para a placa; uma <img> seria decodificada de novo ao virar textura
    function abrir(uri, alfa) {
      var b = Uint8Array.from(atob(uri.split(',')[1]), (c) => c.charCodeAt());
      return createImageBitmap(new Blob([b], { type: 'image/webp' }), { premultiplyAlpha: alfa, colorSpaceConversion: 'none' });
    }
    function dimensionar() {
      var l = Math.round(Math.min(largura * densidade, 1300)), a = Math.round(l * 1216 / 1200);
      if (l && (tela.width !== l || tela.height !== a)) { tela.width = l; tela.height = a; gl.viewport(0, 0, l, a); }
    }
    function textura(n, img, reduz) {
      var alvo = gl.TEXTURE_2D, regra = (qual, valor) => gl.texParameteri(alvo, qual, valor);
      gl.activeTexture(gl.TEXTURE0 + n);
      gl.bindTexture(alvo, gl.createTexture());
      gl.texImage2D(alvo, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      regra(gl.TEXTURE_MIN_FILTER, reduz ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      regra(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      regra(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (reduz) gl.generateMipmap(alvo);
    }
    function montar() {
      var programa = gl.createProgram();
      [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach((s) => {
        var x = gl.createShader(s[0]); gl.shaderSource(x, s[1]); gl.compileShader(x); gl.attachShader(programa, x);
      });
      gl.linkProgram(programa);
      // a compilação corre em paralelo; perguntar cedo demais faria esperar por ela
      esperar(3, () => {
        if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) { if (!gl.isContextLost()) desistir(); return; }
        gl.useProgram(programa);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        var p = gl.getAttribLocation(programa, 'p');
        gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
        ['uCor', 'uMapa', 'uPonteiro', 'uY'].forEach((n) => { locais[n] = gl.getUniformLocation(programa, n); });
        gl.uniform1i(locais.uCor, 0); gl.uniform1i(locais.uMapa, 1);
        textura(0, fotos[0], true);
        esperar(1, () => {
          textura(1, fotos[1], false);
          dimensionar();
          y = null; vivo = true;
          quadro(0);
          esperar(2, () => { if (vivo) avisar('vivo'); });
        });
      });
    }
    function quadro(agora) {
      rodando = false;
      if (!vivo || !visivel) { antes = 0; return; }
      var dt = antes ? Math.min(0.05, (agora - antes) / 1000) : 0.016;
      // quadro atrasado muitas vezes seguidas: menos pixels; no limite, volta às fotos
      if (antes && agora - antes > 34) { if (++lentos > 14) { lentos = 0; if (densidade > 0.8) { densidade *= 0.7; dimensionar(); } else { desistir(); return; } } } else if (lentos) lentos--;
      antes = agora;

      var solto = !ponteiro || performance.now() > ate;
      var ty = solto ? repouso : ponteiro.y, tx = solto ? 0 : ponteiro.px, tp = solto ? 0 : ponteiro.py;
      if (y === null) { y = repouso; px = py = 0; }
      var k = 1 - Math.exp(-(solto ? 5 : 9) * dt);
      y += (Math.min(1.1, Math.max(0.03, ty)) - y) * k; px += (tx - px) * k; py += (tp - py) * k;

      gl.uniform1f(locais.uY, y); gl.uniform2f(locais.uPonteiro, px, py);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (Math.abs(y - ty) + Math.abs(px - tx) > 0.0008 || !solto) pedir(); else antes = 0;
    }
    function pedir() { if (!rodando && vivo) { rodando = true; requestAnimationFrame(quadro); } }

    tela.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault(); vivo = false;
      if (++perdas > 1) desistir(); else avisar('caiu');
    });
    tela.addEventListener('webglcontextrestored', () => { if (!fim) montar(); });

    Promise.all([abrir(mapas.cor, 'premultiply'), abrir(mapas.mapas, 'none')]).then((imgs) => {
      fotos = imgs;
      gl = tela.getContext('webgl2', { antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
      if (gl) montar(); else desistir();
    }).catch(desistir);

    return (m) => {
      if (m.largura) { largura = m.largura; if (vivo) dimensionar(); }
      if (m.repouso !== undefined) repouso = m.repouso;
      if (m.ponteiro) { ponteiro = m.ponteiro; ate = performance.now() + 1200; }
      if (m.visivel !== undefined) visivel = m.visivel;
      pedir();
    };
  }

  /* === no worker === */
  if (typeof document === 'undefined') {
    var receber;
    self.onmessage = (ev) => {
      if (receber) { receber(ev.data); return; }
      importScripts('retrato-mapas.js');
      receber = acender(ev.data.tela, RETRATO_MAPAS, ev.data.densidade, (aviso) => postMessage(aviso));
      receber(ev.data);
    };
    return;
  }

  /* === na página === */
  var caixa = document.querySelector('[data-retrato]');
  if (!caixa || !window.createImageBitmap) return;

  // se a página caiu enquanto a luz ligava (pouca memória), não insiste nesta aba
  var MARCA = 'retrato-ligando';
  try { if (sessionStorage.getItem(MARCA)) return; sessionStorage.setItem(MARCA, '1'); } catch { /* segue sem a marca */ }
  var desmarcar = () => { try { sessionStorage.removeItem(MARCA); } catch { /* nada */ } };
  addEventListener('pagehide', desmarcar); // sair ou recarregar não é queda

  var OLHOS = 0.262;
  var tela = document.createElement('canvas'), densidade = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : 2);
  var falar = () => {}, visivel = true, mouse, operario;
  tela.setAttribute('aria-hidden', 'true');
  caixa.appendChild(tela);

  function ouvir(aviso) {
    caixa.toggleAttribute('data-vivo', aviso === 'vivo');
    if (aviso === 'vivo') setTimeout(desmarcar, 2000);
    if (aviso === 'desistiu') { falar = () => {}; tela.remove(); desmarcar(); if (operario) operario.terminate(); }
  }
  // a fresta fica parada na janela: ao rolar, a luz desce pelo rosto
  function posicao(comMouse) {
    var r = caixa.getBoundingClientRect(), m = { repouso: OLHOS + Math.max(0, scrollY) / r.height * 0.9 };
    if (comMouse && mouse) m.ponteiro = { y: (mouse.y - r.top) / r.height - 0.034, px: mouse.x / innerWidth * 2 - 1, py: mouse.y / innerHeight * 2 - 1 };
    return m;
  }
  var inicio = posicao(false);
  inicio.largura = caixa.clientWidth;

  if (window.Worker && tela.transferControlToOffscreen && location.protocol !== 'file:') {
    operario = new Worker('assets/js/retrato.js');
    operario.onmessage = (ev) => ouvir(ev.data);
    operario.onerror = () => ouvir('desistiu');
    inicio.tela = tela.transferControlToOffscreen();
    inicio.densidade = densidade;
    operario.postMessage(inicio, [inicio.tela]);
    falar = (m) => operario.postMessage(m);
  } else {
    var s = document.createElement('script');
    s.src = 'assets/js/retrato-mapas.js';
    s.onload = () => { falar = acender(tela, RETRATO_MAPAS, densidade, ouvir); falar(inicio); };
    s.onerror = () => ouvir('desistiu');
    document.head.appendChild(s);
  }

  ['pointerdown', 'pointermove'].forEach((tipo) => {
    addEventListener(tipo, (ev) => {
      if (!visivel || scrollY > innerHeight * 0.6) return;
      mouse = { x: ev.clientX, y: ev.clientY };
      var m = posicao(true);
      // o dedo que começa a rolar mais embaixo, sobre o nome e os botões, não leva a luz embora do rosto
      if (ev.pointerType !== 'touch' || m.ponteiro.y < 0.55) falar(m);
    });
  });
  addEventListener('scroll', () => { if (visivel) falar(posicao(false)); });
  addEventListener('resize', () => { var m = posicao(false); m.largura = caixa.clientWidth; falar(m); });
  new IntersectionObserver((e) => {
    visivel = e.pop().isIntersecting;
    var m = visivel ? posicao(false) : {}; // quem volta ao topo de uma vez não passou pela rolagem
    m.visivel = visivel;
    falar(m);
  }).observe(caixa);
})();
