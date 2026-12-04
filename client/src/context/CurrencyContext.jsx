import React, { createContext, useContext } from 'react';
import { formatPrice as formatPriceUtil } from '../utils/currencyFormatter';

const CurrencyContext = createContext({
  currency: 'INR',
  currencySymbol: '₹',
  formatPrice: formatPriceUtil,
});

export const CurrencyProvider = ({ children }) => {
  const formatPrice = (amount) => formatPriceUtil(amount);

  return (
    <CurrencyContext.Provider value={{ currency: 'INR', currencySymbol: '₹', formatPrice }}>
      {children}
    </CurrencyContext.Provider>
  );
};

export const useCurrency = () => useContext(CurrencyContext);
