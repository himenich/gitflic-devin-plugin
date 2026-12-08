# GitFlic Devin Plugin

[English version](README.md)

Плагин Devin, который предоставляет локальный MCP-сервер для GitFlic. Он добавляет структурированные инструменты для работы с проектами, репозиториями, ветками, коммитами, файлами, проблемами, merge requests и CI/CD pipelines.

Плагин работает:

- по умолчанию с **облачным GitFlic**: `https://api.gitflic.ru`;
- с **self-hosted GitFlic**, если задан `GITFLIC_API_URL`, например `https://gitflic.example.com` или `https://gitflic.example.com/rest-api`.

## Возможности

- получение текущего пользователя и поиск проектов;
- создание проектов;
- просмотр веток, коммитов, файлов и каталогов;
- инструменты для списка/просмотра/создания/изменения/комментирования проблем;
- инструменты для списка/просмотра/изменений/создания/комментирования/approve/merge/close/cancel merge requests;
- просмотр CI/CD pipelines и jobs;
- `gitflic_api_request` для REST endpoint, которые не покрыты структурированными инструментами;
- MCP stdio server на Node.js без внешних зависимостей.

## Требования

- Node.js 18 или новее, доступный как `node` в `PATH`;
- Devin CLI или Devin Desktop;
- access token GitFlic.

Рекомендуемые scope токена:

| Задача | Scope |
| --- | --- |
| Только чтение | `USER_READ`, `PROJECT_READ` |
| Проблемы, merge requests, редактирование проектов | дополнительно `PROJECT_EDIT` |
| Создание проектов | `PROJECT_WRITE` |
| Использование того же токена для Git over HTTPS | `REPOSITORY_READ`, `REPOSITORY_WRITE` |

Не сохраняйте токен в репозиториях.

## Порядок установки

### 1. Выберите instance GitFlic

Для **облачного GitFlic**:

- `GITFLIC_API_URL` можно оставить пустым или указать `https://api.gitflic.ru`;
- используйте токен, созданный на `gitflic.ru`.

Для **self-hosted GitFlic**:

- укажите в `GITFLIC_API_URL` базовый URL instance или URL REST API;
- используйте токен, созданный на этом instance.

Примеры:

```text
https://gitflic.example.com
https://gitflic.example.com/rest-api
```

### 2. Установите плагин

#### Вариант A — установка из публичного git-репозитория

Это предпочтительный вариант для Devin CLI/Desktop, потому что обновления можно получать через `devin plugins update`.

```powershell
devin plugins install https://github.com/himenich/gitflic-devin-plugin.git
```

Если `devin` недоступен в `PATH` на Windows, используйте путь к встроенному CLI:

```powershell
& "$env:LOCALAPPDATA\Programs\Devin\resources\app\extensions\windsurf\devin\bin\devin.exe" plugins install https://github.com/himenich/gitflic-devin-plugin.git
```

Также можно установить из зеркала в GitFlic:

```powershell
devin plugins install https://gitflic.example.com/project/exampleuser/gitflic-devin-plugin.git
```

Если вход в Devin CLI ещё не выполнен:

```powershell
devin auth login
```

После установки запустите новую сессию Devin.

#### Вариант B — автоматический скрипт установки

В Windows PowerShell:

```powershell
.\install.ps1
```

В macOS/Linux:

```bash
./install.sh
```

Оба скрипта устанавливают плагин из публичного репозитория GitHub. При необходимости передайте другой git URL первым аргументом.

Для linked local development на Windows:

```powershell
.\install.ps1 -Local
```

На Windows установка `--local` требует права создавать symlinks. Если она завершается ошибкой, используйте установку из git URL.

#### Вариант C — загрузка ZIP в Customize

Используйте этот вариант, если плагин должен появиться в **Customize → Plugins** для cloud-сессий или если Devin Cloud не имеет доступа к git-репозиторию.

1. Скачайте свежий ZIP-asset плагина из [GitHub Releases](https://github.com/himenich/gitflic-devin-plugin/releases) или соберите его самостоятельно:

   ```powershell
   .\scripts\package-plugin.ps1
   ```

   На macOS/Linux:

   ```bash
   ./scripts/package-plugin.sh
   ```

2. Откройте **Customize → Plugins**.
3. Нажмите **+** / **Add plugin → Upload .zip**.
4. Выберите скачанный ZIP или созданный файл из `dist/`, например `dist/gitflic-devin-plugin-v0.3.0.zip`.
5. Выберите нужный scope; для личного использования обычно **Myself**.
6. Откройте **Customize → MCPs**, найдите **gitflic** и нажмите **Connect**.

ZIP-загрузка является снимком версии. После изменения плагина нужно собрать и загрузить новый ZIP.

### 3. Подключите MCP server

В **Customize → MCPs → gitflic → Connect** укажите:

| Поле | Облачный GitFlic | Self-hosted GitFlic |
| --- | --- | --- |
| `GITFLIC_TOKEN` | Токен от `gitflic.ru` | Токен от вашего self-hosted instance |
| `GITFLIC_API_URL` | Пусто или `https://api.gitflic.ru` | `https://gitflic.example.com` или `https://gitflic.example.com/rest-api` |

Для исходного self-hosted сервера этого проекта URL:

```text
https://gitflic.example.com
```

### 4. Проверьте установку

Запустите новую сессию Devin и выполните:

```text
/gitflic:gitflic
```

Или попросите Devin:

```text
Покажи мои проекты GitFlic
```

Инструменты MCP называются `mcp__gitflic__*`.

## Ручная настройка MCP

Если вы не хотите устанавливать плагин, но хотите запускать MCP server напрямую, скопируйте `mcp_config.example.json`, укажите абсолютный путь к `scripts/gitflic-mcp.js` и поместите конфигурацию в соответствующий MCP config файл Devin.

## Установка для разработки

Склонируйте репозиторий и выполните:

```powershell
devin plugins install --local <путь-к-checkout>
```

Local-folder plugins связаны с исходным каталогом, поэтому изменения применяются в следующей сессии Devin. На Windows для этого нужны права на создание symlinks.

## Локальная проверка

```bash
node --check scripts/gitflic-mcp.js
node scripts/smoke-test.mjs
```

По умолчанию smoke-тесты используют исходный self-hosted test instance `https://gitflic.example.com/rest-api`. Чтобы проверить другой instance, явно задайте `GITFLIC_API_URL` и `GITFLIC_TOKEN`.

Дополнительные проверки:

```bash
node scripts/api-smoke-test.mjs
node scripts/write-smoke-test.mjs
```

`write-smoke-test.mjs` создаёт реальные тестовые объекты в выбранном проекте, комментирует и закрывает их. Запускайте его только в disposable/test проекте.

## Безопасность

- Репозиторий и пакет плагина не содержат учётных данных.
- `${GITFLIC_TOKEN}` и `${GITFLIC_API_URL}` — placeholders, которые заполняются через настройку plugin/MCP connection.
- Write-инструменты выполняют реальные удалённые изменения. Merge, close, cancel, создание проекта, создание/изменение проблем и raw API calls должны быть осознанными.
- `gitflic_api_request` — это escape hatch для полного REST API, он может быть destructive.
- Необязательный fallback в git credential только читает уже сохранённый credential для выбранного API host; он не записывает и не отображает его.

## Зеркала репозитория

- GitHub: `https://github.com/himenich/gitflic-devin-plugin`
- GitFlic: `https://gitflic.example.com/project/exampleuser/gitflic-devin-plugin`

## Лицензия

MIT — см. [LICENSE](LICENSE).
