import sharp from 'sharp';

const PRODUCT_PALETTES = [
  ['#0F2A4F', '#1E3A8A', '#F59E0B'], // Kain Tenun Baduy
  ['#78350F', '#B45309', '#FCD34D'], // Gula Aren Semut
  ['#1C1917', '#44403C', '#D97706'], // Kopi Robusta Hariang
  ['#713F12', '#CA8A04', '#FEF08A'], // Sale Pisang Siuh
  ['#451A03', '#92400E', '#FBBF24'], // Sirup Nira Aren
  ['#365314', '#4D7C0F', '#BEF264'], // Tas Koja Baduy
  ['#7C2D12', '#C2410C', '#FDBA74'], // Gula Aren Cetak Koin
  ['#1E1B4B', '#312E81', '#C7D2FE'], // Selendang Tenun Poleng
];

export function pickPaletteForProduct(product) {
  const key = String(product?.nama || product?.subKomoditas || '').toLowerCase();
  if (key.includes('tenun') && key.includes('selendang')) return PRODUCT_PALETTES[7];
  if (key.includes('tenun')) return PRODUCT_PALETTES[0];
  if (key.includes('koja')) return PRODUCT_PALETTES[5];
  if (key.includes('kopi')) return PRODUCT_PALETTES[2];
  if (key.includes('sale') || key.includes('pisang')) return PRODUCT_PALETTES[3];
  if (key.includes('sirup') || key.includes('nira')) return PRODUCT_PALETTES[4];
  if (key.includes('koin') || key.includes('cetak')) return PRODUCT_PALETTES[6];
  if (key.includes('aren') || key.includes('gula')) return PRODUCT_PALETTES[1];
  const hash = String(product?._id || key)
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return PRODUCT_PALETTES[hash % PRODUCT_PALETTES.length];
}

export function buildProductPlaceholderSvg(palette) {
  const [bg1, bg2, accent] = palette || PRODUCT_PALETTES[0];
  return `<svg width="800" height="600" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="800" height="600" fill="url(#g)"/>
    <circle cx="650" cy="120" r="180" fill="${accent}" fill-opacity="0.16"/>
    <circle cx="140" cy="490" r="210" fill="${accent}" fill-opacity="0.12"/>
    <rect x="240" y="130" width="320" height="340" rx="28" fill="#ffffff" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.45" stroke-width="3"/>
    <rect x="285" y="185" width="230" height="150" rx="16" fill="${accent}" fill-opacity="0.85"/>
    <rect x="285" y="365" width="230" height="22" rx="8" fill="#ffffff" fill-opacity="0.75"/>
    <rect x="320" y="402" width="160" height="14" rx="6" fill="#ffffff" fill-opacity="0.45"/>
  </svg>`;
}

export async function renderProductPlaceholderWebp(product, isThumb = false) {
  const svg = buildProductPlaceholderSvg(pickPaletteForProduct(product));
  return sharp(Buffer.from(svg))
    .resize({ width: isThumb ? 400 : 800 })
    .webp({ quality: isThumb ? 75 : 82 })
    .toBuffer();
}

export async function renderProductPlaceholderPng(product) {
  const svg = buildProductPlaceholderSvg(pickPaletteForProduct(product));
  return sharp(Buffer.from(svg))
    .resize(220, 220, { fit: 'cover' })
    .png()
    .toBuffer();
}
