import { NextResponse } from "next/server";
import { mpPreference } from "@/lib/mercadopago";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { validatePromo } from "@/lib/promo";
import { quoteShipping } from "@/lib/melhor-envio";
import { ajustaSacola } from "@/lib/estoque";
import { aplicaDesconto } from "@/lib/desconto";
import { rastreioDoCheckout } from "@/lib/meta-capi";

type CheckoutBody = {
  shipping: {
    id: number;
    name: string;
    price: number;
    days: number;
    company: string;
  };
  address: {
    name: string;
    email: string;
    cpf: string;
    phone: string;
    cep: string;
    street: string;
    number: string;
    complement?: string;
    district: string;
    city: string;
    state: string;
  };
  promoCode?: string | null;
};

export async function POST(req: Request) {
  try {
  const session = await getSession();
  const cart = session.cart ?? [];

  if (!cart.length) {
    return NextResponse.json({ error: "Carrinho vazio" }, { status: 400 });
  }

  // A peça pode ter esgotado (SALE) ou saído da loja com o checkout já aberto.
  const disponivel = await ajustaSacola(cart);
  if (JSON.stringify(disponivel) !== JSON.stringify(cart)) {
    return NextResponse.json(
      { error: "Uma peça da sua sacola esgotou ou saiu da loja. Atualizamos a sacola: confira o resumo antes de pagar." },
      { status: 409 }
    );
  }

  const { shipping: shippingFromClient, address, promoCode } = (await req.json()) as CheckoutBody;

  // Frete: nunca confiar no preço vindo do navegador. Re-cota no Melhor Envio
  // com o carrinho da sessão e o CEP do endereço e usa o valor do mesmo serviço.
  if (!shippingFromClient?.id || !address?.cep) {
    return NextResponse.json({ error: "Escolha o frete antes de pagar." }, { status: 400 });
  }
  const quote = await quoteShipping(
    address.cep,
    cart.map((i) => ({ slug: i.slug, qty: i.qty }))
  );
  if (!quote.ok) {
    console.error("[checkout] re-cotação de frete falhou", quote.status, quote.error);
    return NextResponse.json(
      { error: "Não foi possível confirmar o frete. Tente novamente." },
      { status: 502 }
    );
  }
  let shipping = quote.options.find((o) => o.id === Number(shippingFromClient.id));
  if (!shipping) {
    return NextResponse.json(
      { error: "Esse frete não está mais disponível. Recalcule o frete e tente de novo." },
      { status: 409 }
    );
  }
  if (Math.abs(shipping.price - Number(shippingFromClient.price)) >= 0.01) {
    console.warn(
      "[checkout] frete do navegador diferente da re-cotação; usando o do servidor",
      { servico: shipping.id, navegador: shippingFromClient.price, servidor: shipping.price }
    );
  }

  // Busca produtos do banco para montar os items da preferência
  const slugs = cart.map((i) => i.slug);
  const products = await db.product.findMany({
    where: { slug: { in: slugs } },
    include: { variants: true },
  });

  let items = cart.map((cartItem) => {
    const product = products.find((p) => p.slug === cartItem.slug)!;
    const variant = product.variants[0];
    return {
      id: product.slug,
      title: product.name,
      quantity: cartItem.qty,
      unit_price: variant.price / 100,
      currency_id: "BRL",
    };
  });

  // Cupom: re-valida no servidor (nunca confiar no cliente) e aplica o desconto
  // sobre o subtotal de PRODUTOS (não no frete), repartido entre os itens
  // (src/lib/desconto.ts). discountCents é guardado no metadata para o webhook.
  const subtotalProdutosCents = items.reduce(
    (s, it) => s + Math.round(it.unit_price * 100) * it.quantity,
    0
  );
  // chaves lowercase no metadata (o MP converte camelCase → snake_case)
  let appliedPromo: { code: string; discount: number } | null = null;
  if (promoCode) {
    const result = await validatePromo(promoCode, subtotalProdutosCents);
    if (result.ok && result.freeShipping) {
      // Cupom de frete grátis (FIXED com value 0, ver src/lib/promo.ts): zera o
      // frete; o metadata leva price 0 e o webhook grava o pedido com frete 0.
      appliedPromo = { code: result.code, discount: 0 };
      shipping = { ...shipping, price: 0 };
    } else if (result.ok && result.discountCents > 0) {
      appliedPromo = { code: result.code, discount: result.discountCents };
      items = aplicaDesconto(items, result.discountCents);
    }
  }

  // Item de frete (sem desconto). Com frete grátis não entra item (o MP não
  // aceita unit_price 0).
  if (shipping.price > 0) items.push({
    id: `frete-${shipping.id}`,
    title: `Frete ${shipping.name} (${shipping.company})`,
    quantity: 1,
    unit_price: shipping.price,
    currency_id: "BRL",
  });

  // Parcelas máximas por faixa de valor (juros por conta do cliente, cobrados
  // pelo Mercado Pago): até R$300 → 4x; acima → 10x. O Pix segue à vista.
  const totalAmount = items.reduce((s, it) => s + it.unit_price * it.quantity, 0);
  const maxInstallments = totalAmount <= 300 ? 4 : 10;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL!;

  // Em sandbox (MP_TEST_BUYER_EMAIL definido) NÃO enviamos o pagador: passar
  // e-mail real dava "uma das partes é de teste", e passar e-mail de test_user
  // fazia o checkout exigir login dessa conta (que falha no mobile). Sem payer,
  // o Mercado Pago abre o checkout em modo convidado (paga só com o cartão).
  // Em produção, enviamos o pagador com o e-mail real do cliente.
  const isTest = !!process.env.MP_TEST_BUYER_EMAIL;
  const payer = isTest
    ? undefined
    : {
        name: address.name,
        email: address.email,
        identification: { type: "CPF", number: address.cpf },
        phone: { number: address.phone },
        address: {
          zip_code: address.cep,
          street_name: address.street,
          street_number: address.number,
        },
      };

  // Pro webhook enviar a compra à Meta. Sem a API de Conversões ligada, vem vazio.
  const rastreio = await rastreioDoCheckout();

  const criaPreferencia = (extra: { rastreio?: typeof rastreio }) => mpPreference.create({
    body: {
      items,
      ...(payer ? { payer } : {}),
      payment_methods: {
        installments: maxInstallments, // máximo de parcelas no cartão
      },
      shipments: {
        // Sem `cost` aqui: o frete já entra como item (acima). Ter os dois
        // cobrava o frete em dobro. Mantemos só o endereço de entrega.
        mode: "not_specified",
        receiver_address: {
          zip_code: address.cep,
          street_name: address.street,
          street_number: address.number,
          apartment: address.complement,
          city_name: address.city,
          state_name: address.state,
        },
      },
      back_urls: {
        success: `${appUrl}/checkout/sucesso`,
        failure: `${appUrl}/checkout/falha`,
        pending: `${appUrl}/checkout/pendente`,
      },
      notification_url: `${appUrl}/api/webhook/mercadopago`,
      metadata: {
        // Preço cobrado (centavos): o da loja pode mudar antes de a cliente pagar
        cart: cart.map((i) => ({
          ...i,
          price: products.find((p) => p.slug === i.slug)!.variants[0].price,
        })),
        address: address,
        shipping: shipping,
        promo: appliedPromo,
        ...extra,
      },
    },
  });
  // O rastreio é acessório: se o Mercado Pago recusar com ele, a venda segue sem.
  const preference = await (rastreio
    ? criaPreferencia({ rastreio }).catch((err) => {
        console.error("[checkout] preferência falhou com o rastreio, tentando sem", err?.status);
        return criaPreferencia({});
      })
    : criaPreferencia({}));

  return NextResponse.json({
    preferenceId: preference.id,
    initPoint: preference.init_point,
    sandboxInitPoint: preference.sandbox_init_point,
    // Valores que foram pro Mercado Pago (calculados no servidor): o navegador
    // usa pra conferir o resumo e pro evento de conversão.
    total: Math.round(totalAmount * 100) / 100,
    shippingPrice: shipping.price,
  });
  } catch (err) {
    // Log completo no servidor; resposta genérica pro cliente (não vazar stack)
    console.error("[checkout]", err);
    return NextResponse.json(
      { error: "Não foi possível iniciar o pagamento. Tente novamente." },
      { status: 500 }
    );
  }
}
