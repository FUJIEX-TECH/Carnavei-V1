type Linha = { unit_price: number; quantity: number };

// Reparte o desconto entre os itens fechando no centavo. Quando o valor da linha
// não divide certo pela quantidade, ela vira duas, com 1 centavo de diferença.
export function aplicaDesconto<T extends Linha>(items: T[], discountCents: number): T[] {
  const cents = (it: T) => Math.round(it.unit_price * 100) * it.quantity;
  const subtotal = items.reduce((s, it) => s + cents(it), 0);
  const alvo = subtotal - discountCents;
  let bruto = 0;
  let cobrado = 0;
  return items.flatMap((it) => {
    bruto += cents(it);
    const linha = Math.round((bruto * alvo) / subtotal) - cobrado;
    cobrado += linha;
    const base = Math.floor(linha / it.quantity);
    const resto = linha - base * it.quantity;
    return [
      { ...it, quantity: it.quantity - resto, unit_price: base / 100 },
      { ...it, quantity: resto, unit_price: (base + 1) / 100 },
    ].filter((l) => l.quantity > 0 && l.unit_price > 0); // o MP não aceita preço 0
  });
}
