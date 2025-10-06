const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("MerchantRegistry", function () {
  let registry;
  let owner;
  let merchant1;
  let merchant2;
  let verifier;
  let admin;
  let user;

  beforeEach(async function () {
    [owner, merchant1, merchant2, verifier, admin, user] = await ethers.getSigners();
    
    const MerchantRegistry = await ethers.getContractFactory("MerchantRegistry");
    registry = await MerchantRegistry.deploy();
    await registry.deployed();
  });

  describe("Deployment", function () {
    it("Should set the correct owner", async function () {
      expect(await registry.owner()).to.equal(owner.address);
    });

    it("Should set owner as admin", async function () {
      expect(await registry.admins(owner.address)).to.be.true;
    });
  });

  describe("Merchant Registration", function () {
    it("Should allow registration of new merchant", async function () {
      const name = "Test Merchant";
      const description = "Test Description";
      const website = "https://test.com";
      const feeRecipient = user.address;
      
      await expect(
        registry.connect(merchant1).registerMerchant(
          name,
          description,
          website,
          feeRecipient
        )
      ).to.emit(registry, "MerchantRegistered")
        .withArgs(merchant1.address, name, description, feeRecipient);
      
      expect(await registry.isMerchant(merchant1.address)).to.be.true;
      expect(await registry.isRegisteredMerchant(merchant1.address)).to.be.true;
      expect(await registry.isActiveMerchant(merchant1.address)).to.be.true;
    });

    it("Should not allow duplicate merchant registration", async function () {
      const name = "Test Merchant";
      const description = "Test Description";
      const website = "https://test.com";
      const feeRecipient = user.address;
      
      await registry.connect(merchant1).registerMerchant(
        name,
        description,
        website,
        feeRecipient
      );
      
      await expect(
        registry.connect(merchant1).registerMerchant(
          name + "2",
          description,
          website,
          feeRecipient
        )
      ).to.be.revertedWith("MerchantRegistry: Already registered");
    });

    it("Should not allow empty merchant name", async function () {
      await expect(
        registry.connect(merchant1).registerMerchant(
          "",
          "Test Description",
          "https://test.com",
          user.address
        )
      ).to.be.revertedWith("MerchantRegistry: Name cannot be empty");
    });

    it("Should not allow zero address as fee recipient", async function () {
      await expect(
        registry.connect(merchant1).registerMerchant(
          "Test Merchant",
          "Test Description",
          "https://test.com",
          ethers.constants.AddressZero
        )
      ).to.be.revertedWith("MerchantRegistry: Invalid fee recipient");
    });

    it("Should not allow duplicate merchant names", async function () {
      const name = "Test Merchant";
      const description = "Test Description";
      const website = "https://test.com";
      const feeRecipient = user.address;
      
      await registry.connect(merchant1).registerMerchant(
        name,
        description,
        website,
        feeRecipient
      );
      
      await expect(
        registry.connect(merchant2).registerMerchant(
          name,
          description,
          website,
          feeRecipient
        )
      ).to.be.revertedWith("MerchantRegistry: Name already taken");
    });
  });

  describe("Merchant Info Updates", function () {
    beforeEach(async function () {
      await registry.connect(merchant1).registerMerchant(
        "Test Merchant",
        "Test Description",
        "https://test.com",
        user.address
      );
    });

    it("Should allow merchant to update their info", async function () {
      const newDescription = "New Description";
      const newWebsite = "https://newtest.com";
      const newFeeRecipient = admin.address;
      
      await expect(
        registry.connect(merchant1).updateMerchantInfo(
          newDescription,
          newWebsite,
          newFeeRecipient
        )
      ).to.emit(registry, "MerchantUpdated")
        .withArgs(merchant1.address, "info");
      
      const info = await registry.getMerchantInfo(merchant1.address);
      expect(info.description).to.equal(newDescription);
      expect(info.website).to.equal(newWebsite);
      expect(info.feeRecipient).to.equal(newFeeRecipient);
    });

    it("Should not allow non-merchant to update info", async function () {
      await expect(
        registry.connect(user).updateMerchantInfo(
          "New Description",
          "https://newtest.com",
          admin.address
        )
      ).to.be.revertedWith("MerchantRegistry: Not a registered merchant");
    });
  });

  describe("Merchant Verification", function () {
    beforeEach(async function () {
      await registry.connect(merchant1).registerMerchant(
        "Test Merchant",
        "Test Description",
        "https://test.com",
        user.address
      );
    });

    it("Should allow verifier to verify merchant", async function () {
      await registry.addVerifier(verifier.address);
      
      await expect(
        registry.connect(verifier).verifyMerchant(merchant1.address, true)
      ).to.emit(registry, "MerchantVerified")
        .withArgs(merchant1.address, true);
      
      expect(await registry.isVerifiedMerchant(merchant1.address)).to.be.true;
    });

    it("Should not allow non-verifier to verify merchant", async function () {
      await expect(
        registry.connect(user).verifyMerchant(merchant1.address, true)
      ).to.be.revertedWith("MerchantRegistry: Not a verifier");
    });

    it("Should allow admin to verify merchant", async function () {
      await registry.addAdmin(admin.address);
      
      await expect(
        registry.connect(admin).verifyMerchant(merchant1.address, true)
      ).to.emit(registry, "MerchantVerified")
        .withArgs(merchant1.address, true);
    });
  });

  describe("Merchant Activation", function () {
    beforeEach(async function () {
      await registry.connect(merchant1).registerMerchant(
        "Test Merchant",
        "Test Description",
        "https://test.com",
        user.address
      );
    });

    it("Should allow admin to deactivate merchant", async function () {
      await expect(
        registry.setMerchantActive(merchant1.address, false)
      ).to.emit(registry, "MerchantActivated")
        .withArgs(merchant1.address, false);
      
      expect(await registry.isActiveMerchant(merchant1.address)).to.be.false;
    });

    it("Should not allow non-admin to deactivate merchant", async function () {
      await expect(
        registry.connect(user).setMerchantActive(merchant1.address, false)
      ).to.be.revertedWith("MerchantRegistry: Not an admin");
    });
  });

  describe("Verifier Management", function () {
    it("Should allow admin to add verifier", async function () {
      await expect(
        registry.addVerifier(verifier.address)
      ).to.emit(registry, "VerifierAdded")
        .withArgs(verifier.address);
      
      expect(await registry.verifiers(verifier.address)).to.be.true;
    });

    it("Should allow admin to remove verifier", async function () {
      await registry.addVerifier(verifier.address);
      
      await expect(
        registry.removeVerifier(verifier.address)
      ).to.emit(registry, "VerifierRemoved")
        .withArgs(verifier.address);
      
      expect(await registry.verifiers(verifier.address)).to.be.false;
    });

    it("Should not allow non-admin to add verifier", async function () {
      await expect(
        registry.connect(user).addVerifier(verifier.address)
      ).to.be.revertedWith("MerchantRegistry: Not an admin");
    });
  });

  describe("Admin Management", function () {
    it("Should allow owner to add admin", async function () {
      await expect(
        registry.addAdmin(admin.address)
      ).to.emit(registry, "AdminAdded")
        .withArgs(admin.address);
      
      expect(await registry.admins(admin.address)).to.be.true;
    });

    it("Should allow admin to add another admin", async function () {
      await registry.addAdmin(admin.address);
      
      await expect(
        registry.connect(admin).addAdmin(user.address)
      ).to.emit(registry, "AdminAdded")
        .withArgs(user.address);
    });

    it("Should not allow removing owner as admin", async function () {
      await expect(
        registry.removeAdmin(owner.address)
      ).to.be.revertedWith("MerchantRegistry: Cannot remove owner");
    });
  });

  describe("View Functions", function () {
    beforeEach(async function () {
      await registry.connect(merchant1).registerMerchant(
        "Merchant 1",
        "Description 1",
        "https://merchant1.com",
        user.address
      );
      
      await registry.connect(merchant2).registerMerchant(
        "Merchant 2",
        "Description 2",
        "https://merchant2.com",
        user.address
      );
      
      await registry.addVerifier(verifier.address);
      await registry.connect(verifier).verifyMerchant(merchant1.address, true);
      await registry.setMerchantActive(merchant2.address, false);
    });

    it("Should return all merchants", async function () {
      const allMerchants = await registry.getAllMerchants();
      expect(allMerchants).to.include(merchant1.address);
      expect(allMerchants).to.include(merchant2.address);
      expect(allMerchants.length).to.equal(2);
    });

    it("Should return verified merchants", async function () {
      const verifiedMerchants = await registry.getVerifiedMerchants();
      expect(verifiedMerchants).to.include(merchant1.address);
      expect(verifiedMerchants).to.not.include(merchant2.address);
      expect(verifiedMerchants.length).to.equal(1);
    });

    it("Should return active merchants", async function () {
      const activeMerchants = await registry.getActiveMerchants();
      expect(activeMerchants).to.include(merchant1.address);
      expect(activeMerchants).to.not.include(merchant2.address);
      expect(activeMerchants.length).to.equal(1);
    });

    it("Should return merchant info", async function () {
      const info = await registry.getMerchantInfo(merchant1.address);
      expect(info.name).to.equal("Merchant 1");
      expect(info.description).to.equal("Description 1");
      expect(info.website).to.equal("https://merchant1.com");
      expect(info.verified).to.be.true;
      expect(info.active).to.be.true;
      expect(info.feeRecipient).to.equal(user.address);
    });
  });
});
