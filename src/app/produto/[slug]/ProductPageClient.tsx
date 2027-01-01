"use client";

import { Fragment, useState, useRef, useEffect } from "react";
import { Check, X, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { BRL, maxInstallments } from "@/lib/products";
import type { Product } from "@/lib/products";
import { ProductDetailsSection } from "@/components/store/ProductDetailsSection";
import { CartDrawer } from "@/components/store/CartDrawer";
import { ProductVideo } from "@/components/store/ProductVideo";
import { prazoProducao } from "@/lib/prazos";
import { isSobMedida } from "@/lib/sob-medida";
import { fotoLeve } from "@/lib/foto-leve";
import { videoDoProduto } from "@/lib/videos";
import { pixelAddToCart, pixelViewContent } from "@/lib/pixel";
import "../produto.css";

export function ProductPageClient({
  product,
  others,
  installment,
}: {
  product: Product;
  others: Product[];
  installment?: string | null;
}) {
  const sobMedida = isSobMedida(product.details);
  const video = videoDoProduto(product.id);
  const slides = product.images.length + (video ? 1 : 0) + 1; // fotos, vídeo e detalhes
  // Peça com estoque limitado já está pronta: não tem prazo de produção
  const prazo = product.estoque ? null : prazoProducao(product.category, sobMedida);
  // Estoque só vem preenchido em peça limitada; nas outras não há limite
  const unidades = (s: string) => product.estoque?.[s] ?? Infinity;
  const comEstoque = product.sizes.filter((s) => unidades(s) > 0);
  const [size, setSize] = useState(
    comEstoque.includes("M") ? "M" : comEstoque[0] ?? product.sizes[0] ?? ""
  );
  const [qtyEscolhida, setQty] = useState(1);
  const esgotado = unidades(size) <= 0;
  const quantidades = [1, 2, 3, 4, 5].filter((n) => n === 1 || n <= unidades(size));
  const qty = Math.min(qtyEscolhida, quantidades.length);
  const [added, setAdded] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartReload, setCartReload] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const detailsRef = useRef<HTMLElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);

  useEffect(
    () => pixelViewContent(product.id, product.name, product.price),
    [product.id, product.name, product.price]
  );

  useEffect(() => {
    if (lightboxIdx === null) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIdx(null);
      if (e.key === "ArrowLeft")
        setLightboxIdx((i) => (i !== null && i > 0 ? i - 1 : i));
      if (e.key === "ArrowRight")
        setLightboxIdx((i) =>
          i !== null && i < product.images.length - 1 ? i + 1 : i
        );
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [lightboxIdx, product]);

  // Desliga o acerto de posição do botão Detalhes; também na troca de peça e ao sair da página
  const soltarDetalhes = useRef<(() => void) | null>(null);
  useEffect(() => () => soltarDetalhes.current?.(), [product.id]);

  const scrollToDetails = () => {
    soltarDetalhes.current?.();
    const el = detailsRef.current;
    if (!el?.parentElement) return;
    // Foto mais alta que 4:5 empurra os detalhes quando chega, às vezes bem depois do salto: a cada
    // mudança de altura acerta de novo, até a cliente mexer na página. Observar já faz a primeira rolagem.
    const alturas = new ResizeObserver(() => el.scrollIntoView({ behavior: "smooth", block: "start" }));
    for (const item of el.parentElement.children) alturas.observe(item);
    const gestos = new AbortController();
    const soltar = () => {
      alturas.disconnect();
      gestos.abort();
    };
    soltarDetalhes.current = soltar;
    for (const gesto of ["wheel", "touchstart", "pointerdown", "keydown"])
      window.addEventListener(gesto, soltar, { passive: true, signal: gestos.signal });
  };

  const scrollToDetailsSlide = () => {
    const el = carouselRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      const w = el.clientWidth || el.getBoundingClientRect().width;
      if (w) el.scrollLeft = (slides - 1) * w;
    });
  };

  // Contador de slides do carrossel.
  // iOS Safari não dispara `scroll`/`scrollend` de forma confiável com scroll-snap,
  // então fazemos polling via rAF enquanto o dedo está em contato (touchstart→touchend).
  // No desktop, o listener de `scroll` cobre o arrasto com mouse/trackpad.
  useEffect(() => {
    const el = carouselRef.current;
    if (!el) return;

    const sync = () => {
      const w = el.clientWidth;
      if (w) setSlideIdx(Math.round(el.scrollLeft / w));
    };

    // --- mobile: polling durante o toque ---
    let rafId = 0;
    let polling = false;
    let stopTimer = 0;
    const poll = () => {
      sync();
      if (polling) rafId = requestAnimationFrame(poll);
    };
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      const r = el.getBoundingClientRect();
      if (t.clientY >= r.top && t.clientY <= r.bottom) {
        polling = true;
        rafId = requestAnimationFrame(poll);
      }
    };
    const onTouchEnd = () => {
      if (!polling) return;
      clearTimeout(stopTimer);
      // mantém o polling por mais 450ms para capturar o snap final
      stopTimer = window.setTimeout(() => {
        polling = false;
        cancelAnimationFrame(rafId);
        sync();
      }, 450) as unknown as number;
    };

    // --- desktop: scroll nativo ---
    let scrollTimer: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(sync, 80);
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(rafId);
      clearTimeout(stopTimer);
      clearTimeout(scrollTimer);
    };
  }, []);

  const handleAdd = async () => {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: product.id, size, qty }),
    });
    // Quantas entraram de fato: zero se a peça esgotou ou a sacola já estava no limite
    const entraram = res.ok ? Number(res.headers.get("x-adicionadas")) : 0;
    if (entraram > 0) pixelAddToCart(product.id, product.name, product.price, entraram);
    setAdded(true);
    setTimeout(() => setAdded(false), 2400);
    // Abre a sacola e recarrega seus itens — feedback claro pós-adição
    setCartReload((k) => k + 1);
    setCartOpen(true);
  };

  return (
    <div className="pdp-shell">
      {/* ── Mobile topbar ── */}
      <div className="pdp-topbar">
        <Link href="/" className="pdp-back">← Carnavei</Link>
      </div>

      {/* ── Carrossel mobile — antes do pdp-left para flex column funcionar ── */}
      <div className="pdp-carousel-wrap">
        <div className="pdp-carousel" ref={carouselRef}>
          {product.images.map((src, i) => (
            <Fragment key={i}>
              <div className="pdp-slide pdp-slide--img">
                <button
                  className="pdp-slide-btn"
                  onClick={() => setLightboxIdx(i)}
                  aria-label={`Ampliar foto ${i + 1} de ${product.name}`}
                >
                  {/* A foto seguinte já vem carregada, pra não aparecer vazia quando a cliente passa */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading={i <= slideIdx + 1 ? "eager" : "lazy"} src={fotoLeve(src, "pagina")} alt={`${product.name} ${i + 1}`} />
                </button>
              </div>
              {i === 0 && video && (
                <div className="pdp-slide">
                  <ProductVideo video={video} name={product.name} />
                </div>
              )}
            </Fragment>
          ))}
          <div className="pdp-slide pdp-slide--details">
            <ProductDetailsSection product={product} />
          </div>
        </div>
        <div className="pdp-carousel-counter">
          {slideIdx + 1} / {slides}
        </div>
      </div>

      {/* ── Coluna esquerda ── */}
      <aside className="pdp-left">
        <Link href="/" className="pdp-back">← Carnavei</Link>

        <div className="pdp-eyebrow-row">
          <p className="pdp-eyebrow">{product.eyebrow}</p>
          <button className="pdp-details-jump" onClick={scrollToDetailsSlide}>
            <Plus size={13} />
            Detalhes
          </button>
        </div>
        <h1 className="pdp-name">{product.name}</h1>
        <p className="pdp-price">{product.originalPrice && <s>{BRL(product.originalPrice)}</s>} {BRL(product.price)} <span className="pdp-price-pix">no Pix</span></p>
        <p className="pdp-installment">
          {installment ?? `ou até ${maxInstallments(product.price)}× no cartão`}
        </p>

        <p className="pdp-label">Tamanho</p>
        <div className="pdp-sizes">
          {product.sizes.map((s) => {
            const off = product.soldOutSizes.includes(s);
            return (
              <button
                key={s}
                className={`pdp-size-btn${s === size ? " active" : ""}${off ? " off" : ""}`}
                onClick={() => !off && setSize(s)}
              >
                {s}
              </button>
            );
          })}
        </div>

        <p className="pdp-label">Quantidade</p>
        <div className="pdp-sizes">
          {quantidades.map((n) => (
            <button
              key={n}
              className={`pdp-size-btn${n === qty ? " active" : ""}`}
              onClick={() => setQty(n)}
            >
              {n}
            </button>
          ))}
        </div>

        {/* Mobile: dropdowns lado a lado */}
        <div className="pdp-selects-row">
          <div className="pdp-select-group">
            <label className="pdp-label" htmlFor="pdp-select-size">Tamanho</label>
            <select
              id="pdp-select-size"
              className="pdp-select"
              value={size}
              onChange={(e) => setSize(e.target.value)}
            >
              {product.sizes.map((s) => (
                <option key={s} value={s} disabled={product.soldOutSizes.includes(s)}>
                  {s}{product.soldOutSizes.includes(s) ? " (esgotado)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="pdp-select-group">
            <label className="pdp-label" htmlFor="pdp-select-qty">Quantidade</label>
            <select
              id="pdp-select-qty"
              className="pdp-select"
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
            >
              {quantidades.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>

        {sobMedida && (
          <p className="pdp-sob-medida">
            <strong>Feito sob medida pra você.</strong> {product.sizes.length > 1 && "Escolha o tamanho mais próximo. "}Depois
            da compra, você passa suas medidas pelo WhatsApp.
          </p>
        )}

        <button className="pdp-add-btn" onClick={handleAdd} disabled={esgotado}>
          {esgotado ? "Esgotado" : "Adicionar à sacola"}
        </button>

        {added && (
          <div className="pdp-added">
            <Check size={13} /> Adicionado
          </div>
        )}

        <p className="pdp-shipping">
          {prazo && <>{prazo}<br /></>}
          Entrega em todo o Brasil
        </p>
      </aside>

      {/* ── Galeria central (desktop) ── */}
      <main className="pdp-gallery">
        {product.images.map((src, i) => (
          <Fragment key={i}>
            <div
              className="pdp-gallery-item pdp-gallery-item--clickable"
              onClick={() => setLightboxIdx(i)}
            >
              {/* width e height só guardam o lugar até a foto chegar; depois vale a proporção dela */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img loading={i === 0 ? "eager" : "lazy"} width={1200} height={1500} src={fotoLeve(src, "pagina")} alt={`${product.name} ${i + 1}`} />
              <span className="pdp-gallery-expand" aria-hidden>⤢</span>
            </div>
            {i === 0 && video && (
              <div className="pdp-gallery-item">
                <ProductVideo video={video} name={product.name} />
              </div>
            )}
          </Fragment>
        ))}
        <ProductDetailsSection product={product} ref={detailsRef} />
      </main>

      {/* ── Coluna direita — outros produtos ── */}
      <nav className="pdp-right">
        {others.map((p) => (
          <Link key={p.id} href={`/produto/${p.id}`} className="pdp-other-link">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading="lazy" src={fotoLeve(p.thumbnail ?? p.images[0], "miniatura")} alt={p.name} />
            <span className="pdp-other-label">{p.name}</span>
          </Link>
        ))}
      </nav>

      {/* ── Barra inferior ── */}
      <div className="pdp-details-bar">
        <button className="pdp-details-trigger" onClick={scrollToDetails}>
          Detalhes ↓
        </button>
        {sobMedida && (
          <p className="pdp-sob-medida-barra">
            <strong>Feito sob medida.</strong> {product.sizes.length > 1 && "Escolha o tamanho mais próximo. "}Depois da compra,
            você passa suas medidas pelo WhatsApp.
          </p>
        )}
        <button className="pdp-add-btn pdp-details-cta" onClick={handleAdd} disabled={esgotado}>
          {esgotado ? "Esgotado" : "Adicionar à sacola"}
        </button>
        {added && (
          <div className="pdp-added pdp-details-added">
            <Check size={13} /> Adicionado
          </div>
        )}
      </div>

      {/* ── Lightbox ── */}
      {lightboxIdx !== null && (
        <div className="pdp-lightbox" onClick={() => setLightboxIdx(null)}>
          {lightboxIdx > 0 && (
            <button
              className="pdp-lightbox-nav pdp-lightbox-prev"
              onClick={(e) => { e.stopPropagation(); setLightboxIdx(lightboxIdx - 1); }}
            >
              <ChevronLeft size={28} />
            </button>
          )}
          {/* Aqui vai o arquivo original, sem reduzir: é onde a cliente olha o detalhe. A versão leve
              fica por trás, no mesmo lugar, enquanto ele chega; a key evita mostrar a foto anterior. */}
          <div key={lightboxIdx} className="pdp-lightbox-foto" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fotoLeve(product.images[lightboxIdx], "pagina")} alt="" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={product.images[lightboxIdx]} alt={`${product.name} ${lightboxIdx + 1}`} />
          </div>
          {lightboxIdx < product.images.length - 1 && (
            <button
              className="pdp-lightbox-nav pdp-lightbox-next"
              onClick={(e) => { e.stopPropagation(); setLightboxIdx(lightboxIdx + 1); }}
            >
              <ChevronRight size={28} />
            </button>
          )}
          <button
            className="pdp-lightbox-close"
            onClick={() => setLightboxIdx(null)}
          >
            <X size={22} />
          </button>
        </div>
      )}

      {/* Sacola — abre ao adicionar um produto */}
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} reloadKey={cartReload} />
    </div>
  );
}
