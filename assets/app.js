(() => {
  const CFG = window.SITE || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const guardar = (loja, k, v) => { try { window[loja].setItem(k, v); } catch { /* armazenamento bloqueado */ } };
  const ler = (loja, k) => { try { return window[loja].getItem(k); } catch { return null; } };
  const inicio = Date.now();

  // ---------- consentimento e medição (desligada enquanto não houver IDs) ----------
  const banner = $('.cookies');
  let medindo = false;
  function medir() {
    if (medindo || ler('localStorage', 'cookies') !== 'sim') return;
    medindo = true;
    const carregar = src => document.head.append(Object.assign(document.createElement('script'), { async: true, src }));
    if (CFG.googleTagId) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', CFG.googleTagId);
      carregar('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(CFG.googleTagId));
    }
    if (CFG.metaPixelId) {
      const f = window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
      f.queue = []; f.loaded = true; f.version = '2.0'; window._fbq = f;
      f('init', CFG.metaPixelId);
      f('track', 'PageView');
      carregar('https://connect.facebook.net/en_US/fbevents.js');
    }
  }
  if (!ler('localStorage', 'cookies')) banner.hidden = false;
  medir();
  $$('[data-aceitar]').forEach(b => b.addEventListener('click', () => {
    const antes = medindo;
    guardar('localStorage', 'cookies', b.dataset.aceitar);
    banner.hidden = true;
    if (antes && b.dataset.aceitar === 'nao') location.reload();
    else medir();
  }));
  $$('[data-cookies]').forEach(b => b.addEventListener('click', () => { banner.hidden = false; $('button', banner).focus(); }));

  // ---------- abas (plantas) ---------- sem JS, os botões ficam ocultos e todas as plantas aparecem
  $$('.abas').forEach(a => {
    const barra = a.querySelector(':scope > .abas-botoes'), paineis = a.querySelectorAll(':scope > .painel');
    const mostrar = n => {
      paineis.forEach((p, k) => { p.hidden = k !== n; });
      [...barra.children].forEach((b, k) => b.setAttribute('aria-pressed', k === n));
    };
    [...barra.children].forEach((b, n) => b.addEventListener('click', () => mostrar(n)));
    barra.hidden = false;
    mostrar(0);
  });

  // ---------- janelas ----------
  $$('dialog').forEach(d => d.addEventListener('click', e => {
    // Fecha pelo botão ou por um clique fora da caixa (o fundo), nunca pela margem interna.
    const q = d.getBoundingClientRect();
    const fora = e.target === d && (e.clientX < q.left || e.clientX > q.right || e.clientY < q.top || e.clientY > q.bottom);
    if (fora || e.target.closest('[data-fechar]')) d.close();
  }));
  $$('form[data-lead]').forEach(f => f.addEventListener('input', e => {
    e.target.removeAttribute('aria-invalid');
    $('.erro', f).textContent = '';
  }));

  const contato = $('#contato');
  const escolha = $('#escolha');
  function abrirContato(tipo, interesse, msg = '') {
    const f = $('form', contato);
    const vender = tipo === 'vender';
    f.dataset.tipo = tipo;
    f.dataset.interesse = interesse;
    f.dataset.msg = msg;
    $('#contato-titulo').textContent = vender ? 'Vender o meu imóvel' : 'Fale com a Marli';
    $('[data-so-vender]', f).hidden = !vender;
    $('[name=detalhes]', f).required = vender;
    $('.erro', f).textContent = '';
    $('.abriu', f).hidden = true;
    contato.showModal();
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-contato], [data-vender]');
    if (!a || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (a.hasAttribute('data-vender')) abrirContato('vender', 'Vender');
    else abrirContato('comprar', a.dataset.contato, a.dataset.msg);
  });

  // ---------- envio: WhatsApp no próprio clique, planilha em paralelo ----------
  function enviar(form, dados, mensagem) {
    const robo = form.site_extra.value || Date.now() - inicio < 2000;
    if (CFG.planilhaUrl && !robo) {
      try {
        fetch(CFG.planilhaUrl, { method: 'POST', mode: 'no-cors', keepalive: true, body: new URLSearchParams(dados) }).catch(() => {});
      } catch { /* a planilha nunca bloqueia o WhatsApp */ }
    }
    const destino = `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(mensagem)}`;
    const link = $('.abriu a', form);
    link.href = destino;
    $('.abriu', form).hidden = false;
    const janela = window.open(destino, '_blank');
    if (janela) janela.opener = null;
    else location.href = destino;
  }
  $$('form[data-lead]').forEach(form => form.addEventListener('submit', e => {
    e.preventDefault();
    const quiz = form.hasAttribute('data-quiz');
    const nome = form.nome.value.trim();
    const telefone = form.telefone.value.trim();
    const digitos = telefone.replace(/\D/g, '');
    const detalhes = quiz ? resumoQuiz() : (form.detalhes?.value || '').trim();
    const vender = form.dataset.tipo === 'vender';
    const falta =
      nome.length < 2 ? [form.nome, 'Escreva seu nome.'] :
      digitos.length < 10 || digitos.length > 13 ? [form.telefone, 'Escreva o telefone com DDD.'] :
      vender && !detalhes ? [form.detalhes, 'Conte o que você quer vender.'] :
      !form.aceite.checked ? [form.aceite, 'Marque a autorização de contato para continuar.'] : null;
    $$('[aria-invalid]', form).forEach(c => c.removeAttribute('aria-invalid'));
    $('.erro', form).textContent = falta ? falta[1] : '';
    if (falta) { falta[0].setAttribute('aria-invalid', 'true'); falta[0].focus(); return; }

    const interesse = quiz ? 'Ajude-me a escolher' : form.dataset.interesse;
    const preencher = (modelo, v) => modelo.replace(/\{([^}]+)\}/g, (_, k) => v[k] || 'não informado');
    const valores = { nome, telefone, interesse, 'o que quer vender': detalhes, tipo: respostas.procura, cidade: respostas.onde, faixa: respostas.valor, quartos: respostas.quartos, prazo: respostas.quando };
    // Nas páginas de imóvel vale a mensagem própria dele; o resto usa os modelos de textos.md.
    const mensagem = quiz ? preencher(CFG.msg.quiz, valores)
      : vender ? preencher(CFG.msg.vender, valores)
      : form.dataset.msg && form.dataset.msg !== CFG.msg.geral ? `${form.dataset.msg} Meu nome é ${nome}, telefone ${telefone}.`
      : preencher(CFG.msg.comprar, valores);
    enviar(form, { nome, telefone, interesse, detalhes, pagina: location.pathname, site_extra: form.site_extra.value }, mensagem);
  }));

  // ---------- questionário ----------
  const quiz = $('#questionario');
  const respostas = {};
  let passo = 0;
  function resumoQuiz() {
    return $$('[data-passo][data-rotulo]', quiz)
      .map(f => `${f.dataset.rotulo}: ${respostas[$('.opcao', f).name] || 'não informado'}`).join('\n');
  }
  function mostrar(n, focar = true) {
    passo = n;
    const passos = $$('[data-passo]', quiz);
    passos.forEach((f, i) => { f.hidden = i !== n; });
    $('.passo', quiz).textContent = `Passo ${n + 1} de ${passos.length}`;
    $('.voltar', quiz).hidden = n === 0;
    if (focar) $('legend', passos[n]).focus({ preventScroll: true });
  }
  function abrirQuiz() {
    quiz.hidden = false;
    mostrar(passo, false);
    quiz.scrollIntoView();
    $(`[data-passo="${passo}"] legend`, quiz).focus({ preventScroll: true });
  }
  if (quiz) {
    quiz.addEventListener('click', e => {
      const op = e.target.closest('.opcao');
      if (op) {
        respostas[op.name] = op.value;
        $$(`.opcao[name="${op.name}"]`, quiz).forEach(o => o.setAttribute('aria-pressed', String(o === op)));
        $(`[data-perfil="${op.name}"]`, quiz).textContent = op.value;
        mostrar(passo + 1);
      } else if (e.target.closest('.voltar')) mostrar(passo - 1);
    });
    $$('[data-quiz-abrir]').forEach(b => b.addEventListener('click', abrirQuiz));
    if (location.hash === '#questionario') abrirQuiz();
  }

  // ---------- pop-up Comprar / Vender (só na inicial, uma vez por visita) ----------
  if (escolha) {
    const irParaLista = () => {
      const l = $('#imoveis');
      l.scrollIntoView();
      l.focus({ preventScroll: true });
    };
    let decisao = '';
    escolha.addEventListener('close', () => {
      if (decisao === 'vender') abrirContato('vender', 'Vender');
      else irParaLista();
    });
    $$('[data-escolha]', escolha).forEach(b => b.addEventListener('click', () => { decisao = b.dataset.escolha; escolha.close(); }));
    if (location.hash === '#vender') abrirContato('vender', 'Vender');
    else if (!location.hash && !ler('sessionStorage', 'popup')) {
      // Entra depois de um instante; o aviso de cookies espera a vez.
      document.body.classList.add('aguardando');
      setTimeout(() => {
        document.body.classList.remove('aguardando');
        // Quem já abriu algo ou começou a rolar não é interrompido.
        if (!$('dialog[open]') && (!quiz || quiz.hidden) && scrollY < 200) escolha.showModal();
      }, 1400);
    }
    guardar('sessionStorage', 'popup', '1');
  }

  // ---------- entrada suave ao rolar ----------
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.add('mover');
    const olho = new IntersectionObserver(itens => itens.forEach(i => {
      if (i.isIntersecting) { i.target.classList.add('visto'); olho.unobserve(i.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    $$('.revela').forEach(el => olho.observe(el));
  }

  // ---------- visor de fotos ----------
  const visor = $('.visor');
  if (visor) {
    let grupo = [], atual = 0;
    const ver = n => {
      atual = (n + grupo.length) % grupo.length;
      const mini = $('img', grupo[atual]);
      $('img', visor).src = grupo[atual].href;
      $('img', visor).alt = mini.alt;
      $('p', visor).textContent = `${atual + 1} de ${grupo.length}. ${mini.alt}`;
    };
    $$('[data-ampliar]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      grupo = $$(`[data-ampliar="${a.dataset.ampliar}"]`);
      ver(grupo.indexOf(a));
      visor.showModal();
    }));
    $('.anterior', visor).addEventListener('click', () => ver(atual - 1));
    $('.proxima', visor).addEventListener('click', () => ver(atual + 1));
    visor.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') ver(atual - 1);
      if (e.key === 'ArrowRight') ver(atual + 1);
    });
  }
})();

// Menu de modalidades: fecha ao clicar fora, ao escolher e com Esc.
document.querySelectorAll('.menu').forEach(m => {
  document.addEventListener('click', e => { if (!m.contains(e.target) || e.target.closest('a')) m.open = false; });
  m.addEventListener('keydown', e => { if (e.key === 'Escape') { m.open = false; m.querySelector('summary').focus(); } });
});

// Vista aérea: no celular começa centralizada, onde estão a UFSCar e o Organiquê.
document.querySelectorAll('.mapa').forEach(m => { m.scrollLeft = (m.scrollWidth - m.clientWidth) / 2; });
