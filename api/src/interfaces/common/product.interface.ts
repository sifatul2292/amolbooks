import { Author } from './author.interface';

export interface Product {
  _id?: string;
  name: string;
  slug?: string;
  color?: any;
  size?: any;
  description?: string;
  language?: string;
  country?: string;
  url?: string;
  isbn?: string;
  barcodes?: string[];
  pdfFile?: string;
  edition?: string;
  nameEn?: string;
  shortDescription?: string;
  featureTitle?: string;
  costPrice?: number;
  salePrice: number;
  hasTax?: boolean;
  tax?: number;
  sku: string;
  stock?: number | null;
  lowStockThreshold?: number | null;
  emiMonth?: number[];
  threeMonth?: number;
  emiAmount?: number;
  sixMonth?: number;
  twelveMonth?: number;
  discountType?: number;
  discountAmount?: number;
  images?: string[];
  trackQuantity?: boolean;
  quantity?: number;
  cartLimit?: number;
  totalPages?: number | any;
  currentVersion?: string;
  publishEditionDate?: string;
  publishedDate?: Date;
  translatorName?: [string];
  category?: CatalogInfo;
  subCategory?: CatalogInfo;
  brand?: CatalogInfo;
  publisher?: CatalogInfo;
  author?: Author[] | any;
  tags?: string[];
  status?: string;
  isPreOrder?: boolean;
  bookFairBestseller?: {
    isEnabled?: boolean;
    priority?: number;
    category?: CatalogInfo;
  };

  // Seo
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  // Point
  earnPoint?: boolean;
  pointType?: number;
  pointValue?: number;
  redeemPoint?: boolean;
  redeemType?: number;
  redeemValue?: number;
  // Discount Date Time
  discountStartDateTime?: Date;
  discountEndDateTime?: Date;
  createdAt?: Date;
  updatedAt?: Date;
  select?: boolean;
}

interface CatalogInfo {
  _id: string;
  name: string;
  slug: string;
}
