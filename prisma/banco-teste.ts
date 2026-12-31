// Diz em qual banco um script de cadastro vai mexer.
// Trava dos scripts da Coleção 2027: só aceita o banco de teste, o mesmo das cópias locais.
// Aqui fica só um código do endereço (sha256 de servidor + nome do banco), nunca a URL.
// Não acrescente a loja no ar: esses scripts têm peças com dados provisórios.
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

// Pro cadastro que também vai pra loja no ar (add-carnaval-2027.ts): aceita outro banco e diz qual é.
export function bancoDeDestino(): { url: string; teste: boolean } {
  const { url, codigo, desvio, completa, teste } = lerDestino();
  if (desvio || !completa) {
    throw new Error(`DATABASE_URL com porta ou parâmetro que pode desviar a conexão, ou sem servidor e banco (código ${codigo}). Nada foi feito`);
  }
  console.log(`Destino: ${teste ? "banco de teste" : "OUTRO BANCO, não é o de teste"} (código ${codigo})`);
  return { url, teste };
}
