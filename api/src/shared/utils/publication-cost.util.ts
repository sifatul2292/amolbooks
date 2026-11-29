// Work in cents and percentage basis points so JS and MongoDB round identically.
export function publicationCost(salePrice: any, discountPercent: number): number | undefined {
  if (salePrice === null || salePrice === undefined || salePrice === '' || typeof salePrice === 'boolean') return undefined;
  const price = Number(salePrice);
  if (!Number.isFinite(price) || price < 0) return undefined;
  return Math.round(Math.round(price * 100) * (10000 - Math.round(discountPercent * 100)) / 10000) / 100;
}

export function publicationCostExpression(discountPercent: number) {
  const roundPositive = (value: any) => ({ $floor: { $add: [value, 0.5] } });
  return {
    $divide: [roundPositive({
      $divide: [{ $multiply: [roundPositive({ $multiply: ['$salePrice', 100] }), 10000 - Math.round(discountPercent * 100)] }, 10000],
    }), 100],
  };
}
