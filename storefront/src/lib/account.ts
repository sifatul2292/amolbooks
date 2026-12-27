// The signed-in shopper's own data.
import api from '@/lib/api';
import type { Author, Product } from '@/types';

export interface UserProfile { _id: string; name?: string; username?: string; phoneNo?: string; email?: string; profileImg?: string }
export interface Address { _id: string; name?: string; phone?: string; address?: string; city?: string; addressType?: string; setDefaultAddress?: boolean }
export interface OrderLine { _id?: string; name?: string; slug?: string; image?: string; images?: string[]; quantity?: number; unitPrice?: number; salePrice?: number; isGift?: boolean }
export interface ShopperOrder {
  _id: string;
  orderId?: string;
  orderStatus?: number;
  subTotal?: number;
  grandTotal?: number;
  deliveryCharge?: number;
  discount?: number;
  productDiscount?: number;
  shippingAddress?: string;
  courierLink?: string;
  paymentType?: string;
  paymentStatus?: string;
  orderedItems?: OrderLine[];
  createdAt?: string;
}
export interface OwnReview { _id: string; product?: Pick<Product, '_id' | 'name' | 'slug' | 'images'>; review?: string; rating?: number; reply?: string; status?: boolean; createdAt?: string }
export interface Notice { _id: string; name?: string; description?: string; image?: string; createdAt?: string }

const list = <T>(raw: unknown): T[] => (Array.isArray(raw) ? raw : []);

export const getProfile = async (): Promise<UserProfile | null> => (await api.get('/user/logged-in-user-data')).data?.data ?? null;
export const getAddresses = async () => list<Address>((await api.get('/user/get-user-address')).data?.data);
export const getOwnReviews = async () => list<OwnReview>((await api.get('/review/get-Review-by-user')).data?.data);
/** Order id → the token of its review page. */
export const getReviewLinks = async () => new Map(list<{ order?: string; token?: string }>((await api.get('/order-review/mine')).data?.data)
  .filter((r) => r.order && r.token).map((r) => [r.order!, r.token!]));
export const getNextBooks = async () => list<Product>((await api.get('/order-review/mine/books')).data?.data);
export const getNotices = async () => list<Notice>((await api.post('/notification/get-all', {
  pagination: { pageSize: 30, currentPage: 0 }, sort: { createdAt: -1 }, select: { name: 1, description: 1, image: 1, createdAt: 1 },
})).data?.data);

export const ORDERS_PAGE = 10;
export async function getOrders(page: number): Promise<{ orders: ShopperOrder[]; total: number }> {
  const res = await api.post('/order/get-orders-by-user', {
    pagination: { pageSize: ORDERS_PAGE, currentPage: page },
    sort: { createdAt: -1 },
    select: { orderId: 1, orderStatus: 1, orderedItems: 1, subTotal: 1, grandTotal: 1, deliveryCharge: 1, discount: 1, productDiscount: 1, shippingAddress: 1, courierLink: 1, paymentType: 1, paymentStatus: 1, createdAt: 1 },
  });
  return { orders: list<ShopperOrder>(res.data?.data), total: res.data?.count || 0 };
}

export const followedAuthors = async () => list<Author>((await api.get('/user/get-followed-author-list')).data?.data);
export async function followAuthor(author: string, on: boolean): Promise<void> {
  const res = await api.post('/user/author-follow-unfollow', { author, type: on ? 'follow' : 'unfollow' });
  if (res.data?.success === false) throw new Error();
}
