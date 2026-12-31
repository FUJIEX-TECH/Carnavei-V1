// Fotos de uma peça em public/images: <slug>-1-<versão>.jpg, <slug>-2-<versão>.jpg etc., até faltar
// um número. A 1 é a capa. <slug>-thumb-<versão>.jpg é opcional, pra vitrine.
// A versão são 8 letras do conteúdo do arquivo (sha256): foto trocada ganha endereço novo e aparece
// na hora, sem esperar o cache. Nome sem versão também vale.
import { readdirSync } from "fs";
import { resolve } from "path";

export function acharFoto(slug: string, parte: number | "thumb"): string | undefined {
  const nome = new RegExp(`^${slug}-${parte}(-[0-9a-f]{8})?\\.jpg$`);
  const achadas = readdirSync(resolve(process.cwd(), "public/images")).filter((f) => nome.test(f));
  if (achadas.length > 1) throw new Error(`mais de uma foto pro mesmo lugar: ${achadas.join(", ")}`);
  return achadas[0] && `/images/${achadas[0]}`;
}

export function fotos(slug: string) {
  const images: string[] = [];
  for (let foto = acharFoto(slug, 1); foto; foto = acharFoto(slug, images.length + 1)) images.push(foto);
  return { images, hero: images[0], thumbnail: acharFoto(slug, "thumb") ?? images[0] };
}
