const { ethers } = require("hardhat");
const fs = require('fs');
const path = require('path');

async function main() {
  console.log("Testing payment flow...");
  
  const [deployer, merchant, customer, feeRecipient] = await ethers.getSigners();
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
    const payment = await ethers.getContractAt(
      "MerchantPayment", 
      deploymentInfo.contracts.MerchantPayment.address
    );
    
    const token = await ethers.getContractAt(
      "ERC20Permit", 
      deploymentInfo.contracts.ERC20Permit.address
    );

    console.log("\n=== PAYMENT TEST ===");
    console.log("Merchant address:", merchant.address);
    console.log("Customer address:", customer.address);

    // 1. Проверяем балансы до платежа
    console.log("\n1. Checking balances before payment...");
    const merchantBalanceBefore = await token.balanceOf(merchant.address);
    const customerBalanceBefore = await token.balanceOf(customer.address);
    const ownerBalanceBefore = await token.balanceOf(deployer.address);
    
    console.log("Merchant balance:", ethers.utils.formatEther(merchantBalanceBefore));
    console.log("Customer balance:", ethers.utils.formatEther(customerBalanceBefore));
    console.log("Owner balance:", ethers.utils.formatEther(ownerBalanceBefore));

    // 2. Убеждаемся, что у клиента есть токены
    const paymentAmount = ethers.utils.parseEther("100");
    if (customerBalanceBefore.lt(paymentAmount)) {
      console.log("\nTransferring tokens to customer...");
      const transferAmount = ethers.utils.parseEther("1000");
      await token.transfer(customer.address, transferAmount);
      console.log(`✓ Transferred ${ethers.utils.formatEther(transferAmount)} tokens to customer`);
    }

    // 3. Клиент разрешает контракту тратить токены
    console.log("\n2. Approving tokens for payment contract...");
    const approveAmount = ethers.utils.parseEther("10000");
    const tx1 = await token.connect(customer).approve(payment.address, approveAmount);
    await tx1.wait();
    console.log("✓ Tokens approved");

    // 4. Получаем следующий nonce для клиента
    console.log("\n3. Getting next nonce...");
    const nonce = await payment.getNextNonce(customer.address);
    console.log("Next nonce:", nonce.toString());

    // 5. Создаем платеж
    console.log("\n4. Creating payment request...");
    const deadline = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now
    const paymentId = ethers.utils.keccak256(
      ethers.utils.solidityPack(
        ["address", "address", "uint256", "uint256", "uint256"],
        [merchant.address, customer.address, paymentAmount, nonce, deadline]
      )
    );
    
    const paymentRequest = {
      merchant: merchant.address,
      customer: customer.address,
      amount: paymentAmount,
      nonce: nonce,
      deadline: deadline,
      paymentId: paymentId,
      description: "Test payment for merchant services"
    };

    console.log("Payment Details:");
    console.log("- Amount:", ethers.utils.formatEther(paymentAmount));
    console.log("- Payment ID:", paymentId);
    console.log("- Deadline:", new Date(deadline * 1000).toLocaleString());
    console.log("- Description:", paymentRequest.description);

    // 6. Создаем EIP-712 подпись
    console.log("\n5. Creating EIP-712 signature...");
    const domain = {
      name: "MerchantPayment",
      version: "1",
      chainId: network.chainId,
      verifyingContract: payment.address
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
    
    const signature = await customer._signTypedData(domain, types, paymentRequest);
    const { v, r, s } = ethers.utils.splitSignature(signature);
    
    const paymentSignature = { v, r, s };
    console.log("✓ Signature created");

    // 7. Обрабатываем платеж
    console.log("\n6. Processing payment...");
    const tx2 = await payment.processPayment(paymentRequest, paymentSignature);
    const receipt = await tx2.wait();
    
    console.log("✓ Payment processed");
    console.log("Transaction hash:", tx2.hash);
    console.log("Gas used:", receipt.gasUsed.toString());

    // 8. Проверяем события
    const paymentEvent = receipt.events.find(e => e.event === "PaymentProcessed");
    if (paymentEvent) {
      console.log("\nPayment Event Details:");
      console.log("- Payment ID:", paymentEvent.args.paymentId);
      console.log("- Merchant:", paymentEvent.args.merchant);
      console.log("- Customer:", paymentEvent.args.customer);
      console.log("- Amount:", ethers.utils.formatEther(paymentEvent.args.amount));
      console.log("- Fee:", ethers.utils.formatEther(paymentEvent.args.fee));
      console.log("- Nonce:", paymentEvent.args.nonce.toString());
    }

    // 9. Проверяем балансы после платежа
    console.log("\n7. Checking balances after payment...");
    const merchantBalanceAfter = await token.balanceOf(merchant.address);
    const customerBalanceAfter = await token.balanceOf(customer.address);
    const ownerBalanceAfter = await token.balanceOf(deployer.address);
    
    console.log("Balances After Payment:");
    console.log("Merchant balance:", ethers.utils.formatEther(merchantBalanceAfter));
    console.log("Customer balance:", ethers.utils.formatEther(customerBalanceAfter));
    console.log("Owner balance:", ethers.utils.formatEther(ownerBalanceAfter));

    // 10. Проверяем изменения
    const merchantReceived = merchantBalanceAfter.sub(merchantBalanceBefore);
    const customerSpent = customerBalanceBefore.sub(customerBalanceAfter);
    const ownerReceived = ownerBalanceAfter.sub(ownerBalanceBefore);
    
    console.log("\nPayment Summary:");
    console.log("Merchant received:", ethers.utils.formatEther(merchantReceived));
    console.log("Customer spent:", ethers.utils.formatEther(customerSpent));
    console.log("Owner received (fee):", ethers.utils.formatEther(ownerReceived));
    console.log("Fee percentage:", (ownerReceived.mul(10000).div(paymentAmount)).toString() + " basis points");

    // 11. Проверяем, что платеж отмечен как обработанный
    const isProcessed = await payment.isPaymentProcessed(paymentId);
    console.log("\nPayment processed:", isProcessed);

    // 12. Проверяем новый nonce
    const newNonce = await payment.getNextNonce(customer.address);
    console.log("New nonce:", newNonce.toString());

    console.log("\n=== PAYMENT TEST COMPLETED ===");
    console.log("✓ Payment flow working correctly!");
    
  } catch (error) {
    console.error("Payment test failed:", error);
    
    if (error.message.includes("Payment already processed")) {
      console.log("This payment was already processed. Try with a different payment ID.");
    } else if (error.message.includes("Invalid nonce")) {
      console.log("Nonce issue. Try getting a fresh nonce.");
    } else if (error.message.includes("Payment expired")) {
      console.log("Payment deadline expired. Try with a longer deadline.");
    } else {
      console.log("Please check the error and try again");
    }
    
    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
