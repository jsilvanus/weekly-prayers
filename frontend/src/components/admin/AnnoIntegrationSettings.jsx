import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useSettings } from '../../context/SettingsContext';

/**
 * Anno API -integraatio: asetukset Integraatiot-välilehdelle (SettingsManager).
 * Ei omaa <form>-elementtiä, koska se sijaitsee vanhemman lomakkeen sisällä.
 */
function AnnoIntegrationSettings() {
  const { settings, updateSettings } = useSettings();

  const [annoEnabled, setAnnoEnabled] = useState(true);
  const [annoUrl, setAnnoUrl] = useState('http://localhost:3000');
  const [savingSettings, setSavingSettings] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [testingConnection, setTestingConnection] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');

  useEffect(() => {
    if (settings) {
      setAnnoEnabled(settings.anno_api_enabled !== 'false' && settings.anno_api_enabled !== false);
      setAnnoUrl(settings.anno_api_url || 'http://localhost:3000');
    }
  }, [settings]);

  // Save Anno API Settings
  async function handleSaveSettings() {
    setSavingSettings(true);
    setSettingsMessage('');
    try {
      await updateSettings({
        anno_api_enabled: String(annoEnabled),
        anno_api_url: annoUrl
      });
      setSettingsMessage('Anno API -asetukset tallennettu onnistuneesti!');
      setTimeout(() => setSettingsMessage(''), 4000);
    } catch (err) {
      setSettingsMessage('Virhe tallennettaessa asetuksia: ' + err.message);
    } finally {
      setSavingSettings(false);
    }
  }

  // Test Anno API Connection
  async function handleTestConnection() {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const res = await api.testAnnoApiStatus(annoUrl);
      setTestResult(res);
    } catch (err) {
      setTestResult({ success: false, message: err.message });
    } finally {
      setTestingConnection(false);
    }
  }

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
              Hae automaattisesti kirkkovuoden pyhäpäivät, lektionaari ja hetkirukoukset Anno API -palvelusta.
            </p>
          </div>
        </div>

        <div className="space-y-5">
          <div className="flex items-center justify-between p-4 rounded-xl bg-stone-50 border border-stone-200">
            <div>
              <span className="font-bold text-sm text-stone-900 block">
                Automaattinen Anno API -haku
              </span>
              <span className="text-xs text-stone-600 block mt-0.5">
                Kun käytössä, päivän tekstit ja hetkirukous haetaan Anno APIsta ellei manuaalista ohitusta ole asetettu.
              </span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={annoEnabled}
                onChange={(e) => setAnnoEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-stone-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-navy-800"></div>
            </label>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
              Anno API:n URL-osoite
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={annoUrl}
                onChange={(e) => setAnnoUrl(e.target.value)}
                placeholder="esim. http://localhost:3000 tai https://anno.evl.fi"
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
              Paikallinen tai etäpalvelin (esim. jsilvanus/anno-api).
            </p>
          </div>

          {/* Test Result Message */}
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
                    {testResult.message} (Käytetään sisäänrakennettua varayhteyttä).
                  </span>
                </div>
              )}
            </div>
          )}

          {settingsMessage && (
            <div className="p-3 rounded-xl bg-blue-50 text-blue-900 border border-blue-200 text-xs font-semibold">
              {settingsMessage}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={handleSaveSettings}
              disabled={savingSettings}
              className="px-5 py-2.5 bg-navy-900 text-white font-semibold text-sm rounded-xl hover:bg-navy-950 transition-colors shadow-sm"
            >
              {savingSettings ? 'Tallennetaan...' : 'Tallenna Anno API -asetukset'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AnnoIntegrationSettings;
