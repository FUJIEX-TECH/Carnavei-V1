import { db } from "@/lib/db";

export const ME_BASE =
  process.env.MELHOR_ENVIO_ENV === "sandbox"
    ? "https://sandbox.melhorenvio.com.br"
    : "https://melhorenvio.com.br";

const UA = "Carnavei (fernando.fujie@gmail.com)";
const PROVIDER = "melhor_envio";
const RENEW_THRESHOLD_MS = 5 * 24 * 60 * 60 * 1000; // renova com 5 dias de folga
// O refresh_token do Melhor Envio vale ~45 dias e o access_token ~30: passados
// ~15 dias do vencimento do access_token, o refresh também morreu. Depois disso
// não adianta tentar renovar (só gera latência e erro no log a cada cotação).
const REFRESH_GRACE_MS = 15 * 24 * 60 * 60 * 1000;
const EXPIRY_WARN_MS = 30 * 24 * 60 * 60 * 1000; // avisa no log com < 30 dias
const WARN_EVERY_MS = 12 * 60 * 60 * 1000;

// Token pessoal gerado no painel do Melhor Envio (longa duração, sem refresh).
// Colado pelo Fernando na Vercel (Production, Sensitive). Tem prioridade sobre o
// registro OAuth do banco quando este venceu ou responde 401.
const ENV_TOKEN_NAME = "MELHOR_ENVIO_API_TOKEN";

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
};

async function refreshToken(refresh: string): Promise<TokenResponse> {
  const res = await fetch(`${ME_BASE}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": UA },
    body: JSON.stringify({
      grant_type: "refresh_token",
      refresh_token: refresh,
      client_id: process.env.MELHOR_ENVIO_CLIENT_ID,
      client_secret: process.env.MELHOR_ENVIO_CLIENT_SECRET,
    }),
  });
  if (!res.ok) throw new Error(`refresh Melhor Envio falhou: ${res.status} ${await res.text()}`);
  return res.json();
}

// Lê o "exp" de um JWT sem validar assinatura (só pra avisar do vencimento).
// Nunca loga o token.
function jwtExpiry(token: string): Date | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const json = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { exp?: number };
    return typeof json.exp === "number" ? new Date(json.exp * 1000) : null;
  } catch {
    return null;
  }
}

let lastWarnAt = 0;
function warnIfEnvTokenExpiring(token: string) {
  const now = Date.now();
  if (now - lastWarnAt < WARN_EVERY_MS) return;
  const exp = jwtExpiry(token);
  if (!exp) return;
  const left = exp.getTime() - now;
  const data = exp.toISOString().slice(0, 10);
  if (left <= 0) {
    lastWarnAt = now;
    console.error(
      `[melhor-envio] ${ENV_TOKEN_NAME} VENCEU em ${data}. Gere um token novo no painel do Melhor Envio e troque a variável na Vercel.`
    );
  } else if (left < EXPIRY_WARN_MS) {
    lastWarnAt = now;
    const dias = Math.ceil(left / 86_400_000);
    console.warn(
      `[melhor-envio] ${ENV_TOKEN_NAME} vence em ${dias} dia(s) (${data}). Gere um token novo no painel do Melhor Envio e troque a variável na Vercel.`
    );
  }
}

// Tokens candidatos, em ordem de preferência. O 1º que não der 401 é usado.
//  1. Registro OAuth do banco, se ainda válido (renova via refresh quando perto
//     de vencer e o refresh ainda está vivo).
//  2. Token pessoal da env MELHOR_ENVIO_API_TOKEN.
// O registro do banco nunca é apagado; só é pulado quando venceu.
export async function getMelhorEnvioTokens(): Promise<string[]> {
  // Dev/sandbox: token fixo da env (não usa o banco, que guarda o de produção).
  if (process.env.MELHOR_ENVIO_ENV === "sandbox") {
    return [process.env.MELHOR_ENVIO_TOKEN ?? ""];
  }

  const tokens: string[] = [];
  const envToken = process.env[ENV_TOKEN_NAME]?.trim();

  let rec: Awaited<ReturnType<typeof db.integrationToken.findUnique>> = null;
  try {
    rec = await db.integrationToken.findUnique({ where: { provider: PROVIDER } });
  } catch (err) {
    console.error("[melhor-envio] falha ao ler integration_tokens", err);
  }

  if (rec) {
    const now = Date.now();
    const left = rec.expiresAt.getTime() - now;
    if (left > RENEW_THRESHOLD_MS) {
      tokens.push(rec.accessToken);
    } else if (left > -REFRESH_GRACE_MS) {
      // Perto de vencer (ou vencido há pouco) → tenta renovar e persiste
      try {
        const t = await refreshToken(rec.refreshToken);
        await db.integrationToken.update({
          where: { provider: PROVIDER },
          data: {
            accessToken: t.access_token,
            refreshToken: t.refresh_token,
            expiresAt: new Date(now + t.expires_in * 1000),
          },
        });
        tokens.push(t.access_token);
      } catch (err) {
        console.error("[melhor-envio-refresh]", err);
        if (left > 0) tokens.push(rec.accessToken); // ainda válido por alguns dias
      }
    }
    // Vencido há mais que a folga do refresh: registro morto, segue pra env.
  }

  if (envToken) {
    warnIfEnvTokenExpiring(envToken);
    tokens.push(envToken);
  } else if (!tokens.length) {
    console.error(
      `[melhor-envio] sem token válido: o OAuth do banco venceu e ${ENV_TOKEN_NAME} não está configurada na Vercel.`
    );
  }

  // Compat: sem registro no banco e sem a env nova, usa a env antiga.
  if (!tokens.length && !rec && process.env.MELHOR_ENVIO_TOKEN) {
    tokens.push(process.env.MELHOR_ENVIO_TOKEN);
  }

  return tokens;
}

// Compat com chamadas antigas: devolve o token preferido.
export async function getMelhorEnvioToken(): Promise<string> {
  return (await getMelhorEnvioTokens())[0] ?? "";
}

// fetch autenticado na API do Melhor Envio: tenta cada token candidato e passa
// pro próximo quando a resposta é 401 (token vencido/revogado).
export async function melhorEnvioFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const tokens = await getMelhorEnvioTokens();
  if (!tokens.length) tokens.push("");
  let res: Response | null = null;
  for (let i = 0; i < tokens.length; i++) {
    res = await fetch(`${ME_BASE}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": UA,
        ...(init.headers as Record<string, string> | undefined),
        Authorization: `Bearer ${tokens[i]}`,
      },
    });
    if (res.status !== 401) return res;
    if (i < tokens.length - 1) console.warn("[melhor-envio] 401 com o token preferido; tentando o próximo");
  }
  return res!;
}

// ─── Cotação de frete ────────────────────────────────────────────────────────

export type ShippingOption = {
  id: number;
  name: string;
  company: string;
  price: number; // reais
  days: number;
};

export type QuoteResult =
  | { ok: true; options: ShippingOption[] }
  | { ok: false; status: number; error: string };

// Cota o frete no Melhor Envio a partir de slugs/quantidades (dimensões e preço
// vêm do banco, nunca do navegador). Usada pela rota de cálculo e pelo checkout,
// que re-cota pra não confiar no preço de frete enviado pelo cliente.
export async function quoteShipping(
  cep: string,
  items: { slug: string; qty: number }[]
): Promise<QuoteResult> {
  const slugs = items.map((i) => i.slug);
  const products = await db.product.findMany({
    where: { slug: { in: slugs } },
    include: { variants: true },
  });

  const meProducts = items.flatMap(({ slug, qty }) => {
    const product = products.find((p) => p.slug === slug);
    const variant = product?.variants[0];
    if (!variant) return [];
    return {
      id: slug,
      width: variant.width,
      height: variant.height,
      length: variant.length,
      weight: variant.weight / 1000, // gramas → kg
      insurance_value: variant.price / 100, // centavos → reais
      quantity: qty,
    };
  });

  if (!meProducts.length) return { ok: false, status: 400, error: "Nenhum produto encontrado" };

  const fromCep = (process.env.MELHOR_ENVIO_FROM_CEP ?? "").replace(/\D/g, "");
  const toCep = cep.replace(/\D/g, "");

  const res = await melhorEnvioFetch("/api/v2/me/shipment/calculate", {
    method: "POST",
    body: JSON.stringify({
      from: { postal_code: fromCep },
      to: { postal_code: toCep },
      products: meProducts,
      options: { receipt: false, own_hand: false },
    }),
  });

  if (!res.ok) return { ok: false, status: res.status, error: await res.text() };

  const data = (await res.json()) as Array<{
    id: number;
    name: string;
    price: string;
    delivery_time: number;
    company: { name: string };
    error?: string;
  }>;

  const options = data
    .filter((o) => !o.error && o.price)
    .map((o) => ({
      id: o.id,
      name: o.name,
      company: o.company.name,
      price: Math.round(parseFloat(o.price) * 100) / 100,
      days: o.delivery_time,
    }))
    .sort((a, b) => a.price - b.price);

  return { ok: true, options };
}
