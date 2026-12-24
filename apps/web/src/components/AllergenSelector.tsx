import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { CANONICAL_ALLERGENS } from '../lib/api';

const CANONICAL_SET = new Set<string>(CANONICAL_ALLERGENS);

export function AllergenSelector({
  allergens,
  onChange,
}: {
  allergens: string[];
  onChange: (next: string[]) => void;
}) {
  const [customInput, setCustomInput] = useState('');

  function toggleAllergen(a: string) {
    onChange(
      allergens.includes(a) ? allergens.filter((item) => item !== a) : [...allergens, a],
    );
  }

  function addCustom() {
    const entries = customInput
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (entries.length === 0) return;

    const next = [...allergens];
    for (const entry of entries) {
      if (!next.includes(entry)) {
        next.push(entry);
      }
    }
    onChange(next);
    setCustomInput('');
  }

  const customItems = allergens.filter((a) => !CANONICAL_SET.has(a));

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-2">
        {CANONICAL_ALLERGENS.map((a) => {
          const selected = allergens.includes(a);
          const label = a.replace('_', ' ');
          return (
            <button
              key={a}
              type="button"
              onClick={() => toggleAllergen(a)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium border capitalize transition-colors ${
                selected
                  ? 'bg-[#F4600C] text-white border-[#F4600C]'
                  : 'bg-white text-[#1F1512] border-[#F0E3D8] hover:border-[#F4600C]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {customItems.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {customItems.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-full bg-[#1F1512] text-white px-3 py-1 text-xs font-medium"
            >
              <span>{item}</span>
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => toggleAllergen(item)}
                className="hover:opacity-80"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-2 pt-0.5">
        <input
          type="text"
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addCustom();
            }
          }}
          placeholder="Other allergen (e.g. kaju, paneer)..."
          className="flex-1 min-w-0 rounded-xl border border-[#F0E3D8] bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
        />
        <button
          type="button"
          onClick={addCustom}
          className="inline-flex items-center gap-1 rounded-xl border border-[#F0E3D8] bg-white px-3 py-2 text-xs font-semibold hover:border-[#F4600C] hover:text-[#F4600C] shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </div>
    </div>
  );
}
