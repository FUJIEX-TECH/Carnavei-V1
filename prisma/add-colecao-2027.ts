// Cadastra o resto da Coleção 2027. Não apaga nem altera nada que já existe.
//
//   npx tsx prisma/add-colecao-2027.ts                              só mostra o que faria
//   npx tsx prisma/add-colecao-2027.ts --aplicar                    cadastra no banco de teste as que não têm pendência
//   npx tsx prisma/add-colecao-2027.ts --aplicar --com-pendencias   cadastra todas (só no banco de teste)
//   npx tsx prisma/add-colecao-2027.ts --aplicar --loja-no-ar       cadastra na loja no ar as que não têm pendência
//
// O destino é o DATABASE_URL; a primeira linha diz se é o banco de teste ou outro (ver banco-teste.ts).
// Grava tudo ou nada. No banco de teste, recusa se houver pedido.
// Na loja no ar: código e fotos (public/images) publicados e backup do banco antes, e simular antes de aplicar.
// "pendente" lista o que ainda é provisório. Resolveu com a Carnavei: corrija o valor e tire da lista.
// "stock" não limita a venda (só o SALE limita, ver src/lib/sale.ts): serve pra não aparecer esgotada.
// Fotos: as que existirem em public/images (ver fotos.ts).
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env") });

import { prazoProducao } from "../src/lib/prazos";
import { estoqueLimitado } from "../src/lib/sale";
import { SOB_MEDIDA } from "../src/lib/sob-medida";
import { lerOpcoes, mostrarErro } from "./banco-teste";
import { cadastrar } from "./cadastro";
import { fotos } from "./fotos";

type Peca = {
  slug: string;
  name: string;
  category: string;
  tagline: string;
  blurb: string;
  details: string;
  price: number;
  stock: number;
  sizes: string[];
  weight: number;
  width: number;
  height: number;
  length: number;
  pendente: string[];
};

const UNICO = ["Único"];
const TAMANHOS_SOB_MEDIDA = ["PP", "P", "M", "G", "GG"]; // iguais aos do Top Flor de Prata
// Caixas de brinco, headpiece, tops e saia, e todos os pesos: informados pela Manon em 12/2026
const CAIXA_PEQUENA = { width: 15, height: 5, length: 20 };
const CAIXA_CHATA = { width: 25, height: 5, length: 30 };
const CAIXA_ROUPA = { width: 15, height: 8, length: 26 };

const produtos: Peca[] = [
  {
    slug: "bucket-confete",
    name: "Bucket Confete",
    category: "Bucket",
    tagline: "O confete que ninguém varre.",
    blurb: "Bucket vermelho com a aba coberta de pérolas e bolinhas coloridas. Na borda, pingentes transparentes balançam a cada passo.",
    details: "Bucket vermelho · pérolas e bolinhas em prata, verde e laranja na aba · pingentes transparentes na borda · outros acessórios das fotos não acompanham",
    price: 12000, stock: 12, sizes: UNICO,
    weight: 150, width: 30, height: 15, length: 30,
    pendente: ["caixa"],
  },
  {
    slug: "tiara-frida",
    name: "Tiara Frida",
    category: "Tiara",
    tagline: "Um jardim inteiro na cabeça.",
    blurb: "Flores grandes em branco, laranja e rosa, com flores menores e folhas claras no meio. Você põe a tiara e o look floresce.",
    details: "Flores grandes em branco, laranja, rosa e verde · flores menores em amarelo-claro e laranja · galhinhos com folhas claras · outros acessórios das fotos não acompanham",
    price: 10000, stock: 12, sizes: UNICO,
    weight: 250, ...CAIXA_CHATA,
    pendente: [],
  },
  {
    slug: "headpiece-maldiva-prata",
    name: "Headpiece Maldivas Prata",
    category: "Headpiece",
    tagline: "Moldura de prata pro seu rosto.",
    blurb: "Uma faixa de bolinhas prateadas que desce em ponta no meio da testa. Dos lados do rosto, fios compridos caem soltos e acompanham cada giro.",
    details: "Bolinhas em tom prata · faixa trançada com ponta no centro da testa · fios compridos dos dois lados · top e outros acessórios das fotos não acompanham",
    price: 10000, stock: 10, sizes: UNICO,
    weight: 100, ...CAIXA_PEQUENA,
    pendente: [],
  },
  {
    slug: "headpiece-maldiva-perolado",
    name: "Headpiece Maldivas Perolado",
    category: "Headpiece",
    tagline: "Saiu da concha pra cair na folia.",
    blurb: "Uma faixa de bolinhas peroladas com ponta no meio da testa. Os fios compridos descem dos dois lados do rosto e balançam com você.",
    details: "Bolinhas peroladas · faixa trançada com ponta no centro da testa · fios compridos dos dois lados · roupas e outros acessórios das fotos não acompanham",
    price: 10000, stock: 10, sizes: UNICO,
    weight: 100, ...CAIXA_PEQUENA,
    pendente: [],
  },
  {
    slug: "pochete-bossa-rosa",
    name: "Pochete Bossa Rosa",
    category: "Pochete",
    tagline: "Mãos livres, cintura acesa.",
    blurb: "Contas translúcidas em pink e vermelho, trançadas uma na outra. Guarda o que você precisa e deixa as mãos soltas pra dançar.",
    details: "Contas translúcidas em pink e vermelho · zíper em cima · cinto de fita rosa com fecho de encaixe · vendida separadamente das outras peças das fotos",
    price: 20000, stock: 11, sizes: UNICO,
    weight: 400, ...CAIXA_CHATA,
    pendente: [],
  },
  {
    slug: "pochete-bossa-laranja",
    name: "Pochete Bossa Laranja",
    category: "Pochete",
    tagline: "Um pedaço de sol na cintura.",
    blurb: "Contas translúcidas em laranja e amarelo, trançadas de ponta a ponta. Quando a luz bate, a pochete acende.",
    details: "Contas translúcidas em laranja e amarelo · zíper em cima · cinto de fita amarela com fecho de encaixe · vendida separadamente das outras peças das fotos",
    price: 20000, stock: 7, sizes: UNICO,
    weight: 400, ...CAIXA_CHATA,
    pendente: [],
  },
  {
    slug: "pochete-bossa-azul",
    name: "Pochete Bossa Azul",
    category: "Pochete",
    tagline: "Cor de mar, ritmo de bloco.",
    blurb: "Contas translúcidas em azul-claro e verde se misturam num tom de água. O zíper verde-limão dá o contraste.",
    details: "Contas translúcidas em azul-claro e verde · zíper verde-limão em cima · cinto de fita azul-clara com fecho de encaixe · vendida separadamente das outras peças das fotos",
    price: 20000, stock: 5, sizes: UNICO,
    weight: 400, ...CAIXA_CHATA,
    pendente: [],
  },
  {
    slug: "top-degrade",
    name: "Top Degradê",
    category: "Top",
    tagline: "O arco-íris desceu pro bloco.",
    blurb: "Fileiras de contas translúcidas que passam por verde, azul, vermelho, laranja e rosa. Três argolas prateadas descem do pescoço ao centro, e a franja termina em pingentes transparentes.",
    details: `${SOB_MEDIDA} · contas translúcidas coloridas e bolinhas em tom prata · três argolas no centro · franja com pingentes transparentes · alças de corrente · saia de correntes, biquíni e outros acessórios das fotos não inclusos`,
    price: 25000, stock: 10, sizes: TAMANHOS_SOB_MEDIDA,
    weight: 300, ...CAIXA_ROUPA,
    pendente: [],
  },
  {
    slug: "top-colore",
    name: "Top Colorê",
    category: "Top",
    tagline: "Todas as cores, de uma vez só.",
    blurb: "Bolinhas de muitas cores cobrem o busto e descem numa franja comprida até a barriga. Vai por cima do biquíni ou da camiseta e dança junto.",
    details: `${SOB_MEDIDA} · bolinhas coloridas · franja comprida · contorno e alças de corrente em tom prata · vendido separadamente das outras peças das fotos`,
    price: 25000, stock: 10, sizes: TAMANHOS_SOB_MEDIDA,
    weight: 400, ...CAIXA_ROUPA,
    pendente: [],
  },
  {
    // Sob medida em opção única: as medidas pedidas ficam em src/lib/medidas.ts
    slug: "saia-degrade",
    name: "Saia Degradê",
    category: "Saia",
    tagline: "Joga por cima e sai girando.",
    blurb: "Fios de contas coloridas e correntes prateadas fazem curvas no quadril. De um lado, um feixe de fios cai solto e gira com você.",
    details: `${SOB_MEDIDA} · só o cinto de correntes e contas, pra usar por cima da roupa · contas translúcidas coloridas e bolinhas em tom prata · correntes com pingentes transparentes · argolas dos lados · short, saia de tecido e top das fotos não inclusos`,
    price: 18000, stock: 10, sizes: UNICO,
    weight: 200, ...CAIXA_ROUPA,
    pendente: ["quais medidas pedir"],
  },
  {
    slug: "brinco-samba-azul",
    name: "Brinco Samba Azul Furta-cor",
    category: "Brinco",
    tagline: "Vira o rosto e ele muda de cor.",
    blurb: "Pétalas translúcidas em camadas, num brinco curto e cheio. Azul, roxo e verde trocam de lugar conforme a luz.",
    details: "Vendido em par · furta-cor, muda de cor conforme a luz · pétalas translúcidas em camadas · gancho em tom prata",
    price: 3500, stock: 10, sizes: UNICO,
    weight: 100, ...CAIXA_PEQUENA,
    pendente: [],
  },
  {
    slug: "brinco-cachos-azul",
    name: "Brinco Cachos Azul",
    category: "Brinco",
    tagline: "Um mergulho em cada orelha.",
    blurb: "Discos em azul-petróleo, um por cima do outro, num cacho largo. Quando a luz bate, viram espelho.",
    details: "Vendido em par · discos em azul-petróleo · brilho espelhado · gancho em tom prata · outros acessórios das fotos não acompanham",
    price: 3500, stock: 10, sizes: UNICO,
    weight: 100, ...CAIXA_PEQUENA,
    pendente: [],
  },
  {
    // Fora da planilha: preço igual ao dos outros dois brincos novos, até a Manon confirmar
    slug: "brinco-flor-de-carnaval",
    name: "Brinco Flor de Carnaval",
    category: "Brinco",
    tagline: "Uma flor que só abre na folia.",
    blurb: "Uma flor furta-cor na ponta de uma haste fina prateada. As pétalas passam por azul, verde e roxo conforme a luz.",
    details: "Vendido em par · flor furta-cor, muda de cor conforme a luz · haste fina e gancho em tom prata · argolas douradas e outros acessórios das fotos não acompanham",
    price: 3500, stock: 10, sizes: UNICO,
    weight: 100, ...CAIXA_PEQUENA,
    pendente: ["preço"],
  },
];

async function main() {
  const opcoes = lerOpcoes(process.argv.slice(2), ["--com-pendencias"]);
  const { aplicar, comPendencias } = opcoes;

  // Confere tudo antes de gravar. No SALE a peça venderia com limite; sem a foto, a página
  // abriria quebrada (na simulação só aparece "sem foto").
  const itens = produtos.map((p) => {
    if (estoqueLimitado(p.slug)) throw new Error(`${p.slug} está com estoque limitado em src/lib/sale.ts`);
    if (!prazoProducao(p.category)) throw new Error(`${p.category} está sem prazo em src/lib/prazos.ts`);
    const { images, thumbnail } = fotos(p.slug);
    const numFotos = images.length ? `${images.length} foto(s)` : "sem foto";
    return {
      ...p,
      images,
      thumbnail,
      eyebrow: "Carnaval 2027",
      estoque: Object.fromEntries(p.sizes.map((size) => [size, p.stock])),
      rotulo: `${p.name} (R$ ${(p.price / 100).toFixed(2)}, ${p.sizes.join("/")}, ${p.weight} g, ${numFotos})`,
    };
  });
  const semFoto = itens.filter((p) => !p.images.length && (comPendencias || !p.pendente.length));
  if (aplicar && semFoto.length) throw new Error(`faltam fotos: ${semFoto.map((p) => p.slug).join(", ")}`);

  await cadastrar(itens, opcoes);
}

main().catch(mostrarErro);
