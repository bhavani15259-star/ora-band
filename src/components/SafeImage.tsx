import React, { useState } from 'react';
import { Icon } from './Icon';

interface SafeImageProps {
  src?: string;
  alt: string;
  fallbackIcon: string;
  className?: string;
  iconSizeClass?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  fallbackIcon,
  className = '',
  iconSizeClass = 'text-[40px]',
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`bg-surface-container border border-outline-variant flex items-center justify-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Icon name={fallbackIcon} className={`${iconSizeClass} text-on-surface-variant`} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover border border-outline-variant bg-surface-container ${className}`}
    />
  );
};
