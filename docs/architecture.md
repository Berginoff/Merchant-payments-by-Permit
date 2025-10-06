# Архитектура системы мерчант-платежей

## Обзор

Система мерчант-платежей построена на базе смарт-контрактов Ethereum и использует современные стандарты для обеспечения безопасности и удобства использования.

## Основные компоненты

### 1. ERC20Permit Token

**Файл**: `contracts/tokens/ERC20Permit.sol`

Токен ERC-20 с поддержкой EIP-2612 Permit, позволяющий пользователям давать разрешения без предварительных транзакций.

#### Ключевые особенности:
- Поддержка EIP-2612 Permit
- Встроенная система паузы
- Возможность минтинга и сжигания
- Защита от реентерабельности

#### Функции:
```solidity
function permit(
    address owner,
    address spender,
    uint256 value,
    uint256 deadline,
    uint8 v,
    bytes32 r,
    bytes32 s
) external;
```

### 2. MerchantPayment

**Файл**: `contracts/merchant/MerchantPayment.sol`

Основной контракт для обработки мерчант-платежей с использованием Permit.

#### Ключевые особенности:
- Обработка платежей через EIP-712 подписи
- Система защиты от повторов (nonce)
- Гибкая система комиссий
- Автоматическое истечение срока платежей

#### Структура платежа:
```solidity
struct PaymentRequest {
    address merchant;    // Адрес мерчанта
    address customer;    // Адрес клиента
    uint256 amount;      // Сумма платежа
    uint256 nonce;       // Номер для защиты от повторов
    uint256 deadline;    // Срок действия платежа
    bytes32 paymentId;   // Уникальный ID платежа
    string description;  // Описание платежа
}
```

### 3. MerchantRegistry

**Файл**: `contracts/merchant/MerchantRegistry.sol`

Реестр мерчантов с системой верификации и управления.

#### Ключевые особенности:
- Регистрация мерчантов
- Система верификации
- Управление активацией/деактивацией
- Роли и разрешения

#### Информация о мерчанте:
```solidity
struct MerchantInfo {
    string name;                // Название мерчанта
    string description;         // Описание
    string website;            // Веб-сайт
    bool verified;             // Статус верификации
    bool active;               // Активен ли мерчант
    uint256 registrationTime;  // Время регистрации
    uint256 lastUpdateTime;    // Время последнего обновления
    address feeRecipient;      // Получатель платежей
}
```

### 4. ReplayProtection

**Файл**: `contracts/security/ReplayProtection.sol`

Система защиты от повторного использования транзакций.

#### Ключевые особенности:
- Система nonce для пользователей
- Отслеживание использованных хешей
- Временные блокировки
- Постоянные блокировки

### 5. EIP712Utils

**Файл**: `contracts/utils/EIP712Utils.sol`

Утилиты для работы с EIP-712 подписями.

#### Функции:
- Создание домена EIP-712
- Создание хешей для различных типов сообщений
- Проверка подписей
- Работа с компонентами подписи

## Поток данных

### 1. Регистрация мерчанта

```
Merchant → MerchantRegistry.registerMerchant() → Verified by Admin/Verifier
```

### 2. Создание платежа

```
Customer → Creates PaymentRequest → Signs with EIP-712 → Submits to MerchantPayment
```

### 3. Обработка платежа

```
MerchantPayment → Validates signature → Checks nonce → Processes payment → Updates balances
```

## Безопасность

### EIP-712 Домен

```solidity
bytes32 public constant EIP712DOMAIN_TYPEHASH = keccak256(
    "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
);

bytes32 public constant PAYMENT_TYPEHASH = keccak256(
    "PaymentRequest(address merchant,address customer,uint256 amount,uint256 nonce,uint256 deadline,bytes32 paymentId,string description)"
);
```

### Защита от повторов

1. **Nonce система**: Каждый пользователь имеет увеличивающийся nonce
2. **Уникальные payment ID**: Каждый платеж должен иметь уникальный ID
3. **Временные ограничения**: Платежи имеют срок действия

### Проверки безопасности

1. Проверка подписи EIP-712
2. Проверка nonce
3. Проверка срока действия
4. Проверка уникальности платежа
5. Проверка баланса и разрешений

## Газовые оптимизации

### Использование библиотек

- OpenZeppelin для стандартных функций
- Встроенные функции Solidity где возможно
- Оптимизатор компилятора

### Структуры данных

- Использование `mapping` для быстрого доступа
- Минимизация операций со storage
- Эффективное использование событий

## Масштабируемость

### Возможные улучшения

1. **Layer 2 решения**: Интеграция с Polygon, Arbitrum, Optimism
2. **Batch операции**: Группировка множественных платежей
3. **Meta-transactions**: Платежи за счет мерчантов
4. **Сжатие данных**: Оптимизация хранения

### Мониторинг

1. События для отслеживания операций
2. Метрики использования газа
3. Анализ производительности
4. Система алертов

## Интеграция

### Frontend интеграция

```javascript
// Создание платежа
const paymentRequest = {
    merchant: merchantAddress,
    customer: customerAddress,
    amount: ethers.utils.parseEther("100"),
    nonce: await payment.getNextNonce(customerAddress),
    deadline: Math.floor(Date.now() / 1000) + 3600,
    paymentId: generateUniqueId(),
    description: "Payment for services"
};

// Подписание
const signature = await customer._signTypedData(domain, types, paymentRequest);

// Отправка
await payment.processPayment(paymentRequest, signature);
```

### Backend интеграция

1. **Webhook система**: Уведомления о платежах
2. **API endpoints**: RESTful API для взаимодействия
3. **База данных**: Хранение информации о платежах
4. **Аналитика**: Отчеты и метрики

## Будущие улучшения

1. **Мульти-токен поддержка**: Поддержка различных ERC-20 токенов
2. **Кросс-чейн платежи**: Интеграция с другими блокчейнами
3. **Децентрализованная идентификация**: DID для мерчантов
4. **Смарт-контракты мерчантов**: Кастомизируемые логики платежей
5. **Система репутации**: Рейтинговая система для мерчантов
