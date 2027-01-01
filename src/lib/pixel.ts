// Eventos do pixel da Meta. O pixel vem pelo GTM, só em produção, e pode chegar
// depois da página: por isso os eventos esperam o fbq em vez de desistir.
// Valores em reais. Nunca mandar dado da cliente (nome, e-mail, CPF, endereço).

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

export type Item = { slug: string; qty: number };

const ESPERA_MAX = 15_000;
const INTERVALO = 250;

// Roda `enviar` quando o pixel estiver pronto. Devolve como cancelar a espera.
function quandoPronto(enviar: (fbq: NonNullable<Window["fbq"]>) => void): () => void {
  if (window.fbq) {
    enviar(window.fbq);
    return () => {};
  }
  const inicio = Date.now();
  const timer = setInterval(() => {
    if (window.fbq) {
      clearInterval(timer);
      enviar(window.fbq);
    } else if (Date.now() - inicio >= ESPERA_MAX) {
      clearInterval(timer);
    }
  }, INTERVALO);
  return () => clearInterval(timer);
}

// O mesmo id (slug) e tipo em todos os eventos, inclusive na compra enviada pelo
// servidor (src/lib/meta-capi.ts)
export function dados(itens: Item[], value: number) {
  return {
    content_type: "product",
    content_ids: [...new Set(itens.map((i) => i.slug))],
    contents: itens.map((i) => ({ id: i.slug, quantity: i.qty })),
    num_items: itens.reduce((s, i) => s + i.qty, 0),
    value: Math.round(value * 100) / 100,
    currency: "BRL",
  };
}

export function pixelViewContent(slug: string, name: string, price: number) {
  return quandoPronto((fbq) =>
    fbq("track", "ViewContent", { ...dados([{ slug, qty: 1 }], price), content_name: name })
  );
}

export function pixelAddToCart(slug: string, name: string, price: number, qty: number) {
  quandoPronto((fbq) =>
    fbq("track", "AddToCart", { ...dados([{ slug, qty }], price * qty), content_name: name })
  );
}

export function pixelInitiateCheckout(itens: Item[], total: number) {
  quandoPronto((fbq) => fbq("track", "InitiateCheckout", dados(itens, total)));
}

// ── Compra ──────────────────────────────────────────────────────────────────
// O pedido fica guardado no navegador entre a ida ao Mercado Pago e a volta.

const PEDIDO = "carnavei_pixel_pedido";

type Pedido = { preferenceId: string; total: number; itens: Item[] };

// O webhook recebe o mesmo id de pagamento e envia a mesma compra pelo servidor: com
// o id igual, a Meta não conta em dobro.
export const idDaCompra = (paymentId: string) => `purchase_${paymentId}`;

export function guardaPedidoDoPixel(pedido: Pedido) {
  try {
    localStorage.setItem(PEDIDO, JSON.stringify(pedido));
  } catch {
    // Navegador sem armazenamento: perde o evento, nunca a venda
  }
}

function lePedido(): Pedido | null {
  try {
    return JSON.parse(localStorage.getItem(PEDIDO) ?? "null");
  } catch {
    return null;
  }
}

// `volta`: parâmetros que o Mercado Pago põe no endereço da página de sucesso.
// Só pagamento aprovado e do pedido guardado vira Purchase. O pedido é apagado ao
// enviar, então recarregar a página não repete o evento.
export function pixelPurchase(volta: URLSearchParams): () => void {
  const status = volta.get("status") ?? volta.get("collection_status");
  const paymentId = volta.get("payment_id") ?? volta.get("collection_id") ?? "";
  const preferenceId = volta.get("preference_id");
  if (status !== "approved" || !/^\d+$/.test(paymentId)) return () => {};

  return quandoPronto((fbq) => {
    const pedido = lePedido();
    if (!pedido || !(pedido.total > 0) || !pedido.itens?.length) return;
    if (preferenceId && preferenceId !== pedido.preferenceId) return;
    localStorage.removeItem(PEDIDO);
    fbq("track", "Purchase", dados(pedido.itens, pedido.total), {
      eventID: idDaCompra(paymentId),
    });
  });
}
