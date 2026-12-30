import { Period, PERIODS } from '@/services/requests/charts/series';
import { useTranslation } from 'next-i18next';
import { VisuallyHidden } from '@/components/DataList/styles';
import React from 'react';
import { PeriodButton, PeriodGroup, PeriodLabel } from './styles';

interface IPeriodSelectProps {
  period: Period;
  onChange: (period: Period) => void;
}

const PeriodSelect: React.FC<IPeriodSelectProps> = ({ period, onChange }) => {
  const { t } = useTranslation('charts');
  const label = t('charts:Period.Label');

  return (
    <PeriodGroup role="group" aria-label={label}>
      <PeriodLabel aria-hidden="true">{label}</PeriodLabel>
      {PERIODS.map(days => (
        <PeriodButton
          key={days}
          type="button"
          $active={days === period}
          aria-pressed={days === period}
          onClick={() => onChange(days)}
        >
          {t('charts:Period.Days', { days })}
          {/* The name starts with the visible text, so voice control finds it. */}
          <VisuallyHidden>
            {` (${t('charts:Period.DaysAria', { days })})`}
          </VisuallyHidden>
        </PeriodButton>
      ))}
    </PeriodGroup>
  );
};

export default PeriodSelect;
