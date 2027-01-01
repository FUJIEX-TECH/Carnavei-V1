import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import type { CartItem } from "@/lib/session";
import { ajustaSacola } from "@/lib/estoque";

const qtyValida = (qty: unknown) => Number.isInteger(qty) && Number(qty) > 0;

export async function GET() {
  const session = await getSession();
  const cart = session.cart ?? [];
  const ajustada = await ajustaSacola(cart);
  if (JSON.stringify(ajustada) !== JSON.stringify(cart)) {
    session.cart = ajustada;
    await session.save();
  }
  return NextResponse.json(ajustada);
}

export async function POST(req: Request) {
  const session = await getSession();
  const body = (await req.json()) as CartItem;
  if (typeof body.slug !== "string" || typeof body.size !== "string" || !qtyValida(body.qty)) {
    return NextResponse.json({ error: "Item inválido" }, { status: 400 });
  }

  const cart = session.cart ?? [];
  const naSacola = (itens: CartItem[]) =>
    itens.find((i) => i.slug === body.slug && i.size === body.size)?.qty ?? 0;
  const antes = naSacola(cart);
  const idx = cart.findIndex(
    (i) => i.slug === body.slug && i.size === body.size
  );

  if (idx >= 0) {
    cart[idx].qty = Math.min(cart[idx].qty + body.qty, 10);
  } else {
    cart.push({ slug: body.slug, size: body.size, qty: body.qty });
  }

  session.cart = await ajustaSacola(cart);
  await session.save();
  // x-adicionadas: quantas entraram de fato, pro evento AddToCart do pixel
  return NextResponse.json(session.cart, {
    headers: { "x-adicionadas": String(Math.max(0, naSacola(session.cart) - antes)) },
  });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  const body = (await req.json().catch(() => ({}))) as {
    slug?: string;
    size?: string;
    all?: boolean;
  };

  // Sem slug ou com `all: true` → esvazia o carrinho inteiro (pós-pagamento)
  if (body.all || !body.slug) {
    if (session.cart?.length) session.ultimoPedido = session.cart;
    session.cart = [];
  } else {
    session.cart = (session.cart ?? []).filter(
      (i) => !(i.slug === body.slug && i.size === body.size)
    );
  }
  await session.save();
  return NextResponse.json(session.cart);
}

export async function PATCH(req: Request) {
  const session = await getSession();
  const { slug, size, qty } = (await req.json()) as CartItem;
  if (!qtyValida(qty)) {
    return NextResponse.json({ error: "Quantidade inválida" }, { status: 400 });
  }

  session.cart = await ajustaSacola(
    (session.cart ?? []).map((i) =>
      i.slug === slug && i.size === size ? { ...i, qty } : i
    )
  );
  await session.save();
  return NextResponse.json(session.cart);
}
