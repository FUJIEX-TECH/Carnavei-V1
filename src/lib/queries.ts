import { db } from "./db";
import type { Product } from "./products";
import { ordenarVitrine } from "@/lib/vitrine";
import { precoOriginal } from "@/lib/sale";
import type { CartItem } from "@/lib/session";

const productInclude = {
  variants: {
    include: {
      attributeValues: {
        include: { attribute: true },
      },
    },
  },
} as const;

type DbProduct = Awaited<ReturnType<typeof db.product.findFirst>> & {
  variants: Array<{
    price: number;
    stock: number;
    attributeValues: Array<{
      value: string;
      attribute: { name: string };
    }>;
  }>;
};

// O banco não garante a ordem dos tamanhos
const ORDEM_TAMANHOS = ["PP", "P", "M", "G", "GG"];

function toProduct(p: NonNullable<DbProduct>): Product {
  const sizeAttr = p.variants[0]?.attributeValues.find(
    (av) => av.attribute.name === "Tamanho"
  );

  const sizes = p.variants
    .flatMap((v) =>
      v.attributeValues
        .filter((av) => av.attribute.name === "Tamanho")
        .map((av) => av.value)
    )
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .sort((a, b) => ORDEM_TAMANHOS.indexOf(a) - ORDEM_TAMANHOS.indexOf(b));

  const soldOutSizes = p.variants
    .filter((v) => v.stock === 0)
    .flatMap((v) =>
      v.attributeValues
        .filter((av) => av.attribute.name === "Tamanho")
        .map((av) => av.value)
    );

  const price = p.variants[0]?.price ?? 0;

  return {
    id: p.slug,
    name: p.name,
    category: p.category,
    price: price / 100,
    originalPrice: precoOriginal(p.slug, price / 100),
    eyebrow: p.eyebrow ?? "",
    tagline: p.tagline ?? "",
    hero: p.hero ?? p.images[0] ?? "",
    heroPosition: p.heroPosition ?? undefined,
    heroExclude: p.heroExclude,
    thumbnail: p.thumbnail ?? undefined,
    images: p.images,
    blurb: p.blurb ?? "",
    details: p.details ?? "",
    sizes,
    soldOutSizes,
  };
}

export async function getProducts(): Promise<Product[]> {
  const rows = await db.product.findMany({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    include: productInclude,
  });
  return ordenarVitrine(rows.map(toProduct));
}

// Tira da sacola a peça que saiu da loja depois de ter sido adicionada
export async function soAtivos(cart: CartItem[]): Promise<CartItem[]> {
  if (!cart.length) return cart;
  const ativos = await db.product.findMany({
    where: { slug: { in: cart.map((i) => i.slug) }, status: "ACTIVE" },
    select: { slug: true },
  });
  return cart.filter((i) => ativos.some((p) => p.slug === i.slug));
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const row = await db.product.findFirst({
    where: { slug, status: "ACTIVE" },
    include: productInclude,
  });
  if (!row) return null;
  return toProduct(row);
}
