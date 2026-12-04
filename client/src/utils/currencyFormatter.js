// Central currency formatter — strictly Indian Rupee (INR, ₹), zero "$" anywhere.
export const formatPrice = (amount) => {
  const numericAmount = Number(amount) || 0;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(numericAmount);
  } catch {
    return `₹${numericAmount.toLocaleString('en-IN')}`;
  }
};
