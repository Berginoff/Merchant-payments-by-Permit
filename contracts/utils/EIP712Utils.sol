// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/**
 * @title EIP712Utils
 * @dev Утилиты для работы с EIP-712 подписями
 */
library EIP712Utils {
    using ECDSA for bytes32;
    
    // Константы для EIP-712
    bytes32 public constant EIP712DOMAIN_TYPEHASH = keccak256(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    );
    
    bytes32 public constant PERMIT_TYPEHASH = keccak256(
        "Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"
    );
    
    bytes32 public constant PAYMENT_TYPEHASH = keccak256(
        "PaymentRequest(address merchant,address customer,uint256 amount,uint256 nonce,uint256 deadline,bytes32 paymentId,string description)"
    );
    
    bytes32 public constant DELEGATION_TYPEHASH = keccak256(
        "Delegation(address delegatee,uint256 nonce,uint256 expiry)"
    );
    
    struct EIP712Domain {
        string name;
        string version;
        uint256 chainId;
        address verifyingContract;
    }
    
    /**
     * @dev Создает домен EIP-712
     */
    function createDomainSeparator(
        string memory name,
        string memory version,
        uint256 chainId,
        address verifyingContract
    ) internal pure returns (bytes32) {
        return keccak256(
            abi.encode(
                EIP712DOMAIN_TYPEHASH,
                keccak256(bytes(name)),
                keccak256(bytes(version)),
                chainId,
                verifyingContract
            )
        );
    }
    
    /**
     * @dev Создает хеш для Permit
     */
    function createPermitHash(
        address owner,
        address spender,
        uint256 value,
        uint256 nonce,
        uint256 deadline,
        bytes32 domainSeparator
    ) internal pure returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(
                PERMIT_TYPEHASH,
                owner,
                spender,
                value,
                nonce,
                deadline
            )
        );
        
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator, structHash));
    }
    
    /**
     * @dev Создает хеш для платежа
     */
    function createPaymentHash(
        address merchant,
        address customer,
        uint256 amount,
        uint256 nonce,
        uint256 deadline,
        bytes32 paymentId,
        string memory description,
        bytes32 domainSeparator
    ) internal pure returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(
                PAYMENT_TYPEHASH,
                merchant,
                customer,
                amount,
                nonce,
                deadline,
                paymentId,
                keccak256(bytes(description))
            )
        );
        
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator, structHash));
    }
    
    /**
     * @dev Создает хеш для делегации
     */
    function createDelegationHash(
        address delegatee,
        uint256 nonce,
        uint256 expiry,
        bytes32 domainSeparator
    ) internal pure returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(
                DELEGATION_TYPEHASH,
                delegatee,
                nonce,
                expiry
            )
        );
        
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator, structHash));
    }
    
    /**
     * @dev Проверяет подпись EIP-712
     */
    function verifySignature(
        bytes32 hash,
        address signer,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) internal pure returns (bool) {
        return ecrecover(hash, v, r, s) == signer;
    }
    
    /**
     * @dev Разделяет подпись на компоненты
     */
    function splitSignature(bytes memory signature) 
        internal 
        pure 
        returns (uint8 v, bytes32 r, bytes32 s) 
    {
        require(signature.length == 65, "EIP712Utils: Invalid signature length");
        
        assembly {
            r := mload(add(signature, 32))
            s := mload(add(signature, 64))
            v := byte(0, mload(add(signature, 96)))
        }
        
        if (v < 27) {
            v += 27;
        }
    }
    
    /**
     * @dev Проверяет, истек ли срок действия
     */
    function isExpired(uint256 deadline) internal view returns (bool) {
        return deadline < block.timestamp;
    }
    
    /**
     * @dev Проверяет, действителен ли срок
     */
    function isValidDeadline(uint256 deadline) internal view returns (bool) {
        return deadline > block.timestamp;
    }
    
    /**
     * @dev Получает время до истечения срока
     */
    function getTimeUntilExpiry(uint256 deadline) internal view returns (uint256) {
        if (deadline <= block.timestamp) {
            return 0;
        }
        return deadline - block.timestamp;
    }
}
