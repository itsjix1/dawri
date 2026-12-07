import { useTranslation } from 'react-i18next';

import { LANGUAGES, type Language } from '@/i18n';
import { useLanguage } from '@/providers/language-provider';

import { SegmentedControl } from './segmented-control';

type Props = {
  /** Called after the language changes, e.g. to save it to the user's profile. */
  onChanged?: (lang: Language) => void;
};

export function LanguageToggle({ onChanged }: Props) {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguage();
  return (
    <SegmentedControl
      options={LANGUAGES.map((lang) => ({ value: lang, label: t(`languages.${lang}`) }))}
      value={language}
      onChange={(lang) => {
        setLanguage(lang);
        onChanged?.(lang);
      }}
    />
  );
}
