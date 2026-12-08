#!/usr/bin/env node
// Gera e2e/seed/seed.sql e e2e/seed/images.json a partir de catalog-data.mjs.
//
// Determinístico: PRNG com semente fixa e UUIDs derivados de chaves estáveis,
// então rodar duas vezes produz exatamente os mesmos arquivos. Datas são
// relativas a now() no SQL, para o painel (hoje/7 dias) sempre ter dados.
//
// Dinheiro SEMPRE em centavos inteiros (ver lib/money.ts).
//
// Uso: node e2e/seed/generate.mjs

import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATEGORIES, PRODUCTS } from "./catalog-data.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SEED = 20261207;
const STORAGE_PUBLIC_BASE =
  "http://127.0.0.1:54321/storage/v1/object/public/products";

// ───────────────────────────────────────────── utilidades determinísticas
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(SEED);
const randInt = (min, max) => min + Math.floor(rand() * (max - min + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

function uuidFor(name) {
  const h = createHash("sha1").update(`secret-boutique-seed:${name}`).digest("hex");
  // Formato de UUID v5 (versão 5, variante RFC 4122).
  return [
    h.slice(0, 8),
    h.slice(8, 12),
    "5" + h.slice(13, 16),
    ((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16) + h.slice(18, 20),
    h.slice(20, 32),
  ].join("-");
}

const sha256 = (s) => createHash("sha256").update(s).digest("hex");

function lit(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error(`não é inteiro: ${value}`);
    return String(value);
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  return `'${String(value).replace(/'/g, "''")}'`;
}
const jsonLit = (value) => `${lit(JSON.stringify(value))}::jsonb`;
const ago = (minutes) => `now() - interval '${Math.round(minutes)} minutes'`;
const DAY = 24 * 60;

function assertCents(label, value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label}: valor monetário precisa ser centavos inteiros (veio ${value})`);
  }
}

// ───────────────────────────────────────────── imagens
const RATIO_SIZES = {
  "1:1": [1000, 1000],
  "4:5": [800, 1000],
  "3:4": [900, 1200],
  "16:9": [1280, 720],
  "1:2": [600, 1200],
  small: [300, 300],
};

const COLOR_BY_NAME = {
  Rosa: "#e58fae",
  Lilás: "#b59ad8",
  "Preto fosco": "#2b2228",
  Preto: "#2b2228",
  Vinho: "#7a2944",
  Rosé: "#e9b2b8",
  Vermelho: "#b3263e",
  Lavanda: "#a996d6",
  Baunilha: "#efd9a7",
};

const images = []; // manifesto para images.mjs
let imageCounter = 0;

function imageEntry(product, suffix, ratio, colorName) {
  const [w, h] = RATIO_SIZES[ratio];
  if (!w) throw new Error(`proporção desconhecida: ${ratio}`);
  imageCounter += 1;
  // Formatos alternados (JPEG e WebP) de forma determinística.
  const ext = imageCounter % 3 === 0 ? "webp" : "jpg";
  const file = `seed/${product.key}${suffix}.${ext}`;
  images.push({
    file,
    width: w,
    height: h,
    shape: product.shape,
    tone: product.tone,
    accent: colorName ? COLOR_BY_NAME[colorName] ?? null : null,
    label: product.name.length > 38 ? product.name.slice(0, 36).trimEnd() + "…" : product.name,
    variation: imageCounter,
  });
  return `${STORAGE_PUBLIC_BASE}/${file}`;
}

// ───────────────────────────────────────────── produtos
const EXTRA_CARE =
  "\n\nCuidados e higiene:\nLave antes e depois do uso com água morna e sabonete neutro, ou com higienizador próprio para acessórios íntimos. Seque com toalha limpa que não solte fiapos e guarde no estojo, longe da luz do sol e de outros brinquedos de silicone.\n\nEntrega discreta:\nNo motel, levamos até o quarto em sacola sem identificação. Na entrega a domicílio, a embalagem externa não traz o nome da loja nem a descrição do conteúdo.";

const productRows = [];
const productById = new Map();
const productByKey = new Map();
let minutesBack = 120 * DAY;

for (const [index, p] of PRODUCTS.entries()) {
  const id = p.id ?? uuidFor(`product:${p.key}`);
  minutesBack -= randInt(20 * 60, 50 * 60);
  const createdAgo = Math.max(minutesBack, 3 * DAY + index);

  const productImages = (p.images ?? []).map((ratio, i) =>
    imageEntry(p, `-${i + 1}`, ratio, null),
  );

  let variants = [];
  if (p.variants) {
    variants = p.variants.map((v) => {
      assertCents(`${p.key}/${v.key}`, v.price);
      const colorName = v.attrs.Cor ?? v.attrs.Fragrância ?? null;
      const vImages = (v.images ?? []).map((ratio) =>
        imageEntry(p, `--${v.key}`, ratio, colorName),
      );
      const inStock = (v.inStock ?? true) && v.stock > 0;
      return {
        id: uuidFor(`variant:${p.key}:${v.key}`),
        sku: `SB-${p.key.toUpperCase().slice(0, 10)}-${v.key.toUpperCase()}`.replace(/[^A-Z0-9-]/g, ""),
        label: v.label,
        price_cents: v.price,
        stock_quantity: v.stock,
        in_stock: inStock,
        images: vImages,
        attributes: Object.entries(v.attrs).map(([key, value]) => ({ key, value })),
        is_default: v.isDefault === true,
      };
    });
  }

  // Igual a lib/actions/products.ts: imagens agregadas incluem as das variantes,
  // preço do produto com variantes é o menor preço entre elas.
  const allImages = Array.from(new Set([...productImages, ...variants.flatMap((v) => v.images)]));
  const priceCents = variants.length > 0 ? Math.min(...variants.map((v) => v.price_cents)) : p.price;
  assertCents(p.key, priceCents);
  if (priceCents < 490 || priceCents > 89990) throw new Error(`${p.key}: preço fora da faixa`);

  let description = p.description;
  if (["vibrador-premium-app", "kit-lua-de-mel", "sugador-ondas"].includes(p.key)) {
    description += EXTRA_CARE;
  }
  if (description.length > 1500) throw new Error(`${p.key}: descrição passa de 1500 (limite do zod)`);
  if (p.name.length > 140) throw new Error(`${p.key}: nome passa de 140`);
  for (const [k, v] of Object.entries(p.specs ?? {})) {
    if (k.length > 80 || v.length > 200) throw new Error(`${p.key}: spec fora do limite do zod`);
  }

  const row = {
    key: p.key,
    id,
    name: p.name,
    price_cents: priceCents,
    description,
    curatorship: p.curatorship ?? null,
    category: p.category,
    specs: p.specs ?? {},
    is_featured: p.featured === true,
    is_adult: p.adult !== false,
    images: allImages,
    image_url: allImages[0] ?? null,
    variants,
    hasVariants: variants.length > 0,
    targetStock: variants.length > 0 ? variants.reduce((t, v) => t + v.stock_quantity, 0) : p.stock,
    createdAgo,
  };
  if (!row.hasVariants && !Number.isInteger(p.stock)) throw new Error(`${p.key}: sem estoque`);
  productRows.push(row);
  productById.set(id, row);
  productByKey.set(p.key, row);
}

// ───────────────────────────────────────────── pedidos
const PICKUP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const usedCodes = new Set();
function pickupCode() {
  let code;
  do {
    code = Array.from({ length: 6 }, () => pick(PICKUP_ALPHABET.split(""))).join("");
  } while (usedCodes.has(code));
  usedCodes.add(code);
  return code;
}

// Faixas de CEP de lib/delivery-zones.ts (endereços fictícios).
const ZONES = {
  Pitangueiras: { state: "SP", cep: "14750001", fee: 500, freeFrom: 6000 },
  Viradouro: { state: "SP", cep: "14740010", fee: 1000 },
  Bebedouro: { state: "SP", cep: "14700100", fee: 1500 },
};

// item: [productKey, variantKey|null, qty]
const ORDER_SPECS = [
  { status: "PENDING", pay: "PIX", del: "ROOM_DELIVERY", room: "12", ago: 4, items: [["gel-beijavel", "morango", 2], ["preservativo-un", null, 1]] },
  { status: "PENDING", pay: "CASH", del: "ROOM_DELIVERY", room: "21", ago: 9, cashFor: 10000, inPerson: true, items: [["bullet-mini", null, 1]] },
  { status: "PENDING", pay: "CARD", del: "MOTEL_PICKUP", ago: 15, inPerson: true, items: [["vela-massagem", null, 1], ["sais-banho", null, 1]] },
  { status: "PENDING", pay: "PIX", del: "HOME_DELIVERY", city: "Pitangueiras", ago: 22, items: [["oleo-massagem", "lavanda", 1]] },
  { status: "PAID", pay: "PIX", del: "ROOM_DELIVERY", room: "15", ago: 31, items: [["sugador-ondas", null, 1], ["lubrificante-neutro", null, 1]] },
  { status: "PAID", pay: "PIX", del: "HOME_DELIVERY", city: "Bebedouro", ago: 58, complement: "Apto 42, bloco B, interfone quebrado: ligar ao chegar", items: [["conjunto-aurora", "m-vinho", 1]] },
  { status: "PREPARING", pay: "CARD", del: "ROOM_DELIVERY", room: "18", ago: 75, inPerson: true, channel: "RECEPTION", items: [["algema-pelucia", "vermelho", 1], ["dados-eroticos", null, 1]] },
  { status: "PREPARING", pay: "PIX", del: "MOTEL_PICKUP", ago: 96, items: [["kit-noite-especial", null, 1]] },
  { status: "READY_FOR_PICKUP", pay: "PIX", del: "MOTEL_PICKUP", ago: 130, items: [["baralho-desafios", null, 1], ["gel-beijavel", "chocolate", 1]] },
  { status: "READY_FOR_PICKUP", pay: "CASH", del: "MOTEL_PICKUP", ago: 160, inPerson: true, cashFor: 5000, items: [["mascara-veneziana", null, 1]] },
  { status: "COMPLETED", pay: "PIX", del: "ROOM_DELIVERY", room: "10", ago: 1 * DAY + 40, items: [["bolinha-excitante", null, 2], ["preservativo-texturizado", null, 1]] },
  { status: "COMPLETED", pay: "CARD", del: "ROOM_DELIVERY", room: "22", ago: 1 * DAY + 300, inPerson: true, items: [["rabbit-duplo", "preto", 1]] },
  { status: "COMPLETED", pay: "CASH", del: "ROOM_DELIVERY", room: "14", ago: 2 * DAY + 90, inPerson: true, cashFor: 5000, items: [["gel-hot-ice-vibra", null, 1], ["mel-afrodisiaco", null, 1]] },
  { status: "COMPLETED", pay: "PIX", del: "HOME_DELIVERY", city: "Viradouro", ago: 3 * DAY + 200, items: [["camisola-cetim", "m", 1]] },
  { status: "COMPLETED", pay: "PIX", del: "HOME_DELIVERY", city: "Pitangueiras", ago: 4 * DAY + 30, items: [["kit-lua-de-mel", null, 1]] },
  { status: "COMPLETED", pay: "PIX", del: "MOTEL_PICKUP", ago: 6 * DAY + 600, items: [["vibrador-premium-app", null, 1]] },
  { status: "COMPLETED", pay: "CARD", del: "MOTEL_PICKUP", ago: 8 * DAY + 120, inPerson: true, channel: "RECEPTION", name: "Venda balcão", items: [["preservativo-ultrafino", null, 2], ["lubrificante-neutro", null, 1]] },
  { status: "COMPLETED", pay: "PIX", del: "ROOM_DELIVERY", room: "13", ago: 11 * DAY + 45, items: [["fantasia-enfermeira", "m", 1], ["algema-rosa", null, 1]] },
  { status: "COMPLETED", pay: "PIX", del: "ROOM_DELIVERY", room: "20", ago: 19 * DAY + 10, items: [["oleo-massagem", "baunilha", 1], ["vela-massagem", null, 1], ["petalas-rosa", null, 1]] },
  { status: "CANCELLED", pay: "PIX", del: "ROOM_DELIVERY", room: "16", ago: 2 * DAY + 15, items: [["calcinha-vibratoria", null, 1]] },
  { status: "CANCELLED", pay: "CARD", del: "MOTEL_PICKUP", ago: 5 * DAY + 70, inPerson: true, items: [["fantasia-coelhinha", null, 1]] },
  { status: "EXPIRED", pay: "PIX", del: "ROOM_DELIVERY", room: "11", ago: 1 * DAY + 500, items: [["perfume-feromonio", null, 1]] },
  { status: "EXPIRED", pay: "PIX", del: "MOTEL_PICKUP", ago: 3 * DAY + 900, items: [["conjunto-aurora", "p-preto", 1], ["gel-beijavel", "uva", 3]] },
  { status: "EXPIRED", pay: "PIX", del: "HOME_DELIVERY", city: "Bebedouro", ago: 7 * DAY + 20, items: [["sais-banho", null, 2]] },
];

const SOLD_STATUSES = new Set(["PAID", "PREPARING", "READY_FOR_PICKUP", "COMPLETED"]);
const soldByProduct = new Map(); // productKey -> qty (sem variantes)
const soldByVariant = new Map(); // `${productKey}:${variantKey}` -> qty

const orderRows = [];
const orderItemRows = [];

for (const [i, spec] of ORDER_SPECS.entries()) {
  const n = String(i + 1).padStart(2, "0");
  const id = uuidFor(`order:${n}`);
  let subtotal = 0;
  for (const [pKey, vKey, qty] of spec.items) {
    const product = productByKey.get(pKey);
    if (!product) throw new Error(`pedido ${n}: produto ${pKey} não existe`);
    let unit = product.price_cents;
    let variant = null;
    if (vKey) {
      variant = product.variants.find((v) => v.id === uuidFor(`variant:${pKey}:${vKey}`));
      if (!variant) throw new Error(`pedido ${n}: variante ${pKey}/${vKey} não existe`);
      unit = variant.price_cents;
    } else if (product.hasVariants) {
      throw new Error(`pedido ${n}: ${pKey} tem variantes, informe uma`);
    }
    assertCents(`pedido ${n}`, unit);
    subtotal += unit * qty;
    orderItemRows.push({
      order_id: id,
      product_id: product.id,
      variant_id: variant?.id ?? null,
      variant_label: variant?.label ?? null,
      variant_attributes: variant?.attributes ?? null,
      quantity: qty,
      unit_price_cents: unit,
      ago: spec.ago,
    });
    if (SOLD_STATUSES.has(spec.status)) {
      const k = vKey ? `${pKey}:${vKey}` : pKey;
      const map = vKey ? soldByVariant : soldByProduct;
      map.set(k, (map.get(k) ?? 0) + qty);
    }
  }

  let fee = 0;
  let address = {};
  if (spec.del === "HOME_DELIVERY") {
    const zone = ZONES[spec.city];
    fee = zone.freeFrom !== undefined && subtotal >= zone.freeFrom ? 0 : zone.fee;
    address = {
      delivery_cep: zone.cep,
      delivery_street: `Rua de Teste ${randInt(1, 99)}`,
      delivery_number: String(randInt(10, 2999)),
      delivery_complement: spec.complement ?? null,
      delivery_neighborhood: "Bairro Fictício",
      delivery_city: spec.city,
      delivery_state: zone.state,
    };
  }
  const total = subtotal + fee;
  assertCents(`pedido ${n} total`, total);

  const inPerson = spec.inPerson === true;
  const name =
    spec.name ??
    (inPerson ? (spec.room ? `Quarto ${spec.room}` : "Cliente na recepção") : `Cliente Teste ${n}`);
  const email = inPerson ? null : `cliente.teste${n}@example.com`;
  if (spec.cashFor !== undefined && spec.cashFor < total) {
    throw new Error(`pedido ${n}: troco para ${spec.cashFor} menor que o total ${total}`);
  }
  // Pix pendente fica sem id do Mercado Pago: senão o app consulta a API do
  // MP ao abrir o pedido (e não há credencial no ambiente local).
  const mpId =
    spec.pay === "PIX" && spec.status !== "PENDING" ? `ORDTST${String(i + 1).padStart(20, "0")}` : null;

  orderRows.push({
    id,
    customer_name: name,
    customer_email: email,
    delivery_method: spec.del,
    room_number: spec.del === "ROOM_DELIVERY" ? spec.room : null,
    payment_method: spec.pay,
    status: spec.status,
    total_cents: total,
    delivery_fee_cents: fee,
    cash_change_for_cents: spec.pay === "CASH" ? spec.cashFor ?? null : null,
    channel: spec.channel ?? "SITE",
    mercadopago_order_id: mpId,
    pickup_code: pickupCode(),
    ago: spec.ago,
    completed: spec.status === "COMPLETED",
    ...address,
  });
}

// ───────────────────────────────────────────── estoque e movimentos
// Produto sem variante: entra com estoque 0; os movimentos (trigger
// update_product_stock) levam ao estoque bruto; depois as vendas descontam
// direto em products, como decrementOrderStockByVariants faz no app.
// Produto com variante: movimentos com variant_id (o trigger ignora) e o
// estoque final já vai no JSON de variantes.
const movementRows = [];
function costOf(priceCents) {
  // custo ~38–55% do preço, arredondado para 10 centavos
  return Math.max(100, Math.round((priceCents * (0.38 + rand() * 0.17)) / 10) * 10);
}

for (const product of productRows) {
  const entryAgo = product.createdAgo - 30;
  if (!product.hasVariants) {
    const sold = soldByProduct.get(product.key) ?? 0;
    const target = product.targetStock;
    let gross = target + sold;
    const extra = [];
    if (gross === 0) {
      // Esgotado sem vendas no sistema: entrou e saiu (venda de balcão antiga).
      extra.push({ type: "SALE", quantity: 2, notes: "Venda de balcão lançada à mão" });
      gross = 2;
    } else if (rand() < 0.15) {
      extra.push({ type: "EXIT", quantity: 1, notes: "Avaria: embalagem violada" });
      gross += 1;
    }
    let adjustment = 0;
    if (gross > 4 && rand() < 0.15) adjustment = 1; // contagem achou 1 a mais
    const entryQty = gross - adjustment;
    const unitCost = costOf(product.price_cents);
    // Produtos com muito estoque recebem em duas notas.
    const parts = entryQty >= 20 ? [Math.ceil(entryQty * 0.6), entryQty - Math.ceil(entryQty * 0.6)] : [entryQty];
    parts.forEach((qty, i) => {
      movementRows.push({
        product_id: product.id,
        type: "ENTRY",
        quantity: qty,
        unit_cost_cents: unitCost,
        invoice_total_cents: unitCost * qty,
        notes: i === 0 ? `NF de teste ${randInt(1000, 9999)}` : "Reposição",
        variant_id: null,
        variant_label: null,
        ago: entryAgo - i * 10 * DAY,
      });
    });
    if (adjustment) {
      movementRows.push({ product_id: product.id, type: "ADJUSTMENT", quantity: 1, notes: "Contagem de inventário", ago: entryAgo - 1 * DAY });
    }
    for (const e of extra) movementRows.push({ product_id: product.id, ...e, ago: entryAgo - 2 * DAY });
    product.soldNoVariant = sold;
  } else {
    for (const v of product.variants) {
      const vKey = PRODUCTS.find((p) => p.key === product.key).variants.find(
        (x) => uuidFor(`variant:${product.key}:${x.key}`) === v.id,
      ).key;
      const sold = soldByVariant.get(`${product.key}:${vKey}`) ?? 0;
      let gross = v.stock_quantity + sold;
      const unitCost = costOf(v.price_cents);
      const notes = gross === 0 ? null : `NF de teste ${randInt(1000, 9999)}`;
      if (gross === 0) {
        movementRows.push({ product_id: product.id, type: "ENTRY", quantity: 1, unit_cost_cents: unitCost, invoice_total_cents: unitCost, notes: "Peça única", variant_id: v.id, variant_label: v.label, ago: entryAgo });
        movementRows.push({ product_id: product.id, type: "EXIT", quantity: 1, notes: "Troca com fornecedor", variant_id: v.id, variant_label: v.label, ago: entryAgo - 3 * DAY });
      } else {
        movementRows.push({ product_id: product.id, type: "ENTRY", quantity: gross, unit_cost_cents: unitCost, invoice_total_cents: unitCost * gross, notes, variant_id: v.id, variant_label: v.label, ago: entryAgo });
      }
    }
  }
}

// ───────────────────────────────────────────── avaliações
const SHORT_COMMENTS = ["Amei!", "Chegou rápido.", "Bom.", "Perfeito 😍", "Recomendo", "Ok", "Superou.", "Nota 10"];
const MEDIUM_COMMENTS = [
  "Entregaram no quarto em menos de 15 minutos, embalagem discreta. Voltaria a comprar.",
  "Gostei bastante, mas achei a embalagem um pouco simples para o preço.",
  "Usamos na hora e foi exatamente como descrito. A cor é mais bonita ao vivo.",
  "Veio certinho, a moça da recepção explicou como funcionava sem constrangimento nenhum.",
  "Achei pequeno, esperava maior pelas fotos. Mas funciona bem.",
  "Não curti o cheiro, é mais forte do que eu imaginava.",
  "Produto bom, entrega demorou um pouco porque era horário de pico.",
];
const LONG_COMMENTS = [
  "Comprei por impulso pelo QR code do quarto e confesso que estava com receio de ser constrangedor receber. Não foi: bateram na porta, entregaram numa sacola sem nada escrito e foram embora.\n\nO produto em si é ótimo. Silencioso, bateria durou a noite toda e ainda sobrou. O único ponto negativo é que o manual veio só em inglês, mas o site tem as instruções.\n\nJá salvei a loja para a próxima visita.",
  "Minha namorada e eu estávamos comemorando dois anos e pedimos pelo site sem saber muito bem o que esperar. Paguei no Pix, recebi o código de retirada na hora e em poucos minutos estava tudo no quarto.\n\nA qualidade surpreendeu, parece coisa de loja de shopping. Vou dar só quatro estrelas porque um dos itens veio numa cor diferente da foto (pedi vinho, veio um tom mais puxado para o marrom), mas nada que estragasse a noite.\n\nAtendimento nota dez, recomendo para quem está com vergonha de entrar numa sex shop.",
  "Infelizmente não funcionou para mim. A textura é muito grossa e deu uma sensação de ardência depois de alguns minutos. Pode ser sensibilidade minha, então fica o alerta para quem tem pele sensível: faça um teste antes.\n\nA loja foi muito atenciosa quando reclamei e trocaram por outro produto sem custo.",
];

const reviewRows = [];
const REVIEW_PLAN = { "sugador-ondas": 6, "vibrador-premium-app": 1, "conjunto-aurora": 5, "gel-beijavel": 4, "kit-noite-especial": 3, "oleo-massagem": 3, "sais-banho": 2, "quiz-casal": 2 };
for (const product of productRows) {
  let count = REVIEW_PLAN[product.key];
  if (count === undefined) count = rand() < 0.45 ? 0 : randInt(1, 4);
  for (let i = 0; i < count; i++) {
    const r = rand();
    const rating = r < 0.08 ? 1 : r < 0.15 ? 2 : r < 0.28 ? 3 : r < 0.55 ? 4 : 5;
    const c = rand();
    let comment;
    if (product.key === "vibrador-premium-app") comment = LONG_COMMENTS[0];
    else if (c < 0.15) comment = null;
    else if (c < 0.45) comment = pick(SHORT_COMMENTS);
    else if (c < 0.85) comment = pick(MEDIUM_COMMENTS);
    else comment = rating <= 2 ? LONG_COMMENTS[2] : LONG_COMMENTS[1];
    reviewRows.push({
      id: uuidFor(`review:${product.key}:${i}`),
      product_id: product.id,
      rating: product.key === "vibrador-premium-app" ? 5 : rating,
      comment,
      ip_hash: sha256(`seed-review:${product.key}:${i}`),
      ago: randInt(1 * DAY, Math.max(2 * DAY, product.createdAgo - DAY)),
    });
  }
}

// ───────────────────────────────────────────── analytics
const SOURCES = ["qr_quarto", "qr_quarto", "qr_quarto", "tv", "tv", "instagram", "whatsapp", "google", "direto", "outro"];
const analyticsRows = [];
const visibleProducts = productRows.filter((p) => p.targetStock > 0);
for (let v = 0; v < 90; v++) {
  const visitor = uuidFor(`visitor:${v}`);
  const sessions = rand() < 0.2 ? 2 : 1;
  const source = pick(SOURCES);
  for (let s = 0; s < sessions; s++) {
    const session = uuidFor(`session:${v}:${s}`);
    let t = randInt(10, 14 * DAY);
    const step = () => (t -= randInt(0, 3)); // eventos seguintes ficam mais recentes
    const ev = (event, extra = {}) =>
      analyticsRows.push({ visitor_id: visitor, session_id: session, event, source: s === 0 ? source : "direto", path: "/", product_id: null, value_cents: null, props: {}, ago: Math.max(t, 1), ...extra });
    ev("page_view", { path: "/" });
    step();
    if (s === 0) {
      const choice = rand() < 0.88 ? "adult" : "sfw";
      ev("age_gate_choice", { props: { choice } });
      step();
    }
    const views = randInt(0, 5);
    const viewed = [];
    for (let k = 0; k < views; k++) {
      const prod = pick(visibleProducts);
      viewed.push(prod);
      ev("product_view", { path: "/", product_id: prod.id, value_cents: prod.price_cents });
      step();
    }
    if (rand() < 0.12) {
      ev("trust_page_view", { path: "/como-funciona", props: { page: "como-funciona" } });
      step();
    }
    if (rand() < 0.08) {
      ev(rand() < 0.6 ? "whatsapp_click" : "instagram_click", { props: { from: "fab" } });
      step();
    }
    if (viewed.length && rand() < 0.55) {
      const prod = viewed[viewed.length - 1];
      ev("add_to_cart", { product_id: prod.id, value_cents: prod.price_cents, props: { qty: 1 } });
      step();
      if (rand() < 0.1) {
        ev("remove_from_cart", { product_id: prod.id, value_cents: prod.price_cents, props: { qty: 1 } });
        step();
        continue;
      }
      ev("cart_view", { path: "/cart", value_cents: prod.price_cents, props: { items: 1 } });
      step();
      if (rand() < 0.7) {
        const delivery = pick(["ROOM_DELIVERY", "ROOM_DELIVERY", "MOTEL_PICKUP", "HOME_DELIVERY"]);
        ev("checkout_step", { path: "/checkout", props: { step: 1, delivery, payment: null } });
        step();
        if (rand() < 0.75) {
          const payment = delivery === "HOME_DELIVERY" ? "PIX" : pick(["PIX", "PIX", "CARD", "CASH"]);
          ev("payment_selected", { path: "/checkout", props: { method: payment } });
          step();
          ev("checkout_step", { path: "/checkout", props: { step: 2, delivery, payment } });
          step();
          const r = rand();
          if (r < 0.12) {
            ev("checkout_error", { path: "/checkout", props: { reason: "Este quarto já tem pedidos aguardando entrega. Para pedir mais, fale com a recepção." } });
          } else if (r < 0.7) {
            ev("order_created", { path: "/checkout", value_cents: prod.price_cents, props: { payment, delivery } });
          }
          step();
        }
      }
    }
  }
}

// ───────────────────────────────────────────── CPF de teste
// orders não guarda CPF (ele só vai para o pagador do Pix no Mercado Pago).
// Geramos um CPF válido (dígitos verificadores corretos) e fictício para
// preencher o checkout Pix em testes; aparece no cabeçalho do seed.sql.
function cpfCheck(digits) {
  const calc = (len) => {
    const sum = digits.slice(0, len).reduce((acc, d, i) => acc + d * (len + 1 - i), 0);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  digits.push(calc(9));
  digits.push(calc(10));
  return digits.join("");
}
const testCpf = cpfCheck(Array.from({ length: 9 }, () => randInt(0, 9)));

// ───────────────────────────────────────────── SQL
const out = [];
const w = (s = "") => out.push(s);

w("-- GERADO por e2e/seed/generate.mjs. Não edite à mão: rode `node e2e/seed/generate.mjs`.");
w("-- Dados 100% fictícios para o Supabase LOCAL. Dinheiro em centavos inteiros.");
w(`-- CPF de teste (válido e fictício) para o checkout Pix: ${testCpf}`);
w("begin;");
w("set local search_path = public, extensions;");
w();
w("-- Limpa dados (inclui os 10 produtos de exemplo que a migration 001 insere).");
w("truncate table public.analytics_events, public.audit_logs, public.push_subscriptions,");
w("  public.reviews, public.order_items, public.orders, public.inventory_movements,");
w("  public.products, public.admin_users restart identity cascade;");
w();
w("-- Vitrine: hero e ordem das categorias.");
w(`insert into public.store_settings (id, hero_title, hero_subtitle, categories) values (1, ${lit("Prazer com discrição, entregue no seu quarto")}, ${lit("Peça pelo QR code do quarto, pague no Pix ou na entrega e receba em poucos minutos, em sacola sem identificação. Também entregamos em Pitangueiras, Viradouro e Bebedouro.")}, ${jsonLit(CATEGORIES)})`);
w("on conflict (id) do update set hero_title = excluded.hero_title, hero_subtitle = excluded.hero_subtitle, categories = excluded.categories;");
w();
w("-- Equipe: usuários criados no Auth local pelo run.sh (users.sh).");
w("insert into public.admin_users (id, email, role)");
w("select id, email, case email when 'admin@example.com' then 'ADMIN' else 'STAFF' end");
w("from auth.users where email in ('admin@example.com', 'staff@example.com');");
w();

w("-- Produtos. Sem variantes: estoque começa em 0 e vem dos movimentos.");
for (const p of productRows) {
  const stock = p.hasVariants ? p.targetStock : 0;
  const inStock = p.hasVariants ? p.variants.some((v) => v.in_stock) : false;
  w(
    `insert into public.products (id, name, price_cents, description, curatorship, image, image_url, images, category, specs, rating, reviews, in_stock, stock_quantity, is_featured, is_adult, variants, created_at, updated_at) values (${lit(p.id)}, ${lit(p.name)}, ${lit(p.price_cents)}, ${lit(p.description)}, ${lit(p.curatorship)}, null, ${lit(p.image_url)}, ${jsonLit(p.images)}, ${lit(p.category)}, ${jsonLit(p.specs)}, null, 0, ${lit(inStock)}, ${lit(stock)}, ${lit(p.is_featured)}, ${lit(p.is_adult)}, ${jsonLit(p.variants)}, ${ago(p.createdAgo)}, ${ago(p.createdAgo)});`,
  );
}
w();

w("-- Movimentos de estoque (o trigger update_product_stock atualiza o agregado");
w("-- dos produtos sem variante; os de variante são só registro).");
for (const m of movementRows) {
  w(
    `insert into public.inventory_movements (id, product_id, type, quantity, invoice_total_cents, unit_cost_cents, notes, variant_id, variant_label, created_at) values (${lit(uuidFor(`movement:${movementRows.indexOf(m)}`))}, ${lit(m.product_id)}, ${lit(m.type)}, ${lit(m.quantity)}, ${lit(m.invoice_total_cents ?? null)}, ${lit(m.unit_cost_cents ?? null)}, ${lit(m.notes ?? null)}, ${lit(m.variant_id ?? null)}, ${lit(m.variant_label ?? null)}, ${ago(m.ago)});`,
  );
}
w();

w("-- Pedidos.");
for (const o of orderRows) {
  w(
    `insert into public.orders (id, customer_name, customer_email, delivery_method, room_number, payment_method, status, total_cents, delivery_fee_cents, cash_change_for_cents, channel, mercadopago_order_id, pickup_code, delivery_cep, delivery_street, delivery_number, delivery_complement, delivery_neighborhood, delivery_city, delivery_state, created_at, updated_at, completed_at) values (${lit(o.id)}, ${lit(o.customer_name)}, ${lit(o.customer_email)}, ${lit(o.delivery_method)}, ${lit(o.room_number)}, ${lit(o.payment_method)}, ${lit(o.status)}, ${lit(o.total_cents)}, ${lit(o.delivery_fee_cents)}, ${lit(o.cash_change_for_cents)}, ${lit(o.channel)}, ${lit(o.mercadopago_order_id)}, ${lit(o.pickup_code)}, ${lit(o.delivery_cep ?? null)}, ${lit(o.delivery_street ?? null)}, ${lit(o.delivery_number ?? null)}, ${lit(o.delivery_complement ?? null)}, ${lit(o.delivery_neighborhood ?? null)}, ${lit(o.delivery_city ?? null)}, ${lit(o.delivery_state ?? null)}, ${ago(o.ago)}, ${ago(o.completed ? o.ago - 35 : o.ago - 2)}, ${o.completed ? ago(o.ago - 35) : "null"});`,
  );
}
w();
w("insert into public.order_items (order_id, product_id, variant_id, variant_label, variant_attributes, quantity, unit_price_cents, created_at) values");
w(
  orderItemRows
    .map(
      (it) =>
        `  (${lit(it.order_id)}, ${lit(it.product_id)}, ${lit(it.variant_id)}, ${lit(it.variant_label)}, ${it.variant_attributes ? jsonLit(it.variant_attributes) : "null"}, ${lit(it.quantity)}, ${lit(it.unit_price_cents)}, ${ago(it.ago)})`,
    )
    .join(",\n") + ";",
);
w();
w("-- Vendas confirmadas descontam do estoque, como decrementOrderStockByVariants.");
for (const p of productRows) {
  if (!p.hasVariants && p.soldNoVariant > 0) {
    w(`update public.products set stock_quantity = greatest(stock_quantity - ${p.soldNoVariant}, 0), in_stock = (stock_quantity - ${p.soldNoVariant}) > 0 where id = ${lit(p.id)};`);
  }
}
w("-- Datas de atualização iguais às de criação (o trigger de updated_at mexeu nelas).");
w("update public.products set updated_at = created_at;");
w();

w("-- Avaliações anônimas (ip_hash fictício; não há coluna de aprovação: todas são públicas).");
w("insert into public.reviews (id, product_id, rating, comment, ip_hash, created_at) values");
w(reviewRows.map((r) => `  (${lit(r.id)}, ${lit(r.product_id)}, ${lit(r.rating)}, ${lit(r.comment)}, ${lit(r.ip_hash)}, ${ago(r.ago)})`).join(",\n") + ";");
w();

w("-- Eventos de analytics sintéticos (visitantes anônimos).");
const chunk = 200;
for (let i = 0; i < analyticsRows.length; i += chunk) {
  w("insert into public.analytics_events (visitor_id, session_id, event, path, source, product_id, value_cents, props, created_at) values");
  w(
    analyticsRows
      .slice(i, i + chunk)
      .map((e) => `  (${lit(e.visitor_id)}, ${lit(e.session_id)}, ${lit(e.event)}, ${lit(e.path)}, ${lit(e.source)}, ${lit(e.product_id)}, ${lit(e.value_cents)}, ${jsonLit(e.props)}, ${ago(e.ago)})`)
      .join(",\n") + ";",
  );
}
w();

w("-- Log de auditoria de exemplo.");
const auditSamples = [
  ["admin@example.com", "ADMIN", "product.update", "products", "product", productByKey.get("sugador-ondas"), 3 * DAY],
  ["admin@example.com", "ADMIN", "inventory.entry", "inventory", "product", productByKey.get("lubrificante-neutro"), 2 * DAY],
  ["staff@example.com", "STAFF", "order.status", "orders", "order", null, 1 * DAY],
  ["staff@example.com", "STAFF", "page.view", "navigation", null, null, 300],
  ["admin@example.com", "ADMIN", "settings.update", "settings", "store_settings", null, 60],
];
for (const [email, role, action, category, targetType, product, when] of auditSamples) {
  const targetId = product ? product.id : targetType === "order" ? orderRows[6].id : targetType === "store_settings" ? "1" : null;
  const label = product ? product.name : targetType === "order" ? `Pedido ${orderRows[6].pickup_code}` : targetType === "store_settings" ? "Vitrine" : null;
  w(
    `insert into public.audit_logs (actor_id, actor_email, actor_role, action, category, target_type, target_id, target_label, metadata, path, created_at) select id, email, ${lit(role)}, ${lit(action)}, ${lit(category)}, ${lit(targetType)}, ${lit(targetId)}, ${lit(label)}, ${jsonLit({ seed: true })}, ${lit(category === "navigation" ? "/admin/pedidos" : null)}, ${ago(when)} from auth.users where email = ${lit(email)};`,
  );
}
w();
w("-- Conferência: estoque final de cada produto bate com catalog-data.mjs.");
w("do $$");
w("declare bad text;");
w("begin");
w("  select string_agg(p.name || ' (esperado ' || e.stock || ', banco ' || p.stock_quantity || ')', '; ') into bad");
w("  from (values");
w(productRows.map((p) => `    (${lit(p.id)}::uuid, ${lit(p.targetStock)}, ${lit(p.targetStock > 0)})`).join(",\n"));
w("  ) as e(id, stock, in_stock)");
w("  join public.products p on p.id = e.id");
w("  where p.stock_quantity <> e.stock or coalesce(p.in_stock, false) <> e.in_stock;");
w("  if bad is not null then raise exception 'estoque divergente: %', bad; end if;");
w(`  if (select count(*) from public.products) <> ${productRows.length} then raise exception 'contagem de produtos divergente'; end if;`);
w("end $$;");
w();
w("commit;");
w();

writeFileSync(join(HERE, "seed.sql"), out.join("\n"));
writeFileSync(join(HERE, "images.json"), JSON.stringify(images, null, 2) + "\n");

console.log(
  `CPF de teste: ${testCpf}\nseed.sql: ${productRows.length} produtos, ${orderRows.length} pedidos, ${orderItemRows.length} itens, ${movementRows.length} movimentos, ${reviewRows.length} avaliações, ${analyticsRows.length} eventos; images.json: ${images.length} imagens`,
);
