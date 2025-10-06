/**
 * Пример интеграции с фронтендом
 * Демонстрирует как интегрировать систему платежей в веб-приложение
 */

// Импорты для браузера (используйте CDN или bundler)
// <script src="https://cdn.ethers.io/lib/ethers-5.7.2.umd.min.js"></script>

class MerchantPaymentSDK {
  constructor(contractAddresses, provider) {
    this.paymentAddress = contractAddresses.payment;
    this.tokenAddress = contractAddresses.token;
    this.registryAddress = contractAddresses.registry;
    this.provider = provider;
    
    // ABI контрактов (упрощенные версии)
    this.paymentABI = [
      "function processPayment((address,address,uint256,uint256,uint256,bytes32,string),(uint8,bytes32,bytes32)) external",
      "function getNextNonce(address) view returns (uint256)",
      "function isPaymentProcessed(bytes32) view returns (bool)",
      "function DOMAIN_SEPARATOR() view returns (bytes32)",
      "event PaymentProcessed(bytes32 indexed, address indexed, address indexed, uint256, uint256, uint256)"
    ];
    
    this.tokenABI = [
      "function approve(address,uint256) external returns (bool)",
      "function balanceOf(address) view returns (uint256)",
      "function allowance(address,address) view returns (uint256)",
      "function permit(address,address,uint256,uint256,uint8,bytes32,bytes32) external"
    ];
    
    this.registryABI = [
      "function getMerchantInfo(address) view returns ((string,string,string,bool,bool,uint256,uint256,address))",
      "function isVerifiedMerchant(address) view returns (bool)",
      "function isActiveMerchant(address) view returns (bool)"
    ];
    
    this.paymentContract = new ethers.Contract(this.paymentAddress, this.paymentABI, provider);
    this.tokenContract = new ethers.Contract(this.tokenAddress, this.tokenABI, provider);
    this.registryContract = new ethers.Contract(this.registryAddress, this.registryABI, provider);
  }

  /**
   * Создает платеж и возвращает данные для подписи
   */
  async createPayment(merchantAddress, amount, description, signer) {
    try {
      // Проверяем, что мерчант верифицирован
      const isVerified = await this.registryContract.isVerifiedMerchant(merchantAddress);
      if (!isVerified) {
        throw new Error("Мерчант не верифицирован");
      }

      const customerAddress = await signer.getAddress();
      const nonce = await this.paymentContract.getNextNonce(customerAddress);
      const deadline = Math.floor(Date.now() / 1000) + 3600; // 1 час
      
      // Генерируем уникальный ID платежа
      const paymentId = ethers.utils.keccak256(
        ethers.utils.solidityPack(
          ["address", "address", "uint256", "uint256", "uint256"],
          [merchantAddress, customerAddress, amount, nonce, deadline]
        )
      );

      const paymentRequest = {
        merchant: merchantAddress,
        customer: customerAddress,
        amount: amount,
        nonce: nonce,
        deadline: deadline,
        paymentId: paymentId,
        description: description
      };

      return {
        paymentRequest,
        paymentId,
        nonce,
        deadline
      };
    } catch (error) {
      console.error("Ошибка создания платежа:", error);
      throw error;
    }
  }

  /**
   * Подписывает платеж и отправляет его на обработку
   */
  async signAndProcessPayment(paymentRequest, signer) {
    try {
      // Получаем домен EIP-712
      const domain = {
        name: "MerchantPayment",
        version: "1",
        chainId: await signer.getChainId(),
        verifyingContract: this.paymentAddress
      };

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
      const signature = await signer._signTypedData(domain, types, paymentRequest);
      const { v, r, s } = ethers.utils.splitSignature(signature);

      const paymentSignature = { v, r, s };

      // Отправляем транзакцию
      const tx = await this.paymentContract.connect(signer).processPayment(
        paymentRequest,
        paymentSignature
      );

      return tx;
    } catch (error) {
      console.error("Ошибка обработки платежа:", error);
      throw error;
    }
  }

  /**
   * Проверяет статус платежа
   */
  async getPaymentStatus(paymentId) {
    try {
      const isProcessed = await this.paymentContract.isPaymentProcessed(paymentId);
      return { processed: isProcessed };
    } catch (error) {
      console.error("Ошибка проверки статуса:", error);
      throw error;
    }
  }

  /**
   * Получает информацию о мерчанте
   */
  async getMerchantInfo(merchantAddress) {
    try {
      const info = await this.registryContract.getMerchantInfo(merchantAddress);
      return {
        name: info.name,
        description: info.description,
        website: info.website,
        verified: info.verified,
        active: info.active,
        registrationTime: info.registrationTime,
        lastUpdateTime: info.lastUpdateTime,
        feeRecipient: info.feeRecipient
      };
    } catch (error) {
      console.error("Ошибка получения информации о мерчанте:", error);
      throw error;
    }
  }

  /**
   * Получает баланс токенов пользователя
   */
  async getTokenBalance(userAddress) {
    try {
      const balance = await this.tokenContract.balanceOf(userAddress);
      return balance;
    } catch (error) {
      console.error("Ошибка получения баланса:", error);
      throw error;
    }
  }

  /**
   * Разрешает контракту тратить токены
   */
  async approveTokens(amount, signer) {
    try {
      const tx = await this.tokenContract.connect(signer).approve(this.paymentAddress, amount);
      await tx.wait();
      return tx;
    } catch (error) {
      console.error("Ошибка разрешения токенов:", error);
      throw error;
    }
  }

  /**
   * Проверяет разрешение токенов
   */
  async checkTokenAllowance(userAddress) {
    try {
      const allowance = await this.tokenContract.allowance(userAddress, this.paymentAddress);
      return allowance;
    } catch (error) {
      console.error("Ошибка проверки разрешения:", error);
      throw error;
    }
  }
}

/**
 * React компонент для платежей
 */
class PaymentComponent {
  constructor(sdk) {
    this.sdk = sdk;
    this.state = {
      loading: false,
      error: null,
      success: false,
      paymentData: null
    };
  }

  async handlePayment(merchantAddress, amount, description, signer) {
    this.setState({ loading: true, error: null });

    try {
      // Проверяем баланс
      const userAddress = await signer.getAddress();
      const balance = await this.sdk.getTokenBalance(userAddress);
      
      if (balance.lt(amount)) {
        throw new Error("Недостаточно токенов для платежа");
      }

      // Проверяем разрешение
      const allowance = await this.sdk.checkTokenAllowance(userAddress);
      if (allowance.lt(amount)) {
        console.log("Запрашиваем разрешение на токены...");
        await this.sdk.approveTokens(amount, signer);
        console.log("Разрешение получено");
      }

      // Создаем платеж
      console.log("Создаем платеж...");
      const paymentData = await this.sdk.createPayment(
        merchantAddress,
        amount,
        description,
        signer
      );

      // Обрабатываем платеж
      console.log("Обрабатываем платеж...");
      const tx = await this.sdk.signAndProcessPayment(
        paymentData.paymentRequest,
        signer
      );

      // Ждем подтверждения
      const receipt = await tx.wait();
      console.log("Платеж обработан:", receipt);

      this.setState({
        loading: false,
        success: true,
        paymentData: {
          ...paymentData,
          transactionHash: tx.hash
        }
      });

      return receipt;
    } catch (error) {
      this.setState({
        loading: false,
        error: error.message
      });
      throw error;
    }
  }

  setState(newState) {
    Object.assign(this.state, newState);
    this.render();
  }

  render() {
    const { loading, error, success, paymentData } = this.state;
    
    let content = "";
    
    if (loading) {
      content = `
        <div class="payment-status loading">
          <div class="spinner"></div>
          <p>Обработка платежа...</p>
        </div>
      `;
    } else if (error) {
      content = `
        <div class="payment-status error">
          <h3>Ошибка платежа</h3>
          <p>${error}</p>
          <button onclick="this.retryPayment()">Повторить</button>
        </div>
      `;
    } else if (success) {
      content = `
        <div class="payment-status success">
          <h3>Платеж успешно обработан!</h3>
          <p>ID платежа: ${paymentData.paymentId}</p>
          <p>Хеш транзакции: ${paymentData.transactionHash}</p>
          <p>Сумма: ${ethers.utils.formatEther(paymentData.paymentRequest.amount)} токенов</p>
        </div>
      `;
    } else {
      content = `
        <div class="payment-form">
          <h3>Оплата услуг</h3>
          <form onsubmit="this.handleSubmit(event)">
            <input type="text" id="merchantAddress" placeholder="Адрес мерчанта" required>
            <input type="number" id="amount" placeholder="Сумма" required>
            <textarea id="description" placeholder="Описание платежа" required></textarea>
            <button type="submit">Оплатить</button>
          </form>
        </div>
      `;
    }
    
    document.getElementById('payment-container').innerHTML = content;
  }

  async handleSubmit(event) {
    event.preventDefault();
    
    const merchantAddress = document.getElementById('merchantAddress').value;
    const amount = ethers.utils.parseEther(document.getElementById('amount').value);
    const description = document.getElementById('description').value;
    
    // Получаем подписчика (например, из MetaMask)
    if (typeof window.ethereum !== 'undefined') {
      const provider = new ethers.providers.Web3Provider(window.ethereum);
      const signer = provider.getSigner();
      
      await this.handlePayment(merchantAddress, amount, description, signer);
    } else {
      this.setState({ error: "MetaMask не найден" });
    }
  }

  retryPayment() {
    this.setState({ error: null, success: false });
  }
}

/**
 * Утилиты для работы с платежами
 */
class PaymentUtils {
  /**
   * Форматирует сумму для отображения
   */
  static formatAmount(amount, decimals = 18) {
    return ethers.utils.formatUnits(amount, decimals);
  }

  /**
   * Парсит сумму из строки
   */
  static parseAmount(amountString, decimals = 18) {
    return ethers.utils.parseUnits(amountString, decimals);
  }

  /**
   * Генерирует уникальный ID платежа
   */
  static generatePaymentId(merchant, customer, amount, nonce) {
    return ethers.utils.keccak256(
      ethers.utils.solidityPack(
        ["address", "address", "uint256", "uint256"],
        [merchant, customer, amount, nonce]
      )
    );
  }

  /**
   * Проверяет валидность адреса Ethereum
   */
  static isValidAddress(address) {
    return ethers.utils.isAddress(address);
  }

  /**
   * Форматирует время до истечения срока
   */
  static formatTimeUntilExpiry(deadline) {
    const now = Math.floor(Date.now() / 1000);
    const timeLeft = deadline - now;
    
    if (timeLeft <= 0) {
      return "Истек";
    }
    
    const hours = Math.floor(timeLeft / 3600);
    const minutes = Math.floor((timeLeft % 3600) / 60);
    const seconds = timeLeft % 60;
    
    if (hours > 0) {
      return `${hours}ч ${minutes}м ${seconds}с`;
    } else if (minutes > 0) {
      return `${minutes}м ${seconds}с`;
    } else {
      return `${seconds}с`;
    }
  }

  /**
   * Создает QR код для платежа
   */
  static createPaymentQRCode(paymentData) {
    // Простая реализация - в реальном проекте используйте библиотеку QR кодов
    const qrData = {
      type: "merchant_payment",
      merchant: paymentData.paymentRequest.merchant,
      amount: paymentData.paymentRequest.amount.toString(),
      description: paymentData.paymentRequest.description,
      deadline: paymentData.paymentRequest.deadline,
      paymentId: paymentData.paymentId
    };
    
    return JSON.stringify(qrData);
  }
}

/**
 * Инициализация SDK
 */
async function initializePaymentSDK() {
  // Адреса контрактов (замените на реальные)
  const contractAddresses = {
    payment: "0x...", // Адрес MerchantPayment
    token: "0x...",   // Адрес ERC20Permit
    registry: "0x..." // Адрес MerchantRegistry
  };

  // Подключение к провайдеру
  if (typeof window.ethereum !== 'undefined') {
    const provider = new ethers.providers.Web3Provider(window.ethereum);
    
    // Инициализация SDK
    const sdk = new MerchantPaymentSDK(contractAddresses, provider);
    
    // Инициализация компонента
    const paymentComponent = new PaymentComponent(sdk);
    
    return { sdk, paymentComponent };
  } else {
    throw new Error("MetaMask не найден");
  }
}

// Пример использования
async function exampleUsage() {
  try {
    const { sdk, paymentComponent } = await initializePaymentSDK();
    
    // Получение информации о мерчанте
    const merchantInfo = await sdk.getMerchantInfo("0x...");
    console.log("Информация о мерчанте:", merchantInfo);
    
    // Проверка баланса пользователя
    const userAddress = await window.ethereum.request({ method: 'eth_accounts' });
    const balance = await sdk.getTokenBalance(userAddress[0]);
    console.log("Баланс пользователя:", ethers.utils.formatEther(balance));
    
    // Инициализация компонента платежа
    paymentComponent.render();
    
  } catch (error) {
    console.error("Ошибка инициализации:", error);
  }
}

// Экспорт для использования в модулях
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    MerchantPaymentSDK,
    PaymentComponent,
    PaymentUtils,
    initializePaymentSDK
  };
}

// Инициализация при загрузке страницы
if (typeof window !== 'undefined') {
  window.addEventListener('load', exampleUsage);
}
