import {
  PLATFORM_FEES,
  PhotoSlots,
  PlatformName,
  ScanResult,
  SoldComp,
  VERIFICATION_DISCLAIMER,
  VerdictType,
  WebSource,
} from '../types';
import { buildMarketplaceDeepLinks } from '../data/samplePresets';

interface BrandProfile {
  brand: string;
  rns: string[];
  aliases: string[];
  category: string;
  defaultMaterial: string;
  fmvLow: number;
  fmvMedian: number;
  fmvHigh: number;
  str: number;
  soldCount: number;
  activeCount: number;
  redFlags: string[];
}

interface ClipThriftPrompt {
  prompt: string;
  label: string;
  query: string;
  category: string;
  material: string;
  fmvLow: number;
  fmvMedian: number;
  fmvHigh: number;
  str: number;
  brandHint?: string;
}

// Curated Zero-Shot CLIP prompts tailored specifically for thrifting & secondhand resale
const CLIP_THRIFT_PROMPTS: ClipThriftPrompt[] = [
  { prompt: 'a Carhartt canvas workwear Detroit jacket', label: 'Carhartt Workwear Jacket', query: 'Carhartt canvas workwear jacket', category: 'Outerwear', material: 'Heavyweight Duck Canvas', fmvLow: 85, fmvMedian: 145, fmvHigh: 225, str: 76, brandHint: 'Carhartt' },
  { prompt: 'a Patagonia fleece pullover or Synchilla jacket', label: 'Fleece Pullover Jacket', query: 'Patagonia fleece pullover jacket', category: 'Outerwear', material: 'Synchilla Fleece', fmvLow: 42, fmvMedian: 74, fmvHigh: 125, str: 70 },
  { prompt: 'a technical Gore-Tex waterproof outdoor hardshell jacket', label: 'Technical Outdoor Shell', query: 'Gore-Tex outdoor hardshell jacket', category: 'Techwear', material: 'Waterproof Technical Nylon', fmvLow: 75, fmvMedian: 140, fmvHigh: 260, str: 64 },
  { prompt: 'a vintage leather motorcycle biker jacket', label: 'Leather Motorcycle Jacket', query: 'vintage leather motorcycle jacket', category: 'Outerwear', material: 'Full-Grain Leather', fmvLow: 75, fmvMedian: 145, fmvHigh: 280, str: 65 },
  { prompt: 'a blue denim trucker jean jacket', label: 'Vintage Denim Jacket', query: 'vintage denim trucker jacket', category: 'Outerwear', material: '100% Cotton Denim', fmvLow: 38, fmvMedian: 68, fmvHigh: 130, str: 63 },
  { prompt: 'a down puffer winter jacket', label: 'Down Puffer Jacket', query: 'vintage down puffer jacket', category: 'Outerwear', material: 'Ripstop Nylon / Down Fill', fmvLow: 48, fmvMedian: 88, fmvHigh: 165, str: 64 },
  { prompt: 'a beige trench coat or wool overcoat', label: 'Classic Trench / Overcoat', query: 'vintage trench coat wool overcoat', category: 'Outerwear', material: 'Cotton Gabardine / Wool', fmvLow: 55, fmvMedian: 110, fmvHigh: 220, str: 56 },
  { prompt: 'vintage blue denim jeans', label: 'Vintage Denim Jeans', query: 'vintage cotton denim jeans', category: 'Apparel', material: '100% Cotton Denim', fmvLow: 28, fmvMedian: 52, fmvHigh: 110, str: 61 },
  { prompt: 'a vintage graphic band t-shirt', label: 'Vintage Graphic T-Shirt', query: 'vintage graphic band tee', category: 'Apparel', material: 'Heavyweight Cotton Jersey', fmvLow: 22, fmvMedian: 42, fmvHigh: 95, str: 52 },
  { prompt: 'a heavyweight pullover hoodie or crewneck sweatshirt', label: 'Heavyweight Hoodie / Crewneck', query: 'vintage heavyweight sweatshirt hoodie', category: 'Apparel', material: 'Heavyweight Cotton Fleece', fmvLow: 26, fmvMedian: 48, fmvHigh: 92, str: 60 },
  { prompt: 'a plaid wool flannel button-up shirt', label: 'Plaid Wool Flannel Shirt', query: 'vintage plaid wool flannel shirt', category: 'Apparel', material: 'Virgin Wool / Heavy Flannel', fmvLow: 30, fmvMedian: 56, fmvHigh: 110, str: 60 },
  { prompt: 'a knitted wool or cashmere sweater', label: 'Wool / Cashmere Knit Sweater', query: 'vintage wool cashmere sweater', category: 'Apparel', material: 'Wool / Cashmere Knit', fmvLow: 28, fmvMedian: 55, fmvHigh: 115, str: 55 },
  { prompt: 'a vintage sports jersey or Starter team jacket', label: 'Vintage Sports Jersey', query: 'vintage throwback sports jersey', category: 'Apparel', material: 'Athletic Mesh / Satin', fmvLow: 35, fmvMedian: 68, fmvHigh: 145, str: 64 },
  { prompt: 'Nike Air Jordan or athletic basketball sneakers', label: 'Athletic / Retro Sneakers', query: 'vintage Nike sneakers', category: 'Footwear', material: 'Leather / Synthetic Upper', fmvLow: 42, fmvMedian: 85, fmvHigh: 175, str: 66 },
  { prompt: 'leather combat boots or Dr. Martens lace-up boots', label: 'Leather Combat Boots', query: 'leather combat boots', category: 'Footwear', material: 'Full-Grain Leather', fmvLow: 48, fmvMedian: 86, fmvHigh: 165, str: 67 },
  { prompt: 'western cowboy leather boots', label: 'Leather Cowboy Boots', query: 'vintage leather cowboy boots', category: 'Footwear', material: 'Stitched Cowhide Leather', fmvLow: 52, fmvMedian: 95, fmvHigh: 185, str: 65 },
  { prompt: 'suede clog sandals or Birkenstock shoes', label: 'Suede Clog Sandals', query: 'Birkenstock suede clog sandals', category: 'Footwear', material: 'Suede & Cork Footbed', fmvLow: 45, fmvMedian: 78, fmvHigh: 120, str: 72 },
  { prompt: 'a vintage leather handbag or Coach shoulder purse', label: 'Vintage Leather Handbag', query: 'vintage leather shoulder bag purse', category: 'Accessories', material: 'Glovetanned Leather', fmvLow: 42, fmvMedian: 88, fmvHigh: 195, str: 62 },
  { prompt: 'a hiking backpack or vintage canvas rucksack', label: 'Outdoor / Canvas Backpack', query: 'vintage outdoor hiking backpack', category: 'Accessories', material: 'Cordura Nylon / Canvas', fmvLow: 32, fmvMedian: 62, fmvHigh: 125, str: 60 },
  { prompt: 'a vintage embroidered baseball cap or snapback hat', label: 'Vintage Snapback / Cap', query: 'vintage 90s snapback hat cap', category: 'Accessories', material: 'Cotton Twill / Wool', fmvLow: 18, fmvMedian: 34, fmvHigh: 72, str: 56 },
  { prompt: 'vintage sunglasses or designer eyeglasses', label: 'Vintage Sunglasses', query: 'vintage designer sunglasses', category: 'Accessories', material: 'Acetate / Metal Frame', fmvLow: 28, fmvMedian: 64, fmvHigh: 145, str: 58 },
  { prompt: 'a mechanical wristwatch or vintage Seiko watch', label: 'Vintage Wristwatch', query: 'vintage analog wristwatch', category: 'Accessories', material: 'Stainless Steel / Leather Strap', fmvLow: 45, fmvMedian: 110, fmvHigh: 260, str: 66 },
  { prompt: 'a vintage 35mm film camera or digital point and shoot camera', label: 'Vintage 35mm / Digicam', query: 'vintage 35mm film camera', category: 'Audio', material: 'Metal Body & Optical Glass', fmvLow: 48, fmvMedian: 115, fmvHigh: 255, str: 72 },
  { prompt: 'a retro video game controller or Nintendo console', label: 'Retro Video Game Hardware', query: 'vintage Nintendo game controller', category: 'Games', material: 'OEM ABS Housing & PCB', fmvLow: 28, fmvMedian: 52, fmvHigh: 120, str: 74 },
  { prompt: 'a vintage Sony Walkman cassette player or headphones', label: 'Vintage Portable Audio', query: 'vintage cassette walkman headphones', category: 'Audio', material: 'Anodized Aluminum / Electronics', fmvLow: 45, fmvMedian: 115, fmvHigh: 245, str: 68 },
  { prompt: 'a vinyl record LP album or stereo turntable', label: 'Vinyl Record / Audio Gear', query: 'vintage vinyl record stereo', category: 'Audio', material: 'Vinyl / Brushed Aluminum', fmvLow: 22, fmvMedian: 55, fmvHigh: 140, str: 62 },
  { prompt: 'a vintage Pyrex glass mixing bowl or enameled cast iron dutch oven', label: 'Vintage Pyrex / Cast Iron', query: 'vintage Pyrex Le Creuset cookware', category: 'Collectibles', material: 'Milk Glass / Enameled Cast Iron', fmvLow: 35, fmvMedian: 82, fmvHigh: 185, str: 65 },
  { prompt: 'a ceramic coffee mug or collectible stoneware', label: 'Collectible Ceramic Mug', query: 'vintage ceramic coffee mug', category: 'Collectibles', material: 'Glazed Stoneware / Ceramic', fmvLow: 14, fmvMedian: 26, fmvHigh: 52, str: 38 },
  { prompt: 'an electric guitar, acoustic guitar, or musical instrument', label: 'Musical Instrument', query: 'vintage guitar musical instrument', category: 'Audio', material: 'Tonewood & Hardware', fmvLow: 95, fmvMedian: 210, fmvHigh: 450, str: 65 },
  { prompt: 'a collectible action figure, Lego set, or vintage plush toy', label: 'Vintage Toy / Collectible', query: 'vintage collectible toy figure', category: 'Collectibles', material: 'Molded Plastic / Plush', fmvLow: 20, fmvMedian: 44, fmvHigh: 110, str: 54 },
  { prompt: 'a basic plain modern shirt or fast-fashion garment', label: 'Basic Modern Apparel', query: 'modern casual shirt', category: 'Apparel', material: 'Cotton / Polyester Blend', fmvLow: 10, fmvMedian: 18, fmvHigh: 30, str: 26 },
];

// Built-in US FTC RN# & Thrift Brand Intelligence Database
const BRAND_PROFILES: BrandProfile[] = [
  {
    brand: 'Carhartt',
    rns: ['14806'],
    aliases: ['carhartt', 'detroit jacket', 'j97', 'j01', 'santa fe', 'active jacket'],
    category: 'Outerwear',
    defaultMaterial: '12oz Firm Duck Cotton Canvas',
    fmvLow: 85,
    fmvMedian: 145,
    fmvHigh: 230,
    str: 76,
    soldCount: 44,
    activeCount: 14,
    redFlags: [
      'Verify leatherette/cloth square chest patch and YKK brass zipper pull.',
      'Check RN# 14806 and Made in USA / Mexico union bug on inside care tag.',
      'Heavy workwear fade adds value; broken zippers or major holes reduce payout ~$30.',
    ],
  },
  {
    brand: 'Patagonia',
    rns: ['51884'],
    aliases: ['patagonia', 'synchilla', 'snap-t', 'retro-x', 'baggies', 'nano puff'],
    category: 'Outerwear',
    defaultMaterial: 'Recycled Synchilla Fleece / Ripstop Nylon',
    fmvLow: 48,
    fmvMedian: 78,
    fmvHigh: 135,
    str: 72,
    soldCount: 51,
    activeCount: 20,
    redFlags: [
      'Check white inside STY# code (e.g., STY25580) to look up the exact model and season.',
      'Inspect fleece elbows and cuffs for matting or dryer burn.',
    ],
  },
  {
    brand: "Arc'teryx",
    rns: ['141913', '118824'],
    aliases: ['arcteryx', "arc'teryx", 'alpha sv', 'beta ar', 'beta lt', 'atom lt'],
    category: 'Techwear',
    defaultMaterial: 'GORE-TEX Pro 3L Nylon / Coreloft',
    fmvLow: 165,
    fmvMedian: 280,
    fmvHigh: 450,
    str: 66,
    soldCount: 29,
    activeCount: 15,
    redFlags: [
      'High counterfeit risk: inspect interior white pocket tag font and PO# code.',
      'Check interior seam tape along hood, collar, and hem for delamination.',
    ],
  },
  {
    brand: "Levi's",
    rns: ['15763'],
    aliases: ["levi's", 'levis', 'levi strauss', '501', '505', '517', 'big e', 'orange tab', 'selvedge'],
    category: 'Apparel',
    defaultMaterial: '100% Cotton Denim',
    fmvLow: 28,
    fmvMedian: 54,
    fmvHigh: 115,
    str: 61,
    soldCount: 64,
    activeCount: 41,
    redFlags: [
      'Check back of top button for 3-digit USA factory stamp (555, 524, 501).',
      'Look for redline selvedge outseam, Big E red tab, or vintage Orange Tab.',
    ],
  },
  {
    brand: 'The North Face',
    rns: ['61661'],
    aliases: ['north face', 'tnf', 'nuptse', 'denali', 'steep tech', '700 fill'],
    category: 'Outerwear',
    defaultMaterial: 'Ripstop Nylon / 700-Fill Goose Down',
    fmvLow: 45,
    fmvMedian: 95,
    fmvHigh: 185,
    str: 64,
    soldCount: 48,
    activeCount: 27,
    redFlags: [
      'Verify hologram security tag on modern pieces or YKK VISLON zips on 90s Nuptse/Denali.',
      'Check cuff 700 embroidery crispness and inner down baffles.',
    ],
  },
  {
    brand: 'Lululemon',
    rns: ['106259'],
    aliases: ['lululemon', 'align', 'scuba', 'abc pant', 'define jacket'],
    category: 'Apparel',
    defaultMaterial: 'Nulu / Luon Technical Stretch Fabric',
    fmvLow: 32,
    fmvMedian: 52,
    fmvHigh: 88,
    str: 68,
    soldCount: 58,
    activeCount: 27,
    redFlags: [
      'Check inside pocket for circular size dot with style code (e.g., W5CT3S) to verify exact model.',
      'Inspect inner thighs and waistband seams for pilling.',
    ],
  },
  {
    brand: 'Nike',
    rns: ['56323'],
    aliases: ['nike', 'acg', 'jordan', 'air jordan', 'swoosh', 'sb dunk'],
    category: 'Apparel',
    defaultMaterial: 'Heavyweight Cotton Fleece / Leather',
    fmvLow: 28,
    fmvMedian: 55,
    fmvHigh: 135,
    str: 58,
    soldCount: 62,
    activeCount: 45,
    redFlags: [
      'Look for 90s silver/grey tag, white Made in USA tag, vintage ACG, or Jordan style SKU on size tag.',
      'Check midsole separation and foam crumbling on pre-2012 sneakers.',
    ],
  },
  {
    brand: 'Pendleton',
    rns: ['29685'],
    aliases: ['pendleton', 'board shirt', 'virgin wool'],
    category: 'Apparel',
    defaultMaterial: '100% Virgin Wool',
    fmvLow: 38,
    fmvMedian: 68,
    fmvHigh: 130,
    str: 63,
    soldCount: 34,
    activeCount: 20,
    redFlags: [
      'Hold wool up to store lights to check for tiny moth holes.',
      'Loop-collar Board Shirts in shadow plaid fetch top prices.',
    ],
  },
  {
    brand: 'Filson',
    rns: ['39126'],
    aliases: ['filson', 'mackinaw', 'tin cloth', 'rugged twill'],
    category: 'Outerwear',
    defaultMaterial: '24oz Mackinaw Virgin Wool / Waxed Tin Cloth',
    fmvLow: 110,
    fmvMedian: 195,
    fmvHigh: 325,
    str: 74,
    soldCount: 26,
    activeCount: 9,
    redFlags: [
      'Verify Seattle, WA USA woven label and solid brass snaps/zippers.',
      'Inspect waxed Tin Cloth for dry-rot cracks or musty odor.',
    ],
  },
  {
    brand: 'Polo Ralph Lauren',
    rns: ['41381'],
    aliases: ['ralph lauren', 'polo sport', 'rrl', 'double rl', 'polo bear'],
    category: 'Apparel',
    defaultMaterial: 'Combed Cotton / Merino Wool / Linen',
    fmvLow: 22,
    fmvMedian: 44,
    fmvHigh: 120,
    str: 45,
    soldCount: 41,
    activeCount: 50,
    redFlags: [
      'Standard solid Polo shirts sit slowly; prioritize Polo Bear, RRL, Polo Sport, or 100% linen/cashmere.',
    ],
  },
  {
    brand: 'Champion',
    rns: ['26094'],
    aliases: ['champion', 'reverse weave'],
    category: 'Apparel',
    defaultMaterial: 'Heavyweight Reverse Weave Cotton Fleece',
    fmvLow: 30,
    fmvMedian: 58,
    fmvHigh: 125,
    str: 62,
    soldCount: 38,
    activeCount: 23,
    redFlags: [
      'Confirm side rib gusset panels for authentic Reverse Weave.',
      '90s Made in USA college Reverse Weave commands a steep premium.',
    ],
  },
  {
    brand: 'Stussy',
    rns: ['94974'],
    aliases: ['stussy', 'stüssy', '8 ball', 'world tour'],
    category: 'Apparel',
    defaultMaterial: 'Heavyweight Cotton Jersey / Fleece',
    fmvLow: 42,
    fmvMedian: 78,
    fmvHigh: 155,
    str: 69,
    soldCount: 36,
    activeCount: 16,
    redFlags: [
      'Compare neck tag font clarity—high rep rate on 8-ball fleeces.',
      'Verify single-stitch hems on 1990s graphic tees.',
    ],
  },
  {
    brand: 'Schott NYC',
    rns: ['20697'],
    aliases: ['schott', 'perfecto', '618', '118', 'steerhide', 'horsehide'],
    category: 'Outerwear',
    defaultMaterial: 'Full-Grain Steerhide Leather / Melton Wool',
    fmvLow: 160,
    fmvMedian: 285,
    fmvHigh: 490,
    str: 71,
    soldCount: 22,
    activeCount: 9,
    redFlags: [
      'Check inside coin pocket for white lot/size ticket (e.g., 618, 118, 740N).',
    ],
  },
  {
    brand: 'Coach',
    rns: ['36543'],
    aliases: ['coach', 'glovetanned', 'creed', 'soho', 'ergo', 'willis'],
    category: 'Accessories',
    defaultMaterial: 'Glovetanned Full-Grain Cowhide Leather',
    fmvLow: 45,
    fmvMedian: 95,
    fmvHigh: 210,
    str: 64,
    soldCount: 46,
    activeCount: 26,
    redFlags: [
      'Read the embossed interior leather creed serial number; vintage unlined leather far outperforms outlet canvas.',
    ],
  },
  {
    brand: 'Nintendo',
    rns: [],
    aliases: ['nintendo', 'n64', 'gamecube', 'game boy', 'gameboy', 'snes', 'wii', 'nus-005'],
    category: 'Games',
    defaultMaterial: 'OEM Injection-Molded ABS & PCB',
    fmvLow: 28,
    fmvMedian: 55,
    fmvHigh: 120,
    str: 75,
    soldCount: 66,
    activeCount: 22,
    redFlags: [
      'Verify embossed Nintendo molding and clean battery/cartridge contacts.',
    ],
  },
  {
    brand: 'Sony',
    rns: [],
    aliases: ['sony', 'walkman', 'cybershot', 'cyber-shot', 'handycam', 'mdr', 'discman'],
    category: 'Audio',
    defaultMaterial: 'Anodized Aluminum / Electronics',
    fmvLow: 40,
    fmvMedian: 95,
    fmvHigh: 220,
    str: 67,
    soldCount: 35,
    activeCount: 17,
    redFlags: [
      'Always open the battery compartment to check for alkaline acid corrosion.',
    ],
  },
  {
    brand: 'L.L.Bean',
    rns: ['71341'],
    aliases: ['l.l.bean', 'll bean', 'llbean', 'boat and tote', 'bean boot', 'barn coat'],
    category: 'Outerwear',
    defaultMaterial: 'Heavy Cotton Canvas / Norwegian Wool',
    fmvLow: 38,
    fmvMedian: 68,
    fmvHigh: 145,
    str: 66,
    soldCount: 47,
    activeCount: 24,
    redFlags: [
      'Vintage 80s–90s script-label Made in USA Barn Coats and Boat & Totes move fastest.',
    ],
  },
  {
    brand: 'Barbour',
    rns: ['115838'],
    aliases: ['barbour', 'bedale', 'beaufort', 'border', 'waxed jacket'],
    category: 'Outerwear',
    defaultMaterial: 'Waxed Thornproof Cotton',
    fmvLow: 115,
    fmvMedian: 185,
    fmvHigh: 295,
    str: 71,
    soldCount: 28,
    activeCount: 11,
    redFlags: [
      'Verify Made in England label and brass ring-pull two-way zipper.',
    ],
  },
  {
    brand: 'Russell Athletic',
    rns: ['49314'],
    aliases: ['russell athletic', 'high cotton', 'pro cotton'],
    category: 'Apparel',
    defaultMaterial: 'Heavyweight Cotton Fleece',
    fmvLow: 28,
    fmvMedian: 48,
    fmvHigh: 95,
    str: 67,
    soldCount: 52,
    activeCount: 26,
    redFlags: [
      '90s Made in USA boxy hoodies with lower hem R-tab sell fast.',
    ],
  },
  {
    brand: 'Harley-Davidson',
    rns: [],
    aliases: ['harley-davidson', 'harley davidson', '3d emblem'],
    category: 'Apparel',
    defaultMaterial: 'Heavyweight Cotton Jersey / Leather',
    fmvLow: 32,
    fmvMedian: 68,
    fmvHigh: 195,
    str: 65,
    soldCount: 55,
    activeCount: 30,
    redFlags: [
      'Look for 1980s–1990s 3D Emblem tags and single-stitch sleeves.',
    ],
  },
  {
    brand: 'Dr. Martens',
    rns: [],
    aliases: ['dr. martens', 'doc martens', 'airwair', '1460', '1461', 'jadon'],
    category: 'Footwear',
    defaultMaterial: 'Smooth Leather, AirWair PVC Sole',
    fmvLow: 48,
    fmvMedian: 82,
    fmvHigh: 165,
    str: 68,
    soldCount: 59,
    activeCount: 28,
    redFlags: [
      'Made in England vintage pairs command 2x modern Asian production.',
    ],
  },
  {
    brand: 'Birkenstock',
    rns: [],
    aliases: ['birkenstock', 'boston', 'arizona', 'tokio'],
    category: 'Footwear',
    defaultMaterial: 'Suede / Oiled Leather, Cork Footbed',
    fmvLow: 45,
    fmvMedian: 78,
    fmvHigh: 125,
    str: 74,
    soldCount: 61,
    activeCount: 21,
    redFlags: [
      'Boston suede clogs have very fast sell-through; inspect heel EVA tread wear.',
    ],
  },
  {
    brand: 'Burberry',
    rns: ['67365', '104930'],
    aliases: ['burberry', 'burberrys', 'nova check'],
    category: 'Outerwear',
    defaultMaterial: 'Cotton Gabardine / 100% Cashmere',
    fmvLow: 95,
    fmvMedian: 210,
    fmvHigh: 450,
    str: 58,
    soldCount: 25,
    activeCount: 18,
    redFlags: [
      'High counterfeit rate: verify crisp equestrian knight embroidery and symmetrical check alignment.',
    ],
  },
  {
    brand: 'Stone Island',
    rns: ['104648'],
    aliases: ['stone island', 'certilogo'],
    category: 'Outerwear',
    defaultMaterial: 'Garment-Dyed Crinkle Reps Nylon',
    fmvLow: 145,
    fmvMedian: 245,
    fmvHigh: 420,
    str: 69,
    soldCount: 24,
    activeCount: 11,
    redFlags: [
      'Scan the interior Certilogo QR/CLG code on certilogo.com before buying.',
    ],
  },
  {
    brand: 'Columbia',
    rns: ['69724', '13706'],
    aliases: ['columbia', 'pfg', 'bugaboo'],
    category: 'Outerwear',
    defaultMaterial: 'Nylon Shell / Fleece',
    fmvLow: 16,
    fmvMedian: 28,
    fmvHigh: 52,
    str: 37,
    soldCount: 26,
    activeCount: 44,
    redFlags: [
      'STR Trap (<40%) on standard modern fleeces; prioritize 90s colorblock Bugaboo shells.',
    ],
  },
  {
    brand: 'Brooks Brothers',
    rns: ['93986', '31382'],
    aliases: ['brooks brothers', 'golden fleece'],
    category: 'Apparel',
    defaultMaterial: 'Supima Cotton / Wool',
    fmvLow: 15,
    fmvMedian: 26,
    fmvHigh: 58,
    str: 33,
    soldCount: 21,
    activeCount: 43,
    redFlags: [
      'STR Trap (<40%) on basic dress shirts; look for Made in USA Makers or 100% cashmere.',
    ],
  },
  {
    brand: 'J.Crew',
    rns: ['77388', '17730'],
    aliases: ['j.crew', 'j crew', 'jcrew', 'mercantile'],
    category: 'Apparel',
    defaultMaterial: 'Cotton / Wool Blend',
    fmvLow: 12,
    fmvMedian: 22,
    fmvHigh: 38,
    str: 29,
    soldCount: 18,
    activeCount: 44,
    redFlags: [
      'STR Trap (<40%): heavily oversupplied mall brand—skip basics unless 100% cashmere or leather.',
    ],
  },
  {
    brand: 'Zara / Fast Fashion',
    rns: ['77302', '93677', '101255', '54163'],
    aliases: ['zara', 'h&m', 'shein', 'forever 21', 'old navy', 'gap', 'banana republic'],
    category: 'Apparel',
    defaultMaterial: 'Polyester / Cotton Blend',
    fmvLow: 10,
    fmvMedian: 18,
    fmvHigh: 32,
    str: 24,
    soldCount: 14,
    activeCount: 45,
    redFlags: [
      'STR Trap (<40%): fast-fashion oversupply means items frequently sit unsold for 90+ days.',
    ],
  },
];

// Cached on-device neural models (loaded once in browser memory)
let cachedMobileNet: { classify: (img: HTMLImageElement, topk?: number) => Promise<Array<{ className: string; probability: number }>> } | null = null;
let cachedClipClassifier: ((image: string, labels: string[]) => Promise<Array<{ label: string; score: number }>>) | null = null;

function loadHtmlImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decode failed'));
    img.src = dataUrl;
  });
}

// On-Device MobileNet v2 (1,000 real-world visual object classes — fast ~300ms)
async function runMobileNet(
  dataUrl: string,
  onProgress?: (msg: string) => void
): Promise<Array<{ label: string; score: number }>> {
  try {
    if (!cachedMobileNet) {
      onProgress?.('Loading on-device visual recognizer (MobileNet)…');
      await import('@tensorflow/tfjs');
      const mobilenet = await import('@tensorflow-models/mobilenet');
      cachedMobileNet = await mobilenet.load({ version: 2, alpha: 1.0 });
    }
    onProgress?.('Identifying object visually…');
    const imgEl = await loadHtmlImage(dataUrl);
    const preds = await cachedMobileNet.classify(imgEl, 3);
    return preds.map((p) => ({
      label: p.className.split(',')[0].trim(),
      score: p.probability,
    }));
  } catch {
    return [];
  }
}

// On-Device OpenAI CLIP Zero-Shot Vision (@huggingface/transformers — Google Lens style open-source matching)
async function runClipZeroShot(
  dataUrl: string,
  onProgress?: (msg: string) => void
): Promise<Array<{ prompt: ClipThriftPrompt; score: number }>> {
  try {
    if (!cachedClipClassifier) {
      onProgress?.('Loading OpenAI CLIP on-device lens (cached after 1st scan)…');
      const { pipeline, env } = await import('@huggingface/transformers');
      env.allowLocalModels = false;
      const pipe = await pipeline(
        'zero-shot-image-classification',
        'Xenova/clip-vit-base-patch32',
        { dtype: 'q8' }
      );
      cachedClipClassifier = pipe as unknown as (
        image: string,
        labels: string[]
      ) => Promise<Array<{ label: string; score: number }>>;
    }
    onProgress?.('Matching photo against thrift & vintage visual index…');
    const labels = CLIP_THRIFT_PROMPTS.map((p) => p.prompt);
    const rawOut = await Promise.race([
      cachedClipClassifier(dataUrl, labels),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('CLIP timeout')), 22000)
      ),
    ]);
    return rawOut
      .slice(0, 3)
      .map((item) => {
        const matched = CLIP_THRIFT_PROMPTS.find((p) => p.prompt === item.label);
        return matched ? { prompt: matched, score: item.score } : null;
      })
      .filter((x): x is { prompt: ClipThriftPrompt; score: number } => Boolean(x));
  } catch {
    return [];
  }
}

// Dominant color extraction from front photo
async function extractDominantColor(dataUrl: string | null): Promise<string | undefined> {
  if (!dataUrl || typeof document === 'undefined') return undefined;
  try {
    const img = await loadHtmlImage(dataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, 48, 48);
    const data = ctx.getImageData(12, 12, 24, 24).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count++;
    }
    if (!count) return undefined;
    r = Math.round(r / count);
    g = Math.round(g / count);
    b = Math.round(b / count);

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const diff = max - min;
    const avg = (r + g + b) / 3;

    if (avg < 45) return 'Black';
    if (avg > 215 && diff < 25) return 'White';
    if (diff < 18) {
      if (avg < 105) return 'Charcoal';
      if (avg < 170) return 'Grey';
      return 'Cream';
    }
    if (r > g && r > b) {
      if (g > 130 && b < 90) return 'Tan';
      if (g > 90 && avg < 130) return 'Brown';
      if (avg < 110) return 'Burgundy';
      return 'Red';
    }
    if (g >= r && g >= b) {
      return avg < 105 ? 'Forest Green' : 'Olive';
    }
    if (b > r && b > g) {
      return avg < 90 ? 'Navy' : 'Blue';
    }
    return undefined;
  } catch {
    return undefined;
  }
}

// On-device Tag/RN# OCR (only runs on tag/detail photos to keep front-photo scans blazing fast!)
async function runTagOcr(images: string[], onProgress?: (msg: string) => void): Promise<string> {
  if (!images.length) return '';
  try {
    onProgress?.('Reading brand & RN# tag text on-device…');
    const Tesseract = await import('tesseract.js');
    const snippets: string[] = [];
    for (let i = 0; i < images.length; i++) {
      const res = await Tesseract.recognize(images[i], 'eng');
      const cleaned = (res?.data?.text || '')
        .replace(/[^a-zA-Z0-9#/%&'.\-\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned) snippets.push(cleaned);
    }
    return snippets.join(' | ');
  } catch {
    return '';
  }
}

// Fetch REAL LIVE SOLD COMPS from our zero-API-key /api/web-comps endpoint
export async function fetchLiveWebComps(query: string): Promise<{
  found: boolean;
  topBrand?: string;
  fmvLow?: number;
  fmvMedian?: number;
  fmvHigh?: number;
  soldCount?: number;
  activeCount?: number;
  estimatedStr?: number;
  comps?: SoldComp[];
  webSources?: WebSource[];
} | null> {
  try {
    const res = await fetch('/api/web-comps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function buildFallbackComps(title: string, low: number, median: number, high: number): SoldComp[] {
  return [
    { id: 'fl-1', platform: 'Poshmark', title: `${title} Good Condition`, condition: 'Pre-Owned', dateLabel: '16d ago', price: Math.round(low), shipping: 7.97, outlier: false },
    { id: 'fl-2', platform: 'Mercari', title: `${title} Clean Pre-Owned`, condition: 'Good', dateLabel: '12d ago', price: Math.round((low + median) / 2), shipping: 6.99, outlier: false },
    { id: 'fl-3', platform: 'eBay', title: `${title} Flawed / Heavy Wear`, condition: 'Fair / Flawed', dateLabel: '9d ago', price: Math.max(8, Math.round(low * 0.48)), shipping: 8.5, outlier: true },
    { id: 'fl-4', platform: 'Depop', title: `${title} Vintage Find`, condition: 'Pre-Owned', dateLabel: '6d ago', price: Math.round(median), shipping: 8.0, outlier: false },
    { id: 'fl-5', platform: 'eBay', title: `${title} Verified Listing`, condition: 'Very Good', dateLabel: '3d ago', price: Math.round((median + high) / 2), shipping: 9.95, outlier: false },
    { id: 'fl-6', platform: 'Grailed', title: `${title} Collector Grade`, condition: 'Gently Used', dateLabel: '1d ago', price: Math.round(high), shipping: 12.0, outlier: false },
  ];
}

export async function runOnDeviceLensScan(params: {
  photos: PhotoSlots;
  noTag: boolean;
  rackPrice: number;
  queryHint: string;
  platform: PlatformName;
  onProgress?: (status: string) => void;
}): Promise<ScanResult> {
  const { photos, noTag, rackPrice, queryHint, platform, onProgress } = params;

  const primaryPhoto = photos.front || photos.detail || (!noTag ? photos.tag : null);
  const ocrTargets: string[] = [];
  if (!noTag && photos.tag) ocrTargets.push(photos.tag);
  if (photos.detail) ocrTargets.push(photos.detail);

  // Run Color + MobileNet + CLIP Zero-Shot + Tag OCR in parallel on-device!
  const [detectedColor, mobileNetPreds, clipPreds, ocrRaw] = await Promise.all([
    extractDominantColor(primaryPhoto),
    primaryPhoto ? runMobileNet(primaryPhoto, onProgress) : Promise.resolve([]),
    primaryPhoto ? runClipZeroShot(primaryPhoto, onProgress) : Promise.resolve([]),
    runTagOcr(ocrTargets, onProgress),
  ]);

  const topClip = clipPreds[0];
  const topMobile = mobileNetPreds[0];

  const visualDetections: string[] = [];
  clipPreds.slice(0, 2).forEach((c) => {
    if (c.score >= 0.08) {
      visualDetections.push(`${c.prompt.label} (${Math.round(c.score * 100)}%)`);
    }
  });
  mobileNetPreds.slice(0, 2).forEach((m) => {
    if (m.score >= 0.12) {
      visualDetections.push(`${m.label} (${Math.round(m.score * 100)}%)`);
    }
  });

  // Combine user hint + OCR text + RN# lookup
  const combinedText = `${queryHint} ${ocrRaw}`.trim();
  const lower = combinedText.toLowerCase();

  const rnMatch = combinedText.match(/\b(?:RN|WPL)\s*#?:?\s*0?(\d{4,6})\b/i);
  const detectedRn = rnMatch ? rnMatch[1] : undefined;

  let matchedProfile: BrandProfile | undefined;
  if (detectedRn) {
    matchedProfile = BRAND_PROFILES.find((b) => b.rns.includes(detectedRn));
  }
  if (!matchedProfile && lower) {
    matchedProfile = BRAND_PROFILES.find((b) => b.aliases.some((alias) => lower.includes(alias)));
  }

  // Origin & Material detection from OCR/Hint
  const originMatch = combinedText.match(
    /\bmade\s+in\s+(u\.?s\.?a\.?|united\s+states|japan|italy|england|scotland|canada|france)\b/i
  );
  const originLabel = originMatch ? `Made in ${originMatch[1].toUpperCase()}` : null;

  // Determine the sharpest search query from Hint + Brand + CLIP Visual + MobileNet + Color
  const visualSubject =
    topClip && topClip.score >= 0.12
      ? topClip.prompt.query
      : topMobile && topMobile.score >= 0.15
      ? topMobile.label
      : 'vintage thrift item';

  const cleanHint = queryHint.trim();
  const bestSearchQuery = cleanHint
    ? `${cleanHint}${originLabel ? ` ${originLabel}` : ''}`.trim()
    : matchedProfile
    ? `${matchedProfile.brand} ${detectedColor || ''} ${topClip ? topClip.prompt.label.replace(matchedProfile.brand, '') : topMobile?.label || matchedProfile.category}`
        .replace(/\s+/g, ' ')
        .trim()
    : `${detectedColor || ''} ${visualSubject}`.replace(/\s+/g, ' ').trim();

  // Compare directly against LIVE WEB SOLD LISTINGS (Zero API Key!)
  onProgress?.(`Comparing "${bestSearchQuery}" against live sold web comps…`);
  const liveWeb = await fetchLiveWebComps(bestSearchQuery);

  const brand =
    matchedProfile?.brand ||
    liveWeb?.topBrand ||
    topClip?.prompt.brandHint ||
    (cleanHint ? cleanHint.split(/\s+/).slice(0, 2).join(' ') : 'Visually Identified');

  const category = matchedProfile?.category || topClip?.prompt.category || 'Apparel';
  const material = matchedProfile?.defaultMaterial || topClip?.prompt.material || 'Inspect care label';

  const displayTitle = cleanHint
    ? cleanHint
    : matchedProfile
    ? `${detectedColor ? `${detectedColor} ` : ''}${matchedProfile.brand} ${topClip ? topClip.prompt.label.replace(matchedProfile.brand, '').trim() : topMobile?.label || ''}`.trim()
    : `${detectedColor ? `${detectedColor} ` : ''}${topClip?.prompt.label || topMobile?.label || 'Scanned Thrift Item'}`.trim();

  // Use REAL LIVE WEB SOLD PRICES when available; fall back to local profile/CLIP baseline if offline
  const hasLiveWeb = Boolean(liveWeb?.found && liveWeb.comps && liveWeb.comps.length > 0);

  const fmvLow = hasLiveWeb
    ? liveWeb!.fmvLow!
    : matchedProfile?.fmvLow ?? topClip?.prompt.fmvLow ?? 18;
  const fmvMedian = hasLiveWeb
    ? liveWeb!.fmvMedian!
    : matchedProfile?.fmvMedian ?? topClip?.prompt.fmvMedian ?? 36;
  const fmvHigh = hasLiveWeb
    ? liveWeb!.fmvHigh!
    : matchedProfile?.fmvHigh ?? topClip?.prompt.fmvHigh ?? 60;

  const estimatedSoldCount = hasLiveWeb
    ? liveWeb!.soldCount!
    : matchedProfile?.soldCount ?? 22;
  const estimatedActiveCount = hasLiveWeb
    ? liveWeb!.activeCount!
    : matchedProfile?.activeCount ?? 24;
  const estimatedStr = hasLiveWeb
    ? liveWeb!.estimatedStr!
    : matchedProfile?.str ?? topClip?.prompt.str ?? 46;

  const feeRate = PLATFORM_FEES[platform] ?? 0.1325;
  const estFee = fmvMedian * feeRate;
  const netProfit = fmvMedian - estFee - rackPrice;
  const maxToPay = Math.max(0, (fmvMedian * (1 - feeRate)) / 2.5);

  let verdict: VerdictType = 'MAYBE';
  if (rackPrice > maxToPay * 1.45 || estimatedStr < 40 || netProfit <= 5) {
    verdict = 'PASS';
  } else if (rackPrice <= maxToPay && estimatedStr >= 52 && !noTag) {
    verdict = 'BUY';
  }

  let resaleScore = Math.round(
    estimatedStr * 0.55 + Math.min(45, (netProfit / Math.max(1, fmvMedian)) * 55)
  );
  if (noTag) resaleScore = Math.max(15, resaleScore - 14);
  resaleScore = Math.min(97, Math.max(12, resaleScore));

  const secondQuery = topMobile
    ? `${detectedColor || ''} ${brand !== 'Visually Identified' ? brand : ''} ${topMobile.label}`.replace(/\s+/g, ' ').trim()
    : `${brand} ${category} vintage`.trim();

  const thirdQuery = detectedRn
    ? `RN ${detectedRn} ${brand}`.trim()
    : `${bestSearchQuery} vintage`.trim();

  const searchQueries = Array.from(new Set([bestSearchQuery, secondQuery, thirdQuery])).slice(0, 3);
  while (searchQueries.length < 3) {
    searchQueries.push(`${displayTitle} pre-owned`);
  }

  const redFlags = matchedProfile
    ? [...matchedProfile.redFlags]
    : [
        'Verify exact brand tag, model code, and hardware markings before purchasing.',
        'Check stitching, zippers (YKK/Talon/RiRi), and condition under bright store light.',
        'Tap eBay Sold below to cross-check completed auction & Buy-It-Now comps.',
      ];

  if (noTag) {
    redFlags.unshift(
      'No-Tag mode active: missing brand/care tags cut buyer trust ~25%—photograph seams, hardware, and flat measurements.'
    );
  }
  if (detectedRn) {
    redFlags.push(`Tag OCR detected RN# ${detectedRn}${matchedProfile ? ` (${matchedProfile.brand})` : ''}.`);
  }

  const modelEra = [
    visualDetections[0] ? `Lens: ${visualDetections[0]}` : null,
    detectedColor ? `${detectedColor} tone` : null,
    detectedRn ? `RN# ${detectedRn}` : null,
    originLabel,
  ]
    .filter(Boolean)
    .join(' · ') || 'On-Device Visual Lens';

  const verdictReasoning = hasLiveWeb
    ? `On-device visual AI identified "${displayTitle}" and pulled ${liveWeb!.comps!.length} live sold listings from the web (median $${fmvMedian.toFixed(0)}, ${estimatedStr}% live STR).`
    : `On-device CLIP + MobileNet visual AI identified "${displayTitle}" (${estimatedStr}% est. STR). Tap eBay Sold below to confirm exact live comps.`;

  return {
    id: `lens-${Date.now()}`,
    source: hasLiveWeb ? 'on-device-lens-web' : 'free-local-ocr',
    brand,
    title: displayTitle,
    modelEra,
    material,
    category,
    noTag,
    authenticityRedFlags: redFlags,
    searchQueries,
    fmvLow,
    fmvMedian,
    fmvHigh,
    estimatedStr,
    estimatedSoldCount,
    estimatedActiveCount,
    verdict,
    verdictReasoning,
    resaleScore,
    soldComps: hasLiveWeb
      ? liveWeb!.comps!
      : buildFallbackComps(displayTitle, fmvLow, fmvMedian, fmvHigh),
    deepLinks: buildMarketplaceDeepLinks(searchQueries[0]),
    webSources: liveWeb?.webSources || [],
    visualDetections,
    disclaimer: VERIFICATION_DISCLAIMER,
    defaultRack: rackPrice,
    ocrExcerpt: ocrRaw ? ocrRaw.slice(0, 140) : undefined,
    detectedColor,
    detectedRn,
  };
}
