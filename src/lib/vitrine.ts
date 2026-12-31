// Ordem da vitrine. Os produtos desta lista vêm primeiro, nesta ordem; os demais
// seguem depois, do cadastro mais antigo pro mais novo. Pra mudar a ordem, mude a lista.
// Slug que ainda não existe no banco é ignorado.
// Só muda o lugar: quem vende sem limite é definido em src/lib/sale.ts.
// Coleção nova na frente, depois o Abre Alas e por fim o SALE (Manon, 31/12/2026). Vale também
// pros "outros produtos" da página da peça.
export const DESTAQUES = [
  "chapeu-deusa-do-sol",
  "top-flor-de-prata",
  "oculos-mirage",
  "earcuff-iara",
  "choker-euforia",
  // Resto da Coleção 2027
  "top-degrade",
  "top-colore",
  "saia-degrade",
  "headpiece-maldiva-prata",
  "headpiece-maldiva-perolado",
  "bucket-confete",
  "tiara-frida",
  "pochete-bossa-rosa",
  "pochete-bossa-laranja",
  "pochete-bossa-azul",
  "brinco-samba-azul",
  "brinco-cachos-azul",
  "brinco-flor-de-carnaval",
  // Venda normal, fora do SALE
  "brinco-abre-alas",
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
