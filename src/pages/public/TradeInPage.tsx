import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, ArrowLeftRight, Search, Loader2, AlertCircle } from 'lucide-react';
import { fetchPublicVehicles, submitTradeInRequest } from '../../services/firestoreService';
import { lookupTradeInVehicleByPlate } from '../../lib/api';
import { formatCurrencyILS, Vehicle, VehiclePlateLookupResponse } from '../../types/mdrive';

export function TradeInPage() {
  const [searchParams] = useSearchParams();
  const initialTargetId = searchParams.get('vehicleId') || '';

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [targetVehicleId, setTargetVehicleId] = useState(initialTargetId);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  // License plate lookup for trade-in vehicle
  const [plateInput, setPlateInput] = useState('');
  const [plateLoading, setPlateLoading] = useState(false);
  const [plateError, setPlateError] = useState<string | null>(null);
  const [plateResult, setPlateResult] = useState<VehiclePlateLookupResponse | null>(null);

  const [currentLicensePlate, setCurrentLicensePlate] = useState('');
  const [currentMake, setCurrentMake] = useState('');
  const [currentModel, setCurrentModel] = useState('');
  const [currentTrim, setCurrentTrim] = useState('');
  const [currentFuelType, setCurrentFuelType] = useState('');
  const [currentTransmission, setCurrentTransmission] = useState('');
  const [currentYear, setCurrentYear] = useState<string>('2020');
  const [currentMileage, setCurrentMileage] = useState<string>('');
  const [currentHand, setCurrentHand] = useState<string>('1');
  const [conditionNotes, setConditionNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  useEffect(() => {
    fetchPublicVehicles(80).then((list) => {
      setVehicles(list.filter((v) => v.status !== 'sold'));
    });
  }, []);

  const handlePlateLookup = async () => {
    const cleanPlate = plateInput.replace(/\D/g, '');
    if (!/^[0-9]{5,8}$/.test(cleanPlate)) {
      setPlateError('נא להזין מספר רכב תקין (5 עד 8 ספרות).');
      return;
    }

    setPlateLoading(true);
    setPlateError(null);
    setPlateResult(null);

    try {
      const res = await lookupTradeInVehicleByPlate(cleanPlate);
      setPlateResult(res);
      const v = res.vehicle;
      setCurrentLicensePlate(v.licensePlate);
      setPlateInput(v.licensePlate);
      if (v.make) setCurrentMake(v.make);
      if (v.model) {
        setCurrentModel(v.trim ? `${v.model} ${v.trim}` : v.model);
      }
      setCurrentTrim(v.trim || '');
      setCurrentFuelType(v.fuelType || '');
      setCurrentTransmission(v.transmission || '');
      if (v.year) setCurrentYear(String(v.year));
      if (v.hand !== undefined) {
        setCurrentHand(String(v.hand));
      } else {
        setCurrentHand('');
      }
    } catch (err) {
      setPlateError(
        err instanceof Error ? err.message : 'לא ניתן היה לאתר את הרכב במאגר משרד התחבורה.'
      );
    } finally {
      setPlateLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (currentMileage.trim() === '' || Number(currentMileage) < 0) {
      setError('נא להזין את הקילומטראז׳ הנוכחי של הרכב.');
      document.getElementById('tradein-mileage')?.focus();
      return;
    }
    if (currentHand.trim() === '' || Number(currentHand) < 0) {
      setError('נא להזין מספר יד.');
      document.getElementById('tradein-hand')?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const targetVeh = vehicles.find((v) => v.id === targetVehicleId);
      const targetVehicleTitle = targetVeh
        ? `${targetVeh.make} ${targetVeh.model} (${targetVeh.year})`
        : undefined;
      const id = await submitTradeInRequest({
        targetVehicleId: targetVehicleId || undefined,
        targetVehicleTitle,
        fullName,
        phone,
        email: email.trim() || undefined,
        currentLicensePlate: currentLicensePlate || undefined,
        currentMake,
        currentModel,
        currentTrim: currentTrim || undefined,
        currentFuelType: currentFuelType || undefined,
        currentTransmission: currentTransmission || undefined,
        currentYear: Number(currentYear),
        currentMileage: Number(currentMileage),
        currentHand: Number(currentHand),
        conditionNotes: conditionNotes.trim() || undefined,
      });
      setSubmittedId(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בשליחת בקשת הטרייד-אין.');
    } finally {
      setSubmitting(false);
    }
  };

  const mileageMissingAfterLookup = Boolean(plateResult) && currentMileage.trim() === '';
  const handMissingAfterLookup = Boolean(plateResult) && currentHand.trim() === '';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      <div className="space-y-2 max-w-2xl">
        <p className="text-xs font-semibold text-emerald-400">שדרוג וטרייד-אין M DRIVE</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold font-display text-white">בקשת טרייד-אין והערכת רכב</h1>
        <p className="text-sm text-zinc-400">
          אתרו את פרטי הרכב שלכם בלחיצה לפי מספר רישוי או הזינו ידנית וקבלו הצעת טרייד-אין שקופה והוגנת.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden">
          <div className="aspect-[4/3] bg-zinc-950">
            <img
              src="/src/assets/images/mdrive_tradein_inspection_1796496405122.jpg"
              alt="בדיקת טרייד אין M DRIVE"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 space-y-3">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
              <ArrowLeftRight className="w-4 h-4" />
              <span>תהליך מהיר ושקוף</span>
            </div>
            <h2 className="text-xl font-bold font-display text-white">איך עובד הטרייד-אין אצלנו?</h2>
            <ol className="space-y-2 text-sm text-zinc-400 list-decimal list-inside">
              <li>איתור מהיר של פרטי הרכב לפי מספר רישוי ושליחת קילומטראז׳</li>
              <li>קבלת הערכת שווי ראשונית מצוות השמאות</li>
              <li>בדיקה מהירה באולם התצוגה והשלמת העסקה במקום</li>
            </ol>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8 space-y-6">
          {submittedId ? (
            <div className="py-10 space-y-4 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <h2 className="text-2xl font-bold font-display text-white">בקשת הטרייד-אין נקלטה</h2>
              <p className="text-sm text-zinc-300 max-w-md mx-auto">
                קיבלנו את פרטי הרכב ({currentMake} {currentModel} {currentYear}). נציג ייצור עמכם קשר להערכת מחיר ותיאום בדיקה.
              </p>
              <button
                type="button"
                onClick={() => setSubmittedId(null)}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold cursor-pointer"
              >
                שלח בקשה נוספת
              </button>
            </div>
          ) : (
            <>
              {/* Quick License Plate Lookup Bar */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 sm:p-5 space-y-3">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold font-display text-white">
                    איתור מהיר לפי מספר רכב (אופציונלי)
                  </h3>
                  <p className="text-xs text-zinc-400">
                    הזינו לוחית רישוי למילוי אוטומטי של יצרן, דגם, שנתון ויד מתוך מאגר משרד התחבורה
                  </p>
                </div>

                <div
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handlePlateLookup();
                    }
                  }}
                >
                  <div className="flex items-stretch flex-1 rounded-lg border border-zinc-700 overflow-hidden bg-zinc-900 focus-within:border-emerald-500">
                    <div className="px-2.5 bg-blue-700 text-white flex flex-col items-center justify-center text-[10px] font-bold leading-tight select-none">
                      <span>IL</span>
                      <span>ישראל</span>
                    </div>
                    <input
                      type="text"
                      name="tradein_plate_search"
                      autoComplete="off"
                      inputMode="numeric"
                      dir="ltr"
                      value={plateInput}
                      onChange={(e) => setPlateInput(e.target.value.replace(/[^\d-]/g, '').slice(0, 11))}
                      placeholder="68534802"
                      className="flex-1 px-3 py-2 bg-amber-400/95 text-zinc-950 font-mono text-sm font-bold tracking-wider text-center focus:outline-none tabular-nums placeholder:text-zinc-700/70"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={plateLoading}
                    onClick={() => void handlePlateLookup()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {plateLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        מאתר...
                      </>
                    ) : (
                      <>
                        <Search className="w-3.5 h-3.5" />
                        אתר רכב
                      </>
                    )}
                  </button>
                </div>

                {plateError && (
                  <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{plateError}</span>
                  </div>
                )}

                {plateResult && (
                  <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        אותרו פרטי הרכב: {plateResult.vehicle.make} {plateResult.vehicle.model} ({plateResult.vehicle.year})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-zinc-300">
                      {plateResult.vehicle.fuelType && <span>דלק: {plateResult.vehicle.fuelType}</span>}
                      {plateResult.vehicle.transmission && <span>תיבה: {plateResult.vehicle.transmission}</span>}
                      {plateResult.vehicle.color && <span>צבע: {plateResult.vehicle.color}</span>}
                      {plateResult.vehicle.testUntil && <span>טסט עד: {plateResult.vehicle.testUntil}</span>}
                      {plateResult.vehicle.hand !== undefined && <span>יד שאותרה: {plateResult.vehicle.hand}</span>}
                    </div>
                    {(mileageMissingAfterLookup || handMissingAfterLookup) && (
                      <p className="text-[11px] text-amber-300 font-medium">
                        נשאר להשלים:{' '}
                        {[
                          mileageMissingAfterLookup ? 'קילומטראז׳ נוכחי' : '',
                          handMissingAfterLookup ? 'יד' : '',
                        ]
                          .filter(Boolean)
                          .join(' ו-')}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} autoComplete="off" className="space-y-5">
                <h2 className="text-xl font-bold font-display text-white">פרטי הרכב הנוכחי ופרטי קשר</h2>

                {error && (
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-300 block">שם מלא *</label>
                    <input
                      type="text"
                      name="tradein_visitor_name"
                      autoComplete="off"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-300 block">טלפון נייד *</label>
                    <input
                      type="tel"
                      name="tradein_visitor_phone"
                      autoComplete="off"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="050-0000000"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-medium text-zinc-300 block">אימייל (אופציונלי)</label>
                    <input
                      type="email"
                      name="tradein_visitor_email"
                      autoComplete="off"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-300 block">יצרן הרכב הקיים *</label>
                    <input
                      type="text"
                      required
                      value={currentMake}
                      onChange={(e) => setCurrentMake(e.target.value)}
                      placeholder="למשל ב.מ.וו / טויוטה / מרצדס"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-300 block">דגם *</label>
                    <input
                      type="text"
                      required
                      value={currentModel}
                      onChange={(e) => setCurrentModel(e.target.value)}
                      placeholder="למשל סדרה 3 / קורולה"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-300 block">שנתון *</label>
                    <input
                      type="number"
                      required
                      min={1985}
                      max={2035}
                      value={currentYear}
                      onChange={(e) => setCurrentYear(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white tabular-nums focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="tradein-mileage" className="text-xs font-medium text-zinc-300 block">
                      קילומטראז׳ *
                      {mileageMissingAfterLookup && (
                        <span className="text-amber-400 mr-1.5">(חסר להשלמה)</span>
                      )}
                    </label>
                    <input
                      id="tradein-mileage"
                      type="number"
                      required
                      min={0}
                      max={1500000}
                      value={currentMileage}
                      onChange={(e) => setCurrentMileage(e.target.value)}
                      placeholder="לדוגמה: 65000"
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border text-sm text-white tabular-nums focus:outline-none ${
                        mileageMissingAfterLookup
                          ? 'border-amber-500 focus:border-amber-400'
                          : 'border-zinc-800 focus:border-emerald-500'
                      }`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="tradein-hand" className="text-xs font-medium text-zinc-300 block">
                      יד *
                      {handMissingAfterLookup && (
                        <span className="text-amber-400 mr-1.5">(חסר להשלמה)</span>
                      )}
                    </label>
                    <input
                      id="tradein-hand"
                      type="number"
                      required
                      min={0}
                      max={20}
                      value={currentHand}
                      onChange={(e) => setCurrentHand(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border text-sm text-white tabular-nums focus:outline-none ${
                        handMissingAfterLookup
                          ? 'border-amber-500 focus:border-amber-400'
                          : 'border-zinc-800 focus:border-emerald-500'
                      }`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-300 block">רכב מבוקש לשדרוג (אופציונלי)</label>
                    <select
                      value={targetVehicleId}
                      onChange={(e) => setTargetVehicleId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="">טרם נבחר רכב ספציפי</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.make} {v.model} ({v.year}) — {formatCurrencyILS(v.price)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-medium text-zinc-300 block">מצב הרכב, תאונות / תוספות</label>
                    <textarea
                      rows={3}
                      value={conditionNotes}
                      onChange={(e) => setConditionNotes(e.target.value)}
                      placeholder="ציינו מצב חיצוני ומכני, היסטוריית טיפולים ותוספות מיוחדות..."
                      className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500 resize-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'שולח בקשה...' : 'שלח בקשת טרייד-אין'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
