/* ==================== AURATERM BUILT-IN DOCUMENTATION (СПРАВКА / 5 LANGUAGES) ==================== */
window.AuraHelpDocs = (() => {
  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  const UI_STRINGS = {
    ru: {
      title: '📖 Справка и руководство AuraTerm',
      sub: 'Подробные объяснения всех функций с живыми примерами.',
      search: 'Поиск по справке (например: ONU, подсеть, макрос, таймер, логи, RDP)…',
      empty: 'В справке ничего не найдено по запросу'
    },
    en: {
      title: '📖 AuraTerm Help & User Guide',
      sub: 'Clear guides and practical examples for every major feature.',
      search: 'Search help (e.g. ONU, subnet, macro, timer, logs, RDP, chmod)…',
      empty: 'No help topics found for'
    },
    de: {
      title: '📖 AuraTerm Hilfe & Handbuch',
      sub: 'Ausführliche Erklärungen aller Funktionen mit Praxisbeispielen.',
      search: 'Hilfe durchsuchen (z.B. ONU, Subnetz, Makro, Timer, Logs, RDP)…',
      empty: 'Keine Hilfethemen gefunden für'
    },
    es: {
      title: '📖 Ayuda y Guía de AuraTerm',
      sub: 'Explicaciones detalladas de todas las funciones con ejemplos prácticos.',
      search: 'Buscar en la ayuda (ej.: ONU, subred, macro, temporizador, logs, RDP)…',
      empty: 'No se encontraron temas de ayuda para'
    },
    zh: {
      title: '📖 AuraTerm 帮助与使用指南',
      sub: '所有核心功能的详细说明与实用示例。',
      search: '搜索帮助（例如：ONU、子网、宏、定时、日志、RDP、chmod）…',
      empty: '未找到相关的帮助主题：'
    }
  };

  const TOPICS_BY_LANG = {
    ru: [
      {
        id: 'vars',
        icon: '🧪',
        title: 'Панель переменных и Конструктор (ONU / Свитч / Docker / Свои)',
        summary: 'Как подставлять меняющиеся порты, MAC, VLAN или имена сервисов в макросы одним кликом.',
        keywords: 'onu olt epon порт слот переменные конструктор шаблон свитч docker linux захват вкладка {slot} {port1}',
        html: `
          <p><b>Зачем это нужно:</b> в работе с оборудованием вы часто выполняете 5–10 повторяющихся команд для одного и того же меняющегося объекта — порта OLT, MAC-адреса, VLAN или сервиса. Вместо того чтобы каждый раз печатать команду руками, вы вводите параметры <b>один раз в верхней панели</b>, а макросы подставляют их сами.</p>
          <h4>1. Готовые режимы и свой конструктор</h4>
          <ul>
            <li>Нажмите на кнопку-метку слева на панели (по умолчанию <b>ONU ▾</b>) — можно мгновенно переключиться между готовыми режимами: <b>EPON / ONU</b> (<code>0 / П1 : П2</code>), <b>Свитч / Сеть</b> (<code>Порт · VLAN · MAC/IP</code>) и <b>Linux / Docker</b> (<code>Сервис · Параметр</code>).</li>
            <li>Выберите <b>«⚙ Конструктор профилей…»</b>, чтобы создать собственный набор из <b>1–4 полей</b> под вашу работу (например, MikroTik, Cisco или БД): задайте подпись, короткий ключ (латиницей, напр. <code>vlan</code>), разделитель (<code>/</code>, <code>:</code>, <code>-</code> или без него) и значение по умолчанию.</li>
            <li>Если панель сейчас не нужна — нажмите <b>«—»</b> на её правом краю: она свернётся в крошечную кнопку <code>{x}</code>.</li>
          </ul>
          <h4>2. Как использовать переменные внутри макросов</h4>
          <p>В редакторе шага макроса доступны <b>два способа</b> (оба работают одновременно):</p>
          <ul>
            <li><b>Кнопки-чипы <code>+ {ключ}</code>:</b> нажмите чип — переменная вставится прямо в текст команды. Примеры:<br>
              <code class="help-code">show running-config interface ePON {slot}/{port1}:{port2}</code><br>
              <code class="help-code">docker logs {arg} {service}</code>
            </li>
            <li><b>Галочки Слот / Порт 1 / Порт 2 (для EPON / ONU):</b> если в тексте нет <code>{...}</code>, отмеченные поля автоматически допишутся в конец строки через <code>/</code> и <code>:</code>.</li>
          </ul>
          <h4>3. Быстрые фишки для скорости</h4>
          <ul>
            <li><b>Умная вставка:</b> скопируйте откуда угодно <code>0/14:38</code> или <code>ePON 0/14:38</code> и вставьте (Ctrl+V) в любое поле режима ONU — значения сами разложатся по трём ячейкам.</li>
            <li><b>Быстрый переход по ячейкам:</b> клавиши <code>/</code>, <code>:</code> и <code>Enter</code> сразу переводят курсор в следующее поле.</li>
            <li><b>Захват из консоли:</b> выделите в терминале <code>0/14:38</code>, MAC-адрес или имя сервиса → нажмите <b>ПКМ → «⚡ В панель переменных»</b> — значение улетит прямо наверх.</li>
            <li><b>Свои значения на каждую вкладку:</b> включите галочку в меню <b>ONU ▾</b>, и на вкладке OLT-1 будет помниться <code>0/3:8</code>, а на вкладке OLT-2 — <code>0/14:38</code>.</li>
          </ul>
        `
      },
      {
        id: 'subnets',
        icon: '🌐',
        title: 'Автологин по подсетям CIDR и приоритет учётных данных',
        summary: 'Как настроить один логин-пароль на сотни IP-адресов и переопределять его для отдельных узлов.',
        keywords: 'подсеть cidr маска диапазон автологин приоритет telnet ssh regex приглашение проверка ip',
        html: `
          <p>Вам не нужно сохранять каждый IP по отдельности. Задайте правило на целую подсеть — и при подключении к любому адресу из этого диапазона AuraTerm сам подставит логин, пароль и при желании выполнит стартовый макрос (например, <code>enable → config</code>).</p>
          <h4>Порядок приоритета (от высшего к низшему)</h4>
          <ol>
            <li><b>Ручной ввод</b> — если вы явно ввели логин/пароль в окне «Новое подключение» или в адресной строке (<code>user@192.168.1.1</code>).</li>
            <li><b>Закладка конкретного IP</b> — личный логин/пароль отдельной закладки всегда важнее правил подсетей.</li>
            <li><b>Правило подсети</b> — если подходят несколько правил, побеждает <b>самый узкий диапазон</b> (например, <code>/24</code> важнее <code>/16</code>), а правило для конкретного протокола важнее правила «Для всех протоколов».</li>
            <li><b>Интерактивный вход</b> — если ничего не совпало, терминал просто передаст ввод вам.</li>
          </ol>
          <h4>Поддерживаемые форматы адресов (любые IPv4, ниже примеры)</h4>
          <ul>
            <li>CIDR: <code class="help-code">10.0.0.0/16</code>, <code class="help-code">192.168.1.0/24</code></li>
            <li>Маска со звёздочками: <code class="help-code">10.0.*.*</code></li>
            <li>Диапазон: <code class="help-code">192.168.1.1-192.168.1.254</code></li>
          </ul>
          <div class="help-tip">💡 Вкладка <b>Подсети → «Проверка автологина по IP»</b> позволяет заранее ввести любой IP и увидеть, какое именно правило или закладка сработает перед реальным подключением.</div>
        `
      },
      {
        id: 'macros',
        icon: '▶',
        title: 'Макросы, сниппеты, таймеры и защита «Опасный макрос»',
        summary: 'Пошаговые сценарии, вставка без Enter, циклический запуск по таймеру и индивидуальный клик.',
        keywords: 'макрос сниппет таймер повтор цикл запись пауза enter шаг опасный подтверждение reboot клик группы',
        html: `
          <p>Макрос — это последовательность действий, которую можно запустить одним или двойным кликом, горячей клавишей или через быстрое меню <b>Ctrl+Space</b>.</p>
          <h4>Типы шагов в редакторе макроса</h4>
          <ul>
            <li><b>Текст</b> — вводит команду (с поддержкой переменных <code>{ключ}</code> и опциональной задержкой между символами).</li>
            <li><b>Клавиша</b> — нажимает <code>Enter</code>, <code>Tab</code>, <code>Ctrl+C</code>, <code>Escape</code> и др.</li>
            <li><b>Пауза (мс)</b> — ждёт указанное число миллисекунд (например, <code>60 мс</code> между <code>enable</code> и <code>config</code>).</li>
            <li><b>Ждать текст</b> — ждёт появления нужного приглашения от сервера перед следующим шагом.</li>
            <li><b>Вызвать макрос</b> — запускает другой макрос как подпрограмму.</li>
          </ul>
          <h4>Полезные возможности</h4>
          <ul>
            <li><b>● Запись:</b> нажмите кнопку записи, выполните нужные команды в терминале и остановите запись — шаги соберутся автоматически.</li>
            <li><b>📝 Режим сниппета:</b> вставляет текст команды (с подставленными переменными) в терминал <b>без нажатия Enter</b>, чтобы дописать параметры вручную. Любой обычный макрос также можно вставить без Enter кнопкой буфера обмена при наведении.</li>
            <li><b>⏱ Запуск по таймеру:</b> задайте автоматический повтор (интервал в секундах и длительность в минутах) внутри редактора макроса или запускайте любой макрос на лету через иконку часов при наведении. Повторный клик по работающей (подсвеченной) карточке или кнопка <b>■ Стоп</b> внизу сразу прерывает цикл.</li>
            <li><b>Индивидуальный клик (1× / 2×):</b> помимо общей настройки, внутри каждого макроса можно отдельно задать одинарный или двойной клик для запуска.</li>
            <li><b>⚠ Опасный макрос:</b> поставьте эту галочку для команд вроде <code>reboot</code>, <code>write</code> или <code>template-apply</code> — перед отправкой программа покажет окно подтверждения с именем активного хоста и подставленным портом.</li>
            <li><b>Группы и сортировка:</b> создавайте сворачиваемые папки, перетаскивайте макросы мышкой за ручку <code>⋮⋮</code> между папками и меняйте порядок самих папок.</li>
          </ul>
        `
      },
      {
        id: 'profiles',
        icon: '👤',
        title: 'Профили рабочего пространства',
        summary: 'Независимые наборы закладок, подсетей и макросов для разных объектов, филиалов или клиентов.',
        keywords: 'профиль рабочее пространство переключение нижняя панель закладки макросы подсети',
        html: `
          <p>Переключатель профилей находится в <b>левом нижнем углу</b> (в строке состояния). У каждого профиля свой независимый список <b>закладок IP</b>, <b>правил подсетей</b> (включая автологин) и <b>макросов</b>.</p>
          <ul>
            <li>Нажмите на текущий профиль снизу → выберите другой профиль в 1 клик или откройте <b>«⚙ Управление профилями…»</b>.</li>
            <li>Каждому профилю можно задать название и цветную метку (и менять их позже кнопкой <code>✎</code>).</li>
            <li><b>Безопасное удаление:</b> при удалении профиля все его закладки, подсети и макросы по умолчанию <b>не удаляются</b>, а переносятся в профиль «Основной» (если вы сами не отметите галочку полного удаления).</li>
          </ul>
        `
      },
      {
        id: 'sftp',
        icon: '📁',
        title: 'SFTP / SCP файловый менеджер и мониторинг нагрузки',
        summary: 'Управление файлами, Drag & Drop, смена прав chmod и лёгкие графики CPU/RAM/трафика.',
        keywords: 'sftp scp busybox роутер файлы перетаскивание chmod права мониторинг cpu ram графики трафик',
        html: `
          <h4>SFTP и автоматический режим SCP</h4>
          <ul>
            <li>При подключении по <b>SSH</b> панель SFTP автоматически подключается к серверу. Если на роутере (например, OpenWrt / BusyBox) нет SFTP-сервера, AuraTerm сам переходит в режим <b>Shell + SCP</b>.</li>
            <li><b>Drag & Drop:</b> перетащите файл из Проводника Windows прямо в список SFTP — он загрузится в текущую удалённую папку.</li>
            <li><b>Права доступа (chmod):</b> кнопка замка открывает окно с синхронизацией галочек, восьмеричного числа (<code>755</code>) и строки <code>rwxr-xr-x</code>.</li>
          </ul>
          <h4>Нижняя панель мониторинга SSH</h4>
          <ul>
            <li>Читает виртуальные файлы <code>/proc/stat</code>, <code>/proc/meminfo</code> и <code>/proc/net/dev</code> редкими микрозапросами (раз в 5–30 сек), не нагружая процессор роутера.</li>
            <li>Клик по нижней полоске разворачивает графики CPU, RAM и сетевого трафика; кнопка <code>⏻</code> или тумблер в <i>Мониторинг и логи</i> полностью отключают опрос.</li>
          </ul>
        `
      },
      {
        id: 'ui_keys',
        icon: '⌨',
        title: 'Интерфейс, логи, RDP/Web, клавиши и Компактный режим',
        summary: 'Палитра Ctrl+K, поиск по логам, RDP/Web, анимации, скругление Windows 11 и контрастная консоль.',
        keywords: 'клавиши хоткей ctrl+k палитра раскладка компактный режим значки консоль тема вкладки логи rdp web анимации углы gpu',
        html: `
          <ul>
            <li><b>Горячие клавиши на любой раскладке:</b> <code>Ctrl+K</code> (палитра команд), <code>Ctrl+F</code> (поиск в терминале), <code>Ctrl+B</code> (скрыть панель), <code>Ctrl+,</code> (настройки), <code>Ctrl+C/V</code> работают независимо от раскладки клавиатуры. Все клавиши можно переназначить в <i>Мышь и клавиши</i>.</li>
            <li><b>Компактный режим (<code>⊟ Компакт</code> снизу):</b> сжимает шапку, вкладки и карточки, отдавая максимум экрана терминалу и спискам.</li>
            <li><b>Адаптивность и значки:</b> при сужении боковой панели верхние вкладки автоматически превращаются в иконки; верхняя шапка прячет лишние подписи при нехватке места.</li>
            <li><b>Контрастный фон консоли:</b> в <i>Темы</i> или <i>Терминал и шрифт</i> можно задать фон окна терминала отдельно от темы интерфейса (например, светлый интерфейс + чёрная консоль).</li>
            <li><b>Вкладки, анимации и скругление:</b> вкладки можно перетаскивать, вытягивать в отдельное окно и автоматически восстанавливать при старте; в <i>Интерфейс и панель</i> доступны 3 режима анимаций, пульсация зелёной точки активной вкладки и скругление углов окна Windows 11.</li>
            <li><b>Поиск по логам и своя папка:</b> откройте <code>Ctrl+K → Поиск по логам</code> (или <i>Мониторинг и логи</i>), чтобы искать по всем файлам сессий с подсветкой, переносом строк и копированием, а также указать свою папку логов и удалять файлы прямо из интерфейса.</li>
            <li><b>Внешние подключения RDP и Web:</b> в быстром входе, новом подключении и закладках доступны <code>RDP</code> (запускает системный клиент Windows <code>mstsc.exe</code>) и <code>Web</code> (открывает адрес в браузере).</li>
            <li><b>Безопасный режим GPU:</b> если на системе с несколькими мониторами наблюдаются мигания драйвера NVIDIA (<code>nvlddmkm</code>), включите тумблер в <i>Интерфейс и панель</i> и перезапустите программу.</li>
          </ul>
        `
      },
      {
        id: 'portable',
        icon: '🔒',
        title: 'Портативность, резервные копии и сброс',
        summary: 'Хранение в data/, шифрование AES-256-GCM, выборочный экспорт/импорт и лимиты логов.',
        keywords: 'портативный data экспорт импорт резервная копия мастер пароль шифрование сброс заводской логи',
        html: `
          <ul>
            <li><b>100% портативность:</b> все настройки, закладки, подсети, макросы, профили, свои темы и логи хранятся в папке <code>data/</code> рядом с <code>AuraTerm.exe</code>. Просто скопируйте папку на флешку или другой ПК.</li>
            <li><b>Шифрование:</b> пароли шифруются алгоритмом AES-256-GCM (по желанию можно включить дополнительный <b>Мастер-пароль</b> в <i>Портативность и сброс</i>).</li>
            <li><b>Выборочный экспорт / импорт:</b> сохраните в файл <code>.auraterm.json</code> только нужные разделы (например, только макросы и подсети) и перенесите в другую копию в режиме объединения или полной замены.</li>
            <li><b>Два вида сброса:</b> «Сбросить только настройки» оставляет ваши закладки, подсети и макросы нетронутыми; «Полный заводской сброс» очищает всё до чистого состояния.</li>
          </ul>
        `
      }
    ],

    en: [
      {
        id: 'vars',
        icon: '🧪',
        title: 'Context Variables Bar & Profile Builder (ONU / Switch / Docker / Custom)',
        summary: 'Inject changing ports, MACs, VLANs, or service names into macros in a single click.',
        keywords: 'onu olt epon port slot variables builder template switch docker linux capture tab {slot} {port1}',
        html: `
          <p><b>Why it matters:</b> network and server engineers constantly run 5–10 repetitive commands against one changing target — an OLT port, MAC address, VLAN, or Docker service. Enter the parameters <b>once in the top bar</b>, and every macro substitutes them automatically.</p>
          <h4>1. Built-in presets & custom builder</h4>
          <ul>
            <li>Click the mode badge on the left of the bar (default <b>ONU ▾</b>) to switch instantly between <b>EPON / ONU</b> (<code>0 / P1 : P2</code>), <b>Switch / Network</b> (<code>Port · VLAN · MAC/IP</code>), and <b>Linux / Docker</b> (<code>Service · Arg</code>).</li>
            <li>Select <b>“⚙ Profile Builder…”</b> to design your own <b>1–4 field</b> set (MikroTik, Cisco, DB, etc.) with custom labels, keys (e.g. <code>vlan</code>), separators, and defaults.</li>
            <li>Click <b>“—”</b> on the right edge to collapse the bar into a compact <code>{x}</code> button whenever you want more space.</li>
          </ul>
          <h4>2. Using variables in macros</h4>
          <ul>
            <li><b>Chip buttons <code>+ {key}</code>:</b> insert placeholders directly inside a Text step:<br>
              <code class="help-code">show running-config interface ePON {slot}/{port1}:{port2}</code><br>
              <code class="help-code">docker logs {arg} {service}</code>
            </li>
            <li><b>Slot / Port 1 / Port 2 checkboxes:</b> if no <code>{...}</code> token is present, checked ONU fields are appended automatically with <code>/</code> and <code>:</code>.</li>
          </ul>
          <h4>3. Speed tips</h4>
          <ul>
            <li><b>Smart paste:</b> copy <code>0/14:38</code> or <code>ePON 0/14:38</code> and press Ctrl+V into any ONU field — all three fields fill automatically.</li>
            <li><b>Fast navigation:</b> pressing <code>/</code>, <code>:</code>, or <code>Enter</code> jumps to the next field.</li>
            <li><b>Terminal capture:</b> select text in the console → <b>Right-Click → “⚡ Send to Variables Bar”</b>.</li>
            <li><b>Per-tab memory:</b> enable per-tab values in the <b>ONU ▾</b> menu so each open tab remembers its own port/target.</li>
          </ul>
        `
      },
      {
        id: 'subnets',
        icon: '🌐',
        title: 'CIDR Subnet Auto-Login & Credential Priority',
        summary: 'Configure one login/password for hundreds of IP addresses and override individual hosts.',
        keywords: 'subnet cidr wildcard range auto-login priority telnet ssh regex prompt tester ip',
        html: `
          <p>No need to save every single switch or OLT individually. Define one rule per subnet and AuraTerm automatically fills credentials and optionally runs a post-login macro (e.g. <code>enable → config</code>).</p>
          <h4>Priority order (highest to lowest)</h4>
          <ol>
            <li><b>Manual input</b> — credentials typed explicitly in New Connection or Quick Connect (<code>user@192.168.1.1</code>).</li>
            <li><b>Host Bookmark</b> — a saved host bookmark always overrides subnet rules.</li>
            <li><b>Subnet Rule</b> — the <b>most specific prefix</b> wins (e.g. <code>/24</code> beats <code>/16</code>), and protocol-specific rules beat “All protocols”.</li>
            <li><b>Interactive login</b> — if no rule matches, the terminal passes login directly to you.</li>
          </ol>
          <h4>Supported IPv4 formats</h4>
          <ul>
            <li>CIDR: <code class="help-code">10.0.0.0/16</code>, <code class="help-code">192.168.1.0/24</code></li>
            <li>Wildcards: <code class="help-code">10.0.*.*</code></li>
            <li>IP range: <code class="help-code">192.168.1.1-192.168.1.254</code></li>
          </ul>
          <div class="help-tip">💡 Use <b>Subnets → “Auto-Login IP Tester”</b> to preview which rule or bookmark will match any IP before connecting.</div>
        `
      },
      {
        id: 'macros',
        icon: '▶',
        title: 'Macros, Snippets, Repeat Timers & Safety Guards',
        summary: 'Multi-step automation, paste-without-Enter snippets, scheduled repeat timers, and per-macro click mode.',
        keywords: 'macro snippet timer repeat loop record sleep enter danger confirmation reboot click groups',
        html: `
          <p>Macros automate multi-step command sequences with a single click, double-click, custom hotkey, or the <b>Ctrl+Space</b> quick popup.</p>
          <h4>Step types</h4>
          <ul>
            <li><b>Text</b> — sends command text (supports <code>{key}</code> variables and optional keystroke delay).</li>
            <li><b>Key Press</b> — sends <code>Enter</code>, <code>Tab</code>, <code>Ctrl+C</code>, <code>Escape</code>, arrows, etc.</li>
            <li><b>Sleep (ms)</b> — pauses execution (e.g. <code>60 ms</code> between <code>enable</code> and <code>config</code>).</li>
            <li><b>Wait for Pattern</b> — waits until expected prompt/output arrives before continuing.</li>
            <li><b>Call Macro</b> — runs another macro as a reusable subroutine.</li>
          </ul>
          <h4>Power features</h4>
          <ul>
            <li><b>● Live Recording:</b> click Record, type commands in the terminal, and stop — steps are captured automatically.</li>
            <li><b>📝 Snippet Mode:</b> inserts resolved command text into the terminal <b>without pressing Enter</b>. You can also insert any regular macro as a snippet via its hover clipboard icon.</li>
            <li><b>⏱ Repeat Timer:</b> set an automatic repeat interval & duration inside the Macro Editor, or click the hover clock icon on any macro for a one-off timer. Click the glowing card again or hit <b>■ Stop</b> in the status bar to cancel instantly without sending an extra command.</li>
            <li><b>Per-Macro Click Mode (1× / 2×):</b> override the global single/double-click setting individually for any macro.</li>
            <li><b>⚠ Dangerous Macro:</b> requires confirmation (showing target host and port) before running risky commands like <code>reboot</code> or <code>write</code>.</li>
          </ul>
        `
      },
      {
        id: 'profiles',
        icon: '👤',
        title: 'Workspace Profiles',
        summary: 'Separate sets of hosts, subnet rules, and macros per customer, site, or environment.',
        keywords: 'profile workspace switch status bar bookmarks macros subnets',
        html: `
          <p>The profile switcher lives in the <b>bottom-left status bar</b>. Each profile keeps its own isolated list of <b>Hosts</b>, <b>Subnet Rules</b>, and <b>Macros</b>.</p>
          <ul>
            <li>Click the active profile pill to switch in 1 click or open <b>“⚙ Manage Profiles…”</b>.</li>
            <li>Assign custom names and color badges to each profile.</li>
            <li><b>Safe deletion:</b> deleting a profile moves its items back to the Default profile by default unless you explicitly check full deletion.</li>
          </ul>
        `
      },
      {
        id: 'sftp',
        icon: '📁',
        title: 'SFTP / SCP File Browser & Live Resource Monitoring',
        summary: 'Remote file management, Drag & Drop uploads, visual chmod editor, and lightweight CPU/RAM/network graphs.',
        keywords: 'sftp scp busybox router files drag drop chmod permissions monitoring cpu ram graphs traffic',
        html: `
          <h4>SFTP & Automatic SCP Fallback</h4>
          <ul>
            <li>Connecting via <b>SSH</b> automatically activates the SFTP sidebar. On minimal routers (OpenWrt / BusyBox) without an SFTP subsystem, AuraTerm seamlessly falls back to <b>Shell + SCP</b>.</li>
            <li><b>Drag & Drop:</b> drop files from Windows Explorer straight into the SFTP panel to upload them.</li>
            <li><b>Permissions (chmod):</b> click the lock button to edit checkboxes, octal mode (<code>755</code>), and symbolic permissions (<code>rwxr-xr-x</code>) in sync.</li>
          </ul>
          <h4>Lightweight SSH Monitoring Dock</h4>
          <ul>
            <li>Reads <code>/proc/stat</code>, <code>/proc/meminfo</code>, and <code>/proc/net/dev</code> at configurable intervals (3–30s) with minimal overhead.</li>
            <li>Click the bottom bar to expand live CPU, RAM, and network charts, or toggle <code>⏻</code> to pause polling.</li>
          </ul>
        `
      },
      {
        id: 'ui_keys',
        icon: '⌨',
        title: 'Interface, Log Search, RDP/Web, Shortcuts & Compact Mode',
        summary: 'Ctrl+K palette, ANSI-free log viewer, RDP/Web launch, animations, Win11 rounded corners, and contrast console.',
        keywords: 'shortcuts hotkey ctrl+k palette layout compact icons console theme tabs logs rdp web animations corners gpu',
        html: `
          <ul>
            <li><b>Layout-independent shortcuts:</b> <code>Ctrl+K</code> (command palette), <code>Ctrl+F</code> (find in pane), <code>Ctrl+B</code> (toggle sidebar), <code>Ctrl+,</code> (settings), and <code>Ctrl+C/V</code> work regardless of active keyboard layout.</li>
            <li><b>Compact Mode (<code>⊟ Compact</code>):</b> tightens chrome and cards to maximize terminal real estate.</li>
            <li><b>Independent Console Surface:</b> set a dark or custom terminal background independently of light/dark UI themes.</li>
            <li><b>Animations & Windows 11 Corners:</b> choose between Full, Subtle, or Off animations, toggle active-tab green dot pulsing, and enable native Windows 11 DWM rounded window corners in <i>Interface & Sidebar</i>.</li>
            <li><b>Session Log Search & Custom Folder:</b> open <code>Ctrl+K → Search Logs</code> to search all session logs with ANSI stripping, syntax highlighting, word wrap, and copy — plus pick a custom log folder and delete logs in-app.</li>
            <li><b>RDP & Web Launch:</b> launch Windows Remote Desktop (<code>mstsc.exe</code>) or web admin panels in your default browser right from Quick Connect or Bookmarks.</li>
            <li><b>GPU Safe Mode:</b> if multi-monitor NVIDIA setups show flicker, toggle GPU Safe Mode in <i>Interface & Sidebar</i> and restart.</li>
          </ul>
        `
      },
      {
        id: 'portable',
        icon: '🔒',
        title: 'Portability, Backups & Reset',
        summary: 'Local data/ storage, AES-256-GCM encryption, selective export/import, and log rotation.',
        keywords: 'portable data export import backup master password encryption reset factory logs',
        html: `
          <ul>
            <li><b>100% Portable:</b> all settings, bookmarks, subnets, macros, profiles, custom themes, and logs stay inside <code>data/</code> next to <code>AuraTerm.exe</code> — zero registry clutter.</li>
            <li><b>AES-256-GCM Encryption:</b> saved passwords are encrypted locally with an optional <b>Master Password</b>.</li>
            <li><b>Selective Export / Import:</b> export chosen sections into <code>.auraterm.json</code> and merge or replace on another machine.</li>
            <li><b>Two Reset Levels:</b> “Reset Settings Only” preserves your hosts, subnets, and macros; “Factory Reset” wipes everything clean.</li>
          </ul>
        `
      }
    ],

    de: [
      {
        id: 'vars',
        icon: '🧪',
        title: 'Kontext-Variablenleiste & Profil-Konstruktor (ONU / Switch / Docker)',
        summary: 'Wechselnde Ports, MACs, VLANs oder Dienste mit einem Klick in Makros einsetzen.',
        keywords: 'onu olt epon port slot variablen konstruktor switch docker linux tab {slot} {port1}',
        html: `
          <p>Geben Sie sich ändernde Parameter (OLT-Port, MAC, VLAN, Dienstname) <b>einmal in der oberen Leiste</b> ein — alle Makros setzen sie automatisch ein.</p>
          <ul>
            <li><b>Vorlagen & eigener Konstruktor:</b> Wechseln Sie über <b>ONU ▾</b> zwischen EPON/ONU, Switch/Netzwerk, Linux/Docker oder erstellen Sie eigene Profile (1–4 Felder).</li>
            <li><b>Platzhalter <code>{key}</code>:</b> Fügen Sie Variablen direkt per Chip-Button in Text-Schritte ein (z.B. <code class="help-code">show running-config interface ePON {slot}/{port1}:{port2}</code>).</li>
            <li><b>Smart-Paste & Erfassung:</b> <code>0/14:38</code> per Strg+V einfügen oder Text im Terminal markieren → <b>Rechtsklick → In Variablenleiste</b>.</li>
          </ul>
        `
      },
      {
        id: 'subnets',
        icon: '🌐',
        title: 'CIDR Subnetz-Auto-Login & Priorität',
        summary: 'Ein Login für ganze Subnetze definieren und einzelne Hosts gezielt überschreiben.',
        keywords: 'subnetz cidr wildcard bereich auto-login priorität telnet ssh ip test',
        html: `
          <p>Definieren Sie Regeln für ganze IP-Bereiche (<code>10.0.0.0/16</code>, <code>10.0.*.*</code>, <code>192.168.1.1-192.168.1.254</code>) inkl. optionalem Start-Makro.</p>
          <ol>
            <li><b>Manuelle Eingabe</b> hat höchste Priorität.</li>
            <li><b>Host-Lesezeichen</b> überschreibt Subnetz-Regeln.</li>
            <li><b>Spezifischstes Subnetz</b> (<code>/24</code> schlägt <code>/16</code>) und protokollspezifische Regeln gewinnen.</li>
          </ol>
          <div class="help-tip">💡 Mit <b>Subnetze → Auto-Login IP-Test</b> prüfen Sie vorab, welche Regel greift.</div>
        `
      },
      {
        id: 'macros',
        icon: '▶',
        title: 'Makros, Snippets, Timer & Schutz vor gefährlichen Befehlen',
        summary: 'Mehrstufige Abläufe, Einfügen ohne Enter, Wiederholungs-Timer und individueller Klickmodus.',
        keywords: 'makro snippet timer wiederholung aufnahme pause enter gefährlich reboot klick gruppen',
        html: `
          <ul>
            <li><b>● Live-Aufnahme:</b> Befehle direkt im Terminal aufzeichnen und als Schritte speichern.</li>
            <li><b>📝 Snippet-Modus:</b> Fügt den Text <b>ohne Enter</b> ein, damit Sie Parameter manuell ergänzen können.</li>
            <li><b>⏱ Wiederholungs-Timer:</b> Intervall und Dauer direkt im Makro speichern oder über das Uhr-Symbol beim Überfahren einmalig starten. Ein weiterer Klick auf die leuchtende Karte oder <b>■ Stop</b> beendet die Schleife sofort ohne Extra-Befehl.</li>
            <li><b>Individueller Klick (1× / 2×):</b> Pro Makro Einzel- oder Doppelklick getrennt festlegen.</li>
            <li><b>⚠ Gefährliches Makro:</b> Zeigt eine Bestätigung vor Befehlen wie <code>reboot</code> oder <code>write</code>.</li>
          </ul>
        `
      },
      {
        id: 'profiles',
        icon: '👤',
        title: 'Arbeitsbereich-Profile',
        summary: 'Getrennte Sätze von Hosts, Subnetz-Regeln und Makros pro Kunde oder Standort.',
        keywords: 'profil arbeitsbereich wechseln statusleiste hosts makros subnetze',
        html: `
          <p>Unten links in der Statusleiste wechseln Sie mit einem Klick zwischen Profilen — jedes Profil besitzt eigene Hosts, Subnetz-Regeln und Makros. Beim Löschen werden Einträge standardmäßig sicher ins Standardprofil verschoben.</p>
        `
      },
      {
        id: 'sftp',
        icon: '📁',
        title: 'SFTP / SCP Dateimanager & Ressourcen-Monitor',
        summary: 'Dateiverwaltung, Drag & Drop, chmod-Editor und leichte CPU/RAM/Netzwerk-Diagramme.',
        keywords: 'sftp scp busybox router dateien drag drop chmod rechte monitoring cpu ram grafik',
        html: `
          <ul>
            <li><b>SFTP + Auto-SCP:</b> Verbindet sich bei SSH automatisch; auf Routern ohne SFTP (OpenWrt / BusyBox) erfolgt automatischer Wechsel auf <b>Shell + SCP</b>.</li>
            <li><b>Drag & Drop & chmod:</b> Dateien direkt hineinziehen und Rechte visuell als Checkboxen, Oktalzahl (<code>755</code>) oder <code>rwxr-xr-x</code> bearbeiten.</li>
            <li><b>Monitoring-Leiste:</b> Zeigt CPU, RAM und Netzwerkverkehr über <code>/proc</code> mit konfigurierbarem Intervall (3–30s).</li>
          </ul>
        `
      },
      {
        id: 'ui_keys',
        icon: '⌨',
        title: 'Oberfläche, Log-Suche, RDP/Web, Kürzel & Kompaktmodus',
        summary: 'Befehlspalette Ctrl+K, Log-Suche, RDP/Web, Animationen, Win11-Ecken und Kontrast-Konsole.',
        keywords: 'kürzel hotkey ctrl+k palette kompakt icons konsole design tabs logs rdp web animationen ecken gpu',
        html: `
          <ul>
            <li><b>Layout-unabhängige Kürzel:</b> <code>Ctrl+K</code>, <code>Ctrl+F</code>, <code>Ctrl+B</code>, <code>Ctrl+,</code> funktionieren auf jeder Tastaturbelegung.</li>
            <li><b>Log-Suche & eigener Ordner:</b> Über <code>Ctrl+K → Log-Suche</code> alle Sitzungslogs ohne ANSI-Codes durchsuchen, kopieren, löschen oder eigenen Speicherordner wählen.</li>
            <li><b>RDP & Web:</b> Startet Windows Remotedesktop (<code>mstsc.exe</code>) oder Web-Oberflächen direkt aus der Schnellverbindung oder Lesezeichen.</li>
            <li><b>Animationen & Windows 11:</b> 3 Animationsmodi, pulsierender Aktiv-Punkt und abgerundete Fenster-Ecken unter <i>Oberfläche & Leiste</i>.</li>
          </ul>
        `
      },
      {
        id: 'portable',
        icon: '🔒',
        title: 'Portabilität, Backups & Zurücksetzen',
        summary: 'Lokaler data/-Ordner, AES-256-GCM-Verschlüsselung und selektiver Export/Import.',
        keywords: 'portabel data export import backup masterpasswort verschlüsselung zurücksetzen logs',
        html: `
          <ul>
            <li><b>100% Portabel:</b> Alle Einstellungen, Hosts, Makros und Logs liegen in <code>data/</code> neben <code>AuraTerm.exe</code>.</li>
            <li><b>AES-256-GCM & Master-Passwort:</b> Passwörter werden lokal verschlüsselt und lassen sich selektiv als <code>.auraterm.json</code> sichern.</li>
          </ul>
        `
      }
    ],

    es: [
      {
        id: 'vars',
        icon: '🧪',
        title: 'Barra de Variables y Constructor de Perfiles (ONU / Switch / Docker)',
        summary: 'Sustituye puertos, MAC, VLAN o servicios en tus macros con un solo clic.',
        keywords: 'onu olt epon puerto slot variables constructor switch docker linux pestaña {slot} {port1}',
        html: `
          <p>Introduce parámetros cambiantes (puerto OLT, MAC, VLAN, servicio) <b>una sola vez en la barra superior</b> y todas las macros los rellenan automáticamente.</p>
          <ul>
            <li><b>Modos integrados y constructor:</b> Cambia con <b>ONU ▾</b> entre EPON/ONU, Switch/Red, Linux/Docker o crea tus propios perfiles de 1–4 campos.</li>
            <li><b>Variables <code>{key}</code>:</b> Insértalas en pasos de texto (ej.: <code class="help-code">show running-config interface ePON {slot}/{port1}:{port2}</code>).</li>
            <li><b>Pegado inteligente y captura:</b> Pega <code>0/14:38</code> con Ctrl+V o selecciona texto en consola → <b>Clic derecho → Enviar a barra de variables</b>.</li>
          </ul>
        `
      },
      {
        id: 'subnets',
        icon: '🌐',
        title: 'Auto-Login por Subredes CIDR y Prioridad',
        summary: 'Configura un único usuario y contraseña para cientos de IPs con excepciones por host.',
        keywords: 'subred cidr rango comodín autologin prioridad telnet ssh ip probador',
        html: `
          <p>Define reglas para subredes completas (<code>10.0.0.0/16</code>, <code>10.0.*.*</code>, <code>192.168.1.1-192.168.1.254</code>) con macro inicial opcional.</p>
          <ol>
            <li><b>Entrada manual</b> tiene prioridad máxima.</li>
            <li><b>Marcador de host</b> prevalece sobre reglas de subred.</li>
            <li><b>Subred más específica</b> (<code>/24</code> gana a <code>/16</code>) y protocolo específico ganan.</li>
          </ol>
          <div class="help-tip">💡 Usa <b>Subredes → Probador de IP</b> para comprobar qué regla coincide antes de conectar.</div>
        `
      },
      {
        id: 'macros',
        icon: '▶',
        title: 'Macros, Snippets, Temporizadores y Protección',
        summary: 'Automatización paso a paso, pegado sin Enter, ejecución periódica y clic individual.',
        keywords: 'macro snippet temporizador repetir ciclo grabar pausa enter peligroso reboot clic grupos',
        html: `
          <ul>
            <li><b>● Grabación en vivo:</b> Graba tus comandos en el terminal y guárdalos como pasos.</li>
            <li><b>📝 Modo Snippet:</b> Inserta el comando <b>sin pulsar Enter</b> para editar parámetros antes de ejecutar.</li>
            <li><b>⏱ Temporizador de repetición:</b> Configura intervalo y duración dentro de la macro o lanza un ciclo puntual con el icono de reloj al pasar el ratón. Otro clic sobre la tarjeta iluminada o <b>■ Detener</b> para el ciclo al instante sin enviar un comando extra.</li>
            <li><b>Clic individual (1× / 2×):</b> Sobrescribe el clic simple o doble por cada macro.</li>
            <li><b>⚠ Macro peligrosa:</b> Solicita confirmación antes de comandos críticos como <code>reboot</code> o <code>write</code>.</li>
          </ul>
        `
      },
      {
        id: 'profiles',
        icon: '👤',
        title: 'Perfiles de Espacio de Trabajo',
        summary: 'Listas independientes de hosts, subredes y macros por cliente o sede.',
        keywords: 'perfil espacio trabajo cambiar barra estado marcadores macros subredes',
        html: `
          <p>El selector de perfiles está en la <b>esquina inferior izquierda</b>. Cada perfil mantiene sus propios hosts, reglas de subred y macros; al eliminar un perfil, sus elementos se mueven al perfil Principal por seguridad.</p>
        `
      },
      {
        id: 'sftp',
        icon: '📁',
        title: 'Explorador SFTP / SCP y Monitorización Ligera',
        summary: 'Gestión de archivos, arrastrar y soltar, permisos chmod y gráficos CPU/RAM/Red.',
        keywords: 'sftp scp busybox router archivos arrastrar chmod permisos monitoreo cpu ram graficos',
        html: `
          <ul>
            <li><b>SFTP + SCP automático:</b> Se conecta al instante por SSH y cambia automáticamente a <b>Shell + SCP</b> en routers OpenWrt / BusyBox sin SFTP.</li>
            <li><b>Arrastrar y soltar + chmod:</b> Sube archivos desde el Explorador y edita permisos (<code>755</code> / <code>rwxr-xr-x</code>).</li>
            <li><b>Panel de monitorización:</b> Lee <code>/proc</code> cada 3–30s con impacto mínimo en el equipo.</li>
          </ul>
        `
      },
      {
        id: 'ui_keys',
        icon: '⌨',
        title: 'Interfaz, Búsqueda de Logs, RDP/Web, Atajos y Modo Compacto',
        summary: 'Paleta Ctrl+K, visor de logs, RDP/Web, animaciones, esquinas Win11 y consola de contraste.',
        keywords: 'atajos hotkey ctrl+k paleta compacto iconos consola tema pestañas logs rdp web animaciones esquinas gpu',
        html: `
          <ul>
            <li><b>Atajos independientes del idioma:</b> <code>Ctrl+K</code>, <code>Ctrl+F</code>, <code>Ctrl+B</code>, <code>Ctrl+,</code> funcionan en cualquier distribución de teclado.</li>
            <li><b>Búsqueda de logs y carpeta personalizada:</b> Abre <code>Ctrl+K → Buscar en logs</code> para buscar sin códigos ANSI, resaltar sintaxis, copiar o cambiar la carpeta de logs.</li>
            <li><b>RDP y Web:</b> Abre Escritorio Remoto de Windows (<code>mstsc.exe</code>) o paneles web en tu navegador desde la barra rápida o marcadores.</li>
            <li><b>Animaciones y Windows 11:</b> 3 modos de animación, pulso del indicador activo y esquinas redondeadas DWM en <i>Interfaz y panel</i>.</li>
          </ul>
        `
      },
      {
        id: 'portable',
        icon: '🔒',
        title: 'Portabilidad, Copias de Seguridad y Restablecimiento',
        summary: 'Carpeta local data/, cifrado AES-256-GCM y exportación/importación selectiva.',
        keywords: 'portatil data exportar importar respaldo contraseña maestra cifrado restablecer logs',
        html: `
          <ul>
            <li><b>100% Portátil:</b> Todos los ajustes, hosts, macros y logs viven en <code>data/</code> junto a <code>AuraTerm.exe</code> sin tocar el registro.</li>
            <li><b>AES-256-GCM y Contraseña Maestra:</b> Contraseñas cifradas localmente y respaldo selectivo en <code>.auraterm.json</code>.</li>
          </ul>
        `
      }
    ],

    zh: [
      {
        id: 'vars',
        icon: '🧪',
        title: '上下文变量栏与自定义模板（ONU / 交换机 / Docker）',
        summary: '一键将变化的端口、MAC、VLAN 或服务名称自动代入宏命令。',
        keywords: 'onu olt epon 端口 槽位 变量 模板 交换机 docker linux 捕获 标签页 {slot} {port1}',
        html: `
          <p>在日常运维中，您常常针对同一个变化的端口、MAC 或服务执行 5–10 条命令。只需在<b>顶部变量栏输入一次</b>，所有宏都会自动替换参数。</p>
          <ul>
            <li><b>内置模式与自定义构建器：</b> 点击 <b>ONU ▾</b> 可在 EPON/ONU、交换机/网络、Linux/Docker 之间切换，或自定义 1–4 个字段。</li>
            <li><b>占位符 <code>{key}</code>：</b> 点击变量标签即可插入命令，例如 <code class="help-code">show running-config interface ePON {slot}/{port1}:{port2}</code>。</li>
            <li><b>智能粘贴与右键捕获：</b> 直接粘贴 <code>0/14:38</code> 会自动拆分到三个格中；在终端选中文本后<b>右键 → 发送到变量栏</b>即可快速填入。</li>
          </ul>
        `
      },
      {
        id: 'subnets',
        icon: '🌐',
        title: 'CIDR 子网自动登录与凭证优先级',
        summary: '为整段 IP 配置统一账号密码，并支持针对单台主机单独覆盖。',
        keywords: '子网 cidr 通配符 范围 自动登录 优先级 telnet ssh ip 测试',
        html: `
          <p>支持 CIDR（<code>10.0.0.0/16</code>）、通配符（<code>10.0.*.*</code>）与 IP 范围（<code>192.168.1.1-192.168.1.254</code>），并可配置登录后自动执行的宏。</p>
          <ol>
            <li><b>手动输入</b>优先级最高。</li>
            <li><b>主机书签</b>优先于子网规则。</li>
            <li><b>最精确子网</b>（如 <code>/24</code> 优先于 <code>/16</code>）及指定协议规则优先匹配。</li>
          </ol>
          <div class="help-tip">💡 可在<b>子网 → 自动登录 IP 测试</b>中提前检查任意 IP 会命中的规则。</div>
        `
      },
      {
        id: 'macros',
        icon: '▶',
        title: '宏、代码片段、定时循环与危险保护',
        summary: '多步自动化、无回车片段粘贴、定时重复执行与单/双击独立设置。',
        keywords: '宏 片段 定时 循环 录制 延时 回车 危险 确认 reboot 点击 分组',
        html: `
          <ul>
            <li><b>● 实时录制：</b> 点击录制后在终端操作，自动生成宏步骤。</li>
            <li><b>📝 片段模式：</b> 将替换变量后的文本粘贴到终端而<b>不自动回车</b>，方便手动补充参数。</li>
            <li><b>⏱ 定时循环：</b> 在宏编辑器内预设间隔与时长，或悬停点击时钟图标临时定时运行；再次点击高亮卡片或底部<b>■ 停止</b>即可立即中断且不会多发一条命令。</li>
            <li><b>独立点击模式（1× / 2×）：</b> 可为每个宏单独指定单击或双击触发。</li>
            <li><b>⚠ 危险宏确认：</b> 对 <code>reboot</code>、<code>write</code> 等高危命令执行前弹出确认框。</li>
          </ul>
        `
      },
      {
        id: 'profiles',
        icon: '👤',
        title: '工作区配置文件',
        summary: '按客户、站点或环境隔离主机书签、子网规则与宏集合。',
        keywords: '配置 工作区 切换 状态栏 书签 宏 子网',
        html: `
          <p>左下角状态栏可一键切换工作区配置，每个配置拥有独立的主机、子网和宏列表。删除配置时默认将条目安全转移到默认配置，避免误删。</p>
        `
      },
      {
        id: 'sftp',
        icon: '📁',
        title: 'SFTP / SCP 文件管理与轻量监控',
        summary: '远程文件浏览、拖拽上传、可视化 chmod 权限与 CPU/RAM/流量曲线。',
        keywords: 'sftp scp busybox 路由器 文件 拖拽 chmod 权限 监控 cpu ram 图表',
        html: `
          <ul>
            <li><b>SFTP + 自动 SCP 回退：</b> SSH 连接自动启用文件面板；在无 SFTP 的 OpenWrt / BusyBox 设备上自动切换为 <b>Shell + SCP</b>。</li>
            <li><b>拖拽上传与 chmod：</b> 支持从资源管理器拖入上传，并同步编辑勾选框、八进制（<code>755</code>）与符号权限（<code>rwxr-xr-x</code>）。</li>
            <li><b>轻量监控栏：</b> 通过 <code>/proc</code> 低频采集 CPU、内存与网络流量（3–30 秒可调）。</li>
          </ul>
        `
      },
      {
        id: 'ui_keys',
        icon: '⌨',
        title: '界面、日志搜索、RDP/Web、快捷键与紧凑模式',
        summary: 'Ctrl+K 命令面板、无 ANSI 日志检索、RDP/Web 启动、动画模式与 Win11 圆角。',
        keywords: '快捷键 ctrl+k 命令面板 紧凑 图标 终端 主题 标签 日志 rdp web 动画 圆角 gpu',
        html: `
          <ul>
            <li><b>跨输入法快捷键：</b> <code>Ctrl+K</code>、<code>Ctrl+F</code>、<code>Ctrl+B</code>、<code>Ctrl+,</code> 在任何键盘布局下均可生效。</li>
            <li><b>日志搜索与自定义目录：</b> 通过 <code>Ctrl+K → 搜索日志</code> 过滤 ANSI 控制符检索历史会话，支持高亮、换行、复制及自定义日志文件夹。</li>
            <li><b>RDP 与 Web：</b> 支持从快速连接或书签直接启动 Windows 远程桌面（<code>mstsc.exe</code>）或浏览器打开网页后台。</li>
            <li><b>动画与 Windows 11 圆角：</b> 可在<i>界面与侧栏</i>切换 3 种动画模式、活动标签绿点呼吸效果与原生 Win11 DWM 圆角窗口。</li>
          </ul>
        `
      },
      {
        id: 'portable',
        icon: '🔒',
        title: '便携存储、加密备份与重置',
        summary: '本地 data/ 目录、AES-256-GCM 加密与选择性导入导出。',
        keywords: '便携 data 导出 导入 备份 主密码 加密 重置 日志',
        html: `
          <ul>
            <li><b>100% 绿色便携：</b> 所有配置、书签、宏与日志均保存在 <code>AuraTerm.exe</code> 同级 <code>data/</code> 目录内，不写注册表。</li>
            <li><b>AES-256-GCM 加密：</b> 本地加密凭据并支持可选主密码及 <code>.auraterm.json</code> 选择性备份。</li>
          </ul>
        `
      }
    ]
  };

  function getLang() {
    const code = window.AuraI18n?.getLang ? window.AuraI18n.getLang() : 'ru';
    return TOPICS_BY_LANG[code] ? code : 'ru';
  }

  function renderHelpCategory(contentEl, app, focusTopicId = null) {
    const lang = getLang();
    const ui = UI_STRINGS[lang] || UI_STRINGS.ru;
    const topics = TOPICS_BY_LANG[lang] || TOPICS_BY_LANG.ru;

    contentEl.innerHTML = `
      <div>
        <div class="settings-pane-title">${esc(ui.title)}</div>
        <div class="settings-pane-sub">${esc(ui.sub)}</div>
      </div>
      <div style="position:relative;">
        <input id="help-filter-input" class="input" type="text" autocomplete="off"
               placeholder="${esc(ui.search)}" />
      </div>
      <div class="help-list" id="help-topics-list"></div>
    `;

    const filterInp = document.getElementById('help-filter-input');
    const listEl = document.getElementById('help-topics-list');
    const expanded = new Set(focusTopicId ? [focusTopicId] : ['vars']);

    function renderTopics() {
      const q = (filterInp.value || '').trim().toLowerCase();
      const filtered = topics.filter(t =>
        !q || (t.title + ' ' + t.summary + ' ' + t.keywords + ' ' + t.html).toLowerCase().includes(q)
      );
      if (!filtered.length) {
        listEl.innerHTML = `<div class="empty-hint" style="margin-top:16px;">${esc(ui.empty)} «<b>${esc(q)}</b>».</div>`;
        return;
      }

      listEl.innerHTML = filtered.map(t => {
        const isOpen = !!q || expanded.has(t.id);
        return `
          <div class="help-acc ${isOpen ? 'open' : ''}" data-ht="${esc(t.id)}">
            <div class="help-acc-head">
              <span class="help-acc-icon">${t.icon}</span>
              <div style="min-width:0;flex:1;">
                <div class="help-acc-title">${esc(t.title)}</div>
                <div class="help-acc-sub">${esc(t.summary)}</div>
              </div>
              <span class="help-acc-chev">${isOpen ? '▾' : '▸'}</span>
            </div>
            <div class="help-acc-body">${t.html}</div>
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('.help-acc-head').forEach(head => {
        head.onclick = () => {
          const card = head.closest('.help-acc');
          const id = card.dataset.ht;
          if (expanded.has(id)) expanded.delete(id);
          else expanded.add(id);
          renderTopics();
        };
      });

      if (focusTopicId) {
        const target = listEl.querySelector(`[data-ht="${focusTopicId}"]`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        focusTopicId = null;
      }
    }

    filterInp.oninput = renderTopics;
    renderTopics();
  }

  return {
    TOPICS: TOPICS_BY_LANG.ru,
    TOPICS_BY_LANG,
    renderHelpCategory
  };
})();
