// Tira da vitrine os itens da Copa (status DRAFT), saída pedida pela Manon em 30/12/2026, e sabe
// desfazer. Não apaga produto nem pedido: só muda o status.
//
//   npx tsx prisma/remove-product.ts                                     só mostra o status de cada item e o que mudaria
//   npx tsx prisma/remove-product.ts --aplicar                           tira da vitrine no banco de teste
//   npx tsx prisma/remove-product.ts --aplicar --loja-no-ar              tira da vitrine na loja no ar
//   npx tsx prisma/remove-product.ts --desfazer <arquivo>                só mostra o que voltaria pra vitrine
//   npx tsx prisma/remove-product.ts --desfazer <arquivo> --aplicar      devolve (na loja no ar, com --loja-no-ar)
//
// O destino é o DATABASE_URL; a primeira linha diz se é o banco de teste ou outro (ver banco-teste.ts).
// Grava tudo ou nada. Os itens que saíram ficam anotados num arquivo em prisma/status-antes/, fora do
// git: é esse o <arquivo> do --desfazer. Ele nasce "pendente", vira "confirmada" depois que o banco
// gravou e "desfeita" depois de usado. O desfazer só reativa, só itens da lista abaixo, e só aceita a
// retirada confirmada mais nova do mesmo banco.
// Recusa se a loja fosse ficar sem nenhuma peça ativa: cadastre as do Carnaval antes.
import { config } from "dotenv";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "fs";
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

type Registro = {
  codigo: string; // do banco, ver banco-teste.ts
  quando: string;
  situacao: "pendente" | "confirmada" | "desfeita";
  itens: { slug: string; status: string }[]; // status de antes: sempre ACTIVE
};

function abrir(arquivo: string): Registro {
  try {
    return JSON.parse(readFileSync(arquivo, "utf8"));
  } catch {
    throw new Error(`não consegui ler o registro ${arquivo}. Nada foi feito`);
  }
}

// Troca o arquivo de uma vez: se o processo cair aqui, o registro anterior continua inteiro
function salvar(arquivo: string, registro: Registro) {
  mkdirSync(PASTA, { recursive: true });
  writeFileSync(`${arquivo}.tmp`, JSON.stringify(registro, null, 2));
  renameSync(`${arquivo}.tmp`, arquivo);
}

function conferirRegistro(arquivo: string, codigo: string): Registro {
  const registro = abrir(arquivo);
  const recusar = (motivo: string) => { throw new Error(`${arquivo}: ${motivo}. Nada foi feito`); };
  const { quando, situacao, itens } = registro ?? {};

  if (registro?.codigo !== codigo) recusar("é de outro banco");
  if (Number.isNaN(Date.parse(quando)) || !Array.isArray(itens) || !itens.length) recusar("não é um registro válido");
  if (itens.some((i) => !slugsToRemove.includes(i?.slug))) recusar("tem item fora da lista da Copa");
  if (new Set(itens.map((i) => i.slug)).size !== itens.length) recusar("tem item repetido");
  if (itens.some((i) => i.status !== "ACTIVE")) recusar("tem item que não estava ativo antes da retirada");
  console.log(`Retirada de ${new Date(quando).toLocaleString("pt-BR")}`);

  if (situacao === "desfeita") recusar("esta retirada já foi desfeita");
  if (situacao !== "confirmada") {
    recusar(`a retirada não foi confirmada (${itens.map((i) => i.slug).join(", ")}). Pra conferir, rode npx tsx prisma/remove-product.ts `
      + 'sem opções. Se esses itens estão ACTIVE agora, não há o que desfazer. Se estão DRAFT, confira antes que nada mais '
      + 'mexeu neles desde essa data; só então troque "pendente" por "confirmada" no arquivo e rode o desfazer de novo');
  }
  const maisNova = (existsSync(PASTA) ? readdirSync(PASTA) : [])
    .filter((nome) => nome.endsWith(".json"))
    .map((nome) => ({ nome, outro: abrir(`${PASTA}/${nome}`) }))
    .filter(({ outro }) => outro.codigo === codigo && outro.situacao === "confirmada" && outro.quando > quando)
    .sort((a, b) => a.outro.quando.localeCompare(b.outro.quando))
    .pop();
  if (maisNova) recusar(`há uma retirada mais nova, use ${PASTA}/${maisNova.nome}`);
  return registro;
}

async function main() {
  const args = process.argv.slice(2);
  const posicao = args.indexOf("--desfazer");
  const [, arquivo] = posicao < 0 ? [] : args.splice(posicao, 2);
  if (posicao >= 0 && (!arquivo || arquivo.startsWith("--"))) throw new Error("--desfazer pede o arquivo da retirada. Nada foi feito");

  const { url, teste, codigo, aplicar } = lerOpcoes(args);
  const volta = arquivo ? conferirRegistro(arquivo, codigo) : undefined;
  const slugs = volta ? volta.itens.map((i) => i.slug) : slugsToRemove;
  const [antes, depois] = volta ? (["DRAFT", "ACTIVE"] as const) : (["ACTIVE", "DRAFT"] as const);

  const prisma = conectar(url);
  const ler = () => prisma.product.findMany({
    where: { slug: { in: slugs } },
    select: { slug: true, name: true, status: true },
  });

  try {
    const atuais = await ler();
    for (const slug of slugs) {
      const atual = atuais.find((p) => p.slug === slug);
      if (!atual) console.log(`  não encontrado, pulando: ${slug}`);
      else console.log(`  ${atual.name} (${slug}): ${atual.status}${atual.status === antes ? ` -> ${depois}` : ", não muda"}`);
    }
    const mudar = atuais.filter((p) => p.status === antes).map((p) => p.slug);
    if (!mudar.length) {
      console.log("Nada a mudar.");
      if (volta && aplicar) salvar(arquivo, { ...volta, situacao: "desfeita" });
      return;
    }

    const ativas = await prisma.product.count({ where: { status: "ACTIVE" } });
    const restam = volta ? ativas + mudar.length : ativas - mudar.length;
    console.log(`Peças ativas na loja: ${ativas} -> ${restam}`);
    if (restam < 1) throw new Error("a loja ficaria sem nenhuma peça ativa. Nada foi feito");
    if (!aplicar) return console.log("Simulação: nada foi gravado.");

    const quando = new Date().toISOString();
    const registro: Registro = volta ?? { codigo, quando, situacao: "pendente", itens: mudar.map((slug) => ({ slug, status: antes })) };
    const caminho = arquivo ?? `${PASTA}/${codigo}-${quando.replace(/[:.]/g, "-")}.json`;
    if (!volta) {
      salvar(caminho, registro);
      console.log(`Registro (pendente até o banco gravar): ${caminho}`);
    }

    await prisma.$transaction(async (tx) => {
      for (const slug of mudar) {
        const { count } = await tx.product.updateMany({ where: { slug, status: antes }, data: { status: depois } });
        if (count !== 1) throw new Error(`${slug} mudou enquanto o script rodava: nada foi gravado`);
      }
      if (!(await tx.product.count({ where: { status: "ACTIVE" } }))) {
        throw new Error("a loja ficaria sem nenhuma peça ativa: nada foi gravado");
      }
    }, { maxWait: 10000, timeout: 60000 });

    console.log("Gravado no banco.");
    salvar(caminho, { ...registro, situacao: volta ? "desfeita" : "confirmada" });
    if (!volta) console.log(`Pra desfazer: npx tsx prisma/remove-product.ts --desfazer ${caminho} --aplicar${teste ? "" : " --loja-no-ar"}`);
    console.log("Lido do banco:");
    for (const p of await ler()) console.log(`  ${p.name} (${p.slug}): ${p.status}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(mostrarErro);
