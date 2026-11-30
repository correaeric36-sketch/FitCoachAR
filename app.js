(() => {
    'use strict';

    /* ============================================================
       FitCoach AR — Treinamento em Casa, Cardio HIIT & Acessibilidade em Libras
       Configuração original do MediaPipe Pose preservada integralmente
       ============================================================ */

    const $ = id => document.getElementById(id);
    const canvas = $('gameCanvas');
    const ctx = canvas.getContext('2d');
    const videoEl = $('webcamVideo');
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const now = () => performance.now();
    const lerp = (a, b, t) => a + (b - a) * t;
    const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const angleDeg = (a, b, c) => {
      if (!a || !b || !c) return null;
      const abx = a.x - b.x, aby = a.y - b.y, cbx = c.x - b.x, cby = c.y - b.y;
      const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
      if (!mag) return null;
      return Math.acos(clamp((abx * cbx + aby * cby) / mag, -1, 1)) * (180 / Math.PI);
    };
    const median = arr => {
      const a = arr.filter(v => Number.isFinite(v)).sort((x, y) => x - y);
      if (!a.length) return null;
      const m = a.length >> 1;
      return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
    };

    /* ---------- One Euro filter: suaviza sem atrasar movimentos rápidos ---------- */
    class LowPass {
      constructor() { this.y = null; }
      filter(x, alpha) { this.y = this.y === null ? x : this.y + alpha * (x - this.y); return this.y; }
      reset() { this.y = null; }
    }
    class OneEuroAxis {
      constructor(minCutoff = 1.1, beta = 0.045, dCutoff = 1.0) {
        this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff;
        this.xF = new LowPass(); this.dF = new LowPass(); this.lastT = null;
      }
      alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
      filter(x, t) {
        if (!Number.isFinite(x)) return this.xF.y ?? 0;
        if (this.lastT === null) { this.lastT = t; this.xF.y = x; this.dF.y = 0; return x; }
        const dt = Math.max(1 / 240, Math.min(0.2, t - this.lastT));
        this.lastT = t;
        const dx = (x - (this.xF.y ?? x)) / dt;
        const edx = this.dF.filter(dx, this.alpha(this.dCutoff, dt));
        const cutoff = this.minCutoff + this.beta * Math.abs(edx);
        return this.xF.filter(x, this.alpha(cutoff, dt));
      }
      reset() { this.xF.reset(); this.dF.reset(); this.lastT = null; }
    }
    class PoseSmoother {
      constructor() { this.axes = new Map(); this.lastSeen = 0; }
      reset() { this.axes.clear(); this.lastSeen = 0; }
      filter(raw, t) {
        if (!raw) return null;
        const tSec = t / 1000;
        if (this.lastSeen && t - this.lastSeen > 700) this.reset();
        this.lastSeen = t;
        const out = {};
        for (const k of Object.keys(raw)) {
          const p = raw[k];
          if (!p) continue;
          let ax = this.axes.get(k);
          if (!ax) {
            ax = { x: new OneEuroAxis(1.15, 0.05), y: new OneEuroAxis(1.15, 0.05), z: new OneEuroAxis(0.8, 0.02) };
            this.axes.set(k, ax);
          }
          out[k] = { x: ax.x.filter(p.x, tSec), y: ax.y.filter(p.y, tSec), z: ax.z.filter(p.z || 0, tSec), v: p.v };
        }
        return out;
      }
    }


    /* ---------- Cadastro & Histórico dos Alunos ---------- */
    const STORAGE_PLAYERS_KEY = 'fitcoach:students:v1';
    const STORAGE_ACTIVE_KEY = 'fitcoach:activeStudent:v1';

    const DEFAULT_STUDENTS = [
      {
        id: 'FIT-4821',
        gamerTag: 'ATLETA_LUCAS',
        fullName: 'Lucas Andrade Costa',
        email: 'lucas.fit@fitcoach.com.br',
        city: 'Boituva - SP',
        avatar: 'barbell'
      },
      {
        id: 'FIT-7194',
        gamerTag: 'MARIANA_LIBRAS',
        fullName: 'Mariana Silva Rocha',
        email: 'mariana.ativa@fitcoach.com.br',
        city: 'Sorocaba - SP',
        avatar: 'hand-waving'
      },
      {
        id: 'FIT-9053',
        gamerTag: 'RAFA_CARDIO',
        fullName: 'Rafael Mendes Oliveira',
        email: 'rafael.treino@fitcoach.com.br',
        city: 'Campinas - SP',
        avatar: 'fire'
      }
    ];

    const FAKE_FIRST_NAMES = ['Gabriel', 'Camila', 'Thiago', 'Beatriz', 'Henrique', 'Larissa', 'Matheus', 'Juliana', 'Leonardo', 'Fernanda'];
    const FAKE_LAST_NAMES = ['Almeida', 'Ferreira', 'Nogueira', 'Cardoso', 'Pereira', 'Martins', 'Barbosa', 'Teixeira'];
    const FAKE_CITIES = ['São Paulo - SP', 'Boituva - SP', 'Curitiba - PR', 'Belo Horizonte - MG', 'Florianópolis - SC', 'Campinas - SP'];
    const FAKE_AVATARS = ['barbell', 'person-simple-run', 'hand-waving', 'fire', 'lightning', 'medal'];

    let playersList = [];
    let activePlayer = null;
    let selectedAvatar = 'barbell';
    const AVATAR_ICONS = ['barbell', 'person-simple-run', 'hand-waving', 'fire', 'lightning', 'medal'];
    const LEGACY_AVATARS = { '\u{1F4AA}': 'barbell', '\u{1F3C3}': 'person-simple-run', '\u{1F91F}': 'hand-waving', '\u{1F525}': 'fire', '\u26A1': 'lightning', '\u{1F3C5}': 'medal' };
    const avatarKey = a => AVATAR_ICONS.includes(a) ? a : (LEGACY_AVATARS[a] || 'barbell');
    const avatarHtml = a => `<i class="ph-bold ph-${avatarKey(a)}"></i>`;

    function randomInt(min, max) {
      return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function createRandomStudentProfile() {
      const first = FAKE_FIRST_NAMES[randomInt(0, FAKE_FIRST_NAMES.length - 1)];
      const last = FAKE_LAST_NAMES[randomInt(0, FAKE_LAST_NAMES.length - 1)];
      const num = randomInt(10, 99);
      const cleanFirst = first.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return {
        id: `FIT-${randomInt(1000, 9999)}`,
        gamerTag: `FIT_${cleanFirst.toUpperCase()}${num}`,
        fullName: `${first} ${last}`,
        email: `${cleanFirst.toLowerCase()}${num}@fitcoach.com.br`,
        city: FAKE_CITIES[randomInt(0, FAKE_CITIES.length - 1)],
        avatar: FAKE_AVATARS[randomInt(0, FAKE_AVATARS.length - 1)]
      };
    }

    function loadPlayers() {
      try {
        const raw = localStorage.getItem(STORAGE_PLAYERS_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        playersList = Array.isArray(parsed) && parsed.length ? parsed : DEFAULT_STUDENTS.map(p => ({ ...p }));
        const savedActiveId = localStorage.getItem(STORAGE_ACTIVE_KEY);
        activePlayer = playersList.find(p => p.id === savedActiveId) || playersList[0];
      } catch (e) {
        playersList = DEFAULT_STUDENTS.map(p => ({ ...p }));
        activePlayer = playersList[0];
      }
      persistPlayers();
      syncPlayerUI(activePlayer);
    }

    function persistPlayers() {
      try {
        localStorage.setItem(STORAGE_PLAYERS_KEY, JSON.stringify(playersList));
        if (activePlayer) localStorage.setItem(STORAGE_ACTIVE_KEY, activePlayer.id);
      } catch (e) {}
    }

    function setAvatarSelection(av) {
      selectedAvatar = avatarKey(av);
      document.querySelectorAll('.avatar-opt').forEach(btn => {
        const active = btn.dataset.avatar === selectedAvatar;
        btn.className = `avatar-opt w-7 h-7 rounded-lg text-sm flex items-center justify-center transition ${
          active ? 'bg-emerald-500/25 border border-emerald-400 scale-105' : 'bg-[#0c1218] border border-white/15 hover:border-white/35'
        }`;
      });
    }

    function populateFormWithProfile(profile) {
      $('regGamerTag').value = profile.gamerTag || '';
      $('regFullName').value = profile.fullName || '';
      $('regEmail').value = profile.email || '';
      $('regCity').value = profile.city || '';
      $('regPlayerId').value = profile.id || `FIT-${randomInt(1000, 9999)}`;
      setAvatarSelection(profile.avatar);
    }

    function syncPlayerUI(player) {
      if (!player) return;
      activePlayer = player;
      $('headerPlayerAvatar').innerHTML = avatarHtml(player.avatar);
      $('headerPlayerTag').textContent = player.gamerTag;
      $('headerPlayerId').textContent = `#${player.id}`;

      $('activePlayerAvatarBox').innerHTML = avatarHtml(player.avatar);
      $('activePlayerIdBadge').textContent = `#${player.id}`;
      $('activePlayerSummary').innerHTML = `${player.gamerTag} <span class="font-normal text-gray-400">• ${player.fullName} (${player.city})</span>`;

      const sel = $('savedPlayersSelect');
      sel.innerHTML = '';
      playersList.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `${p.gamerTag} (#${p.id})`;
        if (p.id === player.id) opt.selected = true;
        sel.appendChild(opt);
      });

      populateFormWithProfile(player);
      document.dispatchEvent(new CustomEvent('fitcoach:player-changed', { detail: player }));
    }

    function savePlayerRegistration() {
      const gamerTag = ($('regGamerTag').value || '').trim().toUpperCase().replace(/\s+/g, '_');
      const fullName = ($('regFullName').value || '').trim();
      const email = ($('regEmail').value || '').trim();
      const city = ($('regCity').value || '').trim() || 'Brasil';
      const id = ($('regPlayerId').value || '').trim() || `FIT-${randomInt(1000, 9999)}`;

      if (!gamerTag || !fullName) {
        toast('Preencha o Apelido e o Nome Completo do aluno.');
        return;
      }

      const profile = { id, gamerTag, fullName, email, city, avatar: selectedAvatar };
      const idx = playersList.findIndex(p => p.id === id);
      if (idx >= 0) playersList[idx] = profile;
      else playersList.unshift(profile);

      activePlayer = profile;
      persistPlayers();
      syncPlayerUI(profile);
      toast(`Aluno ${profile.gamerTag} (#${profile.id}) salvo!`);
    }

    function deleteActivePlayer() {
      if (playersList.length <= 1) {
        toast('Mantenha pelo menos 1 aluno cadastrado.');
        return;
      }
      const removed = activePlayer;
      playersList = playersList.filter(p => p.id !== removed.id);
      activePlayer = playersList[0];
      persistPlayers();
      syncPlayerUI(activePlayer);
      toast(`Perfil ${removed.gamerTag} removido.`);
    }

    /* ---------- Configurações do MediaPipe & Níveis de Treino ---------- */
    const DIFFICULTIES = {
      easy:   { reps: 5,  bpm: 108, kcalMult: 0.85 },
      normal: { reps: 8,  bpm: 118, kcalMult: 1.0  },
      hard:   { reps: 12, bpm: 128, kcalMult: 1.25 }
    };

    // Configuração original exata do MediaPipe Pose preservada
    const SENSITIVITY = {
      turbo:  { model: 0, sendMs: 8, smooth: 0.88, crouch: 0.22, crouchRel: 0.15, jump: 0.15, jumpVel: 1.15, leanMult: 1.75, tiltWeight: 0.75, joyOn: 0.34, joyOff: 0.18 },
      high:   { model: 0, sendMs: 12, smooth: 0.75, crouch: 0.26, crouchRel: 0.19, jump: 0.19, jumpVel: 1.40, leanMult: 1.45, tiltWeight: 0.60, joyOn: 0.40, joyOff: 0.22 },
      normal: { model: 1, sendMs: 16, smooth: 0.55, crouch: 0.32, crouchRel: 0.24, jump: 0.24, jumpVel: 1.80, leanMult: 1.20, tiltWeight: 0.45, joyOn: 0.48, joyOff: 0.28 }
    };

    const TRACKS = {
      cyber:     { bass: [110, 87, 131, 98],  arp: [440, 523, 659, 523, 349, 440, 523, 659], wave: 'triangle' },
      pulse:     { bass: [82, 65, 73, 62],    arp: [330, 392, 494, 659, 262, 330, 392, 523], wave: 'square' },
      overdrive: { bass: [73, 117, 87, 131],  arp: [587, 440, 349, 440, 466, 587, 698, 587], wave: 'sawtooth' }
    };

    const COL = { L: '#8fa6c6', R: '#4fb99f', ok: '#6cc4ab', bad: '#f43f5e', warn: '#fbbf24', shield: '#8da2ee', smash: '#f472b6' };

    /* ============================================================
       BANCO DE EXERCÍCIOS: CARDIO, FORÇA/CORE & TREINAMENTO EM LIBRAS
       ============================================================ */
    const EXERCISES = {
      /* --- CARDIO & HIIT --- */
      jack: {
        id: 'jack',
        category: 'cardio',
        catLabel: 'CARDIO • METABÓLICO',
        icon: 'ph-hands-clapping',
        shortName: 'Polichinelo AR',
        shortDesc: 'Cardio & elevação dupla',
        phaseTag: 'CARDIO • QUEIMA CALÓRICA',
        title: 'Polichinelo Guiado (Elevação Dupla)',
        muscle: 'Sistema Cardiorrespiratório & Ombros',
        color: '#f472b6',
        kcalPerRep: 0.85,
        instruction: 'Eleve as duas mãos juntas acima da cabeça (linha rosa superior) e depois abaixe ambos os braços até a cintura.',
        tip: 'Mantenha o ritmo constante e coordene a respiração em cada subida.',
        steps: [
          'Pés juntos, braços relaxados ao lado do corpo.',
          'Salte abrindo as pernas e leve os dois braços acima da cabeça.',
          'Volte ao centro com os braços para baixo, amortecendo a queda.'
        ],
        mistakes: 'Subir só os braços sem abrir as pernas ou aterrissar com os joelhos travados.',
        tempo: '1s abre • 1s fecha',
        librasGloss: '[2-MÃOS-SUBIR-ALTO] + [ABRIR-ENERGIA] + [DESCER-RITMO]',
        librasHandshape: 'Mãos Abertas Espelhadas',
        librasSignType: 'jack',
        demoType: 'jack'
      },
      jump: {
        id: 'jump',
        category: 'cardio',
        catLabel: 'CARDIO • PLIOMETRIA',
        icon: 'ph-arrow-line-up',
        shortName: 'Salto Vertical',
        shortDesc: 'Potência & cardio',
        phaseTag: 'CARDIO • POTÊNCIA',
        title: 'Salto Vertical Cardio',
        muscle: 'Panturrilhas, Coxas e Fôlego',
        color: '#fbbf24',
        kcalPerRep: 0.95,
        instruction: 'Dê um pequeno salto vertical elevando a cabeça acima da linha amarela superior e aterrisse suavemente.',
        tip: 'Amorteça a queda flexionando levemente os joelhos na ponta dos pés.',
        steps: [
          'Fique em pé, pés na largura do quadril e joelhos macios.',
          'Flexione levemente os joelhos e estenda o corpo no salto.',
          'Aterrisse na ponta dos pés e dobre os joelhos para absorver o impacto.'
        ],
        mistakes: 'Saltar com os joelhos travados ou aterrissar com o corpo rígido.',
        tempo: 'Explosão rápida • queda suave',
        librasGloss: '[JOELHOS-FLEXIONAR] + [PULAR-ALTO] + [ATERRISSAR-SUAVE]',
        librasHandshape: 'Mãos em V / Impulso',
        librasSignType: 'jump',
        demoType: 'jump'
      },
      cardio_jab: {
        id: 'cardio_jab',
        category: 'cardio',
        catLabel: 'CARDIO • BOXE FIT',
        icon: 'ph-lightning',
        shortName: 'Cardio Jab Cruzado',
        shortDesc: 'Golpes alternados rápidos',
        phaseTag: 'CARDIO • BOXE FIT',
        title: 'Cardio Boxe — Jab Alternado Rápido',
        muscle: 'Cardio Superior, Deltoides e Core',
        color: '#fb7185',
        kcalPerRep: 0.72,
        instruction: 'Estenda rapidamente o braço esquerdo e depois o direito nos alvos frontais alternados mantendo o ritmo aeróbico.',
        tip: 'Gire levemente o tronco a cada golpe e mantenha a guarda alta.',
        steps: [
          'Guarda alta: punhos perto do queixo e cotovelos dobrados.',
          'Estenda um braço à frente, na altura do ombro, sem travar o cotovelo.',
          'Recolha o punho à guarda e repita com o outro braço.'
        ],
        mistakes: 'Golpear com o cotovelo travado, baixar a guarda ou girar o tronco demais.',
        tempo: 'Golpe rápido • retorno controlado',
        librasGloss: '[PUNHO-ESQUERDO-FRENTE] + [PUNHO-DIREITO-FRENTE] + [RÁPIDO]',
        librasHandshape: 'Punhos Fechados Alternados',
        librasSignType: 'jab',
        demoType: 'jab'
      },
      cardio_skater: {
        id: 'cardio_skater',
        category: 'cardio',
        catLabel: 'CARDIO • AGILIDADE',
        icon: 'ph-wind',
        shortName: 'Skater Lateral',
        shortDesc: 'Agilidade cardio lateral',
        phaseTag: 'CARDIO • AGILIDADE',
        title: 'Passo Skater (Deslocamento Cardio)',
        muscle: 'Cardio, Glúteo Médio e Agilidade',
        color: '#2dd4bf',
        kcalPerRep: 0.80,
        instruction: 'Salte ou desloque-se rapidamente de um lado para o outro cruzando as zonas laterais destacadas.',
        tip: 'Acelere a troca de lado para elevar a frequência cardíaca com segurança.',
        steps: [
          'Comece no centro, joelhos levemente flexionados.',
          'Desloque o quadril para um lado, apoiando o peso em uma perna.',
          'Empurre o chão e troque de lado, como um patinador.'
        ],
        mistakes: 'Inclinar só o tronco sem deslocar o quadril ou perder o controle do joelho.',
        tempo: 'Troca rápida • 1s por lado',
        librasGloss: '[DESLOCAR-ESQUERDA] + [TROCAR-RÁPIDO] + [DESLOCAR-DIREITA]',
        librasHandshape: 'Palmas Direcionais',
        librasSignType: 'lunge',
        demoType: 'lunge'
      },

      /* --- FORÇA, MOBILIDADE & CORE --- */
      reach: {
        id: 'reach',
        category: 'strength',
        catLabel: 'MOBILIDADE • OMBROS',
        icon: 'ph-hand-waving',
        shortName: 'Alcance Alto',
        shortDesc: 'Mobilidade de ombros',
        phaseTag: 'AQUECIMENTO • MOBILIDADE',
        title: 'Alcance Alternado de Ombros',
        muscle: 'Ombros, Trapézio e Escápulas',
        color: '#8fa6c6',
        kcalPerRep: 0.45,
        instruction: 'Toque o alvo luminoso com a mão indicada (esquerda e direita alternadas) e retorne o braço ao lado do corpo.',
        tip: 'Mantenha os ombros longe das orelhas e estenda bem o braço.',
        steps: [
          'Fique ereto, braços ao lado do corpo e ombros relaxados.',
          'Eleve a mão indicada até o alvo, estendendo o cotovelo.',
          'Retorne o braço ao lado do corpo antes de trocar de lado.'
        ],
        mistakes: 'Tocar o alvo com a mão errada, encolher o ombro ou não voltar o braço.',
        tempo: '2s sobe • 2s desce',
        librasGloss: '[BRAÇO-ALTERNAR] + [TOCAR-ALTO] + [VOLTAR-BASE]',
        librasHandshape: 'Mão Aberta Espalmada',
        librasSignType: 'reach',
        demoType: 'reach'
      },
      squat: {
        id: 'squat',
        category: 'strength',
        catLabel: 'FORÇA • PERNAS',
        icon: 'ph-arrow-line-down',
        shortName: 'Agachamento',
        shortDesc: 'Quadríceps e glúteos',
        phaseTag: 'FORÇA • MEMBROS INFERIORES',
        title: 'Agachamento Livre Guiado (Squat)',
        muscle: 'Quadríceps, Glúteos e Core',
        color: '#f43f5e',
        kcalPerRep: 0.85,
        instruction: 'Flexione os joelhos descendo o quadril até a cabeça cruzar a linha vermelha tracejada; depois suba totalmente para contar 1 repetição.',
        tip: 'Jogue o quadril para trás como se fosse sentar em uma cadeira e mantenha o tronco firme.',
        steps: [
          'Pés um pouco mais largos que o quadril, pontas levemente para fora.',
          'Leve o quadril para trás e desça até as coxas ficarem paralelas ao chão.',
          'Empurre o chão com os pés e suba, estendendo os quadris no topo.'
        ],
        mistakes: 'Descer pouco, deixar os joelhos caírem para dentro ou curvar a coluna.',
        tempo: '2s desce • 1s sobe',
        librasGloss: '[QUADRIL-DESCER] + [COLUNA-RETA] + [SUBIR-FORÇA]',
        librasHandshape: 'Mãos à Frente (Equilíbrio)',
        librasSignType: 'squat',
        demoType: 'squat'
      },
      lunge: {
        id: 'lunge',
        category: 'strength',
        catLabel: 'EQUILÍBRIO • CORE',
        icon: 'ph-arrows-left-right',
        shortName: 'Afundo Lateral',
        shortDesc: 'Core oblíquo e pernas',
        phaseTag: 'EQUILÍBRIO • CORE OBLÍQUO',
        title: 'Deslocamento & Afundo Lateral',
        muscle: 'Abdutores, Glúteo Médio e Core',
        color: '#a855f7',
        kcalPerRep: 0.65,
        instruction: 'Desloque ou incline o corpo para a zona verde destacada (esquerda e direita) e volte ao centro.',
        tip: 'Mantenha o olhar para frente e controle o retorno sem perder o equilíbrio.',
        steps: [
          'Fique no centro, pés paralelos e joelhos macios.',
          'Dê um passo lateral e dobre o joelho da perna de apoio.',
          'Empurre o chão para voltar ao centro antes de trocar de lado.'
        ],
        mistakes: 'Jogar o joelho para dentro, inclinar o tronco em vez de deslocar o quadril.',
        tempo: '1s vai • 1s volta',
        librasGloss: '[INCLINAR-LADO] + [SEGURAR-EQUILÍBRIO] + [CENTRO]',
        librasHandshape: 'Mãos na Cintura / Lado',
        librasSignType: 'lunge',
        demoType: 'lunge'
      },
      chest: {
        id: 'chest',
        category: 'strength',
        catLabel: 'ISOMETRIA • PEITO',
        icon: 'ph-shield-check',
        shortName: 'Guarda Peitoral',
        shortDesc: 'Isometria de peitoral',
        phaseTag: 'ISOMETRIA • SUPERIORES',
        title: 'Pressão Isométrica Peitoral',
        muscle: 'Peitoral Maior, Bíceps e Ombros',
        color: '#8da2ee',
        kcalPerRep: 0.55,
        instruction: 'Junte as duas mãos na frente do peito pressionando uma palma contra a outra por 1 segundo, depois afaste os braços.',
        tip: 'Contraia o peitoral e o abdômen enquanto mantém as mãos unidas no centro.',
        steps: [
          'Mãos na altura do peito, cotovelos abertos na linha dos ombros.',
          'Pressione as palmas uma contra a outra e sustente por 1 segundo.',
          'Afaste as mãos devagar, sem deixar os ombros subirem.'
        ],
        mistakes: 'Encolher os ombros, prender a respiração ou separar as mãos antes de 1 segundo.',
        tempo: '1s pressiona • 1s solta',
        librasGloss: '[PALMAS-UNIR-PEITO] + [PRESSIONAR-FORÇA] + [SOLTAR]',
        librasHandshape: 'Palmas Unidas no Centro',
        librasSignType: 'chest',
        demoType: 'chest'
      },

      /* --- TREINAMENTO & EXERCÍCIOS EM LIBRAS --- */
      libras_greeting: {
        id: 'libras_greeting',
        category: 'libras',
        catLabel: 'LIBRAS • COMUNICAÇÃO',
        icon: 'ph-hands-clapping',
        shortName: 'Libras: Saudação',
        shortDesc: 'Sinal "Oi / Tudo Bem"',
        phaseTag: 'LIBRAS PRÁTICA • SAUDAÇÃO & MOBILIDADE',
        title: 'Libras + Mobilidade: Sinal "OI / TUDO BEM"',
        muscle: 'Coordenação Motora Fina, Punhos e Ombros',
        color: '#8da2ee',
        kcalPerRep: 0.50,
        instruction: 'Eleve a mão na altura do rosto/ombro fazendo o movimento de aceno suave em Libras (tocando o alvo superior) e retorne.',
        tip: 'Expressão facial acolhedora e movimento fluido de punho fazem parte da gramática da Libras.',
        steps: [
          'Mão aberta, palma para frente, na altura do ombro.',
          'Eleve a mão ao lado do rosto e faça um aceno curto de pulso.',
          'Sorria e retorne a mão, mantendo o olhar para a pessoa.'
        ],
        mistakes: 'Acenar com o braço inteiro, esconder a palma ou fazer o sinal sem expressão facial.',
        tempo: 'Aceno curto • 2x',
        librasGloss: '[MÃO-ALTURA-ROSTO] + [ACENO-SUAVE] = "OI / TUDO BEM"',
        librasHandshape: 'Configuração de Mão Aberta / Y',
        librasSignType: 'greeting',
        demoType: 'reach'
      },
      libras_health: {
        id: 'libras_health',
        category: 'libras',
        catLabel: 'LIBRAS • SAÚDE & FORÇA',
        icon: 'ph-heart',
        shortName: 'Libras: Saúde/Força',
        shortDesc: 'Sinal "Saúde & Energia"',
        phaseTag: 'LIBRAS PRÁTICA • SAÚDE & CONEXÃO',
        title: 'Libras + Isometria: Sinal "SAÚDE & FORÇA"',
        muscle: 'Peitoral, Ombros e Expressão Corporal',
        color: '#6cc4ab',
        kcalPerRep: 0.60,
        instruction: 'Una as mãos no centro do peito (sinal de saúde/união), sustente 1 segundo com postura firme e abra os braços em seguida.',
        tip: 'Mantenha o tronco ereto: na Libras, a postura corporal transmite clareza e energia.',
        steps: [
          'Mãos abertas, palmas voltadas uma para a outra, na altura do peito.',
          'Una as mãos no centro do peito e sustente por 1 segundo.',
          'Abra os braços em sinal de energia, mantendo a coluna ereta.'
        ],
        mistakes: 'Unir as mãos longe do peito ou soltar antes de completar a sustentação.',
        tempo: '1s sustenta • 1s abre',
        librasGloss: '[MÃOS-CENTRO-PEITO] + [ABRIR-FORÇA] = "SAÚDE & TREINO"',
        librasHandshape: 'Mãos em P / Palmas no Tórax',
        librasSignType: 'health',
        demoType: 'chest'
      }
    };

    const PROGRAMS = {
      fullbody:      ['reach', 'squat', 'lunge', 'chest', 'jump', 'jack'],
      cardio_hiit:   ['jack', 'cardio_jab', 'jump', 'cardio_skater', 'jack'],
      strength_core: ['squat', 'lunge', 'chest', 'squat'],
      mobility:      ['reach', 'lunge', 'chest', 'libras_greeting'],
      custom:        [] // preenchido pelo usuário no seletor de exercícios
    };

    /* ---------- Treino personalizado ---------- */
    const CUSTOM_STORAGE_KEY = 'fitcoach:custom-exercises';
    function loadCustomSelection() {
      try {
        const raw = JSON.parse(localStorage.getItem(CUSTOM_STORAGE_KEY) || '[]');
        return Array.isArray(raw) ? raw.filter(id => !!EXERCISES[id]) : [];
      } catch (e) { return []; }
    }
    function saveCustomSelection() {
      try { localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(customSelection)); } catch (e) {}
    }
    const customSelection = loadCustomSelection();
    PROGRAMS.custom = customSelection;

    /* ---------- Estado do Treino ---------- */
    const game = {
      phase: 'idle',           // idle | testing | countdown | playing | paused | ended
      mode: 'camera',          // camera | manual
      difficulty: 'normal', programKey: 'fullbody', trackKey: 'cyber', sensKey: 'turbo', dirMode: 4,
      librasEnabled: true,     // Acessibilidade Libras ativa por padrão
      skin: 'none', skinHideBg: false, skinCustomImg: null,
      bpm: 118,
      steps: [], stepIdx: 0,
      stepState: 'demo',       // demo | active | rest
      demoVoiceIndex: -1,
      stateStart: 0,
      stepReps: 0, targetReps: 8,
      totalRepsDone: 0, totalRepsGoal: 48,
      calories: 0,
      formScore: 100,
      repQualities: [],
      stepQualities: [],
      activeTime: 0,
      repCycle: {
        reachSide: -1,
        reachPhase: 'ready',
        reachT0: 0,
        waveHist: [],
        squatPhase: 'up',
        squatMinAngle: 180,
        squatMaxDepth: 0,
        lungeSide: -1,
        lungePhase: 'center',
        lungeT0: 0,
        chestPhase: 'open',
        chestHoldMs: 0,
        jumpPhase: 'ground',
        jumpPeak: 0,
        jumpT0: 0,
        jackPhase: 'closed',
        jackT0: 0,
        jabSide: -1,
        jabPhase: 'guard',
        guardT0: 0,
        jabLast: 0
      },
      perfT0: 0, pausedAt: 0, pauseReason: '',
      cameraReady: false,
      pose: null, smoothPose: null, poseTime: 0, poseIssue: 'Câmera desligada',
      poseSmoother: null, neutral: null,
      prevNoseY: null, prevPoseTs: 0, prevHipY: null, prevHipT: 0, prevLateral: null, prevLateralT: 0,
      calib: null, samples: [], cdStart: 0,
      autoCalibDone: false, autoCalibMs: 0, autoCalibAt: 0, autoCalibPct: 0,
      jumpUntil: 0, shieldUntil: 0, smashUntil: 0, wasCrouched: false,
      cue: null, cueT0: 0, cueMs: 0, lastCueAt: 0,
      lostFor: 0, foundFor: 0,
      librasPracticeActive: false,
      flash: 0, shake: 0, tunnelGlow: 0, visualBeatPulse: 0, particles: [], fx: []
    };

    const manual = { left: false, right: false, crouch: false, shield: false, smash: false, pointer: null };
    let poseDetector = null, currentModelComplexity = -1, cameraStream = null, poseBusy = false, lastPoseSend = 0;
    let camBusy = false, starting = false;
    let customEl = null, customUrl = null, customFileName = '', musicEl = null, musicUrl = null;
    let V = { w: 0, h: 0, vw: 16, vh: 9, sc: 1, ox: 0, oy: 0 };
    const bootT = now();

    const sens = () => SENSITIVITY[game.sensKey] || SENSITIVITY.turbo;

    /* ---------- Renderização Dinâmica do Catálogo de Categorias ---------- */
    function renderExerciseCatalog(filterCat = 'all') {
      const grid = $('exerciseCatalogGrid');
      if (!grid) return;
      grid.innerHTML = '';

      const items = Object.values(EXERCISES).filter(ex => filterCat === 'all' || ex.category === filterCat);
      items.forEach(ex => {
        const badgeColor = ex.category === 'cardio'
          ? 'text-rose-300 bg-rose-500/15 border-rose-400/30'
          : ex.category === 'libras'
            ? 'text-sky-300 bg-sky-500/20 border-sky-400/40'
            : 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30';

        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'exercise-tile border-white/15 hover:border-emerald-400/50 text-center cursor-pointer flex flex-col items-center justify-between';
        tile.title = `Iniciar treino focado em ${ex.title}`;
        tile.innerHTML = `
          <span class="text-[9px] font-mono px-1.5 py-0.5 rounded border ${badgeColor} mb-1">${ex.catLabel.split('•')[0].trim()}</span>
          <div class="w-7 h-7 mx-auto mb-1 rounded-full flex items-center justify-center text-base" style="background:${ex.color}26;color:${ex.color}">
            <i class="ph-bold ${ex.icon}"></i>
          </div>
          <p class="text-xs font-bold text-white leading-tight">${ex.shortName}</p>
          <p class="text-[10px] text-gray-400 leading-tight mt-0.5">${ex.shortDesc}</p>
        `;
        tile.addEventListener('click', () => {
          if (ex.category === 'cardio') $('programSelect').value = 'cardio_hiit';
          else $('programSelect').value = 'strength_core';
          syncProgramCards();
          toast(`Treino selecionado: ${PROGRAM_INFO[$('programSelect').value].name}`);
        });
        grid.appendChild(tile);
      });
    }

    document.querySelectorAll('.cat-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.cat-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        renderExerciseCatalog(tab.dataset.cat);
      });
    });

    /* ---------- Cartões de treino (UI simplificada) ---------- */
    const PROGRAM_INFO = {
      fullbody:      { icon: 'barbell', name: 'Treino completo',   desc: 'corpo todo' },
      cardio_hiit:   { icon: 'fire', name: 'Cardio HIIT',       desc: 'queima calórica' },
      strength_core: { icon: 'hand-fist', name: 'Força e core',      desc: 'pernas e tronco' },
      mobility:      { icon: 'flower-lotus', name: 'Mobilidade leve',   desc: 'alongar e soltar' },
      custom:        { icon: 'list-checks', name: 'Personalizado',   desc: 'você escolhe os exercícios' }
    };

    function syncProgramCards() {
      const cur = $('programSelect').value;
      document.querySelectorAll('.prog-card').forEach(b => {
        const on = b.dataset.prog === cur;
        b.classList.toggle('selected', on);
        b.setAttribute('aria-pressed', String(on));
      });
      const picker = $('customPicker');
      if (picker) picker.classList.toggle('hidden', cur !== 'custom');
      syncCustomCard();
    }

    function syncCustomCard() {
      const desc = document.querySelector('.prog-card[data-prog="custom"] .prog-desc');
      if (desc) desc.textContent = `${customSelection.length} exercícios • ${PROGRAM_INFO.custom.desc}`;
      const count = $('customCount');
      if (count) count.textContent = `(${customSelection.length} selecionado${customSelection.length === 1 ? '' : 's'})`;
      const hint = $('customHint');
      if (hint) hint.classList.toggle('hidden', customSelection.length > 0);
    }

    function renderCustomPicker() {
      const grid = $('customExerciseGrid');
      if (!grid) return;
      grid.innerHTML = '';
      Object.values(EXERCISES).forEach(ex => {
        const on = customSelection.includes(ex.id);
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = `custom-ex-tile${on ? ' selected' : ''}`;
        tile.dataset.ex = ex.id;
        tile.setAttribute('aria-pressed', String(on));
        tile.title = ex.title;
        tile.innerHTML = `
          <span class="custom-ex-check"><i class="ph-bold ${on ? 'ph-check' : 'ph-plus'}"></i></span>
          <span class="custom-ex-ico" style="color:${ex.color}"><i class="ph-bold ${ex.icon}"></i></span>
          <span class="custom-ex-name">${ex.shortName}</span>
        `;
        tile.addEventListener('click', () => toggleCustomExercise(ex.id));
        grid.appendChild(tile);
      });
      syncCustomCard();
    }

    function toggleCustomExercise(id) {
      if (!EXERCISES[id]) return;
      const i = customSelection.indexOf(id);
      if (i >= 0) customSelection.splice(i, 1);
      else customSelection.push(id);
      PROGRAMS.custom = customSelection;
      saveCustomSelection();
      renderCustomPicker();
    }

    function selectProgram(key) {
      if (!PROGRAMS[key]) return;
      $('programSelect').value = key;
      game.programKey = key;
      syncProgramCards();
    }

    function renderProgramCards() {
      const box = $('programCards');
      if (!box) return;
      box.innerHTML = '';
      Object.keys(PROGRAM_INFO).forEach(key => {
        const info = PROGRAM_INFO[key];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'prog-card';
        btn.dataset.prog = key;
        btn.innerHTML = `
          <i class="ph ph-${info.icon} prog-ico"></i>
          <span class="prog-name">${info.name}</span>
          <span class="prog-desc">${key === 'custom' ? customSelection.length : PROGRAMS[key].length} exercícios • ${info.desc}</span>`;
        btn.addEventListener('click', () => selectProgram(key));
        box.appendChild(btn);
      });
      syncProgramCards();
    }
    $('programSelect').addEventListener('change', syncProgramCards);
    const customClearBtn = $('customClearBtn');
    if (customClearBtn) customClearBtn.addEventListener('click', () => {
      customSelection.length = 0;
      saveCustomSelection();
      renderCustomPicker();
    });

    function syncLevelUI() {
      const cur = $('difficultySelect').value;
      document.querySelectorAll('.level-btn').forEach(b => b.classList.toggle('selected', b.dataset.level === cur));
    }
    document.querySelectorAll('.level-btn').forEach(b => {
      b.addEventListener('click', () => { $('difficultySelect').value = b.dataset.level; applyDifficulty(); });
    });

    /* ---------- Controle de Acessibilidade em Libras ---------- */
    function setLibrasMode(enabled, silent = false) {
      game.librasEnabled = !!enabled;
      $('librasStateLabel').textContent = game.librasEnabled ? 'ON' : 'OFF';
      $('menuLibrasCheck').checked = game.librasEnabled;
      const btn = $('toggleLibrasBtn');
      if (game.librasEnabled) {
        btn.classList.add('libras-pill-active', 'bg-sky-500/20', 'border-sky-400/50', 'text-sky-200');
        btn.classList.remove('bg-white/5', 'border-white/15', 'text-gray-400');
      } else {
        btn.classList.remove('libras-pill-active', 'bg-sky-500/20', 'border-sky-400/50', 'text-sky-200');
        btn.classList.add('bg-white/5', 'border-white/15', 'text-gray-400');
      }
      if ($('coachLibrasBox')) {
        $('coachLibrasBox').classList.toggle('hidden', !game.librasEnabled);
      }
      if (!silent) {
        toast(game.librasEnabled
          ? 'Acessibilidade Libras ATIVADA: Intérprete animado, glosas e pulso visual ligados.'
          : 'Modo Libras ocultado.');
      }
    }

    $('toggleLibrasBtn').addEventListener('click', () => setLibrasMode(!game.librasEnabled));
    $('menuLibrasCheck').addEventListener('change', e => setLibrasMode(e.target.checked));

    /* ---------- Utilidades de UI ---------- */
    let toastTimer = 0;
    function toast(msg, ms = 2800) {
      const el = $('toast');
      el.textContent = msg; el.classList.remove('hidden');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
    }
    let statusKey = '';
    function setStatus(text, color) {
      const key = text + color;
      if (key === statusKey) return;
      statusKey = key;
      $('poseStatusText').textContent = text;
      $('poseDot').className = `w-2 h-2 rounded-full ${color}`;
    }
    /* ---------- Botão/status da câmera sempre refletem o estado real ---------- */
    const CAM_BTN_OFF = ['bg-emerald-500/20', 'hover:bg-emerald-500/30', 'border-emerald-500/40', 'text-emerald-300'];
    const CAM_BTN_ON = ['bg-red-500/15', 'hover:bg-red-500/25', 'border-red-500/40', 'text-red-300'];
    function syncCameraUi() {
      const on = !!game.cameraReady;
      const btn = $('headerCamBtn');
      $('headerCamText').textContent = on ? 'Desligar Câmera' : 'Ligar Câmera';
      $('headerCamIcon').className = on ? 'ph-bold ph-video-camera-slash' : 'ph-bold ph-video-camera';
      btn.title = on ? 'Desligar a câmera' : 'Ligar a câmera';
      btn.classList.remove(...(on ? CAM_BTN_OFF : CAM_BTN_ON));
      btn.classList.add(...(on ? CAM_BTN_ON : CAM_BTN_OFF));
      $('poseStatusBadge').classList.toggle('hidden', !on);
      $('poseStatusBadge').classList.toggle('flex', on);
      $('recalibrateBtn').classList.toggle('hidden', !on);
      if (!on) setStatus('Câmera Off', 'bg-amber-400 animate-pulse');
    }
    /* ---------- Coach falante: fala e mostra instruções curtas ---------- */
    const agent = {
      enabled: true,
      queue: [], currentText: '', speaking: false,
      MIN_GAP: 480, AFTER_GAP: 180,
      lastAt: 0, lastQueued: '', lastQueuedAt: 0,
      pumpTimer: null, hideTimer: null, speechTimer: null,
      init() {
        try { this.enabled = localStorage.getItem('fitcoach:agent-muted') !== '1'; } catch (e) {}
        this.syncButton();
        const btn = $('agentMuteBtn');
        if (btn) btn.addEventListener('click', () => {
          this.enabled = !this.enabled;
          try { localStorage.setItem('fitcoach:agent-muted', this.enabled ? '0' : '1'); } catch (e) {}
          this.syncButton();
          if (!this.enabled) {
            this.queue.length = 0;
            this.speaking = false;
            if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
          } else this.say('Voz ativada.', { force: true });
        });
      },
      syncButton() {
        const btn = $('agentMuteBtn');
        if (!btn) return;
        btn.classList.toggle('muted', !this.enabled);
        btn.innerHTML = `<i class="ph-fill ph-${this.enabled ? 'speaker-high' : 'speaker-slash'}"></i>`;
        btn.title = this.enabled ? 'Desativar voz do coach' : 'Ativar voz do coach';
      },
      show(text) {
        const panel = $('agentPanel'), label = $('agentText');
        if (panel) panel.classList.remove('hidden');
        if (label) label.textContent = text;
        clearTimeout(this.hideTimer);
        this.hideTimer = setTimeout(() => { if (panel) panel.classList.add('hidden'); }, 8000);
      },
      say(text, opts = {}) {
        if (!text) return;
        const t = now();
        if (!opts.force) {
          if (text === this.currentText || this.queue.includes(text)) return;
          if (text === this.lastQueued && t - this.lastQueuedAt < 2500) return;
        }
        this.lastQueued = text; this.lastQueuedAt = t;
        this.queue.push(text);
        // Mantém no máximo as 2 frases mais recentes para evitar atraso
        while (this.queue.length > 2) this.queue.shift();
        this.pump();
      },
      pump() {
        if (this.speaking || !this.queue.length || this.pumpTimer) return;
        const wait = Math.max(0, this.MIN_GAP - (now() - this.lastAt));
        if (wait > 0) {
          this.pumpTimer = setTimeout(() => { this.pumpTimer = null; this.pump(); }, wait);
          return;
        }
        const text = this.queue.shift();
        this.currentText = text;
        this.show(text);
        const finish = () => {
          if (!this.speaking) return;
          this.speaking = false;
          clearTimeout(this.speechTimer);
          this.lastAt = now();
          this.pumpTimer = setTimeout(() => { this.pumpTimer = null; this.pump(); }, this.AFTER_GAP);
        };
        this.speaking = true;
        if (!this.enabled || typeof SpeechSynthesisUtterance === 'undefined' || typeof speechSynthesis === 'undefined') {
          finish();
          return;
        }
        try {
          speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'pt-BR';
          u.rate = 1.5;    // Fala rápida e fluida
          u.pitch = 0.96;  // Timbre mais suave
          u.volume = 0.78; // Menos estridente
          const voices = speechSynthesis.getVoices();
          const softVoice =
            voices.find(v => /pt[-_]BR/i.test(v.lang) && /natural|google|francisca|luciana|maria/i.test(v.name)) ||
            voices.find(v => /pt[-_]BR/i.test(v.lang));
          if (softVoice) u.voice = softVoice;
          u.onend = finish; u.onerror = finish;
          speechSynthesis.speak(u);
          this.speechTimer = setTimeout(finish, Math.max(1100, text.length * 55));
        } catch (e) { finish(); }
      },
      stop() {
        this.queue.length = 0;
        this.currentText = '';
        this.speaking = false;
        clearTimeout(this.pumpTimer); clearTimeout(this.hideTimer); clearTimeout(this.speechTimer);
        this.pumpTimer = this.hideTimer = this.speechTimer = null;
        if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
        const panel = $('agentPanel');
        if (panel) panel.classList.add('hidden');
      }
    };

    function showCameraError(msg) { $('cameraErrorBox').classList.remove('hidden'); $('cameraErrorMsg').textContent = msg; }
    function hideCameraError() { $('cameraErrorBox').classList.add('hidden'); }
    function friendlyError(e) {
      const n = e && e.name;
      if (n === 'NotAllowedError' || n === 'SecurityError')
        return 'Permissão da câmera negada. Libere o acesso no ícone de câmera da barra de endereço e tente novamente.';
      if (n === 'NotFoundError' || n === 'DevicesNotFoundError') return 'Nenhuma webcam foi encontrada neste dispositivo.';
      if (n === 'NotReadableError' || n === 'TrackStartError') return 'A webcam está em uso por outro programa.';
      return (e && e.message) || String(e);
    }

    /* ============================================================
       ÁUDIO — Trilha motivacional + Pulso Visual Acessível
       ============================================================ */
    const audio = {
      ctx: null, master: null, noise: null, timer: 0, t0: 0, step: 0,
      ensure() {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return false;
          this.ctx = new AC({ latencyHint: 'interactive' });
          const comp = this.ctx.createDynamicsCompressor();
          comp.connect(this.ctx.destination);
          this.master = this.ctx.createGain();
          this.master.connect(comp);
          const len = this.ctx.sampleRate;
          this.noise = this.ctx.createBuffer(1, len, len);
          const d = this.noise.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        }
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return true;
      },
      tone(type, freq, time, dur, vol, o = {}) {
        const c = this.ctx, osc = c.createOscillator(), g = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, time);
        if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, time + dur);
        g.gain.setValueAtTime(.0001, time);
        g.gain.exponentialRampToValueAtTime(vol, time + .004);
        g.gain.exponentialRampToValueAtTime(.0001, time + dur);
        if (o.cutoff) {
          const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.cutoff;
          osc.connect(f); f.connect(g);
        } else osc.connect(g);
        g.connect(this.master);
        osc.start(time); osc.stop(time + dur + .02);
      },
      noiseHit(time, dur, vol, type, freq) {
        const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        src.buffer = this.noise; f.type = type; f.frequency.value = freq;
        g.gain.setValueAtTime(vol, time); g.gain.exponentialRampToValueAtTime(.0001, time + dur);
        src.connect(f); f.connect(g); g.connect(this.master);
        src.start(time); src.stop(time + dur + .02);
      },
      scheduleStep(T, i, time, beat) {
        const b = Math.floor(i / 2);
        if (i % 2 === 0) {
          this.tone('sine', 135, time, .14, .32, { slideTo: 45 });
          this.tone('sawtooth', T.bass[Math.floor(b / 4) % T.bass.length], time, beat * .85, .10, { cutoff: 340 });
          if (b % 2 === 1) this.noiseHit(time, .10, .10, 'bandpass', 1700);
        } else this.noiseHit(time, .035, .04, 'highpass', 6500);
        this.tone(T.wave, T.arp[i % T.arp.length], time, beat * .4, .032, { cutoff: 2800 });
      },
      startSynth(key, bpm) {
        this.stop();
        if (key === 'mute') {
          this.master.gain.value = 1;
          return 0;
        }
        const c = this.ctx, T = TRACKS[key] || TRACKS.cyber, beat = 60 / bpm, sd = beat / 2;
        this.master.gain.cancelScheduledValues(0); this.master.gain.value = 1;
        this.t0 = c.currentTime + .08; this.step = 0;
        const sched = () => {
          while (this.t0 + this.step * sd < c.currentTime + .22) {
            this.scheduleStep(T, this.step, this.t0 + this.step * sd, beat); this.step++;
          }
        };
        sched(); this.timer = setInterval(sched, 30);
        return 80;
      },
      stop() {
        clearInterval(this.timer); this.timer = 0;
        if (this.master && game.trackKey !== 'mute') {
          this.master.gain.cancelScheduledValues(0);
          this.master.gain.setTargetAtTime(0, this.ctx.currentTime, .03);
        }
      },
      suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); },
      resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); },
      sfx(kind) {
        if (!this.ctx || this.ctx.state !== 'running' || !this.master) return;
        const t = this.ctx.currentTime;
        if (kind === 'rep') {
          this.tone('triangle', 587.33, t, .11, .16, { slideTo: 880 });
        } else if (kind === 'stepUp') {
          this.tone('triangle', 523.25, t, .12, .18);
          this.tone('triangle', 659.25, t + .10, .14, .18);
          this.tone('triangle', 783.99, t + .20, .24, .22);
        } else if (kind === 'cue') {
          this.tone('sine', 440, t, .08, .09, { slideTo: 520 });
        }
      }
    };

    /* ============================================================
       CÂMERA & MEDIAPIPE POSE (Configuração Original Mantida)
       ============================================================ */
    async function ensureDetector() {
      if (typeof Pose === 'undefined')
        throw new Error('A biblioteca MediaPipe Pose não carregou (verifique a internet). Você pode testar no modo simulado.');
      const desiredComplexity = sens().model;
      if (!poseDetector) {
        setStatus('Carregando IA de postura…', 'bg-amber-400 animate-pulse');
        const p = new Pose({ locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${f}` });
        p.setOptions({
          modelComplexity: desiredComplexity,
          smoothLandmarks: desiredComplexity === 1,
          enableSegmentation: false,
          minDetectionConfidence: .45,
          minTrackingConfidence: .45
        });
        p.onResults(onPoseResults);
        await p.initialize();
        poseDetector = p;
        currentModelComplexity = desiredComplexity;
      } else if (currentModelComplexity !== desiredComplexity) {
        poseDetector.setOptions({
          modelComplexity: desiredComplexity,
          smoothLandmarks: desiredComplexity === 1
        });
        currentModelComplexity = desiredComplexity;
      }
      return poseDetector;
    }

    const CAMERA_STORAGE_KEY = 'fitcoach:selectedCamera:v1';
    function selectedCameraId() {
      const el = $('cameraSelect');
      return (el && el.value) || localStorage.getItem(CAMERA_STORAGE_KEY) || '';
    }
    async function refreshCameraList() {
      const sel = $('cameraSelect');
      if (!sel || !navigator.mediaDevices?.enumerateDevices) return;
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const cameras = devices.filter(d => d.kind === 'videoinput');
        const saved = localStorage.getItem(CAMERA_STORAGE_KEY) || '';
        const current = selectedCameraId() || saved;
        sel.innerHTML = '';
        const automatic = document.createElement('option');
        automatic.value = '';
        automatic.textContent = 'Câmera padrão';
        sel.appendChild(automatic);
        cameras.forEach((cam, i) => {
          const opt = document.createElement('option');
          opt.value = cam.deviceId;
          opt.textContent = cam.label || `Câmera ${i + 1}`;
          sel.appendChild(opt);
        });
        sel.value = cameras.some(c => c.deviceId === current) ? current : '';
        if (sel.value !== current) localStorage.removeItem(CAMERA_STORAGE_KEY);
      } catch (e) { console.warn('Não foi possível listar as câmeras:', e); }
    }
    const cameraSelect = $('cameraSelect');
    if (cameraSelect) {
      cameraSelect.addEventListener('change', async () => {
        const id = cameraSelect.value;
        if (id) localStorage.setItem(CAMERA_STORAGE_KEY, id);
        else localStorage.removeItem(CAMERA_STORAGE_KEY);
        if (game.cameraReady) {
          stopCamera();
          try { await startCamera(); }
          catch (e) { showCameraError(friendlyError(e)); }
        }
      });
    }
    refreshCameraList();

    async function startCamera() {
      hideCameraError();
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error('Este navegador não oferece acesso à câmera. Use Chrome/Edge em localhost ou HTTPS.');
      if (game.cameraReady) {
        await ensureDetector();
        syncCameraUi();
        return;
      }
      try {
        try {
          cameraStream = await navigator.mediaDevices.getUserMedia({
            video: {
              ...(selectedCameraId() ? { deviceId: { exact: selectedCameraId() } } : { facingMode: 'user' }),
              width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 60, min: 30 }
            },
            audio: false
          });
        } catch (e) {
          if (e.name === 'OverconstrainedError') cameraStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          else throw e;
        }
        await refreshCameraList();
        videoEl.srcObject = cameraStream;
        await new Promise((resolve, reject) => {
          const to = setTimeout(() => reject(new Error('Tempo esgotado ao iniciar o vídeo da webcam.')), 8000);
          const ok = () => { clearTimeout(to); resolve(); };
          if (videoEl.readyState >= 2 && videoEl.videoWidth) return ok();
          videoEl.onloadeddata = ok;
        });
        await videoEl.play().catch(() => {});
        await ensureDetector();
      } catch (e) {
        releaseStream();
        throw e;
      }
      game.cameraReady = true; game.pose = null; game.smoothPose = null; game.poseTime = 0; game.poseIssue = 'Procurando aluno…';
      game.poseSmoother = new PoseSmoother(); game.neutral = null;
      syncCameraUi();
    }

    function releaseStream() {
      if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
      videoEl.srcObject = null;
    }

    function stopCamera() {
      releaseStream();
      game.cameraReady = false; game.pose = null; game.smoothPose = null; game.poseTime = 0;
      game.poseSmoother = null; game.neutral = null; resetAutoCalib();
      syncCameraUi();
    }

    function onPoseResults(res) {
      if (!game.cameraReady) return;
      const lm = res.poseLandmarks;
      if (!lm) { game.poseIssue = 'Aluno não detectado no quadro'; return; }
      const P = i => ({ x: 1 - lm[i].x, y: lm[i].y, z: lm[i].z ?? 0, v: lm[i].visibility ?? 1 });
      const raw = { nose: P(0), ls: P(11), rs: P(12), le: P(13), re: P(14), lw: P(15), rw: P(16), li: P(19), ri: P(20), lh: P(23), rh: P(24),
        eL: P(2), eR: P(5), eaL: P(7), eaR: P(8), mL: P(9), mR: P(10),
        pkL: P(17), pkR: P(18), thL: P(21), thR: P(22),
        kL: P(25), kR: P(26), aL: P(27), aR: P(28), hlL: P(29), hlR: P(30), ftL: P(31), ftR: P(32) };

      if (!game.poseSmoother) game.poseSmoother = new PoseSmoother();
      const t = now();
      game.smoothPose = game.poseSmoother.filter(raw, t);
      game.pose = game.smoothPose;
      game.poseTime = t;

      const coreVisible = raw.nose.v > .4 && raw.ls.v > .4 && raw.rs.v > .4;
      if (!coreVisible) {
        game.poseIssue = 'Afaste-se: mostre cabeça e ombros';
        return;
      }
      game.poseIssue = null;
    }

    function poseCalib(p) {
      const shC = mid(p.ls, p.rs);
      const U = Math.max(1, Math.abs(p.ls.x - p.rs.x));
      const tilt = Math.atan2(p.rs.y - p.ls.y, p.rs.x - p.ls.x);
      const hipOK = p.lh && p.rh && p.lh.v > .3 && p.rh.v > .3;
      const hipC = hipOK ? mid(p.lh, p.rh) : null;
      const ankOK = p.aL && p.aR && p.aL.v > .25 && p.aR.v > .25;
      const ankC = ankOK ? mid(p.aL, p.aR) : null;
      const kneeL = hipOK && p.kL && p.aL ? angleDeg(p.lh, p.kL, p.aL) : null;
      const kneeR = hipOK && p.kR && p.aR ? angleDeg(p.rh, p.kR, p.aR) : null;
      const legLenU = hipC && ankC ? dist2(hipC, ankC) / U : null;
      return {
        cx: .6 * p.nose.x + .4 * shC.x, noseY: p.nose.y, shY: shC.y, U, tilt,
        hipX: hipC ? hipC.x : null, hipY: hipC ? hipC.y : null,
        hipWU: hipOK ? Math.abs(p.lh.x - p.rh.x) / U : null,
        torsoU: hipC ? dist2(shC, hipC) / U : null,
        kneeAngle: median([kneeL, kneeR]),
        ankleY: ankC ? ankC.y : null,
        legLenU
      };
    }

    function finalizeCalib(announce = true) {
      const s = game.samples;
      if (s.length < 5) return false;
      const pick = k => median(s.map(x => x[k]));
      const c = {
        cx: pick('cx'), noseY: pick('noseY'), shY: pick('shY'), U: pick('U'), tilt: pick('tilt'),
        hipX: pick('hipX'), hipY: pick('hipY'), hipWU: pick('hipWU'), torsoU: pick('torsoU'),
        kneeAngle: pick('kneeAngle'), ankleY: pick('ankleY'), legLenU: pick('legLenU')
      };
      if (!Number.isFinite(c.U) || c.U < .01) return false;
      game.calib = c;
      game.neutral = {
        hipY: c.hipY != null ? V.oy + c.hipY * V.vh * V.sc : null,
        hipX: c.hipX != null ? V.ox + c.hipX * V.vw * V.sc : null,
        ankleY: c.ankleY != null ? V.oy + c.ankleY * V.vh * V.sc : null,
        noseY: V.oy + c.noseY * V.vh * V.sc,
        U: c.U * V.vw * V.sc,
        t: now()
      };
      if (announce) markCalibrated('Calibração automática concluída');
      return true;
    }

    function calibrateNow() {
      if (game.mode === 'camera' && game.pose && now() - game.poseTime < 500) {
        game.calib = poseCalib(game.pose);
        const c = game.calib;
        game.neutral = {
          hipY: c.hipY != null ? V.oy + c.hipY * V.vh * V.sc : null,
          hipX: c.hipX != null ? V.ox + c.hipX * V.vw * V.sc : null,
          ankleY: c.ankleY != null ? V.oy + c.ankleY * V.vh * V.sc : null,
          noseY: V.oy + c.noseY * V.vh * V.sc,
          U: c.U * V.vw * V.sc,
          t: now()
        };
        markCalibrated(null);
        toast('Postura base calibrada! Use esta altura como referência neutra.');
      } else toast('Posicione-se em frente à câmera para calibrar.');
    }

    /* ---------- Calibração automática ---------- */
    function setAutoCalibUi(text, progress, state) {
      const label = $('autoCalibText');
      if (label) label.textContent = text;
      const bar = $('autoCalibBar');
      if (bar) bar.style.width = `${Math.round(clamp(progress, 0, 1) * 100)}%`;
      const wrap = $('autoCalibWrap');
      if (wrap) wrap.dataset.state = state || 'idle';
      game.autoCalibPct = clamp(progress, 0, 1);
    }

    function markCalibrated(message) {
      game.autoCalibDone = true;
      game.autoCalibAt = now();
      game.autoCalibMs = 0;
      setAutoCalibUi(message || 'Postura calibrada automaticamente', 1, 'done');
      if (message) toast(message);
    }

    function resetAutoCalib() {
      game.autoCalibDone = false;
      game.autoCalibMs = 0;
      game.autoCalibAt = 0;
      game.samples.length = 0;
      setAutoCalibUi('Calibração automática: fique em pé e parado…', 0, 'idle');
    }

    // Só calibra quando o aluno está realmente em postura neutra e estável
    function stableForCalibration(pl) {
      if (!pl || !pl.body) return false;
      const b = pl.body;
      if (b.manual) return false;
      const kneeOk = b.kneeAngle == null || b.kneeAngle > 158;
      const lateralLimit = game.autoCalibDone ? 0.45 : 0.32;
      const level = Math.abs(b.tilt || 0) < 0.17 && Math.abs(b.lateral || 0) < lateralLimit;
      const still = Math.abs(b.hipVy || 0) < 0.10 && Math.abs(b.lateralVel || 0) < 0.40;
      const neutralPose = !pl.crouched && !pl.jumping && !pl.shielding && !pl.handsUp &&
        !b.armsOverhead && !b.handsTogether;
      return kneeOk && level && still && neutralPose;
    }

    function calibDrift() {
      const c = game.calib;
      if (!c || !game.pose) return false;
      const p = poseCalib(game.pose);
      const dy = Math.abs(p.noseY - c.noseY) * V.vh * V.sc;
      const du = Math.abs(p.U - c.U) / Math.max(0.01, c.U);
      const dh = (c.hipY != null && p.hipY != null) ? Math.abs(p.hipY - c.hipY) * V.vh * V.sc : 0;
      return dy > 0.055 * V.h || du > 0.14 || dh > 0.075 * V.h;
    }

    // Chamado a cada quadro no espelho/countdown; devolve o progresso para o HUD
    function autoCalibrate(t, pl, fdt) {
      if (game.mode !== 'camera' || !game.cameraReady || !pl || !game.pose) {
        return { progress: game.autoCalibPct, pct: Math.round(game.autoCalibPct * 100), done: game.autoCalibDone, justDone: false };
      }

      if (!stableForCalibration(pl)) {
        game.autoCalibMs = 0;
        game.samples.length = 0;
        const text = game.autoCalibDone
          ? 'Calibração ativa • fique parado para atualizar a base.'
          : 'Calibração automática: fique em pé e parado…';
        setAutoCalibUi(text, game.autoCalibDone ? 1 : 0, game.autoCalibDone ? 'done' : 'idle');
        return { progress: game.autoCalibDone ? 1 : 0, pct: game.autoCalibDone ? 100 : 0, done: game.autoCalibDone, justDone: false };
      }

      game.samples.push(poseCalib(game.pose));
      if (game.samples.length > 16) game.samples.shift();

      const needMs = game.phase === 'countdown' ? 700 : 950;
      game.autoCalibMs = Math.min(needMs, game.autoCalibMs + fdt * 1000);
      const progress = game.autoCalibMs / needMs;
      const wasDone = game.autoCalibDone;
      const justDone = progress >= 1 && (!wasDone || (t - game.autoCalibAt > 2500 && calibDrift()));

      let shown = progress;
      if (justDone) {
        finalizeCalib(false);
        markCalibrated(wasDone
          ? 'Base automática atualizada para sua postura atual.'
          : 'Calibração automática concluída! Postura base pronta.');
        shown = 1;
      } else if (!game.autoCalibDone) {
        setAutoCalibUi(`Calibração automática: ${Math.round(progress * 100)}%`, progress, 'progress');
      } else if (t - game.autoCalibAt > 2500 && calibDrift()) {
        setAutoCalibUi(`Atualizando base automática: ${Math.round(progress * 100)}%`, progress, 'progress');
      } else {
        setAutoCalibUi('Calibração automática ativa • postura estável', 1, 'done');
        shown = 1;
      }

      return { progress: shown, pct: Math.round(shown * 100), done: game.autoCalibDone, justDone };
    }

    function sendPose(t) {
      if (!game.cameraReady || !poseDetector || poseBusy || t - lastPoseSend < sens().sendMs) return;
      if (videoEl.readyState < 2 || !videoEl.videoWidth) return;
      poseBusy = true; lastPoseSend = t;
      poseDetector.send({ image: videoEl })
        .catch(e => console.warn('Pose:', e))
        .finally(() => { poseBusy = false; });
    }

    /* ============================================================
       GEOMETRIA & DETECÇÃO BIOMECÂNICA DOS MOVIMENTOS
       ============================================================ */
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    new ResizeObserver(resize).observe(canvas);
    window.addEventListener('resize', resize);
    resize();

    function updateView() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const live = game.cameraReady && videoEl.videoWidth > 0;
      const vw = live ? videoEl.videoWidth : 16, vh = live ? videoEl.videoHeight : 9;
      const sc = Math.max(w / vw, h / vh);
      V = { w, h, vw, vh, sc, ox: (w - vw * sc) / 2, oy: (h - vh * sc) / 2 };
    }
    const px = p => ({ x: V.ox + p.x * V.vw * V.sc, y: V.oy + p.y * V.vh * V.sc });

    function livePlayer(t) {
      const p = game.pose;
      if (!p || t - game.poseTime > 450) return null;
      const pt = (k, th = .25) => (p[k] && p[k].v > th ? { ...px(p[k]), z: p[k].z || 0, v: p[k].v } : null);
      const nose = pt('nose', .4), ls = pt('ls', .4), rs = pt('rs', .4);
      if (!nose || !ls || !rs) return null;
      const U = Math.abs(ls.x - rs.x);
      if (U < 12) return null;
      const shC = mid(ls, rs);
      const hipL = pt('lh', .27), hipR = pt('rh', .27);
      const kneeL = pt('kL', .24), kneeR = pt('kR', .24);
      const ankL = pt('aL', .22), ankR = pt('aR', .22);
      const mouth = p.mL && p.mR && p.mL.v > .4 && p.mR.v > .4 ? px({ x: (p.mL.x + p.mR.x) / 2, y: (p.mL.y + p.mR.y) / 2 }) : null;
      return {
        earL: pt('eaL', .4), earR: pt('eaR', .4), eyeL: pt('eL', .4), eyeR: pt('eR', .4), mouth,
        pinkyL: pt('pkL', .18), pinkyR: pt('pkR', .18), thumbL: pt('thL', .18), thumbR: pt('thR', .18),
        kneeL, kneeR, ankL, ankR,
        heelL: pt('hlL', .3), heelR: pt('hlR', .3), toeL: pt('ftL', .3), toeR: pt('ftR', .3),
        nose, ls, rs, shC, U, cx: .6 * nose.x + .4 * shC.x,
        elL: pt('le', .25), elR: pt('re', .25),
        hipL, hipR,
        wL: pt('lw', .2), wR: pt('rw', .2),
        hL: p.li && p.li.v > .18 ? { ...px(p.li), z: p.li.z || 0, v: p.li.v } : pt('lw', .2),
        hR: p.ri && p.ri.v > .18 ? { ...px(p.ri), z: p.ri.z || 0, v: p.ri.v } : pt('rw', .2),
        lane: 0, crouched: false, jumping: false, shielding: false, handsUp: false,
        body: null
      };
    }

    function manualPlayer(st, t) {
      const U = st.U, lane = (manual.right ? 1 : 0) - (manual.left ? 1 : 0);
      const cx = st.cx + lane * st.LW * .85;
      const ny = st.noseY + (manual.crouch ? .55 * U : 0) - (t < game.jumpUntil ? .52 * U : 0);
      const nose = { x: cx, y: ny }, shC = { x: cx, y: ny + .75 * U };
      const shielding = manual.shield || t < game.shieldUntil;
      const handsUp = manual.smash || t < game.smashUntil;
      const wL = handsUp ? { x: cx - .55 * U, y: ny - .55 * U } : shielding ? { x: cx + .12 * U, y: shC.y + .1 * U } : { x: cx - .75 * U, y: shC.y + .65 * U };
      const wR = handsUp ? { x: cx + .55 * U, y: ny - .55 * U } : shielding ? { x: cx - .12 * U, y: shC.y + .1 * U } : { x: cx + .75 * U, y: shC.y + .65 * U };
      const hL = manual.pointer ? { x: manual.pointer.x - 18, y: manual.pointer.y } : wL;
      const hR = manual.pointer ? { x: manual.pointer.x + 18, y: manual.pointer.y } : wR;
      const ls = { x: cx - U / 2, y: shC.y }, rs = { x: cx + U / 2, y: shC.y };
      const elL = mid(ls, hL), elR = mid(rs, hR);
      const hipY = shC.y + 1.5 * U;
      const kneeY = hipY + .78 * U, ankY = hipY + 1.5 * U;
      const hipL = { x: cx - U * .35, y: hipY }, hipR = { x: cx + U * .35, y: hipY };
      const kneeL = { x: cx - U * .42, y: kneeY }, kneeR = { x: cx + U * .42, y: kneeY };
      const ankL = { x: cx - U * .5, y: ankY }, ankR = { x: cx + U * .5, y: ankY };
      return {
        nose, shC, U, cx, ls, rs, elL, elR, wL: hL, wR: hR, hL, hR,
        hipL, hipR, kneeL, kneeR, ankL, ankR,
        heelL: { x: ankL.x - U * .05, y: ankY + U * .08 }, heelR: { x: ankR.x - U * .05, y: ankY + U * .08 },
        toeL: { x: ankL.x + U * .2, y: ankY + U * .1 }, toeR: { x: ankR.x + U * .2, y: ankY + U * .1 },
        lane, crouched: manual.crouch, jumping: t < game.jumpUntil, shielding, handsUp,
        body: {
          manual: true, U, kneeAngle: manual.crouch ? 105 : 176, hipDrop: manual.crouch ? 0.3 : 0,
          kneeL: manual.crouch ? 105 : 176, kneeR: manual.crouch ? 105 : 176,
          kneeValgus: false, tilt: 0, lateral: lane, lateralVel: 0, lane,
          feetVisible: true, feetApart: manual.smash ? 1.4 : 0.8, feetWide: !!manual.smash, feetTogether: !manual.smash,
          armsOverhead: handsUp, handsTogether: shielding, shielding, elbowsBent: shielding,
          wristDist: shielding ? U * .3 : U * 1.5, handsNearChest: shielding,
          armsExtendedL: handsUp, armsExtendedR: handsUp, jumpRise: t < game.jumpUntil ? .25 : 0, hipVy: 0
        }
      };
    }

    function computeStage(live) {
      let cx, noseY, shY, U, tilt = 0;
      const c = game.calib;
      if (c) {
        cx = V.ox + c.cx * V.vw * V.sc;
        noseY = live ? live.nose.y : V.oy + c.noseY * V.vh * V.sc;
        shY = live ? live.shC.y : V.oy + c.shY * V.vh * V.sc;
        U = live ? live.U : c.U * V.vw * V.sc;
        tilt = live ? Math.atan2(live.rs.y - live.ls.y, live.rs.x - live.ls.x) - (c.tilt || 0) : 0;
      } else if (live) {
        cx = live.cx; noseY = live.nose.y; shY = live.shC.y; U = live.U;
        tilt = Math.atan2(live.rs.y - live.ls.y, live.rs.x - live.ls.x);
      } else {
        U = Math.min(V.w, V.h) * .2; cx = V.w / 2; shY = V.h * .6; noseY = shY - .75 * U;
      }
      U = clamp(U, Math.min(V.w, V.h) * .08, Math.min(V.w, V.h) * .45);
      return { cx, noseY, shY, U, tilt, LW: clamp(1.05 * U, V.w * .1, V.w * .26), vpY: clamp(noseY, V.h * .22, V.h * .5) };
    }

    /* ---------- Métricas corporais: ângulos, proporções e deslocamentos ---------- */
    function computeBody(pl, st, t) {
      const U = Math.max(1, pl.U || st.U);
      const cfg = sens();
      // Sensibilidade escolhida pelo aluno ajusta a exigência dos limiares
      const gain = clamp((cfg.leanMult || 1.2) / 1.2, 1, 1.5);
      const downAngle = 132 + (gain - 1) * 26;
      const holdAngle = 145 + (gain - 1) * 16;
      const downDrop = 0.16 / gain;
      const holdDrop = 0.11 / gain;
      const jumpRiseTh = 0.09 / gain;
      const jumpVyTh = 0.12 / gain;
      const laneTh = 0.32 / gain;
      const sh = pl.shC;
      const hipL = pl.hipL, hipR = pl.hipR;
      const hipsVisible = !!(hipL && hipR);
      // Se o quadril não estiver visível, estima a partir do tronco para manter as métricas estáveis
      const torsoEst = (game.calib && game.calib.torsoU ? game.calib.torsoU : 1.5) * U;
      const hipC = hipsVisible ? mid(hipL, hipR)
        : (sh ? { x: sh.x, y: sh.y + torsoEst, est: true } : null);
      const kneeL = angleDeg(hipL, pl.kneeL, pl.ankL);
      const kneeR = angleDeg(hipR, pl.kneeR, pl.ankR);
      const kneeAngle = median([kneeL, kneeR]);
      const elbowL = angleDeg(pl.ls, pl.elL, pl.wL);
      const elbowR = angleDeg(pl.rs, pl.elR, pl.wR);
      const elbowAngle = median([elbowL, elbowR]);
      const shoulderL = angleDeg(pl.elL || pl.ls, pl.ls, hipL || sh);
      const shoulderR = angleDeg(pl.elR || pl.rs, pl.rs, hipR || sh);
      const feetVisible = !!(pl.ankL && pl.ankR);
      const feetApart = feetVisible ? dist2(pl.ankL, pl.ankR) / U : null;
      const kneeValgus = !!(pl.kneeL && pl.kneeR && pl.ankL && pl.ankR) &&
        dist2(pl.kneeL, pl.kneeR) < 0.72 * dist2(pl.ankL, pl.ankR);
      const ankleC = feetVisible ? mid(pl.ankL, pl.ankR) : null;
      const legLen = hipL && pl.ankL && hipR && pl.ankR
        ? (dist2(hipL, pl.ankL) + dist2(hipR, pl.ankR)) / 2
        : ((game.calib && game.calib.legLenU) ? game.calib.legLenU * U : (hipsVisible ? 2.2 * U : 1.9 * U));
      const torsoLen = hipC ? dist2(sh, hipC) : torsoEst;

      const wristDist = pl.wL && pl.wR ? dist2(pl.wL, pl.wR) : null;
      const chestY = sh.y + 0.18 * U;
      const handsNearChest = !!(pl.wL && pl.wR) &&
        Math.abs(pl.wL.y - chestY) < 0.65 * U && Math.abs(pl.wR.y - chestY) < 0.65 * U &&
        Math.abs(pl.wL.x - sh.x) < 0.75 * U && Math.abs(pl.wR.x - sh.x) < 0.75 * U;
      const handsTogether = wristDist != null && wristDist < 0.62 * U && handsNearChest;
      const elbowsBent = elbowAngle != null ? elbowAngle < 145 : true;

      const headTop = pl.nose.y - 0.30 * U;
      const wristAboveNoseL = pl.wL ? (pl.nose.y - pl.wL.y) / U : null;
      const wristAboveNoseR = pl.wR ? (pl.nose.y - pl.wR.y) / U : null;
      const armsOverhead = !!(pl.wL && pl.wR) &&
        pl.wL.y < headTop && pl.wR.y < headTop;
      const armsExtendedL = pl.elL && pl.wL ? (elbowL != null && elbowL > 145 && dist2(pl.ls, pl.wL) > 0.62 * U) : false;
      const armsExtendedR = pl.elR && pl.wR ? (elbowR != null && elbowR > 145 && dist2(pl.rs, pl.wR) > 0.62 * U) : false;

      // Centro de deslocamento usa o quadril quando visível (mais estável que o nariz)
      const lateral = ((hipC ? hipC.x : pl.cx) - st.cx) / st.LW;
      const tilt = Math.atan2(pl.rs.y - pl.ls.y, pl.rs.x - pl.ls.x) - (st.tilt || 0);
      const combinedLean = lateral + Math.sin(tilt) * 0.38;
      const lane = combinedLean < -laneTh ? -1 : combinedLean > laneTh ? 1 : 0;
      let lateralVel = 0;
      if (game.prevLateralT) {
        const dtL = Math.max(0.012, (t - game.prevLateralT) / 1000);
        lateralVel = (lateral - (game.prevLateral ?? lateral)) / dtL;
      }
      game.prevLateral = lateral; game.prevLateralT = t;

      // Linha neutra adaptativa: só atualiza quando o aluno está em pé e estável
      if (!game.neutral) {
        game.neutral = { hipY: hipC ? hipC.y : null, hipX: hipC ? hipC.x : null, ankleY: ankleC ? ankleC.y : null, noseY: pl.nose.y, U, t };
      } else {
        const n = game.neutral;
        const dtN = Math.max(0, (t - n.t) / 1000);
        const standing = kneeAngle == null ? Math.abs(lateral) < 0.18 : kneeAngle > 158;
        if (standing && !game.wasCrouched && hipC && t - n.t > 120) {
          const a = clamp(dtN * 0.55, 0, 0.05);
          n.hipY = n.hipY == null ? hipC.y : lerp(n.hipY, hipC.y, a);
          n.hipX = n.hipX == null ? hipC.x : lerp(n.hipX, hipC.x, a);
          n.ankleY = ankleC ? (n.ankleY == null ? ankleC.y : lerp(n.ankleY, ankleC.y, a)) : n.ankleY;
          n.noseY = n.noseY == null ? pl.nose.y : lerp(n.noseY, pl.nose.y, a * 0.7);
          n.U = lerp(n.U || U, U, a);
          n.t = t;
        }
      }
      const neutral = game.neutral || {};
      const hipDrop = hipC && neutral.hipY != null ? (hipC.y - neutral.hipY) / (legLen || 1.55 * U) : 0;
      const ankleRise = ankleC && neutral.ankleY != null ? (neutral.ankleY - ankleC.y) / (legLen || 1.55 * U) : 0;
      const hipRise = hipC && neutral.hipY != null ? (neutral.hipY - hipC.y) / (legLen || 1.55 * U) : 0;

      let hipVy = 0;
      if (hipC) {
        if (game.prevHipY != null && game.prevHipT) {
          const dt = Math.max(0.012, (t - game.prevHipT) / 1000);
          hipVy = ((game.prevHipY - hipC.y) / (legLen || 1.55 * U)) / dt;
        }
        game.prevHipY = hipC.y; game.prevHipT = t;
      }
      const jumpRise = Math.max(hipRise, ankleRise);
      const airborne = jumpRise > jumpRiseTh && hipVy > jumpVyTh;
      if (airborne) game.jumpUntil = Math.max(game.jumpUntil, t + 140);
      const jumping = airborne || t < game.jumpUntil;

      const crouchMetric = Math.max(hipDrop, (pl.nose.y - (neutral.noseY ?? pl.nose.y)) / U);
      let crouched;
      if (kneeAngle != null && legLen) crouched = game.wasCrouched ? (kneeAngle < holdAngle || hipDrop > holdDrop) : (kneeAngle < downAngle || hipDrop > downDrop);
      else {
        // Sem pernas visíveis: usa a queda da cabeça/quadril e ignora quando o aluno só se aproximou da câmera
        const closer = !!(neutral.U && U > neutral.U * 1.18);
        const rawCrouch = game.wasCrouched ? crouchMetric > holdDrop * 0.62 : crouchMetric > downDrop * 0.94;
        crouched = rawCrouch && !closer;
      }
      // Vigia: agachado "preso" sem ver as pernas => refaz a linha neutra (evita travar o estado)
      if (crouched && kneeAngle == null) {
        if (!game.crouchSince) game.crouchSince = t;
        const exNow = game.phase === 'playing' ? game.steps[game.stepIdx] : null;
        const maxHold = exNow && exNow.id === 'squat' ? 4000 : 1500;
        if (t - game.crouchSince > maxHold) {
          game.neutral = { hipY: hipC ? hipC.y : null, hipX: hipC ? hipC.x : null, ankleY: ankleC ? ankleC.y : null, noseY: pl.nose.y, U, t };
          crouched = false; game.crouchSince = 0;
        }
      } else game.crouchSince = 0;

      const shielding = handsTogether && elbowsBent;
      return {
        U, hipC, hipsVisible, torsoLen, legLen, kneeL, kneeR, kneeAngle, elbowL, elbowR, elbowAngle,
        downAngle, holdAngle, downDrop, holdDrop, jumpRiseTh, jumpVyTh, laneTh,
        shoulderL, shoulderR, feetVisible, feetApart, ankleC, ankleRise, hipRise, jumpRise, hipVy, jumping,
        hipDrop, crouchMetric, crouched, lateral, lateralVel, tilt, combinedLean, lane, kneeValgus,
        wristDist, handsNearChest, handsTogether, elbowsBent, shielding,
        headTop, wristAboveNoseL, wristAboveNoseR, armsOverhead,
        armsExtendedL, armsExtendedR,
        wristAboveNose: median([wristAboveNoseL, wristAboveNoseR]),
        feetTogether: feetApart != null ? feetApart < 1.0 : null,
        feetWide: feetApart != null ? feetApart > 1.25 : null
      };
    }

    function derive(pl, st, t) {
      const b = computeBody(pl, st, t);
      pl.body = b;
      pl.lane = b.lane;
      pl.crouched = b.crouched;
      pl.jumping = b.jumping;
      pl.shielding = b.shielding;
      pl.handsUp = b.armsOverhead;
      game.wasCrouched = b.crouched;
      if (b.jumping) game.jumpUntil = Math.max(game.jumpUntil, t + 100);
      if (b.shielding) game.shieldUntil = Math.max(game.shieldUntil, t + 120);
      if (b.armsOverhead) game.smashUntil = Math.max(game.smashUntil, t + 120);
    }

    /* ============================================================
       LÓGICA DO TUTORIAL PASSO A PASSO & CONTAGEM DE REPETIÇÕES
       ============================================================ */
    const DEMO_FALLBACK_DURATION_MS = 4500;
    const REST_DURATION_MS = 3500;

    // Cada etapa da demonstração tem tempo suficiente para o coach falar a instrução.
    function getDemoVoiceLines(ex) {
      const steps = Array.isArray(ex?.steps) ? ex.steps.filter(Boolean) : [];
      if (steps.length) {
        return steps.map((step, index) => index === 0
          ? `Observe o exercício ${ex.shortName || ex.title || ''}. ${step}`
          : step);
      }
      return [ex?.instruction || `Observe a demonstração de ${ex?.shortName || 'este exercício'}.`];
    }

    function getDemoStepDurations(ex) {
      const lines = getDemoVoiceLines(ex);
      // Sem voz, mantém a demonstração visual em exatamente 5 segundos.
      if (!agent.enabled) {
        const perStep = 5000 / Math.max(1, lines.length);
        return lines.map(() => perStep);
      }
      return lines.map(line => {
        const words = line.trim().split(/\s+/).filter(Boolean).length;
        // Com voz, cada etapa reserva tempo para a fala e uma pequena pausa.
        return Math.max(4000, words * 380 + 1400);
      });
    }

    function getDemoDurationMs(ex) {
      if (!agent.enabled) return 5000;
      const durations = getDemoStepDurations(ex);
      return durations.length
        ? durations.reduce((total, duration) => total + duration, 0)
        : DEMO_FALLBACK_DURATION_MS;
    }

    function getDemoStepIndex(ex, elapsed) {
      const durations = getDemoStepDurations(ex);
      if (!durations.length) return 0;
      let passed = 0;
      for (let i = 0; i < durations.length; i++) {
        passed += durations[i];
        if (elapsed < passed) return i;
      }
      return durations.length - 1;
    }

    function announceDemoStep(ex, index) {
      const line = getDemoVoiceLines(ex)[index];
      if (line) agent.say(line, { force: true });
    }

    function buildWorkoutSteps() {
      const diff = DIFFICULTIES[game.difficulty];
      const progIds = PROGRAMS[game.programKey] || PROGRAMS.fullbody;
      game.steps = progIds.map(id => EXERCISES[id]);
      game.stepIdx = 0;
      game.targetReps = diff.reps;
      game.totalRepsDone = 0;
      game.totalRepsGoal = game.steps.length * game.targetReps;
      game.calories = 0;
      game.formScore = 100;
      game.activeTime = 0;
    }

    function resetRepCycle() {
      game.repCycle = {
        reachSide: -1, reachPhase: 'ready', reachT0: 0, waveHist: [],
        squatPhase: 'up', squatMinAngle: 180, squatMaxDepth: 0,
        lungeSide: -1, lungePhase: 'center', lungeT0: 0,
        chestPhase: 'open', chestHoldMs: 0,
        jumpPhase: 'ground', jumpPeak: 0, jumpT0: 0,
        jackPhase: 'closed', jackT0: 0,
        jabSide: -1, jabPhase: 'guard', guardT0: 0, jabLast: 0
      };
      game.prevHipY = null; game.prevHipT = 0;
      game.stepQualities = [];
    }

    function enterStep(idx, t) {
      game.stepIdx = idx;
      game.stepReps = 0;
      game.stepState = 'demo';
      game.demoVoiceIndex = -1;
      game.stateStart = t;
      resetRepCycle();
      coach.reset();
      const howto = $('coachHowto');
      if (howto) howto.open = true;
      updateCoachCard();
      audio.sfx('cue');
    }

    function updateCoachCard() {
      const ex = game.steps[game.stepIdx];
      if (!ex) return;
      const total = game.steps.length;
      const num = game.stepIdx + 1;
      let phaseLabel = `Exercício ${num} de ${total} · ${ex.phaseTag}`;
      if (game.stepState === 'demo') phaseLabel = `Demonstração (${num}/${total}) · observe`;
      else if (game.stepState === 'rest') phaseLabel = `Descanso ativo · respire`;

      $('coachBadge').textContent = phaseLabel;
      $('coachMuscle').textContent = ex.muscle;
      $('coachTitle').textContent = `${num}. ${ex.title}`;
      $('coachInstruction').textContent = game.stepState === 'rest'
        ? 'Excelente série! Solte os braços, hidrate-se e prepare-se para o próximo exercício.'
        : ex.instruction;
      $('coachLibrasGloss').textContent = ex.librasGloss || '';
      $('coachLibrasHandshape').textContent = `Config.: ${ex.librasHandshape || 'Mão Aberta'}`;
      $('coachLibrasBox').classList.toggle('hidden', !game.librasEnabled);
      $('coachTip').textContent = ex.tip;
      $('coachRepCounter').textContent = `${game.stepReps} / ${game.targetReps}`;

      const list = $('coachHowtoList');
      if (list) list.innerHTML = (ex.steps || []).map(s => `<li>${s}</li>`).join('');
      const tempo = $('coachTempo');
      if (tempo) tempo.textContent = ex.tempo || '';
      const mistake = $('coachMistake');
      if (mistake) mistake.innerHTML = ex.mistakes ? `<i class="ph-fill ph-warning"></i> Evite: ${ex.mistakes}` : '';
    }

    function addFx(text, x, y, color, size = 22) {
      game.fx.push({ text, x, y, color, size, t0: now() });
    }

    function burst(x, y, color, count = 20) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, s = 120 + Math.random() * 240;
        game.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .55, max: .55, color });
      }
    }

    function setCue(text, tone = 'warn', ms = 1800, force = false, priority = false) {
      if (!text) return;
      const t = now();
      if (!force && game.cue && game.cue.text === text && t - game.lastCueAt < 1000) return;
      if (!force && t - game.lastCueAt < 420) return;
      game.cue = { text, tone };
      game.cueT0 = t; game.cueMs = ms; game.lastCueAt = t;
      agent.say(text, priority ? { force: true } : undefined);
      const el = $('liveCue');
      if (!el) return;
      el.textContent = text;
      el.className = `absolute left-1/2 -translate-x-1/2 bottom-28 z-30 px-4 py-2 rounded-full cue-banner text-xs font-semibold text-center max-w-[88%] ${tone}`;
      el.classList.remove('hidden');
      clearTimeout(setCue.timer);
      setCue.timer = setTimeout(() => el.classList.add('hidden'), ms);
    }

    function repQuality(base, penalties = []) {
      return clamp(Math.round(base - penalties.reduce((a, b) => a + b, 0)), 20, 100);
    }

    /* ============================================================
       COACH ANALÍTICO (ABA TREINAR)
       Mede o movimento do corpo a cada quadro e transforma o erro
       em uma correção específica ("suba mais esse braço", "pule mais
       alto", "dobre mais o joelho"), com os valores medidos.
       ============================================================ */
    const coach = {
      m: null,
      reset() {
        this.m = {
          frames: 0, side: -1, lastSide: 0, sameSide: 0, th: {},
          maxAboveL: -9, maxAboveR: -9, maxElbowL: 0, maxElbowR: 0, waves: 0, reachR: 0, maxSideOut: 0,
          minKnee: 180, minKneeAir: 180, maxDrop: 0, tilt: 0, valgus: false,
          maxRise: 0, maxFeet: 0, maxLean: 0, minKneeBend: 180,
          minWrist: 9, holdMs: 0
        };
      }
    };
    const coachPct = (v, ref) => ref > 0 ? clamp(Math.round((v / ref) * 100), 0, 999) : 0;
    const coachNum = v => Math.round(v);
    const coachSide = s => s < 0 ? 'esquerda' : 'direita';

    // Chamado a cada quadro do exercício: acumula os extremos do movimento.
    function coachObserve(ex, pl, st, t, fdt, b, U) {
      const m = coach.m;
      if (!m || !pl) return;
      const rc = game.repCycle;
      m.frames++;
      m.th = {
        downAngle: b.downAngle, holdAngle: b.holdAngle, downDrop: b.downDrop,
        jumpRiseTh: b.jumpRiseTh, laneTh: b.laneTh
      };
      m.tilt = b.tilt || 0;
      m.valgus = m.valgus || !!b.kneeValgus;
      if (pl.wL) m.maxAboveL = Math.max(m.maxAboveL, (pl.nose.y - pl.wL.y) / U);
      if (pl.wR) m.maxAboveR = Math.max(m.maxAboveR, (pl.nose.y - pl.wR.y) / U);
      if (b.elbowL != null) m.maxElbowL = Math.max(m.maxElbowL, b.elbowL);
      if (b.elbowR != null) m.maxElbowR = Math.max(m.maxElbowR, b.elbowR);
      if (b.feetApart != null) m.maxFeet = Math.max(m.maxFeet, b.feetApart);

      if (ex.id === 'reach' || ex.id === 'libras_greeting') {
        m.side = rc.reachSide;
        const target = getReachTarget(st, rc.reachSide, false);
        m.th.targetAbove = (pl.nose.y - target.y) / U;
        if (ex.id === 'libras_greeting') {
          m.waves = Math.max(m.waves, countReversals(rc.waveHist || [], 0.045 * U, 80));
          // O sinal "OI" é feito AO LADO do rosto, não na frente do tronco.
          // Só mede o afastamento quando a mão já está na altura do rosto,
          // para não confundir o braço relaxado ao lado do corpo.
          const wr = m.side < 0 ? pl.wL : pl.wR;
          if (wr && (pl.nose.y - wr.y) / U > -0.15)
            m.maxSideOut = Math.max(m.maxSideOut, Math.abs(wr.x - pl.cx) / U);
        }
      } else if (ex.id === 'cardio_jab') {
        const side = rc.jabLast || rc.jabSide;
        const sh = side < 0 ? pl.ls : pl.rs, el = side < 0 ? pl.elL : pl.elR, wr = side < 0 ? pl.wL : pl.wR;
        const r = armReach(sh, el, wr, U);
        if (r) m.reachR = Math.max(m.reachR, Math.max(r.r2, r.fwd > 0.3 ? r.r3 : 0));
      } else if (ex.id === 'squat') {
        if (b.kneeAngle != null) m.minKnee = Math.min(m.minKnee, b.kneeAngle);
        m.maxDrop = Math.max(m.maxDrop, b.hipDrop || 0);
      } else if (ex.id === 'jump') {
        m.maxRise = Math.max(m.maxRise, b.jumpRise || 0);
        if (b.kneeAngle != null && (b.jumpRise || 0) > (b.jumpRiseTh || 0.09) * 0.3)
          m.minKneeAir = Math.min(m.minKneeAir, b.kneeAngle);
      } else if (ex.id === 'lunge' || ex.id === 'cardio_skater') {
        m.side = rc.lungeSide;
        const lean = b.combinedLean != null ? b.combinedLean : (b.lateral || 0);
        m.maxLean = Math.max(m.maxLean, rc.lungeSide * lean);
        m.th.enterTh = clamp((b.laneTh || 0.22) * 1.8, 0.4, 0.58);
        const kneeBend = rc.lungeSide < 0 ? b.kneeL : b.kneeR;
        if (kneeBend != null) m.minKneeBend = Math.min(m.minKneeBend, kneeBend);
      } else if (ex.id === 'chest' || ex.id === 'libras_health') {
        if (b.wristDist != null) m.minWrist = Math.min(m.minWrist, b.wristDist / U);
        if (b.handsTogether) m.holdMs += fdt * 1000;
      }
    }

    // Devolve UMA frase curta e específica com o que foi medido na repetição.
    function coachAdvice(ex) {
      const m = coach.m;
      if (!m || !m.frames) return '';
      const th = m.th || {};
      const p = [];
      const above = m.side < 0 ? m.maxAboveL : m.maxAboveR;
      const elbow = m.side < 0 ? m.maxElbowL : m.maxElbowR;
      switch (ex.id) {
        case 'reach':
          if (above < (th.targetAbove || 0.8) * 0.8)
            p.push(`Suba a mão ${coachSide(m.side)} mais alto: chegou a ${coachPct(above, th.targetAbove || 0.8)}% da altura do alvo`);
          if (elbow < 138) p.push(`estenda o cotovelo: ficou em ${coachNum(elbow)}°, o alvo é 140°`);
          break;
        case 'libras_greeting':
          if (m.maxSideOut < 0.55)
            p.push('Afaste a mão para o lado do rosto, longe do centro do corpo');
          if (above < (th.targetAbove || 0.8) * 0.8)
            p.push(`eleve a mão até a altura do rosto: chegou a ${coachPct(above, th.targetAbove || 0.8)}% do alvo`);
          if (m.waves < 2) p.push(`acene o pulso mais: fez ${m.waves} movimento(s), o alvo é 2`);
          break;
        case 'cardio_jab':
          if (m.reachR < 0.92) p.push(`Avance o braço mais: chegou a ${coachPct(m.reachR, 1)}% do alcance`);
          if (m.sameSide >= 1) p.push(`alterne os braços: usou o ${coachSide(m.lastSide)} ${m.sameSide + 1} vezes seguidas`);
          break;
        case 'squat':
          if (m.minKnee > (th.downAngle || 132))
            p.push(`Agache mais: o joelho chegou a ${coachNum(m.minKnee)}°, o alvo é ${coachNum(th.downAngle || 132)}°`);
          else if (m.maxDrop < (th.downDrop || 0.16) * 0.9)
            p.push(`Desça mais o quadril: baixou ${coachPct(m.maxDrop, th.downDrop || 0.16)}% do necessário`);
          if (m.valgus) p.push('abra os joelhos para fora');
          if (Math.abs(m.tilt) > 0.55) p.push(`endireite o tronco: inclinou ${coachNum(Math.abs(m.tilt) * 57)}°`);
          break;
        case 'jump':
          if (m.maxRise < (th.jumpRiseTh || 0.09) * 1.15)
            p.push(`Pule mais alto: subiu ${coachPct(m.maxRise, th.jumpRiseTh || 0.09)}% da altura-alvo`);
          if (m.minKneeAir < (th.holdAngle || 145))
            p.push(`estenda as pernas no salto: joelhos em ${coachNum(m.minKneeAir)}°`);
          break;
        case 'jack':
          if (m.maxAboveL < 0.12 || m.maxAboveR < 0.12)
            p.push(`Levante mais a mão ${m.maxAboveL <= m.maxAboveR ? 'esquerda' : 'direita'}: ficou abaixo do topo da cabeça`);
          if (m.maxFeet < 1.15) p.push(`abra mais as pernas: separação de ${coachPct(m.maxFeet, 1.25)}% do alvo`);
          break;
        case 'lunge': case 'cardio_skater':
          if (m.maxLean < (th.enterTh || 0.5) * 1.2)
            p.push(`Incline mais o quadril: chegou a ${coachPct(m.maxLean, th.enterTh || 0.5)}% da zona`);
          if (m.minKneeBend > 152)
            p.push(`dobre mais o joelho de apoio: ficou em ${coachNum(m.minKneeBend)}°, o alvo é 150°`);
          break;
        case 'chest': case 'libras_health':
          if (m.minWrist > 0.62)
            p.push(`Aproxime as mãos no centro do peito: ficaram a ${coachNum(m.minWrist * 100)}% de U, o alvo é 62%`);
          if (m.holdMs < 650)
            p.push(`segure mais tempo: segurou ${coachNum(m.holdMs)} ms, o alvo é 650 ms`);
          break;
      }
      if (!p.length) return '';
      const text = p.slice(0, 2).join(' e ');
      return text.charAt(0).toUpperCase() + text.slice(1) + '.';
    }

    function completeRepetition(ex, fxX, fxY, label = '+1 REP!', quality = 82) {
      const diff = DIFFICULTIES[game.difficulty];
      const q = clamp(Math.round(quality), 20, 100);
      game.stepReps++;
      game.totalRepsDone++;
      game.calories += ex.kcalPerRep * diff.kcalMult;
      game.tunnelGlow = 0.95;
      game.visualBeatPulse = 1.0;
      game.repQualities.push(q);
      game.stepQualities.push(q);
      game.formScore = clamp(game.formScore * 0.82 + q * 0.18, 0, 100);
      addFx(`${label} ${q}%`, fxX, fxY, ex.color, 23);
      burst(fxX, fxY, ex.color, 22);
      audio.sfx('rep');
      setCue(
        q >= 85 ? `Ótimo! ${q}%.` : q >= 65 ? `Boa! ${q}%.` : `Ajuste a forma (${q}%).`,
        q >= 85 ? 'good' : q >= 65 ? 'warn' : 'bad',
        1400
      );
      // Fala uma correção medida (ex.: "pule mais alto: subiu 60% do alvo")
      const tip = coachAdvice(ex);
      if (tip) setCue(tip, q >= 65 ? 'warn' : 'bad', 2600, true, true);
      coach.reset();
      updateCoachCard();
      updateHud(true);

      if (game.stepReps >= game.targetReps) {
        audio.sfx('stepUp');
        if (game.stepIdx + 1 < game.steps.length) {
          game.stepState = 'rest';
          game.stateStart = now();
          updateCoachCard();
          toast(`Etapa concluída! Descanse 3,5 segundos antes do próximo exercício.`);
        } else {
          endGame('Treino concluído com sucesso');
        }
      }
    }

    function getReachTarget(st, side, isFrontJab = false) {
      if (isFrontJab) {
        return {
          x: st.cx + side * clamp(0.62 * st.U, 42, V.w * 0.2),
          y: clamp(st.shY - 0.1 * st.U, V.h * 0.25, st.shY + 0.2 * st.U),
          r: clamp(0.36 * st.U, 24, 50)
        };
      }
      // Alvos acima e um pouco para fora de cada ombro: alcance alto sem exigir
      // que o aluno leve a mão excessivamente para os lados.
      const minY = V.h * 0.12;
      const maxY = Math.max(minY, st.shY - 0.24 * st.U);
      return {
        x: st.cx + side * clamp(0.72 * st.U, 40, V.w * 0.22),
        y: clamp(st.shY - 0.82 * st.U, minY, maxY),
        r: clamp(0.30 * st.U, 19, 41)
      };
    }

    // Extensão do braço (0..1) em 2D e em profundidade; soco de frente encurta o braço na imagem
    function armReach(sh, el, wr, U) {
      if (!sh || !el || !wr) return null;
      const zs = V.vw * V.sc;
      const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, ((a.z || 0) - (b.z || 0)) * zs);
      const p2 = d2(sh, el) + d2(el, wr), p3 = d3(sh, el) + d3(el, wr);
      if (p2 < 1 || p3 < 1) return null;
      return { r2: d2(sh, wr) / p2, r3: d3(sh, wr) / p3, fwd: ((sh.z || 0) - (wr.z || 0)) * zs / Math.max(1, U) };
    }

    function countReversals(hist, amp, minGapMs = 70) {
      let dir = 0, ext = null, count = 0, lastT = 0;
      for (const p of hist) {
        const v = p.x;
        if (ext == null) { ext = v; continue; }
        if (dir === 0) {
          if (v - ext > amp) { dir = 1; ext = v; }
          else if (ext - v > amp) { dir = -1; ext = v; }
        } else if (dir === 1) {
          if (v > ext) ext = v;
          else if (ext - v > amp && p.t - lastT > minGapMs) { dir = -1; count++; lastT = p.t; ext = v; }
        } else {
          if (v < ext) ext = v;
          else if (v - ext > amp && p.t - lastT > minGapMs) { dir = 1; count++; lastT = p.t; ext = v; }
        }
      }
      return count;
    }

    function stepCameraTracking(ex, pl, st, t, fdt) {
      const rc = game.repCycle;
      const b = pl.body || {};
      const U = pl.U || st.U;
      coachObserve(ex, pl, st, t, fdt, b, U);

      if (ex.id === 'reach' || ex.id === 'libras_greeting') {
        const side = rc.reachSide;
        const wrist = side < 0 ? pl.wL : pl.wR;
        const elbow = side < 0 ? pl.elL : pl.elR;
        const shoulder = side < 0 ? pl.ls : pl.rs;
        const target = getReachTarget(st, side, false);
        const elbowAng = angleDeg(shoulder, elbow, wrist);
        const wristUp = wrist && wrist.y < pl.nose.y + 0.06 * U;
        const extended = elbowAng == null || elbowAng > 138;
        const lateralOut = wrist && Math.abs(wrist.x - shoulder.x) > 0.42 * U;
        const inTarget = wrist && dist2(wrist, target) < target.r * 1.55;

        if (rc.reachPhase === 'ready') {
          if (wristUp && extended && (inTarget || lateralOut)) {
            if (ex.id === 'libras_greeting') {
              rc.reachPhase = 'waving'; rc.reachT0 = t; rc.waveHist = [];
              setCue('Agora acene com o pulso.', 'good', 1800);
            } else {
              const q = repQuality(84, [extended ? 0 : 12, inTarget ? 0 : 6]);
              completeRepetition(ex, target.x, target.y - 24, 'TOCOU!', q);
              rc.reachPhase = 'raised'; rc.reachT0 = t;
            }
          } else if (wrist && wristUp && !extended) {
            setCue('Estenda o cotovelo.', 'warn');
          } else if (wrist && !wristUp && t - rc.reachT0 > 2200) {
            const goal = Math.max(0.01, (pl.nose.y - getReachTarget(st, side, false).y) / U);
            const got = Math.max(0, (pl.nose.y - wrist.y) / U);
            setCue(`Suba mais a mão ${coachSide(side)}: está em ${coachPct(got, goal)}% da altura do alvo.`, 'warn');
            rc.reachT0 = t;
          }
        } else if (rc.reachPhase === 'waving') {
          if (wrist) {
            rc.waveHist.push({ t, x: wrist.x });
            while (rc.waveHist.length && t - rc.waveHist[0].t > 1200) rc.waveHist.shift();
            const waves = countReversals(rc.waveHist, 0.045 * U, 80);
            if (waves >= 2) {
              completeRepetition(ex, target.x, target.y - 24, 'ACENO OK!', repQuality(88, [waves >= 2 ? 0 : 10]));
              rc.reachPhase = 'raised'; rc.reachT0 = t;
            }
          }
          if (!wrist || wrist.y > pl.shC.y + 0.08 * U) rc.reachPhase = 'ready';
        } else if (rc.reachPhase === 'raised') {
          const lowered = !wrist || wrist.y > pl.shC.y + 0.08 * U;
          if (lowered || t - rc.reachT0 > 1000) {
            rc.reachPhase = 'ready';
            rc.reachSide *= -1;
            rc.reachT0 = t;
          }
        }
      } else if (ex.id === 'cardio_jab') {
        // Cada braço é medido em 2D e em profundidade; qualquer mão pode golpear (alternar rende mais nota)
        const jabArm = s => {
          const sh = s < 0 ? pl.ls : pl.rs, el = s < 0 ? pl.elL : pl.elR, wr = s < 0 ? pl.wL : pl.wR;
          const r = armReach(sh, el, wr, U);
          if (!r) return { out: false, r: 0 };
          const level = Math.abs(wr.y - sh.y) < 0.6 * U;
          const near = Math.abs(wr.x - sh.x) < 1.15 * U;
          const straight = r.r2 > 0.84 || (r.fwd > 0.45 && r.r3 > 0.8);
          return { out: level && near && straight, r: Math.max(r.r2, r.fwd > 0.3 ? r.r3 : 0) };
        };
        const arms = { '-1': jabArm(-1), '1': jabArm(1) };
        if (rc.jabPhase === 'guard') {
          const hit = arms[rc.jabSide].out ? rc.jabSide : arms[-rc.jabSide].out ? -rc.jabSide : 0;
          if (hit && t - rc.guardT0 > 220) {
            const same = hit === rc.jabLast;
            const target = getReachTarget(st, hit, true);
            rc.jabPhase = 'punched'; rc.guardT0 = t; rc.jabLast = hit; rc.jabSide = -hit;
            if (coach.m) {
              coach.m.sameSide = same ? (coach.m.sameSide || 0) + 1 : 0;
              coach.m.lastSide = hit;
            }
            completeRepetition(ex, target.x, target.y - 18, 'JAB OK!', repQuality(86, [same ? 8 : 0, arms[hit].r > 0.92 ? 0 : 4]));
            if (same) setCue(`Troque: mão ${rc.jabSide < 0 ? 'esquerda' : 'direita'}.`, 'warn', 1400, true);
          } else if (!hit && t - rc.guardT0 > 3000) {
            const r = Math.max(arms[-1].r, arms[1].r);
            setCue(`Avance o punho: o braço está em ${coachPct(r, 1)}% do alcance.`, 'warn');
            rc.guardT0 = t;
          }
        } else if (rc.jabPhase === 'punched') {
          const last = arms[rc.jabLast || -1];
          if (!last.out && last.r < 0.78 && t - rc.guardT0 > 120) { rc.jabPhase = 'guard'; rc.guardT0 = t; }
          else if (t - rc.guardT0 > 1800) {
            setCue('Volte à guarda.', 'warn');
            rc.guardT0 = t;
          }
        }
      } else if (ex.id === 'squat') {
        const knee = b.kneeAngle;
        const depth = b.hipDrop || 0;
        const legs = knee != null;
        const downNow = legs ? (knee < b.downAngle - 6 && depth > b.downDrop * 0.8) : pl.crouched;
        const upNow = legs ? (knee > b.holdAngle + 5 && depth < b.holdDrop) : !pl.crouched;

        if (rc.squatPhase === 'up') {
          if (downNow) {
            rc.squatPhase = 'down';
            rc.squatMinAngle = knee ?? 110;
            rc.squatMaxDepth = depth;
            setCue('Boa! Suba agora.', 'good', 1300);
          } else if (legs && knee < b.holdAngle + 5 && knee > b.downAngle - 6) {
            setCue(`Desça mais: joelho em ${coachNum(knee)}°, o alvo é ${coachNum(b.downAngle)}°.`, 'warn');
          } else if (!legs && pl.nose.y > st.noseY + 0.12 * U) {
            setCue('Mostre as pernas na câmera.', 'warn', 2000);
          }
        } else if (rc.squatPhase === 'down') {
          rc.squatMinAngle = Math.min(rc.squatMinAngle, knee ?? rc.squatMinAngle);
          rc.squatMaxDepth = Math.max(rc.squatMaxDepth, depth);
          if (upNow) {
            const depthScore = legs ? clamp((172 - rc.squatMinAngle) / (172 - 95), 0, 1) : 0.6;
            const q = repQuality(72 + 26 * depthScore, [
              b.kneeValgus ? 14 : 0,
              Math.abs(b.tilt || 0) > 0.55 ? 10 : 0,
              legs ? 0 : 10
            ]);
            if (b.kneeValgus) setCue('Joelhos para fora.', 'bad', 1600);
            else if (Math.abs(b.tilt || 0) > 0.55) setCue('Peito erguido.', 'warn');
            completeRepetition(ex, st.cx, st.noseY - 40, 'AGACHAMENTO OK!', q);
            rc.squatPhase = 'up';
          }
        }
      } else if (ex.id === 'jump') {
        const rise = b.jumpRise || 0;
        const vy = b.hipVy || 0;
        const extended = b.kneeAngle == null || b.kneeAngle > b.holdAngle;
        if (rc.jumpPhase === 'ground') {
          if (rise > b.jumpRiseTh * 0.85 && vy > b.jumpVyTh * 1.5 && extended) {
            rc.jumpPhase = 'air'; rc.jumpPeak = rise; rc.jumpT0 = t;
          } else if (rise > b.jumpRiseTh * 0.45 && vy > b.jumpVyTh * 3 && !extended) {
            setCue(`Estenda as pernas: joelhos em ${coachNum(b.kneeAngle)}°, o alvo é acima de ${coachNum(b.holdAngle)}°.`, 'warn');
          }
        } else if (rc.jumpPhase === 'air') {
          rc.jumpPeak = Math.max(rc.jumpPeak, rise);
          if (rise < b.jumpRiseTh * 0.4 && (vy < -0.08 || t - rc.jumpT0 > 950)) {
            const q = repQuality(66 + 32 * clamp((rc.jumpPeak - b.jumpRiseTh * 0.8) / 0.18, 0, 1), [extended ? 0 : 8]);
            completeRepetition(ex, st.cx, st.noseY - 50, 'SALTO OK!', q);
            rc.jumpPhase = 'ground'; rc.jumpT0 = t;
            setCue('Aterrisse suave.', 'good', 1300);
          }
        }
      } else if (ex.id === 'jack') {
        const handHigh = (w, e) => w ? w.y < pl.nose.y - 0.12 * U : (e ? e.y < pl.shC.y - 0.1 * U : false);
        const handLow = (w, e) => w ? w.y > pl.shC.y - 0.05 * U : (e ? e.y > pl.shC.y : true);
        const armsUp = handHigh(pl.wL, pl.elL) && handHigh(pl.wR, pl.elR);
        const armsDown = handLow(pl.wL, pl.elL) && handLow(pl.wR, pl.elR);
        const fa = b.feetApart;
        const feetOpen = fa == null || fa > 1.15;
        const feetClosed = fa == null || fa < 1.05;
        if (rc.jackPhase === 'closed') {
          if (armsUp && feetOpen) {
            rc.jackPhase = 'open'; rc.jackT0 = t;
            setCue('Feche braços e pernas.', 'good', 1200);
          } else if (armsUp && !feetOpen) {
            setCue('Abra as pernas também.', 'warn');
          } else if (fa != null && feetOpen && !armsUp && pl.wL && pl.wR) {
            const low = pl.wL.y >= pl.wR.y ? 'esquerda' : 'direita';
            setCue(`Levante mais a mão ${low}: ela ficou abaixo da cabeça.`, 'warn');
          }
        } else if (rc.jackPhase === 'open') {
          if (armsDown && feetClosed && t - rc.jackT0 > 160) {
            const q = repQuality(80, [fa == null ? 8 : 0]);
            completeRepetition(ex, st.cx, st.noseY - 45, 'POLICHINELO OK!', q);
            rc.jackPhase = 'closed';
          }
        }
      } else if (ex.id === 'lunge' || ex.id === 'cardio_skater') {
        const side = rc.lungeSide;
        const lean = b.combinedLean != null ? b.combinedLean : (b.lateral || 0);
        // Entra quando o quadril chega à borda da zona verde; sai com histerese ao voltar ao centro
        const enterTh = clamp((b.laneTh || 0.22) * 1.8, 0.4, 0.58);
        const exitTh = enterTh * 0.6;
        if (rc.lungePhase === 'center') {
          if (side * lean > enterTh) {
            const kneeBend = side < 0 ? b.kneeL : b.kneeR;
            const bent = kneeBend == null || kneeBend < 152;
            const wide = b.feetApart == null || b.feetApart > 0.95;
            if (bent && wide) {
              rc.lungePhase = 'side'; rc.lungeT0 = t;
              setCue('Volte ao centro.', 'good', 1300);
            } else {
              setCue('Dobre o joelho de apoio.', 'warn');
            }
          } else if (-side * lean > enterTh) {
            setCue(`Vá mais para a ${coachSide(side)}: inclinação em ${coachPct(Math.abs(lean), enterTh)}% do alvo.`, 'warn');
          }
        } else if (rc.lungePhase === 'side') {
          if (side * lean < exitTh && t - rc.lungeT0 > 140) {
            const q = repQuality(80, [b.feetVisible ? 0 : 8, b.lateralVel && Math.abs(b.lateralVel) > 0.5 ? 0 : 6]);
            const fxX = st.cx + side * st.LW;
            completeRepetition(ex, fxX, st.shY - 40, ex.id === 'cardio_skater' ? 'SKATER OK!' : 'AFUNDO OK!', q);
            rc.lungePhase = 'center'; rc.lungeSide *= -1;
          }
        }
      } else if (ex.id === 'chest' || ex.id === 'libras_health') {
        if (rc.chestPhase === 'open') {
          if (b.handsTogether) {
            rc.chestPhase = 'hold'; rc.chestHoldMs = 0;
            setCue('Segure 1 segundo.', 'good', 1400);
          } else if (b.wristDist != null && b.wristDist < 0.9 * U && !b.handsNearChest) {
            setCue(`Junte as mãos no peito: estão a ${coachNum(b.wristDist / U * 100)}% de U.`, 'warn');
          }
        } else if (rc.chestPhase === 'hold') {
          if (b.handsTogether) {
            rc.chestHoldMs += fdt * 1000;
            if (rc.chestHoldMs >= 650) {
              const q = repQuality(86, [b.elbowsBent ? 0 : 6]);
              completeRepetition(ex, st.cx, st.shY - 36, ex.id === 'libras_health' ? 'SAÚDE/FORÇA OK!' : 'CONTRAÇÃO OK!', q);
              rc.chestPhase = 'release';
            }
          } else {
            rc.chestPhase = 'open';
            setCue('Mantenha as mãos unidas.', 'warn');
          }
        } else if (rc.chestPhase === 'release') {
          if (!b.handsTogether && (b.wristDist == null || b.wristDist > 0.85 * U)) rc.chestPhase = 'open';
        }
      }
    }

    function stepManualTracking(ex, pl, st, t, fdt) {
      const rc = game.repCycle;
      if (ex.id === 'reach' || ex.id === 'libras_greeting' || ex.id === 'cardio_jab') {
        const sk = ex.id === 'cardio_jab' ? 'jabSide' : 'reachSide';
        const target = getReachTarget(st, rc[sk], ex.id === 'cardio_jab');
        const pointerHit = manual.pointer && dist2(manual.pointer, target) < target.r * 1.6;
        const joyHit = JOY.x * rc[sk] > 0.55;
        if ((pointerHit || joyHit) && rc.reachPhase === 'ready') {
          rc.reachPhase = 'raised'; rc.reachT0 = t;
          completeRepetition(ex, target.x, target.y - 24, ex.id === 'cardio_jab' ? 'JAB OK!' : 'TOCOU!', 85);
          rc[sk] *= -1;
        } else if (rc.reachPhase === 'raised' && t - rc.reachT0 > 260) {
          rc.reachPhase = 'ready';
        }
      } else if (ex.id === 'squat') {
        if (pl.crouched && rc.squatPhase === 'up') { rc.squatPhase = 'down'; setCue('Boa! Suba agora.', 'good', 1200); }
        else if (!pl.crouched && rc.squatPhase === 'down') {
          rc.squatPhase = 'up';
          completeRepetition(ex, st.cx, st.noseY - 40, 'AGACHAMENTO OK!', 82);
        }
      } else if (ex.id === 'lunge' || ex.id === 'cardio_skater') {
        if (pl.lane === rc.lungeSide && rc.lungePhase === 'center') { rc.lungePhase = 'side'; rc.lungeT0 = t; }
        else if (pl.lane === 0 && rc.lungePhase === 'side' && t - rc.lungeT0 > 120) {
          rc.lungePhase = 'center'; rc.lungeSide *= -1;
          completeRepetition(ex, st.cx, st.shY - 40, ex.id === 'cardio_skater' ? 'SKATER OK!' : 'AFUNDO OK!', 82);
        }
      } else if (ex.id === 'chest' || ex.id === 'libras_health') {
        if (pl.shielding) {
          rc.chestHoldMs += fdt * 1000;
          if (rc.chestHoldMs >= 500) {
            rc.chestHoldMs = 0;
            completeRepetition(ex, st.cx, st.shY - 36, 'CONTRAÇÃO OK!', 85);
          }
        } else rc.chestHoldMs = 0;
      } else if (ex.id === 'jump') {
        if (pl.jumping && rc.jumpPhase === 'ground') {
          rc.jumpPhase = 'air';
          completeRepetition(ex, st.cx, st.noseY - 50, 'SALTO OK!', 85);
        } else if (!pl.jumping) rc.jumpPhase = 'ground';
      } else if (ex.id === 'jack') {
        if (pl.handsUp && rc.jackPhase === 'closed') { rc.jackPhase = 'open'; rc.jackT0 = t; }
        else if (!pl.handsUp && rc.jackPhase === 'open' && t - rc.jackT0 > 120) {
          rc.jackPhase = 'closed';
          completeRepetition(ex, st.cx, st.noseY - 45, 'POLICHINELO OK!', 84);
        }
      }
    }

    function stepExerciseTracking(ex, pl, st, t, fdt) {
      if (!pl) return;
      if (game.mode === 'manual') { stepManualTracking(ex, pl, st, t, fdt); return; }
      stepCameraTracking(ex, pl, st, t, fdt);
    }

    function update(t, fdt, pl, st) {
      game.activeTime += fdt;

      if (game.mode === 'camera') {
        if (!pl) {
          game.lostFor += fdt;
          game.formScore = Math.max(55, game.formScore - fdt * 3);
          if (game.lostFor > 2.2) { pauseGame('pose'); return; }
        } else {
          game.lostFor = 0;
          game.formScore = Math.min(100, game.formScore + fdt * 1.2);
        }
      }

      const ex = game.steps[game.stepIdx];
      if (!ex) return;

      if (game.stepState === 'demo') {
        const demoElapsed = t - game.stateStart;
        const currentDemoIndex = getDemoStepIndex(ex, demoElapsed);
        if (currentDemoIndex > game.demoVoiceIndex) {
          game.demoVoiceIndex = currentDemoIndex;
          announceDemoStep(ex, currentDemoIndex);
        }
        if (demoElapsed >= getDemoDurationMs(ex)) {
          game.stepState = 'active';
          game.demoVoiceIndex = -1;
          game.stateStart = t;
          updateCoachCard();
          addFx('SUA VEZ! COMECE', st.cx, st.shY - st.U, COL.ok, 26);
          setCue('Sua vez! Comece.', 'good', 2000);
          audio.sfx('cue');
        }
      } else if (game.stepState === 'active') {
        stepExerciseTracking(ex, pl, st, t, fdt);
      } else if (game.stepState === 'rest') {
        if (t - game.stateStart >= REST_DURATION_MS) {
          enterStep(game.stepIdx + 1, t);
        }
      }
    }

    /* ============================================================
       CONTROLE DE FLUXO DO APLICATIVO
       ============================================================ */
    function applyDifficulty() {
      const cfg = DIFFICULTIES[$('difficultySelect').value];
      game.difficulty = $('difficultySelect').value;
      game.bpm = cfg.bpm;
      syncLevelUI();
    }

    function applySensitivity() {
      game.sensKey = $('sensitivitySelect').value;
      if (game.cameraReady && poseDetector) {
        ensureDetector().catch(() => {});
      }
    }

    /* ---------- Faixas baseadas em arquivo (upload local ou pasta /musics) ---------- */
    function activeFileAudio() {
      if (game.trackKey === 'custom') return customEl;
      if (game.trackKey.indexOf('file:') === 0) return musicEl;
      return null;
    }

    function resetWorkout() {
      applyDifficulty();
      applySensitivity();
      game.programKey = $('programSelect').value;
      game.trackKey = $('trackSelect').value;
      Object.assign(game, {
        jumpUntil: 0, shieldUntil: 0, smashUntil: 0, wasCrouched: false,
        prevNoseY: null, prevPoseTs: 0, prevHipY: null, prevHipT: 0, prevLateral: null, prevLateralT: 0,
        lostFor: 0, foundFor: 0, flash: 0, shake: 0, tunnelGlow: 0, visualBeatPulse: 0, crouchSince: 0,
        particles: [], fx: [], samples: [], calib: null, neutral: null, repQualities: [], stepQualities: [],
        cue: null, lastCueAt: 0
      });
      resetAutoCalib();
      if (game.poseSmoother) game.poseSmoother.reset();
      const cueEl = $('liveCue');
      if (cueEl) cueEl.classList.add('hidden');
      buildWorkoutSteps();
      updateHud(true);
    }

    function setHeaderButtons() {
      syncCameraUi();
      const p = game.phase;
      const inSession = ['testing', 'countdown', 'playing', 'paused'].includes(p);
      $('stopGameBtn').classList.toggle('hidden', !inSession);
      $('pauseBtn').classList.toggle('hidden', !['playing', 'paused'].includes(p));
      $('skipStepBtn').classList.toggle('hidden', !['playing', 'paused'].includes(p));
      const hudOn = ['countdown', 'playing', 'paused', 'ended'].includes(p);
      $('liveHud').classList.toggle('hidden', !hudOn);
      $('liveHud').classList.toggle('flex', hudOn);
      $('songProgressContainer').classList.toggle('hidden', !['playing', 'paused'].includes(p));
      $('workoutCoachCard').classList.toggle('hidden', !['playing', 'paused'].includes(p));
    }

    function hideAllOverlays() {
      ['startOverlay', 'resultOverlay', 'cameraTestBar', 'pauseOverlay', 'workoutCoachCard', 'kcalSummaryOverlay'].forEach(i => $(i).classList.add('hidden'));
    }

    async function startTest() {
      if (camBusy) return;
      camBusy = true;
      try {
        applySensitivity();
        game.mode = 'camera';
        await startCamera();
        game.calib = null; resetAutoCalib(); game.phase = 'testing';
        hideAllOverlays(); $('cameraTestBar').classList.remove('hidden');
        setHeaderButtons();
      } catch (e) { showCameraError(friendlyError(e)); }
      finally { camBusy = false; }
    }

    async function startGame(mode) {
      if (starting || camBusy) return;
      if ($('programSelect').value === 'custom' && !customSelection.length) {
        toast('Escolha pelo menos um exercício no treino Personalizado.');
        $('customHint').classList.remove('hidden');
        return;
      }
      starting = true;
      try {
        audio.ensure();
        applySensitivity();
        game.mode = mode;
        if (mode === 'camera') await startCamera();
        else if (game.cameraReady) stopCamera();
        if ($('trackSelect').value === 'custom' && !customEl) {
          $('trackSelect').value = 'cyber';
          toast('Nenhum áudio local selecionado — usando trilha "Ritmo Ativo".');
        }
        resetWorkout();
        hideAllOverlays();
        game.phase = 'countdown'; game.cdStart = now();
        setHeaderButtons();
      } catch (e) { showCameraError(friendlyError(e)); }
      finally { starting = false; }
    }

    function beginPlay(t) {
      game.phase = 'playing';
      const fileAudio = activeFileAudio();
      if (fileAudio) {
        fileAudio.currentTime = 0;
        fileAudio.loop = true;
        fileAudio.play().catch(() => toast('Não foi possível tocar a música selecionada.'));
        game.perfT0 = t;
      } else if (audio.ensure()) {
        game.perfT0 = t + audio.startSynth(game.trackKey, game.bpm);
      } else game.perfT0 = t;
      enterStep(0, t);
      setHeaderButtons();
    }

    function pauseGame(reason) {
      if (game.phase !== 'playing') return;
      if (game.stepState === 'demo') {
        agent.stop();
        game.demoVoiceIndex = -1;
      }
      game.phase = 'paused'; game.pauseReason = reason; game.pausedAt = now(); game.foundFor = 0;
      const fileAudio = activeFileAudio();
      if (fileAudio) fileAudio.pause(); else audio.suspend();
      $('pauseMsg').textContent = reason === 'pose'
        ? 'Aluno fora do enquadramento — volte à frente da câmera para retomar automaticamente.'
        : 'Sessão de treino pausada.';
      $('pauseOverlay').classList.remove('hidden');
      $('pauseOverlay').classList.add('flex');
    }

    function resumeGame() {
      if (game.phase !== 'paused') return;
      const delta = now() - game.pausedAt;
      game.perfT0 += delta;
      game.stateStart += delta;
      game.phase = 'playing'; game.lostFor = 0;
      const fileAudio = activeFileAudio();
      if (fileAudio) fileAudio.play().catch(() => {}); else audio.resume();
      $('pauseOverlay').classList.add('hidden');
      $('pauseOverlay').classList.remove('flex');
    }

    function skipCurrentStep() {
      if (game.phase !== 'playing' && game.phase !== 'paused') return;
      if (game.phase === 'paused') resumeGame();
      if (game.stepIdx + 1 < game.steps.length) {
        enterStep(game.stepIdx + 1, now());
        toast('Avançou para o próximo exercício.');
      } else {
        endGame('SESSÃO FINALIZADA');
      }
    }

    function playerWorkoutsKey(playerId) {
      return `fitcoach:workouts:${playerId}`;
    }

    function renderResultLeaderboard() {
      const listEl = $('resLeaderboardList');
      listEl.innerHTML = '';
      const ranked = playersList.map(p => {
        let stats = { sessions: 0, totalKcal: 0 };
        try {
          const raw = localStorage.getItem(playerWorkoutsKey(p.id));
          if (raw) stats = JSON.parse(raw);
        } catch (e) {}
        return { ...p, ...stats };
      }).sort((a, b) => b.totalKcal - a.totalKcal);

      ranked.slice(0, 4).forEach((p, idx) => {
        const isCurrent = activePlayer && p.id === activePlayer.id;
        const row = document.createElement('div');
        row.className = `flex items-center justify-between px-2 py-1 rounded-lg ${isCurrent ? 'bg-emerald-500/20 border border-emerald-500/40 text-white' : 'bg-black/30 text-gray-300'}`;
        row.innerHTML = `
          <span class="truncate"><strong class="font-mono text-emerald-300 mr-1">#${idx + 1}</strong> ${avatarHtml(p.avatar)} ${p.gamerTag} (${p.sessions || 0} treinos)</span>
          <span class="font-mono font-bold text-xs text-amber-300">${(p.totalKcal || 0).toFixed(1)} kcal</span>
        `;
        listEl.appendChild(row);
      });
    }

    function formatDuration(sec) {
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    function saveSessionStats() {
      const key = playerWorkoutsKey(activePlayer ? activePlayer.id : 'GUEST');
      try {
        const prev = JSON.parse(localStorage.getItem(key) || '{"sessions":0,"totalKcal":0}');
        localStorage.setItem(key, JSON.stringify({
          sessions: (prev.sessions || 0) + 1,
          totalKcal: (prev.totalKcal || 0) + game.calories
        }));
      } catch (e) {}
    }

    function showCalorieSummary(s) {
      $('kcalSumSubtitle').textContent = s.subtitle;
      $('kcalSumValue').textContent = `${s.kcal.toFixed(1)} kcal`;
      $('kcalSumReps').textContent = `${s.reps} / ${s.goal}`;
      $('kcalSumSteps').textContent = `${s.step} / ${s.steps}`;
      $('kcalSumTime').textContent = formatDuration(s.time);
      const el = $('kcalSummaryOverlay');
      el.classList.remove('hidden'); el.classList.add('flex');
    }
    function hideCalorieSummary() {
      const el = $('kcalSummaryOverlay');
      el.classList.add('hidden'); el.classList.remove('flex');
    }

    /* Encerrar: fecha o treino ativo, guarda o progresso, volta ao menu e mostra as calorias */
    function quitWorkout() {
      const wasActive = game.phase === 'playing' || game.phase === 'paused';
      let summary = null;
      if (wasActive && game.totalRepsDone > 0) {
        summary = {
          subtitle: 'Treino encerrado',
          kcal: game.calories, reps: game.totalRepsDone, goal: game.totalRepsGoal,
          step: Math.min(game.stepIdx + 1, game.steps.length), steps: game.steps.length,
          time: game.activeTime
        };
        saveSessionStats();
      }
      stopAll();
      hideCalorieSummary();
      if (summary) showCalorieSummary(summary);
      else if (wasActive) toast('Treino encerrado. Nenhuma repetição foi concluída.');
    }

    function endGame(reason) {
      if (game.phase !== 'playing' && game.phase !== 'paused') return;
      game.phase = 'ended';
      if (customEl) customEl.pause();
      if (musicEl) musicEl.pause();
      audio.stop();

      saveSessionStats();

      if (activePlayer) {
        $('resPlayerAvatar').innerHTML = avatarHtml(activePlayer.avatar);
        $('resPlayerTag').textContent = activePlayer.gamerTag;
        $('resPlayerMeta').textContent = `${activePlayer.fullName} • ${activePlayer.city}`;
        $('resPlayerId').textContent = `#${activePlayer.id}`;
      }

      $('resultSubtitle').textContent = reason;
      $('resultTitle').textContent = game.totalRepsDone >= game.totalRepsGoal ? 'Treino 100% concluído' : 'Sessão concluída';
      $('resReps').textContent = `${game.totalRepsDone} / ${game.totalRepsGoal}`;
      $('resKcal').textContent = `${game.calories.toFixed(1)} kcal`;
      $('resForm').textContent = `${Math.round(game.formScore)}%`;
      $('resTime').textContent = formatDuration(game.activeTime);
      const quals = game.repQualities || [];
      const avgQ = quals.length ? Math.round(quals.reduce((a, b) => a + b, 0) / quals.length) : null;
      const bestQ = quals.length ? Math.max(...quals) : null;
      const qMsg = avgQ == null ? '' : ` • qualidade média ${avgQ}% (melhor ${bestQ}%)`;
      const tip = avgQ == null ? '' : avgQ >= 85 ? ' Forma excelente — mantenha o ritmo!' : avgQ >= 70 ? ' Bom trabalho! Capriche na amplitude para subir a nota.' : ' Foque na técnica: menos repetições e mais controle.';
      $('resExtra').textContent = `${game.steps.length} exercícios praticados • ${game.totalRepsDone} repetições executadas com sucesso${qMsg}.${tip}`;

      renderResultLeaderboard();
      hideAllOverlays();
      $('resultOverlay').classList.remove('hidden');
      setHeaderButtons();
    }

    function stopAll() {
      game.phase = 'idle';
      audio.stop();
      agent.stop();
      if (customEl) customEl.pause();
      if (musicEl) musicEl.pause();
      stopCamera();
      Object.assign(game, { steps: [], particles: [], fx: [], calib: null, samples: [], pose: null, smoothPose: null, neutral: null, poseSmoother: null, cue: null, librasPracticeActive: false });
      const cueEl = $('liveCue');
      if (cueEl) cueEl.classList.add('hidden');
      hideAllOverlays();
      hideCalorieSummary();
      $('pauseOverlay').classList.remove('flex');
      $('startOverlay').classList.remove('hidden');
      setHeaderButtons();
    }

    /* ============================================================
       RENDERIZAÇÃO: CENÁRIO, INTÉRPRETE LIBRAS, DEMONSTRAÇÃO & GUIAS
       ============================================================ */
    function drawBackground() {
      const { w, h } = V;
      const hideRealCam = game.skin !== 'none' && game.skinHideBg;
      if (game.cameraReady && videoEl.readyState >= 2 && videoEl.videoWidth && !hideRealCam) {
        ctx.save();
        ctx.translate(V.ox + V.vw * V.sc, V.oy);
        ctx.scale(-V.sc, V.sc);
        ctx.drawImage(videoEl, 0, 0);
        ctx.restore();
        ctx.fillStyle = game.skin !== 'none' ? 'rgba(6,10,16,.72)' : 'rgba(6,10,16,.34)';
        ctx.fillRect(0, 0, w, h);
      } else {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, '#05080F');
        bgGrad.addColorStop(0.55, '#09111E');
        bgGrad.addColorStop(1, '#08181A');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);
      }
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.max(w, h) * .75);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.52)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }

    function drawStudioFloor(st, e) {
      const { cx, LW } = st, h = V.h;
      const pulse = 0.5 + 0.5 * Math.sin(e * 3) + game.tunnelGlow * 0.4;
      ctx.save();
      const matTop = clamp(st.shY + 1.35 * st.U, h * 0.58, h * 0.78);
      const grad = ctx.createLinearGradient(0, matTop, 0, h);
      grad.addColorStop(0, 'rgba(16, 185, 129, 0.04)');
      grad.addColorStop(1, `rgba(16, 185, 129, ${0.14 + 0.08 * pulse})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx - 1.5 * LW, matTop);
      ctx.lineTo(cx + 1.5 * LW, matTop);
      ctx.lineTo(cx + 2.4 * LW, h);
      ctx.lineTo(cx - 2.4 * LW, h);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(52, 211, 153, ${0.28 + 0.15 * pulse})`;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.beginPath();
      ctx.moveTo(cx, st.noseY - st.U);
      ctx.lineTo(cx, h);
      ctx.stroke();
      ctx.restore();
    }

    function line(a, b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }

    /* ---------- Janela Dedicada do Intérprete Virtual de Libras (Acessibilidade) ---------- */
    function drawLibrasInterpreterBox(ex, t) {
      if (!game.librasEnabled) return;
      const boxW = Math.min(230, V.w * 0.32);
      const boxH = Math.min(250, V.h * 0.38);
      const bx = 18;
      const by = V.h - boxH - 36;

      // Pulso visual sincronizado com o BPM para substituir pistas puramente sonoras
      const beatHz = (game.bpm || 118) / 60;
      const beatWave = 0.5 + 0.5 * Math.sin(t / 1000 * Math.PI * 2 * beatHz);

      ctx.save();
      ctx.fillStyle = 'rgba(8, 17, 32, 0.92)';
      ctx.strokeStyle = '#8da2ee';
      ctx.lineWidth = 2 + beatWave * 1.5;
      ctx.shadowColor = '#8da2ee';
      ctx.shadowBlur = 12 + beatWave * 10;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 16);
      ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;

      // Cabeçalho da janela de Libras
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.beginPath();
      ctx.roundRect(bx + 6, by + 6, boxW - 12, 22, 8);
      ctx.fill();

      ctx.font = '700 9.5px Bricolage Grotesque, sans-serif';
      ctx.fillStyle = '#aebbf6';
      ctx.textAlign = 'center';
      ctx.fillText('INTÉRPRETE DE LIBRAS', bx + boxW / 2, by + 20);

      // Indicador visual de ritmo (metrônomo visual)
      ctx.fillStyle = beatWave > 0.7 ? '#6cc4ab' : '#8da2ee';
      ctx.beginPath();
      ctx.arc(bx + 18, by + 17, 4 + beatWave * 2, 0, Math.PI * 2);
      ctx.fill();

      // Avatar do Intérprete sinalizando
      const cx = bx + boxW / 2;
      const headY = by + boxH * 0.33;
      const shY = by + boxH * 0.50;
      const waistY = by + boxH * 0.78;
      const phase = (t / 1100) % 1;
      const wave = Math.sin(phase * Math.PI * 2);
      const pulse01 = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);

      // Tronco azul-marinho característico de intérprete de Libras
      ctx.fillStyle = '#0f2942';
      ctx.strokeStyle = '#8da2ee';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(cx - 28, shY, 56, waistY - shY, 12);
      ctx.fill(); ctx.stroke();

      // Cabeça e expressão facial
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(cx, headY, 16, 0, Math.PI * 2);
      ctx.fill();
      // Sorriso e olhos expressivos
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx - 5, headY - 2, 2, 0, Math.PI * 2);
      ctx.arc(cx + 5, headY - 2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, headY + 3, 5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      // Posição das mãos sinalizando conforme o exercício atual
      let handL = { x: cx - 24, y: shY + 24 };
      let handR = { x: cx + 24, y: shY + 24 };
      const signType = ex ? ex.librasSignType : 'greeting';

      if (signType === 'greeting') {
        handR = { x: cx + 28 + wave * 10, y: headY - 6 };
        handL = { x: cx - 26, y: shY + 22 };
      } else if (signType === 'health' || signType === 'chest') {
        handL = { x: cx - 8 - pulse01 * 14, y: shY + 14 };
        handR = { x: cx + 8 + pulse01 * 14, y: shY + 14 };
      } else if (signType === 'jack') {
        handL = { x: cx - 22 - pulse01 * 14, y: shY + 20 - pulse01 * 48 };
        handR = { x: cx + 22 + pulse01 * 14, y: shY + 20 - pulse01 * 48 };
      } else if (signType === 'jab') {
        handL = { x: cx - 18, y: shY + 8 + Math.max(0, wave) * 14 };
        handR = { x: cx + 18, y: shY + 8 + Math.max(0, -wave) * 14 };
      } else if (signType === 'squat') {
        handL = { x: cx - 20, y: shY + 10 + pulse01 * 22 };
        handR = { x: cx + 20, y: shY + 10 + pulse01 * 22 };
      } else if (signType === 'jump') {
        handL = { x: cx - 24, y: shY + 18 - pulse01 * 34 };
        handR = { x: cx + 24, y: shY + 18 - pulse01 * 34 };
      } else {
        handL = { x: cx - 24 - Math.max(0, wave) * 12, y: shY + 16 - Math.max(0, wave) * 32 };
        handR = { x: cx + 24 + Math.max(0, -wave) * 12, y: shY + 16 - Math.max(0, -wave) * 32 };
      }

      // Braços do intérprete (com cotovelos articulados)
      const shL = { x: cx - 24, y: shY + 6 }, shR = { x: cx + 24, y: shY + 6 };
      const bend = signType === 'greeting' ? -8 : 7;
      const elbL = { x: (shL.x + handL.x) / 2 + bend, y: (shL.y + handL.y) / 2 + 8 };
      const elbR = { x: (shR.x + handR.x) / 2 - bend, y: (shR.y + handR.y) / 2 + 8 };
      ctx.strokeStyle = '#8da2ee';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      line(shL, elbL); line(elbL, handL);
      line(shR, elbR); line(elbR, handR);
      ctx.fillStyle = '#aebbf6';
      for (const j of [elbL, elbR]) { ctx.beginPath(); ctx.arc(j.x, j.y, 3, 0, Math.PI * 2); ctx.fill(); }

      // Mãos sinalizadoras em destaque + dedos (configuração de mão)
      for (const [h, s] of [[handL, -1], [handR, 1]]) {
        ctx.fillStyle = '#fde68a';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 7.5, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 2;
        const open = signType === 'health' || signType === 'chest' || signType === 'greeting' || signType === 'jack';
        if (open) {
          for (let f = 0; f < 3; f++) {
            const a = -0.9 + f * 0.55;
            line({ x: h.x + Math.cos(a) * 6, y: h.y + Math.sin(a) * 6 },
              { x: h.x + Math.cos(a) * 13, y: h.y + Math.sin(a) * 13 });
          }
        } else {
          ctx.beginPath(); ctx.arc(h.x, h.y + 2, 4, 0.2, Math.PI - 0.2); ctx.stroke();
        }
        // Polegar
        line({ x: h.x - s * 4, y: h.y + 3 }, { x: h.x - s * 9, y: h.y - 4 });
      }

      // Fase atual do sinal (prática em etapas)
      const signPhases = signType === 'greeting' ? ['MÃO À ALTURA DO ROSTO', 'ACENO CURTO', 'SORRIA + RETORNE']
        : signType === 'health' || signType === 'chest' ? ['MÃOS ABERTAS', 'UNIR NO PEITO', 'SUSTENTAR 1s']
        : signType === 'squat' ? ['EM PÉ', 'DESCER', 'SUBIR']
        : signType === 'jump' ? ['BASE', 'IMPULSO', 'ATERRISSA']
        : signType === 'jack' ? ['FECHADO', 'ABRIR', 'FECHAR']
        : signType === 'jab' ? ['GUARDA', 'GOLPE', 'RETORNO']
        : ['PREPARE', 'EXECUTE', 'RETORNE'];
      const phaseIdx = Math.min(2, Math.floor(phase * 3));
      ctx.font = '700 8.5px Figtree, sans-serif';
      ctx.fillStyle = '#aebbf6';
      ctx.fillText(signPhases[phaseIdx], bx + boxW / 2, by + boxH - 24);

      // Legenda da Glosa na base da janela
      ctx.font = '700 9.5px Figtree, sans-serif';
      ctx.fillStyle = '#e0f2fe';
      ctx.textAlign = 'center';
      const shortGloss = ex ? ex.librasGloss.split('=')[0].trim() : '[SINAL-ATIVO]';
      ctx.fillText(shortGloss.slice(0, 30), bx + boxW / 2, by + boxH - 10);
      ctx.restore();
    }

    /* ---------- Boneco Instrutor Virtual (Demonstração Animada) ---------- */
    function drawInstructorDemo(ex, t) {
      const boxW = Math.min(240, V.w * 0.33);
      const boxH = Math.min(260, V.h * 0.39);
      const bx = V.w - boxW - 18;
      const by = V.h - boxH - 36;

      ctx.save();
      ctx.fillStyle = 'rgba(10, 14, 24, 0.93)';
      ctx.strokeStyle = ex.color;
      ctx.lineWidth = 2;
      ctx.shadowColor = ex.color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 16);
      ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.font = '700 9.5px Bricolage Grotesque, sans-serif';
      ctx.fillStyle = ex.color;
      ctx.textAlign = 'center';
      ctx.fillText(ex.demoType === 'reach' ? 'ALCANCE ALTERNADO' : 'DEMONSTRAÇÃO DO MOVIMENTO', bx + boxW / 2, by + 18);
      if (ex.demoType === 'reach') {
        ctx.font = '600 8.5px Figtree, sans-serif';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText('ELEVE UMA MÃO POR VEZ', bx + boxW / 2, by + 33);
      }

      const phase = (t / 1300) % 1;
      const wave = Math.sin(phase * Math.PI * 2);
      const pulse01 = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);

      let cx = bx + boxW / 2;
      let headY = by + boxH * 0.29;
      let shY = by + boxH * 0.44;
      let hipY = by + boxH * 0.67;
      let footY = by + boxH * 0.87;
      let spreadX = 22;
      let handL = { x: cx - 32, y: hipY - 4 };
      let handR = { x: cx + 32, y: hipY - 4 };
      let reachLeft = 0;
      let reachRight = 0;
      let reachActiveSide = 0;

      if (ex.demoType === 'reach') {
        // Alterna o braço esquerdo e o direito com subida/descida suave.
        // Cada lado tem cerca de 1,9 s para completar seu movimento.
        const reachWave = Math.sin((t / 1900) * Math.PI);
        reachLeft = Math.max(0, reachWave);
        reachRight = Math.max(0, -reachWave);
        reachActiveSide = reachWave >= 0 ? -1 : 1;
        const raisedY = headY - boxH * 0.055;
        handL = {
          x: cx - boxW * 0.145 - reachLeft * boxW * 0.025,
          y: lerp(hipY + 4, raisedY, reachLeft)
        };
        handR = {
          x: cx + boxW * 0.145 + reachRight * boxW * 0.025,
          y: lerp(hipY + 4, raisedY, reachRight)
        };
      } else if (ex.demoType === 'jab') {
        const leftJab = Math.max(0, Math.sin(phase * Math.PI * 2));
        const rightJab = Math.max(0, -Math.sin(phase * Math.PI * 2));
        handL = { x: cx - 22 - leftJab * 24, y: shY + 6 - leftJab * 8 };
        handR = { x: cx + 22 + rightJab * 24, y: shY + 6 - rightJab * 8 };
      } else if (ex.demoType === 'squat') {
        const drop = pulse01 * 30;
        headY += drop;
        shY += drop;
        hipY += drop * 0.9;
        spreadX = 22 + pulse01 * 12;
        handL = { x: cx - 20, y: shY + 6 - pulse01 * 12 };
        handR = { x: cx + 20, y: shY + 6 - pulse01 * 12 };
      } else if (ex.demoType === 'lunge') {
        const shift = wave * 30;
        cx += shift;
        headY += Math.abs(wave) * 9;
        shY += Math.abs(wave) * 9;
        handL = { x: cx - 26, y: shY + 12 };
        handR = { x: cx + 26, y: shY + 12 };
      } else if (ex.demoType === 'chest') {
        const close = pulse01;
        handL = { x: cx - 32 * (1 - close * 0.82), y: shY + 10 };
        handR = { x: cx + 32 * (1 - close * 0.82), y: shY + 10 };
      } else if (ex.demoType === 'jump') {
        const jump = Math.max(0, Math.sin(phase * Math.PI * 2)) * 28;
        headY -= jump;
        shY -= jump;
        hipY -= jump;
        footY -= jump * 0.85;
        handL = { x: cx - 30 - jump * 0.35, y: shY + 10 - jump };
        handR = { x: cx + 30 + jump * 0.35, y: shY + 10 - jump };
      } else if (ex.demoType === 'jack') {
        const up = pulse01;
        spreadX = 18 + up * 16;
        handL = { x: cx - 30 - up * 10, y: hipY - up * 86 };
        handR = { x: cx + 30 + up * 10, y: hipY - up * 86 };
      }

      // Corpo articulado: quadris, joelhos, tornozelos e cotovelos.
      ctx.lineCap = 'round';
      const hipL = { x: cx - 12, y: hipY }, hipR = { x: cx + 12, y: hipY };
      const kneeY = (hipY + footY) / 2;
      const kneeL = { x: cx - spreadX * 0.6, y: kneeY }, kneeR = { x: cx + spreadX * 0.6, y: kneeY };
      const ankL = { x: cx - spreadX, y: footY }, ankR = { x: cx + spreadX, y: footY };
      const shL = { x: cx - 20, y: shY }, shR = { x: cx + 20, y: shY };
      let elbL = { x: (shL.x + handL.x) / 2 - 4, y: (shL.y + handL.y) / 2 + 6 };
      let elbR = { x: (shR.x + handR.x) / 2 + 4, y: (shR.y + handR.y) / 2 + 6 };

      if (ex.demoType === 'reach') {
        // Cotovelos articulados: braço ativo sobe acima da cabeça;
        // o outro permanece relaxado ao lado do tronco.
        elbL = {
          x: lerp(cx - boxW * 0.13, cx - boxW * 0.16, reachLeft),
          y: lerp(shY + boxH * 0.095, shY - boxH * 0.075, reachLeft)
        };
        elbR = {
          x: lerp(cx + boxW * 0.13, cx + boxW * 0.16, reachRight),
          y: lerp(shY + boxH * 0.095, shY - boxH * 0.075, reachRight)
        };
      }

      // Pernas e pés.
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 5;
      line(hipL, kneeL); line(kneeL, ankL);
      line(hipR, kneeR); line(kneeR, ankR);
      ctx.lineWidth = 3.5;
      line(ankL, { x: ankL.x - 8, y: ankL.y + 3 });
      line(ankR, { x: ankR.x + 8, y: ankR.y + 3 });

      // Tronco, ombros e quadril.
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 6.5;
      line({ x: cx, y: shY }, { x: cx, y: hipY });
      line({ x: cx - 20, y: shY }, { x: cx + 20, y: shY });
      line(hipL, hipR);

      // Braços: no alcance, o lado ativo ganha cor e brilho para deixar
      // claro que o movimento é alternado, sem levantar os dois braços juntos.
      if (ex.demoType === 'reach') {
        const drawReachArm = (side, shoulder, elbow, hand, amount) => {
          ctx.save();
          const active = amount > 0.08;
          ctx.strokeStyle = active ? ex.color : '#64748b';
          ctx.lineWidth = active ? 5.6 : 4.4;
          ctx.shadowColor = active ? ex.color : 'transparent';
          ctx.shadowBlur = active ? 10 * amount : 0;
          line(shoulder, elbow); line(elbow, hand);
          ctx.restore();
        };
        drawReachArm(-1, shL, elbL, handL, reachLeft);
        drawReachArm(1, shR, elbR, handR, reachRight);
      } else {
        ctx.strokeStyle = ex.color;
        ctx.lineWidth = 4.5;
        line(shL, elbL); line(elbL, handL);
        line(shR, elbR); line(elbR, handR);
      }

      // Articulações destacadas.
      ctx.fillStyle = '#fff';
      for (const j of [elbL, elbR, kneeL, kneeR, hipL, hipR, shL, shR]) {
        ctx.beginPath(); ctx.arc(j.x, j.y, 2.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(handL.x, handL.y, 4.8, 0, Math.PI * 2);
      ctx.arc(handR.x, handR.y, 4.8, 0, Math.PI * 2);
      ctx.fill();
      if (ex.demoType === 'reach') {
        const activeHand = reachActiveSide < 0 ? handL : handR;
        const intensity = Math.max(reachLeft, reachRight);
        ctx.save();
        ctx.globalAlpha = 0.35 + intensity * 0.65;
        ctx.strokeStyle = ex.color;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = ex.color;
        ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(activeHand.x, activeHand.y, 8 + intensity * 3, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      // Cabeça e rosto.
      ctx.fillStyle = ex.color;
      ctx.beginPath();
      ctx.arc(cx, headY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx - 4, headY - 2, 1.6, 0, Math.PI * 2);
      ctx.arc(cx + 4, headY - 2, 1.6, 0, Math.PI * 2);
      ctx.fill();

      // Legenda da etapa atual do movimento.
      const stepList = ex.steps || [];
      const stepIdx = game.stepState === 'demo'
        ? getDemoStepIndex(ex, t - game.stateStart)
        : clamp(Math.floor(phase * Math.max(1, stepList.length)), 0, Math.max(0, stepList.length - 1));
      const caption = stepList.length ? `${stepIdx + 1}. ${stepList[stepIdx]}` : (game.stepState === 'demo' ? 'Observe o movimento...' : 'Execute junto!');
      ctx.font = '600 9.5px Figtree, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.textAlign = 'center';
      ctx.fillText(caption.length > 38 ? caption.slice(0, 36) + '…' : caption, bx + boxW / 2, by + boxH - 10);
      ctx.restore();
    }

    /* ---------- Guias Visuais de Execução no Espaço do Aluno ---------- */
    function drawExerciseGuides(ex, pl, st, t) {
      const cfg = sens();
      const { cx, noseY, U, LW } = st;
      const rc = game.repCycle;
      // Linhas de referência partem da cabeça em pé (neutra), não da cabeça ao vivo
      const refNose = game.neutral && game.neutral.noseY != null ? game.neutral.noseY : noseY;

      ctx.save();
      if (ex.id === 'reach') {
        // Mostra os dois alvos acima dos ombros. O alvo da vez pulsa e brilha;
        // o outro fica visível, porém discreto, para antecipar a alternância.
        for (const side of [-1, 1]) {
          const target = getReachTarget(st, side, false);
          const active = side === rc.reachSide;
          const pulse = active ? 1 + 0.12 * Math.sin(t / 150) : 0.94;
          const shoulder = { x: st.cx + side * 0.5 * st.U, y: st.shY + 2 };
          ctx.save();
          ctx.globalAlpha = active ? 1 : 0.48;
          ctx.setLineDash(active ? [5, 4] : [3, 6]);
          ctx.strokeStyle = active ? ex.color : '#94a3b8';
          ctx.lineWidth = active ? 2.4 : 1.6;
          line(shoulder, { x: target.x, y: target.y + target.r * 0.45 });
          ctx.setLineDash([]);
          ctx.shadowColor = active ? ex.color : 'transparent';
          ctx.shadowBlur = active ? 22 : 0;
          ctx.fillStyle = active ? `${ex.color}55` : 'rgba(148,163,184,.14)';
          ctx.strokeStyle = active ? '#ffffff' : 'rgba(203,213,225,.8)';
          ctx.lineWidth = active ? 3.2 : 2;
          ctx.beginPath();
          ctx.arc(target.x, target.y, target.r * pulse, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.font = '700 9px Bricolage Grotesque, sans-serif';
          ctx.fillStyle = '#fff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(side < 0 ? 'ESQ.' : 'DIR.', target.x, target.y);
          ctx.restore();
        }
      } else if (ex.id === 'cardio_jab' || ex.id === 'libras_greeting') {
        const isJab = ex.id === 'cardio_jab';
        const side = isJab ? rc.jabSide : rc.reachSide;
        const target = getReachTarget(st, side, isJab);
        const pulse = 1 + 0.1 * Math.sin(t / 140);
        ctx.shadowColor = ex.color;
        ctx.shadowBlur = 22;
        ctx.fillStyle = `${ex.color}44`;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(target.x, target.y, target.r * pulse, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.font = '700 11px Bricolage Grotesque, sans-serif';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(side < 0 ? 'MÃO ESQ.' : 'MÃO DIR.', target.x, target.y);
      } else if (ex.id === 'squat') {
        const sb = pl && pl.body;
        const need = sb && sb.downDrop && sb.legLen ? sb.downDrop * sb.legLen : 0.2 * U;
        const targetY = refNose + clamp(need, 0.14 * U, 0.5 * U);
        const down = rc.squatPhase === 'down';
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = down ? COL.ok : COL.bad;
        ctx.lineWidth = 3.5;
        line({ x: cx - 1.8 * LW, y: targetY }, { x: cx + 1.8 * LW, y: targetY });
        ctx.setLineDash([]);
        ctx.font = '700 13px Bricolage Grotesque, sans-serif';
        ctx.fillStyle = down ? COL.ok : '#fda4af';
        ctx.textAlign = 'center';
        ctx.fillText(down ? '▲ AGORA SUBA PARA CONTAR! ▲' : '▼ AGACHE ATÉ A LINHA ▼', cx, targetY - 12);
        if (pl && pl.body && pl.body.kneeAngle != null) {
          ctx.font = '700 12px Figtree, sans-serif';
          ctx.fillStyle = down ? COL.ok : COL.warn;
          ctx.fillText(`Joelho: ${Math.round(pl.body.kneeAngle)}° (alvo ≤ ${Math.round((pl.body.downAngle || 132) - 6)}°)`, cx, targetY + 18);
        }
      } else if (ex.id === 'lunge' || ex.id === 'cardio_skater') {
        const laneX = cx + rc.lungeSide * LW;
        const boxW = LW * 0.9;
        const boxH = 2.4 * U;
        const topY = refNose - 0.5 * U;
        ctx.strokeStyle = COL.ok;
        ctx.fillStyle = 'rgba(52, 211, 153, 0.16)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 6]);
        ctx.fillRect(laneX - boxW / 2, topY, boxW, boxH);
        ctx.strokeRect(laneX - boxW / 2, topY, boxW, boxH);
        ctx.setLineDash([]);
        ctx.font = '700 13px Bricolage Grotesque, sans-serif';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText(rc.lungeSide < 0 ? '◀ MOVA PARA CÁ' : 'MOVA PARA CÁ ▶', laneX, topY - 12);
      } else if (ex.id === 'chest' || ex.id === 'libras_health') {
        const chestY = st.shY + 0.15 * U;
        const r = clamp(0.45 * U, 28, 65);
        const progress = clamp(rc.chestHoldMs / 650, 0, 1);
        ctx.strokeStyle = COL.shield;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(cx, chestY, r, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();

        if (progress > 0) {
          ctx.strokeStyle = COL.ok;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(cx, chestY, r + 6, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
          ctx.stroke();
        }
        ctx.font = '700 12px Bricolage Grotesque, sans-serif';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText(ex.id === 'libras_health' ? 'SINAL SAÚDE: MÃOS NO PEITO' : 'JUNTE AS MÃOS NO PEITO', cx, chestY + r + 18);
      } else if (ex.id === 'jump') {
        const jumpY = refNose - cfg.jump * U;
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = COL.warn;
        ctx.lineWidth = 3.5;
        line({ x: cx - 1.8 * LW, y: jumpY }, { x: cx + 1.8 * LW, y: jumpY });
        ctx.setLineDash([]);
        ctx.font = '700 13px Bricolage Grotesque, sans-serif';
        ctx.fillStyle = '#fde047';
        ctx.textAlign = 'center';
        ctx.fillText('▲ SALTE ACIMA DESTA LINHA ▲', cx, jumpY - 12);
      } else if (ex.id === 'jack') {
        const upY = refNose - 0.12 * U;
        const open = rc.jackPhase === 'open';
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = open ? COL.ok : COL.smash;
        ctx.lineWidth = 3.5;
        line({ x: cx - 1.8 * LW, y: upY }, { x: cx + 1.8 * LW, y: upY });
        ctx.setLineDash([]);
        ctx.font = '700 13px Bricolage Grotesque, sans-serif';
        ctx.fillStyle = open ? COL.ok : '#f9a8d4';
        ctx.textAlign = 'center';
        ctx.fillText(open ? 'ABAIXE OS BRAÇOS AGORA' : 'ELEVE AS 2 MÃOS ACIMA DESTA LINHA', cx, upY - 14);
      }
      ctx.restore();
    }

    /* ---------- Skins / Avatares Corporais ---------- */
    const SKIN_THEMES = {
      ninja: { primary: '#0f172a', secondary: '#1e293b', accent: '#4fb99f', glow: '#8fa6c6', visor: '#8fa6c6' },
      kitsune: { primary: '#1c1917', secondary: '#ea580c', accent: '#fb923c', glow: '#fde047', visor: '#8da2ee' },
      samurai: { primary: '#18181b', secondary: '#991b1b', accent: '#f59e0b', glow: '#ef4444', visor: '#fbbf24' },
      astro: { primary: '#e2e8f0', secondary: '#334155', accent: '#8da2ee', glow: '#4fb99f', visor: '#fbbf24' },
      custom: { primary: '#111827', secondary: '#064e3b', accent: '#4fb99f', glow: '#8fa6c6', visor: '#8fa6c6' }
    };

    function drawLimbSegment(a, b, width, fill, stroke) {
      if (!a || !b) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width + 4;
      line(a, b);
      ctx.strokeStyle = fill;
      ctx.lineWidth = width;
      line(a, b);
      ctx.restore();
    }

    function drawSkinHead(pl, skinId, theme, r, tilt) {
      ctx.save();
      ctx.translate(pl.nose.x, pl.nose.y);
      ctx.rotate(tilt);

      if (skinId === 'custom' && game.skinCustomImg) {
        const imgR = r * 1.48;
        ctx.save();
        ctx.shadowColor = theme.glow;
        ctx.shadowBlur = 22;
        ctx.beginPath();
        ctx.arc(0, 0, imgR, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(game.skinCustomImg, -imgR, -imgR, imgR * 2, imgR * 2);
        ctx.restore();

        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, imgR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        return;
      }

      const hr = r * 1.25;
      ctx.fillStyle = theme.primary;
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, hr, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = theme.visor;
      ctx.beginPath();
      ctx.roundRect(-hr * 0.62, -hr * 0.18, hr * 1.24, hr * 0.34, 8);
      ctx.fill();
      ctx.restore();
    }

    function drawSkinPlayer(pl) {
      const skinId = game.skin;
      const theme = Object.assign({}, SKELETON_THEME, SKIN_THEMES[skinId] || SKIN_THEMES.ninja);
      drawRig(pl, theme, { solid: true, skinId, angles: true });
    }

    /* ---------- Esqueleto articulado: estimativa de juntas + desenho ---------- */
    const SKELETON_THEME = {
      primary: 'rgba(16,185,129,.17)', secondary: 'rgba(34,211,238,.17)',
      limb: 'rgba(108,196,171,.42)', limb2: 'rgba(34,211,238,.36)',
      outline: 'rgba(108,196,171,.9)', accent: '#6cc4ab', glow: '#34d399',
      joint: '#e9eef3', jointRing: 'rgba(14,20,27,.92)', visor: '#8fa6c6',
      head: 'rgba(108,196,171,.15)', headStroke: '#6cc4ab'
    };

    function estimateLimb(a, b, ratio = 0.5) {
      if (a && b) return { x: lerp(a.x, b.x, ratio), y: lerp(a.y, b.y, ratio), est: true };
      return null;
    }

    function buildRig(pl) {
      const U = pl.U, shC = pl.shC;
      const sideOf = s => (s === 'L' ? -1 : 1);
      const hipL = pl.hipL || { x: shC.x - .34 * U, y: shC.y + 1.42 * U, est: true };
      const hipR = pl.hipR || { x: shC.x + .34 * U, y: shC.y + 1.42 * U, est: true };
      const hipC = mid(hipL, hipR);
      const pelvis = { x: hipC.x, y: hipC.y + .02 * U, est: !pl.hipL || !pl.hipR };
      const chest = { x: lerp(shC.x, hipC.x, .28), y: lerp(shC.y, hipC.y, .28) };
      const waist = { x: lerp(shC.x, hipC.x, .72), y: lerp(shC.y, hipC.y, .72) };
      const neck = { x: shC.x, y: shC.y - .08 * U };
      const headBase = { x: pl.nose.x, y: pl.nose.y + .3 * U };

      const leg = (side, hip, knee, ank, heel, toe) => {
        const s = sideOf(side);
        const kn = knee || (ank ? { x: lerp(hip.x, ank.x, .5) + s * .03 * U, y: lerp(hip.y, ank.y, .5), est: true } : { x: hip.x + s * .04 * U, y: hip.y + .78 * U, est: true });
        const an = ank || { x: kn.x + s * .03 * U, y: kn.y + .72 * U, est: true };
        const he = heel || { x: an.x - s * .02 * U, y: an.y + .08 * U, est: true };
        const to = toe || { x: an.x + s * .19 * U, y: an.y + .12 * U, est: true };
        return { hip, knee: kn, ank: an, heel: he, toe: to };
      };

      const arm = (side, sh, el, wr, idx, pk, th) => {
        const s = sideOf(side);
        const e = el || (wr ? { x: lerp(sh.x, wr.x, .5), y: lerp(sh.y, wr.y, .5), est: true } : { x: sh.x + s * .42 * U, y: sh.y + .55 * U, est: true });
        const w = wr || { x: e.x + s * .28 * U, y: e.y + .45 * U, est: true };
        const dirx = w.x - e.x, diry = w.y - e.y;
        const len = Math.hypot(dirx, diry) || 1;
        const ux = dirx / len, uy = diry / len;
        const i = idx || { x: w.x + ux * .22 * U - uy * .08 * U, y: w.y + uy * .22 * U + ux * .08 * U, est: true };
        const p = pk || { x: w.x + ux * .18 * U + uy * .1 * U, y: w.y + uy * .18 * U - ux * .1 * U, est: true };
        const t = th || { x: w.x - uy * .2 * U + ux * .06 * U, y: w.y + ux * .2 * U + uy * .06 * U, est: true };
        return { sh, elbow: e, wrist: w, index: i, pinky: p, thumb: t };
      };

      return {
        hipL, hipR, hipC, pelvis, chest, waist, neck, headBase,
        legs: {
          L: leg('L', hipL, pl.kneeL, pl.ankL, pl.heelL, pl.toeL),
          R: leg('R', hipR, pl.kneeR, pl.ankR, pl.heelR, pl.toeR)
        },
        arms: {
          L: arm('L', pl.ls, pl.elL, pl.wL, pl.hL, pl.pinkyL, pl.thumbL),
          R: arm('R', pl.rs, pl.elR, pl.wR, pl.hR, pl.pinkyR, pl.thumbR)
        }
      };
    }

    function drawTaperedBone(a, b, wA, wB, fill, stroke, alpha = 1) {
      if (!a || !b) return;
      const m = { x: lerp(a.x, b.x, .55), y: lerp(a.y, b.y, .55) };
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(wA, wB) + 3.5; line(a, b); }
      ctx.strokeStyle = fill;
      ctx.lineWidth = wA; line(a, m);
      ctx.lineWidth = wB; line(m, b);
      ctx.restore();
    }

    function drawJoint(p, r, fill, stroke, glow) {
      if (!p) return;
      ctx.save();
      if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 9; }
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.8; ctx.strokeStyle = stroke; ctx.stroke();
      if (r >= 4) {
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, r * .32), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill();
      }
      ctx.restore();
    }

    function drawFootRig(f, theme, U) {
      if (!f || !f.ank || !f.heel || !f.toe) return;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(f.ank.x, f.ank.y);
      ctx.lineTo(f.toe.x, f.toe.y);
      ctx.lineTo(f.heel.x, f.heel.y);
      ctx.closePath();
      ctx.fillStyle = theme.solid ? theme.secondary : 'rgba(108,196,171,.16)';
      ctx.fill();
      ctx.strokeStyle = theme.outline; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.restore();
    }

    function drawHandRig(a, theme, U, skin) {
      if (!a || !a.wrist) return;
      const w = a.wrist;
      const r = clamp(.065 * U, 3, 7);
      if (!skin) {
        ctx.save();
        ctx.strokeStyle = theme.outline; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        if (a.index) line(w, a.index);
        if (a.pinky) line(w, a.pinky);
        if (a.thumb) line(w, a.thumb);
        if (a.index && a.pinky) { ctx.strokeStyle = 'rgba(143,166,198,.55)'; line(a.index, a.pinky); }
        ctx.restore();
      }
      drawJoint(w, r + 1.5, theme.solid ? theme.glow : '#f8fafc', theme.outline, theme.glow);
      if (a.index) drawJoint(a.index, r * .7, theme.solid ? theme.accent : '#cfd6fa', theme.outline, null);
      if (a.pinky) drawJoint(a.pinky, r * .7, theme.solid ? theme.accent : '#cfd6fa', theme.outline, null);
      if (a.thumb) drawJoint(a.thumb, r * .7, theme.solid ? theme.glow : '#cfd6fa', theme.outline, null);
    }

    function normalizeAngle(a) {
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    }

    function drawJointAngle(v, a, b, r, color, label) {
      if (!v || !a || !b) return;
      const a1 = Math.atan2(a.y - v.y, a.x - v.x);
      const a2 = Math.atan2(b.y - v.y, b.x - v.x);
      let diff = normalizeAngle(a2 - a1);
      if (Math.abs(diff) > Math.PI) diff = diff > 0 ? diff - Math.PI * 2 : diff + Math.PI * 2;
      ctx.save();
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(v.x, v.y, r, a1, a1 + diff, diff < 0); ctx.stroke();
      const midA = a1 + diff / 2;
      ctx.font = '700 9px Figtree, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, v.x + Math.cos(midA) * (r + 11), v.y + Math.sin(midA) * (r + 11));
      ctx.restore();
    }

    function drawTorsoRig(rig, theme, U, solid) {
      const { hipL, hipR, chest, waist, neck, pelvis } = rig;
      const shL = { x: rig.arms.L.sh.x - .1 * U, y: rig.arms.L.sh.y };
      const shR = { x: rig.arms.R.sh.x + .1 * U, y: rig.arms.R.sh.y };
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(shL.x, shL.y);
      ctx.quadraticCurveTo(chest.x, chest.y - .06 * U, shR.x, shR.y);
      ctx.lineTo(hipR.x + .05 * U, hipR.y);
      ctx.quadraticCurveTo(pelvis.x, pelvis.y + .09 * U, hipL.x - .05 * U, hipL.y);
      ctx.closePath();
      if (solid) {
        const g = ctx.createLinearGradient(0, shL.y, 0, hipL.y);
        g.addColorStop(0, theme.primary);
        g.addColorStop(1, theme.secondary);
        ctx.fillStyle = g;
      } else {
        const g = ctx.createLinearGradient(0, shL.y, 0, hipL.y);
        g.addColorStop(0, 'rgba(16,185,129,.22)');
        g.addColorStop(1, 'rgba(34,211,238,.10)');
        ctx.fillStyle = g;
      }
      ctx.fill();
      ctx.strokeStyle = solid ? theme.accent : 'rgba(52,211,153,.85)';
      ctx.lineWidth = solid ? 3 : 2.4;
      ctx.stroke();

      // Clavículas e linha do esterno
      ctx.strokeStyle = solid ? 'rgba(255,255,255,.22)' : 'rgba(143,166,198,.5)';
      ctx.lineWidth = 1.6;
      line(neck, rig.arms.L.sh); line(neck, rig.arms.R.sh);
      ctx.setLineDash([3, 5]);
      line({ x: chest.x, y: chest.y }, { x: pelvis.x, y: pelvis.y });
      ctx.setLineDash([]);

      // Vértebras / articulações da coluna
      for (let i = 1; i <= 4; i++) {
        const k = i / 5;
        const p = { x: lerp(neck.x, pelvis.x, k), y: lerp(neck.y, pelvis.y, k) };
        drawJoint(p, clamp(.035 * U, 1.4, 3.4), solid ? theme.glow : 'rgba(226,232,240,.85)', solid ? theme.accent : 'rgba(14,20,27,.7)', null);
      }
      ctx.restore();
    }

    function drawHeadRig(pl, rig, theme, solid, U) {
      const r = clamp(.36 * U, 15, 66);
      const tilt = Math.atan2(pl.rs.y - pl.ls.y, pl.rs.x - pl.ls.x);
      if (solid) {
        drawSkinHead(pl, game.skin, theme, r, tilt);
        return;
      }
      const headCol = postureInfo(pl, activeEx()).headColor;
      ctx.save();
      ctx.shadowColor = headCol; ctx.shadowBlur = 14;
      ctx.strokeStyle = headCol; ctx.lineWidth = 3.2;
      ctx.fillStyle = 'rgba(108,196,171,.12)';
      ctx.beginPath(); ctx.arc(pl.nose.x, pl.nose.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      // Mandíbula / queixo
      ctx.strokeStyle = 'rgba(226,232,240,.4)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(pl.nose.x, pl.nose.y + r * .12, r * .66, 0.2, Math.PI - 0.2); ctx.stroke();
      // Rosto
      ctx.fillStyle = headCol;
      for (const f of [pl.earL, pl.earR, pl.eyeL, pl.eyeR, pl.mouth]) {
        if (!f) continue;
        ctx.beginPath(); ctx.arc(f.x, f.y, clamp(.045 * U, 2, 4.2), 0, Math.PI * 2); ctx.fill();
      }
      // Olhos com pupila
      for (const e of [pl.eyeL, pl.eyeR]) {
        if (!e) continue;
        ctx.beginPath(); ctx.arc(e.x, e.y, clamp(.026 * U, 1.3, 2.6), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(14,20,27,.9)'; ctx.fill();
      }
      ctx.restore();
    }

    function drawRig(pl, theme, opts = {}) {
      if (!pl) return;
      const U = pl.U;
      const solid = !!opts.solid;
      theme.solid = solid;
      const rig = buildRig(pl);
      const legW = clamp(.17 * U, 7, 25), armW = clamp(.13 * U, 6, 21);
      const skin = !!opts.skinId;
      const ex = game.steps[game.stepIdx];
      const showAngles = opts.angles && game.stepState === 'active' && ex;
      const info = postureInfo(pl, activeEx());

      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';

      if (info.shield) {
        const sr = clamp(1.15 * U, 48, 170);
        ctx.save();
        ctx.shadowColor = COL.shield; ctx.shadowBlur = 22;
        ctx.strokeStyle = COL.shield; ctx.lineWidth = 3.5;
        ctx.fillStyle = 'rgba(141,162,238,.13)';
        ctx.beginPath(); ctx.arc(pl.shC.x, pl.shC.y, sr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      // Pernas (desenhadas atrás do tronco)
      for (const side of ['L', 'R']) {
        const L = rig.legs[side];
        drawTaperedBone(L.hip, L.knee, legW, legW * .82, solid ? theme.secondary : theme.limb, solid ? theme.accent : theme.outline);
        drawTaperedBone(L.knee, L.ank, legW * .82, legW * .58, solid ? theme.primary : theme.limb2, solid ? theme.accent : theme.outline);
        drawFootRig(L, theme, U);
      }

      drawTorsoRig(rig, theme, U, solid);

      // Braços
      for (const side of ['L', 'R']) {
        const A = rig.arms[side];
        drawTaperedBone(A.sh, A.elbow, armW, armW * .82, solid ? theme.primary : theme.limb, solid ? theme.accent : theme.outline);
        drawTaperedBone(A.elbow, A.wrist, armW * .82, armW * .58, solid ? theme.secondary : theme.limb2, solid ? theme.accent : theme.outline);
        drawHandRig(A, theme, U, skin);
      }

      // Pescoço + cabeça
      drawTaperedBone(rig.neck, rig.headBase, clamp(.13 * U, 6, 17), clamp(.11 * U, 5, 14), solid ? theme.secondary : theme.limb, solid ? theme.accent : theme.outline);
      drawHeadRig(pl, rig, theme, solid, U);

      // Articulações principais
      const jr = clamp(.055 * U, 3.4, 7.5);
      const jointFill = solid ? theme.glow : theme.joint;
      const jointRing = solid ? theme.accent : theme.jointRing;
      for (const p of [rig.arms.L.sh, rig.arms.R.sh, rig.arms.L.elbow, rig.arms.R.elbow,
        rig.hipL, rig.hipR, rig.legs.L.knee, rig.legs.R.knee, rig.legs.L.ank, rig.legs.R.ank]) {
        drawJoint(p, jr, jointFill, jointRing, solid ? theme.glow : null);
      }

      // Ângulos articulares ao vivo (joelhos ou cotovelos)
      if (showAngles) {
        const id = ex.id;
        if (['squat', 'jump', 'lunge', 'cardio_skater'].includes(id)) {
          const kneeL = pl.kneeL && angleDeg(pl.hipL, pl.kneeL, pl.ankL);
          const kneeR = pl.kneeR && angleDeg(pl.hipR, pl.kneeR, pl.ankR);
          if (kneeL != null) drawJointAngle(pl.kneeL, pl.hipL, pl.ankL, clamp(.16 * U, 14, 34), kneeL < 125 ? COL.ok : COL.warn, `${Math.round(kneeL)}°`);
          if (kneeR != null) drawJointAngle(pl.kneeR, pl.hipR, pl.ankR, clamp(.16 * U, 14, 34), kneeR < 125 ? COL.ok : COL.warn, `${Math.round(kneeR)}°`);
        } else if (['reach', 'cardio_jab', 'libras_greeting', 'chest', 'libras_health'].includes(id)) {
          const elL = pl.elL && angleDeg(pl.ls, pl.elL, pl.wL);
          const elR = pl.elR && angleDeg(pl.rs, pl.elR, pl.wR);
          if (elL != null) drawJointAngle(pl.elL, pl.ls, pl.wL, clamp(.13 * U, 12, 28), elL > 145 ? COL.ok : COL.warn, `${Math.round(elL)}°`);
          if (elR != null) drawJointAngle(pl.elR, pl.rs, pl.wR, clamp(.13 * U, 12, 28), elR > 145 ? COL.ok : COL.warn, `${Math.round(elR)}°`);
        }
      }

      // Aura de mãos ao alto
      if (info.hands) {
        for (const A of [rig.arms.L, rig.arms.R]) {
          if (!A.wrist) continue;
          ctx.save();
          ctx.strokeStyle = COL.smash; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(A.wrist.x, A.wrist.y, clamp(.24 * U, 14, 34), 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
      }

      const tag = info.label;
      if (tag !== 'POSTURA NEUTRA') {
        ctx.font = '700 11px Bricolage Grotesque, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillStyle = info.tagColor;
        ctx.fillText(tag, pl.nose.x, Math.max(18, pl.nose.y - clamp(.36 * U, 15, 66) - 8));
      }
      ctx.restore();
    }

    function drawPlayer(pl) {
      if (!pl) return;
      if (game.skin && game.skin !== 'none') { drawSkinPlayer(pl); return; }
      drawRig(pl, SKELETON_THEME, { solid: false, angles: true });
    }

    function drawParticlesAndFx(t, fdt) {
      ctx.save();
      for (let i = game.particles.length - 1; i >= 0; i--) {
        const p = game.particles[i];
        p.life -= fdt; if (p.life <= 0) { game.particles.splice(i, 1); continue; }
        p.x += p.vx * fdt; p.y += p.vy * fdt; p.vy += 260 * fdt;
        ctx.globalAlpha = p.life / p.max; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = game.fx.length - 1; i >= 0; i--) {
        const f = game.fx[i], k = (t - f.t0) / 900;
        if (k >= 1) { game.fx.splice(i, 1); continue; }
        ctx.globalAlpha = 1 - k * k; ctx.font = `700 ${f.size}px Bricolage Grotesque, sans-serif`;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.fillStyle = f.color;
        const y = f.y - k * 42; ctx.strokeText(f.text, f.x, y); ctx.fillText(f.text, f.x, y);
      }
      ctx.restore();
    }

    function bigText(text, y, size, color = '#fff') {
      ctx.font = `700 ${size}px Bricolage Grotesque, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.fillStyle = color;
      ctx.shadowColor = color; ctx.shadowBlur = 20;
      ctx.strokeText(text, V.w / 2, y); ctx.fillText(text, V.w / 2, y); ctx.shadowBlur = 0;
    }
    function subText(text, y, color = '#d1d5db') {
      ctx.font = '600 15px Figtree, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.fillStyle = color;
      ctx.strokeText(text, V.w / 2, y); ctx.fillText(text, V.w / 2, y);
    }
    const POSTURE_FOCUS = { squat: ['crouch'], jump: ['jump'], jack: ['hands'], lunge: ['lane'], cardio_skater: ['lane'], chest: ['shield'] };
    function activeEx() { return (game.phase === 'playing' || game.phase === 'paused') ? game.steps[game.stepIdx] : null; }
    // Durante o treino, só mostra a postura que importa para o exercício atual (Libras mantém o comportamento original)
    function postureInfo(pl, ex) {
      const id = ex ? ex.id : null;
      const on = k => !id || id.startsWith('libras') || (POSTURE_FOCUS[id] || []).includes(k);
      const hands = on('hands') && !!pl.handsUp, shield = on('shield') && !!pl.shielding;
      const crouch = on('crouch') && !!pl.crouched, jump = on('jump') && !!pl.jumping, lane = on('lane') ? pl.lane : 0;
      let label = 'POSTURA NEUTRA';
      if (hands) label = 'BRAÇOS AO ALTO';
      else if (shield) label = 'GUARDA / SINAL PEITO';
      else if (crouch) label = '▼ AGACHAMENTO';
      else if (jump) label = '▲ SALTO';
      else if (lane < 0) label = '◀ INCLINAÇÃO ESQ.';
      else if (lane > 0) label = 'INCLINAÇÃO DIR. ▶';
      const headColor = crouch ? COL.bad : jump ? COL.warn : hands ? COL.smash : COL.ok;
      return { label, hands, shield, crouch, jump, headColor, tagColor: shield ? COL.shield : hands ? COL.smash : headColor };
    }
    function postureLabel(pl, ex) { return postureInfo(pl, ex).label; }

    function drawPlayerWatermark() {
      if (!activePlayer || game.phase === 'idle') return;
      ctx.save();
      ctx.font = '700 11px Figtree, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(110, 231, 183, 0.9)';
      const librasBadge = game.librasEnabled ? ' • LIBRAS ATIVO' : '';
      ctx.fillText(`${activePlayer.gamerTag} • #${activePlayer.id}${librasBadge}`, 18, V.h - 12);
      ctx.restore();
    }

    function drawOverlays(t, pl, st) {
      const { w, h } = V, ph = game.phase, cfg = sens();
      ctx.save();
      if (ph === 'countdown') {
        {
          const rem = Math.max(1, Math.ceil(3 - (t - game.cdStart) / 1000));
          bigText(String(rem), h * .42, Math.min(w, h) * .22, COL.R);
          const calMsg = game.autoCalibDone
            ? 'Postura calibrada automaticamente — prepare-se!'
            : `Calibração automática ${Math.round(game.autoCalibPct * 100)}% — fique ereto e parado`;
          const startMsg = game.mode === 'camera' && !pl ? 'Posicione-se de frente — o treino começa mesmo sem calibrar' : calMsg;
          subText(game.mode === 'camera' ? startMsg : `Prepare-se para treinar, ${activePlayer ? activePlayer.gamerTag : 'Aluno'}!`, h * .42 + Math.min(w, h) * .16);
        }
      } else if (ph === 'testing') {
        const { cx, noseY, U } = st;
        drawLibrasInterpreterBox(EXERCISES.libras_greeting, t);
        ctx.setLineDash([8, 8]); ctx.lineWidth = 2; ctx.font = '600 12px Figtree, sans-serif'; ctx.textAlign = 'left';
        ctx.strokeStyle = 'rgba(244,63,94,.75)'; ctx.fillStyle = 'rgba(252,165,165,.95)';
        const cy = noseY + cfg.crouch * U; line({ x: 0, y: cy }, { x: w, y: cy }); ctx.fillText('AGACHAMENTO: cabeça abaixo desta linha', 12, cy - 6);
        ctx.strokeStyle = 'rgba(245,158,11,.75)'; ctx.fillStyle = 'rgba(253,230,138,.95)';
        const jy = noseY - cfg.jump * U; line({ x: 0, y: jy }, { x: w, y: jy }); ctx.fillText('SALTO: cabeça acima desta linha', 12, jy - 6);
        ctx.strokeStyle = 'rgba(168,85,247,.7)';
        for (const k of [-.35, .35]) { const x = cx + k * st.LW / cfg.leanMult; line({ x, y: 0 }, { x, y: h }); }
        ctx.setLineDash([]);
        if (pl) {
          const col = pl.shielding ? COL.shield : pl.handsUp ? COL.smash : COL.ok;
          bigText(postureLabel(pl), 70, Math.min(w * .045, 34), col);
        } else {
          bigText('PROCURANDO ALUNO…', 70, Math.min(w * .045, 34), COL.warn); subText(game.poseIssue || '', 104);
        }
      } else if (ph === 'playing' || ph === 'paused') {
        const ex = game.steps[game.stepIdx];
        if (ex) {
          drawLibrasInterpreterBox(ex, t);
          drawInstructorDemo(ex, t);
          if (game.stepState === 'demo') {
            const leftSec = Math.max(1, Math.ceil((getDemoDurationMs(ex) - (t - game.stateStart)) / 1000));
            bigText(`OBSERVE A DEMONSTRAÇÃO (${leftSec}s)`, h * 0.50, Math.min(w * .036, 28), ex.color);
            subText('Ouça as instruções do coach e acompanhe o movimento demonstrado', h * 0.50 + 34, '#e2e8f0');
          } else if (game.stepState === 'rest') {
            const leftSec = Math.max(1, Math.ceil((REST_DURATION_MS - (t - game.stateStart)) / 1000));
            bigText(`DESCANSO • PRÓXIMO EM ${leftSec}s`, h * 0.48, Math.min(w * .045, 36), COL.ok);
            subText('Respire fundo e recupere o fôlego', h * 0.48 + 38, '#e2e8f0');
          } else if (game.stepState === 'active') {
            drawExerciseGuides(ex, pl, st, t);
          }
        }
        if (game.mode === 'camera' && !pl && ph === 'playing') {
          bigText('ALUNO FORA DO QUADRO', h * .34, Math.min(w * .045, 34), COL.warn);
        }
      }
      ctx.restore();
      drawPlayerWatermark();
    }

    /* ---------- HUD (DOM) ---------- */
    const hudCache = {};
    function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
    function updateHud(force) {
      const totalSteps = game.steps.length || 6;
      setText('hudStep', `${Math.min(game.stepIdx + 1, totalSteps)} / ${totalSteps}`);
      setText('hudReps', `${game.stepReps} / ${game.targetReps}`);
      setText('hudKcal', `${game.calories.toFixed(1)} kcal`);
      const fp = Math.round(game.formScore);
      setText('hudFormText', fp + '%');
      if (force || hudCache.fp !== fp) {
        hudCache.fp = fp;
        $('hudFormBar').style.width = fp + '%';
      }
      const pr = clamp((game.totalRepsDone / (game.totalRepsGoal || 1)) * 100, 0, 100).toFixed(1);
      if (hudCache.pr !== pr) { hudCache.pr = pr; $('songProgressBar').style.width = pr + '%'; }
    }

    /* ============================================================
       LOOP PRINCIPAL
       ============================================================ */
    let lastTs = now();
    function tick(t) {
      const fdt = Math.min((t - lastTs) / 1000, .05); lastTs = t;
      // Enquanto a prática de Libras usa a câmera, o loop do treino fica só no ar
      if (game.librasPracticeActive) return;
      updateView();
      sendPose(t);
      joyTick();

      let st, pl;
      if (game.mode === 'manual') { st = computeStage(null); pl = manualPlayer(st, t); }
      else { pl = livePlayer(t); st = computeStage(pl); if (pl) derive(pl, st, t); }

      const ph = game.phase;
      const calibrating = game.mode === 'camera' && (ph === 'testing' || ph === 'countdown');
      const auto = calibrating
        ? autoCalibrate(t, pl, fdt)
        : { progress: game.autoCalibPct, pct: Math.round(game.autoCalibPct * 100), done: game.autoCalibDone, justDone: false };

      if (game.cameraReady) {
        if (calibrating && auto.justDone) setStatus('Calibração automática OK', 'bg-emerald-400');
        else if (calibrating && !auto.done) setStatus(`Calibração automática ${auto.pct}%`, 'bg-sky-400 animate-pulse');
        else if (pl) setStatus(`MediaPipe ${game.sensKey.toUpperCase()}`, 'bg-emerald-400');
        else setStatus(game.poseIssue || 'Procurando aluno…', 'bg-amber-400 animate-pulse');
      }

      if (ph === 'countdown') {
        // Começa sempre após a contagem; se não deu para calibrar, usa a postura atual (ou a linha neutra adaptativa)
        if (t - game.cdStart >= 3000) {
          if (game.mode === 'camera' && !game.calib && !finalizeCalib(false) && pl && game.pose) {
            game.calib = poseCalib(game.pose);
            const c = game.calib;
            game.neutral = {
              hipY: c.hipY != null ? V.oy + c.hipY * V.vh * V.sc : null,
              hipX: c.hipX != null ? V.ox + c.hipX * V.vw * V.sc : null,
              ankleY: c.ankleY != null ? V.oy + c.ankleY * V.vh * V.sc : null,
              noseY: V.oy + c.noseY * V.vh * V.sc, U: c.U * V.vw * V.sc, t: now()
            };
          }
          beginPlay(t);
        }
      } else if (ph === 'playing') {
        update(t, fdt, pl, st);
      } else if (ph === 'paused' && game.pauseReason === 'pose') {
        if (pl) { game.foundFor += fdt; if (game.foundFor > .6) resumeGame(); } else game.foundFor = 0;
      }
      game.tunnelGlow = Math.max(0, game.tunnelGlow - fdt * 2.2);

      const e = (t - bootT) / 1000;
      drawBackground();
      drawStudioFloor(st, e);
      if (game.phase !== 'idle') drawPlayer(pl);
      drawParticlesAndFx(t, fdt);
      drawOverlays(t, pl, st);

      if (game.phase === 'playing') updateHud();
    }
    function loop() {
      requestAnimationFrame(loop);
      try { tick(now()); } catch (err) { console.error(err); }
    }

    /* ============================================================
       CONTROLE AUXILIAR (Arduino Serial & Teclado)
       ============================================================ */
    const JOY = { port: null, reader: null, connected: false, x: 0, y: 0, dir: -1, sw: false, kb: { u: 0, d: 0, l: 0, r: 0 } };
    function joyFeed(x, y) {
      JOY.x = x; JOY.y = y;
    }
    function joyTick() {
      $('joyDot').style.transform = `translate(${JOY.x * 18}px, ${-JOY.y * 18}px)`;
      setText('joyDirText', Math.hypot(JOY.x, JOY.y) > 0.25 ? `${JOY.x.toFixed(1)}, ${JOY.y.toFixed(1)}` : '—');
    }
    function joyMsg(text) { const el = $('joyMsg'); el.textContent = text || ''; el.classList.toggle('hidden', !text); }
    function joyLine(line) {
      const m = line.split(',');
      if (m.length < 3) return;
      const x = Number(m[0]), y = Number(m[1]);
      if (!isFinite(x) || !isFinite(y)) return;
      joyFeed(clamp(x / 100, -1, 1), clamp(y / 100, -1, 1));
      const sw = m[2].trim() === '1';
      if (sw && !JOY.sw && (game.phase === 'playing' || game.phase === 'testing')) {
        game.smashUntil = now() + 480;
      }
      JOY.sw = sw;
    }
    async function joyConnect() {
      if (JOY.connected) return joyDisconnect();
      if (!('serial' in navigator)) return joyMsg('Use Chrome ou Edge para conectar via USB.');
      try {
        const port = await navigator.serial.requestPort();
        await port.open({ baudRate: 115200 });
        JOY.port = port; JOY.connected = true; joyMsg('');
        $('joyConnectBtn').textContent = 'Desconectar Arduino'; $('joyStatus').textContent = 'conectado';
        joyReadLoop(port);
      } catch (e) {
        if (e.name !== 'NotFoundError') joyMsg('Erro na porta serial: ' + e.message);
      }
    }
    async function joyReadLoop(port) {
      const dec = new TextDecoder(); let buf = '';
      try {
        while (port.readable && JOY.port === port) {
          JOY.reader = port.readable.getReader();
          try {
            for (;;) {
              const { value, done } = await JOY.reader.read();
              if (done) break;
              buf += dec.decode(value, { stream: true });
              let i; while ((i = buf.indexOf('\n')) >= 0) { joyLine(buf.slice(0, i).trim()); buf = buf.slice(i + 1); }
              if (buf.length > 200) buf = '';
            }
          } finally { JOY.reader.releaseLock(); }
        }
      } catch (e) {}
      if (JOY.port === port) joyDisconnect(true);
    }
    async function joyDisconnect() {
      const port = JOY.port; JOY.port = null; JOY.connected = false; joyFeed(0, 0);
      $('joyConnectBtn').textContent = 'Conectar Arduino USB'; $('joyStatus').textContent = 'opcional';
      try { if (JOY.reader) await JOY.reader.cancel(); } catch (e) {}
      await new Promise(r => setTimeout(r, 60));
      try { if (port) await port.close(); } catch (e) {}
    }
    $('joyConnectBtn').addEventListener('click', joyConnect);

    /* ============================================================
       EVENTOS DE INTERFACE & CADASTRO
       ============================================================ */
    $('savedPlayersSelect').addEventListener('change', e => {
      const chosen = playersList.find(p => p.id === e.target.value);
      if (chosen) {
        syncPlayerUI(chosen);
        persistPlayers();
        toast(`Aluno selecionado: ${chosen.gamerTag} (#${chosen.id})`);
      }
    });

    $('toggleRegFormBtn').addEventListener('click', () => {
      const form = $('playerRegForm');
      form.classList.toggle('hidden');
      $('toggleRegFormText').textContent = form.classList.contains('hidden') ? 'Editar' : 'Fechar';
    });

    $('headerPlayerBtn').addEventListener('click', () => {
      if (game.phase !== 'idle') {
        toast(`Aluno em treino: ${activePlayer.gamerTag} (#${activePlayer.id})`);
        return;
      }
      $('playerRegForm').classList.remove('hidden');
      $('toggleRegFormText').textContent = 'Fechar';
      $('regGamerTag').focus();
    });

    $('generateFakePlayerBtn').addEventListener('click', () => {
      const fake = createRandomStudentProfile();
      populateFormWithProfile(fake);
      toast(`Perfil de teste gerado: ${fake.gamerTag} (${fake.fullName})`);
    });

    document.querySelectorAll('.avatar-opt').forEach(btn => {
      btn.addEventListener('click', () => setAvatarSelection(btn.dataset.avatar));
    });

    $('savePlayerBtn').addEventListener('click', savePlayerRegistration);
    $('deletePlayerBtn').addEventListener('click', deleteActivePlayer);

    $('headerCamBtn').addEventListener('click', () => {
      if (camBusy || starting) return;
      if (game.cameraReady) { quitWorkout(); return; }          // câmera ligada → desliga e volta ao menu
      if (game.phase === 'idle') startTest();                   // câmera desligada → liga
      else if (game.phase === 'ended') { stopAll(); startTest(); }
      else toast('Encerre o treino atual para ligar a câmera.');
    });
    $('enableCamOnlyBtn').addEventListener('click', startTest);
    $('startGameBtn').addEventListener('click', () => startGame('camera'));
    $('manualModeBtn').addEventListener('click', () => startGame('manual'));
    $('startFromTestBtn').addEventListener('click', () => startGame('camera'));
    $('backToMenuBtn').addEventListener('click', stopAll);
    $('stopGameBtn').addEventListener('click', quitWorkout);
    $('kcalSumCloseBtn').addEventListener('click', hideCalorieSummary);
    $('resultMenuBtn').addEventListener('click', stopAll);
    $('pauseQuitBtn').addEventListener('click', quitWorkout);
    $('playAgainBtn').addEventListener('click', () => startGame(game.mode));
    $('recalibrateBtn').addEventListener('click', calibrateNow);
    $('skipStepBtn').addEventListener('click', skipCurrentStep);
    $('pauseBtn').addEventListener('click', () => game.phase === 'playing' ? pauseGame('manual') : resumeGame());
    $('resumeBtn').addEventListener('click', resumeGame);
    $('trackSelect').addEventListener('change', () => {
      game.trackKey = $('trackSelect').value;
      if (game.trackKey.indexOf('file:') === 0) {
        const url = game.trackKey.slice(5);
        if (!musicEl) musicEl = new Audio();
        if (url !== musicUrl) {
          musicEl.pause();
          musicEl.src = url;
          musicUrl = url;
        }
        musicEl.loop = true;
        $('customFileLabel').textContent = decodeURIComponent(url.split('/').pop());
      } else {
        $('customFileLabel').textContent = (game.trackKey === 'custom' && customFileName) ? customFileName : 'Enviar MP3/WAV local…';
      }
    });
    $('difficultySelect').addEventListener('change', applyDifficulty);
    $('sensitivitySelect').addEventListener('change', applySensitivity);

    $('audioFileInput').addEventListener('change', e => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (customUrl) URL.revokeObjectURL(customUrl);
      if (musicEl) { musicEl.pause(); musicUrl = null; }
      customUrl = URL.createObjectURL(file);
      customEl = new Audio(customUrl);
      customEl.loop = true;
      customFileName = file.name;
      $('customFileLabel').textContent = customFileName;
      $('trackSelect').value = 'custom'; game.trackKey = 'custom';
      toast(`Música carregada: ${file.name}`);
    });

    function typing(e) { return /^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName); }
    window.addEventListener('keydown', e => {
      if (typing(e)) return;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (game.phase === 'playing') pauseGame('manual'); else if (game.phase === 'paused') resumeGame();
        return;
      }
      if (!['testing', 'countdown', 'playing'].includes(game.phase)) return;
      switch (e.key) {
        case 'ArrowLeft': case 'a': case 'A': manual.left = true; break;
        case 'ArrowRight': case 'd': case 'D': manual.right = true; break;
        case 'ArrowUp': case 'w': case 'W': case ' ': game.jumpUntil = now() + 450; break;
        case 'ArrowDown': case 's': case 'S': manual.crouch = true; break;
        case 'Shift': case 'e': case 'E': manual.shield = true; game.shieldUntil = now() + 520; break;
        case 'q': case 'Q': case 'x': case 'X': manual.smash = true; game.smashUntil = now() + 450; break;
        default: return;
      }
      e.preventDefault();
    });
    window.addEventListener('keyup', e => {
      switch (e.key) {
        case 'ArrowLeft': case 'a': case 'A': manual.left = false; break;
        case 'ArrowRight': case 'd': case 'D': manual.right = false; break;
        case 'ArrowDown': case 's': case 'S': manual.crouch = false; break;
        case 'Shift': case 'e': case 'E': manual.shield = false; break;
        case 'q': case 'Q': case 'x': case 'X': manual.smash = false; break;
      }
    });

    document.addEventListener('visibilitychange', () => { if (document.hidden && game.phase === 'playing') pauseGame('manual'); });
    function updateManualPointer(e) {
      if (game.mode !== 'manual') return;
      const rect = canvas.getBoundingClientRect();
      manual.pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
    canvas.addEventListener('pointermove', updateManualPointer);
    canvas.addEventListener('pointerdown', updateManualPointer);
    canvas.addEventListener('pointerleave', () => { manual.pointer = null; });

    /* ============================================================
       CONTROLE DE VISUALIZAÇÃO / SKIN NA CÂMERA
       ============================================================ */
    const STORAGE_SKIN_KEY = 'fitcoach:skin:v1';
    const SKIN_NAMES = {
      none: 'Espelho Real + Guias',
      ninja: 'Cyber Atleta',
      kitsune: 'Kitsune Ágil',
      samurai: 'Samurai Força',
      astro: 'Astronauta Zero-G',
      custom: 'Foto Personalizada'
    };

    function setActiveSkin(skinId, silent = false) {
      if (skinId === 'custom' && !game.skinCustomImg) {
        $('skinFileInput').click();
        return;
      }
      game.skin = SKIN_NAMES[skinId] ? skinId : 'none';
      try { localStorage.setItem(STORAGE_SKIN_KEY, game.skin); } catch (e) {}

      document.querySelectorAll('.skin-card').forEach(card => {
        const isSel = card.dataset.skin === game.skin;
        card.className = `skin-card p-2 rounded-xl text-center transition cursor-pointer ${
          isSel
            ? 'bg-emerald-500/25 border border-emerald-400 shadow-lg shadow-emerald-500/15 scale-[1.02]'
            : 'bg-[#0c1218] border border-white/15 hover:border-emerald-400/50'
        }`;
      });

      if ($('quickSkinSelect')) $('quickSkinSelect').value = game.skin;
      if ($('pauseSkinSelect')) $('pauseSkinSelect').value = game.skin;

      if (!silent) toast(`Modo visual: ${SKIN_NAMES[game.skin]}`);
    }

    document.querySelectorAll('.skin-card').forEach(card => {
      card.addEventListener('click', () => {
        const s = card.dataset.skin;
        if (s !== 'custom') setActiveSkin(s);
      });
    });

    $('skinHideBgCheck').addEventListener('change', e => {
      game.skinHideBg = !!e.target.checked;
    });

    $('quickSkinSelect').addEventListener('change', e => setActiveSkin(e.target.value));
    $('pauseSkinSelect').addEventListener('change', e => setActiveSkin(e.target.value));

    $('skinFileInput').addEventListener('change', e => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          game.skinCustomImg = img;
          $('skinCustomLabel').textContent = file.name;
          $('skinCustomPreviewIcon').innerHTML = '<i class="ph-fill ph-check-circle text-emerald-300"></i>';
          setActiveSkin('custom');
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    function loadSavedSkin() {
      try {
        const saved = localStorage.getItem(STORAGE_SKIN_KEY);
        if (saved && saved !== 'custom' && SKIN_NAMES[saved]) {
          setActiveSkin(saved, true);
          return;
        }
      } catch (e) {}
      setActiveSkin('none', true);
    }

    window.FitCoach = { game, manual, JOY, startGame, startTest, stopAll, quitWorkout, syncCameraUi, stopCamera, pauseGame, resumeGame, onPoseResults, autoCalibrate, setActiveSkin, setLibrasMode,
      agent, agentSay: (text, opts) => agent.say(text, opts), toast, selectProgram, getActivePlayer: () => activePlayer };

    agent.init();
    loadPlayers();
    loadSavedSkin();
    renderExerciseCatalog('all');
    renderProgramCards();
    renderCustomPicker();
    setLibrasMode(true, true);
    applyDifficulty();
    applySensitivity();
    game.trackKey = $('trackSelect').value;
    requestAnimationFrame(loop);
  })();
