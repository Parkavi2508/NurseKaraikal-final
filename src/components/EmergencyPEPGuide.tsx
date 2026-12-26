import React from 'react';
import { Language } from '../types/clinical';
import { PEP_ALGORITHM } from '../data/clinicalData';
import { AlertOctagon, Clock, Printer, CheckCircle2, XCircle } from 'lucide-react';
import { sound } from '../utils/audio';

interface EmergencyPEPGuideProps {
  lang: Language;
}

export const EmergencyPEPGuide: React.FC<EmergencyPEPGuideProps> = ({ lang }) => {
  const handlePrint = () => {
    sound.playClick();
    window.print();
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Faculty Review Notice */}
      <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 space-y-1">
        <div className="font-bold flex items-center gap-1.5 text-amber-900">
          <AlertOctagon className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            {lang === 'en'
              ? 'Flagged for Faculty Review — Draft Clinical Guidance'
              : 'ஆசிரியர் குழு சரிபார்ப்பிற்குக் குறிக்கப்பட்டுள்ளது — வரைவு வழிகாட்டி'}
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-amber-900">
          {lang === 'en'
            ? 'This PEP protocol text requires formal review and sign-off by nursing faculty and your institution’s infection-control team before reliance in clinical care. In any real exposure, follow hospital casualty protocol immediately.'
            : 'இந்த PEP வழிகாட்டி உரை மருத்துவப் பயன்பாட்டிற்கு முன் செவிலியர் ஆசிரியர் குழு மற்றும் மருத்துவமனை தொற்று கட்டுப்பாட்டுக் குழுவின் அதிகாரப்பூர்வ சரிபார்ப்பிற்கு உட்பட்டது. உண்மையான விபத்து ஏற்பட்டால் உடனடியாக மருத்துவமனை அவசர சிகிச்சை வழிகாட்டியைப் பின்பற்றவும்.'}
        </p>
      </div>

      {/* Alert Header */}
      <div className="p-5 bg-rose-50 border border-rose-200 rounded-xl space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-rose-950">
              {lang === 'en' ? 'Needle-Stick Emergency Protocol (PEP)' : 'ஊசி குத்து அவசர வழிகாட்டி (PEP)'}
            </h2>
          </div>

          <button
            onClick={handlePrint}
            className="no-print inline-flex items-center gap-1.5 px-3 py-1 text-xs bg-white border border-rose-300 text-rose-900 rounded-lg font-medium hover:bg-rose-100 transition-colors cursor-pointer shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'Print' : 'அச்சிடு'}</span>
          </button>
        </div>

        <div className="flex items-start gap-2 text-xs font-bold text-rose-800">
          <Clock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>
            {lang === 'en'
              ? 'Critical: Start PEP immediately — ideally within 2 hours and no later than 72 hours. Continue for 28 days.'
              : 'முக்கியம்: PEP மருந்தை உடனே தொடங்கவும் — சிறந்தது 2 மணி நேரத்திற்குள், அதிகபட்சம் 72 மணி நேரத்திற்கு மிகாமல். 28 நாட்கள் தொடரவும்.'}
          </span>
        </div>
      </div>

      {/* 5 Clean Steps */}
      <div className="space-y-3">
        {PEP_ALGORITHM.map(s => (
          <div key={s.step} className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs flex items-start gap-3 text-xs sm:text-sm">
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
              s.step === 1 ? 'bg-rose-600 text-white' : s.step <= 3 ? 'bg-amber-600 text-white' : 'bg-sky-800 text-white'
            }`}>
              {s.step}
            </div>

            <div className="space-y-1.5 flex-1">
              <h3 className="font-bold text-slate-900 text-sm">{s.title[lang]}</h3>
              <p className="text-slate-600 text-xs leading-relaxed">{s.instruction[lang]}</p>
              {s.realLifeExample && (
                <p className="text-xs text-sky-900 bg-sky-50 p-2 rounded border border-sky-100 italic">
                  💡 {s.realLifeExample[lang]}
                </p>
              )}
              <div className="text-[11px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded inline-block">
                <strong>{lang === 'en' ? 'Warning:' : 'எச்சரிக்கை:'}</strong> {s.warningNote[lang]}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Simple DO's and DON'Ts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-950 space-y-1.5">
          <span className="font-bold text-emerald-800 flex items-center gap-1 text-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {lang === 'en' ? 'DO:' : 'செய்ய வேண்டியவை:'}
          </span>
          <ul className="space-y-1 list-disc list-inside text-slate-700">
            <li>
              {lang === 'en'
                ? 'Wash with mild soap and water under a running tap.'
                : 'சோப்பு மற்றும் ஓடும் குழாய் நீரில் மெதுவாகக் கழுவவும்.'}
            </li>
            <li>
              {lang === 'en'
                ? 'Report immediately to the ward supervisor.'
                : 'வார்டு மேற்பார்வையாளரிடம் உடனே தெரிவிக்கவும்.'}
            </li>
            <li>
              {lang === 'en'
                ? 'Start PEP immediately (ideally within 2 hours, no later than 72 hours) and continue for 28 days.'
                : 'PEP மருந்தை உடனே தொடங்கி (சிறந்தது 2 மணி நேரத்திற்குள், அதிகபட்சம் 72 மணி) 28 நாட்கள் தொடரவும்.'}
            </li>
            <li>
              {lang === 'en'
                ? 'Complete follow-up testing at 6 weeks, 3 months, and 6 months.'
                : '6 வாரங்கள், 3 மாதங்கள் மற்றும் 6 மாதங்களில் தொடர் பரிசோதனை செய்யவும்.'}
            </li>
          </ul>
        </div>

        <div className="p-4 bg-rose-50 rounded-xl border border-rose-200 text-rose-950 space-y-1.5">
          <span className="font-bold text-rose-800 flex items-center gap-1 text-xs">
            <XCircle className="w-4 h-4 text-rose-600" />
            {lang === 'en' ? 'DO NOT:' : 'செய்யக்கூடாதவை:'}
          </span>
          <ul className="space-y-1 list-disc list-inside text-slate-700">
            <li>
              {lang === 'en'
                ? 'DO NOT squeeze or pinch the wound.'
                : 'காயத்தை அழுத்தவோ பிழியவோ கூடாது.'}
            </li>
            <li>
              {lang === 'en'
                ? 'DO NOT suck the wound with your mouth.'
                : 'காயத்தை வாயால் உறிஞ்சக் கூடாது.'}
            </li>
            <li>
              {lang === 'en'
                ? 'DO NOT pour bleach or harsh chemicals on it.'
                : 'பிளீச்சிங் அல்லது கடுமையான ரசாயனங்களை ஊற்றக் கூடாது.'}
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
