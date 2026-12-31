// Cadastra os produtos do Carnaval 2027. Não apaga nem altera nada que já existe.
//
//   npx tsx prisma/add-carnaval-2027.ts                              só mostra o que faria
//   npx tsx prisma/add-carnaval-2027.ts --aplicar                    cadastra no banco de teste os que não têm pendência
//   npx tsx prisma/add-carnaval-2027.ts --aplicar --com-pendencias   cadastra todos (só no banco de teste)
//   npx tsx prisma/add-carnaval-2027.ts --aplicar --loja-no-ar       cadastra na loja no ar os que não têm pendência
//
// O destino é o DATABASE_URL; a primeira linha diz se é o banco de teste ou outro (ver banco-teste.ts).
// Grava tudo ou nada. Pode rodar com pedidos no banco: só cria peça que ainda não existe.
// Na loja no ar: backup do banco antes, e simular antes de aplicar.
// "pendente" lista o que ainda é provisório. Resolveu com a Carnavei: corrija o valor e tire da lista.
// "home: true" abre a home em tela cheia. A ordem fica em src/lib/vitrine.ts.
// Publique as fotos (public/images) antes de cadastrar na loja no ar.
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env") });

import { neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";
import { SOB_MEDIDA } from "../src/lib/sob-medida";
import { bancoDeDestino } from "./banco-teste";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

const fotos = (slug: string, total: number) =>
  Array.from({ length: total }, (_, i) => `/images/${slug}-${i + 1}.jpg`);

const produtos = [
  {
    slug: "chapeu-deusa-do-sol",
    name: "Chapéu Deusa do Sol",
    category: "Chapéu",
    tagline: "O sol sai junto com você.",
    blurb: "Chapéu cowboy preto com brilho, um sol dourado de rosto esculpido na frente e medalhões espelhados em volta da copa. Na borda, uma fileira de guizos dourados balança a cada passo.",
    details: "Chapéu cowboy preto com textura brilhante · sol dourado em relevo · medalhões com centro espelhado · faixa de estrelas com strass · galão dourado com guizos na borda",
    heroPosition: "50% 8%", home: true,
    foto: 2, thumb: 9, total: 9,
    price: 20000, stock: 7, sizes: ["Único"],
    weight: 400, width: 30, height: 35, length: 45,
    pendente: [],
  },
  {
    slug: "top-flor-de-prata",
    name: "Top Flor de Prata",
    category: "Top",
    tagline: "Cinco flores e o look está pronto.",
    blurb: "Cinco flores de bolinhas prateadas, ligadas uma na outra, com alças trançadas do mesmo jeito. Vai por cima do biquíni, do body ou da camiseta e resolve o look do bloco.",
    details: `${SOB_MEDIDA} · pedraria de ABS prateada · 5 flores na faixa da frente · alças trançadas · corrente fina e fecho mosquetão nas costas · biquíni das fotos e enfeite de cabeça do vídeo não inclusos`,
    heroPosition: "50% 60%", home: true,
    foto: 2, thumb: 2, total: 10, porUltimo: 1,
    price: 20000, stock: 12, sizes: ["PP", "P", "M", "G", "GG"],
    weight: 200, width: 15, height: 8, length: 26,
    pendente: [],
  },
  {
    slug: "oculos-mirage",
    name: "Óculos Mirage",
    category: "Óculos",
    tagline: "Chega antes de você.",
    blurb: "Armação transparente, lente escura e arabescos prateados nas laterais. Em cada canto, uma flor de pedras com centro perolado solta correntes que acompanham cada movimento.",
    details: "Armação transparente · lentes escuras · arabescos em tom prata · flores de pedras com centro perolado · correntes pendentes dos dois lados",
    heroPosition: "45% 45%", home: true,
    foto: 4, thumb: 10, total: 11, porUltimo: 1,
    price: 9000, stock: 11, sizes: ["Único"],
    weight: 150, width: 25, height: 5, length: 30,
    pendente: [],
  },
  {
    slug: "earcuff-iara",
    name: "Earcuff Iara",
    category: "Brinco",
    tagline: "O mar pendurado na orelha.",
    blurb: "Earcuff prateado que contorna a orelha inteira. Dele descem correntes finas com conchas e discos furta-cor, como quem acabou de sair da água.",
    details: "Vendido por unidade · encaixe de orelha em tom prata · correntes finas com bolinhas · conchas · discos furta-cor",
    heroPosition: "80% 45%", home: true,
    foto: 2, thumb: 5, total: 10,
    price: 8000, stock: 4, sizes: ["Único"],
    weight: 150, width: 15, height: 5, length: 20,
    pendente: [],
  },
  {
    slug: "choker-euforia",
    name: "Choker Euforia",
    category: "Choker",
    tagline: "Impossível passar em silêncio.",
    blurb: "Gargantilha de quatro fios em tom prata, com bolinhas, corrente e esferas grandes. As franjas têm comprimentos diferentes e trazem dois pingentes de sino gravados. Quando você se mexe, a peça inteira se mexe.",
    details: "4 fios em tom prata · 11 franjas de comprimentos diferentes · 2 pingentes em forma de sino · fecho mosquetão na nuca",
    heroPosition: "center 45%", home: false,
    foto: 1, thumb: 1, total: 12,
    price: 9000, stock: 10, // montada na hora: 10 é só pra não aparecer esgotada
    sizes: ["Único"],
    weight: 150, width: 15, height: 5, length: 20,
    pendente: [],
  },
];

async function main() {
  const { url, teste } = bancoDeDestino();
  const aplicar = process.argv.includes("--aplicar");
  const comPendencias = process.argv.includes("--com-pendencias");
  const lojaNoAr = process.argv.includes("--loja-no-ar");
  if (comPendencias && !teste) throw new Error("--com-pendencias só vale no banco de teste. Nada foi feito");
  if (aplicar && !teste && !lojaNoAr) throw new Error("fora do banco de teste, --aplicar pede também --loja-no-ar. Nada foi feito");
  if (lojaNoAr && teste) throw new Error("--loja-no-ar foi pedido, mas o destino é o banco de teste. Nada foi feito");

  const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) } as never);
  try {
    const novas: { p: (typeof produtos)[number]; rotulo: string }[] = [];
    for (const p of produtos) {
      const rotulo = `${p.name} (R$ ${(p.price / 100).toFixed(2)}, estoque ${p.stock})`;
      if (await prisma.product.findUnique({ where: { slug: p.slug } })) {
        console.log(`  já existe, pulando: ${rotulo}`);
        continue;
      }
      if (p.pendente.length) console.log(`  a confirmar em ${p.name}: ${p.pendente.join(", ")}`);
      if (p.pendente.length && !comPendencias) {
        console.log(`  não cadastrado: ${rotulo}`);
        continue;
      }
      if (!aplicar) {
        console.log(`  cadastraria: ${rotulo}`);
        continue;
      }
      novas.push({ p, rotulo });
    }
    if (!novas.length) return;

    await prisma.$transaction(async (tx) => {
      for (const { p } of novas) {
        const todas = fotos(p.slug, p.total);
        const capa = todas[p.foto - 1];
        const fim = todas.filter((_, i) => i + 1 === p.porUltimo);
        // a capa abre a galeria; "porUltimo" manda uma foto pro fim
        const imgs = [capa, ...todas.filter((f) => f !== capa && !fim.includes(f)), ...fim];
        const product = await tx.product.create({
          data: {
            slug: p.slug,
            name: p.name,
            category: p.category,
            eyebrow: "Carnaval 2027",
            tagline: p.tagline,
            blurb: p.blurb,
            details: p.details,
            hero: p.home ? `/images/${p.slug}-capa.jpg` : capa,
            heroPosition: p.heroPosition,
            heroExclude: !p.home,
            thumbnail: todas[p.thumb - 1],
            images: imgs,
            status: "ACTIVE",
          },
        });
        const attribute = await tx.productAttribute.create({
          data: { name: "Tamanho", productId: product.id },
        });
        for (const size of p.sizes) {
          const value = await tx.attributeValue.create({
            data: { value: size, attributeId: attribute.id },
          });
          await tx.productVariant.create({
            data: {
              sku: `${p.slug}-${size === "Único" ? "unico" : size.toLowerCase()}`,
              price: p.price,
              stock: p.stock,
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

main().catch((e) => {
  // Só a mensagem, sem o endereço do banco, que o erro de conexão traz
  const url = process.env.DATABASE_URL ?? "";
  const servidor = URL.canParse(url) && new URL(url).hostname;
  const mensagem = String(e?.message ?? e);
  console.error(servidor ? mensagem.replaceAll(servidor, "[servidor]") : mensagem);
  process.exit(1);
});
