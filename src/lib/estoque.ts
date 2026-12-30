import { db } from "@/lib/db";
import { estoqueLimitado } from "@/lib/sale";
import type { CartItem } from "@/lib/session";

// Variante do tamanho escolhido; sem tamanho correspondente, a primeira.
export function varianteDoTamanho<V extends { attributeValues: { value: string }[] }>(
  variants: V[] | undefined,
  size: string
): V | undefined {
  return (
    variants?.find((v) => v.attributeValues.some((a) => a.value === size)) ?? variants?.[0]
  );
}

// Sacola que ainda pode ser vendida: sem peça que saiu da loja e, no SALE, sem
// passar do estoque. Usada na sacola e de novo antes de cobrar.
export async function ajustaSacola(cart: CartItem[]): Promise<CartItem[]> {
  if (!cart.length) return cart;
  const products = await db.product.findMany({
    where: { slug: { in: cart.map((i) => i.slug) }, status: "ACTIVE" },
    include: { variants: { include: { attributeValues: true } } },
  });

  const usado = new Map<string, number>();
  return cart.flatMap((item) => {
    const product = products.find((p) => p.slug === item.slug);
    const variant = varianteDoTamanho(product?.variants, item.size);
    if (!variant) return [];
    if (!estoqueLimitado(item.slug)) return [item];
    const jaUsado = usado.get(variant.id) ?? 0;
    const qty = Math.min(item.qty, variant.stock - jaUsado);
    if (qty <= 0) return [];
    usado.set(variant.id, jaUsado + qty);
    return [qty === item.qty ? item : { ...item, qty }];
  });
}
