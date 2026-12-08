// Quantas linhas o título do hero (hero_title, vem do admin) ocupa na
// Fraunces a partir de 1024px. Serve para reservar só a altura necessária.
//
// Por quê: a Fraunces entra sem preload (banda para o LCP), e a fonte de
// fallback é mais estreita. No desktop a troca mudava o título de 2 para 3
// linhas e empurrava o hero (CLS 0,019 em 1440). Reservar sempre 3 linhas
// deixava um buraco de até 150px com título curto. Aqui a reserva é a altura
// que o título vai ter na fonte final; o fallback, mais estreito, cabe nela.
//
// No desktop a coluna do título tem ~9,7em de largura nos dois tamanhos
// (lg: 48px numa coluna de 464px; xl: 60px numa de 584px), então a conta é
// feita em em, independente da largura da tela.

/** Largura útil da linha, em em (medida: 9,667 em 1024 e 9,733 em 1440). */
const LINE_EM = 9.667;
/** Folga: se a palavra quase cabe, conta a linha a mais (sobra > pulo). */
const SAFETY = 0.985;
const MAX_LINES = 4;

// Avanço de cada caractere da Fraunces 500 (opsz automático) em em, o maior
// entre 48px e 60px. Medido no navegador; letras fora da tabela usam o padrão.
const WIDTHS: Record<string, number> = {
  " ": 0.193, a: 0.527, b: 0.552, c: 0.485, d: 0.589, e: 0.506, f: 0.36,
  g: 0.527, h: 0.61, i: 0.277, j: 0.298, k: 0.589, l: 0.301, m: 0.923,
  n: 0.61, o: 0.568, p: 0.589, q: 0.589, r: 0.443, s: 0.443, t: 0.339,
  u: 0.589, v: 0.527, w: 0.798, x: 0.518, y: 0.568, z: 0.452,
  A: 0.693, B: 0.673, C: 0.673, D: 0.777, E: 0.618, F: 0.568, G: 0.735,
  H: 0.802, I: 0.368, J: 0.464, K: 0.756, L: 0.585, M: 0.868, N: 0.735,
  O: 0.777, P: 0.652, Q: 0.777, R: 0.693, S: 0.585, T: 0.668, U: 0.718,
  V: 0.693, W: 1.048, X: 0.714, Y: 0.673, Z: 0.61,
  "0": 0.652, "1": 0.443, "2": 0.589, "3": 0.527, "4": 0.589, "5": 0.568,
  "6": 0.589, "7": 0.506, "8": 0.568, "9": 0.589,
  ".": 0.218, ",": 0.235, ";": 0.235, ":": 0.218, "!": 0.298, "?": 0.485,
  "-": 0.36, "–": 0.502, "—": 0.785, "'": 0.152, '"': 0.318, "(": 0.318,
  ")": 0.318, "/": 0.443, "&": 0.923, "+": 0.527, "%": 0.702, "$": 0.568,
  "@": 0.86, "#": 0.631, "*": 0.61, "·": 0.218, "…": 0.818, "“": 0.402,
  "”": 0.423, "‘": 0.214, "’": 0.214,
};

function charWidth(char: string): number {
  const known = WIDTHS[char];
  if (known !== undefined) return known;
  // Acentuadas têm a largura da letra base (á = a, Ç = C).
  const base = char.normalize("NFD")[0];
  if (base && base !== char && WIDTHS[base] !== undefined) return WIDTHS[base];
  return char === char.toUpperCase() && char !== char.toLowerCase() ? 0.78 : 0.62;
}

function wordWidth(word: string): number {
  let width = 0;
  for (const char of word) width += charWidth(char);
  return width;
}

/** Linhas do título na Fraunces do desktop (1 a 4). */
export function heroTitleDesktopLines(title: string): number {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  const capacity = LINE_EM * SAFETY;
  const space = WIDTHS[" "];
  let lines = 1;
  let current = 0;
  for (const word of words) {
    const width = wordWidth(word);
    if (current === 0) {
      current = width;
    } else if (current + space + width <= capacity) {
      current += space + width;
    } else {
      lines += 1;
      current = width;
    }
    // Palavra maior que a linha quebra (overflow-wrap) em mais linhas.
    while (current > capacity) {
      lines += 1;
      current -= capacity;
    }
  }
  return Math.min(lines, MAX_LINES);
}
