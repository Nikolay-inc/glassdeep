# Чек-лист релиза Glassdeep

Что сделать руками, чтобы игра попала в TestFlight, закрытый тест Google Play и потом в магазины. Код, тексты и сборки готовы, аккаунты и ключи — ваши. Пакет и bundle ID — `com.severgames.glassdeep`. Почта поддержки — `severgamessupport@gmail.com`.

Публичные ключи (`sb_publishable_…`, `goog_…`, `appl_…`, `ca-app-pub-…`) могут лежать в коде. Секретные (`sb_secret_…`, `service_role`, `sk_…`, `.p8`, `.jks`, JSON сервисного аккаунта, пароли) — только на вашем компьютере, в консолях сервисов или в секретах GitHub. Репозиторий открытый.

## Что нужно для теста, а что для выпуска

| Сервис | Без него в тесте | Для выпуска |
| --- | --- | --- |
| Supabase | нет аккаунтов и облака, мир хранится на телефоне | нужен |
| AdMob | идёт тестовая реклама Google | нужен |
| RevenueCat и товары | лавки нет, остальное работает | нужен |
| Firebase | события никуда не уходят, журнал `?stats=1` работает | желательно |

То есть первый тест можно начинать сразу, сервисы подключать потом.

## 1. Название

Рабочее — «Glassdeep: Mine & Smelt», по-русски «Glassdeep: шахта и плавильня». Поиск в сети и в App Store игр с таким именем не нашёл (28.12.2026). Базы товарных знаков не проверялись: загляните в [TMview](https://www.tmdn.org/tmview/) и [поиск USPTO](https://tmsearch.uspto.gov/), классы 9 и 41.

## 2. TestFlight

1. [Apple Developer](https://developer.apple.com/account/resources/identifiers/list): App ID `com.severgames.glassdeep` с In-App Purchase.
2. [App Store Connect](https://appstoreconnect.apple.com/apps): новое приложение, язык — английский, название из раздела 1.
3. Собрать и отправить:

   ```bash
   npm run cap:ios
   ```

   Команда ставит версию и номер сборки и открывает Xcode. Там Product → Archive → Distribute App → App Store Connect → Upload. Команда подписи уже в проекте. Номер сборки — число коммитов, поэтому сначала коммит.
4. App Store Connect → TestFlight: добавить себя во внутреннюю группу.

## 3. Google Play

1. **Ключ подписи**, один раз. Потерять его нельзя: копию и пароль — в менеджер паролей.

   ```bash
   mkdir -p android/keystore && /opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home/bin/keytool -genkeypair -v -keystore android/keystore/glassdeep-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```

   Рядом файл `android/keystore.properties` (в git не попадает):

   ```text
   storeFile=keystore/glassdeep-upload.jks
   storePassword=<пароль>
   keyAlias=upload
   keyPassword=<пароль>
   ```

2. **Сборка** — `artifacts/android/glassdeep-…-test.aab`:

   ```bash
   npm run android:bundle
   ```

3. **[Play Console](https://play.google.com/console)**: создать приложение (игра, бесплатная), подпись приложений Google включена, загрузить файл в закрытое тестирование.
4. **Закрытый тест**: личному аккаунту, созданному после ноября 2023 года, нужны 12 тестеров 14 дней подряд. Потом подаётся заявка на рабочую версию.

Поставить сборку на свой телефон без магазина: `npm run android:apk`, файл `artifacts/android/glassdeep-…-debug.apk`.

## 4. Карточки магазинов

- Тексты на 33 языках — `docs/store/<язык>.json`: название, подзаголовок, короткое и полное описание, ключевые слова. Длину проверяет `npm run store-check`. Переводы, кроме английского и русского, носители не читали.
- Скриншоты — `npm run store-shots`: по шесть на английском и русском для iPhone 6,3", 6,5" и 6,7", iPad 12,9" и Android.
- Ролики — `npm run promo`: копание, плавка, город, 13–14 секунд, без звука.
- Баннер 1024×500 и иконка 512×512 — `npm run store-banner`.
- Всё складывается в `artifacts/store/`, в git не попадает. После новых картинок запустите ещё раз.
- Иконка и заставка временные. Как появятся `app_icon` и `splash` из ART.md: `npm run art:add`, потом `npm run icons`.
- Google Play просит отмечать картинки, сделанные с помощью ИИ: отметьте иконку, баннер и скриншоты.

**Анкеты.** Возраст 13+. Категория — «Головоломки». Есть реклама и покупки, случайных товаров за деньги нет, азартных игр нет. Динамит взрывает камни, людей в кадре взрыва нет.

**Данные** (App Privacy и «Безопасность данных»): почта и прогресс — только с аккаунтом, покупки, события игры, рекламный ID; AdMob сам собирает примерный регион по IP и диагностику. То же написано в `public/legal/privacy.html`.

**Страницы** выходят вместе с игрой после пуша в `main`:

- https://nikolay-inc.github.io/glassdeep/legal/privacy.html
- https://nikolay-inc.github.io/glassdeep/legal/terms.html
- https://nikolay-inc.github.io/glassdeep/legal/delete.html — её Google просит для удаления аккаунта.

Прочитайте их: это юридические тексты от имени Sever Games, юрист их не смотрел.

## 5. Сервисы

- **Supabase.** Новый проект, в SQL Editor выполнить `supabase/001_init.sql`. Адрес и публичный ключ — в `.env.local` и `.env.app` по образцу `.env.example`, для сайта — в Variables репозитория на GitHub. Удаление аккаунта и вход проверить на телефоне.
- **AdMob.** Два приложения, в каждом блоки Rewarded и Interstitial, сообщения GDPR и IDFA. ID блоков — в `LIVE` в `src/money/config.ts`, ID приложений — туда же, в `Info.plist` и `AndroidManifest.xml`: их сверяет тест. Свои телефоны добавить в тестовые устройства.
- **RevenueCat.** Право `no_ads` для `starter` и `noads`, публичные ключи — в `REVENUECAT` в `src/money/config.ts`. Товары с одинаковыми ID в обоих магазинах:

  | ID | Тип | Цена |
  | --- | --- | --- |
  | `com.severgames.glassdeep.starter` | навсегда | $3.99 |
  | `com.severgames.glassdeep.noads` | навсегда | $4.99 |
  | `com.severgames.glassdeep.coins_s` (250 монет) | расходуемый | $0.99 |
  | `com.severgames.glassdeep.coins_m` (900 монет) | расходуемый | $2.99 |
  | `com.severgames.glassdeep.coins_l` (2500 монет) | расходуемый | $6.99 |
  | `com.severgames.glassdeep.tools` | расходуемый | $1.99 |

- **Firebase.** `GoogleService-Info.plist` — в `ios/App/App/`, `google-services.json` — в `android/app/`, в git их не класть. Потом `npm i @capacitor-firebase/analytics@7.5.0` и `npm run cap:sync`. До этого пакет не ставить: без файлов приложение падает при запуске.

## 6. Сборка для выпуска

Обычные сборки показывают тестовую рекламу, в рабочую версию их не переводить. Боевые, когда заполнен `LIVE`:

```bash
npm run cap:ios:store
```

```bash
npm run android:bundle -- --store
```

Перед выпуском поднять версию в `package.json` до `1.0.0`. После выхода связать приложение с магазином в AdMob: до проверки рекламы не будет.

## 7. Перед каждой отправкой

`npm test`, `npm run i18n-check`, `npm run store-check`, `npm run verify` и `npm run build` зелёные. На телефоне: запуск, участок, обвал, город, «Вся шахта», сворачивание, звук, напоминание, вход и удаление аккаунта, ролик, покупка и «Вернуть покупки».
