// Peças em promoção: slug e preço original em reais. O preço cobrado é o do banco.
// A aba SALE só aparece na loja quando há pelo menos uma peça ativa daqui com desconto.
export const PRECO_ORIGINAL: Record<string, number> = {
  "brinco-cachos-sereia": 30,
  "brinco-cachos-verde": 30,
  "brinco-cachos-bronze": 30,
  "brinco-cachos-dourado": 30,
  "brinco-cachos-fuzue": 30,
  "brinco-cachos-lilas": 30,
  "brinco-cachos-prata": 30,
  "brinco-samba-dourado": 30,
  "brinco-samba-prata": 30,
  "brinco-samba-roxo": 30,
  "brinco-confete": 30,
  "brinco-cristal": 30,
  "brinco-doroteia": 30,
  "brinco-fitas": 30,
  "brinco-pompom": 30,
  "top-sereia-dourado": 180,
  "top-sereia-prata": 180,
  // Sem desconto: igual ao preço cobrado. Estão aqui só pelo estoque limitado
  "top-melancia": 120,
  "oculos-chama-no-brilho": 65,
};

// Brincos que a Carnavei refaz rápido (Manon, 31/12/2026): vendem sem limite e mostram prazo
// de produção. O lugar na vitrine é outra lista: DESTAQUES, em src/lib/vitrine.ts.
// O Abre Alas saiu do SALE (preço normal), mas é da mesma lista da Manon.
// Acabou o material: acerte o estoque no banco e tire a peça daqui. Fora do SALE isso não
// limita a venda: o Abre Alas precisaria também entrar em PRECO_ORIGINAL com o preço cobrado.
export const REFAZ_RAPIDO = [
  "brinco-cachos-sereia",
  "brinco-cachos-dourado",
  "brinco-cachos-fuzue",
  "brinco-cachos-prata",
  "brinco-samba-dourado",
  "brinco-samba-prata",
  "brinco-abre-alas",
  "brinco-cristal",
  "brinco-doroteia",
  "brinco-pompom",
];

// Só o SALE tem estoque limitado: as outras peças a Carnavei produz sob demanda.
export const estoqueLimitado = (slug: string): boolean =>
  slug in PRECO_ORIGINAL && !REFAZ_RAPIDO.includes(slug);

export function precoOriginal(slug: string, price: number): number | undefined {
  const original = PRECO_ORIGINAL[slug];
  return original > price ? original : undefined;
}
