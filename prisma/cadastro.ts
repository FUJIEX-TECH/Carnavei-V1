// Parte comum de add-colecao-2027.ts e add-sale-2027.ts: mostra ou grava as peças novas.
// Só cria: peça que já existe é pulada, e nenhum pedido é lido além da contagem no banco de teste.
import { neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";
import type { lerOpcoes } from "./banco-teste";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

export const conectar = (url: string) =>
  new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) } as never);

type PecaNova = {
  slug: string;
  name: string;
  category: string;
  eyebrow: string;
  tagline: string;
  blurb: string;
  details: string;
  images: string[]; // a primeira é a capa
  thumbnail?: string;
  price: number; // centavos
  estoque: Record<string, number>; // por tamanho
  weight: number;
  width: number;
  height: number;
  length: number;
  pendente: string[];
  rotulo: string; // como aparece na tela
};

export async function cadastrar(pecas: PecaNova[], { url, teste, aplicar, comPendencias }: ReturnType<typeof lerOpcoes>) {
  const prisma = conectar(url);
  try {
    // No banco de teste, pedido é compra de teste em andamento. A loja no ar tem pedidos de verdade.
    const pedidos = teste ? await prisma.order.count() : 0;
    if (pedidos) throw new Error(`há ${pedidos} pedido(s) no banco de teste: nada foi gravado`);

    const novas: PecaNova[] = [];
    for (const p of pecas) {
      if (await prisma.product.findUnique({ where: { slug: p.slug } })) {
        console.log(`  já existe, pulando: ${p.rotulo}`);
        continue;
      }
      if (p.pendente.length) console.log(`  a confirmar em ${p.name}: ${p.pendente.join(", ")}`);
      if (p.pendente.length && !comPendencias) {
        console.log(`  não cadastrado: ${p.rotulo}`);
        continue;
      }
      if (!aplicar) {
        console.log(`  cadastraria: ${p.rotulo}`);
        continue;
      }
      novas.push(p);
    }
    if (!novas.length) return;

    await prisma.$transaction(async (tx) => {
      if (teste && await tx.order.count()) throw new Error("entrou pedido agora: nada foi gravado");
      for (const p of novas) {
        const product = await tx.product.create({
          data: {
            slug: p.slug,
            name: p.name,
            category: p.category,
            eyebrow: p.eyebrow,
            tagline: p.tagline,
            blurb: p.blurb,
            details: p.details,
            hero: p.images[0],
            heroExclude: true,
            thumbnail: p.thumbnail,
            images: p.images,
            status: "ACTIVE",
          },
        });
        const attribute = await tx.productAttribute.create({
          data: { name: "Tamanho", productId: product.id },
        });
        for (const [size, stock] of Object.entries(p.estoque)) {
          const value = await tx.attributeValue.create({
            data: { value: size, attributeId: attribute.id },
          });
          await tx.productVariant.create({
            data: {
              sku: `${p.slug}-${size === "Único" ? "unico" : size.toLowerCase().replace("/", "-")}`,
              price: p.price,
              stock,
              images: [],
              weight: p.weight,
              width: p.width,
              height: p.height,
              length: p.length,
              productId: product.id,
              attributeValues: { connect: { id: value.id } },
            },
          });
        }
      }
    }, { maxWait: 10000, timeout: 120000 });
    for (const { rotulo } of novas) console.log(`  cadastrado: ${rotulo}`);
  } finally {
    await prisma.$disconnect();
  }
}
