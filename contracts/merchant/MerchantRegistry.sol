// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";

/**
 * @title MerchantRegistry
 * @dev Реестр мерчантов с системой верификации и управления
 */
contract MerchantRegistry is Ownable, Pausable {
    using EnumerableSet for EnumerableSet.AddressSet;
    
    struct MerchantInfo {
        string name;
        string description;
        string website;
        bool verified;
        bool active;
        uint256 registrationTime;
        uint256 lastUpdateTime;
        address feeRecipient;
    }
    
    // Маппинги для хранения информации о мерчантах
    mapping(address => MerchantInfo) public merchants;
    mapping(string => address) public merchantByName;
    mapping(address => bool) public isMerchant;
    
    // Сеты для управления мерчантами
    EnumerableSet.AddressSet private allMerchants;
    EnumerableSet.AddressSet private verifiedMerchants;
    EnumerableSet.AddressSet private activeMerchants;
    
    // Роли и разрешения
    mapping(address => bool) public verifiers;
    mapping(address => bool) public admins;
    
    // События
    event MerchantRegistered(
        address indexed merchant,
        string name,
        string description,
        address indexed feeRecipient
    );
    
    event MerchantVerified(address indexed merchant, bool verified);
    event MerchantActivated(address indexed merchant, bool active);
    event MerchantUpdated(address indexed merchant, string field);
    event VerifierAdded(address indexed verifier);
    event VerifierRemoved(address indexed verifier);
    event AdminAdded(address indexed admin);
    event AdminRemoved(address indexed admin);
    
    modifier onlyMerchant() {
        require(isMerchant[msg.sender], "MerchantRegistry: Not a registered merchant");
        _;
    }
    
    modifier onlyVerifier() {
        require(verifiers[msg.sender] || admins[msg.sender], "MerchantRegistry: Not a verifier");
        _;
    }
    
    modifier onlyAdmin() {
        require(admins[msg.sender] || msg.sender == owner(), "MerchantRegistry: Not an admin");
        _;
    }
    
    constructor() {
        admins[msg.sender] = true;
    }
    
    /**
     * @dev Регистрирует нового мерчанта
     */
    function registerMerchant(
        string memory name,
        string memory description,
        string memory website,
        address feeRecipient
    ) external whenNotPaused {
        require(!isMerchant[msg.sender], "MerchantRegistry: Already registered");
        require(merchantByName[name] == address(0), "MerchantRegistry: Name already taken");
        require(bytes(name).length > 0, "MerchantRegistry: Name cannot be empty");
        require(feeRecipient != address(0), "MerchantRegistry: Invalid fee recipient");
        
        MerchantInfo memory newMerchant = MerchantInfo({
            name: name,
            description: description,
            website: website,
            verified: false,
            active: true,
            registrationTime: block.timestamp,
            lastUpdateTime: block.timestamp,
            feeRecipient: feeRecipient
        });
        
        merchants[msg.sender] = newMerchant;
        merchantByName[name] = msg.sender;
        isMerchant[msg.sender] = true;
        
        allMerchants.add(msg.sender);
        activeMerchants.add(msg.sender);
        
        emit MerchantRegistered(msg.sender, name, description, feeRecipient);
    }
    
    /**
     * @dev Обновляет информацию мерчанта
     */
    function updateMerchantInfo(
        string memory description,
        string memory website,
        address feeRecipient
    ) external onlyMerchant whenNotPaused {
        require(feeRecipient != address(0), "MerchantRegistry: Invalid fee recipient");
        
        MerchantInfo storage merchant = merchants[msg.sender];
        merchant.description = description;
        merchant.website = website;
        merchant.feeRecipient = feeRecipient;
        merchant.lastUpdateTime = block.timestamp;
        
        emit MerchantUpdated(msg.sender, "info");
    }
    
    /**
     * @dev Верифицирует мерчанта
     */
    function verifyMerchant(address merchant, bool verified) external onlyVerifier {
        require(isMerchant[merchant], "MerchantRegistry: Merchant not registered");
        
        merchants[merchant].verified = verified;
        merchants[merchant].lastUpdateTime = block.timestamp;
        
        if (verified) {
            verifiedMerchants.add(merchant);
        } else {
            verifiedMerchants.remove(merchant);
        }
        
        emit MerchantVerified(merchant, verified);
    }
    
    /**
     * @dev Активирует/деактивирует мерчанта
     */
    function setMerchantActive(address merchant, bool active) external onlyAdmin {
        require(isMerchant[merchant], "MerchantRegistry: Merchant not registered");
        
        merchants[merchant].active = active;
        merchants[merchant].lastUpdateTime = block.timestamp;
        
        if (active) {
            activeMerchants.add(merchant);
        } else {
            activeMerchants.remove(merchant);
        }
        
        emit MerchantActivated(merchant, active);
    }
    
    /**
     * @dev Добавляет верификатора
     */
    function addVerifier(address verifier) external onlyAdmin {
        require(!verifiers[verifier], "MerchantRegistry: Already a verifier");
        verifiers[verifier] = true;
        emit VerifierAdded(verifier);
    }
    
    /**
     * @dev Удаляет верификатора
     */
    function removeVerifier(address verifier) external onlyAdmin {
        require(verifiers[verifier], "MerchantRegistry: Not a verifier");
        verifiers[verifier] = false;
        emit VerifierRemoved(verifier);
    }
    
    /**
     * @dev Добавляет админа
     */
    function addAdmin(address admin) external onlyAdmin {
        require(!admins[admin], "MerchantRegistry: Already an admin");
        admins[admin] = true;
        emit AdminAdded(admin);
    }
    
    /**
     * @dev Удаляет админа
     */
    function removeAdmin(address admin) external onlyAdmin {
        require(admin != owner(), "MerchantRegistry: Cannot remove owner");
        require(admins[admin], "MerchantRegistry: Not an admin");
        admins[admin] = false;
        emit AdminRemoved(admin);
    }
    
    /**
     * @dev Получает информацию о мерчанте
     */
    function getMerchantInfo(address merchant) external view returns (MerchantInfo memory) {
        require(isMerchant[merchant], "MerchantRegistry: Merchant not registered");
        return merchants[merchant];
    }
    
    /**
     * @dev Получает список всех мерчантов
     */
    function getAllMerchants() external view returns (address[] memory) {
        return allMerchants.values();
    }
    
    /**
     * @dev Получает список верифицированных мерчантов
     */
    function getVerifiedMerchants() external view returns (address[] memory) {
        return verifiedMerchants.values();
    }
    
    /**
     * @dev Получает список активных мерчантов
     */
    function getActiveMerchants() external view returns (address[] memory) {
        return activeMerchants.values();
    }
    
    /**
     * @dev Проверяет, является ли адрес мерчантом
     */
    function isRegisteredMerchant(address merchant) external view returns (bool) {
        return isMerchant[merchant];
    }
    
    /**
     * @dev Проверяет, верифицирован ли мерчант
     */
    function isVerifiedMerchant(address merchant) external view returns (bool) {
        return isMerchant[merchant] && merchants[merchant].verified;
    }
    
    /**
     * @dev Проверяет, активен ли мерчант
     */
    function isActiveMerchant(address merchant) external view returns (bool) {
        return isMerchant[merchant] && merchants[merchant].active;
    }
    
    function pause() external onlyAdmin {
        _pause();
    }
    
    function unpause() external onlyAdmin {
        _unpause();
    }
}
