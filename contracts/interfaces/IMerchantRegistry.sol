// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title IMerchantRegistry
 * @dev Интерфейс для реестра мерчантов
 */
interface IMerchantRegistry {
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
    
    function registerMerchant(
        string memory name,
        string memory description,
        string memory website,
        address feeRecipient
    ) external;
    
    function updateMerchantInfo(
        string memory description,
        string memory website,
        address feeRecipient
    ) external;
    
    function verifyMerchant(address merchant, bool verified) external;
    function setMerchantActive(address merchant, bool active) external;
    function addVerifier(address verifier) external;
    function removeVerifier(address verifier) external;
    function addAdmin(address admin) external;
    function removeAdmin(address admin) external;
    
    function getMerchantInfo(address merchant) external view returns (MerchantInfo memory);
    function getAllMerchants() external view returns (address[] memory);
    function getVerifiedMerchants() external view returns (address[] memory);
    function getActiveMerchants() external view returns (address[] memory);
    function isRegisteredMerchant(address merchant) external view returns (bool);
    function isVerifiedMerchant(address merchant) external view returns (bool);
    function isActiveMerchant(address merchant) external view returns (bool);
}
