/* ---------- Aviso de cookies: nada opcional é guardado sem o "Aceitar" ---------- */
const avisoCookies = document.getElementById('aviso');
const memoria = {
  ler(chave) { try { return localStorage.getItem(chave); } catch { return null; } },
  gravar(chave, valor) { try { localStorage.setItem(chave, valor); } catch { /* navegador sem armazenamento */ } },
  apagar(chave) { try { localStorage.removeItem(chave); } catch { /* idem */ } },
};
const podeGuardar = () => memoria.ler('envision-cookies') === 'sim';
let voltarPara = null; // botão que abriu o aviso, para devolver o foco

function abrirAviso(botao) {
  voltarPara = botao || null;
  avisoCookies.hidden = false;
  document.body.style.paddingBottom = `${avisoCookies.offsetHeight}px`; // o aviso nunca esconde o fim da página
  document.documentElement.style.scrollPaddingBottom = `${avisoCookies.offsetHeight + 12}px`;
  if (botao) avisoCookies.querySelector('button').focus();
}
function fecharAviso() {
  avisoCookies.hidden = true;
  document.body.style.paddingBottom = '';
  document.documentElement.style.scrollPaddingBottom = '';
  if (voltarPara) voltarPara.focus();
  else document.getElementById('conteudo').focus({ preventScroll: true });
}
avisoCookies.querySelectorAll('[data-escolha]').forEach((b) => b.addEventListener('click', () => {
  memoria.gravar('envision-cookies', b.dataset.escolha);
  if (b.dataset.escolha === 'nao') memoria.apagar('envision-recorde');
  document.dispatchEvent(new CustomEvent('escolha-cookies'));
  fecharAviso();
}));
document.querySelectorAll('#preferencias, [data-abrir-aviso]').forEach((b) => b.addEventListener('click', () => abrirAviso(b)));
if (!memoria.ler('envision-cookies')) { memoria.apagar('envision-recorde'); abrirAviso(); }

/* ---------- Formulário: confere os campos e monta a mensagem no e-mail da pessoa ---------- */
const form = document.getElementById('form');
if (form) {
  const EMAIL = 'envisiion.games@gmail.com';
  const estado = document.getElementById('f-status');
  const campos = [
    ['f-assunto', 'Escolha um assunto.'],
    ['f-msg', 'Escreva sua mensagem.'],
    ['f-ok', 'Marque para permitir que a gente use seu e-mail para responder.'],
    ['f-idade', 'Marque só se você tem 18 anos ou mais, ou se seu responsável autorizou.'],
  ].map(([id, erro]) => ({ el: document.getElementById(id), saida: document.getElementById(id.replace('f-', 'e-')), erro }));
  const vazio = (el) => (el.type === 'checkbox' ? !el.checked : !el.value.trim());
  const mostrar = (c) => {
    const ruim = vazio(c.el);
    c.el.setAttribute('aria-invalid', String(ruim));
    c.saida.textContent = ruim ? c.erro : '';
    return ruim;
  };
  form.noValidate = true; // usamos nossas mensagens, em português e ligadas a cada campo
  campos.forEach((c) => c.el.addEventListener('change', () => { if (c.el.hasAttribute('aria-invalid')) mostrar(c); }));

  function valido() {
    const ruins = campos.filter(mostrar);
    estado.textContent = '';
    if (ruins.length) ruins[0].el.focus();
    return !ruins.length;
  }
  const texto = () => `${campos[1].el.value.trim()}\n\nLi a Política de Privacidade e concordo com o uso do meu e-mail só para resposta.\nTenho 18 anos ou mais, ou meu responsável autorizou este contato.`;
  const assunto = () => `Site: ${campos[0].el.value}`;
  const abrirEmail = (link) => { location.href = link; };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!valido()) return;
    abrirEmail(`mailto:${EMAIL}?subject=${encodeURIComponent(assunto())}&body=${encodeURIComponent(texto().replace(/\n/g, '\r\n'))}`);
    estado.textContent = 'Pedimos ao seu aparelho para abrir o e-mail. Confira a mensagem e aperte enviar por lá. Se nada abriu, use "Copiar mensagem".';
  });
  document.getElementById('copiar').addEventListener('click', async () => {
    if (!valido()) return;
    try {
      await navigator.clipboard.writeText(`Para: ${EMAIL}\nAssunto: ${assunto()}\n\n${texto()}`);
      estado.textContent = `Mensagem copiada. Cole em um e-mail para ${EMAIL}.`;
    } catch {
      estado.textContent = `Não deu para copiar. Escreva para ${EMAIL}.`;
    }
  });
}
