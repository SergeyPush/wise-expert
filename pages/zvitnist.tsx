import React from 'react';
import { NextSeo } from 'next-seo';
import LandingShell from '@/components/Landing/LandingShell';
import Wrapper from '@/components/Wrapper';
import YearReportForm from '@/components/YearReport/YearReportForm';

/**
 * /zvitnist — запись на подачу звітності (бывшая n8n-форма «Yearly report»).
 * Ссылку раздают клиентам напрямую, поэтому страница закрыта от индексации
 * и не попадает в sitemap. LandingShell даёт шрифт, футер и модалку
 * «Ваше повідомлення відправлене».
 */
export default function ZvitnistPage() {
  return (
    <LandingShell>
      <NextSeo
        title="Запис на подачу звітності | WisExpert"
        description="Залиште заявку — бухгалтер WisExpert звʼяжеться з вами щодо подачі звітності."
        noindex
        nofollow
      />
      {/* Тёмная полоса сверху, как на /blog: хедер прозрачный с белым меню
          и на светлом фоне не читается */}
      <section className="bg-gradient-to-br from-color-black to-color-light-black pt-24 pb-10 md:pt-28 md:pb-12">
        <Wrapper>
          <div className="max-w-lg mx-auto text-center">
            <h1 className="text-2xl md:text-4xl font-bold text-color-white mb-3">
              Запис на подачу звітності
            </h1>
            <p className="text-color-white/70">
              Залиште дані — ми звʼяжемося з вами та підкажемо, що потрібно для подачі.
            </p>
          </div>
        </Wrapper>
      </section>
      <section className="bg-color-light-gray pt-12 pb-20 md:pt-16 md:pb-28">
        <Wrapper>
          <div className="max-w-lg mx-auto">
            <YearReportForm />
          </div>
        </Wrapper>
      </section>
    </LandingShell>
  );
}
