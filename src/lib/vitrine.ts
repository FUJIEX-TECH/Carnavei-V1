import { REFAZ_RAPIDO } from "@/lib/sale";

// Ordem da vitrine. Os produtos desta lista vêm primeiro, nesta ordem; os demais
// seguem depois, do cadastro mais antigo pro mais novo. Pra mudar a ordem, mude a lista.
// Slug que ainda não existe no banco é ignorado.
// Os brincos abrem a grade; a home em tela cheia pula os três (heroExclude) e abre no chapéu.
export const DESTAQUES = [
  ...REFAZ_RAPIDO,
  "chapeu-deusa-do-sol",
  "top-flor-de-prata",
  "oculos-mirage",
  "earcuff-iara",
  "choker-euforia",
];

// Quantos produtos abrem a home em tela cheia: os primeiros da vitrine com heroExclude = false.
export const TELAS_DA_HOME = 4;

export function ordenarVitrine<T extends { id: string }>(products: T[]): T[] {
  const posicao = (p: T) => {
    const i = DESTAQUES.indexOf(p.id);
    return i === -1 ? DESTAQUES.length : i;
  };
  return [...products].sort((a, b) => posicao(a) - posicao(b));
}
