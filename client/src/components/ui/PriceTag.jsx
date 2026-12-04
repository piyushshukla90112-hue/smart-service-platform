import React from 'react';
import { formatPrice } from '../../utils/currencyFormatter';

export const PriceTag = ({ amount, suffix = '', className = '' }) => (
  <span className={`font-display font-bold tabular-nums ${className}`}>
    {formatPrice(amount)}
    {suffix ? <span className="text-xs font-normal text-slate-400 ml-1">{suffix}</span> : null}
  </span>
);
