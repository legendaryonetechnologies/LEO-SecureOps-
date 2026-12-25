import React, { useState } from 'react';
import { Shield } from 'lucide-react';
import { FALLBACK_LOGO_URL } from '../../data/seedData';

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, className = '' }) => {
  const [src, setSrc] = useState<string>('/logo.png');
  const [failed, setFailed] = useState(false);

  const handleError = () => {
    if (src === '/logo.png') {
      setSrc(FALLBACK_LOGO_URL);
    } else {
      setFailed(true);
    }
  };

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg bg-accent-600 text-white font-bold ${
          compact ? 'w-8 h-8' : 'w-9 h-9'
        } ${className}`}
        aria-label="Legendary One logo"
      >
        <Shield className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt="Legendary One"
      onError={handleError}
      className={`object-contain rounded ${compact ? 'w-8 h-8' : 'w-9 h-9'} ${className}`}
    />
  );
};
