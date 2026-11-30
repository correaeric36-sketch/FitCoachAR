(() => {
  'use strict';

  /* ============================================================
     FitCoach AR — Aprender Libras
     Lições, flashcards e quiz com progresso salvo por aluno.
     Depende de window.FitCoach (app.js) apenas para toast, aluno ativo
     e para a leitura das mãos pela câmera.
     ============================================================ */

  const $ = id => document.getElementById(id);

  /* ---------- Vocabulário ----------
     As descrições são um apoio textual inicial; os sinais variam por região.
     Revise com o Dicionário do INES ou com um instrutor surdo antes de publicar. */
  const GROUPS = ['Cumprimentos', 'Cortesia', 'Básicos', 'Dia a dia'];

  const SIGNS = [
    { id: 'oi', word: 'Oi', group: 'Cumprimentos', icon: 'hand-waving', anim: 'wave',
      hand: 'Mão aberta, dedos juntos, palma voltada para frente.',
      where: 'Ao lado do rosto, na altura da cabeça.',
      move: 'Um aceno curto, afastando a mão do rosto para fora.',
      face: 'Sorriso e olhar direto para a pessoa.',
      palm: 'Palma para frente, dedos apontando para cima.',
      shapeKey: 'open', handshape: 'Mão aberta (dedos juntos)',
      memory: 'Pense no “tchauzinho” que se faz ao encontrar alguém: mão no alto, palma à vista.',
      tip: 'Na Libras a expressão facial faz parte do sinal: um "oi" sério soa estranho.' },
    { id: 'tchau', word: 'Tchau', group: 'Cumprimentos', icon: 'hand-palm', anim: 'wave',
      hand: 'Mão aberta, palma voltada para frente.',
      where: 'Na frente do ombro, braço levemente dobrado.',
      move: 'Dobre e estenda os dedos para baixo e para cima, como o "tchauzinho".',
      face: 'Sorriso, olhando para a pessoa.',
      palm: 'Palma para frente, na altura do ombro.',
      shapeKey: 'open', handshape: 'Mão aberta',
      memory: 'Mesmo gesto universal de despedida — a diferença está no contexto e no olhar.',
      tip: 'Funciona também como aceno à distância.' },
    { id: 'tudo-bem', word: 'Tudo bem', group: 'Cumprimentos', icon: 'thumbs-up', anim: 'up',
      hand: 'Mão fechada com o polegar para cima.',
      where: 'Na frente do ombro.',
      move: 'Leve a mão um pouco para frente, num movimento curto.',
      face: 'Sobrancelhas levantadas para perguntar; sorriso para responder.',
      palm: 'Dorso da mão para frente, polegar apontando para cima.',
      shapeKey: 'thumbUp', handshape: 'Punho com polegar estendido',
      memory: 'É o “joinha” com um empurrãozinho para frente — pergunte com as sobrancelhas.',
      tip: 'A mesma mão serve para perguntar e responder. A expressão facial muda o sentido.' },
    { id: 'aplauso', word: 'Aplauso (Parabéns)', group: 'Cumprimentos', icon: 'hands-clapping', anim: 'shake',
      hand: 'As duas mãos abertas, palmas voltadas para frente.',
      where: 'Ao lado da cabeça, na altura das orelhas.',
      move: 'Gire os punhos de um lado para o outro, balançando as mãos.',
      face: 'Sorriso largo, de comemoração.',
      palm: 'Palmas para frente, mãos na altura das orelhas.',
      shapeKey: 'open', handshape: 'Duas mãos abertas',
      memory: 'O aplauso surdo é visual: as mãos “brilham” no ar em vez de fazer som.',
      tip: 'É o aplauso da comunidade surda: em vez de som, as mãos "brilham" no ar.' },

    { id: 'obrigado', word: 'Obrigado(a)', group: 'Cortesia', icon: 'hands-praying', anim: 'mouth',
      hand: 'Mão aberta e plana, dedos juntos.',
      where: 'Pontas dos dedos tocam o queixo ou a boca.',
      move: 'Leve a mão para frente e um pouco para baixo, em direção à pessoa.',
      face: 'Sorriso e leve inclinação da cabeça.',
      palm: 'Palma para dentro, dedos tocando o queixo.',
      shapeKey: 'open', handshape: 'Mão plana',
      memory: 'Do queixo para a pessoa: o agradecimento “sai” de você em direção a quem ajudou.',
      tip: 'O sinal é o mesmo para obrigado e obrigada.' },
    { id: 'por-favor', word: 'Por favor', group: 'Cortesia', icon: 'hand-heart', anim: 'none',
      hand: 'As duas mãos abertas, unidas horizontalmente pela ponta dos dedos médios.',
      where: 'À frente do peito.',
      move: 'Aproxime as duas mãos unidas do peito.',
      face: 'Expressão gentil, sobrancelhas levemente levantadas.',
      palm: 'Palmas voltadas para o peito.',
      shapeKey: 'open', handshape: 'Duas mãos abertas, unidas pelos dedos médios',
      memory: 'Os dedos médios ligam as duas mãos, que se aproximam do peito como um pedido feito com carinho.',
      tip: 'Use as duas mãos juntas. Combine com o sinal do que você está pedindo.' },

    { id: 'sim', word: 'Sim', group: 'Básicos', icon: 'hand-fist', anim: 'nod',
      hand: 'Mão fechada (punho).',
      where: 'Na frente do corpo, altura do peito.',
      move: 'Mova o punho para baixo e para cima duas vezes, como um aceno de cabeça.',
      face: 'Acene a cabeça junto com a mão.',
      palm: 'Dorso da mão para frente.',
      shapeKey: 'fist', handshape: 'Punho fechado',
      memory: 'A mão imita a cabeça dizendo “sim”, subindo e descendo.',
      tip: 'Pense em "a mão acenando que sim".' },
    { id: 'nao', word: 'Não', group: 'Básicos', icon: 'hand-pointing', anim: 'shake',
      hand: 'Dedo indicador estendido para cima, os outros dedos fechados.',
      where: 'Na frente do corpo, altura do ombro.',
      move: 'Balance o indicador de um lado para o outro.',
      face: 'Balance a cabeça levemente, sobrancelhas franzidas.',
      palm: 'Palma para o lado, indicador para cima.',
      shapeKey: 'point', handshape: 'Indicador estendido',
      memory: 'O dedinho negando no ar, junto com a cabeça.',
      tip: 'A cabeça negando reforça o sentido do sinal.' },
    { id: 'eu', word: 'Eu', group: 'Básicos', icon: 'user', anim: 'none',
      hand: 'Dedo indicador estendido, os outros fechados.',
      where: 'Aponta para o seu próprio peito.',
      move: 'Toque ou aponte para o peito uma vez.',
      face: 'Expressão neutra, olhando para a pessoa.',
      palm: 'Palma voltada para o próprio peito.',
      shapeKey: 'point', handshape: 'Indicador estendido apontando para o peito',
      memory: 'Apontar para si é literal: “esta pessoa aqui sou eu”.',
      tip: 'Aponte para o seu peito e segure por um instante.' },
    { id: 'voce', word: 'Você', group: 'Básicos', icon: 'users', anim: 'point',
      hand: 'Dedo indicador estendido, os outros fechados.',
      where: 'Aponta para a pessoa à sua frente.',
      move: 'Aponte na direção da pessoa e retorne.',
      face: 'Olhe nos olhos da pessoa.',
      palm: 'Palma para o lado, indicador na direção da pessoa.',
      shapeKey: 'point', handshape: 'Indicador estendido',
      memory: 'O olhar e o dedo caminham juntos: aponte e olhe para quem ouve.',
      tip: 'Em uma conversa, o olhar acompanha o apontar.' },

    { id: 'comer', word: 'Comer', group: 'Dia a dia', icon: 'fork-knife', anim: 'mouth',
      hand: 'Dedos juntos pelas pontas, como se segurassem comida.',
      where: 'Pontas dos dedos junto à boca.',
      move: 'Toque a boca duas vezes, de forma curta.',
      face: 'Expressão natural; boca pode acompanhar o movimento.',
      palm: 'Palma para dentro, dedos unidos em bico.',
      shapeKey: 'gather', handshape: 'Dedos unidos pelas pontas',
      memory: 'Levar o “alimento” à boca duas vezes.',
      tip: 'Repetir o toque indica o ato de comer.' },
    { id: 'beber', word: 'Beber', group: 'Dia a dia', icon: 'coffee', anim: 'tilt',
      hand: 'Mão em "C", como se segurasse um copo.',
      where: 'Perto da boca.',
      move: 'Incline a mão em direção à boca, como quem toma um gole.',
      face: 'Cabeça levemente inclinada para trás.',
      palm: 'Palma para o lado, formando um C.',
      shapeKey: 'cshape', handshape: 'Mão em C (segurando copo)',
      memory: 'Segure o copo invisível e incline-o até a boca.',
      tip: 'Imagine um copo de verdade na mão.' }
  ];

  /* ---------- Alfabeto manual (datilologia em Libras) ----------
     As formas abaixo são esquemáticas: a execução pode variar por região.
     Confira sempre com o Dicionário do INES ou com um instrutor surdo. */
  const ALPHABET = [
    { id: 'alpha-a', letter: 'A', name: 'á', shape: 'Punho fechado com o polegar apoiado na lateral do indicador.',
      palm: 'Mão de perfil: palma de lado, polegar visível ao lado do punho.',
      tip: 'Pense em um polegar “espiando” o lado do punho.', pattern: { f: ['bent', 'bent', 'bent', 'bent'], t: 'side' } },
    { id: 'alpha-b', letter: 'B', name: 'bê', shape: 'Mão aberta, dedos estendidos e juntos; polegar dobrado sobre a palma.',
      tip: 'Quatro dedos em pé e o polegar escondido.', pattern: { f: ['up', 'up', 'up', 'up'], t: 'fold' } },
    { id: 'alpha-c', letter: 'C', name: 'cê', shape: 'Indicador e polegar curvados formando um C; demais dedos levemente abertos.',
      palm: 'Mão de perfil: palma de lado, para a câmera ver o contorno do C.',
      tip: 'Imagine segurando um copo pequeno.', pattern: { f: ['bent', 'bent', 'bent', 'bent'], t: 'out' } },
    { id: 'alpha-d', letter: 'D', name: 'dê', shape: 'Indicador estendido para cima; médio, anelar e mínimo juntos; polegar junto ao médio.',
      palm: 'Mão reta, de frente para a câmera: palma voltada para a frente, indicador para cima e círculo dos outros dedos visível.',
      tip: 'Um dedo apontando e os outros três descansando.', pattern: { f: ['up', 'bent', 'bent', 'bent'], t: 'fold' } },
    { id: 'alpha-e', letter: 'E', name: 'ê', shape: 'Dedos dobrados com as pontas apoiadas na palma; polegar atravessado na frente da base dos dedos.',
      palm: 'Palma voltada para a câmera, mão fechada e polegar encostado na base do indicador e do médio, como na imagem.',
      tip: 'Feche a mão, dobre as pontas dos dedos até a palma e encoste o polegar na base dos dedos, sem levantá-lo.', pattern: { f: ['short', 'short', 'short', 'short'], t: 'fold' } },
    { id: 'alpha-f', letter: 'F', name: 'éfe', shape: 'Polegar e indicador se tocam formando um círculo; médio, anelar e mínimo estendidos para cima.',
      palm: 'Palma voltada para a câmera, como no sinal de “OK”.',
      tip: 'É o sinal de “OK”: o círculo na frente e três dedos em pé.', pattern: { f: ['ring', 'up', 'up', 'up'], t: 'touch' } },
    { id: 'alpha-g', letter: 'G', name: 'gê', shape: 'Indicador estendido para cima; demais dedos fechados; polegar por cima ou aberto para o lado.',
      palm: 'Mão de frente para a câmera, indicador apontando para cima.',
      tip: 'O indicador aponta para cima, com os outros dedos fechados.', pattern: { f: ['up', 'bent', 'bent', 'bent'], t: 'over' } },
    { id: 'alpha-h', letter: 'H', name: 'agá', shape: 'Indicador estendido para cima e médio estendido para o lado, formando um ângulo; anelar, mínimo e polegar dobrados.',
      palm: 'Como na foto: indicador em pé e médio apontando para o lado.',
      tip: 'Aponte o indicador para cima e o médio para o lado, como na imagem.', pattern: { f: ['side', 'side', 'bent', 'bent'], t: 'over' } },
    { id: 'alpha-i', letter: 'I', name: 'i', shape: 'Só o mindinho estendido para cima; demais dedos fechados.',
      tip: 'O menor dedo fica de pé.', pattern: { f: ['bent', 'bent', 'bent', 'up'], t: 'fold' } },
    { id: 'alpha-j', letter: 'J', name: 'jota', shape: 'Como o I, com o mindinho desenhando uma curva curta para baixo.',
      move: 'Desenhe uma curva curta com o mindinho, como um gancho.',
      tip: 'O J é o I “escrevendo” uma curva no ar.', pattern: { f: ['bent', 'bent', 'bent', 'up'], t: 'fold' } },
    { id: 'alpha-k', letter: 'K', name: 'cá', shape: 'Indicador e médio abertos em V, com o polegar entre eles; anelar e mínimo dobrados.',
      tip: 'Um V com o polegar no meio.', pattern: { f: ['spread', 'spread', 'bent', 'bent'], t: 'between' } },
    { id: 'alpha-l', letter: 'L', name: 'êle', shape: 'Indicador estendido para cima e polegar estendido para o lado, formando um L.',
      palm: 'Palma voltada para quem lê, polegar na horizontal.',
      tip: 'A própria forma da letra L.', pattern: { f: ['up', 'bent', 'bent', 'bent'], t: 'up90' } },
    { id: 'alpha-m', letter: 'M', name: 'ême', shape: 'Punho fechado com o polegar passando por baixo de três dedos.',
      palm: 'Mão de perfil: palma de lado, punho fechado.',
      tip: 'Três dedos “cobertos” pelo polegar.', pattern: { f: ['bent', 'bent', 'bent', 'bent'], t: 'under3' } },
    { id: 'alpha-n', letter: 'N', name: 'êne', shape: 'Punho fechado com o polegar passando por baixo de dois dedos.',
      palm: 'Mão de perfil: palma de lado, punho fechado.',
      tip: 'Como o M, mas com dois dedos.', pattern: { f: ['bent', 'bent', 'bent', 'bent'], t: 'under2' } },
    { id: 'alpha-o', letter: 'O', name: 'ó', shape: 'Todos os dedos curvados até tocarem o polegar, formando um O.',
      palm: 'Mão de perfil: palma de lado, para a câmera ver o círculo do O.',
      tip: 'Um anel perfeito com a mão.', pattern: { f: ['curve', 'curve', 'curve', 'curve'], t: 'out' } },
    { id: 'alpha-p', letter: 'P', name: 'pê', shape: 'Indicador estendido na horizontal e médio apontando para baixo, com o polegar entre eles; como o K girado.',
      tip: 'Gire o K para o lado: indicador na horizontal e médio para baixo.', pattern: { f: ['down', 'down', 'bent', 'bent'], t: 'between' } },
    { id: 'alpha-q', letter: 'Q', name: 'cê', shape: 'Indicador estendido apontando para baixo; demais dedos fechados.',
      palm: 'Mão de frente para a câmera, indicador apontando para baixo.',
      tip: 'O G de cabeça para baixo.', pattern: { f: ['down', 'bent', 'bent', 'bent'], t: 'over' } },
    { id: 'alpha-r', letter: 'R', name: 'érre', shape: 'Indicador e médio cruzados; polegar e demais dedos recolhidos.',
      tip: 'Dois dedos cruzados como um “X” pequeno.', pattern: { f: ['cross', 'cross', 'bent', 'bent'], t: 'fold' } },
    { id: 'alpha-s', letter: 'S', name: 'ésse', shape: 'Punho fechado com o polegar sobre os dedos.',
      palm: 'Mão de perfil: palma de lado, punho fechado com o polegar por cima.',
      tip: 'Punho firme, polegar por cima.', pattern: { f: ['bent', 'bent', 'bent', 'bent'], t: 'over' } },
    { id: 'alpha-t', letter: 'T', name: 'tê', shape: 'Polegar e indicador se tocam; médio, anelar e mínimo estendidos para cima. Não é punho fechado.',
      palm: 'Palma voltada para a câmera, com os três dedos em pé e o polegar tocando o indicador.',
      tip: 'Três dedos em pé e o polegar tocando o indicador.', pattern: { f: ['ring', 'up', 'up', 'up'], t: 'touch' } },
    { id: 'alpha-u', letter: 'U', name: 'u', shape: 'Indicador e médio estendidos juntos; anelar e mínimo dobrados.',
      tip: 'Dois dedos juntos, bem alinhados.', pattern: { f: ['up', 'up', 'bent', 'bent'], t: 'fold' } },
    { id: 'alpha-v', letter: 'V', name: 'vê', shape: 'Indicador e médio estendidos e afastados em V; polegar dobrado.',
      tip: 'A letra V desenhada com os dedos.', pattern: { f: ['spread', 'spread', 'bent', 'bent'], t: 'fold' } },
    { id: 'alpha-w', letter: 'W', name: 'dáblio', shape: 'Indicador, médio e anelar estendidos e inclinados; polegar envolve os demais.',
      tip: 'Três dedos inclinados, como dois V ligados.', pattern: { f: ['spread', 'spread', 'spread', 'bent'], t: 'fold' } },
    { id: 'alpha-x', letter: 'X', name: 'xis', shape: 'Indicador dobrado em forma de gancho; demais dedos fechados.',
      tip: 'Um dedo “gancho”.', pattern: { f: ['hook', 'bent', 'bent', 'bent'], t: 'fold' } },
    { id: 'alpha-y', letter: 'Y', name: 'ípsilon', shape: 'Polegar e mindinho estendidos; indicador, médio e anelar dobrados.',
      palm: 'Palma voltada para a câmera, polegar e mindinho bem afastados.',
      tip: 'Como o sinal de “hang loose”: polegar e mindinho abertos.', pattern: { f: ['bent', 'bent', 'bent', 'up'], t: 'wide' } },
    { id: 'alpha-z', letter: 'Z', name: 'zê', shape: 'Indicador estendido desenhando um Z no ar; demais dedos fechados.',
      move: 'Desenhe um Z curto com o indicador: vai, volta e desce.',
      tip: 'A mão “escreve” a letra no espaço.', pattern: { f: ['up', 'bent', 'bent', 'bent'], t: 'fold' } }
  ];

  const alphaById = id => ALPHABET.find(a => a.id === id);
  const alphaByLetter = letter => ALPHABET.find(a => a.letter === letter);
  const ALPHA_CARDS = ALPHABET.map(a => ({
    id: a.id, letter: a.letter, word: `${a.letter} — ${a.name}`, group: 'Alfabeto', icon: 'hand', anim: 'none',
    hand: a.shape, where: a.palm || 'Palma voltada para frente, na altura do peito ou do rosto.',
    move: a.move || 'Forma estática: segure a configuração sem movimento.',
    face: 'Expressão neutra e olhar para quem lê.', tip: a.tip, alpha: true
  }));

  /* ---------- Estado ---------- */
  const S = { mode: 'lessons', openId: null, alphaId: null, practice: null, deck: [], deckIdx: 0, flipped: false, quiz: null };

  /* ---------- Utilidades ---------- */
  const byId = id => SIGNS.find(s => s.id === id) || ALPHA_CARDS.find(a => a.id === id);
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const toast = msg => { if (window.FitCoach && window.FitCoach.toast) window.FitCoach.toast(msg); };
  const agentSay = (msg, opts) => { try { if (window.FitCoach && window.FitCoach.agentSay) window.FitCoach.agentSay(msg, opts); } catch (e) {} };
  // Na voz, letras do alfabeto são faladas só como a letra ("D"), não "D — de".
  const speakName = s => s ? (s.alpha ? s.letter : s.word) : '';

  /* Coach analítico de Libras: fala a correção medida quando ela se mantém
     por um instante. Cada frase é falada uma vez; se o mesmo erro persistir,
     o coach só lembra da figura de referência e espera a mão mudar. */
  let handAdviceText = '', handAdviceAt = 0, handAdviceSpokenAt = 0;
  let handAdviceSpokenText = '', handAdviceRepeatAt = 0;
  function speakHandAdvice(msg) {
    if (!msg) {
      handAdviceText = ''; handAdviceAt = 0;
      handAdviceSpokenText = ''; handAdviceRepeatAt = 0;
      return;
    }
    const t = performance.now();
    if (msg !== handAdviceText) { handAdviceText = msg; handAdviceAt = t; return; }
    if (t - handAdviceAt < 900) return;

    // Frase nova: fala assim que ela se mantiver por um instante.
    if (msg !== handAdviceSpokenText) {
      if (t - handAdviceSpokenAt < 2200) return;
      handAdviceSpokenAt = t;
      handAdviceSpokenText = msg;
      handAdviceRepeatAt = 0;
      agentSay(msg, { force: true });
      return;
    }

    // A mesma correção continua: não repete a frase. Depois de 6 s, lembra
    // uma única vez da figura de referência e espera a mão mudar.
    if (handAdviceRepeatAt || t - handAdviceSpokenAt < 6000) return;
    handAdviceRepeatAt = t;
    const reminder = /balan|movimento|toque|c[íi]rculo|gire/i.test(handAdviceSpokenText)
      ? 'Faça o movimento junto com a figura de referência.'
      : /palma|pulso/i.test(handAdviceSpokenText)
        ? 'Compare a palma com a figura de referência.'
        : 'Observe a figura de referência e copie a posição da mão.';
    agentSay(reminder, { force: true });
  }

  /* Foto real da mão para cada letra (frame do vídeo "Alfabeto em Libras" — Neto Libras) */
  function alphaGlyphSvg(a) {
    return `<span class="alpha-figure">
      <img class="alpha-real-hand" src="hands/${esc(a.letter.toLowerCase())}.png" alt="Configuração real da mão para a letra ${esc(a.letter)}" loading="lazy">
    </span>`;
  }

  /* ---------- Ícones apenas (a lógica dos sinais continua a mesma) ----------
     Substituem o ícone genérico de Obrigado, Por favor e Eu nas figuras.
     Usam currentColor para acompanhar o tema (roxo / verde ao aprender). */
  function iconSvg(body) {
    return `<span class="sign-custom-icon"><svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg></span>`;
  }
  const CUSTOM_ICONS = {
    // mão plana junto ao rosto
    obrigado: iconSvg('<circle cx="14" cy="25" r="9" fill="none" stroke="currentColor" stroke-width="2.5"/><rect x="26" y="20" width="16" height="10" rx="4" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M26 25h-5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>'),
    // duas mãos unidas pelos dedos médios, aproximando-se do peito
    'por-favor': iconSvg('<rect x="4" y="14" width="16" height="14" rx="4" fill="none" stroke="currentColor" stroke-width="2.5"/><rect x="28" y="14" width="16" height="14" rx="4" fill="none" stroke="currentColor" stroke-width="2.5"/><rect x="18" y="18" width="12" height="6" rx="3" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M24 32v6m-3-3l3 3 3-3" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="43" r="3" fill="none" stroke="currentColor" stroke-width="2.5"/>'),
    // indicador apontando para o peito
    eu: iconSvg('<circle cx="24" cy="30" r="10" fill="none" stroke="currentColor" stroke-width="2.5"/><rect x="29" y="9" width="13" height="14" rx="4" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M29 21v9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>')
  };
  function signIconHtml(s, filled = false) {
    if (!s) return '<i class="ph ph-hand"></i>';
    if (CUSTOM_ICONS[s.id]) return CUSTOM_ICONS[s.id];
    return `<i class="${filled ? 'ph-fill' : 'ph'} ph-${esc(s.icon || 'hand')}"></i>`;
  }

  /* Figura de referência mostrada junto da prática com a câmera.
     Letras usam a foto real da mão; sinais do vocabulário (ex.: COMER)
     usam o ícone animado do sinal com a configuração, o ponto e o movimento. */
  function targetFigureHtml(id) {
    const a = alphaById(id);
    if (a) {
      return `
        <div class="prac-target-figure">
          ${alphaGlyphSvg(a)}
          <div class="min-w-0">
            <p class="text-[11px] font-bold text-sky-200">Imagem de referência — letra ${esc(a.letter)}</p>
            <p class="text-[10px] text-gray-200 leading-snug">${esc(a.shape)}</p>
            <p class="text-[10px] text-gray-400 leading-snug">${esc(a.palm || 'Palma voltada para frente.')}</p>
          </div>
        </div>`;
    }

    const s = byId(id);
    if (!s || s.alpha) return '';
    const d = window.LibrasHands && window.LibrasHands.describe
      ? window.LibrasHands.describe(id) : null;
    return `
      <div class="prac-target-figure">
        <span class="sign-figure anim-${esc(s.anim || 'none')}" aria-hidden="true">
          ${signIconHtml(s, true)}
        </span>
        <div class="min-w-0">
          <p class="text-[11px] font-bold text-sky-200">Figura de referência — ${esc(s.word)}</p>
          <p class="text-[10px] text-gray-200 leading-snug">Mão: ${esc(s.handshape || s.hand)}</p>
          <p class="text-[10px] text-gray-400 leading-snug">Onde: ${esc(s.where)} • Movimento: ${esc((d && d.motion) || s.move)}</p>
        </div>
      </div>`;
  }

  function storageKey() {
    const p = window.FitCoach && window.FitCoach.getActivePlayer && window.FitCoach.getActivePlayer();
    return `fitcoach:libras:${p ? p.id : 'GUEST'}`;
  }
  function loadProgress() {
    try {
      const o = JSON.parse(localStorage.getItem(storageKey()) || '{}');
      return { learned: Array.isArray(o.learned) ? o.learned : [], bestQuiz: o.bestQuiz || 0 };
    } catch (e) { return { learned: [], bestQuiz: 0 }; }
  }
  function saveProgress(p) { try { localStorage.setItem(storageKey(), JSON.stringify(p)); } catch (e) {} }
  function setLearned(id, on) {
    const p = loadProgress();
    const has = p.learned.includes(id);
    if (on && !has) p.learned.push(id);
    if (!on && has) p.learned = p.learned.filter(x => x !== id);
    saveProgress(p);
  }
  const isLearned = id => loadProgress().learned.includes(id);

  function renderProgress() {
    const n = loadProgress().learned.filter(id => byId(id)).length;
    $('librasProgressText').textContent = `${n} de ${SIGNS.length} sinais`;
    $('librasProgressBar').style.width = `${(n / SIGNS.length) * 100}%`;
  }

  /* ---------- Aba: lições ---------- */
  function viewLessons() {
    if (S.openId) return viewLessonDetail(byId(S.openId));
    const learned = new Set(loadProgress().learned);
    let html = hasCam('oi') ? `<p class="mb-3 p-2.5 rounded-xl bg-sky-500/15 border border-sky-400/40 text-xs text-sky-100"><i class="ph ph-camera mr-1"></i><strong>Prática com a câmera:</strong> toque em um sinal e depois em “Praticar com a câmera” para a câmera ler suas mãos e mostrar onde e como fazer.</p>` : '';
    GROUPS.forEach(g => {
      const items = SIGNS.filter(s => s.group === g);
      if (!items.length) return;
      html += `<p class="lib-group">${esc(g)}</p><div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">`;
      html += items.map(s => `
        <button type="button" data-action="open" data-id="${s.id}" class="sign-card ${learned.has(s.id) ? 'done' : ''}">
          <span class="sign-emoji">${signIconHtml(s)}</span>
          <span class="sign-word">${esc(s.word)}</span>
          ${learned.has(s.id) ? '<span class="sign-check" aria-label="aprendido"><i class="ph-bold ph-check"></i></span>' : ''}
        </button>`).join('');
      html += '</div>';
    });
    html += `
      <button type="button" data-action="goto-alphabet" class="w-full mt-1 py-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/40 text-xs font-semibold text-indigo-100 transition">
        <i class="ph-bold ph-hand mr-1.5"></i>Estudar o alfabeto A–Z
      </button>`;
    return html;
  }

  function viewLessonDetail(s) {
    const idx = SIGNS.indexOf(s);
    const done = isLearned(s.id);
    const params = [
      ['hand', 'Configuração da mão', s.handshape || s.hand],
      ['map-pin', 'Ponto de articulação', s.where],
      ['arrows-clockwise', 'Movimento', s.move],
      ['hand-palm', 'Orientação da palma', s.palm || '—'],
      ['smiley', 'Expressão facial', s.face]
    ];
    return `
      <button type="button" data-action="back" class="text-[11px] text-sky-300 hover:text-sky-100 mb-2"><i class="ph-bold ph-arrow-left mr-1"></i>Todos os sinais</button>
      <div class="lesson-hero">
        <div class="lesson-emoji anim-${s.anim}">${signIconHtml(s)}</div>
        <div>
          <p class="text-[11px] font-mono text-sky-300">${esc(s.group)} • sinal ${idx + 1} de ${SIGNS.length}</p>
          <h3 class="font-display text-xl font-black text-white">${esc(s.word)}</h3>
          <p class="text-[11px] text-gray-400">${esc(s.handshape || '')}</p>
        </div>
      </div>
      <div class="lesson-param-grid my-3">
        ${params.map(r => `
          <div class="lesson-param">
            <i class="ph ph-${r[0]}"></i>
            <div><span>${r[1]}</span><p>${esc(r[2])}</p></div>
          </div>`).join('')}
      </div>
      <p class="lesson-memory mb-2"><i class="ph-fill ph-brain mr-1"></i><strong>Memória:</strong> ${esc(s.memory || s.tip)}</p>
      <p class="text-[11px] text-amber-300 mb-3"><i class="ph-fill ph-lightbulb mr-1"></i>${esc(s.tip)}</p>
      ${!hasCam(s.id) ? `<p class="text-[11px] text-gray-400 mb-2">Prática com câmera indisponível para este sinal (confira se o arquivo libras-hands.js está na mesma pasta).</p>` : ''}
      ${hasCam(s.id) ? `<button type="button" data-action="practice-cam" data-id="${s.id}" class="w-full mb-2 py-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-xs font-bold text-sky-100 transition"><i class="ph-bold ph-camera mr-1.5"></i>Praticar com a câmera (leitura das mãos)</button>` : ''}
      <div class="flex flex-wrap gap-2">
        <button type="button" data-action="toggle-learned" data-id="${s.id}" class="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition ${done ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-100' : 'btn-primary-fit text-white'}">
          ${done ? '<i class="ph-bold ph-check mr-1"></i>Aprendido (toque para desfazer)' : 'Marcar como aprendido'}
        </button>
        <button type="button" data-action="next-sign" data-id="${s.id}" class="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-gray-200 transition">Próximo sinal<i class="ph-bold ph-arrow-right ml-1.5"></i></button>
      </div>`;
  }

  /* ---------- Aba: alfabeto manual ---------- */
  function viewAlphabet() {
    return `
      <div class="mb-2 flex items-center justify-between gap-2">
        <div>
          <h3 class="font-display text-lg font-black text-white">Alfabeto em Libras</h3>
          <p class="text-[11px] text-gray-400">Datilologia: uma forma de mão para cada letra.</p>
        </div>
        <span class="text-[11px] font-mono text-sky-300">${ALPHABET.length} letras</span>
      </div>
      <div class="alpha-grid">
        ${ALPHABET.map(a => `
          <button type="button" data-action="alpha-open" data-id="${a.id}" class="alpha-card" aria-label="Letra ${esc(a.letter)}: ${esc(a.name)}">
            ${alphaGlyphSvg(a)}
            <span class="alpha-letter">${esc(a.letter)}</span>
            <span class="alpha-name">${esc(a.name)}</span>
          </button>`).join('')}
      </div>
      <p class="alpha-note mt-3">Toque em uma letra para ver a configuração da mão, a orientação da palma e o movimento; cada letra pode ser praticada com a câmera. Use o alfabeto para soletrar nomes, lugares e palavras que ainda não têm sinal próprio. <span class="block text-[10px] text-gray-500 mt-1">Mãos reais: frames de “Alfabeto em Libras” — Neto Libras (@netolibras).</span></p>`;
  }

  function viewAlphabetDetail(a) {
    const idx = ALPHABET.indexOf(a);
    const prev = ALPHABET[(idx - 1 + ALPHABET.length) % ALPHABET.length];
    const next = ALPHABET[(idx + 1) % ALPHABET.length];
    const rows = [
      ['Configuração da mão', a.shape],
      ['Orientação da palma', a.palm || 'Palma voltada para frente.'],
      ['Movimento', a.move || 'Estática: segure a configuração.'],
      ['Expressão', 'Neutra, olhando para quem lê.']
    ];
    return `
      <button type="button" data-action="alpha-back" class="text-[11px] text-sky-300 hover:text-sky-100 mb-1.5"><i class="ph-bold ph-arrow-left mr-1"></i>Todo o alfabeto</button>
      <div class="alpha-hero compact">
        ${alphaGlyphSvg(a)}
        <div>
          <p class="text-[10px] font-mono text-sky-300">Letra ${idx + 1} de ${ALPHABET.length}</p>
          <p class="alpha-hero-letter">${esc(a.letter)}</p>
          <p class="alpha-hero-name">${esc(a.name)}</p>
        </div>
      </div>
      <div class="alpha-info-grid my-2">
        ${rows.map(r => `<div class="alpha-info"><span>${r[0]}</span><p>${esc(r[1])}</p></div>`).join('')}
      </div>
      <p class="alpha-compact-note"><i class="ph-fill ph-lightbulb mr-1"></i><strong>Memória:</strong> ${esc(a.tip || 'Mantenha a configuração firme e a palma visível.')}
        <span class="block">Mão real: frame de “Alfabeto em Libras” — Neto Libras (@netolibras).</span>
        <span class="block">Conferência aproximada: confirme com um instrutor ou no INES.</span></p>
      <div class="flex flex-wrap items-center gap-1.5">
        ${hasCam(a.id) ? `<button type="button" data-action="practice-cam" data-id="${a.id}" class="flex-1 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-[11px] font-bold text-sky-100 transition"><i class="ph-bold ph-camera mr-1"></i>Praticar ${esc(a.letter)}</button>` : ''}
        <button type="button" data-action="alpha-open" data-id="${prev.id}" class="py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-gray-200">← ${esc(prev.letter)}</button>
        <button type="button" data-action="alpha-open" data-id="${next.id}" class="py-2 px-2.5 rounded-xl btn-primary-fit text-white text-[11px] font-bold">${esc(next.letter)} →</button>
      </div>`;
  }

  /* ---------- Aba: flashcards ---------- */
  function startDeck() {
    const learned = new Set(loadProgress().learned);
    const cards = SIGNS.concat(ALPHA_CARDS);
    const pending = shuffle(cards.filter(s => !learned.has(s.id)));
    const known = shuffle(cards.filter(s => learned.has(s.id)));
    S.deck = pending.concat(known).map(s => s.id);
    S.deckIdx = 0; S.flipped = false;
  }

  function viewCards() {
    if (!S.deck.length) startDeck();
    if (S.deckIdx >= S.deck.length) {
      return `
        <div class="text-center py-6">
          <p class="text-4xl mb-2 text-emerald-300"><i class="ph ph-confetti"></i></p>
          <p class="font-display text-lg font-black text-white mb-1">Você revisou todos os cartões!</p>
          <p class="text-xs text-gray-400 mb-4">Quer testar o que aprendeu?</p>
          <div class="flex gap-2 justify-center">
            <button type="button" data-action="fc-restart" class="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-gray-200">Revisar de novo</button>
            <button type="button" data-action="goto-quiz" class="px-4 py-2.5 rounded-xl btn-primary-fit text-white text-xs font-bold">Fazer o quiz</button>
          </div>
        </div>`;
    }
    const s = byId(S.deck[S.deckIdx]);
    const front = `
      <p class="text-[11px] font-mono text-sky-300 mb-2">COMO SE FAZ O SINAL DE…</p>
      <div class="lesson-emoji anim-${s.anim} mb-2">${signIconHtml(s)}</div>
      <p class="font-display text-2xl font-black text-white">${esc(s.word)}</p>
      <p class="text-[11px] text-gray-400 mt-3">Toque no cartão para ver a resposta</p>`;
    const back = `
      <p class="text-[11px] font-mono text-sky-300 mb-2">${esc(s.word).toUpperCase()}</p>
      <div class="text-left space-y-1.5 w-full">
        <p class="text-xs text-gray-100"><strong class="text-sky-200">Mão:</strong> ${esc(s.hand)}</p>
        <p class="text-xs text-gray-100"><strong class="text-sky-200">Onde:</strong> ${esc(s.where)}</p>
        <p class="text-xs text-gray-100"><strong class="text-sky-200">Movimento:</strong> ${esc(s.move)}</p>
        <p class="text-xs text-gray-100"><strong class="text-sky-200">Expressão:</strong> ${esc(s.face)}</p>
      </div>`;
    return `
      <p class="text-[11px] text-gray-400 mb-1.5 text-center">Cartão ${S.deckIdx + 1} de ${S.deck.length}</p>
      <button type="button" data-action="flip" class="flashcard ${S.flipped ? 'flipped' : ''}" aria-live="polite">${S.flipped ? back : front}</button>
      <div class="flex gap-2 mt-3 ${S.flipped ? '' : 'opacity-40 pointer-events-none'}">
        <button type="button" data-action="fc-again" class="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-gray-200">Preciso revisar</button>
        <button type="button" data-action="fc-know" class="flex-1 py-2.5 rounded-xl btn-primary-fit text-white text-xs font-bold"><i class="ph-bold ph-check mr-1"></i>Já sei</button>
      </div>`;
  }

  /* ---------- Aba: quiz ---------- */
  function buildQuiz() {
    const picks = shuffle(SIGNS).slice(0, 6);
    const qs = picks.map((s, i) => {
      const others = shuffle(SIGNS.filter(o => o.id !== s.id));
      const build = (field, prompt, detail) => {
        const seen = new Set([s[field]]);
        const wrong = [];
        for (const o of others) {
          if (!seen.has(o[field])) { seen.add(o[field]); wrong.push(o); }
          if (wrong.length === 3) break;
        }
        const opts = shuffle([s].concat(wrong)).map(o => ({ text: o[field], correct: o.id === s.id }));
        return { id: s.id, prompt, detail, opts };
      };
      switch (i % 4) {
        case 0:
          // Descrição -> palavra
          return {
            id: s.id, prompt: 'Qual sinal é descrito abaixo?',
            detail: `Mão: ${s.handshape || s.hand}  •  Onde: ${s.where}  •  Movimento: ${s.move}`,
            opts: shuffle([s].concat(others.slice(0, 3))).map(o => ({ text: o.word, correct: o.id === s.id }))
          };
        case 1:
          return build('move', `Qual é o movimento do sinal de “${s.word}”?`, '');
        case 2:
          return build('where', `Onde o sinal de “${s.word}” é feito?`, '');
        default:
          return build('face', `Qual é a expressão facial do sinal de “${s.word}”?`, '');
      }
    });
    const alphaQs = shuffle(ALPHABET).slice(0, 2).map(a => {
      const others = shuffle(ALPHABET.filter(o => o.id !== a.id)).slice(0, 3);
      const opts = shuffle([a].concat(others)).map(o => ({ text: o.letter, correct: o.id === a.id }));
      return {
        id: a.id, prompt: 'Qual letra do alfabeto em Libras combina com esta mão?',
        detail: `Configuração: ${a.shape}`, opts, alpha: true
      };
    });
    S.quiz = { qs: qs.concat(alphaQs), i: 0, score: 0, picked: -1, finished: false };
  }

  function viewQuiz() {
    const q = S.quiz;
    if (!q) {
      const best = loadProgress().bestQuiz;
      return `
        <div class="text-center py-6">
          <p class="text-4xl mb-2 text-sky-300"><i class="ph ph-question"></i></p>
          <p class="font-display text-lg font-black text-white mb-1">Quiz de Libras</p>
          <p class="text-xs text-gray-400 mb-4">8 perguntas rápidas de sinais e alfabeto. Cada acerto marca o sinal como aprendido.${best ? `<br>Melhor resultado: <strong class="text-emerald-300">${best}/8</strong>` : ''}</p>
          <button type="button" data-action="quiz-start" class="px-6 py-3 rounded-xl btn-primary-fit text-white text-xs font-bold">Começar quiz</button>
        </div>`;
    }
    if (q.finished) {
      const msg = q.score === q.qs.length ? 'Perfeito!' : q.score >= 4 ? 'Muito bem!' : 'Continue praticando — você chega lá!';
      return `
        <div class="text-center py-6">
          <p class="text-xs font-mono text-sky-300 mb-1">RESULTADO</p>
          <p class="font-display text-4xl font-black text-emerald-400 mb-1">${q.score} / ${q.qs.length}</p>
          <p class="text-sm text-gray-200 mb-4">${msg}</p>
          <div class="flex gap-2 justify-center">
            <button type="button" data-action="quiz-start" class="px-4 py-2.5 rounded-xl btn-primary-fit text-white text-xs font-bold">Tentar de novo</button>
            <button type="button" data-action="goto-lessons" class="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-gray-200">Voltar às lições</button>
          </div>
        </div>`;
    }
    const cur = q.qs[q.i];
    const answered = q.picked >= 0;
    const opts = cur.opts.map((o, k) => {
      let cls = 'quiz-opt';
      if (answered) { if (o.correct) cls += ' correct'; else if (k === q.picked) cls += ' wrong'; }
      return `<button type="button" data-action="quiz-pick" data-k="${k}" class="${cls}" ${answered ? 'disabled' : ''}>${esc(o.text)}</button>`;
    }).join('');
    const sign = byId(cur.id);
    const answerLabel = cur.alpha ? `A letra era “${esc(sign.letter)}”.` : `O sinal era “${esc(sign.word)}”.`;
    return `
      <p class="text-[11px] text-gray-400 mb-1">Pergunta ${q.i + 1} de ${q.qs.length}</p>
      <p class="font-bold text-sm text-white mb-1">${esc(cur.prompt)}</p>
      ${cur.detail ? `<p class="text-xs text-sky-100 bg-sky-500/10 border border-sky-400/25 rounded-lg p-2 mb-2 leading-relaxed">${esc(cur.detail)}</p>` : ''}
      <div class="grid gap-2">${opts}</div>
      ${answered ? `
        <p class="text-xs mt-3 ${cur.opts[q.picked].correct ? 'text-emerald-300' : 'text-rose-300'}">
          ${cur.opts[q.picked].correct ? 'Correto!' : `Incorreto. ${answerLabel}`}
        </p>
        <button type="button" data-action="quiz-next" class="mt-2 w-full py-2.5 rounded-xl btn-primary-fit text-white text-xs font-bold">${q.i + 1 >= q.qs.length ? 'Ver resultado' : 'Próxima'}</button>` : ''}`;
  }

  /* ---------- Prática com câmera (leitura das mãos) ---------- */
  const PRAC_TARGET = 3;
  const hasCam = id => !!(window.LibrasHands && window.LibrasHands.has(id));

  function practiceHtml(s) {
    const d = window.LibrasHands.describe(s.id);
    return `
      <button type="button" data-action="prac-back" class="text-[11px] text-sky-300 hover:text-sky-100 mb-2"><i class="ph-bold ph-arrow-left mr-1"></i>Voltar à lição</button>
      <div class="flex items-center justify-between mb-2">
        <h3 class="font-display text-lg font-black text-white">${signIconHtml(s)} ${esc(s.word)}</h3>
        <span class="text-[11px] font-mono text-sky-300">Acertos: <strong id="pracReps" class="text-emerald-300">0 / ${PRAC_TARGET}</strong></span>
      </div>
      ${targetFigureHtml(s.id)}
      <div class="prac-wrap">
        <canvas id="pracCanvas" width="640" height="360"></canvas>
        <div id="pracMsg" class="prac-msg hidden">Abrindo a câmera…</div>
      </div>
      <div class="prac-guided-row">
        <div class="handshape-figure"><i class="ph ph-hand"></i><small id="pracShapeNow">${esc(d.shape)}</small></div>
        <div class="flex-1 min-w-0">
          <p id="pracStageLabel" class="text-[11px] font-bold text-sky-200">Etapa 1 — configuração da mão</p>
          <p id="pracHint" class="prac-hint">Fique a ~1 m da câmera. Vou orientar a forma da mão, a posição (ex.: ao lado do rosto) e o movimento.</p>
        </div>
      </div>
      <div id="pracDone" class="hidden mb-2 p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/60 text-xs text-emerald-100 text-center font-semibold">
        Muito bem! Sinal marcado como aprendido.
      </div>
      <div class="flex gap-2">
        <button type="button" data-action="prac-reset" class="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-gray-200">Zerar acertos</button>
        <button type="button" data-action="prac-next" data-id="${s.id}" class="flex-1 py-2.5 rounded-xl btn-primary-fit text-white text-xs font-bold">Próximo sinal<i class="ph-bold ph-arrow-right ml-1.5"></i></button>
      </div>`;
  }

  function stopPractice() {
    if (window.LibrasHands) window.LibrasHands.stop();
    handAdviceText = ''; handAdviceAt = 0; handAdviceSpokenAt = 0;
    handAdviceSpokenText = ''; handAdviceRepeatAt = 0;
    S.practice = null;
    if (window.FitCoach && window.FitCoach.game) window.FitCoach.game.librasPracticeActive = false;
  }

  // A prática de mãos precisa da câmera só para ela: libera a câmera do treino
  function releasePoseCamera() {
    try {
      if (window.FitCoach && window.FitCoach.stopCamera) window.FitCoach.stopCamera();
    } catch (e) {}
  }

  const clamp01 = v => Math.max(0, Math.min(1, v || 0));
  const STAGE_NAMES = ['configuração da mão', 'posição da mão', 'movimento'];
  function setChip(el, ok) { const e = $(el); if (e) e.classList.toggle('ok', !!ok); }
  function syncStages(st) {
    const stage = st.stage || 0;
    const done = st.stageDone || [false, false, false];
    for (let i = 0; i < 3; i++) {
      const el = $(`pracStep${i}`);
      if (el) {
        el.classList.toggle('active', i === stage && !st.complete);
        el.classList.toggle('ok', !!done[i]);
      }
      const bar = $(`pracBar${i}`);
      if (bar) {
        const p = st.stageProgress && st.stageProgress[i] != null ? st.stageProgress[i] : (done[i] ? 1 : 0);
        bar.style.width = `${Math.round(clamp01(p) * 100)}%`;
      }
    }
    const lab = $('pracStageLabel');
    if (lab) lab.textContent = st.complete
      ? 'Sinal completo! Repita para fixar.'
      : `Etapa ${stage + 1} — ${STAGE_NAMES[stage] || ''}`;
    const fig = $('pracShapeNow');
    if (fig) fig.textContent = st.shapeName || '—';
  }

  function openPractice(id) {
    const s = byId(id);
    if (!s || !hasCam(id)) return;
    stopPractice();
    releasePoseCamera();
    if (window.FitCoach && window.FitCoach.game) window.FitCoach.game.librasPracticeActive = true;
    S.practice = id; S.openId = id;
    $('librasView').innerHTML = practiceHtml(s);
    agentSay(`Vamos praticar ${speakName(s)}. Mostre a mão para a câmera e siga minhas instruções.`);
    window.LibrasHands.start({
      id, canvas: $('pracCanvas'), target: PRAC_TARGET,
      cameraDeviceId: (document.getElementById('cameraSelect')?.value || localStorage.getItem('fitcoach:selectedCamera:v1') || ''),
      onMessage: m => { const e = $('pracMsg'); if (e) { e.textContent = m; e.classList.toggle('hidden', !m); } },
      onError: m => { const e = $('pracMsg'); if (e) { e.textContent = m; e.classList.remove('hidden'); } },
      onStatus: st => {
        const h = $('pracHint'); if (h) h.textContent = st.hint;
        speakHandAdvice(st.advice);
        setChip('chipShape', st.shape); setChip('chipZone', st.zone); setChip('chipMove', st.motion);
        syncStages(st);
      },
      onRep: n => {
        speakHandAdvice(''); // acertou: libera as dicas para a próxima repetição
        const e = $('pracReps'); if (e) e.textContent = `${n} / ${PRAC_TARGET}`;
        if (n >= PRAC_TARGET) {
          setLearned(id, true); renderProgress();
          const d = $('pracDone'); if (d) d.classList.remove('hidden');
          agentSay(`Muito bem! Você aprendeu ${speakName(s)}.`);
          toast(`Você aprendeu “${s.word}”!`);
        } else {
          agentSay(`Acertou! Faltam ${PRAC_TARGET - n}.`);
          toast(`Acertou! ${n} de ${PRAC_TARGET}`);
        }
      }
    });
  }

  /* ---------- Frase -> Libras (sinais + soletração) ---------- */
  const PHRASE_REPS = 2;
  const normalize = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const LEXICON = [
    { words: ['por', 'favor'], id: 'por-favor' },
    { words: ['tudo', 'bem'], id: 'tudo-bem' },
    { words: ['como', 'vai'], id: 'tudo-bem' },
    { words: ['oi', 'ola', 'alo', 'hey', 'hello'], id: 'oi' },
    { words: ['tchau', 'adeus', 'ate', 'logo'], id: 'tchau' },
    { words: ['obrigado', 'obrigada', 'valeu', 'gracas'], id: 'obrigado' },
    { words: ['sim', 'claro', 'certo'], id: 'sim' },
    { words: ['nao', 'nunca'], id: 'nao' },
    { words: ['eu', 'me', 'mim'], id: 'eu' },
    { words: ['voce', 'vc', 'te', 'ti'], id: 'voce' },
    { words: ['comer', 'comida', 'alimento'], id: 'comer' },
    { words: ['beber', 'bebida', 'agua'], id: 'beber' },
    { words: ['parabens', 'aplauso', 'felicidades'], id: 'aplauso' }
  ].map(e => ({ id: e.id, words: e.words.map(normalize) })).sort((a, b) => b.words.length - a.words.length);

  function convertPhrase(text) {
    const words = normalize(text).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    const tokens = [];
    let i = 0;
    while (i < words.length) {
      let match = null;
      for (const entry of LEXICON) {
        if (entry.words.every((w, k) => words[i + k] === w)) { match = entry; break; }
      }
      if (match) {
        const sign = byId(match.id);
        tokens.push({ type: 'sign', id: match.id, label: match.words.join(' '), word: sign ? sign.word : match.id });
        i += match.words.length;
        continue;
      }
      // Palavra sem sinal no vocabulário: soletra com o alfabeto manual
      for (const ch of words[i].toUpperCase().split('')) {
        const a = alphaByLetter(ch);
        if (a) tokens.push({ type: 'letter', id: a.id, label: ch, word: `Letra ${ch}` });
      }
      i++;
    }
    if (!tokens.length) return null;
    return { text: text.trim(), tokens, idx: 0, done: tokens.map(() => 0), finished: false };
  }

  function phraseResultHtml(p) {
    const letters = p.tokens.filter(t => t.type === 'letter').length;
    const signs = p.tokens.length - letters;
    const chips = p.tokens.map((t, i) => {
      const alpha = t.type === 'letter' ? alphaById(t.id) : null;
      const sign = byId(t.id);
      const glyph = alpha ? alphaGlyphSvg(alpha)
        : sign ? signIconHtml(sign) : '<i class="ph ph-hand"></i>';
      const state = p.finished || p.done[i] >= PHRASE_REPS ? 'done' : (i === p.idx && !p.finished ? 'active' : '');
      return `<span class="phrase-chip ${state}" title="${esc(t.word)}">${glyph}<b>${esc(t.label)}</b><small>${alpha ? 'soletrar' : esc(sign ? sign.word : '')}</small></span>`;
    }).join('<span class="phrase-arrow">›</span>');
    return `
      <div class="phrase-summary">Frase convertida em <b>${signs} sinal(is)</b> e <b>${letters} letra(s)</b> soletrada(s).</div>
      <div class="phrase-chips">${chips}</div>
      ${!p.finished ? `
        <div class="flex flex-wrap gap-2">
          <button type="button" data-action="phrase-practice" class="flex-1 py-2.5 rounded-xl btn-primary-fit text-white text-xs font-bold"><i class="ph-bold ph-camera mr-1.5"></i>${p.idx > 0 ? 'Continuar a prática' : 'Praticar com a câmera'}</button>
          <button type="button" data-action="phrase-reset" class="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-gray-200">Reiniciar</button>
        </div>` : `
        <div class="mb-2 p-3 rounded-xl bg-emerald-500/20 border border-emerald-400/60 text-center text-xs font-semibold text-emerald-100">
          <i class="ph-fill ph-check-circle mr-1"></i>Frase praticada por completo! Você percorreu ${p.tokens.length} etapa(s).
        </div>
        <button type="button" data-action="phrase-reset" class="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-gray-200">Praticar de novo</button>`}
      <p class="text-[10px] text-gray-400 mt-2">Palavras que não estão no vocabulário são soletradas letra por letra. Esta é uma aproximação didática: confirme com um instrutor surdo ou no Dicionário do INES.</p>`;
  }

  function viewPhrase() {
    const p = S.phrase;
    return `
      <h3 class="font-display text-lg font-black text-white mb-1">Frase em Libras</h3>
      <p class="text-[11px] text-gray-400 mb-2">Digite uma frase: ela é transformada em sinais do vocabulário e, para palavras desconhecidas, em soletração com o alfabeto. Depois pratique cada etapa com a câmera.</p>
      <textarea id="phraseInput" class="phrase-input" placeholder="Ex.: Oi, tudo bem? Obrigado!">${p ? esc(p.text) : ''}</textarea>
      <div class="flex gap-2 mt-2">
        <button type="button" data-action="phrase-convert" class="flex-1 py-2.5 rounded-xl btn-primary-fit text-white text-xs font-bold"><i class="ph-bold ph-arrows-left-right mr-1.5"></i>Converter para Libras</button>
        <button type="button" data-action="phrase-clear" class="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-gray-200">Limpar</button>
      </div>
      ${p ? phraseResultHtml(p) : ''}`;
  }

  function phrasePracticeHtml(token, p) {
    const idx = p.idx;
    return `
      <button type="button" data-action="phrase-stop" class="text-[11px] text-sky-300 hover:text-sky-100 mb-2"><i class="ph-bold ph-arrow-left mr-1"></i>Voltar à frase</button>
      <div class="flex items-center justify-between gap-2 mb-2">
        <h3 class="font-display text-base font-black text-white"><i class="ph ph-${token.type === 'letter' ? 'hand' : (byId(token.id) || {}).icon || 'hand'}"></i> ${esc(token.label)}</h3>
        <span class="text-[11px] font-mono text-sky-300">Etapa ${idx + 1} / ${p.tokens.length}</span>
      </div>
      <p class="text-[11px] text-gray-400 mb-2 truncate">“${esc(p.text)}”</p>
      <div class="phrase-chips">${p.tokens.map((t, i) => `<span class="phrase-chip ${i === idx ? 'active' : p.done[i] >= PHRASE_REPS ? 'done' : ''}"><b>${esc(t.label)}</b></span>`).join('<span class="phrase-arrow">›</span>')}</div>
      ${targetFigureHtml(token.id)}
      <div class="prac-wrap">
        <canvas id="pracCanvas" width="640" height="360"></canvas>
        <div id="pracMsg" class="prac-msg hidden">Abrindo a câmera…</div>
      </div>
      <div class="prac-guided-row">
        <div class="flex-1 min-w-0">
          <p id="pracStageLabel" class="text-[11px] font-bold text-sky-200">Etapa 1 — configuração da mão</p>
          <p id="pracHint" class="prac-hint">Mostre a mão para a câmera. Vou orientar forma, posição e movimento.</p>
        </div>
      </div>
      <div class="phrase-summary">Acertos desta etapa: <b id="pracReps">0 / ${PHRASE_REPS}</b></div>
      <button type="button" data-action="phrase-skip" class="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-gray-200">Pular esta etapa</button>`;
  }

  function openPhrasePractice() {
    const p = S.phrase;
    if (!p || p.finished || !p.tokens.length) return;
    const token = p.tokens[p.idx];
    if (!hasCam(token.id)) { advancePhraseToken(); return; }

    $('librasView').innerHTML = phrasePracticeHtml(token, p);
    speakHandAdvice('');
    agentSay(`Agora ${token.label}. Siga minhas instruções.`);
    const opts = {
      id: token.id, canvas: $('pracCanvas'), target: PHRASE_REPS,
      cameraDeviceId: (document.getElementById('cameraSelect')?.value || localStorage.getItem('fitcoach:selectedCamera:v1') || ''),
      onMessage: m => { const e = $('pracMsg'); if (e) { e.textContent = m; e.classList.toggle('hidden', !m); } },
      onError: m => { const e = $('pracMsg'); if (e) { e.textContent = m; e.classList.remove('hidden'); } },
      onStatus: st => {
        const h = $('pracHint'); if (h) h.textContent = st.hint;
        const lab = $('pracStageLabel');
        if (lab) lab.textContent = st.complete ? 'Etapa concluída!' : `Etapa ${(st.stage || 0) + 1} — ${STAGE_NAMES[st.stage || 0] || ''}`;
        speakHandAdvice(st.advice);
        setChip('chipShape', st.shape); setChip('chipZone', st.zone); setChip('chipMove', st.motion);
        syncStages(st);
      },
      onRep: n => {
        speakHandAdvice(''); // acertou: libera as dicas para a próxima etapa
        const e = $('pracReps'); if (e) e.textContent = `${n} / ${PHRASE_REPS}`;
        if (n >= PHRASE_REPS) {
          p.done[p.idx] = PHRASE_REPS;
          agentSay('Correto! Vamos para a próxima etapa.');
          setTimeout(() => {
            if (S.phrase === p && S.practice === token.id) advancePhraseToken();
          }, 420);
        } else agentSay('Bom! Repita mais uma vez.');
      }
    };

    // Reaproveita a câmera/modelo entre as palavras da frase
    const reused = window.LibrasHands.setTarget
      ? window.LibrasHands.setTarget(token.id, opts, $('pracCanvas')) : false;
    if (!reused) {
      stopPractice();
      releasePoseCamera();
      if (window.FitCoach && window.FitCoach.game) window.FitCoach.game.librasPracticeActive = true;
      window.LibrasHands.start(opts);
    }
    // Sessão reaproveitada não emite onMessage: esconde o aviso inicial explicitamente
    const msg = $('pracMsg');
    if (msg) { msg.textContent = ''; msg.classList.add('hidden'); }
    S.practice = token.id;
  }

  function advancePhraseToken() {
    const p = S.phrase;
    if (!p || p.finished) return;
    p.idx++;
    if (p.idx >= p.tokens.length) {
      p.finished = true;
      p.idx = p.tokens.length - 1;
      stopPractice();
      render();
      agentSay('Parabéns! Você praticou a frase inteira.');
      toast('Frase praticada por completo!');
    } else {
      openPhrasePractice();
    }
  }

  /* ---------- Render geral ---------- */
  function render() {
    if (S.practice) stopPractice();
    renderProgress();
    document.querySelectorAll('.lmode-btn').forEach(b => b.classList.toggle('selected', b.dataset.lmode === S.mode));
    const view = S.mode === 'cards' ? viewCards()
      : S.mode === 'quiz' ? viewQuiz()
      : S.mode === 'alphabet' ? (S.alphaId ? viewAlphabetDetail(alphaById(S.alphaId) || ALPHABET[0]) : viewAlphabet())
      : S.mode === 'phrase' ? viewPhrase()
      : viewLessons();
    $('librasView').innerHTML = view;
  }

  function setMode(m) {
    S.mode = m;
    if (m !== 'lessons') S.openId = null;
    if (m !== 'alphabet') S.alphaId = null;
    render();
  }

  function showTab(name) {
    const libras = name === 'libras';
    if (!libras && S.practice) { stopPractice(); render(); }
    $('panelTrain').classList.toggle('hidden', libras);
    $('panelLibras').classList.toggle('hidden', !libras);
    $('tabTrain').classList.toggle('active', !libras);
    $('tabLibras').classList.toggle('active', libras);
    if (libras) {
      const g = window.FitCoach && window.FitCoach.game;
      if (!g || ['idle', 'testing', 'ended'].includes(g.phase)) releasePoseCamera();
      render();
    }
  }

  /* ---------- Eventos ---------- */
  document.querySelectorAll('.main-tab').forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));
  document.querySelectorAll('.lmode-btn').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.lmode === 'cards') S.deck = [];
    setMode(b.dataset.lmode);
  }));

  $('librasView').addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const id = el.dataset.id;
    switch (el.dataset.action) {
      case 'open': {
        S.openId = id;
        const s = byId(id);
        if (s) agentSay(`${speakName(s)}. ${s.hand} ${s.where}`);
        render(); break;
      }
      case 'back': S.openId = null; render(); break;
      case 'toggle-learned': setLearned(id, !isLearned(id)); render(); break;
      case 'next-sign': { const n = SIGNS[(SIGNS.indexOf(byId(id)) + 1) % SIGNS.length]; S.openId = n.id; render(); break; }
      case 'practice-cam': openPractice(id); break;
      case 'prac-back': stopPractice(); render(); break;
      case 'prac-reset': {
        window.LibrasHands.resetReps();
        const e = $('pracReps'); if (e) e.textContent = `0 / ${PRAC_TARGET}`;
        const d = $('pracDone'); if (d) d.classList.add('hidden');
        break;
      }
      case 'prac-next': {
        const signIdx = SIGNS.findIndex(s => s.id === id);
        const alphaIdx = ALPHABET.findIndex(a => a.id === id);
        let n;
        if (signIdx >= 0) n = SIGNS[(signIdx + 1) % SIGNS.length];
        else if (alphaIdx >= 0) n = ALPHABET[(alphaIdx + 1) % ALPHABET.length];
        if (!n) break;
        if (alphaIdx >= 0) S.alphaId = n.id;
        if (hasCam(n.id)) openPractice(n.id);
        else { stopPractice(); if (signIdx >= 0) S.openId = n.id; render(); }
        break;
      }
      case 'goto-alphabet': setMode('alphabet'); break;
      case 'alpha-open': {
        S.alphaId = id;
        const a = alphaById(id);
        if (a) agentSay(`${a.letter}. ${a.shape} ${a.palm || ''}`);
        if (S.mode === 'alphabet') render(); else setMode('alphabet');
        break;
      }
      case 'alpha-back': S.alphaId = null; render(); break;
      case 'phrase-convert': {
        const input = $('phraseInput');
        S.phrase = input ? convertPhrase(input.value) : null;
        if (!S.phrase) { toast('Digite uma frase para converter.'); agentSay('Digite uma frase para eu converter.'); }
        else {
          const letters = S.phrase.tokens.filter(t => t.type === 'letter').length;
          agentSay(`Frase convertida: ${S.phrase.tokens.length - letters} sinais e ${letters} letras. Vamos praticar.`);
        }
        render(); break;
      }
      case 'phrase-clear': S.phrase = null; render(); break;
      case 'phrase-practice': openPhrasePractice(); break;
      case 'phrase-stop': stopPractice(); render(); break;
      case 'phrase-skip': advancePhraseToken(); break;
      case 'phrase-reset': {
        const p = S.phrase;
        if (!p) break;
        p.idx = 0; p.finished = false; p.done = p.tokens.map(() => 0);
        render(); break;
      }
      case 'flip': S.flipped = !S.flipped; render(); break;
      case 'fc-know': setLearned(S.deck[S.deckIdx], true); S.deckIdx++; S.flipped = false; render(); break;
      case 'fc-again': S.deckIdx++; S.flipped = false; render(); break;
      case 'fc-restart': S.deck = []; render(); break;
      case 'goto-quiz': setMode('quiz'); break;
      case 'goto-lessons': S.quiz = null; setMode('lessons'); break;
      case 'quiz-start': buildQuiz(); render(); break;
      case 'quiz-pick': {
        const q = S.quiz; if (!q || q.picked >= 0) break;
        q.picked = Number(el.dataset.k);
        const curQ = q.qs[q.i];
        if (curQ.opts[q.picked].correct) {
          q.score++;
          if (!curQ.alpha) setLearned(curQ.id, true);
        }
        render(); break;
      }
      case 'quiz-next': {
        const q = S.quiz; if (!q) break;
        q.picked = -1; q.i++;
        if (q.i >= q.qs.length) {
          q.finished = true;
          const p = loadProgress(); if (q.score > p.bestQuiz) { p.bestQuiz = q.score; saveProgress(p); }
        }
        render(); break;
      }
    }
  });

  // O progresso é salvo por aluno: recarrega quando o aluno ativo muda.
  document.addEventListener('fitcoach:player-changed', () => { S.quiz = null; S.openId = null; S.deck = []; render(); });

  window.FitLibras = { showTab, render, SIGNS };
  render();
})();
