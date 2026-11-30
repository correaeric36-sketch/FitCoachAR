(() => {
  'use strict';

  /* ============================================================
     FitCoach AR — Prática de Libras com leitura das mãos (MediaPipe Hands)
     Melhorias de detecção:
     - Suavização temporal (Filtro EMA) por mão para reduzir tremor
     - Geometria normalizada pela escala da palma + ângulos 3D das falanges
     - Histerese e janela de tolerância (grace period) contra falsos negativos
     - Indicador circular de progresso para sinais sustentados e HUD limpo
     ============================================================ */

  const SPECS = {
    'oi':        { hands: 1, shape: 'open',    shapes: ['open', 'spread'], zone: 'sideFace', motion: 'shake|flex', palm: 'front' },
    'tchau':     { hands: 1, shape: 'open',    shapes: ['open', 'spread'], zone: 'shoulder', motion: 'flex|shake', palm: 'front' },
    'tudo-bem':  { hands: 1, shape: 'thumbUp', shapes: ['thumbUp'],        zone: 'shoulder', motion: 'any',        palm: 'back' },
    'aplauso':   { hands: 2, shape: 'open',    shapes: ['open', 'spread'], zone: 'sideFace', motion: 'shake|tilt', palm: 'front' },
    'obrigado':  { hands: 1, shape: 'open',    shapes: ['open', 'spread'], zone: 'mouth',    motion: 'away',       palm: 'in' },
    'por-favor': { hands: 2, shape: 'open',    shapes: ['open', 'spread'], zone: 'chestBoth', motion: 'toward',    palm: 'in' },
    'sim':       { hands: 1, shape: 'fist',    shapes: ['fist'],           zone: 'chest',    motion: 'nod',        palm: 'back' },
    'nao':       { hands: 1, shape: 'point',   shapes: ['point'],          zone: 'shoulder', motion: 'shake',      palm: 'side' },
    'eu':        { hands: 1, shape: 'point',   shapes: ['point'],          zone: 'chest',    motion: 'none' },
    'voce':      { hands: 1, shape: 'point',   shapes: ['point'],          zone: 'front',    motion: 'none',       palm: 'side' },
    'comer':     { hands: 1, shape: 'gather',  shapes: ['gather', 'pinch'], zone: 'mouth',   motion: 'tap',        palm: 'in' },
    'beber':     { hands: 1, shape: 'cshape',  shapes: ['cshape'],         zone: 'mouth',    motion: 'tilt',       palm: 'side' }
  };

  /* ---------- Alfabeto manual: prática aproximada com a câmera ---------- */
  const FRONT = 'front';
  const ALPHA_SPECS = {
    'alpha-a': { hands: 1, shape: 'fist',      shapes: ['fist'],      zone: FRONT, motion: 'none', palm: 'side' },
    'alpha-b': { hands: 1, shape: 'open',      shapes: ['open', 'spread'], zone: FRONT, motion: 'none', palm: 'front' },
    'alpha-c': { hands: 1, shape: 'cshape',    shapes: ['cshape'],    zone: FRONT, motion: 'none', palm: 'side' },
    'alpha-d': { hands: 1, shape: 'point',     shapes: ['point'],     zone: FRONT, motion: 'none', palm: 'front', palmHint: 'deixe a mão reta, de frente para a câmera' },
    'alpha-e': { hands: 1, shape: 'curled',    shapes: ['curled', 'flat'], zone: FRONT, motion: 'none' },
    'alpha-f': { hands: 1, shape: 'okF',       shapes: ['okF'],       zone: FRONT, motion: 'none', palm: 'front' },
    'alpha-g': { hands: 1, shape: 'point',     shapes: ['point', 'lshape'], zone: FRONT, motion: 'none' },
    'alpha-h': { hands: 1, shape: 'hTwo',      shapes: ['hTwo', 'v', 'sideTwo'], zone: FRONT, motion: 'none' },
    'alpha-i': { hands: 1, shape: 'pinky',     shapes: ['pinky'],     zone: FRONT, motion: 'none', palm: 'front' },
    'alpha-j': { hands: 1, shape: 'pinky',     shapes: ['pinky'],     zone: FRONT, motion: 'tilt', palm: 'front' },
    'alpha-k': { hands: 1, shape: 'v',         shapes: ['v'],         zone: FRONT, motion: 'none', palm: 'front' },
    'alpha-l': { hands: 1, shape: 'lshape',    shapes: ['lshape'],    zone: FRONT, motion: 'none', palm: 'side' },
    'alpha-m': { hands: 1, shape: 'fist',      shapes: ['fist'],      zone: FRONT, motion: 'none', palm: 'side' },
    'alpha-n': { hands: 1, shape: 'fist',      shapes: ['fist'],      zone: FRONT, motion: 'none', palm: 'side' },
    'alpha-o': { hands: 1, shape: 'oval',      shapes: ['oval'],      zone: FRONT, motion: 'none', palm: 'side' },
    'alpha-p': { hands: 1, shape: 'pShape',   shapes: ['pShape', 'sidePoint'], zone: FRONT, motion: 'none' },
    'alpha-q': { hands: 1, shape: 'downPoint', shapes: ['downPoint'], zone: FRONT, motion: 'none' },
    'alpha-r': { hands: 1, shape: 'cross',     shapes: ['cross'],     zone: FRONT, motion: 'none', palm: 'front' },
    'alpha-s': { hands: 1, shape: 'fist',      shapes: ['fist'],      zone: FRONT, motion: 'none', palm: 'side' },
    'alpha-t': { hands: 1, shape: 'okF',       shapes: ['okF'],       zone: FRONT, motion: 'none', palm: 'front' },
    'alpha-u': { hands: 1, shape: 'twoUp',     shapes: ['twoUp'],     zone: FRONT, motion: 'none' },
    'alpha-v': { hands: 1, shape: 'v',         shapes: ['v'],         zone: FRONT, motion: 'none', palm: 'front' },
    'alpha-w': { hands: 1, shape: 'threeUp',   shapes: ['threeUp'],   zone: FRONT, motion: 'none', palm: 'front' },
    'alpha-x': { hands: 1, shape: 'hook',      shapes: ['hook'],      zone: FRONT, motion: 'none' },
    'alpha-y': { hands: 1, shape: 'thumbPinky', shapes: ['thumbPinky'], zone: FRONT, motion: 'none' },
    'alpha-z': { hands: 1, shape: 'point',     shapes: ['point'],     zone: FRONT, motion: 'shake', palm: 'front' }
  };
  Object.assign(SPECS, ALPHA_SPECS);

  // Letras reconhecidas melhor com a mão de PERFIL (palma de lado): curvas e polegar ficam visíveis
  const SIDE_VIEW_LETTERS = ['alpha-a', 'alpha-c', 'alpha-m', 'alpha-n', 'alpha-o', 'alpha-s'];
  const isSideLetter = id => SIDE_VIEW_LETTERS.includes(id);

  const ALPHA_MOTION_LABEL = {
    'alpha-j': 'Desenhe uma curva curta com o mindinho',
    'alpha-z': 'Desenhe um Z curto com o indicador'
  };

  const SHAPE_LABEL = {
    open: 'Mão aberta', spread: 'Mão aberta (dedos afastados)', fist: 'Punho fechado', thumbUp: 'Polegar para cima',
    point: 'Dedo indicador', gather: 'Dedos juntos pelas pontas', pinch: 'Pinça (dedos unidos)', cshape: 'Mão em C',
    flat: 'Dedos juntos e levemente curvados', curled: 'Dedos dobrados com as pontas na palma e polegar na base (como na imagem)', okF: 'Polegar e indicador em círculo, outros três dedos em pé', twoUp: 'Indicador e médio estendidos', sidePoint: 'Indicador para o lado', downPoint: 'Indicador para baixo',
    sideTwo: 'Dois dedos para o lado', hTwo: 'Indicador para cima e médio para o lado (como na imagem)', v: 'V com indicador e médio', lshape: 'L com polegar e indicador',
    pShape: 'P: indicador para o lado e médio para baixo',
    pinky: 'Só o mindinho estendido', cross: 'Indicador e médio cruzados', hook: 'Indicador em gancho', thumbPinky: 'Polegar e mindinho estendidos',
    outerTwo: 'Indicador e mindinho estendidos', threeUp: 'Três dedos estendidos', oval: 'Mão em O',
    none: 'outra forma'
  };
  // Orientação da mão (para onde apontar/girar), além de quais dedos mover.
  const SHAPE_ORIENT = {
    open: 'com os dedos juntos e a palma aberta',
    spread: 'com os dedos bem afastados',
    fist: 'com os dedos bem fechados',
    thumbUp: 'com o polegar apontando para cima',
    point: 'com o indicador apontando para cima',
    sidePoint: 'com o indicador apontando para o lado',
    downPoint: 'com o indicador apontando para baixo',
    hook: 'com o indicador curvado como um gancho',
    lshape: 'com o polegar apontando para o lado',
    pShape: 'com o indicador na horizontal e o médio apontando para baixo',
    sideTwo: 'com indicador e médio apontando para o lado',
    hTwo: 'com o indicador para cima e o médio para o lado',
    twoUp: 'com indicador e médio apontando para cima',
    v: 'com indicador e médio em V, apontando para cima',
    cross: 'com indicador e médio cruzados',
    threeUp: 'com os três dedos apontando para cima',
    pinky: 'com o mindinho apontando para cima',
    thumbPinky: 'com o polegar e o mindinho abertos',
    outerTwo: 'com indicador e mindinho estendidos',
    okF: 'com polegar e indicador formando um círculo',
    cshape: 'com a mão em C',
    oval: 'com a mão em O',
    gather: 'com as pontas dos dedos juntas',
    pinch: 'com os dedos em pinça',
    curled: 'com as pontas dos dedos na palma',
    flat: 'com os dedos juntos e estendidos'
  };
  // Correções para "quase acertou": o detector viu um formato vizinho do alvo.
  // Assim o coach não repete "ajuste a mão" sem dizer o que realmente falta.
  const SHAPE_NEAR_FIX = {
    open: {
      spread: 'junte os dedos, deixando a mão aberta e plana',
      flat: 'estenda bem os dedos, sem dobrar as pontas',
      fist: 'abra a mão e estenda todos os dedos',
      cshape: 'estenda os dedos, sem curvarlos'
    },
    spread: {
      open: 'afaste os dedos, abrindo bem a mão',
      flat: 'estenda e afaste os dedos'
    },
    fist: {
      open: 'feche bem os dedos na palma', spread: 'feche bem os dedos na palma',
      flat: 'dobre mais os dedos, fechando o punho', curled: 'aperte mais as pontas dos dedos na palma'
    },
    thumbUp: {
      fist: 'levante o polegar, apontando para cima',
      point: 'dobre o indicador e levante só o polegar'
    },
    point: {
      sidePoint: 'aponte o indicador para cima', downPoint: 'levante o indicador',
      hook: 'estenda a ponta do indicador, sem dobrar', lshape: 'dobre o polegar para dentro'
    },
    sidePoint: {
      point: 'aponte o indicador para o lado', downPoint: 'levante o indicador até ficar na horizontal'
    },
    downPoint: {
      point: 'aponte o indicador para baixo', sidePoint: 'abaixe o indicador'
    },
    hook: {
      point: 'dobre só a ponta do indicador, como um gancho'
    },
    lshape: {
      point: 'estenda o polegar para o lado', thumbUp: 'estenda também o indicador',
      fist: 'levante o polegar e o indicador'
    },
    pShape: {
      v: 'gire a mão: indicador na horizontal e médio para baixo',
      twoUp: 'gire a mão: indicador na horizontal e médio para baixo',
      sidePoint: 'estenda também o médio apontando para baixo',
      downPoint: 'aponte o indicador para o lado e estenda o médio',
      point: 'estenda o indicador para o lado e o médio para baixo',
      none: 'vire a mão: indicador na horizontal e médio para baixo'
    },
    sideTwo: {
      twoUp: 'aponte os dois dedos para o lado', v: 'junte e aponte os dois dedos para o lado',
      point: 'levante também o dedo médio'
    },
    hTwo: {
      twoUp: 'deixe o indicador para cima e o médio para o lado',
      v: 'aproxime os dedos e leve o médio para o lado', sideTwo: 'levante o indicador'
    },
    twoUp: {
      v: 'junte o indicador e o médio, sem separar os dedos',
      point: 'levante também o dedo médio, junto do indicador',
      threeUp: 'dobre o anelar e deixe só dois dedos'
    },
    v: {
      twoUp: 'afaste um pouco o indicador e o médio, formando um V',
      point: 'levante também o dedo médio',
      threeUp: 'dobre o anelar e deixe só dois dedos'
    },
    cross: {
      v: 'cruze o indicador e o médio', twoUp: 'cruze o indicador e o médio'
    },
    threeUp: {
      twoUp: 'levante também o anelar', v: 'junte os dedos e levante também o anelar',
      open: 'dobre o dedo mínimo'
    },
    pinky: {
      fist: 'levante o mindinho, mantendo os outros dedos fechados',
      thumbPinky: 'dobre o polegar'
    },
    thumbPinky: {
      fist: 'levante o polegar e o mindinho', pinky: 'levante também o polegar',
      thumbUp: 'levante também o mindinho'
    },
    outerTwo: {
      twoUp: 'use o indicador e o mindinho, não o médio', v: 'use o indicador e o mindinho',
      point: 'levante também o mindinho'
    },
    okF: {
      cshape: 'encoste o polegar no indicador e levante os outros três dedos',
      oval: 'levante os outros três dedos, deixando o círculo',
      fist: 'faça um círculo com o polegar e o indicador'
    },
    cshape: {
      open: 'curve os dedos formando um C', flat: 'curve os dedos formando um C',
      oval: 'abra um pouco o C, sem fechar o círculo'
    },
    oval: {
      cshape: 'junte as pontas dos dedos, fechando o O',
      fist: 'aproxime as pontas dos dedos do polegar'
    },
    gather: {
      open: 'junte as pontas dos dedos', spread: 'junte as pontas dos dedos',
      pinch: 'encoste mais as pontas dos dedos'
    },
    pinch: {
      gather: 'aproxime mais as pontas, em pinça', open: 'junte o polegar e o indicador'
    },
    curled: {
      fist: 'abaixe o polegar até a base dos dedos, atravessado na frente da palma',
      flat: 'dobre mais as pontas dos dedos até tocar a palma',
      cshape: 'feche mais os dedos, até as pontas tocarem a palma',
      oval: 'encoste as pontas dos dedos na palma, sem fechar o círculo',
      open: 'feche os dedos, com as pontas apoiadas na palma',
      spread: 'junte e dobre os dedos, com as pontas na palma',
      gather: 'dobre as pontas dos dedos até a palma',
      pinch: 'dobre as pontas dos dedos até a palma'
    },
    flat: {
      open: 'junte os dedos e dobre um pouco as pontas',
      spread: 'junte os dedos e dobre um pouco as pontas',
      curled: 'estenda um pouco mais os dedos'
    }
  };
  const SHAPE_ICON = {
    open: 'hand-palm', spread: 'hand-palm', fist: 'hand-fist', thumbUp: 'thumbs-up',
    point: 'hand-pointing', gather: 'hand-grabbing', pinch: 'hand-grabbing', cshape: 'hand',
    pShape: 'hand-pointing',
    none: 'hand'
  };
  const ZONE_LABEL = {
    sideFace: 'Ao lado do rosto', shoulder: 'Na frente do ombro', mouth: 'Perto da boca',
    chest: 'No peito', chestBoth: 'À frente do peito (duas mãos)', front: 'À frente do corpo'
  };
  const MOTION_LABEL = {
    'shake|flex': 'Balançar a mão (ou dobrar os dedos)', 'flex|shake': 'Dobrar os dedos (ou balançar a mão)',
    'shake|tilt': 'Balançar / girar os punhos', shake: 'Balançar de um lado para o outro',
    nod: 'Descer e subir 2 vezes', circle: 'Fazer um círculo pequeno', away: 'Levar para frente e para baixo',
    toward: 'Aproximar as mãos do peito',
    tap: 'Tocar 2 vezes (ir e voltar)', tilt: 'Inclinar / girar o pulso', any: 'Pequeno movimento para frente',
    none: 'Segurar parado'
  };
  const PALM_LABEL = {
    front: 'Palma para a câmera', back: 'Dorso para a câmera', side: 'Palma de lado', up: 'Palma para cima', down: 'Palma para baixo', in: 'Palma voltada para o corpo'
  };
  const PALM_HINT = {
    front: 'palma da mão voltada para a câmera', back: 'dorso da mão voltado para a câmera',
    side: 'a mão de perfil para a câmera (palma de lado, como se mostrasse o contorno da letra)', in: 'palma voltada para o seu corpo', up: 'palma para cima'
  };

  const CONN = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
                [9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  const TIPS = [8, 12, 16, 20], PIPS = [6, 10, 14, 18], MCPS = [5, 9, 13, 17], DIPS = [7, 11, 15, 19];
  const FINGER_COLORS = ['#fbbf24', '#38bdf8', '#34d399', '#a78bfa', '#fb7185'];
  const FINGER_NAMES = ['Polegar', 'Indicador', 'Médio', 'Anelar', 'Mínimo'];

  const WINDOW_MS = 1900;
  const HOLD_REQ_MS = 750;
  const GRACE_MS = 260;

  /* ---------- Suavização Temporal (Filtro EMA multi-mão) ---------- */
  class LandmarkSmoother {
    constructor(alpha = 0.48) {
      this.alpha = alpha;
      this.prevHands = [];
    }

    reset() {
      this.prevHands = [];
    }

    smoothMulti(handsLm) {
      if (!handsLm || !handsLm.length) {
        this.prevHands = [];
        return [];
      }
      const nextPrev = [];
      const usedPrev = new Set();

      const smoothed = handsLm.map(lm => {
        // Associa com a mão anterior mais próxima pelo pulso (ponto 0)
        let bestIdx = -1, bestDist = 0.28;
        for (let i = 0; i < this.prevHands.length; i++) {
          if (usedPrev.has(i)) continue;
          const prevW = this.prevHands[i][0];
          const d = Math.hypot(lm[0].x - prevW.x, lm[0].y - prevW.y);
          if (d < bestDist) { bestDist = d; bestIdx = i; }
        }

        let out;
        if (bestIdx >= 0) {
          usedPrev.add(bestIdx);
          const prev = this.prevHands[bestIdx];
          const a = this.alpha;
          out = lm.map((p, k) => ({
            x: a * p.x + (1 - a) * prev[k].x,
            y: a * p.y + (1 - a) * prev[k].y,
            z: a * (p.z || 0) + (1 - a) * (prev[k].z || 0)
          }));
        } else {
          out = lm.map(p => ({ x: p.x, y: p.y, z: p.z || 0 }));
        }
        nextPrev.push(out);
        return out;
      });

      this.prevHands = nextPrev;
      return smoothed;
    }
  }

  /* ---------- Carregamento do MediaPipe Hands ---------- */
  // Modelo leve + envio/step limitados evitam travamento quando as mãos aparecem
  const MIN_HAND_SEND_MS = 70;
  const HAND_STEP_MS = 45;
  const HAND_DRAW_MS = 45;
  let handsInst = null, handsLoading = null, session = null;

  function prepareCanvas(s, canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
    const cssW = Math.max(320, (rect && rect.width) || s.W);
    const scale = Math.max(2, Math.min(3, (cssW / s.W) * dpr));
    canvas.width = Math.round(s.W * scale);
    canvas.height = Math.round(s.H * scale);
    s.scale = scale;
    s.ctx = canvas.getContext('2d');
    s.ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function ensureHands() {
    if (handsInst) return Promise.resolve(handsInst);
    if (typeof Hands === 'undefined')
      return Promise.reject(new Error('A biblioteca MediaPipe Hands não carregou. Verifique a internet.'));
    if (!handsLoading) {
      handsLoading = (async () => {
        const h = new Hands({ locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${f}` });
        h.setOptions({
          maxNumHands: 2,
          modelComplexity: 0,
          minDetectionConfidence: 0.6,
          minTrackingConfidence: 0.55
        });
        h.onResults(r => { if (session) session.onResults(r); });
        await h.initialize();
        handsInst = h;
        return h;
      })().catch(e => { handsLoading = null; throw e; });
    }
    return handsLoading;
  }

  /* ---------- Geometria usada apenas para posicionar as zonas-alvo ---------- */
  function geometry(W, H) {
    const R = 0.13 * H, fx = W / 2, fy = 0.28 * H;
    return { W, H, R, fx, fy, mouth: { x: fx, y: fy + 0.55 * R }, shoulderY: fy + 2.05 * R, chestY: 0.7 * H };
  }

  // Área de detecção ampliada: os círculos-alvo ficam maiores (visual e reconhecimento)
  const ZONE_SCALE = 1.4;
  function zonesFor(name, g) {
    return zonesRaw(name, g).map(z => ({ ...z, r: z.r * ZONE_SCALE }));
  }
  function zonesRaw(name, g) {
    const R = g.R;
    switch (name) {
      case 'sideFace': return [{ x: g.fx - 1.9 * R, y: g.fy, r: 1.05 * R }, { x: g.fx + 1.9 * R, y: g.fy, r: 1.05 * R }];
      case 'shoulder': return [{ x: g.fx - 2.3 * R, y: g.shoulderY, r: 1.1 * R }, { x: g.fx + 2.3 * R, y: g.shoulderY, r: 1.1 * R }];
      case 'mouth':    return [{ x: g.fx, y: g.fy + 0.55 * R, r: 1.0 * R }];
      // Alvo do peito ampliado para cima: alcança tanto o centro quanto a parte alta do peito.
      case 'chest':    return [{ x: g.fx, y: g.chestY - 0.35 * R, r: 1.6 * R }];
      case 'chestBoth': return [{ x: g.fx - 1.0 * R, y: g.chestY, r: 1.15 * R }, { x: g.fx + 1.0 * R, y: g.chestY, r: 1.15 * R }];
      case 'front':    return [{ x: g.fx + 3 * R, y: g.chestY + 0.1 * R, r: 1.35 * R }];
      default:         return [];
    }
  }

  /* ---------- Leitura da forma da mão (escala normalizada + ângulos vetoriais) ---------- */
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function getFingerAngle(a, b, c) {
    const ab = { x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) };
    const cb = { x: c.x - b.x, y: c.y - b.y, z: (c.z || 0) - (b.z || 0) };
    const dot = ab.x * cb.x + ab.y * cb.y + ab.z * cb.z;
    const mag = Math.hypot(ab.x, ab.y, ab.z) * Math.hypot(cb.x, cb.y, cb.z);
    if (!mag) return 0;
    return Math.acos(Math.min(1, Math.max(-1, dot / mag))) * (180 / Math.PI);
  }

  function features(lm, W, H, prevName) {
    // Coordenadas em pixels espelhados (z escalado proporcionalmente à largura)
    const P3 = i => ({ x: (1 - lm[i].x) * W, y: lm[i].y * H, z: (lm[i].z || 0) * W });
    const pts = Array.from({ length: 21 }, (_, i) => P3(i));
    const w = pts[0];
    const palm = Math.max(1, dist(w, pts[9]));
    const palmCenter = {
      x: (pts[0].x + pts[5].x + pts[9].x + pts[13].x + pts[17].x) / 5,
      y: (pts[0].y + pts[5].y + pts[9].y + pts[13].y + pts[17].y) / 5
    };

    const tipR = TIPS.map(i => dist(pts[i], w) / palm);
    const pipR = PIPS.map(i => dist(pts[i], w) / palm);
    const angles = TIPS.map((tip, idx) => getFingerAngle(pts[MCPS[idx]], pts[PIPS[idx]], pts[tip]));
    const curl = angles.map(a => Math.max(0, Math.min(1, (178 - a) / 105)));

    // Combina ângulo articular (independente de rotação) com razão de distância ao pulso
    const ext = angles.map((ang, i) =>
      (ang > 148 && tipR[i] > pipR[i] * 1.02) ||
      (ang > 134 && tipR[i] > pipR[i] * 1.12 && tipR[i] > (i === 3 ? 1.22 : 1.45))
    );

    const avgTip = tipR.reduce((a, b) => a + b, 0) / 4;
    const avgCurl = curl.reduce((a, b) => a + b, 0) / 4;
    const thumbAngle = getFingerAngle(pts[2], pts[3], pts[4]);
    const thumbOutDist = dist(pts[4], pts[17]) / palm;
    const thumbPalmDist = dist(pts[4], palmCenter) / palm;
    const thumbOut = thumbOutDist > 1.08;
    const thumbUp = thumbOut && thumbAngle > 132 && pts[4].y < pts[2].y - 0.30 * palm;
    const tipCluster = TIPS.reduce((a, i) => a + dist(pts[i], pts[4]) / palm, 0) / 4;
    // “Juntar os dedos” tem dedos ainda bastante estendidos; o O/fistão têm os dedos bem dobrados
    const gather = tipCluster < 0.84 && avgTip > 1.02 && avgCurl < 0.5;

    // Abertura entre os dedos (graus entre as direções dos dedos)
    const dirs = MCPS.map((m, i) => ({ x: pts[TIPS[i]].x - pts[m].x, y: pts[TIPS[i]].y - pts[m].y }));
    let spreadSum = 0, spreadN = 0;
    for (let i = 0; i < 3; i++) {
      const a = dirs[i], b = dirs[i + 1];
      const ma = Math.hypot(a.x, a.y) || 1, mb = Math.hypot(b.x, b.y) || 1;
      const dot = (a.x * b.x + a.y * b.y) / (ma * mb);
      spreadSum += Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
      spreadN++;
    }
    const spreadDeg = spreadSum / Math.max(1, spreadN);
    const tipSpread = dist(pts[8], pts[20]) / palm;
    const pairAngle = (a, b) => {
      const ma = Math.hypot(a.x, a.y) || 1, mb = Math.hypot(b.x, b.y) || 1;
      return Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / (ma * mb)))) * 180 / Math.PI;
    };
    const spreadIdxMid = pairAngle(dirs[0], dirs[1]);
    const nExt = ext.filter(Boolean).length;
    const only = k => ext[k] && ext.every((v, i) => i === k || !v);
    const onlyTwo = (a, b) => ext[a] && ext[b] && ext.every((v, i) => i === a || i === b || !v);
    const thumbIndexLocal = dist(pts[4], pts[8]) / palm;
    const tipGapIdxMid = dist(pts[8], pts[12]) / palm;
    const idxSide = Math.abs(pts[8].x - pts[5].x) > Math.abs(pts[8].y - pts[5].y) * 0.85;

    // Configurações adicionais do alfabeto manual
    const sidePoint = only(0) && idxSide && tipR[0] > 1.35;
    // Q: só o indicador estendido apontando para BAIXO (vertical dominante, ponta abaixo da base do dedo)
    const idxDy = pts[8].y - pts[5].y, idxDx = Math.abs(pts[8].x - pts[5].x);
    const downPoint = only(0) && idxDy > 0.5 * palm && idxDy > idxDx * 0.9 && tipR[0] > 1.15;
    const sideTwo = onlyTwo(0, 1) && idxSide;
    // H (como na imagem de referência): indicador em pé e médio estendido para o lado,
    // com anelar, mínimo e polegar dobrados.
    const idxUp = pts[8].y < pts[5].y - 0.5 * palm && Math.abs(pts[8].x - pts[5].x) < Math.abs(pts[8].y - pts[5].y) * 0.9;
    const midSide = Math.abs(pts[12].x - pts[9].x) > 0.45 * palm;
    const hShape = onlyTwo(0, 1) && idxUp && midSide && spreadIdxMid > 35 && tipGapIdxMid > 0.55;
    // R: pontas realmente CRUZADAS (no eixo lateral da mão, a ponta do indicador passa para o lado do médio).
    // Sem esse teste, o U (dois dedos juntos) era lido como R.
    const latAxis = { x: pts[5].x - pts[9].x, y: pts[5].y - pts[9].y };
    const latMag = Math.hypot(latAxis.x, latAxis.y) || 1;
    const tipLat = ((pts[8].x - pts[12].x) * latAxis.x + (pts[8].y - pts[12].y) * latAxis.y) / latMag / palm;
    const cross = onlyTwo(0, 1) && tipGapIdxMid < 0.45 && tipLat < 0.06;
    const othersCurl = (curl[1] + curl[2] + curl[3]) / 3;
    // X: indicador em gancho (meio dobrado) com os outros dedos fechados. Limites mais tolerantes que antes
    // (qualquer orientação da mão; ângulo 60–152°; alcance até 1.6) para não cair em C, E ou punho.
    const hook = !ext[0] && angles[0] > 60 && angles[0] < 152 && tipR[0] > 0.8 && tipR[0] < 1.6 &&
      !ext[1] && !ext[2] && !ext[3] && othersCurl > 0.68 && curl[0] < othersCurl - 0.12 && curl[0] > 0.12;
    // C: os quatro dedos curvados de forma parecida e abertura clara entre polegar e indicador (vale de frente e de perfil)
    const curlSpan = Math.max(...curl) - Math.min(...curl);
    // E (como na imagem de exemplo): quatro dedos dobrados com as pontas apoiadas
    // na palma, polegar atravessado na parte baixa — nem levantado como no A,
    // nem alto sobre os dedos como no S.
    const dipAng = DIPS.map((d, i) => getFingerAngle(pts[PIPS[i]], pts[d], pts[TIPS[i]]));
    const avgDip = dipAng.reduce((a, b) => a + b, 0) / 4;
    const tipAvgY = (pts[8].y + pts[12].y + pts[16].y + pts[20].y) / 4;
    const thumbAtBase = pts[4].y > tipAvgY - 0.15 * palm;
    // Polegar erguido (A/S) não é E. No E o polegar fica atravessado na parte
    // baixa da palma, então perto do centro dela; no A ele sobe estendido ao
    // lado do indicador, e no S fica mais alto, sobre os dedos.
    const thumbLowAcross = thumbPalmDist < 0.42 && pts[4].y > palmCenter.y - 0.26 * palm;
    const thumbRaised = pts[4].y < pts[2].y - 0.15 * palm && !thumbLowAcross;
    // Histerese: se o quadro anterior já era E, aceita variações maiores sem piscar.
    const stickyE = prevName === 'curled';
    const eLike = nExt === 0 &&
      avgCurl >= (stickyE ? 0.42 : 0.48) && avgCurl <= 1 &&
      curlSpan < (stickyE ? 0.7 : 0.62) &&
      avgDip < (stickyE ? 165 : 155) &&
      avgTip > (stickyE ? 0.42 : 0.48) && avgTip < 1.35 &&
      tipCluster < (stickyE ? 0.95 : 0.9) &&
      thumbOutDist < (stickyE ? 1.25 : 1.15) &&
      thumbAtBase && !thumbRaised;
    // F (sinal de “OK”): polegar e indicador unidos em círculo; médio, anelar e mínimo estendidos
    const upCurl = Math.max(curl[1], curl[2], curl[3]);
    const fShape = (curl[1] + curl[2] + curl[3]) / 3 < 0.25 && upCurl < 0.4 && thumbIndexLocal < 0.5 &&
      (ext[1] || ext[2] || ext[3]) && tipR[1] > 1.3;
    // C: dedos curvados mas ainda longe da palma e com abertura clara para o polegar.
    // (Antes o E era confundido com C porque este teste vinha primeiro e era frouxo.)
    const cLike = avgCurl > 0.2 && avgCurl < 0.72 && curlSpan < 0.5 &&
      thumbIndexLocal >= 0.72 && thumbIndexLocal <= 1.6 && tipCluster >= 0.65;
    const lShape = only(0) && thumbOut && thumbIndexLocal > 1.25;
    const pinkyShape = only(3);
    // Y: polegar e mindinho estendidos (polegar bem afastado do indicador); indicador, médio e anelar fechados
    // Critérios mais robustos (não dependem só de “só o mindinho estendido”) + histerese:
    // se o quadro anterior já era Y, os limiares ficam mais tolerantes para não piscar.
    const sticky = prevName === 'thumbPinky';
    const thumbIdxMcp = dist(pts[4], pts[5]) / palm;
    const thumbPinkySpan = dist(pts[4], pts[20]) / palm;
    const thumbPinkyDeg = pairAngle(
      { x: pts[4].x - w.x, y: pts[4].y - w.y }, { x: pts[20].x - w.x, y: pts[20].y - w.y });
    const pinkyOpen = ext[3] || (curl[3] < (sticky ? 0.48 : 0.36) && tipR[3] > pipR[3] && tipR[3] > (sticky ? 1.12 : 1.2));
    const foldedAt = i => !ext[i] && (curl[i] > (sticky ? 0.3 : 0.4) || tipR[i] < (sticky ? 1.35 : 1.25));
    const othersFolded = foldedAt(0) && foldedAt(1) && foldedAt(2);
    const thumbExtY = (thumbIdxMcp > (sticky ? 0.7 : 0.85) || thumbOut) &&
      thumbAngle > (sticky ? 100 : 112) && thumbPinkySpan > (sticky ? 1.1 : 1.3) && thumbPinkyDeg > (sticky ? 35 : 45);
    const thumbPinky = (pinkyOpen && othersFolded && thumbExtY) ||
      (only(3) && thumbOut && thumbAngle > 118 && thumbIndexLocal > 0.85);
    // F/U mantêm indicador e médio juntos; V/K/P abrem a ponta dos dedos
    const twoUp = onlyTwo(0, 1) && tipGapIdxMid < 0.55 && spreadIdxMid < 28;
    const vShape = onlyTwo(0, 1) && (tipGapIdxMid >= 0.55 || spreadIdxMid >= 28);
    const threeUp = ext[0] && ext[1] && ext[2] && !ext[3];
    const outerTwo = onlyTwo(0, 3);
    // P (K girado): indicador quase horizontal e médio apontando para baixo.
    // Usa a largura entre os MCPs como escala, porque com a mão de lado o pulso
    // pode ser mal localizado e a distância pulso→MCP do médio fica inválida.
    const mcpSpan = Math.max(1, dist(pts[5], pts[17]));
    const idxVecP = { x: pts[8].x - pts[5].x, y: pts[8].y - pts[5].y };
    const midVecP = { x: pts[12].x - pts[9].x, y: pts[12].y - pts[9].y };
    const idxLenP = Math.hypot(idxVecP.x, idxVecP.y) / mcpSpan;
    const midLenP = Math.hypot(midVecP.x, midVecP.y) / mcpSpan;
    const idxAngP = Math.atan2(idxVecP.y, idxVecP.x) * 180 / Math.PI;
    const midAngP = Math.atan2(midVecP.y, midVecP.x) * 180 / Math.PI;
    const pShape = idxLenP > 0.6 && midLenP > 0.6 &&
      Math.abs(idxAngP) < 35 && midAngP > 10 && midAngP < 170;
    // O: pontas dos dedos convergem para o polegar; E: dedos dobrados, mas longe do polegar
    const oval = tipCluster < 0.58 && avgCurl > 0.4 && avgCurl <= 0.88 && nExt <= 1;
    const flat = nExt === 0 && avgCurl >= 0.42 && avgCurl <= 0.88 && tipCluster > 0.55;
    const fistLike = nExt === 0 && avgCurl > 0.82;

    // Orientação aproximada da palma (normal do plano da palma em 3D)
    const v1 = { x: pts[5].x - pts[0].x, y: pts[5].y - pts[0].y, z: pts[5].z - pts[0].z };
    const v2 = { x: pts[17].x - pts[0].x, y: pts[17].y - pts[0].y, z: pts[17].z - pts[0].z };
    const n = {
      x: v1.y * v2.z - v1.z * v2.y,
      y: v1.z * v2.x - v1.x * v2.z,
      z: v1.x * v2.y - v1.y * v2.x
    };
    const nMag = Math.hypot(n.x, n.y, n.z) || 1;
    const nz = n.z / nMag, ny = n.y / nMag;
    let palmFace = 'side';
    if (Math.abs(nz) > 0.55) palmFace = nz > 0 ? 'front' : 'back';
    else if (Math.abs(ny) > 0.6) palmFace = ny > 0 ? 'down' : 'up';

    const center = palmCenter;

    const f = {
      ext, angles, curl, avgCurl, tipR, pipR, avgTip, thumbAngle, thumbOut, thumbUp, gather,
      spreadDeg, tipSpread, spreadIdxMid, tipGapIdxMid, tipCluster, palmFace, center,
      sidePoint, downPoint, thumbPinky, pinkyOpen, othersFolded, thumbExtY, thumbIdxMcp, sideTwo, hShape, cross, hook, cLike, eLike, fShape, avgDip, lShape, pinkyShape, twoUp, vShape, threeUp, outerTwo, pShape, oval, flat, fistLike,
      idx: pts[8], palm, palmWidth: dist(pts[5], pts[17]) / palm,
      angle: Math.atan2(pts[9].y - w.y, pts[9].x - w.x),
      thumbIndex: thumbIndexLocal,
      pts
    };
    f.name = nameShape(f);
    return f;
  }

  function nameShape(f) {
    const n = f.ext.filter(Boolean).length;
    if (f.thumbPinky) return 'thumbPinky';
    if (f.fShape) return 'okF';
    if (f.hook) return 'hook';
    if (f.pShape) return 'pShape';
    if (f.cLike) return 'cshape';
    if (f.eLike) return 'curled';
    if (f.thumbUp && n <= 1 && !f.ext[1] && f.tipCluster > 0.55) return 'thumbUp';
    if (f.cross) return 'cross';
    if (f.downPoint) return 'downPoint';
    if (f.lShape) return 'lshape';
    if (f.sideTwo) return 'sideTwo';
    if (f.hShape) return 'hTwo';
    if (f.sidePoint) return 'sidePoint';
    if (f.outerTwo) return 'outerTwo';
    if (f.vShape) return 'v';
    if (f.twoUp) return 'twoUp';
    if (f.threeUp) return 'threeUp';
    if (f.thumbPinky) return 'thumbPinky';
    if (f.pinkyShape) return 'pinky';
    if (f.oval) return 'oval';
    if (f.gather) return f.thumbIndex < 0.35 ? 'pinch' : 'gather';
    if (n === 4) return (f.spreadDeg > 12 || f.tipSpread > 1.7) ? 'spread' : 'open';
    if (f.fistLike) return 'fist';
    if (f.flat) return 'flat';
    if (f.avgTip > 1.02 && f.avgTip < 1.85 && f.thumbIndex > 0.5 && n >= 1 && n <= 3 &&
      Math.max(...f.curl) - Math.min(...f.curl) < 0.6) return 'cshape';
    if (n === 0) return f.flat ? 'flat' : 'fist';
    if (f.ext[0] && !f.ext[1] && !f.ext[2] && !f.ext[3] && f.tipR[0] > 1.5) return 'point';
    return 'none';
  }

  const shapeMatches = (spec, name) => (spec.shapes || [spec.shape]).includes(name);
  const palmMatches = (spec, face) => !spec.palm || spec.palm === face;
  const refPoint = (f, shape) => (['point', 'sidePoint', 'downPoint', 'hook', 'pinky'].includes(shape) ? f.idx : f.center);
  const inZone = (p, z) => dist(p, z) <= z.r;

  /* ---------- Testes de movimento (histórico da última ~1,9 s) ---------- */
  function zigzag(vals, amp) {
    let dir = 0, ext = vals[0], cnt = 0;
    for (const v of vals) {
      if (dir === 0) { if (v - ext > amp) { dir = 1; ext = v; } else if (ext - v > amp) { dir = -1; ext = v; } }
      else if (dir === 1) { if (v > ext) ext = v; else if (ext - v > amp) { dir = -1; cnt++; ext = v; } }
      else { if (v < ext) ext = v; else if (v - ext > amp) { dir = 1; cnt++; ext = v; } }
    }
    return cnt;
  }
  function unwrapRange(angles) {
    let acc = 0, min = 0, max = 0, sweep = 0;
    for (let i = 1; i < angles.length; i++) {
      let d = angles[i] - angles[i - 1];
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      acc += d; sweep += d; min = Math.min(min, acc); max = Math.max(max, acc);
    }
    return { range: max - min, sweep };
  }
  const MOTION_TESTS = {
    shake: (h, g) => zigzag(h.map(p => p.x), 0.022 * g.H) >= 2,
    nod:   (h, g) => zigzag(h.map(p => p.y), 0.022 * g.H) >= 2,
    flex:  h => zigzag(h.map(p => p.open), 0.16) >= 2,
    tilt:  h => unwrapRange(h.map(p => p.ang)).range >= 0.35,
    tap:   (h, g) => zigzag(h.map(p => Math.hypot(p.x - g.mouth.x, p.y - g.mouth.y)), 0.014 * g.H) >= 2,
    circle: (h, g) => {
      const cx = h.reduce((a, p) => a + p.x, 0) / h.length, cy = h.reduce((a, p) => a + p.y, 0) / h.length;
      const sweep = unwrapRange(h.map(p => Math.atan2(p.y - cy, p.x - cx))).sweep;
      const r = h.reduce((a, p) => a + Math.hypot(p.x - cx, p.y - cy), 0) / h.length;
      return Math.abs(sweep) >= 1.1 * Math.PI && r >= 0.018 * g.H;
    },
    away: (h, g) => {
      const i = h.findIndex(p => p.zone);
      if (i < 0) return false;
      const y0 = h[i].y;
      let maxY = y0;
      for (let k = i; k < h.length; k++) maxY = Math.max(maxY, h[k].y);
      return maxY - y0 >= 0.05 * g.H && h[h.length - 1].y - y0 >= 0.035 * g.H;
    },
    // As duas mãos unidas se deslocam em direção ao peito (distância diminui).
    toward: (h, g) => {
      const i = h.findIndex(p => p.zone);
      if (i < 0) return false;
      const d = p => Math.hypot(p.x - g.fx, p.y - g.chestY);
      const d0 = d(h[i]);
      let minD = d0;
      for (let k = i; k < h.length; k++) minD = Math.min(minD, d(h[k]));
      return d0 - minD >= 0.05 * g.H;
    },
    any: (h, g) => {
      let len = 0;
      for (let i = 1; i < h.length; i++) len += Math.hypot(h[i].x - h[i - 1].x, h[i].y - h[i - 1].y);
      return len >= 0.035 * g.H;
    }
  };
  const checkMotion = (motion, hist, g) =>
    hist && hist.length >= 4 && motion.split('|').some(m => MOTION_TESTS[m] && MOTION_TESTS[m](hist, g));

  /* Medidor contínuo de movimento (0..1) para a barra da etapa 3 */
  function motionMeter(motion, hist, g) {
    if (!hist || hist.length < 4) return 0;
    const parts = motion.split('|');
    let best = 0;
    for (const m of parts) {
      let v = 0;
      if (m === 'shake') v = zigzag(hist.map(p => p.x), 0.022 * g.H) / 2;
      else if (m === 'nod') v = zigzag(hist.map(p => p.y), 0.022 * g.H) / 2;
      else if (m === 'flex') v = zigzag(hist.map(p => p.open), 0.16) / 2;
      else if (m === 'tap') v = zigzag(hist.map(p => Math.hypot(p.x - g.mouth.x, p.y - g.mouth.y)), 0.014 * g.H) / 2;
      else if (m === 'tilt') v = unwrapRange(hist.map(p => p.ang)).range / 0.5;
      else if (m === 'circle') {
        const cx = hist.reduce((a, p) => a + p.x, 0) / hist.length;
        const cy = hist.reduce((a, p) => a + p.y, 0) / hist.length;
        v = Math.abs(unwrapRange(hist.map(p => Math.atan2(p.y - cy, p.x - cx))).sweep) / (1.4 * Math.PI);
      } else if (m === 'away') {
        const i = hist.findIndex(p => p.zone);
        if (i >= 0) v = (Math.max(...hist.slice(i).map(p => p.y)) - hist[i].y) / (0.065 * g.H);
      } else if (m === 'toward') {
        const i = hist.findIndex(p => p.zone);
        if (i >= 0) {
          const d = p => Math.hypot(p.x - g.fx, p.y - g.chestY);
          const d0 = d(hist[i]);
          const minD = Math.min(...hist.slice(i).map(d));
          v = (d0 - minD) / (0.065 * g.H);
        }
      } else if (m === 'any') {
        let len = 0;
        for (let i = 1; i < hist.length; i++) len += Math.hypot(hist[i].x - hist[i - 1].x, hist[i].y - hist[i - 1].y);
        v = len / (0.05 * g.H);
      }
      best = Math.max(best, Math.min(1, Math.max(0, v)));
    }
    return best;
  }

  /* ---------- Coach analítico de mãos: mede o gesto e diz o que ajustar ---------- */
  const FINGER_EXPECT = {
    open: [1, 1, 1, 1], spread: [1, 1, 1, 1], gather: [1, 1, 1, 1], pinch: [1, 1, 1, 1],
    fist: [0, 0, 0, 0], thumbUp: [0, 0, 0, 0], point: [1, 0, 0, 0], sidePoint: [1, 0, 0, 0],
    downPoint: [1, 0, 0, 0], hook: [1, 0, 0, 0], lshape: [1, 0, 0, 0],
    sideTwo: [1, 1, 0, 0], hTwo: [1, 1, 0, 0], twoUp: [1, 1, 0, 0], v: [1, 1, 0, 0], cross: [1, 1, 0, 0],
    threeUp: [1, 1, 1, 0], pinky: [0, 0, 0, 1], thumbPinky: [0, 0, 0, 1], outerTwo: [1, 0, 0, 1],
    pShape: [1, 1, 0, 0],
    okF: [0, 1, 1, 1], cshape: [0, 0, 0, 0], curled: [0, 0, 0, 0], oval: [0, 0, 0, 0], flat: [0, 0, 0, 0]
  };
  const listPt = arr => arr.length <= 1 ? (arr[0] || '') : arr.slice(0, -1).join(', ') + ' e ' + arr[arr.length - 1];

  function nearMissAdvice(spec, f) {
    const got = f && f.name;
    if (!got || got === spec.shape) return '';
    const fix = SHAPE_NEAR_FIX[spec.shape] && SHAPE_NEAR_FIX[spec.shape][got];
    if (!fix) return '';
    return `Quase! ${fix.charAt(0).toUpperCase()}${fix.slice(1)}.`;
  }

  function fingerAdvice(spec, f) {
    if (!f) return '';
    const near = nearMissAdvice(spec, f);
    if (near) return near;
    const want = FINGER_EXPECT[spec.shape];
    if (!want || !f.ext) return '';
    const up = [], down = [];
    want.forEach((v, i) => {
      if (v && !f.ext[i]) up.push(`o ${FINGER_NAMES[i + 1].toLowerCase()}`);
      if (!v && f.ext[i]) down.push(`o ${FINGER_NAMES[i + 1].toLowerCase()}`);
    });
    // Polegar tem regras próprias conforme a configuração-alvo
    let thumbHinted = false, thumbMove = '';
    if (spec.shape === 'thumbUp' && !f.thumbUp) { up.push('o polegar'); thumbHinted = true; }
    else if (spec.shape === 'lshape' && !f.thumbOut) { up.push('o polegar para o lado'); thumbHinted = true; }
    else if (spec.shape === 'curled' && (f.thumbOut || f.thumbUp)) thumbMove = 'abaixe o polegar até a base dos dedos';
    else if ((spec.shape === 'okF') && f.thumbIndex > 0.5) up.push('o polegar até encostar no indicador');
    else if (spec.shape === 'thumbPinky' && !f.thumbPinky) up.push('o polegar bem afastado e o mindinho');
    const parts = [];
    if (up.length) parts.push(`estenda ${listPt(up)}`);
    if (down.length) parts.push(`dobre ${listPt(down)}`);
    if (thumbMove) parts.push(thumbMove);
    const orient = thumbHinted ? '' : (SHAPE_ORIENT[spec.shape] || '');
    if (parts.length) return `Ajuste a mão: ${parts.join(' e ')}${orient ? `, ${orient}` : ''}.`;
    // Dedos já estão certos: o que falta é a orientação da mão.
    return orient ? `Deixe a mão ${orient}.` : '';
  }

  function zoneAdvice(spec, f, s) {
    if (!f || !s.zones || !s.zones.length) return '';
    const rp = refPoint(f, spec.shape);
    let best = null, bd = Infinity;
    for (const z of s.zones) { const d = dist(rp, z); if (d < bd) { bd = d; best = z; } }
    if (!best || bd <= best.r) return '';
    const dx = best.x - rp.x, dy = best.y - rp.y;
    const far = bd > best.r * 2;
    const label = (ZONE_LABEL[spec.zone] || 'o alvo').toLowerCase();
    const dirs = [];
    if (Math.abs(dx) > 0.3 * best.r) dirs.push(dx > 0 ? 'para a direita' : 'para a esquerda');
    if (Math.abs(dy) > 0.3 * best.r) dirs.push(dy > 0 ? 'para baixo' : 'para cima');

    // Nas zonas laterais (rosto/ombro), o erro mais comum é manter a mão
    // na frente do tronco: peça explicitamente para afastá-la para o lado.
    if ((spec.zone === 'sideFace' || spec.zone === 'shoulder') && s.g) {
      const targetOut = Math.abs(best.x - s.g.fx);
      const handOut = Math.abs(rp.x - s.g.fx);
      if (handOut < targetOut - best.r * 0.5) {
        const vert = Math.abs(dy) > 0.5 * best.r ? (dy > 0 ? ' e desça um pouco' : ' e suba um pouco') : '';
        return `Afaste a mão para o lado, longe do corpo${vert}, até ficar ${label}.`;
      }
    }

    if (!dirs.length) return `Mova a mão até ficar ${label}.`;
    return `Leve a mão ${far ? 'bem ' : ''}${dirs.join(' e ')} até ficar ${label}.`;
  }

  function palmAdvice(spec, f) {
    if (!spec.palm || !f || f.palmFace === spec.palm) return '';
    if (spec.palmHint) return `Ajuste a mão: ${spec.palmHint}.`;
    return `Gire o pulso: ${PALM_HINT[spec.palm]}.`;
  }

  function motionAdvice(spec, s, g) {
    if (spec.motion === 'none') return '';
    const parts = spec.motion.split('|');
    const v = Math.max(motionMeter(spec.motion, s.hist, g), motionMeter(spec.motion, s.histB, g));
    const pct = Math.round(v * 10) * 10; // quantizado: a frase não muda a cada quadro
    const reversals = fn => Math.max(
      zigzag(s.hist.map(fn), 0.022 * g.H), zigzag((s.histB || []).map(fn), 0.022 * g.H));
    if (parts.includes('shake')) return `Balançe mais a mão: fez ${reversals(p => p.x)} de 2 movimentos.`;
    if (parts.includes('nod')) return `Balance mais a mão para cima e para baixo: ${reversals(p => p.y)} de 2 movimentos.`;
    if (parts.includes('flex')) return `Dobra e estende mais os dedos: ${pct}% do movimento.`;
    if (parts.includes('tap')) return `Toque mais perto da boca: ${pct}% do movimento.`;
    if (parts.includes('circle')) return `Faça um círculo maior: ${pct}% do giro necessário.`;
    if (parts.includes('tilt')) return `Gire mais o pulso: ${pct}% da rotação necessária.`;
    if (parts.includes('away')) return `Leve a mão mais para frente e para baixo: ${pct}% do caminho.`;
    if (parts.includes('toward')) return `Aproxime mais as mãos unidas do peito: ${pct}% do caminho.`;
    return `Reforce o movimento: ${(MOTION_LABEL[spec.motion] || 'mova a mão').toLowerCase()} (${pct}%).`;
  }

  // Frase curta e específica com o que foi medido: combina forma + posição
  // (+ palma + movimento), em vez de falar só da configuração dos dedos.
  function handCoachAdvice(s, spec, hs, g, shapeStable, zoneStable, palmStable, motionOk) {
    if (s.reps >= (s.opts.target || 3)) return '';
    if (spec.hands === 2 && hs.length < 2) return 'Mostre as duas mãos para a câmera, uma de cada lado do corpo.';
    const f = hs && hs[0];
    if (!f) return 'Mostre a mão para a câmera, com os dedos bem visíveis.';
    if (shapeStable && zoneStable && palmStable && motionOk) return '';

    // Distância da câmera: mão muito pequena/grande no quadro atrapalha a leitura.
    const palmRatio = g && g.H ? f.palm / g.H : 0;
    if (palmRatio && palmRatio < 0.08) return 'Aproxime-se um pouco da câmera: sua mão está pequena no quadro.';
    if (palmRatio > 0.5) return 'Afaste-se um pouco da câmera: sua mão está muito perto.';

    // Do erro mais importante para o menos importante; fala até dois por vez
    // para não sobrecarregar, mas sempre inclui a posição quando ela está errada.
    const tips = [];
    if (!shapeStable) tips.push(fingerAdvice(spec, f) || `Faça a forma da mão: ${(SHAPE_LABEL[spec.shape] || 'a mão correta').toLowerCase()}.`);
    if (!zoneStable) tips.push(zoneAdvice(spec, f, s) || `Posicione a mão ${(ZONE_LABEL[spec.zone] || '').toLowerCase()}.`);
    if (!palmStable && spec.palm) tips.push(palmAdvice(spec, f));
    if (!motionOk) tips.push(motionAdvice(spec, s, g));
    return tips.filter(Boolean).slice(0, 2).join(' ');
  }

  /* ---------- Sessão de prática ---------- */
  async function start(opts) {
    stop();
    const spec = SPECS[opts.id];
    if (!spec) { opts.onError && opts.onError('Este sinal ainda não tem prática com câmera.'); return; }
    const s = {
      opts, spec, alive: true, video: null, stream: null, raf: 0, busy: false,
      smoother: new LandmarkSmoother(0.48),
      lm: [], lmT: 0, hist: [], histB: [], reps: 0, lastRep: 0, holdMs: 0,
      lastShapeOkT: 0, lastZoneOkT: 0, lastPalmOkT: 0,
      shapeMs: 0, zoneMs: 0, moveMs: 0, motionProgress: 0,
      lastT: performance.now(), lastStep: 0, lastSend: 0, lastDraw: 0,
      sendInterval: MIN_HAND_SEND_MS, flash: 0, lastStatus: 0,
      ctx: opts.canvas.getContext('2d'), W: 640, H: 360, g: null,
      onResults(r) {
        const raw = r.multiHandLandmarks || [];
        s.lm = s.smoother.smoothMulti(raw);
        s.lmT = performance.now();
      }
    };
    session = s;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
        throw new Error('Este navegador não oferece acesso à câmera. Use Chrome/Edge em localhost ou HTTPS.');
      opts.onMessage('Abrindo a câmera…');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          ...(opts.cameraDeviceId ? { deviceId: { exact: opts.cameraDeviceId } } : { facingMode: 'user' }),
          width: { ideal: 640 }, height: { ideal: 360 }
        }, audio: false
      });
      if (!s.alive) { stream.getTracks().forEach(t => t.stop()); return; }
      s.stream = stream;
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.srcObject = stream;
      s.video = v;
      await new Promise((res, rej) => {
        const to = setTimeout(() => rej(new Error('Tempo esgotado ao iniciar o vídeo da câmera.')), 8000);
        v.onloadeddata = () => { clearTimeout(to); res(); };
      });
      await v.play().catch(() => {});
      if (!s.alive) return;
      s.W = 640; s.H = Math.round(640 * (v.videoHeight || 360) / (v.videoWidth || 640));
      prepareCanvas(s, opts.canvas);
      s.g = geometry(s.W, s.H);
      opts.onMessage('Carregando o leitor de mãos… (só na primeira vez)');
      const h = await ensureHands();
      if (!s.alive) return;
      opts.onMessage('');
      const tick = () => {
        if (!s.alive) return;
        s.raf = requestAnimationFrame(tick);
        const now = performance.now();
        if (!s.busy && now - s.lastSend >= s.sendInterval && v.readyState >= 2) {
          s.lastSend = now;
          s.busy = true;
          const sentAt = now;
          h.send({ image: v }).catch(() => {}).finally(() => {
            // Se a inferência demora, espaça os envios para não travar o vídeo
            const dur = performance.now() - sentAt;
            s.sendInterval = Math.max(MIN_HAND_SEND_MS, Math.min(180, Math.round(dur * 1.2)));
            s.busy = false;
          });
        }
        if (now - s.lastStep >= HAND_STEP_MS) {
          const dt = Math.min(150, now - s.lastT);
          s.lastT = now; s.lastStep = now;
          try { step(s, now, dt); } catch (e) { console.error(e); }
        }
        if (now - s.lastDraw >= HAND_DRAW_MS) {
          s.lastDraw = now;
          try { draw(s, now); } catch (e) { console.error(e); }
        }
      };
      tick();
    } catch (e) {
      if (s.alive) { stop(); opts.onError && opts.onError(friendly(e)); }
    }
  }

  function friendly(e) {
    const n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'Permissão da câmera negada. Libere o acesso no ícone de câmera da barra de endereço e tente de novo.';
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError') return 'Nenhuma webcam foi encontrada.';
    if (n === 'NotReadableError' || n === 'TrackStartError') return 'A webcam está em uso por outro programa.';
    return (e && e.message) || String(e);
  }

  function stop() {
    const s = session;
    session = null;
    if (!s) return;
    s.alive = false;
    cancelAnimationFrame(s.raf);
    if (s.stream) s.stream.getTracks().forEach(t => t.stop());
    if (s.video) s.video.srcObject = null;
  }

  function resetReps() {
    if (session) {
      session.reps = 0;
      session.hist = [];
      session.histB = [];
      session.holdMs = 0;
      session.shapeMs = session.zoneMs = session.moveMs = 0;
      session.motionProgress = 0;
      session.lastShapeOkT = 0;
      session.lastZoneOkT = 0;
      session.lastPalmOkT = 0;
    }
  }

  // Troca o alvo sem derrubar a câmera nem recarregar o modelo (usado na prática de frases)
  function setTarget(id, opts, canvas) {
    if (!session || !session.alive) return false;
    const spec = SPECS[id];
    if (!spec) return false;
    session.spec = spec;
    session.opts = Object.assign({}, session.opts, opts || {});
    resetReps();
    session.lastRep = 0;
    session.flash = 0;
    session.lastStatus = 0;
    if (canvas) prepareCanvas(session, canvas);
    return true;
  }

  // Dicas pontuais para o Y: diz exatamente o que ajustar
  function shapeAdvice(spec, f) {
    if (!f || spec.shape !== 'thumbPinky') return '';
    if (!f.othersFolded) return ' Dobre bem o indicador, o médio e o anelar.';
    if (!f.pinkyOpen) return ' Estenda o mindinho para cima.';
    if (!f.thumbExtY) return ' Afaste mais o polegar, bem para o lado.';
    return '';
  }

  /* ---------- Avaliação por quadro com histerese e etapas ---------- */
  function step(s, now, dt) {
    const { spec, g } = s;
    const fresh = now - s.lmT < 380;
    const hs = fresh ? s.lm.map((lm, i) => features(lm, s.W, s.H, s.prevNames && s.prevNames[i])) : [];
    s.prevNames = hs.map(h => h.name);
    if (!fresh) s.smoother.reset();
    s.feats = hs;
    s.zones = zonesFor(spec.zone, g);

    let shapeOk = false, zoneOk = false, palmOk = false, tracked = null, trackedB = null;
    if (spec.hands === 2) {
      if (hs.length >= 2) {
        const [a, b] = hs;
        shapeOk = shapeMatches(spec, a.name) && shapeMatches(spec, b.name);
        const [z0, z1] = s.zones;
        const ra = refPoint(a, spec.shape), rb = refPoint(b, spec.shape);
        zoneOk = (inZone(ra, z0) && inZone(rb, z1)) || (inZone(ra, z1) && inZone(rb, z0));
        palmOk = palmMatches(spec, a.palmFace) && palmMatches(spec, b.palmFace);
        tracked = a; trackedB = b;
      } else if (hs.length === 1) {
        tracked = hs[0];
      }
    } else {
      let bestScore = -1;
      for (const f of hs) {
        const sOk = shapeMatches(spec, f.name);
        const zOk = s.zones.some(z => inZone(refPoint(f, spec.shape), z));
        const pOk = palmMatches(spec, f.palmFace);
        const score = (sOk ? 4 : 0) + (zOk ? 2 : 0) + (pOk ? 1 : 0);
        if (score > bestScore) { bestScore = score; tracked = f; shapeOk = sOk; zoneOk = zOk; palmOk = pOk; }
      }
    }

    if (shapeOk) s.lastShapeOkT = now;
    if (zoneOk) s.lastZoneOkT = now;
    if (palmOk) s.lastPalmOkT = now;

    // Histerese curta: evita que 1-2 quadros ruidosos derrubem o reconhecimento
    const shapeStable = shapeOk || (now - s.lastShapeOkT < GRACE_MS);
    const zoneStable = zoneOk || (now - s.lastZoneOkT < GRACE_MS);
    const palmStable = palmOk || (now - s.lastPalmOkT < GRACE_MS * 1.6);

    const pushHist = (arr, f) => {
      if (!f) return;
      const rp = refPoint(f, spec.shape);
      arr.push({ t: now, x: rp.x, y: rp.y, ang: f.angle, open: f.avgTip, curl: f.avgCurl, spread: f.spreadDeg, palm: f.palmFace, zone: zoneStable, shape: shapeStable });
      while (arr.length && now - arr[0].t > WINDOW_MS) arr.shift();
    };
    pushHist(s.hist, tracked);
    pushHist(s.histB, trackedB);

    const recent = (arr, k) => arr.some(p => p[k] && now - p.t < 1300);
    const shapeRecent = shapeStable || recent(s.hist, 'shape');
    const zoneRecent = zoneStable || recent(s.hist, 'zone');

    let motionOk;
    if (spec.motion === 'none') {
      if (shapeStable && zoneStable) s.holdMs = Math.min(HOLD_REQ_MS, s.holdMs + dt);
      else s.holdMs = Math.max(0, s.holdMs - dt * 1.4);
      motionOk = s.holdMs >= HOLD_REQ_MS;
    } else {
      motionOk = shapeRecent && zoneRecent &&
        (checkMotion(spec.motion, s.hist, g) || checkMotion(spec.motion, s.histB, g));
    }
    const meter = spec.motion === 'none'
      ? Math.min(1, s.holdMs / HOLD_REQ_MS)
      : Math.max(motionMeter(spec.motion, s.hist, g), motionMeter(spec.motion, s.histB, g));
    s.motionProgress = meter;

    // Progresso das etapas (mão → local → movimento)
    s.shapeMs = shapeStable ? Math.min(1, s.shapeMs + dt / 500) : Math.max(0, s.shapeMs - dt / 350);
    s.zoneMs = (shapeStable && zoneStable) ? Math.min(1, s.zoneMs + dt / 500) : Math.max(0, s.zoneMs - dt / 350);
    s.moveMs = motionOk ? Math.min(1, s.moveMs + dt / 450) : Math.max(0, s.moveMs - dt / 300);

    const done0 = shapeStable;
    const done1 = done0 && zoneStable;
    const done2 = done1 && motionOk;
    const stage = !done0 ? 0 : !done1 ? 1 : 2;

    const target = s.opts.target || 3;
    if (s.reps < target && shapeRecent && zoneRecent && motionOk && now - s.lastRep > 1350 &&
        (spec.motion !== 'none' || (shapeStable && zoneStable))) {
      s.reps++; s.lastRep = now; s.hist = []; s.histB = []; s.holdMs = 0; s.flash = 1;
      s.shapeMs = s.zoneMs = s.moveMs = 1;
      s.opts.onRep && s.opts.onRep(s.reps);
    }
    s.flash = Math.max(0, s.flash - dt / 900);

    // Feedback claro e contextual
    let hint;
    const currentShape = tracked ? SHAPE_LABEL[tracked.name] : 'não detectada';
    if (s.reps >= target) hint = 'Concluído! Você executou o sinal corretamente.';
    else if (!hs.length) hint = 'Mostre a mão para a câmera, com boa iluminação.';
    else if (spec.hands === 2 && hs.length < 2) hint = 'Mostre as duas mãos para a câmera, uma de cada lado do corpo.';
    else if (!shapeStable && !shapeRecent) {
      // Além da forma dos dedos, já orienta para onde levar a mão.
      const zExtra = zoneAdvice(spec, tracked, s);
      hint = `Etapa 1 — forma da mão: faça “${SHAPE_LABEL[spec.shape]}” (agora: ${currentShape})${spec.palm ? `, com ${PALM_HINT[spec.palm]}` : ''}.${shapeAdvice(spec, tracked)}${zExtra ? ` ${zExtra}` : ''}`;
    }
    else if (!zoneStable && !zoneRecent) hint = `Etapa 2 — posição: ${zoneAdvice(spec, tracked, s) || `leve a mão até ${ZONE_LABEL[spec.zone].toLowerCase()}.`}`;
    else if (!motionOk) {
      const pExtra = !palmStable && spec.palm ? ` ${palmAdvice(spec, tracked)}` : '';
      hint = spec.motion === 'none' ? `Etapa 3 — mantenha a posição firme…${pExtra}` : `Etapa 3 — agora o movimento: ${(MOTION_LABEL[spec.motion] || '').toLowerCase()}.${pExtra}`;
    }
    else if (!palmStable && spec.palm) hint = `Quase! ${palmAdvice(spec, tracked)}`;
    else hint = 'Muito bem!';
    s.hint = hint;
    s.status = {
      hands: hs.length, hint,
      shape: shapeStable || s.flash > 0,
      zone: zoneStable || s.flash > 0,
      motion: motionOk || s.flash > 0,
      palm: palmStable || s.flash > 0,
      shapeOk: shapeStable,
      zoneOk: zoneStable,
      palmOk: palmStable,
      stage, stageDone: s.flash > 0 ? [true, true, true] : [done0, done1, done2],
      stageProgress: [s.shapeMs, s.zoneMs, s.flash > 0 ? 1 : (spec.motion === 'none' ? s.motionProgress : meter)],
      motionProgress: s.motionProgress,
      shapeName: currentShape,
      palmName: tracked ? PALM_LABEL[tracked.palmFace] : '—',
      complete: s.reps >= target
    };
    // Dica medida para o coach falante (forma, local, palma ou movimento)
    s.status.advice = handCoachAdvice(s, spec, hs, g, shapeStable, zoneStable, palmStable, motionOk);
    if (now - s.lastStatus > 100) { s.lastStatus = now; s.opts.onStatus && s.opts.onStatus(s.status); }
  }

  /* ---------- Desenho: vídeo + guias visuais profissionais ---------- */
  function arrow(c, x1, y1, x2, y2) {
    const a = Math.atan2(y2 - y1, x2 - x1), h = 9;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.beginPath();
    c.moveTo(x2, y2);
    c.lineTo(x2 - h * Math.cos(a - 0.45), y2 - h * Math.sin(a - 0.45));
    c.lineTo(x2 - h * Math.cos(a + 0.45), y2 - h * Math.sin(a + 0.45));
    c.closePath(); c.fill();
  }

  function drawMotionGuide(c, motion, z, now, R) {
    const kind = motion.split('|')[0];
    const t = (now / 1100) % 1, sw = Math.sin(t * Math.PI * 2);
    c.save();
    c.lineWidth = 3; c.strokeStyle = 'rgba(251,191,36,.95)'; c.fillStyle = 'rgba(251,191,36,.95)';
    c.setLineDash([]);
    let dot = null;
    switch (kind) {
      case 'shake': case 'flex':
        arrow(c, z.x - 0.15 * R, z.y, z.x + 1.0 * R, z.y); arrow(c, z.x + 0.15 * R, z.y, z.x - 1.0 * R, z.y);
        dot = { x: z.x + sw * R, y: z.y }; break;
      case 'nod':
        arrow(c, z.x, z.y - 0.15 * R, z.x, z.y + 1.0 * R); arrow(c, z.x, z.y + 0.15 * R, z.x, z.y - 1.0 * R);
        dot = { x: z.x, y: z.y + sw * R }; break;
      case 'circle': {
        const r = 0.6 * R;
        c.beginPath(); c.arc(z.x, z.y, r, -Math.PI / 2, Math.PI * 1.25); c.stroke();
        const a = Math.PI * 1.25;
        arrow(c, z.x + r * Math.cos(a - 0.2), z.y + r * Math.sin(a - 0.2), z.x + r * Math.cos(a), z.y + r * Math.sin(a));
        dot = { x: z.x + r * Math.cos(t * 2 * Math.PI - Math.PI / 2), y: z.y + r * Math.sin(t * 2 * Math.PI - Math.PI / 2) }; break;
      }
      case 'away':
        arrow(c, z.x, z.y, z.x + 0.35 * R, z.y + 1.6 * R);
        dot = { x: z.x + 0.35 * R * t, y: z.y + 1.6 * R * t }; break;
      case 'tap':
        arrow(c, z.x, z.y + 1.2 * R, z.x, z.y + 0.25 * R);
        dot = { x: z.x, y: z.y + (0.2 + 0.9 * Math.abs(sw)) * R }; break;
      case 'tilt': {
        const r = 0.9 * R;
        c.beginPath(); c.arc(z.x, z.y + 0.2 * R, r, -2.4, -0.7); c.stroke();
        arrow(c, z.x + r * Math.cos(-0.8), z.y + 0.2 * R + r * Math.sin(-0.8), z.x + r * Math.cos(-0.7), z.y + 0.2 * R + r * Math.sin(-0.7));
        const a = -1.55 + 0.85 * sw; dot = { x: z.x + r * Math.cos(a), y: z.y + 0.2 * R + r * Math.sin(a) }; break;
      }
      case 'any':
        arrow(c, z.x - 0.5 * R, z.y + 0.5 * R, z.x + 0.6 * R, z.y - 0.5 * R);
        dot = { x: z.x - 0.5 * R + 1.1 * R * t, y: z.y + 0.5 * R - 1.0 * R * t }; break;
      default: break;
    }
    if (dot) { c.beginPath(); c.arc(dot.x, dot.y, 6, 0, Math.PI * 2); c.fill(); }
    c.restore();
  }

  /* ---------- Esqueleto colorido por dedo ---------- */
  const FINGER_CHAINS = [
    { color: FINGER_COLORS[0], links: [[0, 1], [1, 2], [2, 3], [3, 4]], tip: 4 },
    { color: FINGER_COLORS[1], links: [[0, 5], [5, 6], [6, 7], [7, 8]], tip: 8 },
    { color: FINGER_COLORS[2], links: [[0, 9], [9, 10], [10, 11], [11, 12]], tip: 12 },
    { color: FINGER_COLORS[3], links: [[0, 13], [13, 14], [14, 15], [15, 16]], tip: 16 },
    { color: FINGER_COLORS[4], links: [[0, 17], [17, 18], [18, 19], [19, 20]], tip: 20 }
  ];

  function drawHandSkeleton(c, f, spec, ok) {
    const pts = f.pts;
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';

    // Palma
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    [5, 9, 13, 17].forEach(i => c.lineTo(pts[i].x, pts[i].y));
    c.closePath();
    c.fillStyle = ok ? 'rgba(108,196,171,.18)' : 'rgba(141,162,238,.14)';
    c.strokeStyle = ok ? 'rgba(108,196,171,.9)' : 'rgba(141,162,238,.8)';
    c.lineWidth = 2.2;
    c.fill(); c.stroke();

    // Falanges por dedo
    FINGER_CHAINS.forEach((ch, fi) => {
      c.strokeStyle = ch.color;
      c.lineWidth = fi === 0 ? 3.4 : 3;
      if (ok) { c.shadowColor = ch.color; c.shadowBlur = 6; }
      ch.links.forEach(([a, b]) => {
        c.beginPath(); c.moveTo(pts[a].x, pts[a].y); c.lineTo(pts[b].x, pts[b].y); c.stroke();
      });
      c.shadowBlur = 0;
      // Articulações
      ch.links.forEach(([a, b]) => {
        const p = pts[b];
        c.beginPath(); c.arc(p.x, p.y, b === ch.tip ? 4 : 2.6, 0, Math.PI * 2);
        c.fillStyle = '#f8fafc'; c.fill();
        c.strokeStyle = ch.color; c.lineWidth = 1.6; c.stroke();
      });
    });

    // Pulso
    c.beginPath(); c.arc(pts[0].x, pts[0].y, 4.5, 0, Math.PI * 2);
    c.fillStyle = '#f8fafc'; c.fill();
    c.strokeStyle = ok ? '#6cc4ab' : '#8da2ee'; c.lineWidth = 2; c.stroke();

    c.restore();
  }

  function drawStageHud(c, s, st, W, H) {
    const labels = ['1 MÃO', '2 LOCAL', '3 MOVIMENTO'];
    const w = Math.min(286, W * 0.46), h = 58, x = 10, y = H - h - 10;
    const clamp01 = v => Math.max(0, Math.min(1, v || 0));
    c.save();
    c.fillStyle = 'rgba(11,17,30,.88)';
    c.strokeStyle = st.complete ? '#6cc4ab' : 'rgba(141,162,238,.55)';
    c.lineWidth = 1.6;
    c.beginPath(); c.roundRect(x, y, w, h, 12); c.fill(); c.stroke();
    c.textAlign = 'left'; c.textBaseline = 'middle';
    const cw = (w - 20) / 3;
    labels.forEach((lab, i) => {
      const done = st.stageDone && st.stageDone[i];
      const active = (st.stage || 0) === i && !done;
      const bx = x + 10 + i * cw;
      c.font = '700 9.5px Bricolage Grotesque, sans-serif';
      c.fillStyle = done ? '#6cc4ab' : active ? '#fde68a' : 'rgba(226,232,240,.45)';
      c.fillText(lab, bx, y + 15);
      const barW = cw - 12;
      c.fillStyle = 'rgba(255,255,255,.10)';
      c.beginPath(); c.roundRect(bx, y + 24, barW, 4, 2); c.fill();
      const p = st.complete ? 1 : clamp01(st.stageProgress && st.stageProgress[i]);
      c.fillStyle = done ? '#6cc4ab' : active ? '#fbbf24' : '#8da2ee';
      c.beginPath(); c.roundRect(bx, y + 24, Math.max(1, barW * p), 4, 2); c.fill();
    });
    c.font = '600 9.5px Figtree, sans-serif';
    c.fillStyle = '#cbd5e1';
    c.fillText('Siga na ordem: mão → local → movimento', x + 10, y + 45);
    c.restore();
  }

  function draw(s, now) {
    const { ctx: c, W, H, g, spec, video: v } = s;
    if (!v || v.readyState < 2 || !v.videoWidth) return;
    c.save(); c.translate(W, 0); c.scale(-1, 1); c.drawImage(v, 0, 0, W, H); c.restore();
    c.fillStyle = 'rgba(7,11,20,.34)'; c.fillRect(0, 0, W, H);

    const R = g.R, st = s.status || {};
    c.textAlign = 'center'; c.textBaseline = 'middle';

    // Círculos do local + anel de progresso para sinais sustentados
    const pulse = 1 + 0.05 * Math.sin(now / 220);
    (s.zones || []).forEach(z => {
      c.save();
      c.lineWidth = 2.8;
      c.strokeStyle = st.zoneOk ? '#6cc4ab' : '#8da2ee';
      c.fillStyle = st.zoneOk ? 'rgba(108,196,171,.18)' : 'rgba(141,162,238,.14)';
      c.beginPath(); c.arc(z.x, z.y, z.r * pulse, 0, Math.PI * 2); c.fill(); c.stroke();

      if (s.motionProgress > 0) {
        c.lineWidth = 5;
        c.strokeStyle = '#6cc4ab';
        c.lineCap = 'round';
        c.beginPath();
        c.arc(z.x, z.y, z.r * pulse + 6, -Math.PI / 2, -Math.PI / 2 + s.motionProgress * Math.PI * 2);
        c.stroke();
      }
      c.restore();
    });

    const prim = (s.zones || [])[(s.zones || []).length - 1];
    if (prim && spec.motion !== 'none') drawMotionGuide(c, spec.motion, prim, now, g.R);

    // Rastros do movimento e esqueletos das mãos
    if (s.hist.length > 1) {
      c.save(); c.lineWidth = 3; c.lineCap = 'round';
      for (let i = 1; i < s.hist.length; i++) {
        c.strokeStyle = `rgba(251,191,36,${0.12 + 0.68 * (i / s.hist.length)})`;
        c.beginPath(); c.moveTo(s.hist[i - 1].x, s.hist[i - 1].y); c.lineTo(s.hist[i].x, s.hist[i].y); c.stroke();
      }
      c.restore();
    }
    if (s.histB && s.histB.length > 1) {
      c.save(); c.lineWidth = 3; c.lineCap = 'round';
      for (let i = 1; i < s.histB.length; i++) {
        c.strokeStyle = `rgba(56,189,248,${0.12 + 0.6 * (i / s.histB.length)})`;
        c.beginPath(); c.moveTo(s.histB[i - 1].x, s.histB[i - 1].y); c.lineTo(s.histB[i].x, s.histB[i].y); c.stroke();
      }
      c.restore();
    }
    (s.feats || []).forEach(f => {
      drawHandSkeleton(c, f, spec, shapeMatches(spec, f.name));
    });

    // Flash de acerto
    if (s.flash > 0) {
      c.save(); c.strokeStyle = `rgba(108,196,171,${s.flash})`; c.lineWidth = 8;
      c.strokeRect(0, 0, W, H);
      c.restore();
    }
  }

  window.LibrasHands = {
    start, stop, resetReps, setTarget, SPECS,
    has: id => !!SPECS[id],
    isSideView: isSideLetter,
    describe: id => {
      const sp = SPECS[id]; if (!sp) return null;
      return {
        shape: SHAPE_LABEL[sp.shape],
        zone: ZONE_LABEL[sp.zone],
        motion: ALPHA_MOTION_LABEL[id] || MOTION_LABEL[sp.motion],
        hands: sp.hands
      };
    },
    _test: { features, nameShape, zigzag, MOTION_TESTS, checkMotion, motionMeter, shapeMatches, geometry, getFingerAngle, LandmarkSmoother, handCoachAdvice, fingerAdvice, zoneAdvice, palmAdvice, motionAdvice }
  };
})();