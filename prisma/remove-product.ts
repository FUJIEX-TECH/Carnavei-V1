// Tira da vitrine os itens da Copa (status DRAFT), saída pedida pela Manon em 30/12/2026, e sabe
// desfazer. Não apaga produto nem pedido: só muda o status.
//
//   npx tsx prisma/remove-product.ts                                     só mostra o status de cada item e o que mudaria
//   npx tsx prisma/remove-product.ts --aplicar                           tira da vitrine no banco de teste
//   npx tsx prisma/remove-product.ts --aplicar --loja-no-ar              tira da vitrine na loja no ar
//   npx tsx prisma/remove-product.ts --desfazer <arquivo>                só mostra como cada item voltaria
//   npx tsx prisma/remove-product.ts --desfazer <arquivo> --aplicar      devolve o status anterior (na loja no ar, com --loja-no-ar)
//
// O destino é o DATABASE_URL; a primeira linha diz se é o banco de teste ou outro (ver banco-teste.ts).
// Grava tudo ou nada. Antes de gravar, guarda o status de cada item em prisma/status-antes/, fora do
// git: é esse o <arquivo> do --desfazer, e só vale pro banco de onde saiu.
// Recusa se a loja fosse ficar sem nenhuma peça ativa: cadastre as do Carnaval antes.
import { config } from "dotenv";
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env") });

import { lerOpcoes, mostrarErro } from "./banco-teste";
import { conectar } from "./cadastro";

const PASTA = "prisma/status-antes";

const slugsToRemove = [
  "choker-branca",
  "bolsa-canarinho",
  "charm-chain",
  "choker-bandeira",
  "lenco-fauna-br",
  "colar-selecao",
  "broche-bandeira",
  "lenco-br-summer",
  "lenco-made-in-br",
  "lenco-brasilidades",
];

type Item = { slug: string; status: "ACTIVE" | "DRAFT" };

function lerRegistro(arquivo: string, codigo: string): Item[] {
  const registro = JSON.parse(readFileSync(arquivo, "utf8"));
  if (registro.codigo !== codigo) throw new Error(`${arquivo} é de outro banco (código ${registro.codigo}). Nada foi feito`);
  const itens: Item[] = registro.itens;
  if (!itens?.length || itens.some((i) => !i.slug || !["ACTIVE", "DRAFT"].includes(i.status))) {
    throw new Error(`${arquivo} não é um registro de status válido. Nada foi feito`);
  }
  return itens;
}

function gravarRegistro(codigo: string, itens: Item[]) {
  const quando = new Date().toISOString();
  const arquivo = `${PASTA}/${codigo}-${quando.replace(/[:.]/g, "-")}.json`;
  mkdirSync(PASTA, { recursive: true });
  writeFileSync(arquivo, JSON.stringify({ codigo, quando, itens }, null, 2), { flag: "wx" });
  return arquivo;
}

async function main() {
  const args = process.argv.slice(2);
  const posicao = args.indexOf("--desfazer");
  const [, arquivo] = posicao < 0 ? [] : args.splice(posicao, 2);
  if (posicao >= 0 && (!arquivo || arquivo.startsWith("--"))) throw new Error("--desfazer pede o arquivo de status. Nada foi feito");

  const { url, teste, codigo, aplicar } = lerOpcoes(args);
  const destino: Item[] = arquivo ? lerRegistro(arquivo, codigo) : slugsToRemove.map((slug) => ({ slug, status: "DRAFT" }));

  const prisma = conectar(url);
  const ler = () => prisma.product.findMany({
    where: { slug: { in: destino.map((d) => d.slug) } },
    select: { slug: true, name: true, status: true },
  });

  try {
    const atuais = await ler();
    const mudancas: (Item & { antes: Item["status"] })[] = [];
    for (const { slug, status } of destino) {
      const atual = atuais.find((p) => p.slug === slug);
      if (!atual) {
        console.log(`  não encontrado, pulando: ${slug}`);
        continue;
      }
      const muda = atual.status !== status;
      console.log(`  ${atual.name} (${slug}): ${atual.status}${muda ? ` -> ${status}` : ", não muda"}`);
      if (muda) mudancas.push({ slug, status, antes: atual.status });
    }
    if (!mudancas.length) return console.log("Nada a mudar.");

    const ativas = await prisma.product.count({ where: { status: "ACTIVE" } });
    const depois = mudancas.reduce((n, m) => n + (m.status === "ACTIVE" ? 1 : -1), ativas);
    console.log(`Peças ativas na loja: ${ativas} -> ${depois}`);
    if (depois < 1) throw new Error("a loja ficaria sem nenhuma peça ativa. Nada foi feito");
    if (!aplicar) return console.log("Simulação: nada foi gravado.");

    if (!arquivo) {
      const registro = gravarRegistro(codigo, atuais.map(({ slug, status }) => ({ slug, status })));
      console.log(`Pra desfazer: npx tsx prisma/remove-product.ts --desfazer ${registro} --aplicar${teste ? "" : " --loja-no-ar"}`);
    }

    await prisma.$transaction(async (tx) => {
      for (const { slug, status, antes } of mudancas) {
        const { count } = await tx.product.updateMany({ where: { slug, status: antes }, data: { status } });
        if (count !== 1) throw new Error(`${slug} mudou enquanto o script rodava: nada foi gravado`);
      }
      if (!(await tx.product.count({ where: { status: "ACTIVE" } }))) {
        throw new Error("a loja ficaria sem nenhuma peça ativa: nada foi gravado");
      }
    }, { maxWait: 10000, timeout: 60000 });

    console.log("Gravado. Lido do banco:");
    for (const p of await ler()) console.log(`  ${p.name} (${p.slug}): ${p.status}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(mostrarErro);
