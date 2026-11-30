import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useSettings } from '../../context/SettingsContext';

const DEFAULT_URL = 'http://localhost:3000';

/**
 * Anno API -integraatio: asetukset Integraatiot-välilehdelle (SettingsManager).
 * Ei omaa <form>-elementtiä, koska se sijaitsee vanhemman lomakkeen sisällä.
 *
 * Asetukset tallennetaan vain Tallenna-painikkeesta. Välimuisti (7 pv) tyhjennetään
 * erikseen omalla painikkeellaan.
 */
function AnnoIntegrationSettings() {
  const { settings, updateSettings } = useSettings();

  // Saved state (what the server has) and draft state (what the form shows)
  const [saved, setSaved] = useState({ enabled: true, url: DEFAULT_URL });
  const [enabled, setEnabled] = useState(true);
  const [url, setUrl] = useState(DEFAULT_URL);

  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [testResult, setTestResult] = useState(null);
  const [testingConnection, setTestingConnection] = useState(false);

  const [cache, setCache] = useState(null);
  const [cacheMessage, setCacheMessage] = useState('');
  const [clearingCache, setClearingCache] = useState(false);

  useEffect(() => {
    if (settings) {
      const next = {
        enabled: settings.anno_api_enabled !== 'false' && settings.anno_api_enabled !== false,
        url: settings.anno_api_url || DEFAULT_URL,
      };
      setSaved(next);
      setEnabled(next.enabled);
      setUrl(next.url);
    }
  }, [settings]);

  useEffect(() => {
    let cancelled = false;
    api.getAnnoCacheStats()
      .then((stats) => { if (!cancelled) setCache(stats); })
      .catch(() => { if (!cancelled) setCache(null); });
    return () => { cancelled = true; };
  }, []);

  const dirty = enabled !== saved.enabled || url.trim() !== saved.url;

  async function handleSaveSettings() {
    setSavingSettings(true);
    setSettingsMessage('');
    const cleanUrl = url.trim() || DEFAULT_URL;
    try {
      await updateSettings({
        anno_api_enabled: String(enabled),
        anno_api_url: cleanUrl,
      });
      setSaved({ enabled, url: cleanUrl });
      setUrl(cleanUrl);
      setSettingsMessage('Anno API -asetukset tallennettu.');
      setTimeout(() => setSettingsMessage(''), 4000);
    } catch (err) {
      setSettingsMessage('Virhe tallennettaessa asetuksia: ' + err.message);
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleTestConnection() {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const res = await api.testAnnoApiStatus(url.trim() || DEFAULT_URL);
      setTestResult(res);
    } catch (err) {
      setTestResult({ success: false, message: err.message });
    } finally {
      setTestingConnection(false);
    }
  }

  async function handleClearCache() {
    setClearingCache(true);
    setCacheMessage('');
    try {
      const res = await api.clearAnnoCache();
      setCache({ entries: res.entries, oldestStoredAt: res.oldestStoredAt, ttlMs: res.ttlMs });
      setCacheMessage(`Välimuisti tyhjennetty (${res.cleared} vastausta poistettu).`);
      setTimeout(() => setCacheMessage(''), 4000);
    } catch (err) {
      setCacheMessage('Virhe välimuistin tyhjennyksessä: ' + err.message);
    } finally {
      setClearingCache(false);
    }
  }

  const oldestDate = cache?.oldestStoredAt
    ? new Date(cache.oldestStoredAt).toLocaleString('fi-FI')
    : null;

  return (
    <div data-testid="admin-anno-integration">
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6 sm:p-7">
        <div className="flex items-center gap-3 border-b border-stone-200 pb-4 mb-5">
          <span className="text-2xl">🌐</span>
          <div>
            <h2 className="font-martti text-xl font-bold text-navy-950">
              Anno API -integraatio (Kirkkovuosi)
            </h2>
            <p className="text-xs text-stone-500">
              Hae kirkkovuoden pyhäpäivät, lektionaari ja hetkirukoukset Anno API -palvelusta.
            </p>
          </div>
        </div>

        <div className="space-y-5">
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="font-bold text-sm text-stone-900 block">
                  Käytä Anno API:a
                </span>
                <span className="text-xs text-stone-600 block mt-0.5">
                  {enabled
                    ? 'Päällä: päivän tekstit ja hetkirukoukset haetaan Anno APIsta.'
                    : 'Pois päältä: käytetään sisäänrakennettua varakalenteria.'}
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  aria-label="Käytä Anno API:a"
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-stone-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-navy-800"></div>
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="anno-api-url" className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
              Anno API:n URL-osoite
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="anno-api-url"
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="esim. http://vuosi-app:3000 tai https://anno.evl.fi"
                className="flex-1 px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:ring-2 focus:ring-navy-800 focus:outline-hidden"
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testingConnection}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold rounded-lg border border-stone-300 transition-colors"
              >
                {testingConnection ? 'Testataan...' : 'Testaa yhteys'}
              </button>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              Osoite, josta sovellus saavuttaa Anno API:n (esim. Docker-verkon palvelunimi tai julkinen osoite).
            </p>
          </div>

          {testResult && (
            <div className={`p-3.5 rounded-xl text-xs sm:text-sm border ${
              testResult.success
                ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                : 'bg-red-50 text-red-900 border-red-300'
            }`}>
              {testResult.success ? (
                <div>
                  <span className="font-bold">✓ Yhteys Anno APIin toimii!</span>
                  <span className="block mt-0.5 text-xs text-emerald-800">
                    Pyhäpäivä: {testResult.dayName} &bull; Viive: {testResult.latencyMs} ms
                  </span>
                </div>
              ) : (
                <div>
                  <span className="font-bold">✕ Yhteysvirhe Anno APIin:</span>
                  <span className="block mt-0.5 text-xs text-red-800">
                    {testResult.message} (Käytetään sisäänrakennettua varakalenteria).
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-stone-200">
            <span className={`text-xs font-semibold ${dirty ? 'text-amber-700' : 'text-stone-500'}`}>
              {dirty ? 'Tallentamattomia muutoksia' : 'Kaikki muutokset tallennettu'}
            </span>
            <button
              type="button"
              onClick={handleSaveSettings}
              disabled={savingSettings || !dirty}
              className={`px-5 py-2.5 font-semibold text-sm rounded-xl shadow-sm transition-colors ${
                dirty
                  ? 'bg-navy-900 text-white hover:bg-navy-950'
                  : 'bg-stone-200 text-stone-500 cursor-not-allowed'
              }`}
            >
              {savingSettings ? 'Tallennetaan...' : 'Tallenna Anno API -asetukset'}
            </button>
          </div>

          {settingsMessage && (
            <div className="p-3 rounded-xl bg-blue-50 text-blue-900 border border-blue-200 text-xs font-semibold">
              {settingsMessage}
            </div>
          )}

          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
            <div>
              <span className="font-bold text-sm text-stone-900 block">Anno API -välimuisti</span>
              <span className="text-xs text-stone-600 block mt-0.5">
                Vastaukset säilytetään 7 päivää. Tyhjennä välimuisti, jos kalenteri on muuttunut.
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-stone-700">
                {cache
                  ? `${cache.entries} vastausta välimuistissa${oldestDate ? ` (vanhin ${oldestDate})` : ''}`
                  : 'Välimuistin tila ei ole saatavilla.'}
              </span>
              <button
                type="button"
                onClick={handleClearCache}
                disabled={clearingCache}
                className="px-4 py-2 bg-white hover:bg-stone-100 text-stone-800 text-xs font-semibold rounded-lg border border-stone-300 transition-colors"
              >
                {clearingCache ? 'Tyhjennetään...' : 'Tyhjennä välimuisti'}
              </button>
            </div>
            {cacheMessage && (
              <div className="p-2.5 rounded-lg bg-blue-50 text-blue-900 border border-blue-200 text-xs font-semibold">
                {cacheMessage}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AnnoIntegrationSettings;
