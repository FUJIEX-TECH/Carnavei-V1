import { maxInstallments } from "@/lib/products";

export type InstallmentInfo = { n: number; amount: number } | null;

// Consulta o parcelamento REAL do Mercado Pago (com juros já aplicados) para um
// valor. Usa "master" como bandeira de referência (Visa/Master têm as mesmas
// taxas nesta conta). Cacheado por 1h.
// O valor é baseado no preço do produto (sem frete); no checkout o MP mostra
// o valor exato incluindo o frete.
// Último aviso por motivo (evita 9 linhas iguais no log a cada render da home)
let lastLogAt = 0;
function logOnce(msg: string) {
  if (Date.now() - lastLogAt < 10 * 60 * 1000) return;
  lastLogAt = Date.now();
  console.warn(`[installments] ${msg}`);
}

export async function getInstallment(priceReais: number): Promise<InstallmentInfo> {
  // trim: valor colado na Vercel com espaço/quebra de linha quebrava a URL.
  // Public key do MP tem 44 caracteres (APP_USR- + UUID). Com ~74 é o ACCESS
  // TOKEN colado no lugar errado: o log avisa só pelo tamanho, sem o valor.
  const pk = (process.env.NEXT_PUBLIC_MP_PUBLIC_KEY ?? process.env.MP_PUBLIC_KEY ?? "").trim();
  if (!pk) {
    logOnce("sem NEXT_PUBLIC_MP_PUBLIC_KEY no build");
    return null;
  }
  const maxN = maxInstallments(priceReais);

  try {
    const url =
      `https://api.mercadopago.com/v1/payment_methods/installments` +
      `?amount=${priceReais}&payment_method_id=master&locale=pt-BR` +
      `&public_key=${encodeURIComponent(pk)}`;
    // 1h (era 12h): o Data Cache da Vercel sobrevive a deploys e guardaria por
    // 12h uma resposta 200 vazia (ex.: conta nova ainda sem cartão liberado).
    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (!res.ok) {
      logOnce(
        `MP respondeu ${res.status} (chave com ${pk.length} caracteres; public key tem 44${pk.length > 60 ? ", parece access token" : ""}): ${(await res.text()).slice(0, 200)}`
      );
      return null;
    }
    const data = (await res.json()) as Array<{
      payer_costs?: Array<{ installments: number; installment_amount: number }>;
    }>;
    // A resposta traz uma entrada por emissor; usa a que tiver mais opções.
    const costs = (Array.isArray(data) ? data : [])
      .map((d) => d.payer_costs ?? [])
      .sort((a, b) => b.length - a.length)[0] ?? [];
    // maior número de parcelas permitido pela nossa regra (<= maxN)
    const pc = costs
      .filter((c) => c.installments <= maxN)
      .sort((a, b) => b.installments - a.installments)[0];
    if (!pc) logOnce(`MP 200 sem parcelas pra R$ ${priceReais} (${Array.isArray(data) ? data.length : "?"} entradas)`);
    return pc ? { n: pc.installments, amount: pc.installment_amount } : null;
  } catch (err) {
    logOnce(`erro consultando o MP: ${String(err)}`);
    return null;
  }
}

export function installmentLabel(info: InstallmentInfo): string | null {
  if (!info) return null;
  const amount = info.amount.toFixed(2).replace(".", ",");
  return `ou ${info.n}× de R$ ${amount} no cartão`;
}
