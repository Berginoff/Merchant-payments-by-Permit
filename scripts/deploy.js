const { ethers } = require("hardhat");

async function main() {
  console.log("Starting deployment...");
  
  // Получаем аккаунт развертывания
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);
  console.log("Account balance:", (await deployer.getBalance()).toString());

  // Параметры для токена
  const tokenName = "Merchant Payment Token";
  const tokenSymbol = "MPT";
  const tokenDecimals = 18;
  const initialSupply = ethers.utils.parseEther("10000000"); // 10M tokens

  try {
    // 1. Развертываем ERC20Permit токен
    console.log("\n1. Deploying ERC20Permit token...");
    const ERC20Permit = await ethers.getContractFactory("ERC20Permit");
    const token = await ERC20Permit.deploy(
      tokenName,
      tokenSymbol,
      tokenDecimals,
      initialSupply
    );
    await token.deployed();
    console.log("ERC20Permit deployed to:", token.address);

    // 2. Развертываем MerchantRegistry
    console.log("\n2. Deploying MerchantRegistry...");
    const MerchantRegistry = await ethers.getContractFactory("MerchantRegistry");
    const registry = await MerchantRegistry.deploy();
    await registry.deployed();
    console.log("MerchantRegistry deployed to:", registry.address);

    // 3. Развертываем ReplayProtection
    console.log("\n3. Deploying ReplayProtection...");
    const ReplayProtection = await ethers.getContractFactory("ReplayProtection");
    const replayProtection = await ReplayProtection.deploy();
    await replayProtection.deployed();
    console.log("ReplayProtection deployed to:", replayProtection.address);

    // 4. Развертываем MerchantPayment
    console.log("\n4. Deploying MerchantPayment...");
    const MerchantPayment = await ethers.getContractFactory("MerchantPayment");
    const payment = await MerchantPayment.deploy(token.address);
    await payment.deployed();
    console.log("MerchantPayment deployed to:", payment.address);

    // 5. Настройка контрактов
    console.log("\n5. Configuring contracts...");
    
    // Устанавливаем комиссию по умолчанию
    await payment.setDefaultFee(25); // 0.25%
    console.log("Set default fee to 0.25%");

    // Сохраняем адреса контрактов
    const deploymentInfo = {
      network: await deployer.provider.getNetwork(),
      deployer: deployer.address,
      contracts: {
        ERC20Permit: {
          address: token.address,
          name: tokenName,
          symbol: tokenSymbol,
          decimals: tokenDecimals,
          initialSupply: initialSupply.toString()
        },
        MerchantRegistry: {
          address: registry.address
        },
        ReplayProtection: {
          address: replayProtection.address
        },
        MerchantPayment: {
          address: payment.address,
          defaultFee: "0.25%"
        }
      },
      deploymentTime: new Date().toISOString()
    };

    // Сохраняем информацию о развертывании
    const fs = require('fs');
    const path = require('path');
    
    const deploymentDir = path.join(__dirname, '..', 'deployments');
    if (!fs.existsSync(deploymentDir)) {
      fs.mkdirSync(deploymentDir, { recursive: true });
    }

    const networkName = deploymentInfo.network.name;
    const deploymentFile = path.join(deploymentDir, `${networkName}.json`);
    fs.writeFileSync(deploymentFile, JSON.stringify(deploymentInfo, null, 2));
    
    console.log("\n6. Deployment completed successfully!");
    console.log("Deployment info saved to:", deploymentFile);
    
    console.log("\n=== DEPLOYMENT SUMMARY ===");
    console.log("Network:", networkName);
    console.log("Chain ID:", deploymentInfo.network.chainId);
    console.log("Deployer:", deployer.address);
    console.log("\nContract Addresses:");
    console.log("- ERC20Permit:", token.address);
    console.log("- MerchantRegistry:", registry.address);
    console.log("- ReplayProtection:", replayProtection.address);
    console.log("- MerchantPayment:", payment.address);
    
    console.log("\n=== NEXT STEPS ===");
    console.log("1. Verify contracts on block explorer");
    console.log("2. Register merchants in MerchantRegistry");
    console.log("3. Distribute tokens to users");
    console.log("4. Test payment flows");

  } catch (error) {
    console.error("Deployment failed:", error);
    process.exit(1);
  }
}

// Обработка ошибок
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
