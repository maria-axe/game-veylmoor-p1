# Técnica

## Ferramentas
- TypeScript, Vite, Three.js (WebGL 2) e Rapier (colisão).
- Menus e legendas em HTML/CSS sobre o canvas.
- Depois: Capacitor (Android e iOS) e Electron (PC). iOS exige um Mac.

## Organização do código
- `src/core`: laço do jogo, carregamento, save.
- `src/input`: teclado, mouse e toque convertidos em ações (andar, olhar, interagir).
- `src/player`: Carol, animações e câmera.
- `src/world`: cenas e objetos interativos.
- `src/story`: passos do roteiro em ordem.
- `src/ui` e `src/audio`: legendas, menus, vozes e sons.

## Terceira pessoa
- Câmera sobre o ombro, que se aproxima quando há parede atrás (essencial em cômodos pequenos).
- Carol precisa de um modelo 3D com animações de parada, andar, sentar, levantar, beber e gritar.

## Controles
- PC: WASD, mouse e tecla E.
- Celular: analógico virtual, arrastar para olhar e botão de interagir.

## Metas
- 60 FPS no PC e pelo menos 30 FPS num celular Android (modelo a anotar).
- Primeiro carregamento com menos de 50 MB.

## Protótipo (primeira tarefa de código)
Uma sala simples, um boneco provisório no lugar da Carol, andar, câmera, uma porta que abre e uma fala legendada, no PC e no toque.
