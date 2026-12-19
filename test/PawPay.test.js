const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

const REVIEW = 120;
const GRACE = 120;
const PRICE = ethers.parseEther("1");

const Status = { Funded: 0n, Completed: 1n, Released: 2n, Refunded: 3n, Disputed: 4n, Resolved: 5n };

describe("PawPay", function () {
  async function deployFixture() {
    const [owner, sitter, arbiter, stranger] = await ethers.getSigners();
    const PawPay = await ethers.getContractFactory("PawPay");
    const pawpay = await PawPay.deploy(arbiter.address, REVIEW, GRACE);
    await pawpay.waitForDeployment();
    return { pawpay, owner, sitter, arbiter, stranger };
  }

  // Booking #1: starts in 60 s, ends 120 s later.
  async function bookedFixture() {
    const ctx = await deployFixture();
    const now = await time.latest();
    const start = now + 60;
    const end = start + 120;
    await ctx.pawpay.connect(ctx.owner).createBooking(ctx.sitter.address, start, end, "Biscuit", { value: PRICE });
    return { ...ctx, id: 1n, start, end };
  }

  // Booking #1 marked complete by the caregiver during the job.
  async function completedFixture() {
    const ctx = await bookedFixture();
    await time.increaseTo(ctx.start + 10);
    await ctx.pawpay.connect(ctx.sitter).markCompleted(ctx.id);
    const completedAt = (await ctx.pawpay.getBooking(ctx.id)).completedAt;
    return { ...ctx, completedAt: Number(completedAt) };
  }

  describe("deployment", function () {
    it("stores the arbiter and periods", async function () {
      const { pawpay, arbiter } = await loadFixture(deployFixture);
      expect(await pawpay.arbiter()).to.equal(arbiter.address);
      expect(await pawpay.reviewPeriod()).to.equal(REVIEW);
      expect(await pawpay.gracePeriod()).to.equal(GRACE);
      expect(await pawpay.bookingCount()).to.equal(0);
    });

    it("rejects a zero arbiter", async function () {
      const PawPay = await ethers.getContractFactory("PawPay");
      await expect(PawPay.deploy(ethers.ZeroAddress, REVIEW, GRACE)).to.be.revertedWithCustomError(
        PawPay,
        "InvalidInput"
      );
    });
  });

  describe("createBooking", function () {
    it("locks ETH in the contract and stores the right fields", async function () {
      const { pawpay, owner, sitter } = await loadFixture(deployFixture);
      const now = await time.latest();
      const start = now + 60;
      const end = start + 3600;

      { const tx = pawpay.connect(owner).createBooking(sitter.address, start, end, "Biscuit", { value: PRICE });
      await expect(tx)
        .to.emit(pawpay, "BookingCreated")
        .withArgs(1, owner.address, sitter.address, PRICE);
      await expect(tx).to.changeEtherBalances([owner, pawpay], [-PRICE, PRICE]); }

      const b = await pawpay.getBooking(1);
      expect(b.owner).to.equal(owner.address);
      expect(b.sitter).to.equal(sitter.address);
      expect(b.amount).to.equal(PRICE);
      expect(b.startTime).to.equal(start);
      expect(b.endTime).to.equal(end);
      expect(b.completedAt).to.equal(0);
      expect(b.status).to.equal(Status.Funded);
      expect(b.petName).to.equal("Biscuit");
      expect(await pawpay.bookingCount()).to.equal(1);
    });

    it("rejects bad bookings", async function () {
      const { pawpay, owner, sitter } = await loadFixture(deployFixture);
      const now = await time.latest();
      const start = now + 60;
      const end = start + 120;
      const c = pawpay.connect(owner);

      // no ETH
      await expect(c.createBooking(sitter.address, start, end, "A")).to.be.revertedWithCustomError(
        pawpay,
        "InvalidInput"
      );
      // booking yourself
      await expect(
        c.createBooking(owner.address, start, end, "A", { value: PRICE })
      ).to.be.revertedWithCustomError(pawpay, "InvalidInput");
      // zero sitter
      await expect(
        c.createBooking(ethers.ZeroAddress, start, end, "A", { value: PRICE })
      ).to.be.revertedWithCustomError(pawpay, "InvalidInput");
      // end before start
      await expect(
        c.createBooking(sitter.address, start, start - 1, "A", { value: PRICE })
      ).to.be.revertedWithCustomError(pawpay, "InvalidInput");
      // end equal to start
      await expect(
        c.createBooking(sitter.address, start, start, "A", { value: PRICE })
      ).to.be.revertedWithCustomError(pawpay, "InvalidInput");
      // start in the past
      await expect(
        c.createBooking(sitter.address, now - 10, end, "A", { value: PRICE })
      ).to.be.revertedWithCustomError(pawpay, "InvalidInput");
    });

    it("keeps the arbiter out of bookings", async function () {
      const { pawpay, owner, sitter, arbiter } = await loadFixture(deployFixture);
      const now = await time.latest();
      const start = now + 60;
      const end = start + 120;
      // the arbiter can't book a caregiver
      await expect(
        pawpay.connect(arbiter).createBooking(sitter.address, start, end, "A", { value: PRICE })
      ).to.be.revertedWithCustomError(pawpay, "InvalidInput");
      // and can't be booked as the caregiver
      await expect(
        pawpay.connect(owner).createBooking(arbiter.address, start, end, "A", { value: PRICE })
      ).to.be.revertedWithCustomError(pawpay, "InvalidInput");
      expect(await pawpay.bookingCount()).to.equal(0);
    });

    it("getBooking rejects unknown ids", async function () {
      const { pawpay } = await loadFixture(bookedFixture);
      await expect(pawpay.getBooking(0)).to.be.revertedWithCustomError(pawpay, "InvalidInput");
      await expect(pawpay.getBooking(2)).to.be.revertedWithCustomError(pawpay, "InvalidInput");
    });
  });

  describe("happy path", function () {
    it("caregiver completes, owner confirms, caregiver is paid", async function () {
      const { pawpay, owner, sitter, id, start } = await loadFixture(bookedFixture);
      await time.increaseTo(start + 10);

      await expect(pawpay.connect(sitter).markCompleted(id)).to.emit(pawpay, "BookingCompleted").withArgs(id);
      const b = await pawpay.getBooking(id);
      expect(b.status).to.equal(Status.Completed);
      expect(b.completedAt).to.be.greaterThan(0);

      { const tx = pawpay.connect(owner).confirmAndRelease(id);
      await expect(tx)
        .to.emit(pawpay, "PaymentReleased")
        .withArgs(id, sitter.address, PRICE);
      await expect(tx).to.changeEtherBalances([pawpay, sitter], [-PRICE, PRICE]); }
      expect((await pawpay.getBooking(id)).status).to.equal(Status.Released);
    });
  });

  describe("cancelBooking", function () {
    it("owner cancels before start and is refunded", async function () {
      const { pawpay, owner, id } = await loadFixture(bookedFixture);
      { const tx = pawpay.connect(owner).cancelBooking(id);
      await expect(tx)
        .to.emit(pawpay, "BookingRefunded")
        .withArgs(id, owner.address, PRICE);
      await expect(tx).to.changeEtherBalances([pawpay, owner], [-PRICE, PRICE]); }
      expect((await pawpay.getBooking(id)).status).to.equal(Status.Refunded);
    });

    it("owner cannot cancel once the job has started", async function () {
      const { pawpay, owner, id, start } = await loadFixture(bookedFixture);
      await time.increaseTo(start);
      await expect(pawpay.connect(owner).cancelBooking(id)).to.be.revertedWithCustomError(pawpay, "TooLate");
    });
  });

  describe("cancelJob", function () {
    it("caregiver cancels the job and the owner is refunded", async function () {
      const { pawpay, owner, sitter, id } = await loadFixture(bookedFixture);
      { const tx = pawpay.connect(sitter).cancelJob(id);
      await expect(tx)
        .to.emit(pawpay, "BookingRefunded")
        .withArgs(id, owner.address, PRICE);
      await expect(tx).to.changeEtherBalances([pawpay, owner, sitter], [-PRICE, PRICE, 0]); }
      expect((await pawpay.getBooking(id)).status).to.equal(Status.Refunded);
    });

    it("caregiver can also cancel the job while it is in progress", async function () {
      const { pawpay, owner, sitter, id, start } = await loadFixture(bookedFixture);
      await time.increaseTo(start + 5);
      await expect(pawpay.connect(sitter).cancelJob(id)).to.changeEtherBalances([pawpay, owner], [-PRICE, PRICE]);
    });

    it("caregiver cannot cancel the job after marking complete", async function () {
      const { pawpay, sitter, id } = await loadFixture(completedFixture);
      await expect(pawpay.connect(sitter).cancelJob(id))
        .to.be.revertedWithCustomError(pawpay, "WrongStatus")
        .withArgs(Status.Completed);
    });
  });

  describe("markCompleted", function () {
    it("caregiver cannot mark complete before the start", async function () {
      const { pawpay, sitter, id } = await loadFixture(bookedFixture);
      await expect(pawpay.connect(sitter).markCompleted(id)).to.be.revertedWithCustomError(pawpay, "TooEarly");
    });

    it("caregiver can still mark complete after the end, inside the grace period", async function () {
      const { pawpay, sitter, id, end } = await loadFixture(bookedFixture);
      await time.increaseTo(end + GRACE - 5);
      await expect(pawpay.connect(sitter).markCompleted(id)).to.emit(pawpay, "BookingCompleted");
    });
  });

  describe("claimPayment", function () {
    it("owner silent: caregiver claims after the review period, not before", async function () {
      const { pawpay, sitter, id, completedAt } = await loadFixture(completedFixture);

      await expect(pawpay.connect(sitter).claimPayment(id)).to.be.revertedWithCustomError(pawpay, "TooEarly");

      await time.increaseTo(completedAt + REVIEW);
      { const tx = pawpay.connect(sitter).claimPayment(id);
      await expect(tx)
        .to.emit(pawpay, "PaymentReleased")
        .withArgs(id, sitter.address, PRICE);
      await expect(tx).to.changeEtherBalances([pawpay, sitter], [-PRICE, PRICE]); }
      expect((await pawpay.getBooking(id)).status).to.equal(Status.Released);
    });

    it("owner can still confirm after the review period", async function () {
      const { pawpay, owner, sitter, id, completedAt } = await loadFixture(completedFixture);
      await time.increaseTo(completedAt + REVIEW + 30);
      await expect(pawpay.connect(owner).confirmAndRelease(id)).to.changeEtherBalance(sitter, PRICE);
    });
  });

  describe("claimRefund", function () {
    it("caregiver never completes: owner refunds after end + grace, not before", async function () {
      const { pawpay, owner, sitter, id, end } = await loadFixture(bookedFixture);

      await time.increaseTo(end);
      await expect(pawpay.connect(owner).claimRefund(id)).to.be.revertedWithCustomError(pawpay, "TooEarly");

      await time.increaseTo(end + GRACE);
      await expect(pawpay.connect(sitter).markCompleted(id)).to.be.revertedWithCustomError(pawpay, "TooLate");

      { const tx = pawpay.connect(owner).claimRefund(id);
      await expect(tx)
        .to.emit(pawpay, "BookingRefunded")
        .withArgs(id, owner.address, PRICE);
      await expect(tx).to.changeEtherBalances([pawpay, owner], [-PRICE, PRICE]); }
      expect((await pawpay.getBooking(id)).status).to.equal(Status.Refunded);

      // caregiver can't complete afterwards either
      await expect(pawpay.connect(sitter).markCompleted(id))
        .to.be.revertedWithCustomError(pawpay, "WrongStatus")
        .withArgs(Status.Refunded);
    });
  });

  describe("disputes", function () {
    it("dispute during the review period, arbiter splits 70/30 with exact balances", async function () {
      const { pawpay, owner, sitter, arbiter, id } = await loadFixture(completedFixture);

      await expect(pawpay.connect(owner).raiseDispute(id)).to.emit(pawpay, "DisputeRaised").withArgs(id, owner.address);
      expect((await pawpay.getBooking(id)).status).to.equal(Status.Disputed);

      // money is frozen: nobody can pay out while disputed
      await expect(pawpay.connect(owner).confirmAndRelease(id))
        .to.be.revertedWithCustomError(pawpay, "WrongStatus")
        .withArgs(Status.Disputed);

      const toSitter = (PRICE * 7000n) / 10000n;
      const toOwner = PRICE - toSitter;
      { const tx = pawpay.connect(arbiter).resolveDispute(id, 7000);
      await expect(tx)
        .to.emit(pawpay, "DisputeResolved")
        .withArgs(id, toSitter, toOwner);
      await expect(tx).to.changeEtherBalances([pawpay, sitter, owner, arbiter], [-PRICE, toSitter, toOwner, 0]); }
      expect(toSitter).to.equal(ethers.parseEther("0.7"));
      expect(toOwner).to.equal(ethers.parseEther("0.3"));
      expect((await pawpay.getBooking(id)).status).to.equal(Status.Resolved);
    });

    it("caregiver can raise a dispute once the job has started", async function () {
      const { pawpay, sitter, id, start } = await loadFixture(bookedFixture);
      await expect(pawpay.connect(sitter).raiseDispute(id)).to.be.revertedWithCustomError(pawpay, "TooEarly");
      await time.increaseTo(start);
      await expect(pawpay.connect(sitter).raiseDispute(id)).to.emit(pawpay, "DisputeRaised").withArgs(id, sitter.address);
    });

    it("dispute is refused after the review period", async function () {
      const { pawpay, owner, id, completedAt } = await loadFixture(completedFixture);
      await time.increaseTo(completedAt + REVIEW);
      await expect(pawpay.connect(owner).raiseDispute(id)).to.be.revertedWithCustomError(pawpay, "TooLate");
    });

    it("all-to-owner and all-to-caregiver splits only send non-zero amounts", async function () {
      const { pawpay, owner, sitter, arbiter, id } = await loadFixture(completedFixture);
      await pawpay.connect(sitter).raiseDispute(id);
      { const tx = pawpay.connect(arbiter).resolveDispute(id, 0);
      await expect(tx)
        .to.emit(pawpay, "DisputeResolved")
        .withArgs(id, 0, PRICE);
      await expect(tx).to.changeEtherBalances([owner, sitter], [PRICE, 0]); }
    });

    it("rejects bps above 10000", async function () {
      const { pawpay, owner, arbiter, id } = await loadFixture(completedFixture);
      await pawpay.connect(owner).raiseDispute(id);
      await expect(pawpay.connect(arbiter).resolveDispute(id, 10001)).to.be.revertedWithCustomError(
        pawpay,
        "InvalidInput"
      );
    });

    it("cannot dispute a finished booking", async function () {
      const { pawpay, owner, id } = await loadFixture(completedFixture);
      await pawpay.connect(owner).confirmAndRelease(id);
      await expect(pawpay.connect(owner).raiseDispute(id))
        .to.be.revertedWithCustomError(pawpay, "WrongStatus")
        .withArgs(Status.Released);
    });
  });

  describe("access control", function () {
    it("only the owner can cancel, confirm or claim a refund", async function () {
      const { pawpay, sitter, stranger, id, end } = await loadFixture(bookedFixture);
      for (const who of [sitter, stranger]) {
        await expect(pawpay.connect(who).cancelBooking(id)).to.be.revertedWithCustomError(pawpay, "NotOwner");
        await expect(pawpay.connect(who).confirmAndRelease(id)).to.be.revertedWithCustomError(pawpay, "NotOwner");
      }
      await time.increaseTo(end + GRACE);
      for (const who of [sitter, stranger]) {
        await expect(pawpay.connect(who).claimRefund(id)).to.be.revertedWithCustomError(pawpay, "NotOwner");
      }
    });

    it("only the caregiver can cancel the job, mark complete or claim payment", async function () {
      const { pawpay, owner, stranger, id, start } = await loadFixture(bookedFixture);
      await time.increaseTo(start + 1);
      for (const who of [owner, stranger]) {
        await expect(pawpay.connect(who).cancelJob(id)).to.be.revertedWithCustomError(pawpay, "NotSitter");
        await expect(pawpay.connect(who).markCompleted(id)).to.be.revertedWithCustomError(pawpay, "NotSitter");
        await expect(pawpay.connect(who).claimPayment(id)).to.be.revertedWithCustomError(pawpay, "NotSitter");
      }
    });

    it("only participants can raise a dispute", async function () {
      const { pawpay, stranger, arbiter, id, start } = await loadFixture(bookedFixture);
      await time.increaseTo(start + 1);
      for (const who of [stranger, arbiter]) {
        await expect(pawpay.connect(who).raiseDispute(id)).to.be.revertedWithCustomError(pawpay, "NotParticipant");
      }
    });

    it("only the arbiter can resolve a dispute", async function () {
      const { pawpay, owner, sitter, stranger, id } = await loadFixture(completedFixture);
      await pawpay.connect(owner).raiseDispute(id);
      for (const who of [owner, sitter, stranger]) {
        await expect(pawpay.connect(who).resolveDispute(id, 5000)).to.be.revertedWithCustomError(
          pawpay,
          "NotArbiter"
        );
      }
    });

    it("arbiter cannot resolve a booking that is not disputed", async function () {
      const { pawpay, arbiter, id } = await loadFixture(bookedFixture);
      await expect(pawpay.connect(arbiter).resolveDispute(id, 5000))
        .to.be.revertedWithCustomError(pawpay, "WrongStatus")
        .withArgs(Status.Funded);
    });
  });

  describe("no double payout", function () {
    it("a released booking cannot be paid or refunded again", async function () {
      const { pawpay, owner, sitter, id, completedAt } = await loadFixture(completedFixture);
      await pawpay.connect(owner).confirmAndRelease(id);
      await time.increaseTo(completedAt + REVIEW);
      await expect(pawpay.connect(owner).confirmAndRelease(id)).to.be.revertedWithCustomError(pawpay, "WrongStatus");
      await expect(pawpay.connect(sitter).claimPayment(id)).to.be.revertedWithCustomError(pawpay, "WrongStatus");
      await expect(pawpay.connect(owner).claimRefund(id)).to.be.revertedWithCustomError(pawpay, "WrongStatus");
      await expect(pawpay.connect(sitter).cancelJob(id)).to.be.revertedWithCustomError(pawpay, "WrongStatus");
    });

    it("a refunded booking cannot be refunded again", async function () {
      const { pawpay, owner, sitter, id } = await loadFixture(bookedFixture);
      await pawpay.connect(owner).cancelBooking(id);
      await expect(pawpay.connect(owner).cancelBooking(id)).to.be.revertedWithCustomError(pawpay, "WrongStatus");
      await expect(pawpay.connect(sitter).cancelJob(id)).to.be.revertedWithCustomError(pawpay, "WrongStatus");
    });

    it("a resolved dispute cannot be resolved again", async function () {
      const { pawpay, owner, arbiter, id } = await loadFixture(completedFixture);
      await pawpay.connect(owner).raiseDispute(id);
      await pawpay.connect(arbiter).resolveDispute(id, 7000);
      await expect(pawpay.connect(arbiter).resolveDispute(id, 7000))
        .to.be.revertedWithCustomError(pawpay, "WrongStatus")
        .withArgs(Status.Resolved);
    });
  });
});
