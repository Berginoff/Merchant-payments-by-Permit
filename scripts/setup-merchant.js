const { ethers } = require("hardhat");
const fs = require('fs');
const path = require('path');

async function main() {
  console.log("Setting up merchant...");
  
  const [deployer, merchant, verifier] = await ethers.getSigners();
  const network = await deployer.provider.getNetwork();
  
  // Загружаем информацию о развертывании
  const deploymentDir = path.join(__dirname, '..', 'deployments');
  const deploymentFile = path.join(deploymentDir, `${network.name}.json`);
  
  if (!fs.existsSync(deploymentFile)) {
    console.error("Deployment file not found:", deploymentFile);
    console.log("Please run deployment first: npx hardhat run scripts/deploy.js --network <network>");
    process.exit(1);
  }
  
  const deploymentInfo = JSON.parse(fs.readFileSync(deploymentFile, 'utf8'));
  
  try {
    // Подключаемся к контрактам
    const registry = await ethers.getContractAt(
      "MerchantRegistry", 
      deploymentInfo.contracts.MerchantRegistry.address
    );
    
    const payment = await ethers.getContractAt(
      "MerchantPayment", 
      deploymentInfo.contracts.MerchantPayment.address
    );
    
    const token = await ethers.getContractAt(
      "ERC20Permit", 
      deploymentInfo.contracts.ERC20Permit.address
    );

    console.log("\n=== MERCHANT SETUP ===");
    console.log("Merchant address:", merchant.address);
    console.log("Verifier address:", verifier.address);

    // 1. Регистрируем мерчанта
    console.log("\n1. Registering merchant...");
    const merchantName = "Test Merchant";
    const merchantDescription = "A test merchant for demonstration";
    const merchantWebsite = "https://test-merchant.com";
    const feeRecipient = merchant.address; // Мерчант получает платежи на свой адрес

    const tx1 = await registry.connect(merchant).registerMerchant(
      merchantName,
      merchantDescription,
      merchantWebsite,
      feeRecipient
    );
    await tx1.wait();
    console.log("✓ Merchant registered");

    // 2. Добавляем верификатора
    console.log("\n2. Adding verifier...");
    const tx2 = await registry.addVerifier(verifier.address);
    await tx2.wait();
    console.log("✓ Verifier added");

    // 3. Верифицируем мерчанта
    console.log("\n3. Verifying merchant...");
    const tx3 = await registry.connect(verifier).verifyMerchant(merchant.address, true);
    await tx3.wait();
    console.log("✓ Merchant verified");

    // 4. Устанавливаем специальную комиссию для мерчанта (опционально)
    console.log("\n4. Setting merchant fee...");
    const customFee = 15; // 0.15% вместо стандартных 0.25%
    const tx4 = await payment.setMerchantFee(merchant.address, customFee);
    await tx4.wait();
    console.log(`✓ Merchant fee set to ${customFee / 100}%`);

    // 5. Передаем токены мерчанту для тестирования
    console.log("\n5. Transferring tokens to merchant...");
    const tokenAmount = ethers.utils.parseEther("1000"); // 1000 токенов
    const tx5 = await token.transfer(merchant.address, tokenAmount);
    await tx5.wait();
    console.log(`✓ Transferred ${ethers.utils.formatEther(tokenAmount)} tokens to merchant`);

    // 6. Проверяем статус мерчанта
    console.log("\n6. Checking merchant status...");
    const merchantInfo = await registry.getMerchantInfo(merchant.address);
    console.log("Merchant Info:");
    console.log("- Name:", merchantInfo.name);
    console.log("- Description:", merchantInfo.description);
    console.log("- Website:", merchantInfo.website);
    console.log("- Verified:", merchantInfo.verified);
    console.log("- Active:", merchantInfo.active);
    console.log("- Fee Recipient:", merchantInfo.feeRecipient);

    const isRegistered = await registry.isRegisteredMerchant(merchant.address);
    const isVerified = await registry.isVerifiedMerchant(merchant.address);
    const isActive = await registry.isActiveMerchant(merchant.address);
    
    console.log("\nStatus Checks:");
    console.log("- Is Registered:", isRegistered);
    console.log("- Is Verified:", isVerified);
    console.log("- Is Active:", isActive);

    console.log("\n=== MERCHANT SETUP COMPLETED ===");
    console.log("Merchant is now ready to accept payments!");
    
    console.log("\n=== NEXT STEPS ===");
    console.log("1. Merchant can now accept payments through MerchantPayment contract");
    console.log("2. Customers need to approve tokens to MerchantPayment contract");
    console.log("3. Customers can create signed payment requests");
    console.log("4. Use the test-payment.js script to test payment flow");

  } catch (error) {
    console.error("Merchant setup failed:", error);
    
    if (error.message.includes("Already registered")) {
      console.log("Merchant is already registered, continuing with verification...");
    } else {
      process.exit(1);
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
