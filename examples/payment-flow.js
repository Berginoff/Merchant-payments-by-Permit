/**
 * Пример полного потока мерчант-платежа
 * Демонстрирует создание, подписание и обработку платежа
 */

const { ethers } = require("hardhat");

async function demonstratePaymentFlow() {
  console.log("=== Демонстрация потока мерчант-платежа ===\n");

  // Получаем аккаунты
  const [owner, merchant, customer, feeRecipient] = await ethers.getSigners();
  
  // Подключаемся к развернутым контрактам
  const paymentAddress = "0x..."; // Замените на реальный адрес
  const tokenAddress = "0x...";   // Замените на реальный адрес
  
  const payment = await ethers.getContractAt("MerchantPayment", paymentAddress);
  const token = await ethers.getContractAt("ERC20Permit", tokenAddress);

  console.log("Участники:");
  console.log("- Владелец:", owner.address);
  console.log("- Мерчант:", merchant.address);
  console.log("- Клиент:", customer.address);
  console.log("- Получатель комиссии:", feeRecipient.address);

  // Шаг 1: Проверяем балансы
  console.log("\n--- Шаг 1: Проверка балансов ---");
  const merchantBalanceBefore = await token.balanceOf(merchant.address);
  const customerBalanceBefore = await token.balanceOf(customer.address);
  
  console.log("Баланс мерчанта:", ethers.utils.formatEther(merchantBalanceBefore));
  console.log("Баланс клиента:", ethers.utils.formatEther(customerBalanceBefore));

  // Шаг 2: Убеждаемся, что у клиента есть токены
  console.log("\n--- Шаг 2: Подготовка токенов ---");
  const paymentAmount = ethers.utils.parseEther("100");
  
  if (customerBalanceBefore.lt(paymentAmount)) {
    console.log("Переводим токены клиенту...");
    await token.transfer(customer.address, ethers.utils.parseEther("1000"));
    console.log("✓ Токены переведены");
  }

  // Шаг 3: Клиент разрешает контракту тратить токены
  console.log("\n--- Шаг 3: Разрешение токенов ---");
  const approveAmount = ethers.utils.parseEther("10000");
  const approveTx = await token.connect(customer).approve(payment.address, approveAmount);
  await approveTx.wait();
  console.log("✓ Токены разрешены для контракта платежей");

  // Шаг 4: Получаем следующий nonce
  console.log("\n--- Шаг 4: Получение nonce ---");
  const nonce = await payment.getNextNonce(customer.address);
  console.log("Следующий nonce:", nonce.toString());

  // Шаг 5: Создаем платеж
  console.log("\n--- Шаг 5: Создание платежа ---");
  const deadline = Math.floor(Date.now() / 1000) + 3600; // 1 час
  const paymentId = ethers.utils.keccak256(
    ethers.utils.solidityPack(
      ["address", "address", "uint256", "uint256", "uint256"],
      [merchant.address, customer.address, paymentAmount, nonce, deadline]
    )
  );

  const paymentRequest = {
    merchant: merchant.address,
    customer: customer.address,
    amount: paymentAmount,
    nonce: nonce,
    deadline: deadline,
    paymentId: paymentId,
    description: "Оплата услуг мерчанта - демонстрационный платеж"
  };

  console.log("Детали платежа:");
  console.log("- Сумма:", ethers.utils.formatEther(paymentAmount));
  console.log("- ID платежа:", paymentId);
  console.log("- Срок действия:", new Date(deadline * 1000).toLocaleString());
  console.log("- Описание:", paymentRequest.description);

  // Шаг 6: Создаем EIP-712 подпись
  console.log("\n--- Шаг 6: Создание подписи EIP-712 ---");
  
  // Получаем домен EIP-712
  const domain = {
    name: "MerchantPayment",
    version: "1",
    chainId: await customer.getChainId(),
    verifyingContract: payment.address
  };

  // Определяем типы для подписи
  const types = {
    PaymentRequest: [
      { name: "merchant", type: "address" },
      { name: "customer", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" },
      { name: "paymentId", type: "bytes32" },
      { name: "description", type: "string" }
    ]
  };

  // Создаем подпись
  const signature = await customer._signTypedData(domain, types, paymentRequest);
  const { v, r, s } = ethers.utils.splitSignature(signature);
  
  const paymentSignature = { v, r, s };
  console.log("✓ Подпись создана");

  // Шаг 7: Обрабатываем платеж
  console.log("\n--- Шаг 7: Обработка платежа ---");
  
  try {
    const processTx = await payment.processPayment(paymentRequest, paymentSignature);
    const receipt = await processTx.wait();
    
    console.log("✓ Платеж успешно обработан");
    console.log("Хеш транзакции:", processTx.hash);
    console.log("Потрачено газа:", receipt.gasUsed.toString());

    // Извлекаем события
    const paymentEvent = receipt.events.find(e => e.event === "PaymentProcessed");
    if (paymentEvent) {
      console.log("\nДетали события платежа:");
      console.log("- ID платежа:", paymentEvent.args.paymentId);
      console.log("- Мерчант:", paymentEvent.args.merchant);
      console.log("- Клиент:", paymentEvent.args.customer);
      console.log("- Сумма:", ethers.utils.formatEther(paymentEvent.args.amount));
      console.log("- Комиссия:", ethers.utils.formatEther(paymentEvent.args.fee));
      console.log("- Nonce:", paymentEvent.args.nonce.toString());
    }

  } catch (error) {
    console.error("❌ Ошибка обработки платежа:", error.message);
    
    // Обработка различных типов ошибок
    if (error.message.includes("Payment already processed")) {
      console.log("Этот платеж уже был обработан ранее.");
    } else if (error.message.includes("Invalid nonce")) {
      console.log("Проблема с nonce. Получите новый nonce.");
    } else if (error.message.includes("Payment expired")) {
      console.log("Срок действия платежа истек. Создайте новый платеж.");
    } else if (error.message.includes("Invalid signature")) {
      console.log("Неверная подпись. Проверьте данные платежа.");
    }
    
    return;
  }

  // Шаг 8: Проверяем результаты
  console.log("\n--- Шаг 8: Проверка результатов ---");
  
  const merchantBalanceAfter = await token.balanceOf(merchant.address);
  const customerBalanceAfter = await token.balanceOf(customer.address);
  
  console.log("Балансы после платежа:");
  console.log("- Мерчант:", ethers.utils.formatEther(merchantBalanceAfter));
  console.log("- Клиент:", ethers.utils.formatEther(customerBalanceAfter));

  // Вычисляем изменения
  const merchantReceived = merchantBalanceAfter.sub(merchantBalanceBefore);
  const customerSpent = customerBalanceBefore.sub(customerBalanceAfter);
  
  console.log("\nИзменения:");
  console.log("- Мерчант получил:", ethers.utils.formatEther(merchantReceived));
  console.log("- Клиент потратил:", ethers.utils.formatEther(customerSpent));

  // Шаг 9: Проверяем статус платежа
  console.log("\n--- Шаг 9: Проверка статуса ---");
  
  const isProcessed = await payment.isPaymentProcessed(paymentId);
  const newNonce = await payment.getNextNonce(customer.address);
  
  console.log("Платеж обработан:", isProcessed);
  console.log("Новый nonce клиента:", newNonce.toString());

  console.log("\n=== Поток платежа завершен успешно! ===");
}

/**
 * Пример обработки ошибок и edge cases
 */
async function demonstrateErrorHandling() {
  console.log("\n=== Демонстрация обработки ошибок ===\n");

  const [owner, merchant, customer] = await ethers.getSigners();
  
  const paymentAddress = "0x..."; // Замените на реальный адрес
  const payment = await ethers.getContractAt("MerchantPayment", paymentAddress);

  // Пример 1: Истекший платеж
  console.log("--- Тест 1: Истекший платеж ---");
  try {
    const expiredDeadline = Math.floor(Date.now() / 1000) - 3600; // 1 час назад
    const paymentRequest = {
      merchant: merchant.address,
      customer: customer.address,
      amount: ethers.utils.parseEther("100"),
      nonce: 1,
      deadline: expiredDeadline,
      paymentId: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("expired-payment")),
      description: "Истекший платеж"
    };

    const signature = await customer._signTypedData(domain, types, paymentRequest);
    const { v, r, s } = ethers.utils.splitSignature(signature);
    
    await payment.processPayment(paymentRequest, { v, r, s });
    console.log("❌ Платеж не должен был быть обработан");
  } catch (error) {
    console.log("✓ Ошибка корректно обработана:", error.message);
  }

  // Пример 2: Неверный nonce
  console.log("\n--- Тест 2: Неверный nonce ---");
  try {
    const currentNonce = await payment.getNextNonce(customer.address);
    const invalidNonce = currentNonce.sub(1); // Используем старый nonce
    
    const paymentRequest = {
      merchant: merchant.address,
      customer: customer.address,
      amount: ethers.utils.parseEther("100"),
      nonce: invalidNonce,
      deadline: Math.floor(Date.now() / 1000) + 3600,
      paymentId: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("invalid-nonce")),
      description: "Неверный nonce"
    };

    const signature = await customer._signTypedData(domain, types, paymentRequest);
    const { v, r, s } = ethers.utils.splitSignature(signature);
    
    await payment.processPayment(paymentRequest, { v, r, s });
    console.log("❌ Платеж не должен был быть обработан");
  } catch (error) {
    console.log("✓ Ошибка корректно обработана:", error.message);
  }

  // Пример 3: Дублированный платеж
  console.log("\n--- Тест 3: Дублированный платеж ---");
  try {
    // Сначала обрабатываем платеж
    const nonce = await payment.getNextNonce(customer.address);
    const paymentId = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("duplicate-payment"));
    
    const paymentRequest = {
      merchant: merchant.address,
      customer: customer.address,
      amount: ethers.utils.parseEther("100"),
      nonce: nonce,
      deadline: Math.floor(Date.now() / 1000) + 3600,
      paymentId: paymentId,
      description: "Дублированный платеж"
    };

    const signature = await customer._signTypedData(domain, types, paymentRequest);
    const { v, r, s } = ethers.utils.splitSignature(signature);
    
    // Первый платеж
    await payment.processPayment(paymentRequest, { v, r, s });
    console.log("✓ Первый платеж обработан");
    
    // Попытка обработать тот же платеж снова
    await payment.processPayment(paymentRequest, { v, r, s });
    console.log("❌ Дублированный платеж не должен был быть обработан");
  } catch (error) {
    console.log("✓ Ошибка корректно обработана:", error.message);
  }

  console.log("\n=== Все тесты обработки ошибок завершены ===");
}

/**
 * Пример работы с мерчантами
 */
async function demonstrateMerchantOperations() {
  console.log("\n=== Демонстрация операций с мерчантами ===\n");

  const [owner, merchant, verifier] = await ethers.getSigners();
  
  const registryAddress = "0x..."; // Замените на реальный адрес
  const registry = await ethers.getContractAt("MerchantRegistry", registryAddress);

  // Регистрация мерчанта
  console.log("--- Регистрация мерчанта ---");
  try {
    const tx = await registry.connect(merchant).registerMerchant(
      "Demo Merchant",
      "Демонстрационный мерчант",
      "https://demo-merchant.com",
      merchant.address
    );
    await tx.wait();
    console.log("✓ Мерчант зарегистрирован");
  } catch (error) {
    if (error.message.includes("Already registered")) {
      console.log("ℹ️ Мерчант уже зарегистрирован");
    } else {
      console.error("❌ Ошибка регистрации:", error.message);
    }
  }

  // Добавление верификатора
  console.log("\n--- Добавление верификатора ---");
  try {
    await registry.addVerifier(verifier.address);
    console.log("✓ Верификатор добавлен");
  } catch (error) {
    console.log("ℹ️ Верификатор уже добавлен");
  }

  // Верификация мерчанта
  console.log("\n--- Верификация мерчанта ---");
  try {
    await registry.connect(verifier).verifyMerchant(merchant.address, true);
    console.log("✓ Мерчант верифицирован");
  } catch (error) {
    console.error("❌ Ошибка верификации:", error.message);
  }

  // Получение информации о мерчанте
  console.log("\n--- Информация о мерчанте ---");
  const merchantInfo = await registry.getMerchantInfo(merchant.address);
  console.log("Название:", merchantInfo.name);
  console.log("Описание:", merchantInfo.description);
  console.log("Веб-сайт:", merchantInfo.website);
  console.log("Верифицирован:", merchantInfo.verified);
  console.log("Активен:", merchantInfo.active);

  console.log("\n=== Операции с мерчантами завершены ===");
}

// Запуск демонстрации
async function main() {
  try {
    await demonstratePaymentFlow();
    await demonstrateErrorHandling();
    await demonstrateMerchantOperations();
  } catch (error) {
    console.error("Ошибка демонстрации:", error);
  }
}

// Экспорт функций для использования в других файлах
module.exports = {
  demonstratePaymentFlow,
  demonstrateErrorHandling,
  demonstrateMerchantOperations
};

// Запуск если файл выполняется напрямую
if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
