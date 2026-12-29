import Link from "next/link";
import Image from "next/image";
import { CheckCircle2 } from "lucide-react";
import ClearCart from "./ClearCart";
import PixelPurchase from "./PixelPurchase";
import { getSession } from "@/lib/session";
import { getMedidas } from "@/lib/medidas";

export default async function CheckoutSucesso() {
  const session = await getSession();
  const itens = session.cart?.length ? session.cart : session.ultimoPedido ?? [];
  // A compra já está paga: falha aqui não pode derrubar a tela de confirmação.
  const medidas = await getMedidas(itens).catch((err) => {
    console.error("[medidas]", err);
    return null;
  });

  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col items-center justify-center px-4 text-center">
      <ClearCart />
      <PixelPurchase />
      <Link href="/" className="mb-10">
        <Image src="/carnavei-wordmark.png" alt="Carnavei" width={120} height={32} className="h-8 w-auto" />
      </Link>

      <CheckCircle2 size={56} className="text-[var(--terracotta)] mb-6" strokeWidth={1.5} />

      <h1 className="text-2xl font-bold text-[var(--ink)] mb-3">Pedido confirmado!</h1>
      <p className="text-[var(--ink-soft)] max-w-md mb-2">
        Obrigada pela sua compra. Você vai receber um e-mail com os detalhes do pedido em breve.
      </p>
      <p className="text-sm text-[var(--ink-faint)] mb-10">
        Após a confirmação do pagamento, seu pedido será separado e enviado.
      </p>

      {medidas && (
        <section className="w-full max-w-md mb-10 p-6 rounded-2xl border border-[var(--terracotta)] bg-white">
          <h2 className="text-lg font-bold text-[var(--ink)] mb-2">Falta só passar suas medidas</h2>
          {medidas.pecas.map((peca) => (
            <p key={peca} className="text-sm font-semibold text-[var(--ink)] mb-1">{peca}</p>
          ))}
          <p className="text-sm text-[var(--ink-soft)] mt-2 mb-5">
            Sua peça é feita sob medida. Pra começar, a gente precisa do tamanho do seu sutiã,
            da sua altura e do comprimento do busto.
          </p>
          {medidas.link && (
            <a
              href={medidas.link}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full px-6 py-3.5 bg-[var(--terracotta)] text-white rounded-xl font-semibold text-sm hover:bg-[var(--terracotta-hover)] transition-colors"
            >
              Enviar minhas medidas no WhatsApp
            </a>
          )}
          <p className="text-xs text-[var(--ink-soft)] mt-3">
            {medidas.link ? "Se preferir esperar, a" : "A"} gente te chama no WhatsApp que você informou na compra.
          </p>
        </section>
      )}

      <Link
        href="/"
        className={
          medidas
            ? "text-sm text-[var(--ink-soft)] underline underline-offset-4 hover:text-[var(--ink)]"
            : "px-8 py-3 bg-[var(--terracotta)] text-white rounded-xl font-semibold text-sm hover:bg-[var(--terracotta-hover)] transition-colors"
        }
      >
        Continuar comprando
      </Link>
    </div>
  );
}
