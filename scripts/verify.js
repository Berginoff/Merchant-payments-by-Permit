const { ethers } = require("hardhat");
const fs = require('fs');
const path = require('path');

async function main() {
  console.log("Starting contract verification...");
  
  const [deployer] = await ethers.getSigners();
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
    // Верифицируем ERC20Permit
    console.log("\n1. Verifying ERC20Permit...");
    await hre.run("verify:verify", {
      address: deploymentInfo.contracts.ERC20Permit.address,
      constructorArguments: [
        deploymentInfo.contracts.ERC20Permit.name,
        deploymentInfo.contracts.ERC20Permit.symbol,
        deploymentInfo.contracts.ERC20Permit.decimals,
        deploymentInfo.contracts.ERC20Permit.initialSupply
      ]
    });
    console.log("✓ ERC20Permit verified");

    // Верифицируем MerchantRegistry
    console.log("\n2. Verifying MerchantRegistry...");
    await hre.run("verify:verify", {
      address: deploymentInfo.contracts.MerchantRegistry.address,
      constructorArguments: []
    });
    console.log("✓ MerchantRegistry verified");

    // Верифицируем ReplayProtection
    console.log("\n3. Verifying ReplayProtection...");
    await hre.run("verify:verify", {
      address: deploymentInfo.contracts.ReplayProtection.address,
      constructorArguments: []
    });
    console.log("✓ ReplayProtection verified");

    // Верифицируем MerchantPayment
    console.log("\n4. Verifying MerchantPayment...");
    await hre.run("verify:verify", {
      address: deploymentInfo.contracts.MerchantPayment.address,
      constructorArguments: [deploymentInfo.contracts.ERC20Permit.address]
    });
    console.log("✓ MerchantPayment verified");

    console.log("\n=== VERIFICATION COMPLETED ===");
    console.log("All contracts have been successfully verified on", network.name);
    
  } catch (error) {
    console.error("Verification failed:", error.message);
    
    if (error.message.includes("Already Verified")) {
      console.log("Contract is already verified, skipping...");
    } else {
      console.log("Please check the error and try again");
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
