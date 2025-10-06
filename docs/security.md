# Руководство по безопасности

## Обзор безопасности

Система мерчант-платежей разработана с учетом современных стандартов безопасности блокчейна и включает множественные уровни защиты от различных типов атак.

## Основные принципы безопасности

### 1. Защита от повторов (Replay Protection)

#### Nonce система
- Каждый пользователь имеет уникальный увеличивающийся nonce
- Nonce должен быть больше предыдущего для валидной транзакции
- Защищает от повторного использования старых подписей

```solidity
mapping(address => uint256) public nonces;

modifier validNonce(address user, uint256 nonce) {
    require(nonce > nonces[user], "ReplayProtection: Invalid nonce");
    _;
}
```

#### Уникальные Payment ID
- Каждый платеж должен иметь уникальный ID
- Предотвращает обработку одного платежа несколько раз
- Использует keccak256 хеширование для генерации

```solidity
mapping(bytes32 => bool) public processedPayments;

modifier notProcessed(bytes32 paymentId) {
    require(!processedPayments[paymentId], "Payment already processed");
    _;
}
```

### 2. EIP-712 Подписи

#### Структурированные подписи
- Использует EIP-712 стандарт для создания подписей
- Включает домен и структуру сообщения
- Защищает от подделки подписей

```solidity
bytes32 public constant PAYMENT_TYPEHASH = keccak256(
    "PaymentRequest(address merchant,address customer,uint256 amount,uint256 nonce,uint256 deadline,bytes32 paymentId,string description)"
);
```

#### Проверка подписи
```solidity
function _verifySignature(
    PaymentRequest calldata payment,
    PaymentSignature calldata signature
) internal view returns (bool) {
    bytes32 structHash = keccak256(
        abi.encode(
            PAYMENT_TYPEHASH,
            payment.merchant,
            payment.customer,
            payment.amount,
            payment.nonce,
            payment.deadline,
            payment.paymentId,
            keccak256(bytes(payment.description))
        )
    );
    
    bytes32 digest = keccak256(
        abi.encodePacked(
            "\x19\x01",
            DOMAIN_SEPARATOR,
            structHash
        )
    );
    
    address signer = ecrecover(digest, signature.v, signature.r, signature.s);
    return signer == payment.customer;
}
```

### 3. Временные ограничения

#### Deadline проверки
- Каждый платеж имеет срок действия
- Автоматическое истечение после deadline
- Предотвращает использование старых подписей

```solidity
require(payment.deadline >= block.timestamp, "Payment expired");
```

### 4. Защита от реентерабельности

#### ReentrancyGuard
- Использует OpenZeppelin ReentrancyGuard
- Предотвращает повторные вызовы функций
- Защищает от атак повторного входа

```solidity
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

contract MerchantPayment is ReentrancyGuard {
    function processPayment(...) external nonReentrant {
        // Логика обработки платежа
    }
}
```

### 5. Система пауз

#### Pausable контракты
- Возможность приостановки операций
- Экстренная остановка в случае обнаружения проблем
- Только владелец может паузить/возобновлять

```solidity
import "@openzeppelin/contracts/security/Pausable.sol";

function pause() external onlyOwner {
    _pause();
}

function processPayment(...) external whenNotPaused {
    // Логика обработки платежа
}
```

## Анализ угроз

### 1. Replay атаки

**Угроза**: Повторное использование старых подписей
**Защита**: 
- Система nonce
- Уникальные payment ID
- Временные ограничения

### 2. Подделка подписей

**Угроза**: Создание поддельных подписей
**Защита**:
- EIP-712 структурированные подписи
- Проверка подписчика через ecrecover
- Валидация домена

### 3. Атаки повторного входа

**Угроза**: Повторные вызовы функций во время выполнения
**Защита**:
- ReentrancyGuard модификатор
- Checks-Effects-Interactions паттерн

### 4. Front-running атаки

**Угроза**: Опережение транзакций для получения выгоды
**Защита**:
- Commit-reveal схемы (будущее улучшение)
- Временные ограничения
- Мгновенное выполнение

### 5. Integer overflow/underflow

**Угроза**: Переполнение чисел
**Защита**:
- Solidity 0.8+ встроенная защита
- SafeMath операции (для совместимости)

### 6. Недостаток газа

**Угроза**: Транзакции могут не завершиться
**Защита**:
- Оптимизация кода
- Оценка газа
- Обработка ошибок

## Рекомендации по безопасности

### 1. Развертывание

#### Аудит
- Обязательный аудит безопасности перед развертыванием
- Использование проверенных библиотек (OpenZeppelin)
- Тестирование всех сценариев

#### Конфигурация
```javascript
// Настройки безопасности для Hardhat
module.exports = {
  solidity: {
    version: "0.8.19",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
};
```

### 2. Мониторинг

#### События для отслеживания
```solidity
event PaymentProcessed(
    bytes32 indexed paymentId,
    address indexed merchant,
    address indexed customer,
    uint256 amount,
    uint256 fee,
    uint256 nonce
);

event NonceUsed(address indexed user, uint256 nonce);
event PaymentExpired(bytes32 indexed paymentId);
```

#### Система алертов
- Мониторинг аномальных транзакций
- Отслеживание неудачных платежей
- Анализ паттернов использования

### 3. Управление ключами

#### Мульти-сиг
- Использование мульти-сиг кошельков для управления
- Разделение ролей между администраторами
- Резервные ключи доступа

#### Холодное хранение
- Критически важные ключи в офлайн хранилище
- Регулярная ротация ключей
- Аудит доступа

### 4. Обновления

#### Планы обновления
- Версионирование контрактов
- Миграционные стратегии
- Обратная совместимость

#### Экстренные процедуры
- Процедуры паузы
- Процедуры восстановления
- Коммуникационные планы

## Тестирование безопасности

### 1. Unit тесты
```javascript
describe("Security Tests", function () {
  it("Should reject expired payments", async function () {
    const expiredDeadline = Math.floor(Date.now() / 1000) - 3600;
    // Тест логики
  });
  
  it("Should reject invalid nonce", async function () {
    // Тест nonce валидации
  });
  
  it("Should reject duplicate payments", async function () {
    // Тест уникальности платежей
  });
});
```

### 2. Интеграционные тесты
- Тестирование полного потока платежей
- Тестирование взаимодействия контрактов
- Тестирование edge cases

### 3. Нагрузочное тестирование
- Тестирование под высокой нагрузкой
- Анализ производительности
- Оптимизация газа

## Инцидент-реагирование

### 1. Процедуры обнаружения
- Мониторинг аномалий
- Автоматические алерты
- Процедуры эскалации

### 2. Процедуры реагирования
- Немедленная пауза контрактов
- Анализ инцидента
- Коммуникация с пользователями

### 3. Восстановление
- Планы восстановления
- Резервные системы
- Обновления безопасности

## Соответствие стандартам

### 1. EIP стандарты
- EIP-2612: Permit Extension
- EIP-712: Typed Structured Data
- EIP-20: ERC-20 Token Standard

### 2. Лучшие практики
- OpenZeppelin стандарты
- ConsenSys рекомендации
- OWASP блокчейн рекомендации

### 3. Регуляторное соответствие
- KYC/AML требования (где применимо)
- Финансовые регуляции
- Приватность данных

## Заключение

Система мерчант-платежей включает множественные уровни безопасности для защиты от различных типов атак. Регулярные аудиты, мониторинг и обновления критически важны для поддержания высокого уровня безопасности.
