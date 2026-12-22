import { NextResponse } from "next/server";
import { quoteShipping } from "@/lib/melhor-envio";

type RequestBody = {
  cep: string;
  items: { slug: string; qty: number }[];
};

export async function POST(req: Request) {
  const { cep, items } = (await req.json()) as RequestBody;

  if (!cep || !items?.length) {
    return NextResponse.json({ error: "cep e items são obrigatórios" }, { status: 400 });
  }

  const quote = await quoteShipping(cep, items);
  if (!quote.ok) {
    return NextResponse.json({ error: quote.error }, { status: quote.status });
  }
  return NextResponse.json(quote.options);
}
