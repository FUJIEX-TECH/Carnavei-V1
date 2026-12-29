import { db } from "@/lib/db";
import type { CartItem } from "@/lib/session";

export const isSobMedida = (details: string) => details.startsWith("Feito sob medida");

// Peças sob medida do pedido e o link que abre o WhatsApp com a mensagem pronta.
// O número fica só no servidor (WHATSAPP_MEDIDAS): sem ele, a tela avisa que a loja chama.
export async function getMedidas(items: CartItem[]) {
  if (!items.length) return null;

  const products = await db.product.findMany({
    where: { slug: { in: items.map((i) => i.slug) } },
    select: { slug: true, name: true, details: true },
  });
  const pecas = items.flatMap((i) => {
    const p = products.find((x) => x.slug === i.slug);
    if (!p || !isSobMedida(p.details ?? "")) return [];
    return `${i.qty > 1 ? `${i.qty}x ` : ""}${p.name}, tamanho ${i.size}`;
  });
  if (!pecas.length) return null;

  const numero = (process.env.WHATSAPP_MEDIDAS ?? "").replace(/\D/g, "");
  const mensagem = [
    `Oi! Comprei na Carnavei: ${pecas.join("; ")}.`,
    "Minhas medidas:",
    "Tamanho do sutiã: ",
    "Altura: ",
    "Comprimento do busto: ",
  ].join("\n");

  return {
    pecas,
    link: numero ? `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}` : null,
  };
}
