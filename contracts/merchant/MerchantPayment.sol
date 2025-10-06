// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "../tokens/ERC20Permit.sol";

/**
 * @title MerchantPayment
 * @dev Контракт для обработки мерчант-платежей с использованием Permit
 * Включает защиту от повторов через nonce и домен EIP-712
 */
contract MerchantPayment is ReentrancyGuard, Ownable, Pausable {
    using ECDSA for bytes32;
    
    ERC20Permit public immutable paymentToken;
    
    // Структура для платежа
    struct PaymentRequest {
        address merchant;
        address customer;
        uint256 amount;
        uint256 nonce;
        uint256 deadline;
        bytes32 paymentId;
        string description;
    }
    
    // Структура для подписи EIP-712
    struct PaymentSignature {
        uint8 v;
        bytes32 r;
        bytes32 s;
    }
    
    // Маппинг для отслеживания использованных nonce
    mapping(address => uint256) public nonces;
    
    // Маппинг для отслеживания обработанных платежей
    mapping(bytes32 => bool) public processedPayments;
    
    // Маппинг для комиссий мерчантов
    mapping(address => uint256) public merchantFees;
    
    // Константы для EIP-712
    bytes32 public constant PAYMENT_TYPEHASH = keccak256(
        "PaymentRequest(address merchant,address customer,uint256 amount,uint256 nonce,uint256 deadline,bytes32 paymentId,string description)"
    );
    
    bytes32 public constant EIP712DOMAIN_TYPEHASH = keccak256(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    );
    
    bytes32 public constant DOMAIN_NAME = keccak256("MerchantPayment");
    bytes32 public constant DOMAIN_VERSION = keccak256("1");
    bytes32 public immutable DOMAIN_SEPARATOR;
    
    uint256 public constant MAX_FEE_PERCENTAGE = 1000; // 10%
    uint256 public defaultFeePercentage = 25; // 0.25%
    
    event PaymentProcessed(
        bytes32 indexed paymentId,
        address indexed merchant,
        address indexed customer,
        uint256 amount,
        uint256 fee,
        uint256 nonce
    );
    
    event NonceUsed(address indexed user, uint256 nonce);
    event MerchantFeeUpdated(address indexed merchant, uint256 oldFee, uint256 newFee);
    event DefaultFeeUpdated(uint256 oldFee, uint256 newFee);
    
    modifier validNonce(address user, uint256 nonce) {
        require(nonce > nonces[user], "MerchantPayment: Invalid nonce");
        _;
    }
    
    modifier notProcessed(bytes32 paymentId) {
        require(!processedPayments[paymentId], "MerchantPayment: Payment already processed");
        _;
    }
    
    constructor(address _paymentToken) {
        paymentToken = ERC20Permit(_paymentToken);
        
        // Создаем домен EIP-712
        DOMAIN_SEPARATOR = keccak256(
            abi.encode(
                EIP712DOMAIN_TYPEHASH,
                DOMAIN_NAME,
                DOMAIN_VERSION,
                block.chainid,
                address(this)
            )
        );
    }
    
    /**
     * @dev Обрабатывает платеж с использованием Permit
     * @param payment Данные платежа
     * @param signature Подпись клиента
     */
    function processPayment(
        PaymentRequest calldata payment,
        PaymentSignature calldata signature
    ) 
        external 
        nonReentrant 
        whenNotPaused
        validNonce(payment.customer, payment.nonce)
        notProcessed(payment.paymentId)
    {
        require(payment.deadline >= block.timestamp, "MerchantPayment: Payment expired");
        require(payment.merchant != address(0), "MerchantPayment: Invalid merchant");
        require(payment.amount > 0, "MerchantPayment: Invalid amount");
        
        // Проверяем подпись
        require(_verifySignature(payment, signature), "MerchantPayment: Invalid signature");
        
        // Обновляем nonce
        nonces[payment.customer] = payment.nonce;
        
        // Отмечаем платеж как обработанный
        processedPayments[payment.paymentId] = true;
        
        // Вычисляем комиссию
        uint256 fee = _calculateFee(payment.amount, payment.merchant);
        uint256 amountToMerchant = payment.amount - fee;
        
        // Переводим токены от клиента к мерчанту
        require(
            paymentToken.transferFrom(payment.customer, payment.merchant, amountToMerchant),
            "MerchantPayment: Transfer failed"
        );
        
        // Переводим комиссию владельцу контракта
        if (fee > 0) {
            require(
                paymentToken.transferFrom(payment.customer, owner(), fee),
                "MerchantPayment: Fee transfer failed"
            );
        }
        
        emit PaymentProcessed(
            payment.paymentId,
            payment.merchant,
            payment.customer,
            payment.amount,
            fee,
            payment.nonce
        );
        
        emit NonceUsed(payment.customer, payment.nonce);
    }
    
    /**
     * @dev Устанавливает комиссию для конкретного мерчанта
     */
    function setMerchantFee(address merchant, uint256 feePercentage) external onlyOwner {
        require(feePercentage <= MAX_FEE_PERCENTAGE, "MerchantPayment: Fee too high");
        
        uint256 oldFee = merchantFees[merchant];
        merchantFees[merchant] = feePercentage;
        
        emit MerchantFeeUpdated(merchant, oldFee, feePercentage);
    }
    
    /**
     * @dev Устанавливает стандартную комиссию
     */
    function setDefaultFee(uint256 feePercentage) external onlyOwner {
        require(feePercentage <= MAX_FEE_PERCENTAGE, "MerchantPayment: Fee too high");
        
        uint256 oldFee = defaultFeePercentage;
        defaultFeePercentage = feePercentage;
        
        emit DefaultFeeUpdated(oldFee, feePercentage);
    }
    
    /**
     * @dev Получает следующий nonce для пользователя
     */
    function getNextNonce(address user) external view returns (uint256) {
        return nonces[user] + 1;
    }
    
    /**
     * @dev Проверяет, был ли платеж обработан
     */
    function isPaymentProcessed(bytes32 paymentId) external view returns (bool) {
        return processedPayments[paymentId];
    }
    
    /**
     * @dev Вычисляет комиссию для платежа
     */
    function _calculateFee(uint256 amount, address merchant) internal view returns (uint256) {
        uint256 feePercentage = merchantFees[merchant] > 0 
            ? merchantFees[merchant] 
            : defaultFeePercentage;
        
        return (amount * feePercentage) / 10000;
    }
    
    /**
     * @dev Проверяет подпись EIP-712
     */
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
    
    function pause() external onlyOwner {
        _pause();
    }
    
    function unpause() external onlyOwner {
        _unpause();
    }
}
