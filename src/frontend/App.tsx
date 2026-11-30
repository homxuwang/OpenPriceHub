// OpenPriceHub · App — /:lang 路由 + 全局 Provider

import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { LocaleProvider, isLocale, type Locale } from './i18n';
import { CurrencyProvider } from './context/CurrencyProvider';
import { CompareProvider } from './context/CompareContext';
import { UnifiedProvider } from './data/UnifiedProvider';
import Layout from './components/Layout';
import Home from './pages/Home';
import Tools from './pages/Tools';
import PublishedProducts from './pages/PublishedProducts';
import AudioCompare from './pages/AudioCompare';
import DiscoveryLab from './pages/DiscoveryLab';
import ManualCompareWorkspace from './pages/ManualCompareWorkspace';
import Submit from './pages/Submit';
import DeveloperSubmit from './pages/DeveloperSubmit';
import WebsitePrices from './pages/WebsitePrices';
import WebsiteAdmin from './pages/WebsiteAdmin';
import Account from './pages/Account';
import Operations from './pages/Operations';
import Guides from './pages/Guides';
import About from './pages/About';
import Feedback from './pages/Feedback';
import Soon from './pages/Soon';

// 同步 <html lang>
function LocaleSync({ locale }: { locale: Locale }) {
  useEffect(() => {
    document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
  }, [locale]);
  return null;
}

function LocaleShell() {
  const { lang } = useParams();
  if (!isLocale(lang)) return <Navigate to="/zh" replace />;

  return (
    <LocaleProvider locale={lang}>
      <CurrencyProvider initial={lang === 'en' ? 'USD' : 'CNY'}>
        <UnifiedProvider>
          <CompareProvider>
            <LocaleSync locale={lang} />
            <Layout>
              <Routes>
                <Route index element={<Home />} />
                <Route path="discovery-lab" element={<DiscoveryLab />} />
                <Route path="tools" element={<Tools />} />
                <Route path="tools/:slug" element={<PublishedProducts mode="detail" />} />
                <Route path="alternatives" element={<PublishedProducts mode="alternatives-index" />} />
                <Route path="alternatives/:slug" element={<PublishedProducts mode="alternatives" />} />
                <Route path="compare" element={<PublishedProducts mode="compare" />} />
                <Route path="compare/:pair" element={<PublishedProducts mode="compare" />} />
                <Route path="compare/tts" element={<AudioCompare key="voice" kind="voice" />} />
                <Route path="compare/music" element={<AudioCompare key="music" kind="music" />} />
                <Route path="calculator/voice" element={<AudioCompare key="voice" kind="voice" />} />
                <Route path="calculator/music" element={<AudioCompare key="music" kind="music" />} />
                <Route path="calculator" element={<ManualCompareWorkspace />} />
                <Route path="manual-compare" element={<ManualCompareWorkspace />} />
                <Route path="guides" element={<Guides />} />
                <Route path="about" element={<About />} />
                <Route path="feedback" element={<Feedback />} />
                <Route path="submit" element={<Submit />} />
                <Route path="submit/website" element={<DeveloperSubmit />} />
                <Route path="websites" element={<WebsitePrices />} />
                <Route path="account" element={<Account />} />
                <Route path="admin" element={<WebsiteAdmin />} />
                <Route path="admin/operations" element={<Operations />} />
                <Route path="*" element={<Soon />} />
              </Routes>
            </Layout>
          </CompareProvider>
        </UnifiedProvider>
      </CurrencyProvider>
    </LocaleProvider>
  );
}

function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route path="/" element={<Navigate to="/zh" replace />} />
        <Route path="/manual-compare" element={<Navigate to="/zh/manual-compare" replace />} />
        <Route path="/compare/tts" element={<Navigate to="/zh/compare/tts" replace />} />
        <Route path="/compare/music" element={<Navigate to="/zh/compare/music" replace />} />
        <Route path="/:lang/*" element={<LocaleShell />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
