// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @title PawPay
/// @notice Escrow for pet-sitting bookings. The owner's payment is locked when they
///         book and is only released by the rules below.
contract PawPay {
    enum Status {
        Funded,    // 0  money locked, job not marked complete yet
        Completed, // 1  caregiver marked the job complete, review period running
        Released,  // 2  caregiver paid
        Refunded,  // 3  owner refunded
        Disputed,  // 4  money frozen until the arbiter decides
        Resolved   // 5  arbiter split the money
    }

    struct Booking {
        address owner;
        address sitter;
        uint256 amount;
        uint64 startTime;
        uint64 endTime;
        uint64 completedAt;
        Status status;
        string petName;
    }

    address public immutable arbiter;
    uint64 public immutable reviewPeriod;
    uint64 public immutable gracePeriod;

    /// @notice Number of bookings created. Booking ids run from 1 to bookingCount.
    uint256 public bookingCount;
    mapping(uint256 => Booking) private _bookings;

    uint256 private _locked = 1;

    event BookingCreated(uint256 indexed id, address indexed owner, address indexed sitter, uint256 amount);
    event BookingCompleted(uint256 indexed id);
    event PaymentReleased(uint256 indexed id, address indexed sitter, uint256 amount);
    event BookingRefunded(uint256 indexed id, address indexed owner, uint256 amount);
    event DisputeRaised(uint256 indexed id, address indexed by);
    event DisputeResolved(uint256 indexed id, uint256 toSitter, uint256 toOwner);

    error NotOwner();
    error NotSitter();
    error NotArbiter();
    error NotParticipant();
    error WrongStatus(Status current);
    error TooEarly();
    error TooLate();
    error InvalidInput();
    error TransferFailed();

    modifier nonReentrant() {
        if (_locked != 1) revert TransferFailed();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(address arbiter_, uint64 reviewPeriod_, uint64 gracePeriod_) {
        if (arbiter_ == address(0)) revert InvalidInput();
        arbiter = arbiter_;
        reviewPeriod = reviewPeriod_;
        gracePeriod = gracePeriod_;
    }

    // ---------------------------------------------------------------- owner

    /// @notice Book a caregiver and lock the payment (msg.value) in escrow.
    function createBooking(address sitter, uint64 startTime, uint64 endTime, string calldata petName)
        external
        payable
        returns (uint256 id)
    {
        if (msg.value == 0) revert InvalidInput();
        if (sitter == address(0) || sitter == msg.sender) revert InvalidInput();
        // The arbiter judges disputes, so it can never be a party to a booking.
        if (msg.sender == arbiter || sitter == arbiter) revert InvalidInput();
        if (startTime < block.timestamp) revert InvalidInput();
        if (endTime <= startTime) revert InvalidInput();

        id = ++bookingCount;
        _bookings[id] = Booking({
            owner: msg.sender,
            sitter: sitter,
            amount: msg.value,
            startTime: startTime,
            endTime: endTime,
            completedAt: 0,
            status: Status.Funded,
            petName: petName
        });

        emit BookingCreated(id, msg.sender, sitter, msg.value);
    }

    /// @notice Owner cancels before the job starts. Full refund.
    function cancelBooking(uint256 id) external nonReentrant {
        Booking storage b = _get(id);
        if (msg.sender != b.owner) revert NotOwner();
        _requireStatus(b, Status.Funded);
        if (block.timestamp >= b.startTime) revert TooLate();

        b.status = Status.Refunded;
        emit BookingRefunded(id, b.owner, b.amount);
        _send(b.owner, b.amount);
    }

    /// @notice Owner confirms the job and pays the caregiver.
    function confirmAndRelease(uint256 id) external nonReentrant {
        Booking storage b = _get(id);
        if (msg.sender != b.owner) revert NotOwner();
        _requireStatus(b, Status.Completed);

        b.status = Status.Released;
        emit PaymentReleased(id, b.sitter, b.amount);
        _send(b.sitter, b.amount);
    }

    /// @notice Caregiver never marked the job complete: owner refunds after end + grace.
    function claimRefund(uint256 id) external nonReentrant {
        Booking storage b = _get(id);
        if (msg.sender != b.owner) revert NotOwner();
        _requireStatus(b, Status.Funded);
        if (block.timestamp < uint256(b.endTime) + gracePeriod) revert TooEarly();

        b.status = Status.Refunded;
        emit BookingRefunded(id, b.owner, b.amount);
        _send(b.owner, b.amount);
    }

    // ------------------------------------------------------------ caregiver

    /// @notice Caregiver cancels a job that is still funded. Full refund to the owner.
    function cancelJob(uint256 id) external nonReentrant {
        Booking storage b = _get(id);
        if (msg.sender != b.sitter) revert NotSitter();
        _requireStatus(b, Status.Funded);

        b.status = Status.Refunded;
        emit BookingRefunded(id, b.owner, b.amount);
        _send(b.owner, b.amount);
    }

    /// @notice Caregiver marks the job complete, which starts the owner's review period.
    function markCompleted(uint256 id) external {
        Booking storage b = _get(id);
        if (msg.sender != b.sitter) revert NotSitter();
        _requireStatus(b, Status.Funded);
        if (block.timestamp < b.startTime) revert TooEarly();
        if (block.timestamp >= uint256(b.endTime) + gracePeriod) revert TooLate();

        b.status = Status.Completed;
        b.completedAt = uint64(block.timestamp);
        emit BookingCompleted(id);
    }

    /// @notice Owner stayed silent through the review period: caregiver claims payment.
    function claimPayment(uint256 id) external nonReentrant {
        Booking storage b = _get(id);
        if (msg.sender != b.sitter) revert NotSitter();
        _requireStatus(b, Status.Completed);
        if (block.timestamp < uint256(b.completedAt) + reviewPeriod) revert TooEarly();

        b.status = Status.Released;
        emit PaymentReleased(id, b.sitter, b.amount);
        _send(b.sitter, b.amount);
    }

    // -------------------------------------------------------------- disputes

    /// @notice Either side freezes the money for the arbiter. Allowed once the job has
    ///         started (Funded) or during the review period (Completed).
    function raiseDispute(uint256 id) external {
        Booking storage b = _get(id);
        if (msg.sender != b.owner && msg.sender != b.sitter) revert NotParticipant();

        if (b.status == Status.Funded) {
            if (block.timestamp < b.startTime) revert TooEarly();
        } else if (b.status == Status.Completed) {
            if (block.timestamp >= uint256(b.completedAt) + reviewPeriod) revert TooLate();
        } else {
            revert WrongStatus(b.status);
        }

        b.status = Status.Disputed;
        emit DisputeRaised(id, msg.sender);
    }

    /// @notice Arbiter splits the frozen money. sitterShareBps is the caregiver's share
    ///         in basis points (0 = all to owner, 10000 = all to caregiver).
    function resolveDispute(uint256 id, uint256 sitterShareBps) external nonReentrant {
        Booking storage b = _get(id);
        if (msg.sender != arbiter) revert NotArbiter();
        _requireStatus(b, Status.Disputed);
        if (sitterShareBps > 10_000) revert InvalidInput();

        uint256 toSitter = (b.amount * sitterShareBps) / 10_000;
        uint256 toOwner = b.amount - toSitter;

        b.status = Status.Resolved;
        emit DisputeResolved(id, toSitter, toOwner);
        if (toSitter > 0) _send(b.sitter, toSitter);
        if (toOwner > 0) _send(b.owner, toOwner);
    }

    // ----------------------------------------------------------------- views

    function getBooking(uint256 id) external view returns (Booking memory) {
        return _get(id);
    }

    // -------------------------------------------------------------- internal

    function _get(uint256 id) private view returns (Booking storage b) {
        if (id == 0 || id > bookingCount) revert InvalidInput();
        b = _bookings[id];
    }

    function _requireStatus(Booking storage b, Status expected) private view {
        if (b.status != expected) revert WrongStatus(b.status);
    }

    function _send(address to, uint256 amount) private {
        (bool ok, ) = payable(to).call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
