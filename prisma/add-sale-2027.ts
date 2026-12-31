// Cadastra as peças do SALE, mais o Brinco Abre Alas (saiu do SALE, preço normal). Não apaga nem altera nada que já existe.
//
//   npx tsx prisma/add-sale-2027.ts                              só mostra o que faria
//   npx tsx prisma/add-sale-2027.ts --aplicar                    cadastra as que não têm pendência
//   npx tsx prisma/add-sale-2027.ts --aplicar --com-pendencias   cadastra todas
//
// Só roda no banco de teste (ver banco-teste.ts) e recusa se houver pedido. Grava tudo ou nada.
// "price" é o preço cobrado, em centavos. O preço original fica em src/lib/sale.ts, e é estar
// naquela lista que limita a venda ao estoque (menos as de REFAZ_RAPIDO, que vendem sem limite):
// publique o código antes de cadastrar na loja no ar.
// "estoque" é por tamanho. "galeria" é a ordem das fotos: a primeira é a capa.
// "pendente" lista o que ainda é provisório. Resolveu com a Carnavei: corrija o valor e tire da lista.
import { config } from "dotenv";
import { existsSync } from "fs";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env") });

import { neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";
import { PRECO_ORIGINAL, REFAZ_RAPIDO, estoqueLimitado } from "../src/lib/sale";
import { urlDoBancoDeTeste } from "./banco-teste";
import { acharFoto } from "./fotos";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

type Peca = {
  slug: string;
  name: string;
  tagline: string;
  blurb: string;
  details: string;
  galeria: number[];
  thumb?: boolean; // tem miniatura própria: <slug>-thumb.jpg
  price: number;
  estoque: Record<string, number>;
  weight?: number; // só quando foge do peso da categoria
  pendente: string[];
};

const BRINCO = { category: "Brinco", weight: 100, width: 15, height: 5, length: 20 };
const TOP = { category: "Top", weight: 200, width: 15, height: 8, length: 26 };
const OCULOS = { category: "Óculos", weight: 200, width: 25, height: 5, length: 30 };

const brincos: Peca[] = [
  {
    slug: "brinco-cachos-sereia",
    name: "Brinco Cachos Sereia",
    tagline: "Mergulhou no bloco e ficou.",
    blurb: "Um cacho comprido de discos verdes, azuis e prateados. Cada um pega a luz de um jeito, e o conjunto balança solto na orelha.",
    details: "Discos em verde, azul e prata · brilho espelhado · gancho em tom prata",
    galeria: [1, 2],
    price: 2000, estoque: { "Único": 7 },
    pendente: [],
  },
  {
    slug: "brinco-cachos-verde",
    name: "Brinco Cachos Verde",
    tagline: "Verde que se vê do outro lado da rua.",
    blurb: "Discos verdes e brilhantes, um por cima do outro, num cacho comprido. No sol, a cor acende.",
    details: "Discos em tons de verde · brilho espelhado · gancho em tom prata",
    galeria: [2, 1],
    price: 2000, estoque: { "Único": 10 },
    pendente: [],
  },
  {
    slug: "brinco-cachos-bronze",
    name: "Brinco Cachos Bronze",
    tagline: "O brilho quente do fim de tarde.",
    blurb: "Um cacho cheio de discos cor de bronze, que vão do cobre claro ao avermelhado conforme a luz bate.",
    details: "Discos em tom bronze · brilho espelhado · gancho e argolas em tom prata",
    galeria: [1], thumb: true,
    price: 2000, estoque: { "Único": 4 },
    pendente: [],
  },
  {
    slug: "brinco-cachos-dourado",
    name: "Brinco Cachos Dourado",
    tagline: "Dourado de folia, sem economizar.",
    blurb: "Muitos discos dourados num cacho largo e cheio, de cima a baixo. É brinco pra ser visto primeiro.",
    details: "Discos em tom dourado · brilho espelhado · cacho volumoso · gancho e argolas em tom dourado",
    galeria: [1], thumb: true,
    price: 2000, estoque: { "Único": 1 },
    pendente: [],
  },
  {
    slug: "brinco-cachos-fuzue",
    name: "Brinco Cachos Fuzuê",
    tagline: "A bagunça boa, na orelha.",
    blurb: "O vermelho puxa o cacho, e laranja, pink, amarelo e prata entram no meio. Comprido, solto e sem nenhuma vontade de combinar.",
    details: "Discos em vermelho, laranja, pink, amarelo e prata · brilho espelhado · gancho em tom prata · outros acessórios das fotos não acompanham",
    galeria: [1, 2],
    price: 2000, estoque: { "Único": 2 },
    pendente: [],
  },
  {
    slug: "brinco-cachos-lilas",
    name: "Brinco Cachos Lilás",
    tagline: "Doce na cor, nada discreto.",
    blurb: "Discos em lilás, rosa e roxo formam um cacho comprido, que brilha diferente quando você vira o rosto.",
    details: "Discos em lilás, rosa e roxo · brilho espelhado · gancho em tom prata · óculos e biquíni das fotos não acompanham",
    galeria: [1, 2],
    price: 2000, estoque: { "Único": 1 },
    pendente: [],
  },
  {
    // Sem linha própria na planilha: preço igual ao dos outros Cachos
    slug: "brinco-cachos-prata",
    name: "Brinco Cachos Prata",
    tagline: "Um espelho que dança com você.",
    blurb: "Discos prateados, um por cima do outro, num cacho comprido e cheio. Pega a luz de todo lado e vai com qualquer cor de look.",
    details: "Discos em tom prata · brilho espelhado · cacho comprido · gancho em tom prata",
    galeria: [1], thumb: true,
    price: 2000, estoque: { "Único": 1 },
    pendente: ["preço e nome na planilha"],
  },
  {
    slug: "brinco-samba-dourado",
    name: "Brinco Samba Dourado",
    tagline: "Ele samba antes de você.",
    blurb: "Pétalas douradas e dobradas, encaixadas uma na outra numa fileira comprida. Em cada dobra, um reflexo.",
    details: "Pétalas dobradas em tom dourado · brilho espelhado · formato longo · gancho em tom dourado",
    galeria: [1],
    price: 2000, estoque: { "Único": 1 },
    pendente: [],
  },
  {
    slug: "brinco-samba-prata",
    name: "Brinco Samba Prata",
    tagline: "Prata que marca o compasso.",
    blurb: "Pétalas prateadas e dobradas descem em camadas, como escamas. Longo, espelhado e fácil de usar com qualquer look.",
    details: "Pétalas dobradas em tom prata · brilho espelhado · formato longo · gancho em tom prata",
    galeria: [2, 1],
    price: 2000, estoque: { "Único": 1 },
    pendente: [],
  },
  {
    slug: "brinco-samba-roxo",
    name: "Brinco Samba Roxo",
    tagline: "Cada luz, uma cor.",
    blurb: "Pétalas furta-cor em camadas. A cor muda conforme a luz: na foto ele aparece azul e verde, com reflexos roxos.",
    details: "Furta-cor, muda de cor conforme a luz · na foto aparece azul e verde · pétalas dobradas · formato longo · gancho em tom prata",
    galeria: [1],
    price: 2000, estoque: { "Único": 5 },
    pendente: [],
  },
  {
    slug: "brinco-abre-alas",
    name: "Brinco Abre Alas",
    tagline: "Dá licença que ele vai passar.",
    blurb: "Três grupos de discos sobrepostos, um abaixo do outro. Tem prata, transparência e reflexos que passam por verde, roxo e dourado.",
    details: "3 grupos de discos sobrepostos em cada brinco · prata, transparente e reflexos coloridos · gancho em tom prata · tiara de flores e outros brincos da foto não acompanham",
    galeria: [1],
    price: 3500, estoque: { "Único": 1 },
    pendente: [],
  },
  {
    slug: "brinco-confete",
    name: "Brinco Confete",
    tagline: "O punhado que não caiu no chão.",
    blurb: "Pétalas brilhantes de muitas cores, bem juntas, num cacho cheio. Vermelho, laranja, pink, azul, verde, dourado e prata de uma vez só.",
    details: "Pétalas dobradas multicoloridas · brilho espelhado · cacho volumoso · gancho em tom dourado",
    galeria: [1, 2, 3],
    price: 2000, estoque: { "Único": 11 },
    pendente: [],
  },
  {
    slug: "brinco-cristal",
    name: "Brinco Cristal",
    tagline: "Leve no olhar, forte na luz.",
    blurb: "Pétalas translúcidas em camadas, com reflexos em lilás e azul. Claro, delicado e cheio de movimento.",
    details: "Pétalas translúcidas · reflexos em lilás e azul · gancho em tom prata · tiara de flores, outros brincos e pedrinhas do rosto não acompanham",
    galeria: [1],
    price: 2000, estoque: { "Único": 1 },
    pendente: [],
  },
  {
    slug: "brinco-doroteia",
    name: "Brinco Dorotéia",
    tagline: "Acende quando o sol encontra.",
    blurb: "Seis discos translúcidos em fila, cada um com um disco menor por cima. Os reflexos passam por verde e laranja.",
    details: "6 discos translúcidos em fila em cada brinco · discos menores sobrepostos · efeito furta-cor · gancho em tom dourado · pulseira da foto não acompanha",
    galeria: [1, 2],
    price: 2000, estoque: { "Único": 3 },
    pendente: [],
  },
  {
    slug: "brinco-fitas",
    name: "Brinco Fitas",
    tagline: "Pra girar e deixar voar.",
    blurb: "Fitas compridas em pink, laranja, amarelo neon e verde-azulado, com fios de brilho dourado no meio. Quanto mais você dança, mais ele aparece.",
    details: "Fitas em pink, laranja, amarelo neon e verde-azulado · fios com brilho dourado · formato longo · gancho em tom prata",
    galeria: [1], thumb: true,
    price: 2000, estoque: { "Único": 2 },
    pendente: [],
  },
  {
    slug: "brinco-pompom",
    name: "Brinco Pompom",
    tagline: "Fofo, colorido e sem vergonha nenhuma.",
    blurb: "Em cada argola, cinco pompons: pink, laranja, verde, amarelo e azul. Alegria redonda, perto do rosto.",
    details: "Argola em tom prata · 5 pompons coloridos em cada brinco · pink, laranja, verde, amarelo e azul",
    galeria: [1],
    price: 2000, estoque: { "Único": 1 },
    pendente: [],
  },
];

const tops: Peca[] = [
  {
    slug: "top-sereia-dourado",
    name: "Top Sereia Dourado",
    tagline: "A rede que pescou o Carnaval.",
    blurb: "Uma rede aberta de contas douradas, peroladas e transparentes, que cobre o busto e desce em pontas pela barriga. Vai por cima do biquíni e já é o look.",
    details: "Peça pronta · rede de contas douradas, peroladas e transparentes · alças de corrente · pingentes nas pontas · biquíni, brincos e outros acessórios das fotos não inclusos",
    galeria: [1, 3, 2],
    price: 10000, estoque: { P: 21, M: 14, "G/GG": 2 },
    weight: 300,
    pendente: [],
  },
  {
    slug: "top-sereia-prata",
    name: "Top Sereia Prata",
    tagline: "Saiu do mar direto pro bloco.",
    blurb: "Uma rede aberta de contas prateadas, peroladas e transparentes, com pontas que balançam na barriga. Por cima do biquíni, brilha de qualquer lado.",
    details: "Peça pronta · rede de contas prateadas, peroladas e transparentes · alças de corrente · pingentes nas pontas · biquíni, brincos e outros acessórios das fotos não inclusos",
    galeria: [2, 3, 1],
    price: 10000, estoque: { P: 10, M: 24, "G/GG": 7 },
    weight: 300,
    pendente: [],
  },
  {
    slug: "top-melancia",
    name: "Top Melancia",
    tagline: "Fatia de verão, com semente e tudo.",
    blurb: "Crochê vermelho, branco e verde, com contas pretas no lugar das sementes. As alças levam bolinhas coloridas e a frente tem amarração.",
    details: "Peça pronta · tamanho único · crochê em vermelho, branco e verde · contas pretas · alças com bolinhas vermelhas e verdes · amarração na frente · brincos das fotos não acompanham",
    galeria: [1, 2],
    price: 12000, estoque: { "Único": 1 },
    pendente: [],
  },
];

const oculos: Peca[] = [
  {
    slug: "oculos-chama-no-brilho",
    name: "Óculos Chama no Brilho",
    tagline: "Chamou, brilhou.",
    blurb: "Armação translúcida e lente escura, com bolinhas prateadas na borda de cima. Dos dois lados caem franjas compridas, que mexem com você.",
    details: "Armação translúcida · lentes escuras · bolinhas em tom prata na borda de cima e nas hastes · franjas dos dois lados · brincos e pedrinhas do rosto não acompanham",
    galeria: [1],
    price: 6500, estoque: { "Único": 1 },
    pendente: [],
  },
];

const produtos = [
  ...brincos.map((p) => ({ ...BRINCO, ...p, details: `Vendido em par · ${p.details}` })),
  ...tops.map((p) => ({ ...TOP, ...p })),
  ...oculos.map((p) => ({ ...OCULOS, ...p })),
];

const emReais = (centavos: number) => `R$ ${(centavos / 100).toFixed(2)}`;

async function main() {
  const url = urlDoBancoDeTeste();
  const aplicar = process.argv.includes("--aplicar");
  const comPendencias = process.argv.includes("--com-pendencias");

  // Confere tudo antes de gravar. Fora de sale.ts a peça venderia sem limite de estoque;
  // sem a foto, a página abriria quebrada.
  // Peça pendente que não vai entrar só ganha aviso.
  const itens = produtos.map((p) => {
    // Fora do SALE só passa quem vende sem limite de propósito
    const original = PRECO_ORIGINAL[p.slug] ?? (REFAZ_RAPIDO.includes(p.slug) ? p.price / 100 : undefined);
    if (original === undefined) throw new Error(`${p.slug} não está em src/lib/sale.ts`);
    const images = p.galeria.map((n) => acharFoto(p.slug, n) ?? `/images/${p.slug}-${n}.jpg`);
    const thumbnail = p.thumb ? acharFoto(p.slug, "thumb") ?? `/images/${p.slug}-thumb.jpg` : images[0];
    const semFoto = [...images, thumbnail].filter((f) => !existsSync(resolve(process.cwd(), `public${f}`)));
    if (semFoto.length) {
      const aviso = `faltam fotos: ${[...new Set(semFoto)].join(", ")}`;
      if (!p.pendente.length || (aplicar && comPendencias)) throw new Error(aviso);
      console.log(`  ${aviso}`);
    }
    return { ...p, original: original * 100, images, thumbnail };
  });

  const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) } as never);
  try {
    const pedidos = await prisma.order.count();
    if (pedidos) throw new Error(`há ${pedidos} pedido(s) no banco: nada foi gravado`);

    const novas: { p: (typeof itens)[number]; rotulo: string }[] = [];
    for (const p of itens) {
      const estoque = estoqueLimitado(p.slug)
        ? `estoque ${Object.entries(p.estoque).map(([size, stock]) => `${size} ${stock}`).join(", ")}`
        : "sem limite";
      const preco = p.original > p.price ? `de ${emReais(p.original)} por ${emReais(p.price)}` : emReais(p.price);
      const rotulo = `${p.name} (${preco}, ${estoque})`;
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
      if (await tx.order.count()) throw new Error("entrou pedido agora: nada foi gravado");
      for (const { p } of novas) {
        const product = await tx.product.create({
          data: {
            slug: p.slug,
            name: p.name,
            category: p.category,
            // A aba SALE só lista peça com desconto; sem desconto, o rótulo não promete SALE
            eyebrow: p.original > p.price ? "SALE" : estoqueLimitado(p.slug) ? "Estoque limitado" : "Carnaval 2027",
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

main().catch((e) => { console.error(e); process.exit(1); });
