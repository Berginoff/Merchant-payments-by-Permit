// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";

/**
 * @title ReplayProtection
 * @dev Контракт для защиты от повторного использования транзакций
 * Реализует систему nonce для предотвращения replay-атак
 */
contract ReplayProtection is Ownable, Pausable {
    // Маппинг для хранения nonce пользователей
    mapping(address => uint256) private _nonces;
    
    // Маппинг для хранения использованных хешей сообщений
    mapping(bytes32 => bool) private _usedHashes;
    
    // Маппинг для блокировки адресов
    mapping(address => bool) private _blockedAddresses;
    
    // Маппинг для временных блокировок
    mapping(address => uint256) private _temporaryBlocks;
    
    // События
    event NonceUsed(address indexed user, uint256 nonce);
    event HashUsed(bytes32 indexed hash);
    event AddressBlocked(address indexed addr);
    event AddressUnblocked(address indexed addr);
    event TemporaryBlockSet(address indexed addr, uint256 blockUntil);
    
    // Модификаторы
    modifier validNonce(address user, uint256 nonce) {
        require(nonce > _nonces[user], "ReplayProtection: Invalid nonce");
        _;
    }
    
    modifier notBlocked(address addr) {
        require(!_blockedAddresses[addr], "ReplayProtection: Address is blocked");
        require(_temporaryBlocks[addr] == 0 || _temporaryBlocks[addr] < block.timestamp, 
                "ReplayProtection: Address is temporarily blocked");
        _;
    }
    
    modifier hashNotUsed(bytes32 hash) {
        require(!_usedHashes[hash], "ReplayProtection: Hash already used");
        _;
    }
    
    /**
     * @dev Использует nonce для пользователя
     */
    function useNonce(address user, uint256 nonce) 
        external 
        onlyOwner 
        validNonce(user, nonce)
        whenNotPaused 
    {
        _nonces[user] = nonce;
        emit NonceUsed(user, nonce);
    }
    
    /**
     * @dev Помечает хеш как использованный
     */
    function useHash(bytes32 hash) 
        external 
        onlyOwner 
        hashNotUsed(hash)
        whenNotPaused 
    {
        _usedHashes[hash] = true;
        emit HashUsed(hash);
    }
    
    /**
     * @dev Блокирует адрес
     */
    function blockAddress(address addr) external onlyOwner {
        _blockedAddresses[addr] = true;
        emit AddressBlocked(addr);
    }
    
    /**
     * @dev Разблокирует адрес
     */
    function unblockAddress(address addr) external onlyOwner {
        _blockedAddresses[addr] = false;
        emit AddressUnblocked(addr);
    }
    
    /**
     * @dev Устанавливает временную блокировку
     */
    function setTemporaryBlock(address addr, uint256 blockUntil) external onlyOwner {
        require(blockUntil > block.timestamp, "ReplayProtection: Invalid block time");
        _temporaryBlocks[addr] = blockUntil;
        emit TemporaryBlockSet(addr, blockUntil);
    }
    
    /**
     * @dev Снимает временную блокировку
     */
    function removeTemporaryBlock(address addr) external onlyOwner {
        _temporaryBlocks[addr] = 0;
    }
    
    /**
     * @dev Получает текущий nonce пользователя
     */
    function getNonce(address user) external view returns (uint256) {
        return _nonces[user];
    }
    
    /**
     * @dev Получает следующий nonce для пользователя
     */
    function getNextNonce(address user) external view returns (uint256) {
        return _nonces[user] + 1;
    }
    
    /**
     * @dev Проверяет, использован ли хеш
     */
    function isHashUsed(bytes32 hash) external view returns (bool) {
        return _usedHashes[hash];
    }
    
    /**
     * @dev Проверяет, заблокирован ли адрес
     */
    function isAddressBlocked(address addr) external view returns (bool) {
        return _blockedAddresses[addr] || 
               (_temporaryBlocks[addr] > 0 && _temporaryBlocks[addr] >= block.timestamp);
    }
    
    /**
     * @dev Проверяет, временно заблокирован ли адрес
     */
    function isTemporarilyBlocked(address addr) external view returns (bool) {
        return _temporaryBlocks[addr] > 0 && _temporaryBlocks[addr] >= block.timestamp;
    }
    
    /**
     * @dev Получает время окончания временной блокировки
     */
    function getTemporaryBlockUntil(address addr) external view returns (uint256) {
        return _temporaryBlocks[addr];
    }
    
    /**
     * @dev Проверяет валидность nonce
     */
    function isValidNonce(address user, uint256 nonce) external view returns (bool) {
        return nonce > _nonces[user];
    }
    
    /**
     * @dev Проверяет, может ли адрес совершать операции
     */
    function canOperate(address addr) external view returns (bool) {
        return !_blockedAddresses[addr] && 
               (_temporaryBlocks[addr] == 0 || _temporaryBlocks[addr] < block.timestamp);
    }
}
