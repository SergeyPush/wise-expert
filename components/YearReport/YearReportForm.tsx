import React from 'react';
import { useForm } from 'react-hook-form';
import InputMask from 'react-input-mask';
import Button from '@/components/Button/Button';
import InputLabel from '@/components/Contacts/InputLabel';
import { useGlobalContext } from '@/context/GlobalContext';
import { sendTelegramMessage } from '@/utils/telegram.utils';
import { HONEYPOT_FIELD, MAX_VALUE_LENGTH } from '@/utils/submit.utils';

/**
 * Форма «Запис на подачу звітності» — перенос n8n-формы воркфлоу
 * «Yearly report». Шлёт в общий /api/submit: заявка попадает в рабочий
 * Telegram-чат (как раньше из n8n) и дополнительно в CRM.
 */

export const REPORT_TYPES = ['ФОП', 'ТОВ', 'Інше'] as const;

interface YearReportFields {
  reportType: string;
  taxSystem: string;
  notes: string;
  phone: string;
  name: string;
  [HONEYPOT_FIELD]?: string;
}

// общий класс полей — как в ContactForm
const INPUT_CLASS =
  'font-normal px-4 py-3 border border-color-border rounded-xl placeholder:text-color-muted bg-color-light-gray focus:border-color-blue focus:bg-color-white focus:outline-none transition-all duration-200';

/**
 * Тело для /api/submit. name/phone/question — поля, которые понимает CRM;
 * остальное — подписи по-украински, они же строки в Telegram-сообщении.
 * «Заявка» первой, чтобы в чате сразу было видно, что это звітність.
 */
export function toSubmitBody(data: YearReportFields): Record<string, string> {
  return {
    Заявка: 'Подача звітності',
    name: data.name,
    phone: data.phone,
    'Форма звітності': data.reportType,
    'Система оподаткування, група': data.taxSystem,
    question: data.notes,
    [HONEYPOT_FIELD]: data[HONEYPOT_FIELD] ?? '',
  };
}

const YearReportForm = () => {
  const {
    handleSubmit,
    register,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<YearReportFields>({ mode: 'onBlur', defaultValues: { reportType: 'ФОП' } });

  const { showConfirmation } = useGlobalContext();
  // ошибка отправки на сервер (не валидации) — показывается под кнопкой
  const [submitError, setSubmitError] = React.useState(false);

  const onSubmit = async (data: YearReportFields) => {
    setSubmitError(false);
    try {
      await sendTelegramMessage(toSubmitBody(data));
      showConfirmation(true);
      // чистим только после успешной отправки
      reset();
    } catch (err) {
      // данные остаются в форме — можно повторить
      console.error(err);
      setSubmitError(true);
    }
  };

  return (
    <form
      className={'p-6 md:p-8 bg-color-white rounded-2xl shadow-elevated flex flex-col gap-5'}
      onSubmit={handleSubmit(onSubmit)}
    >
      {/* Форма звітності: радио-кнопки в виде «пилюль» */}
      <fieldset>
        <legend className={'mb-2 text-sm font-medium text-color-black'}>Форма звітності</legend>
        <div className={'flex gap-2'}>
          {REPORT_TYPES.map((type) => (
            <label key={type} className={'flex-1 cursor-pointer'}>
              <input
                type="radio"
                value={type}
                className={'peer sr-only'}
                {...register('reportType')}
              />
              <span
                className={
                  'block text-center px-4 py-3 rounded-xl border border-color-border bg-color-light-gray font-medium transition-all duration-200 peer-checked:border-color-blue peer-checked:bg-color-blue peer-checked:text-color-white peer-focus-visible:ring-2 peer-focus-visible:ring-color-blue'
                }
              >
                {type}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className={'flex flex-col'}>
        <InputLabel text={'Система оподаткування, група'} htmlFor={'taxSystem'} />
        <input
          id="taxSystem"
          type="text"
          className={INPUT_CLASS}
          placeholder="Напр.: єдиний податок, 3 група"
          maxLength={MAX_VALUE_LENGTH}
          {...register('taxSystem')}
        />
      </div>

      <div className={'flex flex-col'}>
        <InputLabel text={'Примітки'} htmlFor={'notes'} />
        <textarea
          id="notes"
          rows={3}
          className={`${INPUT_CLASS} resize-none`}
          placeholder="Що потрібно подати, терміни тощо"
          // тот же лимит, что и на сервере
          maxLength={MAX_VALUE_LENGTH}
          {...register('notes')}
        />
      </div>

      <div className={'flex flex-col relative'}>
        <InputLabel text={'Контактний телефон'} htmlFor={'phone'} required />
        <InputMask
          mask={'+38(099)999-99-99'}
          id="phone"
          type="text"
          aria-required="true"
          className={INPUT_CLASS}
          placeholder="Введіть телефон"
          {...register('phone', { required: true })}
        />
        {errors.phone && (
          <span className={'text-color-red text-sm absolute bottom-[-20px] ml-1'}>
            Телефон обов&apos;язковий
          </span>
        )}
      </div>

      <div className={'flex flex-col relative'}>
        <InputLabel text={'Імʼя'} htmlFor={'name'} required />
        <input
          id="name"
          type="text"
          aria-required="true"
          className={INPUT_CLASS}
          placeholder="Введіть ім'я"
          {...register('name', { required: true })}
        />
        {errors.name && (
          <span className={'text-color-red text-sm absolute bottom-[-20px] ml-1'}>
            Ім&apos;я обов&apos;язкове
          </span>
        )}
      </div>

      {/* Honeypot — как в ContactForm: человек не видит, бот заполняет */}
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className={'absolute -left-[9999px] w-px h-px opacity-0'}
        {...register(HONEYPOT_FIELD)}
      />

      <Button
        type={'submit'}
        format={'primary'}
        text={isSubmitting ? 'Відправляємо...' : 'Відправити'}
        size={'wide'}
        className="w-full mt-2"
        disabled={isSubmitting}
      />
      {submitError && (
        <p className={'text-color-red text-sm text-center'} role="alert">
          Не вдалося відправити заявку. Спробуйте ще раз або зателефонуйте нам.
        </p>
      )}
    </form>
  );
};

export default YearReportForm;
