// Foto no tamanho em que aparece, feita pelo otimizador do Next a partir do original em public/images.
// Uma largura por lugar, já contando tela de celular com densidade 3x. Cada foto em cada largura é
// uma transformação cobrada pela Vercel: antes de criar outra largura, veja se uma destas serve.
// Qualidade 85: em 75 a pele e o brilho perdem textura. Largura e qualidade precisam estar liberadas em
// next.config.ts (deviceSizes, imageSizes, qualities); fora de lá, a foto não abre.
const LARGURA = {
  miniatura: 256, // sacola e "outros produtos"
  grade: 640, // vitrine e prévia do link no WhatsApp
  pagina: 1200, // página da peça
  abertura: 1920, // tela cheia da home: a foto é cortada, então precisa sobrar largura
};

// O otimizador só aceita foto do próprio site: endereço externo, SVG ou vazio passam como estão.
export const fotoLeve = (src: string, lugar: keyof typeof LARGURA) =>
  /^\/(?!\/)[^?]+$/.test(src) && !/\.svg$/i.test(src)
    ? `/_next/image?url=${encodeURIComponent(src)}&w=${LARGURA[lugar]}&q=85`
    : src;
