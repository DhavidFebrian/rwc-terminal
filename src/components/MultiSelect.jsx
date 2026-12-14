import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, X } from 'lucide-react';

export default function MultiSelect({ label, options = [], selected = [], onChange, placeholder = 'Pilih...' }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = options.filter((o) =>
    o.label.toLowerCase().includes(query.toLowerCase())
  );

  const toggle = (val) => {
    if (selected.includes(val)) {
      onChange(selected.filter((v) => v !== val));
    } else {
      onChange([...selected, val]);
    }
  };

  const selectedLabels = options
    .filter((o) => selected.includes(o.value))
    .map((o) => o.label);

  return (
    <div className="relative" ref={ref}>
      {label && (
        <label className="block text-[11px] font-medium text-zinc-400 mb-1">{label}</label>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full h-9 px-2.5 rounded-lg bg-[#0B0D12] border border-white/[0.08] hover:border-white/[0.18] focus:border-amber-400/50 flex items-center justify-between text-xs text-left transition-colors"
      >
        <span className={`truncate ${selectedLabels.length ? 'text-zinc-100' : 'text-zinc-500'}`}>
          {selectedLabels.length === 0
            ? placeholder
            : selectedLabels.length <= 2
            ? selectedLabels.join(', ')
            : `${selectedLabels.length} dipilih`}
        </span>
        <div className="flex items-center gap-1 shrink-0 ml-1">
          {selected.length > 0 && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
              }}
              className="p-0.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 bg-[#161A26] border border-white/10 rounded-xl shadow-2xl z-50 overflow-hidden">
          {options.length > 6 && (
            <div className="p-1.5 border-b border-white/[0.06]">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari..."
                className="w-full h-7 px-2 text-xs bg-[#0B0D12] border border-white/[0.08] rounded-md text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-400/40"
              />
            </div>
          )}
          <div className="max-h-52 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-zinc-500 text-center">Tidak ditemukan</div>
            ) : (
              filtered.map((opt) => {
                const isSelected = selected.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggle(opt.value)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                      isSelected
                        ? 'bg-amber-400/15 text-amber-200 font-medium'
                        : 'text-zinc-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="truncate capitalize">{opt.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
