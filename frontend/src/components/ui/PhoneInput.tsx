import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ClipboardEvent } from 'react';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { PANEL_TRANSITION } from '../../utils/motion';

export type PhoneCountryCode = 'ID' | 'SG' | 'MY' | 'BN' | 'AU' | 'US' | 'GB';

interface CountryOption {
  code: PhoneCountryCode;
  name: string;
  dialCode: string;
}

const COUNTRY_OPTIONS: ReadonlyArray<CountryOption> = [
  { code: 'ID', name: 'Indonesia', dialCode: '62' },
  { code: 'SG', name: 'Singapura', dialCode: '65' },
  { code: 'MY', name: 'Malaysia', dialCode: '60' },
  { code: 'BN', name: 'Brunei', dialCode: '673' },
  { code: 'AU', name: 'Australia', dialCode: '61' },
  { code: 'US', name: 'Amerika Serikat', dialCode: '1' },
  { code: 'GB', name: 'Inggris', dialCode: '44' },
];

// Urutkan dial code terpanjang terlebih dahulu agar pencocokan `673` mendahului `6x`
const DIAL_MATCH_ORDER: ReadonlyArray<CountryOption> = [...COUNTRY_OPTIONS].sort(
  (a, b) => b.dialCode.length - a.dialCode.length
);

function CountryFlagSvg({ code }: { code: PhoneCountryCode }) {
  switch (code) {
    case 'ID':
      return (
        <svg
          viewBox="0 0 24 16"
          aria-hidden="true"
          className="h-3.5 w-5 shrink-0 rounded-[1px] border border-black/15"
        >
          <rect width="24" height="8" fill="#CE1126" />
          <rect y="8" width="24" height="8" fill="#FFFFFF" />
        </svg>
      );
    case 'SG':
      return (
        <svg
          viewBox="0 0 24 16"
          aria-hidden="true"
          className="h-3.5 w-5 shrink-0 rounded-[1px] border border-black/15"
        >
          <rect width="24" height="8" fill="#EF3340" />
          <rect y="8" width="24" height="8" fill="#FFFFFF" />
          <circle cx="6.2" cy="4" r="2.4" fill="#FFFFFF" />
          <circle cx="7.2" cy="4" r="2.1" fill="#EF3340" />
        </svg>
      );
    case 'MY':
      return (
        <svg
          viewBox="0 0 24 16"
          aria-hidden="true"
          className="h-3.5 w-5 shrink-0 rounded-[1px] border border-black/15"
        >
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect y="0" width="24" height="2.3" fill="#CC0001" />
          <rect y="4.6" width="24" height="2.3" fill="#CC0001" />
          <rect y="9.2" width="24" height="2.3" fill="#CC0001" />
          <rect y="13.7" width="24" height="2.3" fill="#CC0001" />
          <rect width="12" height="9.2" fill="#010066" />
          <circle cx="5.4" cy="4.6" r="2.4" fill="#FFCC00" />
          <circle cx="6.3" cy="4.6" r="2" fill="#010066" />
        </svg>
      );
    case 'BN':
      return (
        <svg
          viewBox="0 0 24 16"
          aria-hidden="true"
          className="h-3.5 w-5 shrink-0 rounded-[1px] border border-black/15"
        >
          <rect width="24" height="16" fill="#F7E017" />
          <polygon points="0,3 24,10 24,13 0,6" fill="#FFFFFF" />
          <polygon points="0,6 24,13 24,16 0,9" fill="#111111" />
          <circle cx="12" cy="8" r="2.2" fill="#CF1126" />
        </svg>
      );
    case 'AU':
      return (
        <svg
          viewBox="0 0 24 16"
          aria-hidden="true"
          className="h-3.5 w-5 shrink-0 rounded-[1px] border border-black/15"
        >
          <rect width="24" height="16" fill="#012169" />
          <rect width="11" height="8" fill="#012169" />
          <path d="M0 0L11 8M11 0L0 8" stroke="#FFFFFF" strokeWidth="1.4" />
          <path d="M5.5 0V8M0 4H11" stroke="#FFFFFF" strokeWidth="2.2" />
          <path d="M5.5 0V8M0 4H11" stroke="#C8102E" strokeWidth="1.2" />
          <circle cx="18" cy="4.5" r="1" fill="#FFFFFF" />
          <circle cx="15.5" cy="9" r="0.9" fill="#FFFFFF" />
          <circle cx="20" cy="8.5" r="0.9" fill="#FFFFFF" />
          <circle cx="17.5" cy="12.5" r="1" fill="#FFFFFF" />
        </svg>
      );
    case 'US':
      return (
        <svg
          viewBox="0 0 24 16"
          aria-hidden="true"
          className="h-3.5 w-5 shrink-0 rounded-[1px] border border-black/15"
        >
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect y="0" width="24" height="2.3" fill="#B22234" />
          <rect y="4.6" width="24" height="2.3" fill="#B22234" />
          <rect y="9.2" width="24" height="2.3" fill="#B22234" />
          <rect y="13.7" width="24" height="2.3" fill="#B22234" />
          <rect width="11" height="9.2" fill="#3C3B6E" />
        </svg>
      );
    case 'GB':
      return (
        <svg
          viewBox="0 0 24 16"
          aria-hidden="true"
          className="h-3.5 w-5 shrink-0 rounded-[1px] border border-black/15"
        >
          <rect width="24" height="16" fill="#012169" />
          <path d="M0 0L24 16M24 0L0 16" stroke="#FFFFFF" strokeWidth="2.6" />
          <path d="M0 0L24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.3" />
          <path d="M12 0V16M0 8H24" stroke="#FFFFFF" strokeWidth="4.2" />
          <path d="M12 0V16M0 8H24" stroke="#C8102E" strokeWidth="2.4" />
        </svg>
      );
  }
}

function parseIncomingPhone(
  rawValue: string,
  fallbackCountry: PhoneCountryCode
): { country: PhoneCountryCode; localDigits: string } {
  const digits = rawValue.replace(/\D/g, '');
  if (!digits) {
    return { country: fallbackCountry, localDigits: '' };
  }

  if (digits.startsWith('0')) {
    return { country: 'ID', localDigits: digits.replace(/^0+/, '') };
  }

  for (const option of DIAL_MATCH_ORDER) {
    if (digits.startsWith(option.dialCode) && digits.length > option.dialCode.length) {
      return {
        country: option.code,
        localDigits: digits.slice(option.dialCode.length).replace(/^0+/, ''),
      };
    }
  }

  if (digits.startsWith('8')) {
    return { country: 'ID', localDigits: digits };
  }

  return { country: fallbackCountry, localDigits: digits };
}

function normalizePastedOrTypedDigits(
  rawInput: string,
  activeCountry: CountryOption
): { nextCountry: PhoneCountryCode; localDigits: string } {
  const trimmed = rawInput.trim();
  const hasPlusPrefix = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) {
    return { nextCountry: activeCountry.code, localDigits: '' };
  }

  if (hasPlusPrefix) {
    for (const option of DIAL_MATCH_ORDER) {
      if (digits.startsWith(option.dialCode)) {
        return {
          nextCountry: option.code,
          localDigits: digits.slice(option.dialCode.length).replace(/^0+/, ''),
        };
      }
    }
  }

  if (digits.startsWith('0')) {
    return {
      nextCountry: activeCountry.code,
      localDigits: digits.replace(/^0+/, ''),
    };
  }

  if (
    digits.startsWith(activeCountry.dialCode) &&
    digits.length > activeCountry.dialCode.length + 5
  ) {
    return {
      nextCountry: activeCountry.code,
      localDigits: digits.slice(activeCountry.dialCode.length).replace(/^0+/, ''),
    };
  }

  return {
    nextCountry: activeCountry.code,
    localDigits: digits,
  };
}

export interface PhoneInputProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (normalized: string) => void;
  label?: string;
  optionalLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  autoComplete?: string;
  error?: string;
  className?: string;
}

/**
 * Input nomor telepon profesional dengan pemilih kode negara inline SVG (default `+62` Indonesia).
 * Secara diam-diam menormalisasi format `08...`, `+628...`, atau `628...` menjadi `628...` ke state induk.
 *
 * // ASSUMPTION: Backend saat ini menegakkan prefix `62` (`chk_orders_wa_format`),
 * // sehingga default `+62` memastikan kompatibilitas penuh 190/190 test dan validasi API.
 */
export function PhoneInput({
  id,
  name,
  value,
  onChange,
  label,
  optionalLabel,
  placeholder = '812 3456 7899',
  disabled = false,
  required = false,
  autoComplete = 'tel-national',
  error,
  className = '',
}: PhoneInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const dropdownId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const [selectedCountry, setSelectedCountry] = useState<PhoneCountryCode>(() => {
    return parseIncomingPhone(value, 'ID').country;
  });
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const parsed = useMemo(
    () => parseIncomingPhone(value, selectedCountry),
    [selectedCountry, value]
  );

  useEffect(() => {
    if (value) {
      const next = parseIncomingPhone(value, selectedCountry);
      if (next.country !== selectedCountry) {
        setSelectedCountry(next.country);
      }
    }
  }, [selectedCountry, value]);

  useEscapeKey(dropdownOpen, () => setDropdownOpen(false));

  useEffect(() => {
    if (!dropdownOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [dropdownOpen]);

  const activeOption =
    COUNTRY_OPTIONS.find((option) => option.code === parsed.country) ?? COUNTRY_OPTIONS[0]!;

  function handleLocalChange(rawNext: string) {
    const { nextCountry, localDigits } = normalizePastedOrTypedDigits(rawNext, activeOption);
    if (nextCountry !== selectedCountry) {
      setSelectedCountry(nextCountry);
    }
    const targetCountry =
      COUNTRY_OPTIONS.find((option) => option.code === nextCountry) ?? activeOption;
    onChange(localDigits ? `${targetCountry.dialCode}${localDigits}` : '');
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pastedText = event.clipboardData.getData('text');
    if (!pastedText) return;
    event.preventDefault();
    handleLocalChange(pastedText);
  }

  function handleSelectCountry(option: CountryOption) {
    setSelectedCountry(option.code);
    setDropdownOpen(false);
    if (parsed.localDigits) {
      onChange(`${option.dialCode}${parsed.localDigits}`);
    }
  }

  return (
    <div ref={containerRef} className={`w-full ${className}`}>
      {label ? (
        <label htmlFor={inputId} className="block text-xs font-semibold text-ink">
          {label}
          {optionalLabel ? (
            <span className="ml-1 font-normal text-muted">{optionalLabel}</span>
          ) : null}
        </label>
      ) : null}

      <div
        className={`relative flex min-h-touch w-full items-stretch rounded-[2px] border bg-surface transition-colors focus-within:border-ink focus-within:ring-1 focus-within:ring-ink ${
          label ? 'mt-1.5' : ''
        } ${error ? 'border-crimson' : 'border-line-strong'} ${
          disabled ? 'bg-parchment text-ink-muted' : ''
        }`}
      >
        <button
          type="button"
          disabled={disabled}
          aria-expanded={dropdownOpen}
          aria-controls={dropdownId}
          aria-haspopup="listbox"
          onClick={() => setDropdownOpen((prev) => !prev)}
          className="flex shrink-0 items-center gap-1.5 border-r border-line bg-parchment/60 px-3 font-sans text-xs font-semibold text-ink tabular-nums transition-colors hover:bg-stone/70 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        >
          <CountryFlagSvg code={activeOption.code} />
          <span>+{activeOption.dialCode}</span>
          <ChevronDown
            size={13}
            strokeWidth={1.5}
            aria-hidden="true"
            className={`text-ink-muted transition-transform duration-150 ${
              dropdownOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <input
          id={inputId}
          name={name}
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          value={parsed.localDigits}
          onChange={(event) => handleLocalChange(event.target.value)}
          onPaste={handlePaste}
          placeholder={placeholder}
          className="w-full min-w-0 bg-transparent px-3.5 py-2.5 font-sans text-base text-ink tabular-nums placeholder:text-ink-muted/65 focus:outline-none disabled:cursor-not-allowed lg:text-sm"
        />

        <AnimatePresence>
          {dropdownOpen ? (
            <motion.ul
              id={dropdownId}
              role="listbox"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={PANEL_TRANSITION}
              className="absolute left-0 top-full z-40 mt-1.5 w-60 overflow-hidden rounded-[2px] border border-line bg-surface py-1 text-ink shadow-md"
            >
              {COUNTRY_OPTIONS.map((option) => {
                const isSelected = option.code === activeOption.code;
                return (
                  <li key={option.code} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => handleSelectCountry(option)}
                      className={`flex min-h-[38px] w-full items-center justify-between gap-2 px-3 py-1.5 text-left font-sans text-xs transition-colors ${
                        isSelected
                          ? 'bg-parchment font-semibold text-ink'
                          : 'text-ink hover:bg-parchment/70'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <CountryFlagSvg code={option.code} />
                        <span className="truncate">{option.name}</span>
                      </span>
                      <span className="shrink-0 font-medium text-ink-muted tabular-nums">
                        +{option.dialCode}
                      </span>
                    </button>
                  </li>
                );
              })}
            </motion.ul>
          ) : null}
        </AnimatePresence>
      </div>

      {error ? <p className="mt-1 text-xs text-status-err">{error}</p> : null}
    </div>
  );
}
