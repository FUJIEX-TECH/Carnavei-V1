import Link from "next/link";

// Identificação da loja, exigida em site de venda (Decreto 7.962/2013, art. 2º).
export const EMPRESA = {
  nome: "40.676.945 Manon Butti Joaquim",
  cnpj: "40.676.945/0001-42",
  endereco: "Rua Orestes Pucci, 20, Sala A, Centro, Itapira/SP, 13970\u2011225",
  email: "carnavei.brand@gmail.com",
};

export function DadosEmpresa() {
  return (
    <footer className="cv-empresa">
      <nav>
        <Link href="/trocas">Trocas e devoluções</Link>
        <Link href="/politica-de-privacidade">Privacidade</Link>
        <a href={`mailto:${EMPRESA.email}`}>{EMPRESA.email}</a>
      </nav>
      <p>
        Carnavei · {EMPRESA.nome}
        <br />
        CNPJ {EMPRESA.cnpj}
        <br />
        {EMPRESA.endereco}
      </p>
    </footer>
  );
}
