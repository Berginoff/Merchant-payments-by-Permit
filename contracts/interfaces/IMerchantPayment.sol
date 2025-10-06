// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title IMerchantPayment
 * @dev Интерфейс для системы мерчант-платежей
 */
interface IMerchantPayment {
    struct PaymentRequest {
        address merchant;
        address customer;
        uint256 amount;
        uint256 nonce;
        uint256 deadline;
        bytes32 paymentId;
        string description;
    }
    
    struct PaymentSignature {
        uint8 v;
        bytes32 r;
        bytes32 s;
    }
    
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
    
    function processPayment(
        PaymentRequest calldata payment,
        PaymentSignature calldata signature
    ) external;
    
    function setMerchantFee(address merchant, uint256 feePercentage) external;
    function setDefaultFee(uint256 feePercentage) external;
    function getNextNonce(address user) external view returns (uint256);
    function isPaymentProcessed(bytes32 paymentId) external view returns (bool);
    function DOMAIN_SEPARATOR() external view returns (bytes32);
}
