import React, { useState } from 'react';
import { getCategoryPlaceholder } from '../../styles/theme';

export const ServiceImage = ({
  src,
  alt = 'Service photo',
  categorySlug = '',
  categoryName = '',
  title = '',
  className = '',
}) => {
  const placeholder = getCategoryPlaceholder(categorySlug, categoryName, title || alt);
  const [failedSrc, setFailedSrc] = useState('');
  const imgSrc = !src || failedSrc === src ? placeholder : src;

  return (
    <img
      src={imgSrc}
      alt={alt || title || 'Service image'}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (src && failedSrc !== src) {
          setFailedSrc(src);
        }
      }}
      className={className}
    />
  );
};
