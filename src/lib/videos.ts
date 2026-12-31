// Vídeo da página do produto, por slug. Entra logo depois da primeira foto, sem som e em
// repetição. Arquivos em public/videos: <slug>.mp4 e <slug>-poster.jpg.
const COM_VIDEO: string[] = ["top-flor-de-prata", "oculos-mirage", "choker-euforia"];

export type Video = { src: string; poster: string };

export const videoDoProduto = (slug: string): Video | null =>
  COM_VIDEO.includes(slug)
    ? { src: `/videos/${slug}.mp4`, poster: `/videos/${slug}-poster.jpg` }
    : null;
