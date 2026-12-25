import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ArrowRight, Globe, Calendar, Bell, Layout, BarChart3, Check } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { BOARD_ASSETS, VISION_TEMPLATES } from '../lib/templates.ts';
import { LANGUAGE_OPTIONS } from '../i18n/translations.ts';

const FAQS = [
  {
    q: 'Is my vision board private by default?',
    a: 'Yes. Every vision board, goal, reminder, and uploaded image is strictly scoped to your personal account. Boards only become visible to others if you explicitly enable a shareable link.',
  },
  {
    q: 'How do reminders work when I close the website?',
    a: 'Reminders are stored in the PostgreSQL database and processed by a server-side scheduler with retry handling and deduplication. When SMTP email credentials are configured, email reminders are sent directly from the server.',
  },
  {
    q: 'Will switching languages translate my personal goals?',
    a: 'Never. Switching between English, Telugu, Hindi, and Tamil updates the interface navigation, labels, forms, and system messages while preserving every word you wrote in your goals and vision boards.',
  },
  {
    q: 'Can I download or print my completed vision board?',
    a: 'Yes. Inside the Vision Board Studio you can export your exact board layout as a high-resolution PNG image, a printable PDF document, or send it directly to your printer.',
  },
];

const TESTIMONIALS = [
  {
    name: 'Ananya Reddy',
    role: 'Graduate Student, Hyderabad',
    quote: 'Switching the workspace into Telugu helped me organize my exam plan clearly. Breaking each semester goal into dated milestones raised my study consistency.',
  },
  {
    name: 'Rohan Kulkarni',
    role: 'Product Manager, Pune',
    quote: 'Instead of keeping screenshots scattered in folders, my career board sits beside real deadlines and weekly check-ins. I closed three major quarterly goals ahead of schedule.',
  },
  {
    name: 'Kavya Subramanian',
    role: 'Independent Designer, Chennai',
    quote: 'The studio feels calm and uncluttered. I exported my studio vision board as a PDF, printed it for my desk, and review my monthly progress chart every Sunday.',
  },
];

export function LandingPage() {
  const { t, language, setLanguage, firebaseUser } = useApp();
  const navigate = useNavigate();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const featuredTemplates = VISION_TEMPLATES.filter((tpl) => tpl.previewImage).slice(0, 4);

  const handlePrimaryCta = () => {
    navigate(firebaseUser ? '/studio' : '/auth?mode=register');
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#292524] dark:bg-[#141215] dark:text-[#F5F2EB]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 dark:bg-[#141215]/95 backdrop-blur border-b border-stone-200 dark:border-stone-800">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single wordmark */}
          <a
            href="/"
            className="font-display text-lg font-bold tracking-tight text-[#292524] dark:text-[#F5F2EB] whitespace-nowrap shrink-0"
          >
            DREAVIQUE
          </a>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600 dark:text-stone-300">
            <a href="#how-it-works" className="hover:text-[#292524] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t('nav.howItWorks')}
            </a>
            <a href="#features" className="hover:text-[#292524] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t('nav.features')}
            </a>
            <a href="#templates" className="hover:text-[#292524] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t('nav.templates')}
            </a>
            <a href="#faq" className="hover:text-[#292524] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t('nav.faq')}
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate(firebaseUser ? '/dashboard' : '/auth')}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#292524] text-white dark:bg-[#A78BFA] dark:text-[#141215] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              {firebaseUser ? t('nav.dashboard') : t('nav.signIn')}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-[1200px] mx-auto px-6 py-14 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <h1
              className="font-display font-bold tracking-tight text-[#292524] dark:text-[#F5F2EB] leading-[1.1] mb-5"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', textWrap: 'balance' }}
            >
              {t('landing.heroTitle')}
            </h1>
            <p className="text-base lg:text-lg text-stone-600 dark:text-stone-300 leading-relaxed mb-8 max-w-lg">
              {t('landing.heroSubtitle')}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handlePrimaryCta}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#6D28D9] text-white text-sm font-medium hover:bg-[#5B21B6] transition-colors whitespace-nowrap shrink-0"
              >
                {t('landing.ctaPrimary')}
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#templates"
                className="inline-flex items-center px-5 py-3 rounded-lg border border-stone-300 dark:border-stone-700 text-sm font-medium text-[#292524] dark:text-[#F5F2EB] hover:bg-[#FFF9F0] dark:hover:bg-[#1F1C22] transition-colors whitespace-nowrap shrink-0"
              >
                {t('landing.ctaSecondary')}
              </a>
            </div>
            <p className="mt-6 text-xs text-stone-500 dark:text-stone-400">
              English · తెలుగు · हिन्दी · தமிழ்
            </p>
          </div>

          <div className="lg:col-span-7">
            <div className="h-full min-h-[300px] lg:min-h-[440px] rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-[#FFF9F0] dark:bg-[#1F1C22]">
              <img
                src={BOARD_ASSETS.heroDesk}
                alt="Sunlit wooden desk with an arranged physical vision board, coastal travel photographs, pressed lavender, and linen journal"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width quiet summary strip below split hero */}
        <div className="mt-14 pt-8 border-t border-stone-200 dark:border-stone-800 grid grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <p className="font-mono-tabular text-2xl font-medium text-[#292524] dark:text-[#F5F2EB]">10</p>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">Editable vision board templates</p>
          </div>
          <div>
            <p className="font-mono-tabular text-2xl font-medium text-[#292524] dark:text-[#F5F2EB]">4</p>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">Regional interface languages</p>
          </div>
          <div>
            <p className="font-mono-tabular text-2xl font-medium text-[#292524] dark:text-[#F5F2EB]">PNG · PDF</p>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">Print-ready board exports</p>
          </div>
          <div>
            <p className="font-mono-tabular text-2xl font-medium text-[#292524] dark:text-[#F5F2EB]">24/7</p>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">Server-side reminder scheduling</p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="bg-[#FFF9F0] dark:bg-[#1B181E] border-y border-stone-200 dark:border-stone-800 py-20">
        <div className="max-w-[1200px] mx-auto px-6">
          <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight mb-12 max-w-xl" style={{ textWrap: 'balance' }}>
            {t('landing.sectionHow')}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            <div>
              <p className="font-mono-tabular text-xs text-stone-500 dark:text-stone-400 mb-3">01.</p>
              <h3 className="font-display text-lg font-semibold mb-2">Visualize on one canvas</h3>
              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                Start with a curated template or blank board. Upload photos, add quotes, arrange goal cards, and let autosave protect every adjustment.
              </p>
            </div>
            <div>
              <p className="font-mono-tabular text-xs text-stone-500 dark:text-stone-400 mb-3">02.</p>
              <h3 className="font-display text-lg font-semibold mb-2">Break dreams into milestones</h3>
              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                Connect goals with start dates, target deadlines, priorities, and step-by-step milestones that calculate progress automatically.
              </p>
            </div>
            <div>
              <p className="font-mono-tabular text-xs text-stone-500 dark:text-stone-400 mb-3">03.</p>
              <h3 className="font-display text-lg font-semibold mb-2">Review, adjust, and finish</h3>
              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                Receive scheduled reminders, inspect upcoming deadlines on your calendar, and track achievement trends across every life category.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Features — Asymmetric Bento Grid */}
      <section id="features" className="max-w-[1200px] mx-auto px-6 py-20">
        <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight mb-12 max-w-xl" style={{ textWrap: 'balance' }}>
          {t('landing.sectionFeatures')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-8 flex flex-col justify-between">
            <div>
              <Layout className="w-5 h-5 text-[#6D28D9] dark:text-[#A78BFA] mb-4" />
              <h3 className="font-display text-xl font-semibold mb-2">Interactive Vision Board Studio</h3>
              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed max-w-xl">
                Drag, resize, duplicate, undo/redo, zoom, layer, and style text blocks, uploaded photography, motivational quotes, and decorative elements with automatic database saving.
              </p>
            </div>
            <div className="mt-8 grid grid-cols-3 gap-4 pt-6 border-t border-stone-100 dark:border-stone-800 text-xs text-stone-500 dark:text-stone-400">
              <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />Autosave sync</div>
              <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />Touch ready</div>
              <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />PNG & PDF export</div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-8">
            <Bell className="w-5 h-5 text-[#6D28D9] dark:text-[#A78BFA] mb-4" />
            <h3 className="font-display text-xl font-semibold mb-2">Smart Reminders</h3>
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
              Schedule daily, weekly, deadline, milestone, and check-in alerts processed on the server with duplicate protection.
            </p>
          </div>

          <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-8">
            <Calendar className="w-5 h-5 text-[#6D28D9] dark:text-[#A78BFA] mb-4" />
            <h3 className="font-display text-xl font-semibold mb-2">Unified Calendar</h3>
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
              View every goal deadline, milestone checkpoint, and scheduled reminder across monthly and weekly timelines.
            </p>
          </div>

          <div className="md:col-span-2 bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-8">
            <BarChart3 className="w-5 h-5 text-[#6D28D9] dark:text-[#A78BFA] mb-4" />
            <h3 className="font-display text-xl font-semibold mb-2">Real Progress Analytics & Achievements</h3>
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed max-w-xl">
              Calculated directly from your saved goals and milestones — see completion percentages, overdue alerts, category breakdowns, weekly activity, and earned achievement badges.
            </p>
          </div>
        </div>
      </section>

      {/* Templates Showcase */}
      <section id="templates" className="bg-[#FFF9F0] dark:bg-[#1B181E] border-y border-stone-200 dark:border-stone-800 py-20">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight mb-2">
                {t('landing.sectionTemplates')}
              </h2>
              <p className="text-sm text-stone-600 dark:text-stone-400">
                10 curated layouts spanning life, study, career, finance, travel, wellness, and minimalist focus.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(firebaseUser ? '/templates' : '/auth?mode=register')}
              className="text-sm font-medium text-[#6D28D9] dark:text-[#A78BFA] hover:underline whitespace-nowrap shrink-0"
            >
              Browse all 10 templates
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featuredTemplates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => navigate(firebaseUser ? '/templates' : `/auth?mode=register`)}
                className="group text-left bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden hover:border-stone-400 dark:hover:border-stone-600 transition-colors"
              >
                <div className="aspect-[4/3] overflow-hidden bg-stone-100 dark:bg-stone-900">
                  <img
                    src={tpl.previewImage}
                    alt={t(tpl.titleKey)}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <h3 className="font-display text-sm font-semibold text-[#292524] dark:text-[#F5F2EB] mb-1">
                    {t(tpl.titleKey)}
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-2">
                    {t(tpl.descriptionKey)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Language Accessibility Preview */}
      <section className="max-w-[1200px] mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <Globe className="w-5 h-5 text-[#6D28D9] dark:text-[#A78BFA] mb-4" />
            <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight mb-3">
              {t('landing.sectionLanguages')}
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
              Click any language below to preview the interface immediately. Your selection is saved to your account profile while keeping your personal goal entries untouched.
            </p>
          </div>
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => void setLanguage(opt.code)}
                className={`px-4 py-5 rounded-xl border text-center transition-colors ${
                  language === opt.code
                    ? 'bg-[#292524] text-white border-[#292524] dark:bg-[#A78BFA] dark:text-[#141215] dark:border-[#A78BFA]'
                    : 'bg-white dark:bg-[#1F1C22] border-stone-200 dark:border-stone-800 hover:border-stone-400'
                }`}
              >
                <p className="text-base font-semibold mb-0.5">{opt.nativeLabel}</p>
                <p className={`text-xs ${language === opt.code ? 'opacity-80' : 'text-stone-500 dark:text-stone-400'}`}>
                  {opt.label}
                </p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="bg-[#FFF9F0] dark:bg-[#1B181E] border-y border-stone-200 dark:border-stone-800 py-20">
        <div className="max-w-[1200px] mx-auto px-6">
          <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight mb-10">
            {t('landing.sectionTestimonials')}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((item) => (
              <div
                key={item.name}
                className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6 flex flex-col justify-between"
              >
                <p className="font-serif-editorial text-lg leading-relaxed text-[#292524] dark:text-[#F5F2EB] mb-6">
                  “{item.quote}”
                </p>
                <div className="text-xs text-stone-500 dark:text-stone-400">
                  <span className="font-medium text-[#292524] dark:text-[#F5F2EB]">{item.name}</span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span>{item.role}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="max-w-[820px] mx-auto px-6 py-20">
        <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight mb-8 text-center">
          {t('landing.sectionFaq')}
        </h2>
        <div className="divide-y divide-stone-200 dark:divide-stone-800 border-y border-stone-200 dark:border-stone-800">
          {FAQS.map((faq, idx) => (
            <div key={faq.q}>
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full py-5 flex items-center justify-between gap-4 text-left"
              >
                <span className="font-medium text-sm sm:text-base text-[#292524] dark:text-[#F5F2EB]">{faq.q}</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 text-stone-500 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`}
                />
              </button>
              {openFaq === idx && (
                <p className="pb-5 text-sm text-stone-600 dark:text-stone-400 leading-relaxed max-w-2xl">
                  {faq.a}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-[#141215]">
        <div className="max-w-[1200px] mx-auto px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm">
            <span className="font-display font-bold tracking-tight">DREAVIQUE</span>
            <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">·</span>
            <span className="text-stone-500 dark:text-stone-400 text-xs">Visualize Your Dreams. Plan Your Journey.</span>
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            © {new Date().getFullYear()} DREAVIQUE. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
