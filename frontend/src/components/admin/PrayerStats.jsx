import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';

/**
 * Prayer counter totals for the caller's own parish: this week, and the whole year.
 * Shows counts only, never prayer text.
 */
export default function PrayerStats() {
  const { t } = useTranslation();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api
      .getPrayerStats()
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch(() => {
        if (!cancelled) setError(t('admin.stats.loadError'));
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  if (error) {
    return <p className="text-sm text-red-600">{error}</p>;
  }
  if (!stats) {
    return <p className="text-sm text-gray-500">{t('admin.stats.loading')}</p>;
  }

  const maxWeek = Math.max(1, ...stats.weeks.map((w) => w.count));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">{t('admin.stats.heading')}</h2>
        <p className="text-sm text-gray-600">{t('admin.stats.desc')}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-600">
            {t('admin.stats.thisWeek', { week: stats.week, year: stats.year })}
          </p>
          <p className="text-3xl font-bold text-gray-900" data-testid="stats-week-count">
            {stats.weekCount}
          </p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-600">{t('admin.stats.thisYear', { year: stats.year })}</p>
          <p className="text-3xl font-bold text-gray-900" data-testid="stats-year-count">
            {stats.yearCount}
          </p>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-gray-800 mb-2">{t('admin.stats.byWeek')}</h3>
        {stats.weeks.length === 0 ? (
          <p className="text-sm text-gray-500">{t('admin.stats.empty')}</p>
        ) : (
          <ul className="space-y-1">
            {stats.weeks.map((w) => (
              <li key={w.week} className="flex items-center gap-3 text-sm">
                <span className="w-16 text-gray-600">
                  {t('admin.stats.weekLabel', { week: w.week })}
                </span>
                <div className="flex-1 bg-gray-100 rounded h-3 overflow-hidden">
                  <div
                    className="bg-primary-500 h-3"
                    style={{ width: `${Math.round((w.count / maxWeek) * 100)}%` }}
                  />
                </div>
                <span className="w-12 text-right font-medium text-gray-900">{w.count}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
