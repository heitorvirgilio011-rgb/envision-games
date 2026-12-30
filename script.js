const menosMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Abertura: a luz segue o mouse, ou passeia sozinha ---------- */
const letreiro = document.querySelector('.letreiro');
const luz = document.getElementById('luz');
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
}
estreita.addEventListener('change', quebrar);
quebrar();

if (!menosMovimento) {
  let visivel = false;
  let ultimoMouse = -9999;
  const passear = (t) => {
    if (!visivel) return;
    if (t - ultimoMouse > 2500) iluminar(0.5 - 0.42 * Math.cos(t / 1800), 0.5 + 0.2 * Math.sin(t / 1100));
    requestAnimationFrame(passear);
  };
  new IntersectionObserver(([e]) => {
    const voltou = e.isIntersecting && !visivel;
    visivel = e.isIntersecting;
    if (voltou) requestAnimationFrame(passear);
  }).observe(letreiro);
  document.getElementById('abertura').addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = letreiro.getBoundingClientRect();
    ultimoMouse = performance.now();
    iluminar((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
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
const tela = palco.querySelector('canvas');
const ctx = tela.getContext('2d');
const mensagem = palco.querySelector('.msg');
const aviso = document.querySelector('.mini [role="status"]');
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
try { recorde = Number(localStorage.getItem('envision-recorde')) || 0; } catch { /* navegador sem armazenamento */ }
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

function simbolo(cx, cy, tamanho, giro) {
  ctx.save();
  ctx.translate(cx, cy);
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
  ctx.ellipse(cx, chao + 6, Math.max(10, 24 - y * 0.1), 5, 0, 0, Math.PI * 2);
  ctx.fill();
  pedras.forEach(pedra);
  const giro = y > 0 && !menosMovimento ? Math.min(noAr / DURACAO, 1) * Math.PI * 2 : 0;
  simbolo(cx, chao + 4 - ALTURA / 2 - y, ALTURA, giro);

  if (jogando) {
    simbolo(largura - 44, 44, 54, 0);
    ctx.fillStyle = '#071433';
    ctx.font = '700 36px "Chakra Petch", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(pontos), largura - 84, 56);
  }
}

function pular() { vy = PULO; noAr = 0; }

function comecar() {
  jogando = true;
  y = 0; pedras = []; proxima = 1; tempo = 0; pontos = 0;
  pular();
  mensagem.textContent = '';
  aviso.textContent = '';
  anterior = performance.now();
  requestAnimationFrame(quadro);
}

function terminar() {
  jogando = false;
  fimEm = performance.now();
  const novo = pontos > recorde;
  if (novo) {
    recorde = pontos;
    recordeTexto.textContent = recorde;
    try { localStorage.setItem('envision-recorde', recorde); } catch { /* segue sem salvar */ }
  }
  const total = `${pontos} ${pontos === 1 ? 'pedra' : 'pedras'}`;
  const texto = pontos >= PARTES.length * POR_PARTE ? `Símbolo completo! ${total}.` : novo ? `Novo recorde: ${total}!` : `Fim! ${total}.`;
  mensagem.textContent = `${texto} Toque ou aperte Espaço para tentar de novo`;
  aviso.textContent = texto;
  desenhar();
}

function quadro(agora) {
  if (!jogando) return;
  const dt = Math.min(Math.max(agora - anterior, 0) / 1000, 0.033);
  anterior = agora;
  tempo += dt;
  noAr += dt;

  vy -= GRAVIDADE * dt;
  y = Math.max(0, y + vy * dt);
  if (y === 0) vy = 0;

  const velocidade = Math.min(Math.min(320, largura * 0.75) + tempo * 9, 640, largura * 1.05);
  andou += velocidade * dt;
  proxima -= dt;
  if (proxima <= 0) {
    pedras.push({ x: largura, l: 22 + Math.random() * 18, a: 28 + Math.random() * 32, passou: false });
    proxima = 1 + Math.random() * 0.8;
  }

  const x = xDoE();
  for (const b of pedras) {
    b.x -= velocidade * dt;
    if (!b.passou && b.x + b.l < x) { b.passou = true; pontos += 1; }
    if (b.x < x + LARGURA - 9 && b.x + b.l > x + 9 && y < b.a - 8) { terminar(); return; }
  }
  pedras = pedras.filter((b) => b.x + b.l > 0);

  desenhar();
  requestAnimationFrame(quadro);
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
