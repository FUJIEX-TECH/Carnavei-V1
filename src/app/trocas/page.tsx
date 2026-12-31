import type { Metadata } from "next";
import Link from "next/link";
import { DadosEmpresa, EMPRESA } from "@/components/store/DadosEmpresa";

export const metadata: Metadata = {
  title: "Trocas e devoluções | Carnavei",
  description: "Como trocar ou devolver uma peça da Carnavei.",
};

const SECOES: { titulo: string; texto: string }[] = [
  {
    titulo: "Devolução em até 7 dias",
    texto:
      "Você pode desistir da compra em até 7 dias corridos, contados do dia em que recebe o pedido. Esse prazo vale sempre, em qualquer época do ano. A peça precisa voltar sem uso e na embalagem. Devolvemos o valor pago, incluindo o frete, e o envio de volta é por nossa conta.",
  },
  {
    titulo: "Troca por outra peça",
    texto:
      "Quer trocar por outra peça? Peça até 5 de fevereiro de 2027, com a peça sem uso e na embalagem. A troca depende do estoque. Essa data não muda o prazo de 7 dias pra desistir da compra.",
  },
  {
    titulo: "Defeito",
    texto:
      "Se a peça tiver defeito, fale com a gente em até 90 dias depois de receber. Consertamos, trocamos ou devolvemos o valor.",
  },
  {
    titulo: "Peça sob medida",
    texto:
      "Ela é feita com as medidas que você nos passa depois da compra. Se não servir como combinado, a gente ajusta.",
  },
];

export default function Trocas() {
  return (
    <main className="cv-texto">
      <Link href="/" className="cv-texto-voltar">← Voltar à loja</Link>
      <h1>Trocas e devoluções</h1>
      {SECOES.map((s) => (
        <section key={s.titulo}>
          <h2>{s.titulo}</h2>
          <p>{s.texto}</p>
        </section>
      ))}
      <section>
        <h2>Como pedir</h2>
        <p>
          Escreva para <a href={`mailto:${EMPRESA.email}`}>{EMPRESA.email}</a> com o número do pedido.
          A gente confirma o recebimento e explica o envio.
        </p>
      </section>
      <DadosEmpresa />
    </main>
  );
}
