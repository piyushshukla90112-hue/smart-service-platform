import React from 'react';
import {
  Scissors,
  Wrench,
  Sparkles,
  Zap,
  GraduationCap,
  Tv,
  Car,
  Trees,
  Camera,
  Heart,
  Grid,
} from 'lucide-react';

export const CategoryIcon = ({ name, className = 'w-5 h-5' }) => {
  switch (name) {
    case 'Scissors':
      return <Scissors className={className} />;
    case 'Wrench':
      return <Wrench className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'Zap':
      return <Zap className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Tv':
      return <Tv className={className} />;
    case 'Car':
      return <Car className={className} />;
    case 'Trees':
      return <Trees className={className} />;
    case 'Camera':
      return <Camera className={className} />;
    case 'Heart':
      return <Heart className={className} />;
    default:
      return <Grid className={className} />;
  }
};
