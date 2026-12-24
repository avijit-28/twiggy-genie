import React from 'react';

export function VegMark({ dietClass }: { dietClass: 'veg' | 'egg' | 'nonveg' }) {
  const color =
    dietClass === 'veg'
      ? 'border-[#1E8E4A] text-[#1E8E4A]'
      : dietClass === 'egg'
        ? 'border-amber-600 text-amber-600'
        : 'border-red-600 text-red-600';

  const dot =
    dietClass === 'veg'
      ? 'bg-[#1E8E4A]'
      : dietClass === 'egg'
        ? 'bg-amber-600'
        : 'bg-red-600';

  return (
    <span
      title={dietClass}
      className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border-[1.5px] shrink-0 ${color}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
    </span>
  );
}
