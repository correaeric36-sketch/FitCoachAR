FitCoach AR — Treino em Casa & Aprenda Libras

Aplicação web interativa que utiliza visão computacional no navegador para combinar treinamento físico guiado com correção postural em tempo real e um ambiente completo de aprendizado e prática de Libras (Língua Brasileira de Sinais).

O projeto funciona 100% no front-end (sem necessidade de build ou back-end), utilizando MediaPipe Pose para leitura corporal e MediaPipe Hands para reconhecimento de configurações de mão, posição e movimento em Libras.

Principais Funcionalidades

1. Treino em Casa com Visão Computacional (MediaPipe Pose)

Programas de Treino:

Treino completo: sequência para o corpo todo.

Cardio HIIT: foco em queima calórica.

Força e core: foco em pernas e tronco.

Mobilidade leve: alongamento, soltura e integração com sinais.

Personalizado: permite selecionar livremente os exercícios do catálogo (salvo automaticamente no navegador).

Níveis de Dificuldade:

Fácil (5 repetições | 108 BPM)

Normal (8 repetições | 118 BPM)

Difícil (12 repetições | 128 BPM)

HUD e Coach em Tempo Real:

Contagem automática de repetições, estimativa de calorias (kcal), barra de qualidade postural (%), instruções passo a passo e alertas de erros comuns.

Acessibilidade em Libras integrada: exibe configuração de mão e glosa em Libras durante os exercícios (ativável/desativável a qualquer momento).

Calibração e Sensibilidade:

Seleção de câmera, teste de enquadramento com autocalibração e 3 perfis de sensibilidade do MediaPipe Pose (turbo, high, normal).

Modo Manual disponível para uso sem câmera.

Modos Visuais e Skins AR:

Espelho Real + Guias, Cyber Atleta, Kitsune Ágil, Samurai Força, Astronauta Zero-G e Foto Personalizada, com opção de ocultar o fundo da câmera.

Trilha Sonora Integrada:

Áudio sintetizado via Web Audio API (Cyber, Pulse, Overdrive) e suporte a envio de arquivo de áudio personalizado.

2. Módulo Aprenda Libras (MediaPipe Hands)

Lições Organizadas por Tema: Cumprimentos, Cortesia, Básicos e Dia a dia.

Alfabeto Manual (A–Z): guia visual com ilustrações de referência (hands/a.png a hands/z.png) e prática individual de cada letra.

Flashcards e Quiz: revisão interativa e perguntas para fixação dos sinais.

Montador e Prática de Frases: converte frases digitadas em sequências de sinais/datilologia para praticar na frente da câmera.

Reconhecimento de Mãos em Tempo Real:

Valida configuração da mão, orientação da palma, posição (zona espacial) e movimento.

Exibe esqueleto colorido por dedo, guias visuais de trajetória e feedback corretivo em texto e voz (Web Speech API).

3. Gestão de Perfis e Integração de Hardware

Perfis de Alunos: cadastro, edição, troca rápida, seleção de avatar e gerador de perfil de teste, com progresso salvo individualmente em localStorage.

Controle Auxiliar via Arduino (Opcional): suporte à Web Serial API (115200 baud, leitura de linhas no formato x,y,sw) em navegadores compatíveis (Chrome/Edge).

Estrutura do Projeto

articulado/
├── index.html          # Interface principal, HUD, abas (Treino / Libras) e modais
├── styles.css          # Estilos customizados, tema escuro e efeitos visuais
├── app.js              # Motor de treino, MediaPipe Pose, áudio, skins AR, perfis e Web Serial
├── libras.js           # Fluxo pedagógico de Libras (lições, alfabeto, cards, quiz e frases)
├── libras-hands.js     # Motor de visão computacional com MediaPipe Hands e feedback corretivo
└── hands/
    ├── a.png           # Ilustrações de referência do alfabeto manual (A até Z)
    ├── ...
    └── z.png


Tecnologias Utilizadas

HTML5, CSS3 e JavaScript (Vanilla)

Tailwind CSS (via CDN)

MediaPipe Pose (@mediapipe/pose) — detecção de pontos corporais

MediaPipe Hands (@mediapipe/hands) — detecção dos 21 pontos da mão

Phosphor Icons e Google Fonts (Bricolage Grotesque e Figtree)

APIs Nativas do Navegador: MediaDevices (getUserMedia), Canvas 2D, Web Audio API, Web Speech API, Web Serial API e LocalStorage

Como Executar Localmente

Importante: Por questões de segurança dos navegadores, o acesso à webcam e à Web Serial API exige que a aplicação seja aberta em localhost ou via HTTPS (evite abrir o index.html diretamente com duplo clique via file://).

Opção 1 — Python (mais rápido)

No terminal, entre na pasta articulado/ e execute:

cd articulado
python -m http.server 8000


Depois, abra no navegador: http://localhost:8000

Opção 2 — Node.js (serve)

cd articulado
npx serve .


Opção 3 — VS Code (Live Server)

Abra a pasta articulado/ no Visual Studio Code.

Clique com o botão direito em index.html e selecione Open with Live Server.

Requisitos e Permissões

Navegador recomendado: Google Chrome ou Microsoft Edge (versões atualizadas).

Conexão com a internet: necessária para carregar as bibliotecas via CDN (MediaPipe, Tailwind CSS, fontes e ícones).

Webcam: necessária para o rastreamento corporal e prática de Libras em tempo real (há opção de Modo Manual caso não haja câmera disponível).

Boa iluminação: ambiente iluminado e fundo com contraste melhoram a precisão na detecção de postura e dos dedos.

Armazenamento Local

Os dados da aplicação ficam salvos exclusivamente no navegador do usuário (localStorage):

Perfis de alunos cadastrados e aluno ativo (fitcoach:students:v1, fitcoach:activeStudent:v1)

Exercícios do treino personalizado (fitcoach:custom-exercises)

Câmera selecionada (fitcoach:selectedCamera:v1) e skin ativa (fitcoach:skin:v1)

Progresso de sinais aprendidos no módulo de Libras
