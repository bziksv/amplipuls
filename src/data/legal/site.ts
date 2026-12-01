/** Реквизиты из politics-amplipuls.png / cookies-amplipuls.png / rules-recomendation-amplipuls.png */
export const legalSite = {
  operatorName: 'ООО «ВИЛМЕД»',
  operatorShort: 'ООО «ВИЛМЕД»',
  inn: '3662302802',
  ogrn: '1223600020599',
  kpp: '366201001',
  site: 'https://amplipuls.su/',
  siteHost: 'amplipuls.su',
  email: 'info@vilmed.ru',
  phone: '+7 (499) 113-02-70',
  phoneTel: '+74991130270',
  addressLegal:
    '394026, Россия, Воронежская обл., г. Воронеж, пр-кт Московский, д. 19, помещ. 1/19',
  addressStore:
    '394026, Россия, Воронежская обл., г. Воронеж, пр-кт Московский, д. 19, помещ. 1/19',
  urls: {
    personalData: '/upload/politics-amplipuls.png',
    consent: '/upload/soglasie-pdn-amplipuls.png',
    cookie: '/upload/cookies-amplipuls.png',
    recommendation: '/upload/rules-recomendation-amplipuls.png',
  },
} as const;

/** Сторонние сервисы, реально используемые на amplipuls.su (Layout.astro, body.html). */
export const legalThirdPartiesOnSite = [
  'mc.yandex.ru / mc.yandex.com — Яндекс.Метрика',
  'api-maps.yandex.ru / core-renderer-tiles.maps.yandex.net — Яндекс.Карты',
] as const;
