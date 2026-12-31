// Peça sob medida é a que tem os detalhes começando com este texto. É ele que liga o aviso na
// página e na sacola, o prazo e o pedido de medidas. Os cadastros em prisma/ usam a mesma constante.
export const SOB_MEDIDA = "Feito sob medida";

const normal = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

export const isSobMedida = (details?: string | null) => normal(details ?? "").startsWith(normal(SOB_MEDIDA));
