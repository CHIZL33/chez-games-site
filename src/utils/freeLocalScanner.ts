import {
  PLATFORM_FEES,
  PhotoSlots,
  PlatformName,
  ScanResult,
  SoldComp,
  VERIFICATION_DISCLAIMER,
  VerdictType,
  VisualMatchOption,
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
  fallbackQuery: string;
  category: string;
  material: string;
  fmvLow: number;
  fmvMedian: number;
  fmvHigh: number;
  str: number;
  brandHint?: string;
}

interface Stage2RefinementPrompt {
  prompt: string;
  label: string;
  query: string;
  brand?: string;
  material?: string;
}

// Stage 1: 52-category Zero-Shot CLIP Visual Index tuned specifically for thrifting & resale
export const CLIP_THRIFT_PROMPTS: ClipThriftPrompt[] = [
  // Outerwear & Workwear
  { prompt: 'a Carhartt brown or black duck canvas workwear Detroit jacket with corduroy collar', label: 'Carhartt Workwear Jacket', query: 'Carhartt Detroit workwear jacket', fallbackQuery: 'Carhartt jacket', category: 'Outerwear', material: '12oz Duck Cotton Canvas', fmvLow: 85, fmvMedian: 145, fmvHigh: 235, str: 76, brandHint: 'Carhartt' },
  { prompt: 'a Patagonia fleece pullover or Synchilla Snap-T jacket', label: 'Patagonia Fleece Pullover', query: 'Patagonia Synchilla fleece pullover', fallbackQuery: 'Patagonia fleece', category: 'Outerwear', material: 'Recycled Synchilla Fleece', fmvLow: 45, fmvMedian: 76, fmvHigh: 130, str: 72, brandHint: 'Patagonia' },
  { prompt: 'a technical waterproof Gore-Tex hiking hardshell rain jacket', label: 'Gore-Tex Outdoor Shell', query: 'Gore-Tex waterproof outdoor jacket', fallbackQuery: 'outdoor shell jacket', category: 'Techwear', material: 'Waterproof Technical Nylon', fmvLow: 70, fmvMedian: 135, fmvHigh: 260, str: 64 },
  { prompt: 'a puffy quilted down winter puffer jacket like The North Face Nuptse', label: 'Down Puffer Jacket', query: 'North Face down puffer jacket', fallbackQuery: 'down puffer jacket', category: 'Outerwear', material: 'Ripstop Nylon / Goose Down', fmvLow: 48, fmvMedian: 92, fmvHigh: 185, str: 66 },
  { prompt: 'a black or brown leather motorcycle biker jacket with metal zippers', label: 'Leather Motorcycle Jacket', query: 'vintage leather motorcycle jacket', fallbackQuery: 'leather motorcycle jacket', category: 'Outerwear', material: 'Full-Grain Cowhide Leather', fmvLow: 75, fmvMedian: 145, fmvHigh: 280, str: 65 },
  { prompt: 'a classic blue denim trucker jean jacket', label: 'Vintage Denim Trucker Jacket', query: 'vintage Levi denim trucker jacket', fallbackQuery: 'denim trucker jacket', category: 'Outerwear', material: '100% Cotton Denim', fmvLow: 38, fmvMedian: 68, fmvHigh: 135, str: 63 },
  { prompt: 'a waxed cotton field jacket or barn chore coat', label: 'Waxed Field / Barn Coat', query: 'vintage canvas barn chore coat', fallbackQuery: 'barn coat jacket', category: 'Outerwear', material: 'Waxed Cotton / Canvas', fmvLow: 58, fmvMedian: 115, fmvHigh: 225, str: 66 },
  { prompt: 'a college varsity letterman bomber jacket with striped cuffs', label: 'Vintage Varsity Jacket', query: 'vintage wool leather varsity jacket', fallbackQuery: 'vintage varsity jacket', category: 'Outerwear', material: 'Melton Wool & Leather Sleeves', fmvLow: 55, fmvMedian: 110, fmvHigh: 220, str: 61 },
  { prompt: 'a nylon 90s colorblock windbreaker track jacket', label: '90s Nylon Windbreaker', query: 'vintage 90s nylon windbreaker jacket', fallbackQuery: 'vintage windbreaker', category: 'Outerwear', material: 'Crinkle Nylon Shell', fmvLow: 26, fmvMedian: 48, fmvHigh: 95, str: 58 },
  { prompt: 'a beige trench coat or long wool tailored overcoat', label: 'Classic Trench / Wool Overcoat', query: 'vintage trench coat wool overcoat', fallbackQuery: 'wool trench coat', category: 'Outerwear', material: 'Cotton Gabardine / Wool', fmvLow: 55, fmvMedian: 110, fmvHigh: 230, str: 55 },
  { prompt: 'a quilted puffer vest or fleece outdoor vest', label: 'Outdoor Puffer / Fleece Vest', query: 'Patagonia North Face outdoor vest', fallbackQuery: 'fleece puffer vest', category: 'Outerwear', material: 'Nylon Ripstop / Fleece', fmvLow: 32, fmvMedian: 58, fmvHigh: 105, str: 63 },

  // Apparel
  { prompt: 'vintage blue denim jeans or Levi 501 pants', label: 'Vintage Denim Jeans', query: "vintage Levi's 501 denim jeans", fallbackQuery: 'vintage denim jeans', category: 'Apparel', material: '100% Cotton Denim', fmvLow: 28, fmvMedian: 54, fmvHigh: 115, str: 61 },
  { prompt: 'heavy canvas carpenter pants or Carhartt double knee work pants', label: 'Double-Knee Work Pants', query: 'Carhartt double knee carpenter pants', fallbackQuery: 'carpenter work pants', category: 'Apparel', material: 'Heavyweight Cotton Duck Canvas', fmvLow: 35, fmvMedian: 62, fmvHigh: 115, str: 68 },
  { prompt: 'corduroy trousers or vintage cargo utility pants', label: 'Corduroy / Cargo Pants', query: 'vintage corduroy cargo pants', fallbackQuery: 'corduroy pants', category: 'Apparel', material: 'Cotton Corduroy / Twill', fmvLow: 26, fmvMedian: 46, fmvHigh: 88, str: 57 },
  { prompt: 'a vintage rock band graphic t-shirt or 90s printed tee', label: 'Vintage Graphic Band Tee', query: 'vintage 90s graphic band t-shirt', fallbackQuery: 'vintage graphic tee', category: 'Apparel', material: 'Heavyweight Cotton Jersey', fmvLow: 24, fmvMedian: 46, fmvHigh: 110, str: 56 },
  { prompt: 'a heavyweight pullover hoodie or vintage Champion Reverse Weave crewneck sweatshirt', label: 'Heavyweight Sweatshirt / Hoodie', query: 'vintage Champion Reverse Weave sweatshirt', fallbackQuery: 'vintage heavyweight hoodie', category: 'Apparel', material: 'Heavyweight Cotton Fleece', fmvLow: 28, fmvMedian: 52, fmvHigh: 105, str: 62 },
  { prompt: 'a plaid wool flannel button-up shirt like Pendleton', label: 'Plaid Wool Flannel Shirt', query: 'vintage Pendleton wool flannel shirt', fallbackQuery: 'plaid wool flannel shirt', category: 'Apparel', material: 'Virgin Wool / Heavy Flannel', fmvLow: 32, fmvMedian: 58, fmvHigh: 115, str: 61 },
  { prompt: 'a colorful chunky knit wool cardigan or cashmere sweater', label: 'Chunky Wool / Cashmere Sweater', query: 'vintage wool cashmere knit sweater', fallbackQuery: 'vintage wool sweater', category: 'Apparel', material: '100% Wool / Cashmere Knit', fmvLow: 30, fmvMedian: 58, fmvHigh: 120, str: 57 },
  { prompt: 'a vintage basketball football or baseball sports jersey', label: 'Throwback Sports Jersey', query: 'vintage throwback sports jersey', fallbackQuery: 'vintage sports jersey', category: 'Apparel', material: 'Athletic Mesh / Tackle Twill', fmvLow: 35, fmvMedian: 68, fmvHigh: 145, str: 64 },
  { prompt: 'a polo collared knit shirt or embroidered rugby shirt', label: 'Vintage Polo / Rugby Shirt', query: 'vintage Polo Ralph Lauren rugby shirt', fallbackQuery: 'vintage polo rugby shirt', category: 'Apparel', material: 'Heavy Cotton Pique / Jersey', fmvLow: 22, fmvMedian: 42, fmvHigh: 85, str: 49 },
  { prompt: 'a patterned Hawaiian aloha silk or rayon camp collar shirt', label: 'Vintage Silk / Hawaiian Shirt', query: 'vintage silk Hawaiian camp shirt', fallbackQuery: 'vintage Hawaiian shirt', category: 'Apparel', material: '100% Silk / Rayon', fmvLow: 24, fmvMedian: 44, fmvHigh: 90, str: 54 },
  { prompt: 'a vintage floral slip dress or tailored midi dress', label: 'Vintage Dress', query: 'vintage silk floral midi dress', fallbackQuery: 'vintage dress', category: 'Apparel', material: 'Silk / Cotton / Rayon', fmvLow: 25, fmvMedian: 48, fmvHigh: 105, str: 51 },
  { prompt: 'athletic yoga leggings or activewear zip jacket', label: 'Technical Activewear', query: 'Lululemon athletic jacket leggings', fallbackQuery: 'Lululemon activewear', category: 'Apparel', material: 'Technical Stretch Nylon', fmvLow: 28, fmvMedian: 48, fmvHigh: 85, str: 64 },
  { prompt: 'a plain basic modern shirt or fast-fashion garment', label: 'Basic Modern Apparel', query: 'modern casual shirt', fallbackQuery: 'casual cotton shirt', category: 'Apparel', material: 'Cotton / Polyester Blend', fmvLow: 10, fmvMedian: 18, fmvHigh: 30, str: 26 },

  // Footwear
  { prompt: 'Nike Air Jordan high-top basketball sneakers or Nike Dunk low sneakers', label: 'Nike / Jordan Retro Sneakers', query: 'Nike Air Jordan Dunk sneakers', fallbackQuery: 'Nike sneakers', category: 'Footwear', material: 'Leather Upper & Rubber Cupsole', fmvLow: 52, fmvMedian: 98, fmvHigh: 210, str: 69, brandHint: 'Nike' },
  { prompt: 'chunky grey suede running shoes like New Balance 990 or Asics', label: 'Suede Retro Running Sneakers', query: 'New Balance 990 suede sneakers', fallbackQuery: 'New Balance sneakers', category: 'Footwear', material: 'Pigskin Suede & Breathable Mesh', fmvLow: 48, fmvMedian: 85, fmvHigh: 165, str: 68 },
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
  { prompt: 'an outdoor hiking backpack or vintage canvas rucksack', label: 'Outdoor / Canvas Backpack', query: 'Patagonia North Face backpack', fallbackQuery: 'outdoor hiking backpack', category: 'Accessories', material: 'Cordura Nylon / Canvas', fmvLow: 32, fmvMedian: 62, fmvHigh: 125, str: 60 },
  { prompt: 'a vintage embroidered baseball cap snapback or trucker hat', label: 'Vintage Snapback / Cap', query: 'vintage 90s snapback baseball hat', fallbackQuery: 'vintage snapback hat', category: 'Accessories', material: 'Cotton Twill / Wool', fmvLow: 18, fmvMedian: 36, fmvHigh: 78, str: 57 },
  { prompt: 'vintage sunglasses or designer wraparound frames like Oakley or Ray-Ban', label: 'Vintage Designer Sunglasses', query: 'vintage Ray-Ban Oakley sunglasses', fallbackQuery: 'vintage sunglasses', category: 'Accessories', material: 'Acetate / Metal Frame', fmvLow: 32, fmvMedian: 68, fmvHigh: 155, str: 60 },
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

// Stage 2: Focused Category-Specific Brand & Silhouette Refinement Prompts
const STAGE2_REFINEMENTS: Record<string, Stage2RefinementPrompt[]> = {
  Outerwear: [
    { prompt: 'Carhartt rugged duck canvas work jacket with brown corduroy collar', label: 'Carhartt Workwear Jacket', query: 'Carhartt Detroit jacket', brand: 'Carhartt', material: '12oz Duck Canvas' },
    { prompt: 'Patagonia fuzzy fleece pullover or Synchilla Snap-T', label: 'Patagonia Fleece', query: 'Patagonia Synchilla fleece', brand: 'Patagonia', material: 'Synchilla Fleece' },
    { prompt: 'The North Face quilted black or colorblock down puffer Nuptse jacket', label: 'The North Face Puffer', query: 'The North Face Nuptse puffer jacket', brand: 'The North Face', material: 'Ripstop Nylon & Down' },
    { prompt: 'Arc-teryx minimalist technical waterproof Gore-Tex hardshell jacket', label: "Arc'teryx Technical Shell", query: "Arc'teryx Gore-Tex shell jacket", brand: "Arc'teryx", material: 'GORE-TEX 3L Nylon' },
    { prompt: 'Barbour dark olive waxed cotton field jacket with corduroy collar', label: 'Barbour Waxed Jacket', query: 'Barbour Bedale waxed jacket', brand: 'Barbour', material: 'Waxed Thornproof Cotton' },
    { prompt: 'Schott black leather asymmetric zipper motorcycle biker jacket', label: 'Leather Moto Jacket', query: 'Schott leather motorcycle jacket', brand: 'Schott NYC', material: 'Full-Grain Steerhide Leather' },
    { prompt: 'Levis classic blue denim trucker jean jacket', label: "Levi's Denim Jacket", query: "vintage Levi's denim trucker jacket", brand: "Levi's", material: '100% Cotton Denim' },
    { prompt: 'L.L.Bean canvas chore barn coat with plaid lining', label: 'L.L.Bean Barn Coat', query: 'vintage LL Bean barn coat', brand: 'L.L.Bean', material: 'Cotton Canvas & Flannel Lining' },
    { prompt: 'Burberry classic beige gabardine trench coat with plaid lining', label: 'Burberry Trench Coat', query: 'vintage Burberry trench coat', brand: 'Burberry', material: 'Cotton Gabardine' },
    { prompt: 'unbranded generic jacket or outerwear', label: 'Vintage Outerwear', query: 'vintage outerwear jacket' },
  ],
  Footwear: [
    { prompt: 'Nike Air Jordan 1 or retro high-top basketball sneakers', label: 'Nike Air Jordan Sneakers', query: 'Nike Air Jordan sneakers', brand: 'Nike' },
    { prompt: 'Nike Dunk Low or Air Max athletic sneakers', label: 'Nike Dunk / Air Max', query: 'Nike Dunk sneakers', brand: 'Nike' },
    { prompt: 'New Balance 990 993 or 550 suede mesh running shoes', label: 'New Balance Sneakers', query: 'New Balance 990 sneakers', brand: 'New Balance' },
    { prompt: 'Adidas Samba Gazelle or Campus three-stripe sneakers', label: 'Adidas Retro Sneakers', query: 'Adidas Samba sneakers', brand: 'Adidas' },
    { prompt: 'Dr. Martens leather lace-up boots with yellow welt stitching', label: 'Dr. Martens Boots', query: 'Dr. Martens 1460 boots', brand: 'Dr. Martens' },
    { prompt: 'Birkenstock Boston suede clogs or Arizona cork sandals', label: 'Birkenstock Clogs / Sandals', query: 'Birkenstock Boston suede clogs', brand: 'Birkenstock' },
    { prompt: 'Red Wing Heritage or Timberland brown leather work boots', label: 'Red Wing / Work Boots', query: 'Red Wing leather boots', brand: 'Red Wing' },
    { prompt: 'vintage stitched western leather cowboy boots', label: 'Vintage Cowboy Boots', query: 'vintage leather cowboy boots' },
    { prompt: 'unbranded generic shoes or footwear', label: 'Pre-Owned Footwear', query: 'vintage leather shoes' },
  ],
  Accessories: [
    { prompt: 'vintage Coach unlined glovetanned leather purse with brass turnlock', label: 'Vintage Coach Leather Bag', query: 'vintage Coach leather bag', brand: 'Coach' },
    { prompt: 'Dooney and Bourke pebbled all-weather leather handbag with tan trim', label: 'Dooney & Bourke Bag', query: 'vintage Dooney Bourke leather bag', brand: 'Dooney & Bourke' },
    { prompt: 'L.L.Bean heavy white canvas Boat and Tote bag with colored handles', label: 'L.L.Bean Boat & Tote', query: 'LL Bean Boat and Tote bag', brand: 'L.L.Bean' },
    { prompt: 'Patagonia or The North Face outdoor daypack backpack', label: 'Outdoor Brand Backpack', query: 'Patagonia North Face backpack' },
    { prompt: 'Seiko Casio or vintage mechanical steel wristwatch', label: 'Vintage Seiko / Mechanical Watch', query: 'vintage Seiko wristwatch', brand: 'Seiko' },
    { prompt: 'Oakley sporty wraparound or Ray-Ban classic sunglasses', label: 'Vintage Ray-Ban / Oakley', query: 'vintage Ray-Ban sunglasses' },
    { prompt: 'vintage embroidered snapback baseball cap or trucker hat', label: 'Vintage Snapback Hat', query: 'vintage 90s snapback hat' },
    { prompt: 'unbranded vintage leather accessory or bag', label: 'Vintage Leather Accessory', query: 'vintage leather bag' },
  ],
  Games: [
    { prompt: 'Nintendo Game Boy Color Advance or Pocket handheld console', label: 'Nintendo Game Boy', query: 'Nintendo Game Boy handheld', brand: 'Nintendo' },
    { prompt: 'Nintendo DS 3DS or Switch handheld console', label: 'Nintendo DS / 3DS', query: 'Nintendo 3DS DS console', brand: 'Nintendo' },
    { prompt: 'Nintendo 64 N64 SNES or GameCube controller or console', label: 'Nintendo N64 / GameCube', query: 'Nintendo 64 GameCube controller', brand: 'Nintendo' },
    { prompt: 'Sony PlayStation PS1 PS2 or PSP console and controller', label: 'Sony PlayStation', query: 'Sony PlayStation retro console', brand: 'Sony' },
    { prompt: 'vintage video game cartridge or boxed game', label: 'Retro Video Game', query: 'vintage Nintendo game cartridge', brand: 'Nintendo' },
  ],
  Audio: [
    { prompt: 'Canon AE-1 Nikon or Olympus 35mm SLR film camera', label: 'Canon / Nikon 35mm Camera', query: 'Canon AE-1 35mm film camera', brand: 'Canon' },
    { prompt: 'Sony Cyber-shot or Canon PowerShot compact silver Y2K digital camera', label: 'Y2K Compact Digicam', query: 'Sony Cyber-shot digital camera', brand: 'Sony' },
    { prompt: 'Sony Walkman portable cassette player or Discman CD player', label: 'Sony Walkman / Discman', query: 'Sony Walkman cassette player', brand: 'Sony' },
    { prompt: 'Apple iPod Classic click-wheel portable music player', label: 'Apple iPod Classic', query: 'Apple iPod Classic', brand: 'Apple' },
    { prompt: 'vintage vinyl record LP album or stereo turntable', label: 'Vinyl / Vintage Audio', query: 'vintage vinyl record turntable' },
  ],
  Collectibles: [
    { prompt: 'vintage patterned Pyrex milk glass mixing bowl', label: 'Vintage Pyrex Bowl', query: 'vintage Pyrex mixing bowl', brand: 'Pyrex' },
    { prompt: 'Le Creuset enameled cast iron Dutch oven pot', label: 'Le Creuset Cast Iron', query: 'Le Creuset Dutch oven', brand: 'Le Creuset' },
    { prompt: 'CorningWare white floral casserole baking dish', label: 'Vintage CorningWare', query: 'vintage CorningWare dish', brand: 'CorningWare' },
    { prompt: 'vintage collectible action figure LEGO or retro toy', label: 'Vintage Collectible Toy', query: 'vintage collectible toy' },
    { prompt: 'vintage stoneware ceramic mug or glassware', label: 'Vintage Ceramic / Glassware', query: 'vintage ceramic stoneware' },
  ],
};

// Built-in US FTC RN# & Thrift Brand Intelligence Database
const BRAND_PROFILES: BrandProfile[] = [
  {
    brand: 'Carhartt',
    rns: ['14806'],
    aliases: ['carhartt', 'detroit jacket', 'j97', 'j01', 'santa fe', 'active jacket', 'chore coat'],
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
    aliases: ['patagonia', 'synchilla', 'snap-t', 'retro-x', 'baggies', 'nano puff', 'better sweater'],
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
    aliases: ['nike', 'acg', 'jordan', 'air jordan', 'swoosh', 'sb dunk', 'air max'],
    category: 'Footwear',
    defaultMaterial: 'Heavyweight Cotton Fleece / Leather',
    fmvLow: 35,
    fmvMedian: 68,
    fmvHigh: 165,
    str: 62,
    soldCount: 62,
    activeCount: 38,
    redFlags: [
      'Look for 90s silver/grey tag, white Made in USA tag, vintage ACG, or Jordan style SKU on size tag.',
      'Check midsole separation and foam crumbling on pre-2012 sneakers.',
    ],
  },
  {
    brand: 'New Balance',
    rns: ['96937'],
    aliases: ['new balance', '990v', '990', '992', '993', '550', '2002r'],
    category: 'Footwear',
    defaultMaterial: 'Pigskin Suede & Mesh',
    fmvLow: 48,
    fmvMedian: 85,
    fmvHigh: 165,
    str: 68,
    soldCount: 54,
    activeCount: 25,
    redFlags: [
      'Made in USA / Made in England 990/992/993 pairs command significantly higher resale.',
      'Inspect heel collar lining and Encap midsole paint for cracking.',
    ],
  },
  {
    brand: 'Adidas',
    rns: ['88387'],
    aliases: ['adidas', 'samba', 'gazelle', 'spezial', 'trefoil'],
    category: 'Footwear',
    defaultMaterial: 'Leather / Suede & Gum Rubber',
    fmvLow: 34,
    fmvMedian: 62,
    fmvHigh: 115,
    str: 64,
    soldCount: 50,
    activeCount: 28,
    redFlags: [
      'Check tongue style ART code to verify exact colorway and release year.',
    ],
  },
  {
    brand: 'Red Wing',
    rns: [],
    aliases: ['red wing', 'iron ranger', 'moc toe', 'irish setter'],
    category: 'Footwear',
    defaultMaterial: 'Oil-Tanned Leather & Goodyear Welt',
    fmvLow: 95,
    fmvMedian: 165,
    fmvHigh: 265,
    str: 74,
    soldCount: 38,
    activeCount: 13,
    redFlags: [
      'Read inside tongue stamp for style # (e.g., 875, 8111, 1907) and confirm Made in USA.',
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
    aliases: ['coach', 'glovetanned', 'creed', 'soho', 'ergo', 'willis', 'station bag'],
    category: 'Accessories',
    defaultMaterial: 'Glovetanned Full-Grain Cowhide Leather',
    fmvLow: 55,
    fmvMedian: 110,
    fmvHigh: 235,
    str: 66,
    soldCount: 46,
    activeCount: 24,
    redFlags: [
      'Read the embossed interior leather creed serial number; vintage unlined leather far outperforms outlet canvas.',
    ],
  },
  {
    brand: 'Dooney & Bourke',
    rns: [],
    aliases: ['dooney', 'all-weather leather', 'dooney & bourke'],
    category: 'Accessories',
    defaultMaterial: 'Pebbled All-Weather Leather',
    fmvLow: 38,
    fmvMedian: 68,
    fmvHigh: 135,
    str: 58,
    soldCount: 34,
    activeCount: 25,
    redFlags: [
      'Verify stitched red/white/blue Made in USA fabric serial tag inside.',
    ],
  },
  {
    brand: 'Nintendo',
    rns: [],
    aliases: ['nintendo', 'n64', 'gamecube', 'game boy', 'gameboy', 'snes', 'wii', '3ds', 'nus-005'],
    category: 'Games',
    defaultMaterial: 'OEM Injection-Molded ABS & PCB',
    fmvLow: 35,
    fmvMedian: 68,
    fmvHigh: 150,
    str: 77,
    soldCount: 66,
    activeCount: 20,
    redFlags: [
      'Verify embossed Nintendo molding and clean battery/cartridge contacts.',
    ],
  },
  {
    brand: 'Sony',
    rns: [],
    aliases: ['sony', 'walkman', 'cybershot', 'cyber-shot', 'handycam', 'mdr', 'discman', 'playstation'],
    category: 'Audio',
    defaultMaterial: 'Anodized Aluminum / Electronics',
    fmvLow: 45,
    fmvMedian: 98,
    fmvHigh: 220,
    str: 69,
    soldCount: 35,
    activeCount: 16,
    redFlags: [
      'Always open the battery compartment to check for alkaline acid corrosion.',
    ],
  },
  {
    brand: 'Canon',
    rns: [],
    aliases: ['canon', 'ae-1', 'powershot', 'elph', 'ixus', 'sure shot'],
    category: 'Audio',
    defaultMaterial: 'Metal Body / Optical Glass Lens',
    fmvLow: 55,
    fmvMedian: 125,
    fmvHigh: 265,
    str: 74,
    soldCount: 41,
    activeCount: 14,
    redFlags: [
      'Check battery door, lens fungus/haze, and shutter actuation before purchasing.',
    ],
  },
  {
    brand: 'Pyrex',
    rns: [],
    aliases: ['pyrex', 'corningware', 'corning', 'butterprint', 'gooseberry', 'pink daisy'],
    category: 'Collectibles',
    defaultMaterial: 'Vintage Opal Milk Glass',
    fmvLow: 30,
    fmvMedian: 68,
    fmvHigh: 165,
    str: 67,
    soldCount: 42,
    activeCount: 21,
    redFlags: [
      'Check gloss under bright light—dishwasher-dulled (DWD) finishes drop value by 50%+.',
    ],
  },
  {
    brand: 'Le Creuset',
    rns: [],
    aliases: ['le creuset', 'staub', 'dutch oven'],
    category: 'Collectibles',
    defaultMaterial: 'Enameled Cast Iron (Made in France)',
    fmvLow: 95,
    fmvMedian: 175,
    fmvHigh: 310,
    str: 75,
    soldCount: 36,
    activeCount: 12,
    redFlags: [
      'Inspect interior bottom enamel closely—chips or crazing cracks make it unsafe to cook in.',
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
    brand: 'Seiko',
    rns: [],
    aliases: ['seiko', 'skx', 'presage', 'casio', 'g-shock'],
    category: 'Accessories',
    defaultMaterial: 'Stainless Steel / Automatic Movement',
    fmvLow: 55,
    fmvMedian: 125,
    fmvHigh: 295,
    str: 69,
    soldCount: 38,
    activeCount: 17,
    redFlags: [
      'Check caseback caliber code (e.g., 7S26-0020) and verify smooth crown setting.',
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
let cachedMobileNet: {
  classify: (
    img: HTMLImageElement,
    topk?: number
  ) => Promise<Array<{ className: string; probability: number }>>;
} | null = null;
let cachedClipClassifier:
  | ((image: string, labels: string[]) => Promise<Array<{ label: string; score: number }>>)
  | null = null;
let prewarmStarted = false;

export function prewarmOnDeviceLens(): void {
  if (prewarmStarted || typeof window === 'undefined') return;
  prewarmStarted = true;
  // Server-side /api/lens handles CLIP recognition cleanly without mobile WASM downloads;
  // browser TFJS/CLIP models only lazy-load if the device is offline.
}

function loadHtmlImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decode failed'));
    img.src = dataUrl;
  });
}

// On-Device MobileNet v2 (1,000 real-world visual object classes — fast ~250ms)
async function runMobileNet(
  dataUrl: string,
  onProgress?: (msg: string) => void
): Promise<Array<{ label: string; score: number }>> {
  try {
    if (!cachedMobileNet) {
      onProgress?.('Loading on-device visual recognizer…');
      await import('@tensorflow/tfjs');
      const mobilenet = await import('@tensorflow-models/mobilenet');
      cachedMobileNet = await mobilenet.load({ version: 2, alpha: 1.0 });
    }
    const imgEl = await loadHtmlImage(dataUrl);
    const preds = await cachedMobileNet.classify(imgEl, 4);
    return preds.map((p) => ({
      label: p.className.split(',')[0].trim(),
      score: p.probability,
    }));
  } catch {
    return [];
  }
}

// On-Device Two-Stage OpenAI CLIP Zero-Shot Vision (@huggingface/transformers)
async function ensureClipPipeline(onProgress?: (msg: string) => void) {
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
  return cachedClipClassifier;
}

async function runTwoStageClip(
  dataUrl: string,
  onProgress?: (msg: string) => void
): Promise<{
  stage1: Array<{ prompt: ClipThriftPrompt; score: number }>;
  stage2?: { match: Stage2RefinementPrompt; score: number };
}> {
  try {
    const clip = await ensureClipPipeline(onProgress);
    onProgress?.('Matching photo against 52 thrift & vintage visual classes…');

    const labels = CLIP_THRIFT_PROMPTS.map((p) => p.prompt);
    const rawOut = await Promise.race([
      clip(dataUrl, labels),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('CLIP timeout')), 24000)),
    ]);

    const stage1 = rawOut
      .slice(0, 4)
      .map((item) => {
        const matched = CLIP_THRIFT_PROMPTS.find((p) => p.prompt === item.label);
        return matched ? { prompt: matched, score: item.score } : null;
      })
      .filter((x): x is { prompt: ClipThriftPrompt; score: number } => Boolean(x));

    // Stage 2: Focused brand & silhouette pass for the detected category
    const topCategory = stage1[0]?.prompt.category;
    const stage2List = topCategory ? STAGE2_REFINEMENTS[topCategory] : undefined;
    let stage2: { match: Stage2RefinementPrompt; score: number } | undefined;

    if (stage2List && stage1[0] && stage1[0].score >= 0.14) {
      onProgress?.(`Refining ${topCategory.toLowerCase()} brand & silhouette…`);
      const s2Out = await Promise.race([
        clip(
          dataUrl,
          stage2List.map((s) => s.prompt)
        ),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('CLIP S2 timeout')), 12000)),
      ]);
      const best = s2Out[0];
      const matchedS2 = best ? stage2List.find((s) => s.prompt === best.label) : undefined;
      if (matchedS2 && best.score >= 0.32 && matchedS2.brand) {
        stage2 = { match: matchedS2, score: best.score };
      }
    }

    return { stage1, stage2 };
  } catch {
    return { stage1: [] };
  }
}

// Dominant color extraction from center crop of front photo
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

// On-device OCR (runs on tag/detail photos, or on front photo when no tag photo is provided to catch visible logos/titles!)
async function runSmartOcr(images: string[], onProgress?: (msg: string) => void): Promise<string> {
  if (!images.length) return '';
  try {
    onProgress?.('Reading visible logos, model numbers & tags…');
    const Tesseract = await import('tesseract.js');
    const snippets: string[] = [];
    for (let i = 0; i < images.length; i++) {
      const res = await Promise.race([
        Tesseract.recognize(images[i], 'eng'),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 9000)),
      ]);
      const cleaned = (res?.data?.text || '')
        .replace(/[^a-zA-Z0-9#/%&'.\-\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length >= 3) snippets.push(cleaned);
    }
    return snippets.join(' | ');
  } catch {
    return '';
  }
}

// Fetch REAL LIVE SOLD COMPS + THUMBNAILS + TRUE STR from zero-API-key /api/web-comps endpoint
export async function fetchLiveWebComps(
  query: string,
  fallbackQuery?: string
): Promise<{
  found: boolean;
  query?: string;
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
      body: JSON.stringify({ query, fallbackQuery }),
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

// Filter out random rotated-logo gibberish OCR (e.g. "a NEL ws 7 ee a E134")
function sanitizeReadableOcr(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9#/%&'.\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (/\b(?:RN|WPL)\s*#?:?\s*\d{4,6}\b/i.test(cleaned)) return cleaned;
  const words = cleaned.split(/\s+/);
  const meaningfulWords = words.filter((w) => {
    const letters = w.replace(/[^a-zA-Z]/g, '');
    if (letters.length < 3) return false;
    const hasVowel = /[aeiouyAEIOUY]/.test(letters);
    return hasVowel;
  });
  if (meaningfulWords.length < 2 && !BRAND_PROFILES.some((b) => b.aliases.some((a) => cleaned.toLowerCase().includes(a)))) {
    return '';
  }
  return cleaned;
}

// Call Free Server-Side 3-Pass OpenAI CLIP Lens (/api/lens — zero API key, works reliably on iPhone Safari!)
interface ServerClipResponse {
  ok?: boolean;
  topMatches?: Array<{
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

async function fetchServerClipLens(
  dataUrl: string,
  onProgress?: (msg: string) => void
): Promise<ServerClipResponse | null> {
  try {
    onProgress?.('Identifying item, brand & color with OpenAI CLIP Lens…');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const res = await fetch('/api/lens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataUrl }),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const data = (await res.json()) as ServerClipResponse;
      return data?.ok && Array.isArray(data.topMatches) && data.topMatches.length > 0 ? data : null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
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
  const tagOcrTargets: string[] = [];
  if (!noTag && photos.tag) tagOcrTargets.push(photos.tag);
  if (photos.detail) tagOcrTargets.push(photos.detail);

  // 1. Try fast free Server-Side 3-Pass OpenAI CLIP (/api/lens) + Tag OCR in parallel!
  //    (Works on iPhone Safari without 150MB mobile WASM crashes; zero API key!)
  const [serverClip, tagOcrRaw] = await Promise.all([
    primaryPhoto ? fetchServerClipLens(primaryPhoto, onProgress) : Promise.resolve(null),
    runSmartOcr(tagOcrTargets, onProgress),
  ]);

  let detectedColor: string | undefined = serverClip?.detectedColor;
  let mobileNetPreds: Array<{ label: string; score: number }> = [];
  let clipPreds: Array<{ prompt: ClipThriftPrompt; score: number }> = [];
  let stage2: { match: Stage2RefinementPrompt; score: number } | undefined;
  let ocrRaw = sanitizeReadableOcr(tagOcrRaw);

  // 2. If offline or /api/lens unavailable, gracefully fall back to in-browser CLIP + MobileNet + color
  if (!serverClip && primaryPhoto) {
    const [fallbackColor, mnPreds, browserClip] = await Promise.all([
      extractDominantColor(primaryPhoto),
      runMobileNet(primaryPhoto, onProgress),
      runTwoStageClip(primaryPhoto, onProgress),
    ]);
    detectedColor = fallbackColor;
    mobileNetPreds = mnPreds;
    clipPreds = browserClip.stage1;
    stage2 = browserClip.stage2;
  }

  const serverTop = serverClip?.topMatches?.[0];
  const topClip = clipPreds[0];
  const topMobile = mobileNetPreds[0];

  // Build tappable alternative visual matches so user can refine with 1 tap
  const visualMatches: VisualMatchOption[] = [];
  const seenLabels = new Set<string>();

  if (serverClip?.topMatches?.length) {
    for (const m of serverClip.topMatches.slice(0, 3)) {
      const key = m.label.toLowerCase();
      if (m.confidence >= 4 && !seenLabels.has(key)) {
        seenLabels.add(key);
        visualMatches.push({
          label: m.label,
          query: m.query,
          confidence: m.confidence,
          category: m.category,
        });
      }
    }
  } else {
    if (stage2) {
      seenLabels.add(stage2.match.label.toLowerCase());
      visualMatches.push({
        label: stage2.match.label,
        query: stage2.match.query,
        confidence: Math.round(stage2.score * 100),
        category: topClip?.prompt.category,
      });
    }

    clipPreds.slice(0, 3).forEach((c) => {
      const key = c.prompt.label.toLowerCase();
      if (c.score >= 0.06 && !seenLabels.has(key)) {
        seenLabels.add(key);
        visualMatches.push({
          label: c.prompt.label,
          query: c.prompt.query,
          confidence: Math.round(c.score * 100),
          category: c.prompt.category,
        });
      }
    });

    mobileNetPreds.slice(0, 2).forEach((m) => {
      const key = m.label.toLowerCase();
      if (m.score >= 0.14 && !seenLabels.has(key) && visualMatches.length < 4) {
        seenLabels.add(key);
        visualMatches.push({
          label: m.label,
          query: m.label,
          confidence: Math.round(m.score * 100),
        });
      }
    });
  }

  const visualDetections = visualMatches.slice(0, 3).map((m) => `${m.label} (${m.confidence}%)`);

  // Combine user hint + Tag OCR text + RN# lookup + CLIP Brand Logo recognition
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
  if (!matchedProfile && serverClip?.detectedBrand) {
    matchedProfile = BRAND_PROFILES.find(
      (b) => b.brand.toLowerCase() === serverClip.detectedBrand!.toLowerCase()
    );
  }
  if (!matchedProfile && serverTop?.brandHint && serverTop.confidence >= 30) {
    matchedProfile = BRAND_PROFILES.find(
      (b) => b.brand.toLowerCase() === serverTop.brandHint!.toLowerCase()
    );
  }
  if (!matchedProfile && stage2?.match.brand) {
    matchedProfile = BRAND_PROFILES.find(
      (b) => b.brand.toLowerCase() === stage2.match.brand!.toLowerCase()
    );
  }
  if (!matchedProfile && topClip?.prompt.brandHint && topClip.score >= 0.35) {
    matchedProfile = BRAND_PROFILES.find(
      (b) => b.brand.toLowerCase() === topClip.prompt.brandHint!.toLowerCase()
    );
  }

  // Origin detection from OCR/Hint
  const originMatch = combinedText.match(
    /\bmade\s+in\s+(u\.?s\.?a\.?|united\s+states|japan|italy|england|scotland|canada|france)\b/i
  );
  const originLabel = originMatch ? `Made in ${originMatch[1].toUpperCase()}` : null;

  // Build sharpest primary search query + safe broad fallback query
  const cleanHint = queryHint.trim();
  const visualQuery =
    serverTop?.query ||
    stage2?.match.query ||
    (topClip && topClip.score >= 0.1
      ? topClip.prompt.query
      : topMobile && topMobile.score >= 0.14
      ? topMobile.label
      : 'vintage thrift item');

  const bestSearchQuery = cleanHint
    ? `${cleanHint}${originLabel ? ` ${originLabel}` : ''}`.trim()
    : matchedProfile && !visualQuery.toLowerCase().includes(matchedProfile.brand.toLowerCase())
    ? `${matchedProfile.brand} ${serverTop?.fallbackQuery || topClip?.prompt.fallbackQuery || topMobile?.label || matchedProfile.category}`
        .replace(/\s+/g, ' ')
        .trim()
    : visualQuery;

  const fallbackSearchQuery =
    serverTop?.fallbackQuery ||
    topClip?.prompt.fallbackQuery ||
    (matchedProfile ? `${matchedProfile.brand} ${matchedProfile.category}` : topMobile?.label || bestSearchQuery);

  // Compare directly against REAL LIVE WEB SOLD LISTINGS + THUMBNAILS (Zero API Key!)
  onProgress?.(`Comparing "${bestSearchQuery}" against live sold web comps…`);
  const liveWeb = await fetchLiveWebComps(bestSearchQuery, fallbackSearchQuery);

  const brand =
    matchedProfile?.brand ||
    serverClip?.detectedBrand ||
    serverTop?.brandHint ||
    stage2?.match.brand ||
    topClip?.prompt.brandHint ||
    liveWeb?.topBrand ||
    (cleanHint ? cleanHint.split(/\s+/).slice(0, 2).join(' ') : 'Visually Identified');

  const category = serverTop?.category || matchedProfile?.category || topClip?.prompt.category || 'Apparel';
  const material =
    serverTop?.material ||
    stage2?.match.material ||
    matchedProfile?.defaultMaterial ||
    topClip?.prompt.material ||
    'Inspect care label';

  const coreTitle =
    serverTop?.label || stage2?.match.label || topClip?.prompt.label || topMobile?.label || 'Scanned Thrift Item';
  const displayTitle = cleanHint
    ? cleanHint
    : matchedProfile && !coreTitle.toLowerCase().includes(matchedProfile.brand.toLowerCase())
    ? `${detectedColor ? `${detectedColor} ` : ''}${matchedProfile.brand} ${coreTitle}`.trim()
    : `${detectedColor ? `${detectedColor} ` : ''}${coreTitle}`.trim();

  // Use REAL LIVE WEB SOLD PRICES + TRUE STR when available; fallback locally if offline
  const hasLiveWeb = Boolean(liveWeb?.found && liveWeb.comps && liveWeb.comps.length > 0);

  const fmvLow = hasLiveWeb
    ? liveWeb!.fmvLow!
    : serverTop?.fmvLow ?? matchedProfile?.fmvLow ?? topClip?.prompt.fmvLow ?? 18;
  const fmvMedian = hasLiveWeb
    ? liveWeb!.fmvMedian!
    : serverTop?.fmvMedian ?? matchedProfile?.fmvMedian ?? topClip?.prompt.fmvMedian ?? 36;
  const fmvHigh = hasLiveWeb
    ? liveWeb!.fmvHigh!
    : serverTop?.fmvHigh ?? matchedProfile?.fmvHigh ?? topClip?.prompt.fmvHigh ?? 60;

  const estimatedSoldCount = hasLiveWeb
    ? liveWeb!.soldCount!
    : matchedProfile?.soldCount ?? 22;
  const estimatedActiveCount = hasLiveWeb
    ? liveWeb!.activeCount!
    : matchedProfile?.activeCount ?? 24;
  const estimatedStr = hasLiveWeb
    ? liveWeb!.estimatedStr!
    : serverTop?.str ?? matchedProfile?.str ?? topClip?.prompt.str ?? 46;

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

  const query2 =
    detectedColor && !bestSearchQuery.toLowerCase().includes(detectedColor.toLowerCase())
      ? `${detectedColor} ${bestSearchQuery}`.trim()
      : fallbackSearchQuery;

  const query3 = detectedRn
    ? `RN ${detectedRn} ${brand}`.trim()
    : visualMatches[1]?.query || `${bestSearchQuery} vintage`;

  const searchQueries = Array.from(
    new Set([liveWeb?.query || bestSearchQuery, query2, query3].filter(Boolean))
  ).slice(0, 3);
  while (searchQueries.length < 3) {
    searchQueries.push(`${displayTitle} pre-owned`);
  }

  const redFlags = matchedProfile
    ? [...matchedProfile.redFlags]
    : [
        'Verify exact brand tag, model code, and hardware markings before purchasing.',
        'Check stitching, zippers (YKK/Talon/RiRi), and condition under bright store light.',
        'Compare your item visually against the sold comp photos below and check eBay Sold.',
      ];

  if (noTag) {
    redFlags.unshift(
      'No-Tag mode active: missing brand/care tags cut buyer trust ~25%—photograph seams, hardware, and flat measurements.'
    );
  }
  if (detectedRn) {
    redFlags.push(`Tag OCR detected RN# ${detectedRn}${matchedProfile ? ` (${matchedProfile.brand})` : ''}.`);
  }

  const modelEra =
    [
      visualDetections[0] ? `Lens: ${visualDetections[0]}` : null,
      serverClip?.detectedBrand ? `Brand match: ${serverClip.detectedBrand} (${serverClip.brandConfidence}%)` : null,
      detectedColor ? `${detectedColor} tone` : null,
      detectedRn ? `RN# ${detectedRn}` : null,
      originLabel,
    ]
      .filter(Boolean)
      .join(' · ') || 'OpenAI CLIP Visual Lens';

  const verdictReasoning = hasLiveWeb
    ? `CLIP Lens identified "${displayTitle}" and matched ${estimatedSoldCount.toLocaleString()} live sold vs ${estimatedActiveCount.toLocaleString()} active listings (median $${fmvMedian.toFixed(0)}, ${estimatedStr}% live STR).`
    : `CLIP Lens identified "${displayTitle}" (${estimatedStr}% est. STR). Tap eBay Sold below to confirm live comps.`;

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
    visualMatches,
    liveQueryUsed: liveWeb?.query || bestSearchQuery,
    disclaimer: VERIFICATION_DISCLAIMER,
    defaultRack: rackPrice,
    ocrExcerpt: ocrRaw ? ocrRaw.slice(0, 140) : undefined,
    detectedColor,
    detectedRn,
  };
}
