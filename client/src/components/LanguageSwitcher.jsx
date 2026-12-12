import { useTranslation } from 'react-i18next';

// Compact EN / हिं toggle.
const LanguageSwitcher = ({ className = '' }) => {
  const { i18n } = useTranslation();
  const current = i18n.resolvedLanguage || 'en';

  const set = (lng) => i18n.changeLanguage(lng);

  return (
    <div className={`inline-flex rounded-md border border-slate-300 overflow-hidden text-xs ${className}`} role="group" aria-label="Language">
      <button
        type="button"
        onClick={() => set('en')}
        aria-pressed={current === 'en'}
        className={`px-2 py-1 ${current === 'en' ? 'bg-teal text-white' : 'bg-white text-slate-600'}`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => set('hi')}
        aria-pressed={current === 'hi'}
        className={`px-2 py-1 ${current === 'hi' ? 'bg-teal text-white' : 'bg-white text-slate-600'}`}
      >
        हिं
      </button>
    </div>
  );
};

export default LanguageSwitcher;
