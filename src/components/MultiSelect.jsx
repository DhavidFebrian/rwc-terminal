import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, X } from 'lucide-react';

export default function MultiSelect({ label, options = [], selected = [], onChange, placeholder = 'Pilih...' }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = options.filter((o) =>
    String(o.label || '').toLowerCase().includes(query.toLowerCase())
  );

  const toggle = (val) => {
    if (selected.includes(val)) {
      onChange(selected.filter((v) => v !== val));
    } else {
      onChange([...selected, val]);
    }
    // Keep focus so user can continue typing or selecting immediately
    inputRef.current?.focus();
  };

  const selectedLabels = options
    .filter((o) => selected.includes(o.value))
    .map((o) => o.label);

  const displaySummary =
    selectedLabels.length === 0
      ? placeholder
      : selectedLabels.length <= 2
      ? selectedLabels.join(', ')
      : `${selectedLabels.length} dipilih`;

  return (
    <div className="relative" ref={ref}>
      {label && (
        <label className="block text-[11px] font-medium text-zinc-400 mb-1">{label}</label>
      )}
      <div
        onClick={() => {
          setOpen(true);
          inputRef.current?.focus();
        }}
        className={`w-full h-9 px-2.5 rounded-lg bg-[#0B0D12] border flex items-center justify-between text-xs cursor-text transition-colors ${
          open ? 'border-amber-400/60' : 'border-white/[0.08] hover:border-white/[0.18]'
        }`}
      >
        <input
          ref={inputRef}
          type="text"
          value={open ? query : ''}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            if (!open) setOpen(true);
            setQuery(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setQuery('');
              inputRef.current?.blur();
            }
          }}
          placeholder={displaySummary}
          className={`w-full bg-transparent border-0 outline-none text-xs truncate ${
            selectedLabels.length > 0 && !open
              ? 'placeholder:text-zinc-100'
              : selectedLabels.length > 0
              ? 'text-zinc-100 placeholder:text-amber-300/80'
              : 'text-zinc-100 placeholder:text-zinc-500'
          }`}
        />
        <div className="flex items-center gap-1 shrink-0 ml-1">
          {selected.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
                setQuery('');
              }}
              className="p-0.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
              title="Reset pilihan"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (open) {
                setOpen(false);
                setQuery('');
              } else {
                setOpen(true);
                inputRef.current?.focus();
              }
            }}
            className="text-zinc-400 hover:text-white"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 bg-[#161A26] border border-white/10 rounded-xl shadow-2xl z-50 overflow-hidden">
          <div className="max-h-56 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-zinc-500 text-center">Tidak ditemukan</div>
            ) : (
              filtered.map((opt) => {
                const isSelected = selected.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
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
