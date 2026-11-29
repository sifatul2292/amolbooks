export interface Publisher {
  _id?: string;
  name?: string;
  nameEn?: string;
  slug?: string;
  image?: string;
  wholesaleDiscountPercent?: number | null;
  description?: string;
  createdAt?: Date;
  updatedAt?: Date;
}
