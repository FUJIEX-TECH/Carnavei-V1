// Aplica no banco a lista de brincos da Manon (31/12/2026). Os add-*.ts pulam peça que já
// existe; este altera. Só mexe em preço, rótulo e estoque dos brincos em "ajustes".
//
//   npx tsx prisma/update-brincos-2027.ts             só mostra antes e depois
//   npx tsx prisma/update-brincos-2027.ts --aplicar   grava
//
// Só roda no banco de teste (ver banco-teste.ts). Recusa rodar se houver pedido: acertar o estoque pela planilha apagaria a baixa da venda.
// Quem vende sem limite é definido em src/lib/sale.ts, não no banco: publique o código junto.
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env") });

import { neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";
import { REFAZ_RAPIDO, estoqueLimitado } from "../src/lib/sale";
import { urlDoBancoDeTeste } from "./banco-teste";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

type Ajuste = { slug: string; price?: number; eyebrow?: string; stock?: number };

const ajustes: Ajuste[] = [
  // Sai do SALE e vira venda normal
  { slug: "brinco-abre-alas", price: 3500, eyebrow: "Carnaval 2027" },
  // Limitados à quantidade da planilha (aba SALE)
  { slug: "brinco-cachos-verde", stock: 10 },
  { slug: "brinco-cachos-bronze", stock: 4 },
  { slug: "brinco-cachos-lilas", stock: 1 },
  { slug: "brinco-samba-roxo", stock: 5 },
  { slug: "brinco-confete", stock: 11 },
  { slug: "brinco-fitas", stock: 2 },
];

const emReais = (centavos: number) => `R$ ${(centavos / 100).toFixed(2)}`;

async function main() {
  const url = urlDoBancoDeTeste();
  const aplicar = process.argv.includes("--aplicar");

  // O código tem de concordar com a lista, senão a loja vende com o limite errado
  for (const a of ajustes) {
    if (estoqueLimitado(a.slug) !== (a.stock !== undefined)) {
      throw new Error(`${a.slug}: o limite de estoque em src/lib/sale.ts não bate com a lista`);
    }
  }

  const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) } as never);
  const ler = async () => {
    const produtos = await prisma.product.findMany({
      where: { slug: { in: ajustes.map((a) => a.slug) } },
      include: { variants: true },
    });
    return ajustes.map((a) => {
      const p = produtos.find((x) => x.slug === a.slug);
      if (p?.variants.length !== 1) throw new Error(`${a.slug}: não cadastrado ou com mais de um tamanho`);
      return { ...a, atual: p, variante: p.variants[0] };
    });
  };
  const mostrar = (itens: Awaited<ReturnType<typeof ler>>) => {
    for (const { atual, variante, stock } of itens) {
      const estoque = stock === undefined ? "sem limite" : `estoque ${variante.stock}`;
      console.log(`  ${atual.name}: ${emReais(variante.price)}, "${atual.eyebrow}", ${estoque}`);
    }
  };

  try {
    const pedidos = await prisma.order.count();
    if (pedidos) throw new Error(`há ${pedidos} pedido(s) no banco: nada foi alterado`);

    const itens = await ler();
    console.log("Antes:");
    mostrar(itens);

    if (aplicar) {
      await prisma.$transaction(async (tx) => {
        if (await tx.order.count()) throw new Error("entrou pedido agora: nada foi alterado");
        for (const { atual, variante, price, eyebrow, stock } of itens) {
          if (eyebrow) await tx.product.update({ where: { id: atual.id }, data: { eyebrow } });
          await tx.productVariant.update({ where: { id: variante.id }, data: { price, stock } });
        }
      }, { timeout: 20000 });
    }

    console.log(aplicar ? "Depois (lido do banco):" : "Depois (simulação, nada foi gravado):");
    mostrar(aplicar ? await ler() : itens.map((i) => ({
      ...i,
      atual: { ...i.atual, eyebrow: i.eyebrow ?? i.atual.eyebrow },
      variante: { ...i.variante, price: i.price ?? i.variante.price, stock: i.stock ?? i.variante.stock },
    })));

    // Estes não mudam no banco: quem tira o limite é o código
    const livres = await prisma.product.findMany({ where: { slug: { in: REFAZ_RAPIDO } }, select: { slug: true, name: true } });
    console.log(`Sem limite pelo código: ${REFAZ_RAPIDO.map((s) => livres.find((p) => p.slug === s)?.name ?? `${s} (não cadastrado)`).join(", ")}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
