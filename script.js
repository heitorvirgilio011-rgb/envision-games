const menosMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Abertura: a luz segue o mouse, ou passeia sozinha ---------- */
const letreiro = document.querySelector('.letreiro');
const luz = document.getElementById('luz');
const paisagem = document.getElementById('paisagem');
const estreita = matchMedia('(max-width: 760px)');

// No celular o nome quebra em duas linhas (ENVI / SION) para continuar gigante.
function quebrar() {
  letreiro.setAttribute('viewBox', estreita.matches ? '0 0 312 218' : '0 0 626 100');
  document.getElementById('linha2').setAttribute('transform', estreita.matches ? 'translate(-314 118)' : '');
  iluminar(0.5, 0.5);
}
function iluminar(x, y) { // de 0 a 1 dentro do letreiro
  const v = letreiro.viewBox.baseVal;
  luz.setAttribute('cx', x * v.width);
  luz.setAttribute('cy', y * v.height);
  // A paisagem anda um pouco ao contrário da luz e dá profundidade.
  const lado = (n) => 0.5 - Math.min(Math.max(n, 0), 1);
  paisagem.setAttribute('transform', `translate(${lado(x) * 50 - 31.3} ${lado(y) * 20 - 8.75}) scale(1.1)`);
}
estreita.addEventListener('change', quebrar);
quebrar();

let pausada = false; // vale para a luz e para o cenário parado do minijogo
const pausar = document.getElementById('pausar');
pausar.hidden = menosMovimento; // já começa parada
pausar.addEventListener('click', () => {
  pausada = !pausada;
  pausar.setAttribute('aria-pressed', String(pausada));
  document.dispatchEvent(new CustomEvent('pausa'));
});

if (!menosMovimento) {
  const RAIO = 130;
  const suave = (v) => { const c = Math.min(Math.max(v, 0), 1); return c * c * (3 - 2 * c); };
  let visivel = false;
  let rodando = false;
  let inicio = 0;
  let antes = 0;
  let ultimoMouse = -9999;
  let mouse = [0.5, 0.5];
  let lugar = [0.5, 0.5];
  luz.setAttribute('r', 1); // letras brancas até o impacto

  const passear = (t) => {
    rodando = visivel && !pausada;
    if (!rodando) return;
    if (!inicio) inicio = t;
    const dt = Math.min((t - antes) / 1000, 0.05);
    antes = t;
    // Quando a última letra cai, a paisagem estoura no nome inteiro e depois fecha no foco de luz.
    const idade = (t - inicio) / 1000;
    luz.setAttribute('r', 1 + 520 * suave((idade - 0.85) / 0.35) - (521 - RAIO) * suave((idade - 1.7) / 1.5));
    const alvo = t - ultimoMouse < 2500 ? mouse : [0.5 - 0.42 * Math.cos(t / 1800), 0.5 + 0.2 * Math.sin(t / 1100)];
    const passo = 1 - Math.exp(-dt * 7);
    lugar = lugar.map((v, i) => v + (alvo[i] - v) * passo);
    iluminar(...lugar);
    requestAnimationFrame(passear);
  };
  const ligar = () => { if (!rodando && visivel && !pausada) { rodando = true; requestAnimationFrame(passear); } };
  document.addEventListener('pausa', ligar);
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; ligar(); }).observe(letreiro);
  document.getElementById('abertura').addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = letreiro.getBoundingClientRect();
    ultimoMouse = performance.now();
    mouse = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  });

  /* ---------- Partes da página que entram quando chegam na tela ---------- */
  const entrada = new IntersectionObserver((lista) => lista.forEach((e) => {
    if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
    e.target.classList.replace('espera', 'entrou');
    entrada.unobserve(e.target);
  }), { rootMargin: '0px 0px -18% 0px' });
  document.querySelectorAll('.intro, .par, .historia, .contato').forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight) return; // já está à vista: não pisca
    el.classList.add('espera');
    entrada.observe(el);
  });
}

/* ---------- Minijogo: pular as pedras ---------- */
// As seis partes do símbolo, na ordem em que acendem (como se a fita fosse desenhada).
const PARTES = [
  ['#ffffff', 'M0 119.6 103.6 59.8V20.6L0 80.4Z'],
  ['#a6c8ff', 'M-103.6 59.8-69.6 40.2 0 80.4V119.6Z'],
  ['#d3e5ff', 'M-103.6-59.8-69.6-40.2V40.2L-103.6 59.8Z'],
  ['#ffffff', 'M-103.6-59.8 0-119.6V-80.4L-69.6-40.2Z'],
  ['#a6c8ff', 'M0-119.6 103.6-59.8V-50H52.6L0-80.4Z'],
  ['#ffffff', 'M-69.6 20.55 52.6-50H103.6V-40.2L-52.6 50-69.6 40.2Z'],
].map(([cor, d]) => ({ cor, forma: new Path2D(d) }));
const ACESA = '#ffd23f';
const POR_PARTE = 5; // pedras para acender cada parte
const acesas = () => Math.min(PARTES.length, Math.floor(pontos / POR_PARTE));

document.getElementById('jogar').addEventListener('click', () => palco.focus({ preventScroll: true }));
const palco = document.querySelector('.palco');
const calmo = document.getElementById('calmo');
const tela = palco.querySelector('canvas');
const ctx = tela.getContext('2d');
const mensagem = palco.querySelector('.msg');
const avisoJogo = document.querySelector('.mini [role="status"]');
const recordeTexto = document.querySelector('.recorde strong');

const GRAVIDADE = 2000;
const PULO = 680;
const LARGURA = 48;
const ALTURA = 56;
const TERRA = 54;    // altura do chão desenhado
const DURACAO = (2 * PULO) / GRAVIDADE;

let jogando = false;
let largura = 0;
let chao = 0;
let y = 0;           // altura do símbolo acima do chão
let vy = 0;
let noAr = 0;        // segundos desde o pulo, para o giro
let pedras = [];
let proxima = 0;     // segundos até a próxima pedra
let tempo = 0;
let andou = 0;       // distância, para o cenário correr
let pontos = 0;
let anterior = 0;
let fimEm = -9999;
let recorde = 0;
let relogio = 0;     // tempo do cenário: nuvens e símbolo esperando
let amassa = 0;      // de 1 a 0 depois de cair no chão
let pulso = 0;       // de 1 a 0 depois de cada ponto
let faiscas = [];    // poeira, estilhaços e brilho
let palcoVisivel = false;
let rodandoJogo = false;
if (podeGuardar()) recorde = Number(memoria.ler('envision-recorde')) || 0;
recordeTexto.textContent = recorde;

const xDoE = () => Math.min(170, largura * 0.12);

function ajustar() {
  const escala = devicePixelRatio || 1;
  largura = tela.clientWidth;
  chao = tela.clientHeight - TERRA;
  tela.width = Math.round(largura * escala);
  tela.height = Math.round(tela.clientHeight * escala);
  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  if (!jogando && !pedras.length) pedras = [{ x: largura * 0.48, l: 34, a: 40 }, { x: largura * 0.8, l: 26, a: 52 }];
  desenhar();
}

function forma(cor, ...p) {
  ctx.fillStyle = cor;
  ctx.beginPath();
  for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.fill();
}

// Repete um desenho pela largura toda, andando mais devagar quanto mais longe.
function repetir(passo, ritmo, desenho) {
  const desvio = menosMovimento ? 0 : (andou * ritmo) % passo;
  for (let x = -desvio; x < largura + passo; x += passo) desenho(x);
}

function montanha(x, base, l, a) {
  forma('#8f86b8', x - l, base, x, base - a, x + l * 0.25, base);
  forma('#6d6499', x, base - a, x + l, base, x + l * 0.25, base);
  forma('#ffffff', x - l * 0.28, base - a * 0.72, x, base - a, x + l * 0.28, base - a * 0.72, x + l * 0.07, base - a * 0.64);
}

function arvore(x) {
  ctx.fillStyle = '#6b4636';
  ctx.fillRect(x - 4, chao - 34, 8, 36);
  for (const [dx, dy, r, cor] of [[-14, -38, 22, '#b9553f'], [14, -44, 24, '#cb6248'], [0, -60, 20, '#dd7556']]) {
    ctx.fillStyle = cor;
    ctx.beginPath();
    ctx.ellipse(x + dx, chao + dy, r, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function pedra(b) {
  const t = 9; // topo em perspectiva, como um bloco
  const topo = chao - b.a;
  forma('#4a4374', b.x, chao, b.x, topo + t, b.x + b.l / 2, topo + t * 2, b.x + b.l / 2, chao + t);
  forma('#322c57', b.x + b.l, chao, b.x + b.l, topo + t, b.x + b.l / 2, topo + t * 2, b.x + b.l / 2, chao + t);
  forma('#8078b0', b.x, topo + t, b.x + b.l / 2, topo, b.x + b.l, topo + t, b.x + b.l / 2, topo + t * 2);
}

function nuvem(x, alto, s) {
  ctx.fillStyle = 'rgba(255,255,255,.82)';
  ctx.fillRect(x, alto, 92 * s, 16 * s);
  ctx.fillRect(x + 18 * s, alto - 14 * s, 46 * s, 16 * s);
  ctx.fillStyle = 'rgba(178,222,240,.9)';
  ctx.fillRect(x + 10 * s, alto + 16 * s, 70 * s, 6 * s);
}
function nuvens() {
  const volta = largura + 240;
  for (let i = 0; i * 300 < volta; i += 1) {
    const x = (i * 300 + 80 - relogio * (9 + (i % 3) * 5) - (menosMovimento ? 0 : andou * 0.04)) % volta;
    nuvem((x < 0 ? x + volta : x) - 140, chao * (0.2 + (i % 3) * 0.13), 0.7 + (i % 2) * 0.4);
  }
}

function soltar(n, x, alto, cores, forca) {
  if (menosMovimento) return;
  for (let i = 0; i < n; i += 1) {
    const a = Math.PI * (1 + Math.random()); // sempre para cima
    const f = forca * (0.4 + Math.random() * 0.6);
    faiscas.push({ x, y: alto, vx: Math.cos(a) * f, vy: Math.sin(a) * f, t: 4 + Math.random() * 6, vida: 1, cor: cores[i % cores.length] });
  }
}
function andarFaiscas(dt, arrasto) {
  for (const f of faiscas) { f.vy += 700 * dt; f.x += (f.vx - arrasto) * dt; f.y = Math.min(f.y + f.vy * dt, chao + 6); f.vida -= dt * 1.7; }
  faiscas = faiscas.filter((f) => f.vida > 0);
}

function simbolo(cx, cy, tamanho, giro, achata = 0) {
  ctx.save();
  ctx.translate(cx, cy + (achata * tamanho) / 2);
  ctx.scale(1 + achata, 1 - achata);
  ctx.rotate(giro);
  ctx.scale(tamanho / 239.2, tamanho / 239.2);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 26;
  ctx.strokeStyle = '#071433';
  PARTES.forEach((p) => ctx.stroke(p.forma));
  PARTES.forEach((p, i) => { ctx.fillStyle = i < acesas() ? ACESA : p.cor; ctx.fill(p.forma); });
  ctx.restore();
}

function desenhar() {
  const alto = chao + TERRA;
  const ceu = ctx.createLinearGradient(0, 0, 0, chao);
  ceu.addColorStop(0, '#3fb2e6');
  ceu.addColorStop(1, '#c4eef5');
  ctx.fillStyle = ceu;
  ctx.fillRect(0, 0, largura, alto);

  nuvens();
  const mar = chao - 34;
  repetir(520, 0.08, (x) => { montanha(x + 120, mar, 90, 120); montanha(x + 350, mar, 70, 78); });
  ctx.fillStyle = '#2aa3d6';
  ctx.fillRect(0, mar, largura, 40);
  repetir(330, 0.4, (x) => arvore(x + 210));
  ctx.fillStyle = '#5fae3c';
  ctx.fillRect(0, chao, largura, TERRA);
  ctx.fillStyle = '#7cc850';
  ctx.fillRect(0, chao, largura, 8);
  repetir(120, 1, (x) => { ctx.fillStyle = '#4c9430'; ctx.fillRect(x + 20, chao + 24, 34, 5); ctx.fillRect(x + 84, chao + 38, 20, 5); });

  // sombra e símbolo
  const cx = xDoE() + LARGURA / 2;
  ctx.fillStyle = 'rgba(7,20,51,.28)';
  ctx.beginPath();
  // Esperando a pessoa começar, o símbolo dá pulinhos no lugar.
  const salto = jogando || pedras.some((b) => 'passou' in b) ? 0 : Math.abs(Math.sin(relogio * 3)) * 12;
  ctx.ellipse(cx, chao + 6, Math.max(10, 24 - (y + salto) * 0.1), 5, 0, 0, Math.PI * 2);
  ctx.fill();
  pedras.forEach(pedra);
  const giro = y > 0 && !menosMovimento ? Math.min(noAr / DURACAO, 1) * Math.PI * 2 : 0;
  simbolo(cx, chao + 4 - ALTURA / 2 - y - salto, ALTURA, giro, amassa * 0.22);
  for (const f of faiscas) {
    ctx.globalAlpha = Math.min(1, f.vida * 1.6);
    ctx.fillStyle = f.cor;
    ctx.fillRect(f.x - f.t / 2, f.y - f.t / 2, f.t, f.t);
  }
  ctx.globalAlpha = 1;

  if (jogando) {
    simbolo(largura - 44, 44, 54 + pulso * 8, 0);
    ctx.fillStyle = '#071433';
    ctx.font = `700 ${36 + pulso * 12}px "Chakra Petch", sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(String(pontos), largura - 84, 56);
  }
}

const POEIRA = ['#7cc850', '#d9f2c4', '#5fae3c'];
function pular() { vy = PULO; noAr = 0; amassa = 0; soltar(6, xDoE() + LARGURA / 2, chao, POEIRA, 150); }

function comecar() {
  jogando = true;
  y = 0; pedras = []; faiscas = []; pulso = 0; proxima = 1; tempo = 0; pontos = 0;
  pular();
  mensagem.textContent = '';
  avisoJogo.textContent = '';
  ligarJogo();
}

function terminar() {
  jogando = false;
  fimEm = performance.now();
  if (!menosMovimento) {
    soltar(26, xDoE() + LARGURA / 2 + 10, chao - y - ALTURA / 2, ['#ffffff', '#a6c8ff', '#d3e5ff', '#8078b0', ACESA], 420);
    tela.animate({ transform: ['none', 'translate(-9px,5px)', 'translate(7px,-4px)', 'translate(-4px,2px)', 'none'] }, 280);
  }
  const novo = pontos > recorde;
  if (novo) {
    recorde = pontos;
    recordeTexto.textContent = recorde;
    if (podeGuardar()) memoria.gravar('envision-recorde', recorde);
  }
  const total = `${pontos} ${pontos === 1 ? 'pedra' : 'pedras'}`;
  const texto = pontos >= PARTES.length * POR_PARTE ? `Símbolo completo! ${total}.` : novo ? `Novo recorde: ${total}!` : `Fim! ${total}.`;
  mensagem.textContent = `${texto} Toque ou aperte Espaço para tentar de novo`;
  avisoJogo.textContent = texto;
  desenhar();
}

// Fora da partida o cenário continua vivo, se estiver na tela e a pessoa não tiver pausado.
const cenarioVivo = () => palcoVisivel && !pausada && !menosMovimento;
function ligarJogo() {
  if (rodandoJogo || !(jogando || cenarioVivo())) return;
  rodandoJogo = true;
  anterior = performance.now();
  requestAnimationFrame(quadro);
}

function quadro(agora) {
  rodandoJogo = jogando || cenarioVivo();
  if (!rodandoJogo) return;
  const dt = Math.min(Math.max(agora - anterior, 0) / 1000, 0.033);
  anterior = agora;
  if (!menosMovimento) {
    relogio += dt;
    amassa = Math.max(0, amassa - dt * 6);
    pulso = Math.max(0, pulso - dt * 4);
  }
  if (jogando) partida(dt);
  else andarFaiscas(dt, 0);
  desenhar();
  requestAnimationFrame(quadro);
}

function partida(dt) {
  tempo += dt;
  noAr += dt;

  vy -= GRAVIDADE * dt;
  const caindo = y > 0;
  y = Math.max(0, y + vy * dt);
  if (caindo && y === 0 && !menosMovimento) { amassa = 1; soltar(9, xDoE() + LARGURA / 2, chao, POEIRA, 190); }
  if (y === 0) vy = 0;

  const velocidade = Math.min(Math.min(320, largura * 0.75) + tempo * 9, 640, largura * 1.05) * (calmo.checked ? 0.75 : 1);
  andou += velocidade * dt;
  andarFaiscas(dt, velocidade * 0.6);
  proxima -= dt;
  if (proxima <= 0) {
    pedras.push({ x: largura, l: 22 + Math.random() * 18, a: 28 + Math.random() * 32, passou: false });
    proxima = 1 + Math.random() * 0.8;
  }

  const x = xDoE();
  for (const b of pedras) {
    b.x -= velocidade * dt;
    if (!b.passou && b.x + b.l < x) {
      b.passou = true;
      const antes = acesas();
      pontos += 1;
      if (!menosMovimento) pulso = 1;
      if (acesas() > antes) soltar(22, x + LARGURA / 2, chao - y - ALTURA / 2, [ACESA, '#ffffff'], 360);
    }
    if (b.x < x + LARGURA - 9 && b.x + b.l > x + 9 && y < b.a - 8) { terminar(); return; }
  }
  pedras = pedras.filter((b) => b.x + b.l > 0);
}

function acao() {
  if (!jogando) {
    if (performance.now() - fimEm > 400) comecar(); // evita recomeçar sem querer
  } else if (y === 0) {
    pular();
  }
}

palco.addEventListener('pointerdown', (e) => { if (e.button === 0) acao(); });
palco.addEventListener('keydown', (e) => {
  if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  if (!e.repeat) acao();
});
// Leitores de tela acionam o botão só com "click", sem toque nem tecla.
palco.addEventListener('click', (e) => { if (e.detail === 0 && e.pointerType !== 'touch' && !jogando) acao(); });

new ResizeObserver(ajustar).observe(tela);
new IntersectionObserver(([e]) => { palcoVisivel = e.isIntersecting; ligarJogo(); }).observe(palco);
document.addEventListener('pausa', ligarJogo);
document.addEventListener('escolha-cookies', () => {
  if (podeGuardar()) { if (recorde) memoria.gravar('envision-recorde', recorde); } else { recorde = 0; recordeTexto.textContent = 0; }
});
