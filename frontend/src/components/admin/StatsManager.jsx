import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';

/** Prayer counter statistics of the staff member's own parish: this week and the whole year. */
export default function StatsManager() {
  const { t } = useTranslation();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setStats(await api.getPrayerStats());
    } catch (err) {
      setError(err?.message || t('admin.stats.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <p className="text-sm text-gray-600">{t('admin.stats.loading')}</p>;
  if (error) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-red-700">{error}</p>
        <button type="button" onClick={load} className="btn-secondary">{t('admin.stats.retry')}</button>
      </div>
    );
  }

  const maxCount = Math.max(1, ...stats.weeks.map((w) => w.count));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-primary-800">{t('admin.stats.title')}</h2>
        {stats.tenant?.name && <p className="text-sm text-gray-600">{stats.tenant.name}</p>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl p-5 border border-gray-200 text-center">
          <div className="text-4xl font-bold text-primary-600">{stats.weekCount}</div>
          <p className="text-gray-600 mt-1">{t('admin.stats.thisWeek', { week: stats.week })}</p>
        </div>
        <div className="bg-white rounded-xl p-5 border border-gray-200 text-center">
          <div className="text-4xl font-bold text-primary-600">{stats.yearCount}</div>
          <p className="text-gray-600 mt-1">{t('admin.stats.thisYear', { year: stats.year })}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl p-5 border border-gray-200">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">{t('admin.stats.byWeek')}</h3>
        <ul className="space-y-1">
          {stats.weeks.map((w) => (
            <li key={w.week} className="flex items-center gap-3 text-sm">
              <span className="w-16 text-gray-600">{t('admin.stats.weekShort', { week: w.week })}</span>
              <span className="flex-1 bg-gray-100 rounded h-3" aria-hidden="true">
                <span
                  className="block bg-primary-500 h-3 rounded"
                  style={{ width: `${(w.count / maxCount) * 100}%` }}
                />
              </span>
              <span className="w-12 text-right font-medium">{w.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
