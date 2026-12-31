// Peças em promoção: slug e preço original em reais. O preço cobrado é o do banco.
// A aba SALE só aparece na loja quando há pelo menos uma peça ativa daqui com desconto.
export const PRECO_ORIGINAL: Record<string, number> = {
  "brinco-cachos-sereia": 30,
  "brinco-cachos-verde": 30,
  "brinco-cachos-bronze": 30,
  "brinco-cachos-dourado": 30,
  "brinco-cachos-fuzue": 30,
  "brinco-cachos-lilas": 30,
  "brinco-samba-dourado": 30,
  "brinco-samba-prata": 30,
  "brinco-samba-roxo": 30,
  "brinco-abre-alas": 30,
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

// Peças do SALE que a Carnavei refaz rápido: vendem sem limite e mostram prazo de produção.
// Acabou o material: acerte o estoque no banco e tire a peça daqui.
export const REFAZ_RAPIDO = [
  "brinco-confete",
  "brinco-samba-dourado",
  "brinco-samba-prata",
];

// Só o SALE tem estoque limitado: as outras peças a Carnavei produz sob demanda.
export const estoqueLimitado = (slug: string): boolean =>
  slug in PRECO_ORIGINAL && !REFAZ_RAPIDO.includes(slug);

export function precoOriginal(slug: string, price: number): number | undefined {
  const original = PRECO_ORIGINAL[slug];
  return original > price ? original : undefined;
}
