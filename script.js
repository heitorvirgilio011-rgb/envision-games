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
const TERRA = 48;    // altura do chão: um bloco de 16, ampliado 3 vezes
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
  L = Math.ceil(largura / P);
  A = Math.ceil(tela.clientHeight / P);
  C = A - TERRA / P;
  for (const t of [fundo, cena]) { t.canvas.width = L; t.canvas.height = A; }
  tela.width = Math.round(largura * escala);
  tela.height = Math.round(tela.clientHeight * escala);
  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  if (!jogando && !pedras.length) pedras = [obstaculo('rocha', largura * 0.48), obstaculo('guardiao', largura * 0.8)];
  desenhar();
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

/* ---------- Céu do minijogo: dia, tarde e noite, conforme os pontos ---------- */
const CEUS = [
  { alto: [63, 178, 230], baixo: [196, 238, 245], mar: [42, 163, 214], sombra: 0 },
  { alto: [232, 122, 92], baixo: [255, 214, 150], mar: [158, 84, 142], sombra: 0.16 },
  { alto: [16, 32, 92], baixo: [74, 98, 178], mar: [32, 62, 138], sombra: 0.42 },
];
const POR_CEU = 12; // pedras até o céu mudar
let hora = 0;       // anda aos poucos até o céu certo
function corDoCeu(parte) {
  const i = Math.floor(hora) % CEUS.length;
  const f = hora % 1;
  const a = CEUS[i][parte];
  const b = CEUS[(i + 1) % CEUS.length][parte];
  if (parte === 'sombra') return a + (b - a) * f;
  return a.map((v, n) => v + (b[n] - v) * f);
}

/* ---------- Sons feitos na hora pelo navegador, só se a pessoa ligar ---------- */
const som = document.getElementById('som');
let audio = null;
som.addEventListener('change', () => {
  if (som.checked && !audio && window.AudioContext) audio = new AudioContext();
  if (som.checked && audio) { audio.resume(); tocar(520, 780, 0.12); }
});
function tocar(de, ate, dura, tipo = 'triangle', volume = 0.12) {
  if (!audio || !som.checked) return;
  const t = audio.currentTime;
  const nota = audio.createOscillator();
  const ganho = audio.createGain();
  nota.type = tipo;
  nota.frequency.setValueAtTime(de, t);
  nota.frequency.exponentialRampToValueAtTime(ate, t + dura);
  ganho.gain.setValueAtTime(volume, t);
  ganho.gain.exponentialRampToValueAtTime(0.001, t + dura);
  nota.connect(ganho).connect(audio.destination);
  nota.start(t);
  nota.stop(t + dura);
}

/* ---------- Pixel art: tudo é desenhado pequeno, em blocos de 16, e ampliado 3 vezes ---------- */
const P = 3;
const novaTela = (l, a) => { const t = document.createElement('canvas'); t.width = Math.max(1, l); t.height = Math.max(1, a); return t.getContext('2d'); };
const fundo = novaTela(1, 1);    // céu, sol e nuvens
const cena = novaTela(1, 1);     // cenário, obstáculos e aura
let L = 1;    // largura em pixels de arte
let A = 1;    // altura
let C = 1;    // linha do chão
const sorteio = (i, n = 1) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5; return v - Math.floor(v); };
function quad(t, cor, x, alto, l = 1, a = 1) { t.fillStyle = cor; t.fillRect(Math.round(x), Math.round(alto), Math.round(l), Math.round(a)); }

// Monta uma figura guardada, para não refazer pixel por pixel a cada quadro.
function figura(l, a, desenho, contorno) {
  const t = novaTela(l + 2, a + 2);
  t.translate(1, 1);
  desenho(t);
  if (!contorno) return t.canvas;
  const f = novaTela(l + 2, a + 2);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) f.drawImage(t.canvas, dx, dy);
  f.globalCompositeOperation = 'source-in';
  f.fillStyle = contorno;
  f.fillRect(0, 0, l + 2, a + 2);
  f.globalCompositeOperation = 'source-over';
  f.drawImage(t.canvas, 0, 0);
  return f.canvas;
}
const CORES = { o: '#241f45', d: '#40386f', m: '#625a9b', l: '#8b82c6', w: '#cbc5f5', c: '#7df3ff', g: '#5fae3c', y: '#ffd23f', a: '#f09a1c', b: '#fff3b8', k: '#4a2c08' };
const deLetras = (linhas, contorno) => figura(linhas[0].length, linhas.length, (t) => linhas.forEach((linha, j) => [...linha].forEach((c, i) => { if (CORES[c]) quad(t, CORES[c], i, j); })), contorno);
function por(t, fig, x, pe, inverter) { // x à esquerda, pe na linha de baixo
  const px = Math.round(x) - 1;
  const py = Math.round(pe) - fig.height + 1;
  if (!inverter) { t.drawImage(fig, px, py); return; }
  t.save(); t.translate(px + fig.width, py); t.scale(-1, 1); t.drawImage(fig, 0, 0); t.restore();
}

const ROCHA = [
  '......oooo......',
  '....oolwwloo....',
  '...olwwwllmdo...',
  '..olwwlllmmmdo..',
  '..olwllllmmmdo..',
  '.olwllllmmmmddo.',
  '.olllllmmommddo.',
  '.ollllmmmodmddo.',
  'olwllmmmmmoddddo',
  'olllmmommmmodddo',
  'ollmmmdommmmdddo',
  'ollmmmmdommddddo',
  'olmmmmmmmmdddddo',
  'olmgmmdmmddddgdo',
  'oggggmddddddgggo',
  'oooooooooooooooo'];
const PEDRINHA = [
  '....oooo....',
  '..oolwlmoo..',
  '.olwwllmmdo.',
  '.olwlllmmdo.',
  'olwlllmmmddo',
  'ollllmmommdo',
  'olllmmmodddo',
  'ollmmmmmdddo',
  'olmgmdmmdddo',
  'ogggddddddgo',
  'oooooooooooo'];
const GUARDIAO = [ // duas peças de 16, uma em cima da outra
  '.oooooooooooooo.',
  '.owwwwwwwwwlmdo.',
  '.olllllllllmmdo.',
  '.oooooooooooooo.',
  '..owllmmmmmddo..',
  '..olccmmmccddo..',
  '..olccmmmccddo..',
  '..ollmmddmmddo..',
  '..ollmmddmmddo..',
  '..olmooooooddo..',
  '..olmocococddo..',
  '..olmooooooddo..',
  '..ollmmmmmmddo..',
  '..oooooooooooo..',
  '..owllmmmmmddo..',
  '..ollmmmmmmddo..',
  '..ollmommmmddo..',
  '..olmmommmmddo..',
  '..oooooooooooo..',
  '..owllmmmommdo..',
  '..olmmmmmommdo..',
  '..olmmmmommddo..',
  '..oooooooooooo..',
  '..owlmmmmmmddo..',
  '..ogmmmmmmmddo..',
  '..oggmmmmmmddo..',
  '.oooooooooooooo.',
  '.owwllllllmmmdo.',
  '.olgglmmmmmmddo.',
  '.oggggmmmmddggo.',
  '.oooooooooooooo.'];
const FLUTUANTE = [
  '....oooooooo....',
  '..oolwwwwllloo..',
  '.olwwwlllllmmdo.',
  'olwwlllllmmmmmdo',
  'olwllllccmmmmmdo',
  'olllllcoocmmmddo',
  'ollllcoccocmmddo',
  'olllmmcoocmmdddo',
  'ollmmmmccmmmdddo',
  '.olmmmmmmmmdddo.',
  '..oolmmmmmddoo..',
  '....olmmmddo....',
  '.....olmddo.....',
  '......omdo......',
  '.......oo.......'];
const CRISTAL = [
  '....k....',
  '...kbk...',
  '..kbyak..',
  '.kbbyaak.',
  'kbbbyaaak',
  'kbbyyaaak',
  '.kbyyaak.',
  '..kyyak..',
  '...kyk...',
  '....k....'];
const CLARO = '#f1edff'; // contorno claro: o obstáculo aparece bem de dia e de noite
const FIG = { rocha: deLetras(ROCHA, CLARO), pedrinha: deLetras(PEDRINHA, CLARO), guardiao: deLetras(GUARDIAO, CLARO), flutuante: deLetras(FLUTUANTE, CLARO), cristal: deLetras(CRISTAL, '#fffbe6') };

// Área que machuca, em pixels de tela, sempre um pouco menor que o desenho.
const TIPOS = {
  rocha: { l: 42, a: 42, base: 0 },
  pedrinha: { l: 30, a: 30, base: 0 },
  dupla: { l: 63, a: 30, base: 0 },
  guardiao: { l: 36, a: 88, base: 0 },
  flutuante: { l: 42, a: 42, base: 75 },
};
const obstaculo = (tipo, x) => ({ tipo, x, ...TIPOS[tipo] });

function pedra(b) {
  const x = b.x / P;
  if (b.tipo === 'dupla') { por(cena, FIG.pedrinha, x + 10, C, true); por(cena, FIG.pedrinha, x - 1, C); return; }
  if (b.tipo !== 'flutuante') { por(cena, FIG[b.tipo], x - (b.tipo === 'guardiao' ? 2 : 1), C); return; }
  quad(cena, 'rgba(20,16,50,.35)', x + 1, C + 1, 12, 2);
  for (let i = 0; i < 6; i += 1) { // energia que segura a pedra no ar
    const d = (relogio * 14 + i * 3) % 18;
    quad(cena, i % 2 ? '#7df3ff' : '#ffffff', x + 7 + Math.round((sorteio(i) - 0.5) * (11 - d * 0.5)), C - 25 + d, d < 9 ? 2 : 1, 2);
  }
  por(cena, FIG.flutuante, x - 1, C - 25);
}

// Copa, moita e nuvem: bolas de pixels com luz vinda da esquerda de cima.
function bolas(t, lista, tons, semente, piso = 999) {
  for (const [cx, cy, rx, ry] of lista) {
    for (let j = -ry; j <= ry; j += 1) for (let i = -rx; i <= rx; i += 1) {
      if ((i / rx) ** 2 + (j / ry) ** 2 > 1 || cy + j > piso) continue;
      const luz = (i / rx) * 0.45 + (j / ry) * 0.85 + (sorteio(i * 7 + cx, j * 3 + semente) - 0.5) * 0.5;
      quad(t, tons[luz < -0.5 ? 0 : luz < 0.1 ? 1 : luz < 0.6 ? 2 : 3], cx + i, cy + j);
    }
  }
}
const FOLHAS = [['#f0a07a', '#d96b4c', '#b44c39', '#84322f'], ['#f7bd78', '#e58a4a', '#c2633a', '#8c3f30'], ['#a8e06c', '#69b548', '#458f3c', '#2c6636']];
// Tufo de folhas: borda recortada, luz em cima à esquerda, sombra embaixo e folhinhas marcadas.
function tufo(t, cx, cy, rx, ry, tons, semente) {
  for (let j = -ry - 1; j <= ry + 1; j += 1) for (let i = -rx - 1; i <= rx + 1; i += 1) {
    const ang = Math.atan2(j / ry, i / rx);
    const borda = 1 + Math.sin(ang * 7 + semente) * 0.1;
    const dist = Math.hypot(i / rx, j / ry);
    if (dist > borda) continue;
    const luz = -(i / rx) * 0.5 - (j / ry) * 0.9;
    let tom = luz > 0.55 ? 0 : luz > 0.08 ? 1 : luz > -0.5 ? 2 : 3;
    const folha = (i + (Math.floor(j / 3) % 2) * 2 + semente + 40) % 5;
    if (j % 3 === 0 && folha === 0 && tom > 0) tom -= 1;
    if (j % 3 === 1 && folha === 1 && tom < 3) tom += 1;
    quad(t, tons[tom], cx + i, cy + j);
  }
}
function tronco(t, x, alto, pe) {
  for (let j = alto; j < pe; j += 1) {
    const raiz = Math.max(0, j - pe + 5);
    const x0 = x - 3 - raiz + Math.round(Math.sin(j * 0.16) * 1.2);
    const l = 6 + raiz * 2;
    quad(t, '#6b4432', x0, j, l); quad(t, '#a2714f', x0, j, 2); quad(t, '#472a26', x0 + l - 2, j, 2);
    if (j % 5 === 0) quad(t, '#472a26', x0 + 2, j, 2);
  }
}
const galho = (t, x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 0; k <= n; k += 1) { const x = x0 + (x1 - x0) * k / n; const y1b = y0 + (y1 - y0) * k / n; quad(t, '#8a5b41', x, y1b, 2, 1); quad(t, '#472a26', x, y1b + 1, 2, 1); } };
const frondosa = (tons, semente) => figura(52, 58, (t) => {
  const v = (n) => Math.round((sorteio(semente, n) - 0.5) * 4);
  // folhas de trás, na sombra
  for (const [x, y1, a, b] of [[14, 24, 11, 8], [38, 23, 11, 8], [26, 13, 14, 10], [26, 27, 14, 8]]) tufo(t, x, y1, a, b, [tons[2], tons[2], tons[3], tons[3]], semente);
  tronco(t, 26, 28, 58);
  galho(t, 25, 38, 13, 29); galho(t, 27, 36, 39, 28); galho(t, 26, 32, 27, 22);
  // tufos da frente, de baixo para cima
  for (const [x, y1, a, b] of [[9, 26, 8, 6], [43, 25, 8, 6], [19, 28, 7, 5], [34, 28, 7, 5], [13, 17, 9, 7], [39, 16, 9, 7], [27, 20, 9, 6], [20, 9, 9, 6], [33, 8, 9, 6]]) tufo(t, x + v(x), y1 + v(y1 + 50), a, b, tons, semente + x);
}, tons[4]);
const pinheiro = figura(34, 62, (t) => {
  tronco(t, 17, 48, 62);
  for (let n = 5; n >= 0; n -= 1) { // saias de galhos, a de cima cobre a de baixo
    const topo = n * 8;
    const alto = 14;
    for (let j = 0; j < alto; j += 1) {
      const l = Math.round((j / alto) * (6 + n * 2) + 1);
      for (let i = -l; i <= l; i += 1) {
        if (j > alto - 4 && (i + n * 2 + 60) % 4 >= alto - j) continue; // pontas caídas
        const luz = i / l + (j / alto) * 0.7;
        quad(t, luz < -0.45 ? '#8ccf7a' : luz < 0.15 ? '#4e9e5c' : luz < 0.8 ? '#2f7550' : '#1f5443', 17 + i, topo + j);
      }
    }
  }
}, '#12343a');
const palmeira = figura(48, 54, (t) => {
  for (let j = 12; j < 54; j += 1) { // tronco inclinado, com anéis
    const x = 27 - Math.round(((j - 12) / 42) ** 1.6 * 9);
    quad(t, j % 4 === 0 ? '#6b4432' : '#a87a4f', x, j, 4); quad(t, '#d6a873', x, j); quad(t, '#6b4432', x + 3, j);
  }
  for (const [dx, sobe, cai, fundo2] of [[-21, 1, 10, 1], [21, 1, 10, 1], [-17, 7, 3, 0], [18, 7, 3, 0], [-11, 2, 17, 0], [13, 2, 17, 0], [3, 10, -9, 1]]) {
    const n = Math.abs(dx) + 4;
    for (let k = 0; k <= n; k += 1) {
      const f = k / n;
      const x = 28 + dx * f;
      const y1 = 12 - Math.sin(f * Math.PI * 0.9) * sobe + f * f * cai;
      const l = Math.round(Math.sin(f * Math.PI * 0.85 + 0.3) * 4);
      quad(t, fundo2 ? '#2f7550' : '#458f3c', x, y1, 2, l + (k % 2)); quad(t, fundo2 ? '#4e9e5c' : '#a8e06c', x, y1, 2, 1);
    }
  }
  for (const [x, j] of [[25, 13], [30, 14], [27, 16]]) { quad(t, '#5a3a2e', x, j, 3, 3); quad(t, '#a2714f', x, j); }
}, '#17403a');
const OUTONO = [['#ffb48a', '#e8744f', '#c04c3b', '#8c3034', '#451a2a'], ['#ffd98a', '#f09c48', '#cc6a36', '#93422f', '#4a2028'], ['#c4ee7c', '#74bf4c', '#46913f', '#2a6539', '#173a30']];
const ARVORES = [frondosa(OUTONO[0], 1), frondosa(OUTONO[1], 4), pinheiro, frondosa(OUTONO[2], 7), palmeira];
const MOITA = figura(16, 10, (t) => bolas(t, [[4, 7, 4, 4], [11, 7, 4, 4], [8, 5, 5, 5]], FOLHAS[2], 3, 9), '#1f4a2c');
const NUVENS = [0, 1, 2].map((n) => figura(48, 16, (t) => bolas(t, [[9, 12, 9, 5], [38, 12, 9, 5], [19, 9, 10 + n, 8], [30, 11 - n, 9, 7], [24, 12, 20, 4]], ['#ffffff', '#ffffff', '#e4f1fb', '#b9d6ee'], n * 4, 14)));

// Montanha: picos com crista em zigue-zague, encosta clara e escura, dobras de rocha, neve e mata no pé.
const LUZ = ['#c9bfec', '#aaa0d6', '#8f85bf'];
const ESCURO = ['#7a70ab', '#625992', '#4d457a'];
const montanha = (l, alta, picos, semente) => figura(l, alta, (t) => {
  const dente = (n, k) => (sorteio(n, semente + k) - 0.5);
  const cristas = picos.map(([px, py, larg], k) => { // [x do pico, altura do topo, largura da encosta]
    const linha = [];
    let c = px;
    for (let j = 0; j < alta; j += 1) { c += Math.floor((j + k * 3) / 6) % 2 ? 0.95 : -0.55; linha.push(c); }
    return { px, py, larg, linha, k };
  });
  for (const { px, py, larg, linha, k } of cristas) for (let j = py; j < alta; j += 1) {
    const d = j - py;
    const meia = d * larg;
    const esq = Math.round(px - meia + dente(Math.floor(j / 2), k) * 3 * Math.min(1, d / 4));
    const dir = Math.round(px + meia + dente(Math.floor(j / 2), k + 7) * 3 * Math.min(1, d / 4));
    for (let x = Math.max(0, esq); x <= Math.min(l - 1, dir); x += 1) {
      const u = x - linha[d];
      const lado = u < 0 ? LUZ : ESCURO;
      // dobras que descem da crista na diagonal
      const dobra = (Math.abs(u) + d * 0.9 + Math.sin(d * 0.35 + k) * 2) % 15;
      const afasta = Math.abs(u) / (meia + 1);
      let cor = dobra < 5 ? lado[0] : dobra < 11 ? lado[1] : lado[2];
      if (afasta > 0.75 && dobra > 8) cor = lado[2];
      const neve = (alta - py) * 0.34 + (dobra < 6 ? 6 : -3) - Math.abs(u) * 0.25;
      if (d < neve) cor = u < 0 ? (dobra > 12 ? '#dfe6fb' : '#ffffff') : dobra > 9 ? '#9fabdc' : '#c3cdf0';
      const pe = alta - j;
      if (pe < 12 && (x + j) % 2 === 0 && pe < 4 + sorteio(x, semente) * 9) cor = u < 0 ? '#8fb3b8' : '#5f8796'; // névoa perto da água
      quad(t, cor, x, j);
    }
  }
  for (let x = 0; x < l; x += 1) { // mata na beira da água
    const f = Math.sin((x / l) * Math.PI);
    const a = Math.round(f * 5 + [0, 1, 3, 1][x % 4] + sorteio(Math.floor(x / 4), semente) * 2 * f);
    if (x < 3 || x > l - 4) continue;
    quad(t, '#3f7a68', x, alta - a, 1, a); quad(t, '#6aa77c', x, alta - a);
    quad(t, '#d9c79a', x, alta - 1);
  }
});
const MONTES = [
  montanha(110, 56, [[70, 14, 1.05], [36, 0, 0.72]], 1),
  montanha(84, 38, [[26, 12, 1], [52, 0, 0.8]], 2),
  montanha(128, 62, [[26, 24, 0.9], [98, 18, 0.85], [62, 0, 0.8]], 3),
  montanha(92, 46, [[62, 16, 1], [36, 0, 0.76]], 4),
];
// Serra distante: só silhueta em dois tons; as pontas se repetem sem emenda a cada 160.
const SERRA = figura(160, 44, (t) => {
  for (const [px, alta] of [[20, 26], [52, 38], [84, 24], [112, 42], [146, 30], [180, 26], [-14, 30]]) for (let j = 0; j < alta; j += 1) {
    const m = Math.round(j * 0.85 + sorteio(j >> 1, px) * 2);
    const c = px + (Math.floor(j / 5) % 2 ? 2 : -1);
    quad(t, '#a3a9de', px - m, 44 - alta + j, c - px + m, 1); quad(t, '#8389c6', c, 44 - alta + j, px + m - c, 1);
  }
});
const BARCO = figura(16, 15, (t) => {
  for (let j = 0; j < 10; j += 1) { quad(t, '#ffffff', 8, j, Math.ceil(j * 0.7), 1); quad(t, '#ffb48a', 6 - Math.floor(j * 0.45), j + 1, Math.floor(j * 0.45), 1); }
  quad(t, '#5a3a2e', 7, 0, 1, 12); quad(t, '#a2553a', 1, 11, 14, 2); quad(t, '#6b3428', 3, 13, 10, 2); quad(t, '#e58a4a', 1, 11, 14, 1);
});
const telhado = (t, x, alto, l, linhas) => {
  for (let j = 0; j < linhas; j += 1) {
    const r = (linhas - j) * 1.5;
    for (let i = Math.round(r); i < l - r; i += 1) quad(t, j === linhas - 1 ? '#6e4420' : (i + (j % 2) * 2) % 4 === 0 ? '#93602a' : i < l * 0.55 ? '#d8a04e' : '#b57c36', x + i, alto + j);
  }
  quad(t, '#f3cf7c', x + linhas * 1.5, alto, l - linhas * 3, 1);
};
// O prédio do Grande Torneio, no alto de um morro.
const torneio = (acesa) => figura(144, 62, (t) => {
  for (let x = 0; x < 144; x += 1) {
    const a = Math.round(20 * Math.sqrt(Math.max(0, 1 - ((x - 72) / 72) ** 2)) + sorteio(x) * 1.4);
    quad(t, '#4c9a3c', x, 62 - a, 1, a); quad(t, '#8fd860', x, 62 - a, 1, 2);
    if (sorteio(x, 4) > 0.6) quad(t, '#3b8034', x, 62 - a + 5 + sorteio(x, 5) * 8, 2, 1);
  }
  for (const lado of [0, 1]) for (let j = 0; j < 40; j += 1) { // bandeiras curvas da entrada
    const c = Math.round(Math.sin(j / 40 * 2.4) * 7);
    const x = lado ? 114 + c : 27 - c;
    quad(t, '#f08a4c', x, 9 + j, 2, 1); quad(t, '#b9472c', x + 2, 9 + j, 1, 1);
  }
  const vidro = acesa ? '#ffdf8a' : '#4b9fe0';
  quad(t, '#fbf5e6', 44, 26, 56, 20); quad(t, '#d8ccb6', 84, 26, 16, 20); quad(t, '#b7a98f', 44, 44, 56, 2);
  quad(t, '#fbf5e6', 57, 12, 30, 9); quad(t, '#d8ccb6', 79, 12, 8, 9);
  for (const x of [48, 56, 82, 90]) { quad(t, '#5d3b22', x, 30, 6, 8); quad(t, vidro, x + 1, 31, 4, 6); quad(t, acesa ? '#fff6cc' : '#a9dcff', x + 1, 31, 2, 2); }
  for (const x of [61, 69, 77]) { quad(t, '#5d3b22', x, 13, 6, 6); quad(t, vidro, x + 1, 14, 4, 4); }
  quad(t, '#5d3b22', 65, 32, 14, 14); quad(t, '#1f5aa5', 66, 33, 12, 13); quad(t, '#123c74', 72, 33, 1, 13); quad(t, ACESA, 70, 39, 1, 2); quad(t, ACESA, 74, 39, 1, 2);
  quad(t, '#3a2414', 62, 27, 20, 4); quad(t, ACESA, 65, 28, 14, 1);
  telhado(t, 37, 19, 70, 8); telhado(t, 50, 4, 44, 8);
});
const TORNEIO = [torneio(false), torneio(true)];
const casa = (acesa) => figura(32, 26, (t) => {
  quad(t, '#f4e6cc', 4, 12, 24, 14); quad(t, '#d3bf9d', 20, 12, 8, 14); quad(t, '#7a4b2c', 4, 12, 1, 14); quad(t, '#7a4b2c', 27, 12, 1, 14); quad(t, '#7a4b2c', 4, 25, 24, 1);
  quad(t, '#7a4b2c', 8, 17, 6, 9); quad(t, '#a2683d', 9, 18, 4, 8);
  quad(t, '#7a4b2c', 18, 16, 7, 6); quad(t, acesa ? '#ffdf8a' : '#4b9fe0', 19, 17, 5, 4);
  telhado(t, 0, 3, 32, 9);
});
const CASAS = [casa(false), casa(true)];

// Faixa de chão com quatro blocos de 16 × 16.
const CHAO = figura(64, 16, (t) => {
  for (let x = 0; x < 64; x += 1) {
    for (let j = 0; j < 16; j += 1) { const n = sorteio(Math.floor(x / 2) * 3 + 1, j + 2); quad(t, j > 12 ? (n > 0.8 ? '#7b4d31' : '#633b27') : n > 0.9 ? '#c08a5c' : n < 0.12 ? '#7b4d31' : '#9a6540', x, j); }
    const g = 5 + Math.floor(sorteio(Math.floor(x / 2), 8) * 4);
    quad(t, '#5fae3c', x, 0, 1, g); quad(t, '#3b8034', x, g - 1); quad(t, '#a6e86c', x, 0, 1, sorteio(x, 3) > 0.5 ? 2 : 1);
    if (sorteio(x, 6) > 0.7) quad(t, '#7cc850', x, 3);
  }
  for (const [x, j] of [[6, 10], [25, 11], [43, 9], [56, 12]]) { quad(t, '#6f6a86', x, j, 5, 3); quad(t, '#a5a0bd', x, j, 4, 1); }
});

// Repete um desenho pela largura toda, andando mais devagar quanto mais longe.
// "i" é o número daquele pedaço do caminho: serve para cada um sair diferente e sempre igual a si mesmo.
function repetir(passo, ritmo, desenho) {
  const d = menosMovimento ? 0 : (andou / P) * ritmo;
  for (let i = Math.floor(d / passo) - 1; i * passo - d < L + 20; i += 1) desenho(i * passo - d, i);
}

let ceuPronto = '';
const ceu = novaTela(1, 1);
function pintarCeu() { // faixas de cor com pontinhos na emenda, refeitas só quando a hora muda
  const chave = `${hora.toFixed(2)} ${L} ${A}`;
  if (chave === ceuPronto) return;
  ceuPronto = chave;
  ceu.canvas.width = L; ceu.canvas.height = A;
  const alto = corDoCeu('alto');
  const baixo = corDoCeu('baixo');
  const faixa = Math.ceil(C / 9);
  for (let n = 0; n < 9; n += 1) {
    quad(ceu, `rgb(${alto.map((v, i) => Math.round(v + (baixo[i] - v) * (n / 8))).join()})`, 0, n * faixa, L, A);
    if (n) for (let x = 0; x < L; x += 2) { ceu.fillRect(x, n * faixa - 1, 1, 1); if (x % 4 === 0) ceu.fillRect(x + 1, n * faixa - 2, 1, 1); }
  }
}

// Mar em faixas: claro no horizonte, fundo perto da praia.
let marPronto = '';
const agua = novaTela(1, 1);
const alturaDoMar = () => Math.round(C * 0.25);
function pintarMar() {
  const chave = `${hora.toFixed(2)} ${L} ${A}`;
  if (chave === marPronto) return;
  marPronto = chave;
  const a = alturaDoMar();
  agua.canvas.width = L; agua.canvas.height = a;
  const longe = corDoCeu('mar').map((v, i) => v * 0.5 + corDoCeu('baixo')[i] * 0.5);
  const perto = corDoCeu('mar').map((v) => v * 0.86);
  for (let n = 0; n < 6; n += 1) {
    const alto = Math.round(a * (n / 6) ** 1.35);
    quad(agua, `rgb(${longe.map((v, i) => Math.round(v + (perto[i] - v) * (n / 5))).join()})`, 0, alto, L, a);
    if (n) for (let x = n % 2; x < L; x += 2) agua.fillRect(x, alto - 1, 1, 1);
  }
}

function desenharMar(mar, a, noite) {
  pintarMar();
  cena.drawImage(agua.canvas, 0, mar);
  // reflexo das montanhas, achatado e tremido
  cena.save();
  cena.beginPath(); cena.rect(0, mar, L, a); cena.clip();
  cena.globalAlpha = 0.28;
  repetir(118, 0.08, (x, i) => {
    const f = MONTES[Math.floor(sorteio(i) * 4)];
    const alto = Math.round(f.height * 0.4);
    const px = Math.round(x + sorteio(i, 2) * 34) - 1;
    for (let j = 0; j < alto; j += 1) cena.drawImage(f, 0, f.height - 1 - Math.floor(j / 0.4), f.width, 1, px + Math.round(Math.sin(j * 0.9 + relogio * 2.4) * (j * 0.09)), mar + j, f.width, 1);
  });
  cena.restore();
  quad(cena, 'rgba(255,255,255,.5)', 0, mar, L, 1);
  // caminho de luz do sol ou da lua
  for (let j = 1; j < a - 5; j += 1) {
    const l = (3 + j * 0.45) * (0.6 + 0.4 * Math.sin(j * 2.1 + relogio * 3));
    if (j % 2 || l > 5) quad(cena, noite ? 'rgba(226,235,255,.6)' : 'rgba(255,246,204,.55)', L * 0.7 - l + Math.sin(j * 1.7 + relogio * 2) * 2, mar + j, l * 2, 1);
  }
  // ondas: pequenas e juntas longe, compridas e separadas perto
  for (let n = 0; n < 6; n += 1) {
    const alto = mar + 2 + Math.round((a - 9) * (n / 5) ** 1.3);
    repetir(22 + n * 9, 0.1 + n * 0.035, (x, i) => {
      if (sorteio(i, n + 20) < 0.25) return;
      const l = 4 + n * 2 + sorteio(i, n + 21) * (4 + n * 2);
      const px = x + sorteio(i, n + 22) * 14 + Math.sin(relogio * 1.5 + i + n) * (1 + n * 0.5);
      const sobe = Math.round(Math.sin(relogio * 2 + i * 1.7) * 0.6);
      quad(cena, 'rgba(255,255,255,.75)', px, alto + sobe, l, 1);
      quad(cena, 'rgba(255,255,255,.4)', px - 2, alto + 1 + sobe, 3, 1); quad(cena, 'rgba(255,255,255,.4)', px + l - 1, alto + 1 + sobe, 3, 1);
      quad(cena, 'rgba(10,40,100,.25)', px + 1, alto + 1 + sobe, l - 2, 1);
    });
  }
  const volta = L + 60;
  const bx = (((L * 0.42 + relogio * 2.2 - (menosMovimento ? 0 : andou * 0.04)) % volta) + volta) % volta - 30;
  por(cena, BARCO, bx, mar + Math.round(a * 0.42) + Math.round(Math.sin(relogio * 1.8) * 0.8));
  // praia: a espuma vai e volta na areia
  quad(cena, '#e9d5a0', 0, C - 5, L, 5); quad(cena, '#cdb27a', 0, C - 2, L, 2);
  repetir(4, 0.45, (x, i) => {
    const e = Math.round(Math.sin(i * 0.5 + relogio * 1.6) * 1.2 + Math.sin(i * 0.17 - relogio) * 1.2);
    quad(cena, `rgb(${corDoCeu('mar').map(Math.round).join()})`, x, C - 7, 4, 2 + e); quad(cena, '#ffffff', x, C - 6 + e, 4, 1); quad(cena, '#f7ecc8', x, C - 5 + e, 4, 1);
  });
}

function disco(t, cor, x, meio, r) { t.fillStyle = cor; for (let j = -r; j <= r; j += 1) { const l = Math.round(Math.sqrt(r * r - j * j)); t.fillRect(Math.round(x) - l, Math.round(meio) + j, l * 2 + 1, 1); } }

function desenharFundo(sombra) {
  pintarCeu();
  fundo.drawImage(ceu.canvas, 0, 0);
  if (sombra > 0.18) {
    fundo.globalAlpha = Math.min(1, (sombra - 0.18) * 4);
    for (let i = 0; i < 46; i += 1) {
      const x = sorteio(i, 11) * L;
      const alto = sorteio(i, 12) * C * 0.6;
      quad(fundo, i % 4 ? '#cdd8ff' : '#ffffff', x, alto);
      if (i % 9 === 0) { quad(fundo, '#8fa4e6', x - 1, alto, 3, 1); quad(fundo, '#8fa4e6', x, alto - 1, 1, 3); quad(fundo, '#ffffff', x, alto); }
    }
    fundo.globalAlpha = 1;
  }
  // O sol se põe atrás do mar, a lua nasce, e de manhã o contrário.
  const h = hora % CEUS.length;
  const noite = sombra > 0.28;
  const ax = L * 0.7;
  const ay = C * (noite
    ? 0.24 + Math.max(0, 2 - h) * 1.4 + Math.max(0, h - 2) * 2.4
    : 0.2 + (h > 2 ? (3 - h) * 1.2 : Math.min(h, 1) * 0.38 + Math.max(0, h - 1) * 1.2));
  disco(fundo, noite ? 'rgba(200,216,255,.14)' : 'rgba(255,246,204,.28)', ax, ay, 16);
  disco(fundo, noite ? '#c9d5f5' : '#ffd97a', ax, ay, 10);
  disco(fundo, noite ? '#f4f7ff' : '#fff6cc', ax - 1, ay - 1, 8);
  if (noite) { disco(fundo, '#c9d5f5', ax - 4, ay - 2, 2); disco(fundo, '#c9d5f5', ax + 2, ay + 3, 1); }

  const volta = L + 80;
  for (let i = 0; i * 95 < volta; i += 1) {
    const x = (i * 95 + 26 - relogio * (3 + (i % 3) * 1.6) - (menosMovimento ? 0 : andou * 0.013)) % volta;
    fundo.globalAlpha = noite ? 0.45 : 0.95;
    fundo.drawImage(NUVENS[i % 3], Math.round(x < 0 ? x + volta : x) - 50, Math.round(C * (0.16 + (i % 3) * 0.12)));
  }
  fundo.globalAlpha = 1;
}

function desenharCena(sombra) {
  const noite = sombra > 0.28 ? 1 : 0;
  const a = alturaDoMar();
  const mar = C - a;
  cena.clearRect(0, 0, L, A);
  cena.globalAlpha = 0.5;
  repetir(160, 0.04, (x) => por(cena, SERRA, x, mar + 1));
  cena.globalAlpha = 1;
  repetir(118, 0.08, (x, i) => por(cena, MONTES[Math.floor(sorteio(i) * 4)], x + sorteio(i, 2) * 34, mar + 1));
  desenharMar(mar, a, noite);
  repetir(520, 0.28, (x) => { por(cena, TORNEIO[noite], x + 250, C + 1); por(cena, CASAS[noite], x + 440, C); por(cena, CASAS[noite], x + 478, C); });
  repetir(78, 0.45, (x, i) => {
    const v = sorteio(i);
    if (v < 0.5) por(cena, MOITA, x + 44 + sorteio(i, 4) * 18, C + 1);
    if (v > 0.22) por(cena, ARVORES[Math.floor(sorteio(i, 2) * ARVORES.length)], x + sorteio(i, 3) * 22, C + 1, sorteio(i, 7) > 0.5 && ARVORES[Math.floor(sorteio(i, 2) * ARVORES.length)] === palmeira);
  });
  repetir(64, 1, (x) => cena.drawImage(CHAO, 1, 1, 64, 16, Math.round(x), C, 64, 16));
  repetir(21, 1, (x, i) => {
    const g = x + sorteio(i) * 12;
    quad(cena, '#7cc850', g, C - 2, 1, 2); quad(cena, '#a6e86c', g + 2, C - 4, 1, 4); quad(cena, '#5fae3c', g + 4, C - 3, 1, 3);
    if (sorteio(i, 5) > 0.66) { const f = sorteio(i, 6) > 0.5 ? '#ffffff' : '#ff9fb2'; quad(cena, '#3b8034', g + 9, C - 3, 1, 3); quad(cena, f, g + 8, C - 5, 3, 1); quad(cena, f, g + 9, C - 6, 1, 3); quad(cena, ACESA, g + 9, C - 5); }
  });
  if (sombra) { // a hora do dia tinge só o cenário; obstáculos e símbolo ficam por cima, bem visíveis
    cena.globalCompositeOperation = 'source-atop';
    quad(cena, `rgba(20,22,84,${sombra})`, 0, 0, L, A);
    cena.globalCompositeOperation = 'source-over';
  }
  if (forca > 0 && !menosMovimento) { // riscos de velocidade
    for (let i = 0; i < 9; i += 1) {
      const l = 22 + sorteio(i) * 40;
      quad(cena, 'rgba(255,255,255,.6)', L - (((andou / P) * (1.6 + sorteio(i, 2)) + i * 120) % (L + l)), 22 + sorteio(i, 3) * (C - 30), l, 1);
    }
  }
}

function desenhar() {
  const sombra = corDoCeu('sombra');
  desenharFundo(sombra);
  desenharCena(sombra);

  // Esperando a pessoa começar, o símbolo dá pulinhos no lugar.
  const salto = jogando || pedras.some((b) => 'passou' in b) ? 0 : Math.abs(Math.sin(relogio * 3)) * 12;
  const cx = xDoE() + LARGURA / 2;
  const cy = chao + 4 - ALTURA / 2 - y - salto;
  const s = Math.max(3, 8 - (y + salto) * 0.035);
  quad(cena, 'rgba(20,16,50,.35)', cx / P - s, C + 1, s * 2, 2);
  pedras.forEach(pedra);
  cristais.forEach((c) => por(cena, FIG.cristal, c.x / P - 4, C - c.alto / P + 5 + (menosMovimento ? 0 : Math.round(Math.sin(relogio * 5 + c.x * 0.01)))));
  if (forca > 0) aura(cx / P, C - (chao - cy) / P);

  // Amplia sem suavizar: cada pixel de arte vira um quadrado de 3 × 3.
  ctx.imageSmoothingEnabled = false;
  const topo = chao + TERRA - A * P;
  ctx.drawImage(fundo.canvas, 0, topo, L * P, A * P);
  ctx.drawImage(cena.canvas, 0, topo, L * P, A * P);

  const giro = y > 0 && !menosMovimento ? Math.min(noAr / DURACAO, 1) * Math.PI * 2 : 0;
  simbolo(cx, cy, ALTURA, giro, amassa * 0.22);
  for (const f of faiscas) {
    ctx.globalAlpha = f.vida > 0.4 ? 1 : 0.6;
    ctx.fillStyle = f.cor;
    const t = f.t > 7 ? P * 2 : P;
    ctx.fillRect(Math.round(f.x / P) * P, topo + Math.round((f.y - topo) / P) * P, t, t);
  }
  ctx.globalAlpha = 1;
  if (jogando) placarNaTela();
}

function placarNaTela() {
  simbolo(largura - 44, 44, 54 + pulso * 8, 0);
  ctx.font = `700 ${36 + pulso * 12}px "Chakra Petch", sans-serif`;
  ctx.textAlign = 'right';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#071433';
  ctx.strokeText(String(pontos), largura - 84, 56);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(pontos), largura - 84, 56);

  // Barra de energia: um quadrado por cristal; durante a força ela esvazia.
  const lado = Math.min(15, Math.floor((largura * 0.36) / CHEIA));
  const cheios = forca > 0 ? Math.ceil((forca / TEMPO_FORCA) * CHEIA) : energia;
  ctx.drawImage(FIG.cristal, 10, 22, FIG.cristal.width * P, FIG.cristal.height * P);
  ctx.fillStyle = '#071433';
  ctx.fillRect(48, 30, lado * CHEIA + 3, 21);
  for (let i = 0; i < CHEIA; i += 1) {
    ctx.fillStyle = i < cheios ? ACESA : '#2a3a66';
    ctx.fillRect(51 + i * lado, 33, lado - 3, 15);
    if (i < cheios) { ctx.fillStyle = '#fff3b8'; ctx.fillRect(51 + i * lado, 33, lado - 3, 3); }
  }
}

function aura(cx, cy) {
  // Chama em colunas de pixels, com três cores. No último segundo ela encolhe: está acabando.
  const vida = 0.65 + 0.35 * Math.min(1, forca);
  const t = menosMovimento ? 0 : Math.floor(relogio * 14) / 14;
  for (const [cor, k] of [['#f0761c', 1.25], [ACESA, 1.05], ['#fff6cc', 0.85]]) {
    const r = Math.round(12 * k * vida);
    for (let d = -r; d <= r; d += 1) {
      const m = Math.sqrt(1 - (d / (r + 0.5)) ** 2);
      const ponta = Math.max(0, Math.sin(d * 1.15 + t * 9)) * 0.6 + Math.max(0, Math.sin(d * 0.6 - t * 13)) * 0.5;
      const sobe = r * m * (0.95 + (1 - Math.abs(d) / r) * 0.55 + ponta);
      quad(cena, cor, cx + d, cy - sobe, 1, sobe + r * m * 0.9);
    }
  }
}

/* ---------- Partida ---------- */
const POEIRA = ['#7cc850', '#d9f2c4', '#5fae3c'];
const CHEIA = 12;         // cristais para encher a energia
const TEMPO_FORCA = 5;    // segundos quebrando pedras
let cristais = [];
let energia = 0;
let forca = 0;
let pulos = 0;            // pulos desde o chão: no máximo dois
let pedido = 0;           // toque dado um pouco antes de cair ainda vale
let trava = 0;            // pausa curtinha que dá peso à batida
let suspenso = false;     // partida pausada

function pular() {
  const segundo = y > 0;
  vy = segundo ? PULO * 0.88 : PULO;
  pulos += 1;
  noAr = 0; amassa = 0; pedido = 0;
  if (segundo) soltar(10, xDoE() + LARGURA / 2, chao - y, ['#ffffff', '#a6c8ff'], 200);
  else soltar(6, xDoE() + LARGURA / 2, chao, POEIRA, 150);
  tocar(segundo ? 420 : 300, segundo ? 840 : 600, 0.14);
}
// Soltar cedo corta a subida: toque curto, pulo baixo; segurando, pulo alto.
function soltarPulo() { if (jogando && !suspenso && vy > PULO * 0.55) vy = PULO * 0.55; }

function comecar() {
  jogando = true;
  suspenso = false;
  y = 0; vy = 0; pedras = []; cristais = []; faiscas = []; pulso = 0; proxima = 1; tempo = 0; pontos = 0;
  energia = 0; forca = 0; pulos = 0; trava = 0; hora = 0;
  pular();
  mensagem.textContent = '';
  avisoJogo.textContent = '';
  ligarJogo();
}

function suspender() {
  if (!jogando || suspenso) return;
  suspenso = true;
  mensagem.textContent = 'Pausado. Toque ou aperte Espaço para continuar';
  avisoJogo.textContent = 'Minijogo pausado';
}
function continuar() {
  suspenso = false;
  mensagem.textContent = '';
  avisoJogo.textContent = '';
  ligarJogo();
}

function terminar() {
  jogando = false;
  fimEm = performance.now();
  tocar(220, 60, 0.35, 'sawtooth', 0.09);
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
const partidaViva = () => jogando && !suspenso;
function ligarJogo() {
  if (rodandoJogo || !(partidaViva() || cenarioVivo())) return;
  rodandoJogo = true;
  anterior = performance.now();
  requestAnimationFrame(quadro);
}

function quadro(agora) {
  rodandoJogo = partidaViva() || cenarioVivo();
  if (!rodandoJogo) return;
  const dt = Math.min(Math.max(agora - anterior, 0) / 1000, 0.033);
  anterior = agora;
  if (!menosMovimento) {
    relogio += dt;
    amassa = Math.max(0, amassa - dt * 6);
    pulso = Math.max(0, pulso - dt * 4);
  }
  if (trava > 0) trava -= dt;
  else if (partidaViva()) partida(dt);
  else if (!jogando) andarFaiscas(dt, 0);
  desenhar();
  requestAnimationFrame(quadro);
}

// Cada obstáculo pede uma resposta diferente. Os cristais mostram o caminho certo.
function criarObstaculo() {
  const sorte = Math.random();
  let tipo = Math.random() < 0.6 ? 'rocha' : 'pedrinha';
  if (pontos >= 6 && sorte < 0.24) tipo = 'flutuante';      // passe por baixo
  else if (pontos >= 10 && sorte < 0.44) tipo = 'guardiao'; // alto: segure o pulo
  else if (pontos >= 3 && sorte < 0.64) tipo = 'dupla';
  const novo = { ...obstaculo(tipo, largura), passou: false };
  pedras.push(novo);
  if (forca > 0 || Math.random() < 0.45) return;
  const meio = largura + novo.l / 2;
  for (const i of [-1, 0, 1]) cristais.push({ x: meio + i * 44, alto: novo.base ? 26 : 118 - Math.abs(i) * 22 });
}

function pontuar(x) {
  const antes = acesas();
  pontos += 1;
  if (!menosMovimento) pulso = 1;
  if (acesas() > antes) {
    soltar(22, x + LARGURA / 2, chao - y - ALTURA / 2, [ACESA, '#ffffff'], 360);
    tocar(520, 1040, 0.3);
  }
}

function partida(dt) {
  tempo += dt;
  noAr += dt;
  pedido -= dt;
  hora += Math.max(-dt * 0.5, Math.min(dt * 0.5, Math.floor(pontos / POR_CEU) - hora));

  vy -= GRAVIDADE * dt;
  const caindo = y > 0;
  y = Math.max(0, y + vy * dt);
  if (y === 0) {
    vy = 0;
    pulos = 0;
    if (caindo && !menosMovimento) { amassa = 1; soltar(9, xDoE() + LARGURA / 2, chao, POEIRA, 190); }
    if (pedido > 0) pular();
  }

  const x = xDoE();
  const velocidade = Math.min(Math.min(320, largura * 0.75) + tempo * 6, 600, largura * 1.05) * (calmo.checked ? 0.75 : 1) * (forca > 0 ? 1.2 : 1);
  andou += velocidade * dt;
  andarFaiscas(dt, velocidade * 0.6);
  proxima -= dt;
  if (proxima <= 0) {
    criarObstaculo();
    proxima = 1.1 + Math.random() * 0.7;
  }

  if (forca > 0) {
    // Nunca acaba em cima de uma pedra: espera o caminho ficar livre.
    const perto = pedras.some((b) => b.x < x + LARGURA + 150 && b.x + b.l > x);
    forca = Math.max(forca - dt, perto ? 0.05 : 0);
    if (Math.random() < dt * 40) soltar(1, x + 6, chao - y - Math.random() * ALTURA, [ACESA, '#fff3b8'], 120);
  }

  for (const c of cristais) {
    c.x -= velocidade * dt;
    if (Math.abs(c.x - x - LARGURA / 2) < 34 && Math.abs(c.alto - y - ALTURA / 2) < 40) {
      c.pego = true;
      soltar(5, c.x, chao - c.alto, [ACESA, '#ffffff'], 180);
      if (forca > 0) continue;
      energia += 1;
      tocar(660 + energia * 40, 900 + energia * 40, 0.09);
      if (energia >= CHEIA) {
        energia = 0;
        forca = TEMPO_FORCA;
        soltar(30, x + LARGURA / 2, chao - y - ALTURA / 2, [ACESA, '#fff3b8', '#ffffff'], 440);
        tocar(260, 1300, 0.5, 'square', 0.06);
      }
    }
  }
  cristais = cristais.filter((c) => !c.pego && c.x > -20);

  for (const b of pedras) {
    b.x -= velocidade * dt;
    const bateu = b.x < x + LARGURA - 9 && b.x + b.l > x + 9 && y < b.base + b.a - 8 && y + ALTURA - 8 > b.base;
    if (bateu && forca > 0) {
      b.quebrada = true;
      trava = menosMovimento ? 0 : 0.05;
      soltar(18, b.x + b.l / 2, chao - b.base - b.a / 2, ['#8078b0', '#4a4374', '#e9e4ff'], 430);
      tocar(170, 70, 0.16, 'square', 0.08);
    } else if (bateu) { terminar(); return; }
    if (!b.passou && (b.quebrada || b.x + b.l < x)) { b.passou = true; pontuar(x); }
  }
  pedras = pedras.filter((b) => !b.quebrada && b.x + b.l > 0);
}

function acao() {
  if (suspenso && jogando) continuar();
  else if (!jogando) {
    if (performance.now() - fimEm > 400) comecar(); // evita recomeçar sem querer
  } else if (y === 0 || pulos < 2) pular();
  else pedido = 0.14;
}

palco.addEventListener('pointerdown', (e) => { if (e.button === 0) acao(); });
addEventListener('pointerup', soltarPulo);
addEventListener('pointercancel', soltarPulo);
const TECLAS = [' ', 'Enter', 'ArrowUp'];
palco.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'p' && !e.repeat && !e.ctrlKey && !e.metaKey) { if (suspenso && jogando) continuar(); else suspender(); return; }
  if (!TECLAS.includes(e.key)) return;
  e.preventDefault();
  if (!e.repeat) acao();
});
palco.addEventListener('keyup', (e) => { if (TECLAS.includes(e.key)) { e.preventDefault(); soltarPulo(); } });
// Leitores de tela acionam o botão só com "click", sem toque nem tecla.
palco.addEventListener('click', (e) => { if (e.detail === 0 && e.pointerType !== 'touch' && (!jogando || suspenso)) acao(); });

new ResizeObserver(ajustar).observe(tela);
new IntersectionObserver(([e]) => { palcoVisivel = e.isIntersecting; if (!palcoVisivel) suspender(); ligarJogo(); }).observe(palco);
document.addEventListener('visibilitychange', () => { if (document.hidden) suspender(); });
document.addEventListener('pausa', ligarJogo);
document.addEventListener('escolha-cookies', () => {
  if (podeGuardar()) { if (recorde) memoria.gravar('envision-recorde', recorde); } else { recorde = 0; recordeTexto.textContent = 0; }
});
