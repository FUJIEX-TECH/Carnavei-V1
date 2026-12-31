import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

// Remetente: troca para um domínio verificado (ex: "Carnavei <pedidos@carnavei.com>")
// quando o domínio existir. onboarding@resend.dev só entrega pro e-mail da conta Resend.
const FROM = process.env.EMAIL_FROM || "Carnavei <onboarding@resend.dev>";

// Quem recebe o aviso de venda: ADMIN_NOTIFICATION_EMAILS (separados por vírgula) ou, se vazia, ADMIN_EMAIL.
const listaDeEmails = (v = "") => [...new Set(v.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean))];
const avisados = listaDeEmails(process.env.ADMIN_NOTIFICATION_EMAILS);
const EMAILS_DA_LOJA = avisados.length ? avisados : listaDeEmails(process.env.ADMIN_EMAIL);

// O Resend devolve o erro em vez de lançar. No log não vai nome, e-mail nem a mensagem do erro, que pode citar o endereço.
function registraFalha<T extends { error: { name: string; statusCode: number | null } | null }>(envio: T, qual: string, orderRef = "") {
  if (envio.error) console.error(`[${qual}] não enviado`, orderRef, envio.error.name, envio.error.statusCode);
  return envio;
}

const BRAND = {
  paper: "#FBF8F4",
  ink: "#2B2530",
  inkSoft: "#6b6470",
  terracotta: "#D46429",
  line: "#E7DFD6",
};

function brl(cents: number) {
  return `R$ ${(cents / 100).toFixed(2).replace(".", ",")}`;
}

// Wrapper HTML comum a todos os e-mails da marca.
function shell(inner: string) {
  return `<!DOCTYPE html><html lang="pt-BR"><body style="margin:0;background:${BRAND.paper};font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${BRAND.ink};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.paper};padding:32px 0;">
    <tr><td align="center">
      <table role="presentation" width="520" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;background:#fff;border:1px solid ${BRAND.line};border-radius:16px;overflow:hidden;">
        <tr><td style="padding:28px 32px;border-bottom:1px solid ${BRAND.line};">
          <span style="font-size:22px;font-weight:700;letter-spacing:.04em;color:${BRAND.terracotta};">CARNAVEI</span>
        </td></tr>
        <tr><td style="padding:32px;">${inner}</td></tr>
        <tr><td style="padding:20px 32px;border-top:1px solid ${BRAND.line};color:${BRAND.inkSoft};font-size:12px;">
          Carnavei · Acessórios artesanais · Este é um e-mail automático.
        </td></tr>
      </table>
    </td></tr>
  </table></body></html>`;
}

const btn = (href: string, label: string) =>
  `<a href="${href}" style="display:inline-block;background:${BRAND.terracotta};color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 28px;border-radius:999px;">${label}</a>`;

// ── Recuperação de senha ──────────────────────────────────────────────
export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  const html = shell(`
    <h1 style="margin:0 0 12px;font-size:22px;">Redefinir sua senha</h1>
    <p style="margin:0 0 20px;color:${BRAND.inkSoft};font-size:15px;line-height:1.6;">
      Recebemos um pedido para redefinir a senha da sua conta Carnavei.
      Clique no botão abaixo para criar uma nova senha. O link expira em 1 hora.
    </p>
    <p style="margin:0 0 24px;">${btn(resetUrl, "Redefinir senha")}</p>
    <p style="margin:0;color:${BRAND.inkSoft};font-size:13px;line-height:1.6;">
      Se você não pediu isso, pode ignorar este e-mail — sua senha continua a mesma.
    </p>`);
  return resend.emails.send({ from: FROM, to, subject: "Redefinir sua senha · Carnavei", html });
}

// ── Boas-vindas + ativar conta (auto-cadastro pós-compra) ─────────────
export async function sendWelcomeEmail(to: string, name: string, setPasswordUrl: string) {
  const html = shell(`
    <h1 style="margin:0 0 12px;font-size:22px;">Bem-vinda à Carnavei 💛</h1>
    <p style="margin:0 0 20px;color:${BRAND.inkSoft};font-size:15px;line-height:1.6;">
      ${name.split(" ")[0]}, criamos uma conta para você acompanhar seus pedidos.
      Defina uma senha para acessar quando quiser — leva 30 segundos.
    </p>
    <p style="margin:0 0 24px;">${btn(setPasswordUrl, "Criar minha senha")}</p>
    <p style="margin:0;color:${BRAND.inkSoft};font-size:13px;line-height:1.6;">
      Você também pode entrar com o Google usando este mesmo e-mail. Se preferir
      não criar conta agora, sem problemas — seus pedidos ficam guardados.
    </p>`);
  return registraFalha(await resend.emails.send({ from: FROM, to, subject: "Sua conta na Carnavei está pronta 💛", html }), "boas-vindas");
}

// ── Confirmação de pedido (cliente) ───────────────────────────────────
type OrderEmailData = {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  items: { name: string; qty: number; unitPrice: number }[];
  subtotal: number;
  discount: number;
  shippingPrice: number;
  total: number;
  shippingService: string;
  address: { street: string; number: string; complement?: string; district: string; city: string; state: string; cep: string };
  orderRef: string;
  // Só quando há peça sob medida no pedido (ver src/lib/medidas.ts). Vai no e-mail da cliente e no da loja
  medidas?: { pecas: string[]; campos: string[]; precisa: string; link: string | null } | null;
  // Só no aviso da loja: peças do SALE pagas depois de esgotar
  semEstoque?: string[];
};

// Telefone digitado no checkout, com link pro WhatsApp da cliente.
function linkTelefone(phone: string) {
  const texto = phone.replace(/[^\d()+\-\s]/g, "").trim();
  const digitos = texto.replace(/\D/g, "");
  if (!digitos) return "não informado";
  const numero = digitos.length <= 11 ? `55${digitos}` : digitos;
  return `<a href="https://wa.me/${numero}" style="color:${BRAND.terracotta};">${texto}</a>`;
}

function blocoMedidas(medidas: OrderEmailData["medidas"]) {
  if (!medidas) return "";
  return `
    <div style="margin:0 0 24px;padding:20px;border:1px solid ${BRAND.terracotta};border-radius:12px;">
      <p style="margin:0 0 8px;font-size:16px;font-weight:700;">Falta só passar suas medidas</p>
      ${medidas.pecas.map((p) => `<p style="margin:0 0 4px;font-size:14px;font-weight:600;">${p}</p>`).join("")}
      <p style="margin:8px 0 16px;color:${BRAND.inkSoft};font-size:14px;line-height:1.6;">
        Sua peça é feita sob medida. Pra começar, a gente precisa ${medidas.precisa}.
        Se você já enviou, pode ignorar.
      </p>
      ${medidas.link ? `<p style="margin:0 0 12px;">${btn(medidas.link, "Passar minhas medidas")}</p>` : ""}
      <p style="margin:0;color:${BRAND.inkSoft};font-size:13px;line-height:1.6;">
        ${medidas.link ? "Se preferir esperar, a" : "A"} gente te chama no WhatsApp que você informou na compra.
      </p>
    </div>`;
}

const linhaDesconto = (discount: number) =>
  discount > 0
    ? `<tr><td style="padding:4px 0;font-size:14px;color:${BRAND.inkSoft};">Desconto</td><td style="padding:4px 0;font-size:14px;text-align:right;color:${BRAND.inkSoft};">- ${brl(discount)}</td></tr>`
    : "";

function itemsRows(items: OrderEmailData["items"]) {
  return items
    .map(
      (it) =>
        `<tr><td style="padding:6px 0;font-size:14px;">${it.name} <span style="color:${BRAND.inkSoft};">×${it.qty}</span></td>
         <td style="padding:6px 0;font-size:14px;text-align:right;">${brl(it.unitPrice * it.qty)}</td></tr>`
    )
    .join("");
}

export async function sendOrderConfirmationEmail(data: OrderEmailData) {
  const a = data.address;
  const html = shell(`
    <h1 style="margin:0 0 8px;font-size:22px;">Pedido confirmado! 🎉</h1>
    <p style="margin:0 0 20px;color:${BRAND.inkSoft};font-size:15px;line-height:1.6;">
      Obrigada pela sua compra, ${data.customerName.split(" ")[0]}. Recebemos seu pagamento e já vamos preparar seu pedido <strong>#${data.orderRef}</strong>.
    </p>
    ${blocoMedidas(data.medidas)}
    <table role="presentation" width="100%" style="border-top:1px solid ${BRAND.line};margin-bottom:8px;">
      ${itemsRows(data.items)}
    </table>
    <table role="presentation" width="100%" style="border-top:1px solid ${BRAND.line};padding-top:8px;">
      ${linhaDesconto(data.discount)}
      <tr><td style="padding:4px 0;font-size:14px;color:${BRAND.inkSoft};">Frete (${data.shippingService})</td><td style="padding:4px 0;font-size:14px;text-align:right;color:${BRAND.inkSoft};">${brl(data.shippingPrice)}</td></tr>
      <tr><td style="padding:4px 0;font-size:16px;font-weight:700;">Total</td><td style="padding:4px 0;font-size:16px;font-weight:700;text-align:right;">${brl(data.total)}</td></tr>
    </table>
    <p style="margin:24px 0 4px;font-size:13px;font-weight:600;">Entrega</p>
    <p style="margin:0;color:${BRAND.inkSoft};font-size:13px;line-height:1.6;">
      ${a.street}, ${a.number}${a.complement ? " · " + a.complement : ""}<br>
      ${a.district} · ${a.city}/${a.state} · CEP ${a.cep}
    </p>`);
  const envio = await resend.emails.send({ from: FROM, to: data.customerEmail, subject: `Pedido confirmado #${data.orderRef} · Carnavei`, html });
  return registraFalha(envio, "confirmacao-pedido", data.orderRef);
}

// ── Novo pedido (admin) ───────────────────────────────────────────────
export async function sendAdminOrderEmail(data: OrderEmailData) {
  if (!EMAILS_DA_LOJA.length) return; // sem admin configurado, não envia
  const html = shell(`
    <h1 style="margin:0 0 8px;font-size:20px;">Novo pedido #${data.orderRef}</h1>
    ${data.semEstoque?.length ? `<p style="margin:0 0 16px;padding:16px;border:1px solid ${BRAND.terracotta};border-radius:12px;font-size:14px;line-height:1.6;"><strong>Atenção: vendida além do estoque.</strong> ${data.semEstoque.join(", ")}. Confira se você ainda tem a peça antes de postar. Se não tiver, fale com a cliente e devolva o valor.</p>` : ""}
    <p style="margin:0 0 16px;color:${BRAND.inkSoft};font-size:14px;">
      ${data.customerName} · ${data.customerEmail}<br>
      WhatsApp: ${linkTelefone(data.customerPhone)}
    </p>
    ${data.medidas ? `<p style="margin:0 0 16px;padding:16px;border:1px solid ${BRAND.terracotta};border-radius:12px;font-size:14px;line-height:1.6;"><strong>Sob medida:</strong> ${data.medidas.pecas.join("; ")}. As medidas chegam pelo WhatsApp da loja. Se não chegarem, chame a cliente: ${linkTelefone(data.customerPhone)}. Medidas pedidas: ${data.medidas.campos.join(", ").toLowerCase()}.</p>` : ""}
    <table role="presentation" width="100%" style="border-top:1px solid ${BRAND.line};margin-bottom:8px;">
      ${itemsRows(data.items)}
      ${linhaDesconto(data.discount)}
    </table>
    <p style="margin:8px 0 0;font-size:16px;font-weight:700;">Total: ${brl(data.total)} <span style="font-weight:400;color:${BRAND.inkSoft};font-size:13px;">(frete ${data.shippingService}: ${brl(data.shippingPrice)})</span></p>`);
  const subject = `🛍️ Novo pedido #${data.orderRef} — ${brl(data.total)}`;
  // Um e-mail por pessoa, numa chamada só. "permissive": endereço inválido é recusado sozinho, os outros recebem.
  const envio = await resend.batch.send(
    EMAILS_DA_LOJA.map((to) => ({ from: FROM, to, subject, html })),
    { batchValidation: "permissive" }
  );
  registraFalha(envio, "aviso-venda", data.orderRef);
  // No log vai a posição na lista, sem o endereço.
  for (const e of envio.data?.errors ?? []) console.error(`[aviso-venda] recusado o ${e.index + 1}º e-mail da lista`, data.orderRef);
  return envio;
}
