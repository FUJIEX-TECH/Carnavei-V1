// Diz em qual banco um script de cadastro vai mexer.
// Os update-*.ts só aceitam o banco de teste, o mesmo das cópias locais (urlDoBancoDeTeste).
// Os que também vão pra loja no ar usam lerOpcoes, que exige --loja-no-ar pra gravar lá.
// Aqui fica só um código do endereço (sha256 de servidor + nome do banco), nunca a URL.
import { createHash } from "crypto";

const CODIGO_TESTE = "1abba0df52209cdb";

// Parâmetros que não mudam o destino. Outros, como "host", podem desviar a conexão.
const PARAMETROS = ["sslmode", "channel_binding"];

// As mensagens nunca mostram a URL.
function lerDestino() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida no .env");
  if (!URL.canParse(url)) throw new Error("DATABASE_URL inválida: nada foi feito");

  const { hostname, port, pathname, searchParams } = new URL(url);
  const codigo = createHash("sha256").update(hostname.replace("-pooler", "") + pathname).digest("hex").slice(0, 16);
  const desvio = (port && port !== "5432") || [...searchParams.keys()].some((k) => !PARAMETROS.includes(k));
  return { url, codigo, desvio, completa: !!hostname && pathname.length > 1, teste: codigo === CODIGO_TESTE };
}

// Devolve a URL só se for a do banco de teste.
export function urlDoBancoDeTeste(): string {
  const { url, codigo, desvio, teste } = lerDestino();
  if (!teste || desvio) {
    throw new Error(`destino não reconhecido (código ${codigo}): estes scripts só rodam no banco de teste. Nada foi feito`);
  }
  console.log(`Destino: banco de teste (código ${codigo})`);
  return url;
}

// Pros scripts que também vão pra loja no ar: aceita outro banco e diz qual é.
export function bancoDeDestino(): { url: string; teste: boolean; codigo: string } {
  const { url, codigo, desvio, completa, teste } = lerDestino();
  if (desvio || !completa) {
    throw new Error(`DATABASE_URL com porta ou parâmetro que pode desviar a conexão, ou sem servidor e banco (código ${codigo}). Nada foi feito`);
  }
  console.log(`Destino: ${teste ? "banco de teste" : "OUTRO BANCO, não é o de teste"} (código ${codigo})`);
  return { url, teste, codigo };
}

// Destino e opções da linha de comando. Opção escrita errada para tudo, em vez de ser ignorada.
export function lerOpcoes(args: string[], extras: string[] = []) {
  const estranha = args.find((a) => !["--aplicar", "--loja-no-ar", ...extras].includes(a));
  if (estranha) throw new Error(`opção desconhecida: ${estranha}. Nada foi feito`);

  const destino = bancoDeDestino();
  const aplicar = args.includes("--aplicar");
  const comPendencias = args.includes("--com-pendencias");
  const lojaNoAr = args.includes("--loja-no-ar");
  if (comPendencias && !destino.teste) throw new Error("--com-pendencias só vale no banco de teste. Nada foi feito");
  if (aplicar && !destino.teste && !lojaNoAr) throw new Error("fora do banco de teste, --aplicar pede também --loja-no-ar. Nada foi feito");
  if (lojaNoAr && destino.teste) throw new Error("--loja-no-ar foi pedido, mas o destino é o banco de teste. Nada foi feito");
  return { ...destino, aplicar, comPendencias };
}

// Só a mensagem, sem o endereço do banco, que o erro de conexão traz
export function mostrarErro(e: unknown) {
  const url = process.env.DATABASE_URL ?? "";
  const servidor = URL.canParse(url) && new URL(url).hostname;
  const mensagem = String((e as Error)?.message ?? e);
  console.error(servidor ? mensagem.replaceAll(servidor, "[servidor]") : mensagem);
  process.exit(1);
}
