import { notFound } from "next/navigation";
import { getProductBySlug, getProducts } from "@/lib/queries";
import { getInstallment, installmentLabel } from "@/lib/installments";
import { ProductPageClient } from "./ProductPageClient";

// Versão leve da foto: o WhatsApp costuma ignorar prévia pesada
const previa = (src: string) => `/_next/image?url=${encodeURIComponent(src)}&w=1200&q=75`;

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
      images: product.images.slice(0, 1).map((src) => previa(src)),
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
