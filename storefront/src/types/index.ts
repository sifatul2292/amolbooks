export interface Product {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  shortDescription?: string;
  images?: string[];
  showcaseImages?: string[];
  videoUrl?: string;
  price?: number;
  /** A special package standing in for a book on cards and in the cart. */
  isPackage?: boolean;
  nameEn?: string;
  isbn?: string;
  afterDiscountPrice?: number;
  tags?: Category[];
  salePrice?: number;
  discountAmount?: number;
  discountType?: number;
  stock?: number;
  quantity?: number;
  trackQuantity?: boolean;
  author?: Author[] | Author;
  publisher?: Publisher;
  category?: Category[] | Category;
  subCategory?: Category[] | Category;
  status?: string;
  createdAt?: string;
  previewPdfUrl?: string;
  pdfFile?: string;
  features?: string[];
  specifications?: Record<string, string>;
  edition?: string;
  totalPages?: number;
  /** Binding in the shop's own words, e.g. "হার্ডকভার". */
  currentVersion?: string | null;
  weight?: string;
  language?: string[] | string;
  country?: string;
  ratingAvr?: number;
  ratingCount?: number;
  ratingTotal?: number;
  totalSold?: number;
  ratingDetails?: { stars: number; count: number }[];
  reviews?: Review[];
  boughtTogether?: Product[];
  boughtTogetherProducts?: Product[];
  boughtTogetherTitle?: string;
  bundleDiscount?: number;
  tagline?: string;
  taglineEn?: string;
  badge?: string;
  dollarPrice?: number;
}

export interface Review {
  _id: string;
  user: {
    _id: string;
    name: string;
    profileImg?: string;
  };
  product: {
    _id: string;
    name: string;
    images?: string[];
    slug?: string;
  };
  rating: number;
  review: string;
  images?: string[];
  reviewDate?: string;
  createdAt?: string;
  status?: boolean;
  isReview?: boolean;
  reply?: string;
  replyDate?: string;
}

export interface Author {
  nameEn?: string;
  _id: string;
  name: string;
  slug?: string;
  image?: string | null;
  bio?: string;
  /** Bangla bio, edited in admin → Author. */
  description?: string | null;
  descriptionEn?: string | null;
}

export interface Publisher {
  _id: string;
  name: string;
  slug?: string;
  image?: string;
}

export interface Category {
  _id: string;
  name: string;
  slug?: string;
  image?: string;
}

export interface CartItem {
  _id: string;
  product: Product;
  quantity: number;
}

export interface User {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
}

export interface Order {
  _id: string;
  orderId: string;
  user: User;
  items: CartItem[];
  totalAmount: number;
  shippingCost: number;
  discount: number;
  status: string;
  shippingAddress: Address;
  paymentMethod: string;
  paymentStatus: string;
  createdAt: string;
}

export interface Address {
  name: string;
  phone: string;
  address: string;
  area?: string;
  city?: string;
}

export interface ShopInfo {
  siteName?: string;
  siteLogo?: string;
  navLogo?: string;
  footerLogo?: string;
  shortDescription?: string;
  addresses?: { type: number; value: string }[];
  phones?: { type: number; value: string }[];
  emails?: { type: number; value: string }[];
  socialLinks?: { type: number; value: string }[];
  facebook?: string;
  youtube?: string;
}

export interface Blog {
  _id: string;
  name: string;
  slug: string;
  shortDesc?: string;
  description?: string;
  authorName?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  image?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Page {
  _id: string;
  title: string;
  slug: string;
  content: string;
  status?: string;
}

export interface Tag {
  _id: string;
  name: string;
  slug?: string;
}

export interface WeightRule {
  fromGram: number;
  toGram: number;
  cost: number;
}

export interface ShippingCharge {
  _id?: string;
  deliveryInDhaka: number;
  deliveryOutsideDhaka: number;
  deliveryOutsideBD?: number;
  insideDhakaRules?: WeightRule[];
  outsideDhakaRules?: WeightRule[];
}

export interface SpecialPackage {
  _id: string;
  name: string;
  slug?: string;
  description?: string;
  image?: string;
  images?: string[];
  salePrice?: number;
  discountType?: number;
  discountAmount?: number;
  status?: string;
  products?: { product: Product; quantity?: number }[];
}

export interface GiftOffer {
  giftEnabled?: boolean;
  giftLabel?: string;
  giftMinAmount?: number;
  giftBuyXProductSlug?: string;
  giftBuyXQty?: number;
  giftProduct?: { _id: string; name: string; slug: string; image?: string };
  giftBookOffers?: { bookSlug: string; quantity: number; enabled: boolean }[];
}
