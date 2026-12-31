// Aplica no banco as respostas da Manon (31/12/2026) nas peças que o add-colecao-2027.ts já
// cadastrou: pesos confirmados, sob medida, os nomes do Top Colorê e dos Headpieces Maldivas, a caixa do
// Bucket e o preço dos brincos novos. Acerta também as fotos pelas que existem em public/images
// (ver fotos.ts). Só mexe no que está em "ajustes".
//
//   npx tsx prisma/update-colecao-2027.ts             só mostra antes e depois
//   npx tsx prisma/update-colecao-2027.ts --aplicar   grava
//   --com-pedidos                                     aceita banco com pedido: só depois de conferir a compra de teste
//
// Só roda no banco de teste (ver banco-teste.ts) e recusa se houver pedido, a não ser com --com-pedidos.
// Não mexe em pedido nem em estoque. Pode rodar de novo.
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env") });

import { neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";
import { SOB_MEDIDA, isSobMedida } from "../src/lib/sob-medida";
import { urlDoBancoDeTeste } from "./banco-teste";
import { fotos } from "./fotos";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

type Ajuste = {
  slug: string;
  weight: number;
  sobMedida?: boolean;
  name?: string;
  semFotos?: boolean;
  price?: number; // centavos
  caixa?: { width: number; height: number; length: number };
};

const ajustes: Ajuste[] = [
  { slug: "bucket-confete", weight: 150, caixa: { width: 15, height: 5, length: 20 } },
  { slug: "tiara-frida", weight: 250 },
  { slug: "headpiece-maldiva-prata", weight: 100, name: "Headpiece Maldivas Prata" },
  { slug: "headpiece-maldiva-perolado", weight: 100, name: "Headpiece Maldivas Perolado" },
  { slug: "pochete-bossa-rosa", weight: 400 },
  { slug: "pochete-bossa-laranja", weight: 400 },
  { slug: "pochete-bossa-azul", weight: 400 },
  { slug: "top-flor-de-prata", weight: 200, sobMedida: true, semFotos: true } /* as fotos dele têm ordem própria */,
  { slug: "top-degrade", weight: 300, sobMedida: true },
  { slug: "top-colore", weight: 400, sobMedida: true, name: "Top Colorê" },
  { slug: "saia-degrade", weight: 200, sobMedida: true },
  { slug: "brinco-samba-azul", weight: 100, price: 4000 },
  { slug: "brinco-cachos-azul", weight: 100, price: 4000 },
  { slug: "brinco-flor-de-carnaval", weight: 100, price: 4000 },
  { slug: "brinco-cachos-prata", weight: 100 },
];

async function main() {
  const url = urlDoBancoDeTeste();
  const aplicar = process.argv.includes("--aplicar");
  const comPedidos = process.argv.includes("--com-pedidos");
  const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) } as never);
  const ler = async () => {
    const produtos = await prisma.product.findMany({
      where: { slug: { in: ajustes.map((a) => a.slug) } },
      include: { variants: true },
    });
    return ajustes.map((a) => {
      const p = produtos.find((x) => x.slug === a.slug);
      if (!p?.variants.length) throw new Error(`${a.slug}: não cadastrado`);
      const atual = p.details ?? "";
      const details = a.sobMedida && !isSobMedida(atual)
        ? `${SOB_MEDIDA} · ` + atual.charAt(0).toLowerCase() + atual.slice(1)
        : atual;
      const f = a.semFotos ? { images: p.images, hero: p.hero, thumbnail: p.thumbnail } : fotos(a.slug);
      if (!f.images.length) throw new Error(`${a.slug}: sem foto em public/images`);
      return {
        id: p.id,
        atual: { name: p.name, details: atual, images: p.images, hero: p.hero, thumbnail: p.thumbnail },
        novo: { name: a.name ?? p.name, details, ...f },
        variantes: p.variants,
        medidas: { weight: a.weight, price: a.price, ...a.caixa },
      };
    });
  };
  const mostrar = (itens: Awaited<ReturnType<typeof ler>>) => {
    for (const { atual, variantes } of itens) {
      const envio = [...new Set(variantes.map((v) => `R$ ${(v.price / 100).toFixed(2)}, ${v.weight} g, caixa ${v.width} x ${v.length} x ${v.height}`))];
      console.log(`  ${atual.name}: ${envio.join(" / ")}, ${atual.images.length} foto(s)${isSobMedida(atual.details) ? ", sob medida" : ""}`);
    }
  };

  try {
    const pedidos = await prisma.order.count();
    if (pedidos && !comPedidos) throw new Error(`há ${pedidos} pedido(s) no banco: nada foi alterado. Compra de teste já conferida? Use --com-pedidos`);

    const itens = await ler();
    console.log("Antes:");
    mostrar(itens);

    if (aplicar) {
      await prisma.$transaction(async (tx) => {
        if ((await tx.order.count()) !== pedidos) throw new Error("entrou pedido agora: nada foi alterado");
        for (const { id, medidas, novo } of itens) {
          await tx.product.update({ where: { id }, data: novo });
          await tx.productVariant.updateMany({ where: { productId: id }, data: medidas });
        }
      }, { maxWait: 10000, timeout: 60000 });
    }

    console.log(aplicar ? "Depois (lido do banco):" : "Depois (simulação, nada foi gravado):");
    mostrar(aplicar ? await ler() : itens.map((i) => ({
      ...i,
      atual: i.novo,
      variantes: i.variantes.map((v) => ({ ...v, ...i.medidas, price: i.medidas.price ?? v.price })),
    })));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
