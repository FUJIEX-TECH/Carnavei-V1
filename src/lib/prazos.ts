// Dias úteis pra peça ficar pronta, por categoria (Manon, 30/12/2026).
// Categoria fora da lista não mostra prazo. Pochete: 1 dia com estoque, 3 sem. A loja não
// conta o estoque dela: quando a Carnavei avisar que acabou, troque por 3.
const DIAS_UTEIS: Record<string, number> = {
  "Chapéu": 1,
  "Bucket": 1,
  "Brinco": 1,
  "Óculos": 1,
  "Choker": 1,
  "Pochete": 1,
  "Top": 2,
  "Headpiece": 2,
  "Tiara": 2,
  "Saia": 2,
};

export function prazoProducao(category: string, sobMedida = false): string | null {
  const dias = DIAS_UTEIS[category];
  if (!dias) return null;
  const prazo = `Fica pronto em até ${dias} ${dias === 1 ? "dia útil" : "dias úteis"}`;
  return sobMedida ? `${prazo} depois que você passa as medidas` : prazo;
}
