# Мерчант-платежи по Permit (ERC-20)

Система мерчант-платежей с использованием токенов Permit (ERC-20), включающая EIP-2612, защиту от повторов и домен EIP-712.

## 🚀 Особенности

- **EIP-2612 Permit**: Поддержка разрешений без предварительных транзакций
- **Защита от повторов**: Система nonce для предотвращения replay-атак
- **EIP-712 домен**: Безопасные структурированные подписи
- **Реестр мерчантов**: Система верификации и управления мерчантами
- **Гибкая комиссионная система**: Настраиваемые комиссии для мерчантов
- **Полная безопасность**: Защита от повторного использования и мошенничества

## 📁 Структура проекта

```
├── contracts/
│   ├── tokens/
│   │   └── ERC20Permit.sol          # ERC-20 токен с поддержкой Permit
│   ├── merchant/
│   │   ├── MerchantPayment.sol      # Основной контракт платежей
│   │   └── MerchantRegistry.sol     # Реестр мерчантов
│   ├── security/
│   │   └── ReplayProtection.sol     # Защита от повторов
│   ├── utils/
│   │   └── EIP712Utils.sol          # Утилиты для EIP-712
│   └── interfaces/
│       ├── IMerchantPayment.sol     # Интерфейс платежей
│       └── IMerchantRegistry.sol    # Интерфейс реестра
├── test/
│   ├── tokens/
│   │   └── ERC20Permit.test.js      # Тесты токена
│   ├── merchant/
│   │   ├── MerchantPayment.test.js  # Тесты платежей
│   │   └── MerchantRegistry.test.js # Тесты реестра
│   └── security/
│       └── ReplayProtection.test.js # Тесты защиты
├── scripts/
│   ├── deploy.js                    # Развертывание контрактов
│   ├── verify.js                    # Верификация контрактов
│   ├── setup-merchant.js            # Настройка мерчанта
│   └── test-payment.js              # Тестирование платежей
├── deployments/                     # Информация о развертывании
├── docs/                           # Документация
├── examples/                       # Примеры использования
└── tools/                          # Инструменты разработки
```

## 🛠 Установка и настройка

### Требования

- Node.js >= 16.0.0
- npm >= 8.0.0
- Hardhat
- OpenZeppelin Contracts

### Установка зависимостей

```bash
npm install
```

### Настройка окружения

Создайте файл `.env` в корне проекта:

```env
# Сеть для развертывания
NETWORK=hardhat

# Приватные ключи (для тестирования)
PRIVATE_KEY_1=your_private_key_here
PRIVATE_KEY_2=your_private_key_here

# API ключи для верификации
ETHERSCAN_API_KEY=your_etherscan_api_key
POLYGONSCAN_API_KEY=your_polygonscan_api_key

# RPC URL
RPC_URL=https://your-rpc-url.com
```

## 🚀 Развертывание

### Локальная сеть

```bash
# Запуск локальной сети
npx hardhat node

# Развертывание контрактов
npx hardhat run scripts/deploy.js --network localhost
```

### Тестовая сеть

```bash
# Развертывание в тестовой сети
npx hardhat run scripts/deploy.js --network goerli

# Верификация контрактов
npx hardhat run scripts/verify.js --network goerli
```

### Основная сеть

```bash
# Развертывание в основной сети
npx hardhat run scripts/deploy.js --network mainnet

# Верификация контрактов
npx hardhat run scripts/verify.js --network mainnet
```

## 🧪 Тестирование

### Запуск всех тестов

```bash
npx hardhat test
```

### Запуск конкретных тестов

```bash
# Тесты токена
npx hardhat test test/tokens/

# Тесты платежей
npx hardhat test test/merchant/

# Тесты безопасности
npx hardhat test test/security/
```

### Покрытие тестами

```bash
npx hardhat coverage
```

## 📋 Использование

### 1. Настройка мерчанта

```bash
npx hardhat run scripts/setup-merchant.js --network localhost
```

### 2. Тестирование платежей

```bash
npx hardhat run scripts/test-payment.js --network localhost
```

### 3. Пример использования в коде

```javascript
const { ethers } = require("hardhat");

// Подключение к контрактам
const payment = await ethers.getContractAt("MerchantPayment", paymentAddress);
const token = await ethers.getContractAt("ERC20Permit", tokenAddress);

// Создание платежа
const paymentRequest = {
  merchant: merchantAddress,
  customer: customerAddress,
  amount: ethers.utils.parseEther("100"),
  nonce: await payment.getNextNonce(customerAddress),
  deadline: Math.floor(Date.now() / 1000) + 3600,
  paymentId: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("unique-payment-id")),
  description: "Payment for services"
};

// Создание EIP-712 подписи
const signature = await customer._signTypedData(domain, types, paymentRequest);
const { v, r, s } = ethers.utils.splitSignature(signature);

// Обработка платежа
await payment.processPayment(paymentRequest, { v, r, s });
```

## 🔒 Безопасность

### Ключевые функции безопасности:

1. **EIP-712 подписи**: Структурированные подписи для предотвращения подделки
2. **Система nonce**: Защита от повторного использования транзакций
3. **Временные ограничения**: Автоматическое истечение срока платежей
4. **Верификация мерчантов**: Система проверки и управления мерчантами
5. **Защита от реентерабельности**: Предотвращение атак повторного входа

### Рекомендации:

- Всегда проверяйте подписи перед обработкой платежей
- Используйте уникальные payment ID для каждого платежа
- Устанавливайте разумные сроки действия для платежей
- Регулярно обновляйте nonce пользователей

## 📊 Архитектура

### Основные компоненты:

1. **ERC20Permit**: Токен с поддержкой EIP-2612
2. **MerchantPayment**: Основной контракт для обработки платежей
3. **MerchantRegistry**: Реестр и верификация мерчантов
4. **ReplayProtection**: Система защиты от повторов
5. **EIP712Utils**: Утилиты для работы с подписями

### Поток платежа:

1. Клиент создает подписанный запрос на платеж
2. Контракт проверяет подпись и валидность запроса
3. Проверяется nonce для предотвращения повторов
4. Вычисляется и вычитается комиссия
5. Токены переводятся от клиента к мерчанту
6. Платеж отмечается как обработанный

## 🔧 Настройка

### Комиссии

```javascript
// Установка стандартной комиссии (0.25%)
await payment.setDefaultFee(25);

// Установка специальной комиссии для мерчанта (0.15%)
await payment.setMerchantFee(merchantAddress, 15);
```

### Управление мерчантами

```javascript
// Регистрация мерчанта
await registry.registerMerchant(
  "Merchant Name",
  "Description",
  "https://website.com",
  feeRecipientAddress
);

// Верификация мерчанта
await registry.verifyMerchant(merchantAddress, true);
```

## 📈 Мониторинг

### События для отслеживания:

- `PaymentProcessed`: Успешная обработка платежа
- `MerchantRegistered`: Регистрация нового мерчанта
- `MerchantVerified`: Верификация мерчанта
- `NonceUsed`: Использование nonce

### Метрики:

- Общий объем обработанных платежей
- Количество активных мерчантов
- Средний размер комиссии
- Количество неудачных платежей

## 🤝 Вклад в проект

1. Форкните репозиторий
2. Создайте ветку для новой функции (`git checkout -b feature/amazing-feature`)
3. Зафиксируйте изменения (`git commit -m 'Add amazing feature'`)
4. Отправьте в ветку (`git push origin feature/amazing-feature`)
5. Откройте Pull Request

## 📄 Лицензия

Этот проект лицензирован под MIT License - см. файл [LICENSE](LICENSE) для деталей.

## 🆘 Поддержка

Если у вас есть вопросы или проблемы:

1. Проверьте [Issues](https://github.com/your-repo/issues)
2. Создайте новый Issue с подробным описанием
3. Обратитесь к документации в папке `docs/`

## 🔗 Полезные ссылки

- [EIP-2612: Permit Extension](https://eips.ethereum.org/EIPS/eip-2612)
- [EIP-712: Typed Structured Data](https://eips.ethereum.org/EIPS/eip-712)
- [OpenZeppelin Contracts](https://docs.openzeppelin.com/contracts/)
- [Hardhat Documentation](https://hardhat.org/docs)

---

**Внимание**: Этот код предназначен для образовательных целей. Перед использованием в продакшене проведите полный аудит безопасности.
