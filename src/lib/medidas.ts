import { db } from "@/lib/db";
import { isSobMedida } from "@/lib/sob-medida";
import type { CartItem } from "@/lib/session";

// O que a cliente precisa passar, por categoria: campo da mensagem e como a tela e o e-mail pedem.
// Categoria fora da lista usa as medidas do top. As da saia ainda são provisórias: a Carnavei confirma.
const MEDIDAS_TOP = [
  ["Tamanho do sutiã", "do tamanho do seu sutiã"],
  ["Altura", "da sua altura"],
  ["Comprimento do busto", "do comprimento do busto"],
];
const MEDIDAS: Record<string, string[][]> = {
  "Saia": [
    ["Cintura", "da medida da sua cintura"],
    ["Quadril", "da medida do seu quadril"],
    ["Altura", "da sua altura"],
  ],
};

// Peças sob medida do pedido e o link que abre o WhatsApp com a mensagem pronta.
// O número fica só no servidor (WHATSAPP_MEDIDAS): sem ele, a tela avisa que a loja chama.
export async function getMedidas(items: CartItem[]) {
  if (!items.length) return null;

  const products = await db.product.findMany({
    where: { slug: { in: items.map((i) => i.slug) } },
    select: { slug: true, name: true, category: true, details: true },
  });
  const pedidas = new Map<string, string>();
  const pecas = items.flatMap((i) => {
    const p = products.find((x) => x.slug === i.slug);
    if (!p || !isSobMedida(p.details)) return [];
    for (const [campo, frase] of MEDIDAS[p.category] ?? MEDIDAS_TOP) pedidas.set(campo, frase);
    return `${i.qty > 1 ? `${i.qty}x ` : ""}${p.name}${i.size === "Único" ? "" : `, tamanho ${i.size}`}`;
  });
  if (!pecas.length) return null;

  const numero = (process.env.WHATSAPP_MEDIDAS ?? "").replace(/\D/g, "");
  const mensagem = [
    `Oi! Comprei na Carnavei: ${pecas.join("; ")}.`,
    "Minhas medidas:",
    ...[...pedidas.keys()].map((campo) => `${campo}: `),
  ].join("\n");

  return {
    pecas,
    campos: [...pedidas.keys()],
    // Ex.: "do tamanho do seu sutiã, da sua altura e do comprimento do busto"
    precisa: [...pedidas.values()].join(", ").replace(/, ([^,]*)$/, " e $1"),
    link: numero ? `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}` : null,
  };
}
