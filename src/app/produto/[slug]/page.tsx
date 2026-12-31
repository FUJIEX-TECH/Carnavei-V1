import { notFound } from "next/navigation";
import { getProductBySlug, getProducts } from "@/lib/queries";
import { getInstallment, installmentLabel } from "@/lib/installments";
import { fotoLeve } from "@/lib/foto-leve";
import { ProductPageClient } from "./ProductPageClient";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return {};
  return {
    title: `${product.name} — Carnavei`,
    description: product.blurb,
    // Foto que aparece quando o link é enviado no WhatsApp e nas redes
    openGraph: {
      title: product.name,
      description: product.tagline,
      siteName: "Carnavei",
      locale: "pt_BR",
      type: "website" as const,
      // Versão leve: o WhatsApp costuma ignorar prévia pesada
      images: product.images.filter(Boolean).slice(0, 1).map((src) => fotoLeve(src, "grade")),
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [product, allProducts] = await Promise.all([
    getProductBySlug(slug),
    getProducts(),
  ]);

  if (!product) notFound();

  const others = allProducts.filter((p) => p.id !== slug);
  const installment = installmentLabel(await getInstallment(product.price));

  return <ProductPageClient product={product} others={others} installment={installment} />;
}
