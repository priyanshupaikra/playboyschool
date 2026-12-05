import React from 'react';
import { Icon } from './Icon';

interface AllergyBadgeProps {
  allergens: string[];
}

export function AllergyBadge({ allergens }: AllergyBadgeProps) {
  if (!allergens || allergens.length === 0) return null;

  return (
    <span
      role="alert"
      className="inline-flex items-center gap-1 rounded-full bg-allergy px-2.5 py-0.5 text-xs font-medium text-white select-none"
    >
      <Icon name="warning" size={14} filled />
      <span>Allergy: {allergens.join(', ')}</span>
    </span>
  );
}
