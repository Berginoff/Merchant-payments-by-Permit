const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ERC20Permit", function () {
  let token;
  let owner;
  let user1;
  let user2;
  
  const tokenName = "Test Token";
  const tokenSymbol = "TEST";
  const decimals = 18;
  const initialSupply = ethers.utils.parseEther("1000000");

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();
    
    const ERC20Permit = await ethers.getContractFactory("ERC20Permit");
    token = await ERC20Permit.deploy(
      tokenName,
      tokenSymbol,
      decimals,
      initialSupply
    );
    await token.deployed();
  });

  describe("Deployment", function () {
    it("Should set the correct name", async function () {
      expect(await token.name()).to.equal(tokenName);
    });

    it("Should set the correct symbol", async function () {
      expect(await token.symbol()).to.equal(tokenSymbol);
    });

    it("Should set the correct decimals", async function () {
      expect(await token.decimals()).to.equal(decimals);
    });

    it("Should mint initial supply to owner", async function () {
      expect(await token.balanceOf(owner.address)).to.equal(initialSupply);
    });

    it("Should set correct domain separator", async function () {
      const domainSeparator = await token.DOMAIN_SEPARATOR();
      expect(domainSeparator).to.not.equal(ethers.constants.HashZero);
    });
  });

  describe("Permit functionality", function () {
    it("Should allow permit approval", async function () {
      const amount = ethers.utils.parseEther("100");
      const deadline = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now
      const nonce = await token.nonces(owner.address);
      
      const domain = {
        name: tokenName,
        version: "1",
        chainId: await owner.getChainId(),
        verifyingContract: token.address
      };
      
      const types = {
        Permit: [
          { name: "owner", type: "address" },
          { name: "spender", type: "address" },
          { name: "value", type: "uint256" },
          { name: "nonce", type: "uint256" },
          { name: "deadline", type: "uint256" }
        ]
      };
      
      const message = {
        owner: owner.address,
        spender: user1.address,
        value: amount,
        nonce: nonce,
        deadline: deadline
      };
      
      const signature = await owner._signTypedData(domain, types, message);
      const { v, r, s } = ethers.utils.splitSignature(signature);
      
      await token.permit(
        owner.address,
        user1.address,
        amount,
        deadline,
        v,
        r,
        s
      );
      
      expect(await token.allowance(owner.address, user1.address)).to.equal(amount);
    });

    it("Should reject expired permit", async function () {
      const amount = ethers.utils.parseEther("100");
      const deadline = Math.floor(Date.now() / 1000) - 3600; // 1 hour ago
      const nonce = await token.nonces(owner.address);
      
      const domain = {
        name: tokenName,
        version: "1",
        chainId: await owner.getChainId(),
        verifyingContract: token.address
      };
      
      const types = {
        Permit: [
          { name: "owner", type: "address" },
          { name: "spender", type: "address" },
          { name: "value", type: "uint256" },
          { name: "nonce", type: "uint256" },
          { name: "deadline", type: "uint256" }
        ]
      };
      
      const message = {
        owner: owner.address,
        spender: user1.address,
        value: amount,
        nonce: nonce,
        deadline: deadline
      };
      
      const signature = await owner._signTypedData(domain, types, message);
      const { v, r, s } = ethers.utils.splitSignature(signature);
      
      await expect(
        token.permit(
          owner.address,
          user1.address,
          amount,
          deadline,
          v,
          r,
          s
        )
      ).to.be.revertedWith("ERC20Permit: expired deadline");
    });
  });

  describe("Minting and Burning", function () {
    it("Should allow owner to mint tokens", async function () {
      const mintAmount = ethers.utils.parseEther("1000");
      await token.mint(user1.address, mintAmount);
      
      expect(await token.balanceOf(user1.address)).to.equal(mintAmount);
    });

    it("Should not allow non-owner to mint", async function () {
      const mintAmount = ethers.utils.parseEther("1000");
      await expect(
        token.connect(user1).mint(user2.address, mintAmount)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });

    it("Should allow users to burn their tokens", async function () {
      const burnAmount = ethers.utils.parseEther("1000");
      await token.connect(user1).burn(burnAmount);
      
      expect(await token.balanceOf(user1.address)).to.equal(0);
    });
  });

  describe("Pause functionality", function () {
    it("Should allow owner to pause", async function () {
      await token.pause();
      expect(await token.paused()).to.be.true;
    });

    it("Should prevent transfers when paused", async function () {
      await token.pause();
      
      await expect(
        token.transfer(user1.address, ethers.utils.parseEther("100"))
      ).to.be.revertedWith("Pausable: paused");
    });

    it("Should allow owner to unpause", async function () {
      await token.pause();
      await token.unpause();
      expect(await token.paused()).to.be.false;
    });
  });
});
