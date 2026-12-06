import React from 'react';
import Link from 'next/link';
import { nunito } from '@/styles/fonts';
import Footer from '@/components/Footer/Footer';
import Wrapper from '@/components/Wrapper';

export default function NotFoundPage() {
  return (
    <main className={nunito.className}>
      {/* Тёмный фон, как hero на /blog и /zvitnist: хедер прозрачный с белым
          меню — на белом фоне его не было видно. Раньше «404» была
          text-color-light-gray на белом и почти сливалась с фоном */}
      <section className="min-h-[calc(100vh-80px)] flex items-center bg-gradient-to-br from-color-black to-color-light-black">
        <Wrapper>
          <div className="flex flex-col items-center text-center pt-32 pb-24">
            {/* Градиентный текст: синий бренда → светло-синий, хорошо читается на тёмном */}
            <span className="block text-[140px] md:text-[200px] font-extrabold leading-none select-none bg-gradient-to-b from-color-blue-light to-color-blue bg-clip-text text-transparent">
              404
            </span>
            <h1 className="text-2xl md:text-3xl font-bold text-color-white mt-4 mb-4">
              Сторінку не знайдено
            </h1>
            <p className="text-color-white/70 text-base max-w-md mb-10 leading-relaxed">
              На жаль, сторінка, яку ви шукаєте, не існує або була переміщена.
              Перевірте правильність URL-адреси або скористайтесь посиланнями нижче.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Link
                href="/"
                className="cursor-pointer font-semibold transition-all duration-200 text-sm lg:text-base rounded-xl text-center px-6 py-2.5 text-color-white bg-color-blue hover:bg-color-blue-dark active:scale-[0.98] shadow-soft hover:shadow-elevated"
              >
                На головну →
              </Link>
              {/* Вторичная кнопка: белая обводка вместо серой — на тёмном фоне */}
              <Link
                href="/blog"
                className="cursor-pointer font-semibold transition-all duration-200 text-sm lg:text-base rounded-xl text-center px-6 py-2.5 text-color-white border-2 border-color-white/30 bg-transparent hover:border-color-white hover:bg-color-white/10"
              >
                Перейти до блогу
              </Link>
            </div>
          </div>
        </Wrapper>
      </section>
      <Footer />
    </main>
  );
}
