import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../types';

interface PWAInstallButtonProps {
  compact?: boolean;
  lang?: Language;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  lang = 'en',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const isAr = lang === 'ar';

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) setShowGuide(true);
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact
            ? 'min-h-[40px] px-3 py-2 text-xs bg-[#C9973E] text-[#0C1A2B] hover:bg-[#DFB464]'
            : 'min-h-[44px] w-full px-4 py-2.5 text-sm bg-[#C9973E] text-[#0C1A2B] hover:bg-[#DFB464]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>
          {isAr
            ? isInstallable
              ? 'تثبيت التطبيق'
              : 'تطبيق الهاتف / APK'
            : isInstallable
            ? 'Install App'
            : 'Get Phone App'}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C1A2B]/60 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="alghabraa food icon"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                />
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    {isAr ? 'تثبيت تطبيق الغبراء فوود' : 'Install alghabraa food'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isAr
                      ? 'يعمل بدون إنترنت على هاتفك · بدون سيرفر'
                      : 'Runs offline on your phone · Zero server needed'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="min-h-[44px] min-w-[44px] -me-2 -mt-2 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-slate-700">
              {isIOS ? (
                <div className="space-y-2">
                  <p className="font-semibold text-slate-900">
                    {isAr ? 'التثبيت على iPhone / iPad (Safari)' : 'Install on iPhone / iPad (Safari)'}
                  </p>
                  <ol className="list-decimal ps-5 space-y-1.5 text-slate-600">
                    <li>
                      {isAr
                        ? 'افتح الرابط في متصفح Safari على هاتفك.'
                        : 'Open this page in Safari on your iPhone.'}
                    </li>
                    <li>
                      {isAr
                        ? 'اضغط على أيقونة المشاركة أسفل الشاشة.'
                        : 'Tap the Share icon at the bottom of Safari.'}
                    </li>
                    <li>
                      {isAr
                        ? 'اختر "إضافة إلى الشاشة الرئيسية" ثم اضغط إضافة.'
                        : 'Scroll down and tap Add to Home Screen, then tap Add.'}
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="font-semibold text-slate-900 flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-[#B8862D]" />
                    <span>
                      {isAr
                        ? 'التثبيت المباشر على أندرويد (موصى به)'
                        : 'Install directly on Android (Recommended)'}
                    </span>
                  </p>
                  <ol className="list-decimal ps-5 space-y-1.5 text-slate-600">
                    <li>
                      {isAr
                        ? 'افتح رابط التطبيق في متصفح Chrome على هاتفك.'
                        : 'Open this app URL in Chrome on your Android phone.'}
                    </li>
                    <li>
                      {isAr
                        ? 'اضغط على قائمة المتصفح (النقاط الثلاث) في الأعلى.'
                        : 'Tap the browser menu (three dots) in the top right.'}
                    </li>
                    <li>
                      {isAr
                        ? 'اختر "تثبيت التطبيق" أو "إضافة إلى الشاشة الرئيسية".'
                        : 'Tap Install app or Add to Home screen.'}
                    </li>
                    <li>
                      {isAr
                        ? 'يظهر التطبيق بشعار الغبراء فوود ويعمل 100% بدون إنترنت.'
                        : 'It installs with the Al Ghabra Food icon and works 100% offline.'}
                    </li>
                  </ol>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
                {isAr ? (
                  <>
                    تحتاج ملف Android <span className="font-mono text-slate-700">.apk</span> مستقل؟ افتح{' '}
                    <span className="font-mono text-slate-700">pwabuilder.com</span> وضع رابط هذا التطبيق ثم اختر Package for Android لتحميل APK جاهز بشعار الغبراء فوود.
                  </>
                ) : (
                  <>
                    Need a standalone Android .apk file? Open{' '}
                    <span className="font-mono text-slate-700">pwabuilder.com</span>, paste this app&apos;s published URL, and click Package for Android to download a signed APK using this exact manifest and Al Ghabra Food logo.
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-[#13263E] text-white text-sm font-medium hover:bg-[#1B3454] transition-colors cursor-pointer"
            >
              {isAr ? 'تم' : 'Done'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineBanner: React.FC<{ lang?: Language }> = ({ lang = 'en' }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  const isAr = lang === 'ar';

  return (
    <div className="bg-[#13263E] text-[#F7EFE0] px-4 py-2 text-xs flex items-center justify-center gap-2 border-b border-[#C9973E]/30">
      <WifiOff className="w-3.5 h-3.5 text-[#DFB464] shrink-0" />
      <span>
        {isAr
          ? 'وضع عدم الاتصال مفعّل · جميع الطلبيات والعملاء والمخزون محفوظة على جهازك.'
          : 'Offline mode active · All deliveries, clients, and inventory save directly on your device.'}
      </span>
    </div>
  );
};
