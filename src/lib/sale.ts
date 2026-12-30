// Peças em promoção: slug e preço original em reais. O preço cobrado é o do banco.
// A aba SALE só aparece na loja quando há pelo menos uma peça ativa aqui.
export const PRECO_ORIGINAL: Record<string, number> = {};

export function precoOriginal(slug: string, price: number): number | undefined {
  const original = PRECO_ORIGINAL[slug];
  return original > price ? original : undefined;
}
