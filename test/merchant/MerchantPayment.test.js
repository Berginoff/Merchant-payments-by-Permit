const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("MerchantPayment", function () {
  let token;
  let paymentContract;
  let registry;
  let owner;
  let merchant;
  let customer;
  let feeRecipient;
  
  const tokenName = "Payment Token";
  const tokenSymbol = "PAY";
  const decimals = 18;
  const initialSupply = ethers.utils.parseEther("1000000");

  beforeEach(async function () {
    [owner, merchant, customer, feeRecipient] = await ethers.getSigners();
    
    // Deploy token
    const ERC20Permit = await ethers.getContractFactory("ERC20Permit");
    token = await ERC20Permit.deploy(
      tokenName,
      tokenSymbol,
      decimals,
      initialSupply
    );
    await token.deployed();
    
    // Deploy registry
    const MerchantRegistry = await ethers.getContractFactory("MerchantRegistry");
    registry = await MerchantRegistry.deploy();
    await registry.deployed();
    
    // Deploy payment contract
    const MerchantPayment = await ethers.getContractFactory("MerchantPayment");
    paymentContract = await MerchantPayment.deploy(token.address);
    await paymentContract.deployed();
    
    // Register merchant
    await registry.connect(merchant).registerMerchant(
      "Test Merchant",
      "Test Description",
      "https://test.com",
      feeRecipient.address
    );
    
    // Approve payment contract to spend customer tokens
    await token.connect(customer).approve(
      paymentContract.address,
      ethers.utils.parseEther("1000000")
    );
  });

  describe("Payment Processing", function () {
    it("Should process a valid payment", async function () {
      const amount = ethers.utils.parseEther("100");
      const deadline = Math.floor(Date.now() / 1000) + 3600;
      const nonce = await paymentContract.getNextNonce(customer.address);
      const paymentId = ethers.utils.keccak256(
        ethers.utils.solidityPack(
          ["address", "address", "uint256", "uint256"],
          [merchant.address, customer.address, amount, nonce]
        )
      );
      
      const paymentRequest = {
        merchant: merchant.address,
        customer: customer.address,
        amount: amount,
        nonce: nonce,
        deadline: deadline,
        paymentId: paymentId,
        description: "Test payment"
      };
      
      // Create EIP-712 signature
      const domain = {
        name: "MerchantPayment",
        version: "1",
        chainId: await customer.getChainId(),
        verifyingContract: paymentContract.address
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
      
      // Process payment
      const tx = await paymentContract.processPayment(paymentRequest, paymentSignature);
      const receipt = await tx.wait();
      
      // Check events
      const paymentEvent = receipt.events.find(e => e.event === "PaymentProcessed");
      expect(paymentEvent).to.not.be.undefined;
      expect(paymentEvent.args.paymentId).to.equal(paymentId);
      expect(paymentEvent.args.merchant).to.equal(merchant.address);
      expect(paymentEvent.args.customer).to.equal(customer.address);
      expect(paymentEvent.args.amount).to.equal(amount);
    });

    it("Should reject expired payment", async function () {
      const amount = ethers.utils.parseEther("100");
      const deadline = Math.floor(Date.now() / 1000) - 3600; // Expired
      const nonce = await paymentContract.getNextNonce(customer.address);
      const paymentId = ethers.utils.keccak256(
        ethers.utils.solidityPack(
          ["address", "address", "uint256", "uint256"],
          [merchant.address, customer.address, amount, nonce]
        )
      );
      
      const paymentRequest = {
        merchant: merchant.address,
        customer: customer.address,
        amount: amount,
        nonce: nonce,
        deadline: deadline,
        paymentId: paymentId,
        description: "Test payment"
      };
      
      const domain = {
        name: "MerchantPayment",
        version: "1",
        chainId: await customer.getChainId(),
        verifyingContract: paymentContract.address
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
      
      await expect(
        paymentContract.processPayment(paymentRequest, paymentSignature)
      ).to.be.revertedWith("MerchantPayment: Payment expired");
    });

    it("Should reject invalid nonce", async function () {
      const amount = ethers.utils.parseEther("100");
      const deadline = Math.floor(Date.now() / 1000) + 3600;
      const invalidNonce = 0; // Invalid nonce
      const paymentId = ethers.utils.keccak256(
        ethers.utils.solidityPack(
          ["address", "address", "uint256", "uint256"],
          [merchant.address, customer.address, amount, invalidNonce]
        )
      );
      
      const paymentRequest = {
        merchant: merchant.address,
        customer: customer.address,
        amount: amount,
        nonce: invalidNonce,
        deadline: deadline,
        paymentId: paymentId,
        description: "Test payment"
      };
      
      const domain = {
        name: "MerchantPayment",
        version: "1",
        chainId: await customer.getChainId(),
        verifyingContract: paymentContract.address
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
      
      await expect(
        paymentContract.processPayment(paymentRequest, paymentSignature)
      ).to.be.revertedWith("MerchantPayment: Invalid nonce");
    });

    it("Should reject duplicate payment", async function () {
      const amount = ethers.utils.parseEther("100");
      const deadline = Math.floor(Date.now() / 1000) + 3600;
      const nonce = await paymentContract.getNextNonce(customer.address);
      const paymentId = ethers.utils.keccak256(
        ethers.utils.solidityPack(
          ["address", "address", "uint256", "uint256"],
          [merchant.address, customer.address, amount, nonce]
        )
      );
      
      const paymentRequest = {
        merchant: merchant.address,
        customer: customer.address,
        amount: amount,
        nonce: nonce,
        deadline: deadline,
        paymentId: paymentId,
        description: "Test payment"
      };
      
      const domain = {
        name: "MerchantPayment",
        version: "1",
        chainId: await customer.getChainId(),
        verifyingContract: paymentContract.address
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
      
      // Process payment first time
      await paymentContract.processPayment(paymentRequest, paymentSignature);
      
      // Try to process same payment again
      await expect(
        paymentContract.processPayment(paymentRequest, paymentSignature)
      ).to.be.revertedWith("MerchantPayment: Payment already processed");
    });
  });

  describe("Fee Management", function () {
    it("Should calculate default fee correctly", async function () {
      const amount = ethers.utils.parseEther("100");
      const expectedFee = amount.mul(25).div(10000); // 0.25%
      
      // We can't directly test _calculateFee as it's internal, but we can test through payment
      const deadline = Math.floor(Date.now() / 1000) + 3600;
      const nonce = await paymentContract.getNextNonce(customer.address);
      const paymentId = ethers.utils.keccak256(
        ethers.utils.solidityPack(
          ["address", "address", "uint256", "uint256"],
          [merchant.address, customer.address, amount, nonce]
        )
      );
      
      const paymentRequest = {
        merchant: merchant.address,
        customer: customer.address,
        amount: amount,
        nonce: nonce,
        deadline: deadline,
        paymentId: paymentId,
        description: "Test payment"
      };
      
      const domain = {
        name: "MerchantPayment",
        version: "1",
        chainId: await customer.getChainId(),
        verifyingContract: paymentContract.address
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
      
      const initialOwnerBalance = await token.balanceOf(owner.address);
      
      await paymentContract.processPayment(paymentRequest, paymentSignature);
      
      const finalOwnerBalance = await token.balanceOf(owner.address);
      const feeReceived = finalOwnerBalance.sub(initialOwnerBalance);
      
      expect(feeReceived).to.equal(expectedFee);
    });

    it("Should allow owner to set merchant fee", async function () {
      const newFee = 50; // 0.5%
      
      await expect(paymentContract.setMerchantFee(merchant.address, newFee))
        .to.emit(paymentContract, "MerchantFeeUpdated")
        .withArgs(merchant.address, 0, newFee);
    });

    it("Should allow owner to set default fee", async function () {
      const newFee = 100; // 1%
      
      await expect(paymentContract.setDefaultFee(newFee))
        .to.emit(paymentContract, "DefaultFeeUpdated")
        .withArgs(25, newFee);
    });
  });

  describe("Access Control", function () {
    it("Should only allow owner to set fees", async function () {
      await expect(
        paymentContract.connect(merchant).setMerchantFee(merchant.address, 50)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });

    it("Should only allow owner to pause", async function () {
      await expect(
        paymentContract.connect(merchant).pause()
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });
  });
});
