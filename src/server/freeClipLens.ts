import { env, pipeline, RawImage } from '@huggingface/transformers';

env.allowLocalModels = false;

export interface ServerClipPrompt {
  prompt: string;
  label: string;
  query: string;
  fallbackQuery: string;
  category: string;
  material: string;
  fmvLow: number;
  fmvMedian: number;
  fmvHigh: number;
  str: number;
  brandHint?: string;
}

export const SERVER_CLIP_PROMPTS: ServerClipPrompt[] = [
  // T-Shirts, Hoodies & Streetwear
  { prompt: 'a Nike swoosh logo t-shirt or Nike graphic tee', label: 'Nike Graphic T-Shirt', query: 'Nike swoosh graphic t-shirt', fallbackQuery: 'Nike t-shirt', category: 'Apparel', material: '100% Cotton Jersey', fmvLow: 15, fmvMedian: 26, fmvHigh: 52, str: 58, brandHint: 'Nike' },
  { prompt: 'a Nike pullover hoodie or Nike crewneck sweatshirt', label: 'Nike Hoodie / Sweatshirt', query: 'Nike swoosh hoodie sweatshirt', fallbackQuery: 'Nike sweatshirt', category: 'Apparel', material: 'Heavyweight Cotton Fleece', fmvLow: 24, fmvMedian: 42, fmvHigh: 85, str: 62, brandHint: 'Nike' },
  { prompt: 'an Adidas three-stripe t-shirt hoodie or track jacket', label: 'Adidas Graphic / Track Apparel', query: 'vintage Adidas trefoil shirt jacket', fallbackQuery: 'Adidas vintage shirt', category: 'Apparel', material: 'Cotton / Tricot Polyester', fmvLow: 16, fmvMedian: 32, fmvHigh: 68, str: 55, brandHint: 'Adidas' },
  { prompt: 'a vintage rock band graphic t-shirt or 90s tour tee', label: 'Vintage Graphic Band Tee', query: 'vintage 90s graphic band t-shirt', fallbackQuery: 'vintage graphic tee', category: 'Apparel', material: 'Heavyweight Cotton Jersey', fmvLow: 24, fmvMedian: 48, fmvHigh: 120, str: 56 },
  { prompt: 'a vintage Harley-Davidson motorcycle graphic t-shirt or sweatshirt', label: 'Harley-Davidson Graphic Tee', query: 'vintage Harley Davidson graphic t-shirt', fallbackQuery: 'Harley Davidson shirt', category: 'Apparel', material: 'Heavyweight Cotton Jersey', fmvLow: 26, fmvMedian: 54, fmvHigh: 135, str: 65, brandHint: 'Harley-Davidson' },
  { prompt: 'a Champion Reverse Weave crewneck sweatshirt or heavyweight pullover hoodie', label: 'Heavyweight Sweatshirt / Hoodie', query: 'vintage Champion Reverse Weave sweatshirt', fallbackQuery: 'vintage heavyweight hoodie', category: 'Apparel', material: 'Heavyweight Cotton Fleece', fmvLow: 28, fmvMedian: 52, fmvHigh: 105, str: 62 },
  { prompt: 'a Stussy Supreme or streetwear graphic t-shirt or hoodie', label: 'Streetwear Graphic Tee / Hoodie', query: 'Stussy graphic t-shirt hoodie', fallbackQuery: 'streetwear graphic tee', category: 'Apparel', material: 'Heavyweight Cotton Jersey', fmvLow: 38, fmvMedian: 72, fmvHigh: 155, str: 67 },
  { prompt: 'a plain solid modern cotton t-shirt or casual shirt without major graphics', label: 'Basic Casual T-Shirt', query: 'casual cotton t-shirt', fallbackQuery: 'cotton t-shirt', category: 'Apparel', material: 'Cotton / Blend Jersey', fmvLow: 10, fmvMedian: 16, fmvHigh: 28, str: 28 },

  // Outerwear & Workwear
  { prompt: 'a Carhartt brown or black duck canvas workwear Detroit jacket with corduroy collar', label: 'Carhartt Workwear Jacket', query: 'Carhartt Detroit workwear jacket', fallbackQuery: 'Carhartt jacket', category: 'Outerwear', material: '12oz Duck Cotton Canvas', fmvLow: 85, fmvMedian: 145, fmvHigh: 235, str: 76, brandHint: 'Carhartt' },
  { prompt: 'a Patagonia fleece pullover or Synchilla Snap-T jacket', label: 'Patagonia Fleece Pullover', query: 'Patagonia Synchilla fleece pullover', fallbackQuery: 'Patagonia fleece', category: 'Outerwear', material: 'Recycled Synchilla Fleece', fmvLow: 45, fmvMedian: 76, fmvHigh: 130, str: 72, brandHint: 'Patagonia' },
  { prompt: 'a technical waterproof Gore-Tex hiking hardshell rain jacket', label: 'Gore-Tex Outdoor Shell', query: 'Gore-Tex waterproof outdoor jacket', fallbackQuery: 'outdoor shell jacket', category: 'Techwear', material: 'Waterproof Technical Nylon', fmvLow: 70, fmvMedian: 135, fmvHigh: 260, str: 64 },
  { prompt: 'a puffy quilted down winter puffer jacket like The North Face Nuptse', label: 'Down Puffer Jacket', query: 'North Face down puffer jacket', fallbackQuery: 'down puffer jacket', category: 'Outerwear', material: 'Ripstop Nylon / Goose Down', fmvLow: 48, fmvMedian: 92, fmvHigh: 185, str: 66 },
  { prompt: 'a black or brown leather motorcycle biker jacket with metal zippers', label: 'Leather Motorcycle Jacket', query: 'vintage leather motorcycle jacket', fallbackQuery: 'leather motorcycle jacket', category: 'Outerwear', material: 'Full-Grain Cowhide Leather', fmvLow: 75, fmvMedian: 145, fmvHigh: 280, str: 65 },
  { prompt: 'a classic blue denim trucker jean jacket', label: 'Vintage Denim Trucker Jacket', query: "vintage Levi's denim trucker jacket", fallbackQuery: 'denim trucker jacket', category: 'Outerwear', material: '100% Cotton Denim', fmvLow: 38, fmvMedian: 68, fmvHigh: 135, str: 63 },
  { prompt: 'a waxed cotton field jacket or canvas barn chore coat', label: 'Waxed Field / Barn Coat', query: 'vintage canvas barn chore coat', fallbackQuery: 'barn coat jacket', category: 'Outerwear', material: 'Waxed Cotton / Canvas', fmvLow: 58, fmvMedian: 115, fmvHigh: 225, str: 66 },
  { prompt: 'a college varsity letterman bomber jacket with striped cuffs', label: 'Vintage Varsity Jacket', query: 'vintage wool leather varsity jacket', fallbackQuery: 'vintage varsity jacket', category: 'Outerwear', material: 'Melton Wool & Leather Sleeves', fmvLow: 55, fmvMedian: 110, fmvHigh: 220, str: 61 },
  { prompt: 'a 90s colorblock nylon windbreaker track jacket', label: '90s Nylon Windbreaker', query: 'vintage 90s nylon windbreaker jacket', fallbackQuery: 'vintage windbreaker', category: 'Outerwear', material: 'Crinkle Nylon Shell', fmvLow: 26, fmvMedian: 48, fmvHigh: 95, str: 58 },
  { prompt: 'a beige trench coat or long tailored wool overcoat', label: 'Classic Trench / Wool Overcoat', query: 'vintage trench coat wool overcoat', fallbackQuery: 'wool trench coat', category: 'Outerwear', material: 'Cotton Gabardine / Wool', fmvLow: 55, fmvMedian: 110, fmvHigh: 230, str: 55 },
  { prompt: 'a quilted puffer vest or fleece outdoor vest', label: 'Outdoor Puffer / Fleece Vest', query: 'Patagonia North Face outdoor vest', fallbackQuery: 'fleece puffer vest', category: 'Outerwear', material: 'Nylon Ripstop / Fleece', fmvLow: 32, fmvMedian: 58, fmvHigh: 105, str: 63 },

  // Pants, Shirts, Sweaters & Dresses
  { prompt: 'vintage blue denim jeans or Levi 501 pants', label: 'Vintage Denim Jeans', query: "vintage Levi's 501 denim jeans", fallbackQuery: 'vintage denim jeans', category: 'Apparel', material: '100% Cotton Denim', fmvLow: 28, fmvMedian: 54, fmvHigh: 115, str: 61 },
  { prompt: 'heavy canvas carpenter pants or Carhartt double knee work pants', label: 'Double-Knee Work Pants', query: 'Carhartt double knee carpenter pants', fallbackQuery: 'carpenter work pants', category: 'Apparel', material: 'Heavyweight Cotton Duck Canvas', fmvLow: 35, fmvMedian: 62, fmvHigh: 115, str: 68 },
  { prompt: 'corduroy trousers or vintage cargo utility pants', label: 'Corduroy / Cargo Pants', query: 'vintage corduroy cargo pants', fallbackQuery: 'corduroy pants', category: 'Apparel', material: 'Cotton Corduroy / Twill', fmvLow: 26, fmvMedian: 46, fmvHigh: 88, str: 57 },
  { prompt: 'a plaid wool flannel button-up shirt like Pendleton', label: 'Plaid Wool Flannel Shirt', query: 'vintage Pendleton wool flannel shirt', fallbackQuery: 'plaid wool flannel shirt', category: 'Apparel', material: 'Virgin Wool / Heavy Flannel', fmvLow: 32, fmvMedian: 58, fmvHigh: 115, str: 61 },
  { prompt: 'a chunky knit wool cardigan or cashmere pullover sweater', label: 'Wool / Cashmere Sweater', query: 'vintage wool cashmere knit sweater', fallbackQuery: 'vintage wool sweater', category: 'Apparel', material: '100% Wool / Cashmere Knit', fmvLow: 30, fmvMedian: 58, fmvHigh: 120, str: 57 },
  { prompt: 'a vintage basketball football or baseball sports jersey', label: 'Throwback Sports Jersey', query: 'vintage throwback sports jersey', fallbackQuery: 'vintage sports jersey', category: 'Apparel', material: 'Athletic Mesh / Tackle Twill', fmvLow: 35, fmvMedian: 68, fmvHigh: 145, str: 64 },
  { prompt: 'a collared polo shirt or striped rugby shirt', label: 'Vintage Polo / Rugby Shirt', query: 'vintage Polo Ralph Lauren rugby shirt', fallbackQuery: 'vintage polo shirt', category: 'Apparel', material: 'Heavy Cotton Pique / Jersey', fmvLow: 22, fmvMedian: 42, fmvHigh: 85, str: 49 },
  { prompt: 'a patterned Hawaiian aloha silk or rayon camp collar shirt', label: 'Vintage Silk / Hawaiian Shirt', query: 'vintage silk Hawaiian camp shirt', fallbackQuery: 'vintage Hawaiian shirt', category: 'Apparel', material: '100% Silk / Rayon', fmvLow: 24, fmvMedian: 44, fmvHigh: 90, str: 54 },
  { prompt: 'a vintage floral slip dress or tailored midi dress', label: 'Vintage Dress', query: 'vintage silk floral midi dress', fallbackQuery: 'vintage dress', category: 'Apparel', material: 'Silk / Cotton / Rayon', fmvLow: 25, fmvMedian: 48, fmvHigh: 105, str: 51 },
  { prompt: 'athletic yoga leggings or Lululemon zip activewear jacket', label: 'Technical Activewear', query: 'Lululemon athletic jacket leggings', fallbackQuery: 'Lululemon activewear', category: 'Apparel', material: 'Technical Stretch Nylon', fmvLow: 28, fmvMedian: 48, fmvHigh: 85, str: 64 },

  // Footwear
  { prompt: 'Nike Air Jordan high-top basketball sneakers or Nike Dunk low sneakers', label: 'Nike / Jordan Retro Sneakers', query: 'Nike Air Jordan Dunk sneakers', fallbackQuery: 'Nike sneakers', category: 'Footwear', material: 'Leather Upper & Rubber Cupsole', fmvLow: 52, fmvMedian: 98, fmvHigh: 210, str: 69, brandHint: 'Nike' },
  { prompt: 'chunky grey suede running shoes like New Balance 990 or Asics', label: 'Suede Retro Running Sneakers', query: 'New Balance 990 suede sneakers', fallbackQuery: 'New Balance sneakers', category: 'Footwear', material: 'Pigskin Suede & Mesh', fmvLow: 48, fmvMedian: 85, fmvHigh: 165, str: 68 },
  { prompt: 'low-top retro indoor sneakers like Adidas Samba or Gazelle', label: 'Retro Low-Top Sneakers', query: 'Adidas Samba Gazelle sneakers', fallbackQuery: 'Adidas sneakers', category: 'Footwear', material: 'Leather / Suede & Gum Sole', fmvLow: 38, fmvMedian: 68, fmvHigh: 120, str: 66 },
  { prompt: 'trail running outdoor shoes like Salomon or Hoka', label: 'Technical Trail Shoes', query: 'Salomon Hoka trail running shoes', fallbackQuery: 'trail running shoes', category: 'Footwear', material: 'Ripstop Mesh & Lugged Outsole', fmvLow: 48, fmvMedian: 82, fmvHigh: 145, str: 67 },
  { prompt: 'black leather lace-up combat boots with yellow stitching like Dr. Martens', label: 'Dr. Martens / Combat Boots', query: 'Dr. Martens leather combat boots', fallbackQuery: 'Dr. Martens boots', category: 'Footwear', material: 'Smooth Full-Grain Leather', fmvLow: 52, fmvMedian: 88, fmvHigh: 165, str: 70, brandHint: 'Dr. Martens' },
  { prompt: 'brown leather work boots like Red Wing Heritage or Timberland', label: 'Heritage Leather Work Boots', query: 'Red Wing leather work boots', fallbackQuery: 'leather work boots', category: 'Footwear', material: 'Oil-Tanned Leather & Goodyear Welt', fmvLow: 65, fmvMedian: 125, fmvHigh: 245, str: 69 },
  { prompt: 'western stitched leather cowboy boots', label: 'Leather Cowboy Boots', query: 'vintage leather cowboy boots', fallbackQuery: 'leather cowboy boots', category: 'Footwear', material: 'Stitched Cowhide Leather', fmvLow: 52, fmvMedian: 95, fmvHigh: 185, str: 65 },
  { prompt: 'suede slip-on clog sandals with cork footbed like Birkenstock Boston', label: 'Birkenstock Suede Clogs', query: 'Birkenstock Boston suede clogs', fallbackQuery: 'Birkenstock clogs', category: 'Footwear', material: 'Suede Upper & Cork Footbed', fmvLow: 52, fmvMedian: 84, fmvHigh: 130, str: 75, brandHint: 'Birkenstock' },
  { prompt: 'leather penny loafers or oxford dress shoes', label: 'Leather Loafers / Oxfords', query: 'vintage leather penny loafers', fallbackQuery: 'leather loafers', category: 'Footwear', material: 'Calfskin Leather', fmvLow: 38, fmvMedian: 72, fmvHigh: 160, str: 56 },

  // Bags & Accessories
  { prompt: 'a vintage leather shoulder handbag or Coach brass turnlock purse', label: 'Vintage Leather Handbag', query: 'vintage Coach leather shoulder bag', fallbackQuery: 'vintage leather handbag', category: 'Accessories', material: 'Glovetanned Full-Grain Leather', fmvLow: 55, fmvMedian: 110, fmvHigh: 240, str: 67 },
  { prompt: 'a luxury monogram designer tote bag or crossbody bag', label: 'Designer Tote / Crossbody', query: 'designer leather crossbody tote bag', fallbackQuery: 'designer handbag', category: 'Accessories', material: 'Coated Canvas / Leather Trim', fmvLow: 65, fmvMedian: 145, fmvHigh: 360, str: 61 },
  { prompt: 'a heavy canvas tote bag like L.L.Bean Boat and Tote', label: 'Heavy Canvas Tote Bag', query: 'vintage LL Bean Boat and Tote bag', fallbackQuery: 'canvas tote bag', category: 'Accessories', material: '24oz Heavy Cotton Canvas', fmvLow: 28, fmvMedian: 52, fmvHigh: 110, str: 66 },
  { prompt: 'an outdoor hiking backpack with straps or vintage canvas rucksack', label: 'Outdoor / Canvas Backpack', query: 'Patagonia North Face backpack', fallbackQuery: 'outdoor hiking backpack', category: 'Accessories', material: 'Cordura Nylon / Canvas', fmvLow: 32, fmvMedian: 62, fmvHigh: 125, str: 60 },
  { prompt: 'a vintage embroidered baseball cap snapback or trucker hat', label: 'Vintage Snapback / Cap', query: 'vintage 90s snapback baseball hat', fallbackQuery: 'vintage snapback hat', category: 'Accessories', material: 'Cotton Twill / Wool', fmvLow: 18, fmvMedian: 36, fmvHigh: 78, str: 57 },
  { prompt: 'vintage sunglasses or designer frames like Oakley or Ray-Ban', label: 'Vintage Designer Sunglasses', query: 'vintage Ray-Ban Oakley sunglasses', fallbackQuery: 'vintage sunglasses', category: 'Accessories', material: 'Acetate / Metal Frame', fmvLow: 32, fmvMedian: 68, fmvHigh: 155, str: 60 },
  { prompt: 'an analog mechanical wristwatch or vintage Seiko or Casio digital watch', label: 'Vintage Wristwatch', query: 'vintage Seiko mechanical wristwatch', fallbackQuery: 'vintage wristwatch', category: 'Accessories', material: 'Stainless Steel & Mineral Crystal', fmvLow: 48, fmvMedian: 115, fmvHigh: 265, str: 67 },
  { prompt: 'a leather western belt with brass buckle or designer belt', label: 'Vintage Leather Belt', query: 'vintage full grain leather belt', fallbackQuery: 'vintage leather belt', category: 'Accessories', material: 'Full-Grain Leather & Brass', fmvLow: 22, fmvMedian: 42, fmvHigh: 95, str: 54 },

  // Cameras, Games & Vintage Electronics
  { prompt: 'a vintage 35mm SLR film camera with lens like Canon AE-1 or Nikon', label: 'Vintage 35mm Film Camera', query: 'vintage Canon Nikon 35mm film camera', fallbackQuery: '35mm film camera', category: 'Audio', material: 'Metal Body & Optical Glass', fmvLow: 65, fmvMedian: 145, fmvHigh: 295, str: 74 },
  { prompt: 'a compact silver Y2K digital point and shoot camera like Sony Cyber-shot or Canon PowerShot', label: 'Y2K Compact Digicam', query: 'Sony Cyber-shot Canon PowerShot digital camera', fallbackQuery: 'vintage digital camera', category: 'Audio', material: 'Brushed Aluminum / CCD Sensor', fmvLow: 48, fmvMedian: 95, fmvHigh: 195, str: 78 },
  { prompt: 'a retro handheld gaming console like Nintendo Game Boy or Nintendo DS', label: 'Retro Handheld Console', query: 'Nintendo Game Boy DS handheld console', fallbackQuery: 'Nintendo Game Boy', category: 'Games', material: 'OEM ABS Housing & LCD', fmvLow: 45, fmvMedian: 85, fmvHigh: 165, str: 79, brandHint: 'Nintendo' },
  { prompt: 'a retro video game console controller or cartridge like N64 SNES or PlayStation', label: 'Retro Video Game Hardware', query: 'vintage Nintendo N64 game controller', fallbackQuery: 'retro Nintendo controller', category: 'Games', material: 'OEM ABS Housing & PCB', fmvLow: 28, fmvMedian: 54, fmvHigh: 125, str: 74, brandHint: 'Nintendo' },
  { prompt: 'a vintage Sony Walkman cassette player Apple iPod or retro headphones', label: 'Vintage Portable Audio', query: 'vintage Sony Walkman cassette player', fallbackQuery: 'vintage Walkman audio', category: 'Audio', material: 'Anodized Aluminum / Electronics', fmvLow: 45, fmvMedian: 115, fmvHigh: 250, str: 70 },
  { prompt: 'a vintage stereo receiver turntable record player or vinyl LP album', label: 'Vintage Audio / Vinyl Gear', query: 'vintage stereo turntable vinyl record', fallbackQuery: 'vintage vinyl record', category: 'Audio', material: 'Brushed Aluminum / Vinyl', fmvLow: 28, fmvMedian: 68, fmvHigh: 185, str: 63 },

  // Hard Goods, Cookware & Collectibles
  { prompt: 'a vintage patterned Pyrex glass mixing bowl or CorningWare casserole dish', label: 'Vintage Pyrex / CorningWare', query: 'vintage Pyrex mixing bowl', fallbackQuery: 'vintage Pyrex', category: 'Collectibles', material: 'Opal Milk Glass / Pyroceram', fmvLow: 32, fmvMedian: 68, fmvHigh: 155, str: 67, brandHint: 'Pyrex' },
  { prompt: 'an enameled cast iron Dutch oven pot like Le Creuset or Staub', label: 'Enameled Cast Iron Cookware', query: 'Le Creuset enameled cast iron Dutch oven', fallbackQuery: 'Le Creuset cast iron', category: 'Collectibles', material: 'Enameled Cast Iron', fmvLow: 85, fmvMedian: 165, fmvHigh: 295, str: 73, brandHint: 'Le Creuset' },
  { prompt: 'a collectible ceramic coffee mug stoneware pitcher or vintage glassware', label: 'Vintage Ceramic / Glassware', query: 'vintage stoneware ceramic mug', fallbackQuery: 'vintage ceramic mug', category: 'Collectibles', material: 'Glazed Stoneware / Glass', fmvLow: 16, fmvMedian: 28, fmvHigh: 58, str: 41 },
  { prompt: 'an electric guitar acoustic guitar amplifier or musical instrument', label: 'Musical Instrument / Gear', query: 'vintage electric acoustic guitar', fallbackQuery: 'vintage guitar', category: 'Audio', material: 'Tonewood & Metal Hardware', fmvLow: 95, fmvMedian: 215, fmvHigh: 460, str: 65 },
  { prompt: 'a collectible vintage action figure LEGO set trading cards or retro plush toy', label: 'Vintage Toy / Collectible', query: 'vintage collectible action figure toy', fallbackQuery: 'vintage collectible toy', category: 'Collectibles', material: 'Molded ABS / Vinyl / Plush', fmvLow: 22, fmvMedian: 48, fmvHigh: 120, str: 56 },
];

const BRAND_LOGO_LIST = [
  'Nike',
  'Adidas',
  'Carhartt',
  'Patagonia',
  'The North Face',
  "Arc'teryx",
  'Champion',
  "Levi's",
  'Polo Ralph Lauren',
  'Lululemon',
  'Stussy',
  'Supreme',
  'Harley-Davidson',
  'Pendleton',
  'Filson',
  'Barbour',
  'L.L.Bean',
  'Burberry',
  'Coach',
  'Dooney & Bourke',
  'Dr. Martens',
  'Birkenstock',
  'New Balance',
  'Red Wing',
  'Nintendo',
  'Sony',
  'Canon',
  'Pyrex',
  'Le Creuset',
  'unbranded',
];

const GARMENT_COLOR_PROMPTS: Array<{ color: string; prompt: string }> = [
  { color: 'Black', prompt: 'a solid black colored item' },
  { color: 'Charcoal', prompt: 'a dark grey charcoal colored item' },
  { color: 'Grey', prompt: 'a heather light grey colored item' },
  { color: 'White', prompt: 'a white or cream colored item' },
  { color: 'Navy', prompt: 'a dark navy blue colored item' },
  { color: 'Blue', prompt: 'a medium blue or denim blue colored item' },
  { color: 'Red', prompt: 'a bright red colored item' },
  { color: 'Burgundy', prompt: 'a dark burgundy maroon colored item' },
  { color: 'Orange', prompt: 'an orange colored item' },
  { color: 'Yellow', prompt: 'a yellow or gold colored item' },
  { color: 'Green', prompt: 'a forest green or olive green colored item' },
  { color: 'Brown', prompt: 'a brown or dark tan leather colored item' },
  { color: 'Tan', prompt: 'a beige khaki or camel tan colored item' },
  { color: 'Pink', prompt: 'a pink colored item' },
  { color: 'Purple', prompt: 'a purple colored item' },
];

type ClipFn = (image: unknown, labels: string[]) => Promise<Array<{ label: string; score: number }>>;

let serverClipPromise: Promise<ClipFn> | null = null;

function getServerClip(): Promise<ClipFn> {
  if (!serverClipPromise) {
    serverClipPromise = pipeline(
      'zero-shot-image-classification',
      'Xenova/clip-vit-base-patch32',
      { dtype: 'q8' }
    ).then((pipe) => pipe as unknown as ClipFn);
  }
  return serverClipPromise;
}

// Quietly pre-warm server CLIP in background so the first phone snap is instant
export function prewarmServerClip(): void {
  setTimeout(() => {
    getServerClip().catch(() => {
      serverClipPromise = null;
    });
  }, 1500);
}

export interface ServerLensOutput {
  topMatches: Array<{
    label: string;
    query: string;
    fallbackQuery: string;
    category: string;
    material: string;
    confidence: number;
    fmvLow: number;
    fmvMedian: number;
    fmvHigh: number;
    str: number;
    brandHint?: string;
  }>;
  detectedBrand?: string;
  brandConfidence?: number;
  detectedColor?: string;
  colorConfidence?: number;
}

export async function analyzePhotoWithServerClip(dataUrl: string): Promise<ServerLensOutput> {
  const clip = await getServerClip();

  // Decode base64 data URL directly into RawImage via Blob
  const match = dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Invalid image data URL');
  }
  const mime = match[1];
  const buf = Buffer.from(match[2], 'base64');
  const blob = new Blob([buf], { type: mime });
  const rawImg = await RawImage.fromBlob(blob);

  // Pass 1: 57-class thrift item classification
  const itemPrompts = SERVER_CLIP_PROMPTS.map((p) => p.prompt);
  const itemOut = await clip(rawImg, itemPrompts);

  const topMatches = itemOut
    .slice(0, 4)
    .map((hit) => {
      const def = SERVER_CLIP_PROMPTS.find((p) => p.prompt === hit.label);
      if (!def) return null;
      return {
        label: def.label,
        query: def.query,
        fallbackQuery: def.fallbackQuery,
        category: def.category,
        material: def.material,
        confidence: Math.round(hit.score * 100),
        fmvLow: def.fmvLow,
        fmvMedian: def.fmvMedian,
        fmvHigh: def.fmvHigh,
        str: def.str,
        brandHint: def.brandHint,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  // Pass 2: Dedicated visual brand/logo classifier (beats unbranded null-class!)
  const brandPrompts = BRAND_LOGO_LIST.map((b) =>
    b === 'unbranded'
      ? 'a plain unbranded generic thrift item with no recognizable brand logo'
      : `a secondhand item featuring the ${b} brand logo or signature style`
  );
  const brandOut = await clip(rawImg, brandPrompts);
  const bestBrandHit = brandOut[0];
  let detectedBrand: string | undefined;
  let brandConfidence = 0;
  if (bestBrandHit) {
    const idx = brandPrompts.indexOf(bestBrandHit.label);
    const bName = idx >= 0 ? BRAND_LOGO_LIST[idx] : undefined;
    if (bName && bName !== 'unbranded' && bestBrandHit.score >= 0.28) {
      detectedBrand = bName;
      brandConfidence = Math.round(bestBrandHit.score * 100);
    }
  }

  // Pass 3: True main-body garment/object color via CLIP (ignores bright accent logos!)
  const colorPrompts = GARMENT_COLOR_PROMPTS.map((c) => c.prompt);
  const colorOut = await clip(rawImg, colorPrompts);
  const bestColorHit = colorOut[0];
  let detectedColor: string | undefined;
  let colorConfidence = 0;
  if (bestColorHit && bestColorHit.score >= 0.16) {
    const matchedColor = GARMENT_COLOR_PROMPTS.find((c) => c.prompt === bestColorHit.label);
    if (matchedColor) {
      detectedColor = matchedColor.color;
      colorConfidence = Math.round(bestColorHit.score * 100);
    }
  }

  return {
    topMatches,
    detectedBrand,
    brandConfidence,
    detectedColor,
    colorConfidence,
  };
}
