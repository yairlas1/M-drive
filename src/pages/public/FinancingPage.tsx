import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calculator, CheckCircle2, ShieldCheck, AlertCircle } from 'lucide-react';
import { fetchPublicVehicles, submitFinancingRequest } from '../../services/firestoreService';
import { apiPost } from '../../lib/api';
import { formatCurrencyILS, isValidIsraeliId, Vehicle } from '../../types/mdrive';

interface EstimateResult {
  principal: number;
  monthlyPayment: number;
  totalRepayment: number;
  totalInterest: number;
  annualRatePercent: number;
}

export function FinancingPage() {
  const [searchParams] = useSearchParams();
  const initialVehicleId = searchParams.get('vehicleId') || '';

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState(initialVehicleId);
  const [vehiclePrice, setVehiclePrice] = useState(180000);
  const [downPayment, setDownPayment] = useState(35000);
  const [months, setMonths] = useState(60);
  const [annualRatePercent, setAnnualRatePercent] = useState(5.9);
  const [estimate, setEstimate] = useState<EstimateResult | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState('שכיר');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  useEffect(() => {
    fetchPublicVehicles(80).then((list) => {
      const activeList = list.filter((v) => v.status !== 'sold');
      setVehicles(activeList);
      if (initialVehicleId) {
        const found = activeList.find((v) => v.id === initialVehicleId);
        if (found) setVehiclePrice(found.price);
      }
    });
  }, [initialVehicleId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (
        vehiclePrice > 0 &&
        downPayment >= 0 &&
        downPayment < vehiclePrice &&
        months >= 6 &&
        annualRatePercent >= 0 &&
        annualRatePercent <= 30
      ) {
        apiPost<EstimateResult>('/api/validate/financing-estimate', {
          vehiclePrice,
          downPayment,
          months,
          annualRatePercent,
        })
          .then(setEstimate)
          .catch(() => {});
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [vehiclePrice, downPayment, months, annualRatePercent]);

  const handleVehicleChange = (vehId: string) => {
    setSelectedVehicleId(vehId);
    const found = vehicles.find((v) => v.id === vehId);
    if (found) {
      setVehiclePrice(found.price);
      if (downPayment >= found.price) {
        setDownPayment(Math.round(found.price * 0.2));
      }
    }
  };

  const cleanNationalId = nationalId.replace(/\D/g, '');
  const hasNationalIdInput = cleanNationalId.length > 0;
  const nationalIdValid = !hasNationalIdInput || isValidIsraeliId(cleanNationalId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (hasNationalIdInput && !nationalIdValid) {
      setError('מספר תעודת הזהות שהוזן אינו תקין (נדרשות עד 9 ספרות עם ספרת ביקורת תקינה).');
      return;
    }

    setSubmitting(true);
    try {
      const selectedVeh = vehicles.find((v) => v.id === selectedVehicleId);
      const vehicleTitle = selectedVeh
        ? `${selectedVeh.make} ${selectedVeh.model} (${selectedVeh.year})`
        : undefined;
      const requestedAmount = Math.max(1000, vehiclePrice - downPayment);
      const id = await submitFinancingRequest({
        vehicleId: selectedVehicleId || undefined,
        vehicleTitle,
        fullName,
        phone,
        email: email.trim() || undefined,
        nationalId: cleanNationalId || undefined,
        requestedAmount,
        downPayment,
        months,
        annualRatePercent,
        estimatedMonthlyPayment: estimate?.monthlyPayment,
        employmentStatus,
        monthlyIncome: monthlyIncome ? Number(monthlyIncome) : undefined,
        notes: notes.trim() || undefined,
      });
      setSubmittedId(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בשליחת בקשת המימון.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      <div className="space-y-2 max-w-2xl">
        <p className="text-xs font-semibold text-emerald-400">מחלקת מימון M DRIVE</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold font-display text-white">מחשבון ובקשת מימון לרכב</h1>
        <p className="text-sm text-zinc-400">
          התאימו מקדמה, תקופה ואחוז ריבית לסימולציית החזר מדויקת ושלחו בקשה מסודרת לבדיקת זכאות ראשונית.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Calculator Card */}
        <div className="lg:col-span-5 rounded-xl border border-zinc-800 bg-zinc-900 p-6 space-y-6">
          <div className="flex items-center gap-2 text-white font-bold font-display text-lg">
            <Calculator className="w-5 h-5 text-emerald-400" />
            <span>סימולטור החזר חודשי</span>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300 block">בחירת רכב מהמלאי (אופציונלי)</label>
              <select
                value={selectedVehicleId}
                onChange={(e) => handleVehicleChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="">הזנת סכום מותאם אישית</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model} ({v.year}) — {formatCurrencyILS(v.price)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-300">מחיר רכב (₪)</span>
                <span className="font-semibold text-white tabular-nums">{formatCurrencyILS(vehiclePrice)}</span>
              </div>
              <input
                type="number"
                min={10000}
                max={5000000}
                value={vehiclePrice}
                onChange={(e) => setVehiclePrice(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-300">מקדמה / הון עצמי (₪)</span>
                <span className="font-semibold text-white tabular-nums">{formatCurrencyILS(downPayment)}</span>
              </div>
              <input
                type="number"
                min={0}
                max={Math.max(0, vehiclePrice - 1000)}
                value={downPayment}
                onChange={(e) => setDownPayment(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-300">תקופת פריסה</span>
                <span className="font-semibold text-emerald-400 tabular-nums">{months} חודשים</span>
              </div>
              <input
                type="range"
                min={12}
                max={84}
                step={6}
                value={months}
                onChange={(e) => setMonths(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
              <div className="flex justify-between text-[11px] text-zinc-500 tabular-nums">
                <span>12 חודשים</span>
                <span>48 חודשים</span>
                <span>84 חודשים</span>
              </div>
            </div>

            {/* Interactive Interest Rate Control */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300">ריבית שנתית משוערת (%)</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={0.1}
                    dir="ltr"
                    value={annualRatePercent}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        setAnnualRatePercent(Math.min(30, Math.max(0, Math.round(val * 10) / 10)));
                      }
                    }}
                    className="w-20 px-2.5 py-1 rounded-md bg-zinc-950 border border-zinc-700 text-xs font-bold text-emerald-400 text-center tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                  <span className="text-zinc-400 font-semibold">%</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={18}
                step={0.1}
                value={Math.min(18, annualRatePercent)}
                onChange={(e) => setAnnualRatePercent(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
              <div className="flex justify-between text-[11px] text-zinc-500 tabular-nums">
                <span>0%</span>
                <span>6%</span>
                <span>12%</span>
                <span>18%</span>
              </div>
            </div>
          </div>

          {estimate && (
            <div className="pt-5 border-t border-zinc-800 space-y-2.5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-zinc-300">החזר חודשי משוער</span>
                <span className="text-3xl font-extrabold text-emerald-400 tabular-nums">
                  {formatCurrencyILS(estimate.monthlyPayment)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-zinc-400 tabular-nums">
                <span>סכום מימון נטו</span>
                <span className="text-zinc-200">{formatCurrencyILS(estimate.principal)}</span>
              </div>
              <div className="flex justify-between text-xs text-zinc-400 tabular-nums">
                <span>סה״כ ריבית משוערת ({estimate.annualRatePercent}%)</span>
                <span className="text-zinc-200">{formatCurrencyILS(estimate.totalInterest)}</span>
              </div>
              <div className="flex justify-between text-xs text-zinc-400 tabular-nums">
                <span>סה״כ החזר לאורך התקופה</span>
                <span className="text-zinc-200 font-semibold">{formatCurrencyILS(estimate.totalRepayment)}</span>
              </div>
              <p className="text-[11px] text-zinc-500 leading-relaxed pt-1">
                החישוב מהווה הערכה אינדיקטיבית בלבד לפי ריבית שנתית של {estimate.annualRatePercent}% וכפוף לאישור הגוף המממן.
              </p>
            </div>
          )}
        </div>

        {/* Application Form */}
        <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
          {submittedId ? (
            <div className="py-10 space-y-4 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <h2 className="text-2xl font-bold font-display text-white">בקשת המימון נשמרה במערכת</h2>
              <p className="text-sm text-zinc-300 max-w-md mx-auto">
                נציג מחלקת המימון של M DRIVE יבדוק את הבקשה ויחזור אליכם עם הצעה מותאמת.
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
            <form onSubmit={(e) => void handleSubmit(e)} autoComplete="off" className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-xl font-bold font-display text-white">טופס הגשת בקשת מימון</h2>
                <p className="text-xs text-zinc-400">הנתונים נשמרים בצורה מאובטחת ונבדקים על ידי צוות המימון בלבד</p>
              </div>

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
                    name="financing_applicant_name"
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
                    name="financing_applicant_phone"
                    autoComplete="off"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="050-0000000"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-300 block">אימייל</label>
                  <input
                    type="email"
                    name="financing_applicant_email"
                    autoComplete="off"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-300 block">
                    תעודת זהות לבדיקה ראשונית (אופציונלי)
                  </label>
                  <input
                    type="text"
                    name="financing_applicant_nid"
                    autoComplete="off"
                    inputMode="numeric"
                    dir="ltr"
                    maxLength={9}
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value.replace(/\D/g, '').slice(0, 9))}
                    placeholder="9 ספרות ללא מקף"
                    className={`w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border text-sm text-white font-mono tabular-nums focus:outline-none ${
                      hasNationalIdInput && !nationalIdValid
                        ? 'border-amber-500 focus:border-amber-400'
                        : 'border-zinc-800 focus:border-emerald-500'
                    }`}
                  />
                  {hasNationalIdInput && (
                    <p
                      className={`text-[11px] flex items-center gap-1 ${
                        nationalIdValid ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {nationalIdValid ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>מספר ת״ז תקין — ישמש לבדיקת זכאות ראשונית בלבד</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>יש להזין מספר ת״ז תקין (ספרת ביקורת)</span>
                        </>
                      )}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-300 block">מעמד תעסוקתי</label>
                  <select
                    value={employmentStatus}
                    onChange={(e) => setEmploymentStatus(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="שכיר">שכיר</option>
                    <option value="עצמאי">עצמאי / בעל עסק</option>
                    <option value="חברה בע״מ">חברה בע״מ</option>
                    <option value="פנסיונר">פנסיונר</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-300 block">הכנסה חודשית ממוצעת נטו (₪, אופציונלי)</label>
                  <input
                    type="number"
                    min={0}
                    value={monthlyIncome}
                    onChange={(e) => setMonthlyIncome(e.target.value)}
                    placeholder="למשל 16000"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-medium text-zinc-300 block">הערות נוספות</label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="העדפה למסלול מימון, מסירת רכב ישן כחלק ממקדמה וכדומה..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'שולח בקשה...' : 'הגש בקשת מימון לבדיקה'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
