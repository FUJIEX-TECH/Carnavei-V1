import { createHash } from "crypto";
import { isIP } from "net";
import { cookies, headers } from "next/headers";
import { dados, idDaCompra, type Item } from "@/lib/pixel";

// Compra enviada à Meta pelo servidor (API de Conversões), pra contar quem paga e
// não volta pra loja. É o mesmo evento do navegador (src/lib/pixel.ts): mesmo nome
// e mesmo event_id, então a Meta conta uma vez só.
// Só funciona na loja no ar e com META_CAPI_ACCESS_TOKEN. Nada aqui pode lançar erro
// nem ir pro log com dado da cliente ou com o token.

const URL_EVENTOS = "https://graph.facebook.com/v27.0/1695842365070036/events";
const TEMPO_LIMITE = 4_000;

// O site de teste também tem compras (de mentira): nunca envia, mesmo com a variável lá
const token = () =>
  process.env.VERCEL_ENV === "production" ? process.env.META_CAPI_ACCESS_TOKEN?.trim() : undefined;

// Chaves minúsculas: vai no metadata do pagamento, e o Mercado Pago muda camelCase
export type Rastreio = { fbp?: string; fbc?: string; ip?: string; ua?: string };

// Cookies do pixel, IP e navegador de quem está comprando. O webhook é chamado pelo
// Mercado Pago, não pela cliente: o que não for guardado aqui não existe lá.
export async function rastreioDoCheckout(): Promise<Rastreio | undefined> {
  if (!token()) return undefined;
  try {
    const [c, h] = await Promise.all([cookies(), headers()]);
    const cookieDaMeta = (nome: string) => {
      const valor = c.get(nome)?.value ?? "";
      return /^fb\.\d+\.\d+\.[\w.-]{1,500}$/.test(valor) ? valor : undefined;
    };
    const ip = h.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
    return {
      fbp: cookieDaMeta("_fbp"),
      fbc: cookieDaMeta("_fbc"),
      ip: isIP(ip) ? ip : undefined,
      ua: h.get("user-agent")?.slice(0, 500) || undefined,
    };
  } catch {
    return undefined;
  }
}

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

// Só dígitos, com DDI, como a Meta pede. Número que não é brasileiro válido fica de fora.
function telefoneComDdi(telefone: string): string | undefined {
  const n = telefone.replace(/\D/g, "").replace(/^0+/, "").replace(/^55(?=\d{10,11}$)/, "");
  return /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(n) ? `55${n}` : undefined;
}

export async function enviaCompraMeta(compra: {
  paymentId: string;
  aprovadoEm?: string;
  itens: Item[];
  total: number; // reais
  email: string;
  telefone?: string;
  rastreio?: Rastreio;
}): Promise<void> {
  const access_token = token();
  if (!access_token) return;
  try {
    const { email, rastreio } = compra;
    const telefone = telefoneComDdi(compra.telefone ?? "");
    const res = await fetch(URL_EVENTOS, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(TEMPO_LIMITE),
      body: JSON.stringify({
        access_token,
        test_event_code: process.env.META_CAPI_TEST_EVENT_CODE?.trim() || undefined,
        data: [
          {
            event_name: "Purchase",
            event_id: idDaCompra(compra.paymentId),
            event_time: Math.floor((Date.parse(compra.aprovadoEm ?? "") || Date.now()) / 1000),
            action_source: "website",
            event_source_url: `${process.env.NEXT_PUBLIC_APP_URL}/checkout/sucesso`,
            user_data: {
              em: [sha256(email.trim().toLowerCase())],
              ph: telefone && [sha256(telefone)],
              client_ip_address: rastreio?.ip,
              client_user_agent: rastreio?.ua,
              fbp: rastreio?.fbp,
              fbc: rastreio?.fbc,
            },
            custom_data: dados(compra.itens, compra.total),
          },
        ],
      }),
    });
    const erro = res.ok ? null : (await res.json().catch(() => null))?.error;
    if (res.ok) console.log("[meta-capi] compra enviada", res.status);
    else console.error("[meta-capi] recusada", res.status, erro?.code, erro?.error_subcode);
  } catch (err) {
    console.error("[meta-capi] sem resposta", err instanceof Error ? err.name : "erro");
  }
}
