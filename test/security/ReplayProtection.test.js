const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ReplayProtection", function () {
  let replayProtection;
  let owner;
  let user1;
  let user2;

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();
    
    const ReplayProtection = await ethers.getContractFactory("ReplayProtection");
    replayProtection = await ReplayProtection.deploy();
    await replayProtection.deployed();
  });

  describe("Deployment", function () {
    it("Should set the correct owner", async function () {
      expect(await replayProtection.owner()).to.equal(owner.address);
    });
  });

  describe("Nonce Management", function () {
    it("Should start with nonce 0", async function () {
      expect(await replayProtection.getNonce(user1.address)).to.equal(0);
    });

    it("Should allow owner to use nonce", async function () {
      const nonce = 1;
      
      await expect(
        replayProtection.useNonce(user1.address, nonce)
      ).to.emit(replayProtection, "NonceUsed")
        .withArgs(user1.address, nonce);
      
      expect(await replayProtection.getNonce(user1.address)).to.equal(nonce);
    });

    it("Should not allow invalid nonce", async function () {
      const nonce = 1;
      
      await replayProtection.useNonce(user1.address, nonce);
      
      await expect(
        replayProtection.useNonce(user1.address, nonce)
      ).to.be.revertedWith("ReplayProtection: Invalid nonce");
    });

    it("Should not allow non-owner to use nonce", async function () {
      await expect(
        replayProtection.connect(user1).useNonce(user1.address, 1)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });

    it("Should return correct next nonce", async function () {
      expect(await replayProtection.getNextNonce(user1.address)).to.equal(1);
      
      await replayProtection.useNonce(user1.address, 5);
      expect(await replayProtection.getNextNonce(user1.address)).to.equal(6);
    });

    it("Should validate nonce correctly", async function () {
      expect(await replayProtection.isValidNonce(user1.address, 1)).to.be.true;
      expect(await replayProtection.isValidNonce(user1.address, 0)).to.be.false;
      
      await replayProtection.useNonce(user1.address, 3);
      expect(await replayProtection.isValidNonce(user1.address, 4)).to.be.true;
      expect(await replayProtection.isValidNonce(user1.address, 3)).to.be.false;
    });
  });

  describe("Hash Management", function () {
    it("Should mark hash as used", async function () {
      const hash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("test hash"));
      
      await expect(
        replayProtection.useHash(hash)
      ).to.emit(replayProtection, "HashUsed")
        .withArgs(hash);
      
      expect(await replayProtection.isHashUsed(hash)).to.be.true;
    });

    it("Should not allow using same hash twice", async function () {
      const hash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("test hash"));
      
      await replayProtection.useHash(hash);
      
      await expect(
        replayProtection.useHash(hash)
      ).to.be.revertedWith("ReplayProtection: Hash already used");
    });

    it("Should not allow non-owner to use hash", async function () {
      const hash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("test hash"));
      
      await expect(
        replayProtection.connect(user1).useHash(hash)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });

    it("Should return false for unused hash", async function () {
      const hash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("unused hash"));
      expect(await replayProtection.isHashUsed(hash)).to.be.false;
    });
  });

  describe("Address Blocking", function () {
    it("Should block address", async function () {
      await expect(
        replayProtection.blockAddress(user1.address)
      ).to.emit(replayProtection, "AddressBlocked")
        .withArgs(user1.address);
      
      expect(await replayProtection.isAddressBlocked(user1.address)).to.be.true;
    });

    it("Should unblock address", async function () {
      await replayProtection.blockAddress(user1.address);
      
      await expect(
        replayProtection.unblockAddress(user1.address)
      ).to.emit(replayProtection, "AddressUnblocked")
        .withArgs(user1.address);
      
      expect(await replayProtection.isAddressBlocked(user1.address)).to.be.false;
    });

    it("Should not allow non-owner to block address", async function () {
      await expect(
        replayProtection.connect(user1).blockAddress(user2.address)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });
  });

  describe("Temporary Blocking", function () {
    it("Should set temporary block", async function () {
      const blockUntil = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now
      
      await expect(
        replayProtection.setTemporaryBlock(user1.address, blockUntil)
      ).to.emit(replayProtection, "TemporaryBlockSet")
        .withArgs(user1.address, blockUntil);
      
      expect(await replayProtection.isTemporarilyBlocked(user1.address)).to.be.true;
      expect(await replayProtection.getTemporaryBlockUntil(user1.address)).to.equal(blockUntil);
    });

    it("Should not allow setting block in the past", async function () {
      const blockUntil = Math.floor(Date.now() / 1000) - 3600; // 1 hour ago
      
      await expect(
        replayProtection.setTemporaryBlock(user1.address, blockUntil)
      ).to.be.revertedWith("ReplayProtection: Invalid block time");
    });

    it("Should remove temporary block", async function () {
      const blockUntil = Math.floor(Date.now() / 1000) + 3600;
      await replayProtection.setTemporaryBlock(user1.address, blockUntil);
      
      await replayProtection.removeTemporaryBlock(user1.address);
      
      expect(await replayProtection.isTemporarilyBlocked(user1.address)).to.be.false;
      expect(await replayProtection.getTemporaryBlockUntil(user1.address)).to.equal(0);
    });

    it("Should not be temporarily blocked after time expires", async function () {
      const blockUntil = Math.floor(Date.now() / 1000) + 1; // 1 second from now
      await replayProtection.setTemporaryBlock(user1.address, blockUntil);
      
      // Wait for block to expire
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      expect(await replayProtection.isTemporarilyBlocked(user1.address)).to.be.false;
    });
  });

  describe("Operation Checks", function () {
    it("Should allow operation for unblocked address", async function () {
      expect(await replayProtection.canOperate(user1.address)).to.be.true;
    });

    it("Should not allow operation for blocked address", async function () {
      await replayProtection.blockAddress(user1.address);
      expect(await replayProtection.canOperate(user1.address)).to.be.false;
    });

    it("Should not allow operation for temporarily blocked address", async function () {
      const blockUntil = Math.floor(Date.now() / 1000) + 3600;
      await replayProtection.setTemporaryBlock(user1.address, blockUntil);
      expect(await replayProtection.canOperate(user1.address)).to.be.false;
    });

    it("Should allow operation after temporary block expires", async function () {
      const blockUntil = Math.floor(Date.now() / 1000) + 1;
      await replayProtection.setTemporaryBlock(user1.address, blockUntil);
      
      // Wait for block to expire
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      expect(await replayProtection.canOperate(user1.address)).to.be.true;
    });
  });

  describe("Pause Functionality", function () {
    it("Should allow owner to pause", async function () {
      await replayProtection.pause();
      expect(await replayProtection.paused()).to.be.true;
    });

    it("Should not allow non-owner to pause", async function () {
      await expect(
        replayProtection.connect(user1).pause()
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });

    it("Should prevent operations when paused", async function () {
      await replayProtection.pause();
      
      await expect(
        replayProtection.useNonce(user1.address, 1)
      ).to.be.revertedWith("Pausable: paused");
    });

    it("Should allow owner to unpause", async function () {
      await replayProtection.pause();
      await replayProtection.unpause();
      expect(await replayProtection.paused()).to.be.false;
    });
  });
});
