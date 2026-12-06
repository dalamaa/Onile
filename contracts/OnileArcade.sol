// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./interfaces.sol";
import "./TapeOutAdapter.sol";

/// @title Onile Arcade
/// @notice Two-player escrow and TapeOut-refereed games for a valueless demo token.
contract OnileArcade {
    uint8 public constant GAME_EXACT = 0;
    uint8 public constant GAME_CLOSEST = 1;
    uint8 public constant GAME_HIGHER_LOWER = 2;
    uint8 public constant GAME_DICE = 3;

    uint8 public constant DRAW = 0;
    uint8 public constant PLAYER_A_WINS = 1;
    uint8 public constant PLAYER_B_WINS = 2;
    uint8 public constant INVALID = 3;
    uint256 public constant ROUND = 1;
    uint256 public constant RULE_VERSION = 1;

    uint256 public constant MIN_STAKE = 10_000; // 0.01 otUSDT, assuming six decimals
    uint256 public constant JOIN_TIMEOUT = 10 minutes;
    uint256 public constant SUBMISSION_WINDOW = 60 seconds;
    uint256 public constant REVEAL_WINDOW = 2 minutes;
    uint256 public constant INACTIVITY_TIMEOUT = 1 hours;
    uint256 public constant REFEREE_FAIL_GRACE = 10 minutes;
    uint256 public constant RANDOMNESS_BLOCK_OFFSET = 40;
    uint256 public constant TAPEOUT_CALL_GAS = 250_000;

    uint256 public constant XOR_CIRCUIT = 4;
    uint256 public constant AND_CIRCUIT = 1;
    uint256 public constant OR_CIRCUIT = 2;
    uint256 public constant NAND_CIRCUIT = 3;
    uint256 public constant MAJORITY_3_CIRCUIT = 6;
    uint256 public constant ANY_OF_3_CIRCUIT = 10;
    uint256 public constant TWO_BIT_ADDER_CIRCUIT = 13;

    enum Phase {
        LOBBY,
        SUBMISSION,
        REVEAL,
        AWAITING_RANDOMNESS,
        SETTLED,
        CANCELLED,
        REFUNDED,
        FORFEITED
    }

    struct MatchData {
        address playerA;
        address playerB;
        uint8 game;
        Phase phase;
        uint256 stake;
        uint256 createdAt;
        uint256 fundedAt;
        uint256 submissionDeadline;
        uint256 revealDeadline;
        uint256 randomnessBlock;
        uint256 lastActivity;
        bytes32 commitmentA;
        bytes32 commitmentB;
        uint256 choiceA;
        uint256 choiceB;
        bool submittedA;
        bool submittedB;
        bool revealedA;
        bool revealedB;
        bool randomnessRecorded;
        bytes32 randomSeed;
        uint256 rangeStart;
        uint256 target;
        uint256 dieA;
        uint256 dieB;
        uint8 outcome;
        uint256 settledAt;
    }

    IERC20Minimal public immutable token;
    ITapeOutProcessor public immutable processor;
    IRandomnessSource public immutable randomnessSource;
    address public immutable feeRecipient;
    uint256 public immutable commissionBps;

    uint256 public nextMatchId = 1;
    mapping(uint256 => MatchData) public matches;
    uint256[] private _allMatchIds;
    mapping(address => uint256[]) private _playerMatchIds;
    uint256 private _locked = 1;

    error InvalidGame();
    error InvalidStake();
    error InvalidPhase();
    error UnauthorizedPlayer();
    error MatchNotFunded();
    error JoinWindowClosed();
    error SubmissionClosed();
    error SubmissionNotClosed();
    error RevealNotOpen();
    error RevealWindowClosed();
    error InvalidChoice();
    error InvalidCommitment();
    error AlreadySubmitted();
    error AlreadyRevealed();
    error RandomnessNotReady();
    error RandomnessUnavailable();
    error RefereeUnavailable();
    error RefereeInvalid();
    error NotInactive();
    error NothingToForfeit();
    error TransferFailed();
    error Reentrancy();

    event MatchCreated(uint256 indexed matchId, address indexed playerA, uint8 game, uint256 stake);
    event PlayerJoined(uint256 indexed matchId, address indexed playerB);
    event MatchStarted(uint256 indexed matchId, uint256 submissionDeadline, uint256 randomnessBlock, uint256 rangeStart);
    event CommitmentSubmitted(uint256 indexed matchId, address indexed player, bytes32 commitment);
    event ChoiceRevealed(uint256 indexed matchId, address indexed player, uint256 choice);
    event RandomnessRecorded(uint256 indexed matchId, bytes32 indexed seed, uint256 sourceBlock, string source);
    event RefereeEvaluated(
        uint256 indexed matchId,
        uint8 game,
        uint256 round,
        uint8 outcome,
        address indexed processorAddress,
        uint256 xorCircuit,
        uint256 andCircuit,
        uint256 orCircuit,
        uint256 nandCircuit,
        uint256 target,
        uint256 dieA,
        uint256 dieB,
        uint256 choiceA,
        uint256 choiceB,
        bytes32 randomSeed,
        uint256 ruleVersion
    );
    event TapeOutEvaluation(
        uint256 indexed matchId,
        uint256 indexed circuitId,
        bytes inputs,
        bytes outputs
    );
    event MatchSettled(
        uint256 indexed matchId,
        uint8 game,
        uint256 round,
        address indexed playerA,
        address indexed playerB,
        uint256 choiceA,
        uint256 choiceB,
        uint256 target,
        uint256 dieA,
        uint256 dieB,
        uint8 outcome,
        uint256 pot,
        uint256 commission,
        uint256 payoutA,
        uint256 payoutB,
        bytes32 randomSeed,
        uint256 randomnessBlock,
        address processorAddress,
        uint256 xorCircuit,
        uint256 andCircuit,
        uint256 orCircuit,
        uint256 nandCircuit,
        uint256 ruleVersion
    );
    event MatchRefunded(
        uint256 indexed matchId,
        uint8 game,
        uint256 round,
        address indexed playerA,
        address indexed playerB,
        string reason,
        uint256 refundA,
        uint256 refundB,
        uint256 ruleVersion
    );
    event MatchForfeited(
        uint256 indexed matchId,
        uint8 game,
        uint256 round,
        address indexed winner,
        address playerA,
        address playerB,
        string reason,
        uint256 payout,
        uint256 commission,
        uint256 ruleVersion
    );

    constructor(
        address tokenAddress,
        address processorAddress,
        address feeRecipientAddress,
        uint256 commissionBpsValue,
        address randomnessSourceAddress
    ) {
        require(tokenAddress != address(0) && processorAddress != address(0), "zero dependency");
        require(feeRecipientAddress != address(0), "zero fee recipient");
        require(commissionBpsValue <= 1_000, "commission too high");
        token = IERC20Minimal(tokenAddress);
        processor = ITapeOutProcessor(processorAddress);
        feeRecipient = feeRecipientAddress;
        commissionBps = commissionBpsValue;
        randomnessSource = IRandomnessSource(randomnessSourceAddress);
    }

    modifier nonReentrant() {
        if (_locked != 1) revert Reentrancy();
        _locked = 2;
        _;
        _locked = 1;
    }

    function createMatch(uint8 game, uint256 stake) external nonReentrant returns (uint256 matchId) {
        if (game > GAME_DICE) revert InvalidGame();
        if (stake < MIN_STAKE) revert InvalidStake();
        _safeTransferFrom(msg.sender, address(this), stake);
        matchId = nextMatchId++;
        matches[matchId] = MatchData({
            playerA: msg.sender,
            playerB: address(0),
            game: game,
            phase: Phase.LOBBY,
            stake: stake,
            createdAt: block.timestamp,
            fundedAt: 0,
            submissionDeadline: 0,
            revealDeadline: 0,
            randomnessBlock: 0,
            lastActivity: block.timestamp,
            commitmentA: bytes32(0),
            commitmentB: bytes32(0),
            choiceA: 0,
            choiceB: 0,
            submittedA: false,
            submittedB: false,
            revealedA: false,
            revealedB: false,
            randomnessRecorded: false,
            randomSeed: bytes32(0),
            rangeStart: 0,
            target: 0,
            dieA: 0,
            dieB: 0,
            outcome: INVALID,
            settledAt: 0
        });
        _allMatchIds.push(matchId);
        _playerMatchIds[msg.sender].push(matchId);
        emit MatchCreated(matchId, msg.sender, game, stake);
    }

    function joinMatch(uint256 matchId) external nonReentrant {
        MatchData storage m = _match(matchId);
        if (m.phase != Phase.LOBBY || m.playerB != address(0)) revert InvalidPhase();
        if (block.timestamp > m.createdAt + JOIN_TIMEOUT) revert JoinWindowClosed();
        if (msg.sender == m.playerA) revert UnauthorizedPlayer();
        _safeTransferFrom(msg.sender, address(this), m.stake);
        m.playerB = msg.sender;
        m.fundedAt = block.timestamp;
        m.lastActivity = block.timestamp;
        _playerMatchIds[msg.sender].push(matchId);
        emit PlayerJoined(matchId, msg.sender);
    }

    function startMatch(uint256 matchId) external {
        MatchData storage m = _match(matchId);
        if (m.phase != Phase.LOBBY) revert InvalidPhase();
        if (m.playerB == address(0)) revert MatchNotFunded();
        if (msg.sender != m.playerA && msg.sender != m.playerB) revert UnauthorizedPlayer();
        m.phase = Phase.SUBMISSION;
        m.submissionDeadline = block.timestamp + SUBMISSION_WINDOW;
        m.revealDeadline = m.submissionDeadline + REVEAL_WINDOW;
        m.randomnessBlock = block.number + RANDOMNESS_BLOCK_OFFSET;
        m.lastActivity = block.timestamp;
        if (m.game == GAME_EXACT) {
            bytes32 rangeEntropy = keccak256(abi.encode(blockhash(block.number - 1), matchId, "range"));
            m.rangeStart = _uniform(rangeEntropy, 91, 0);
        }
        emit MatchStarted(matchId, m.submissionDeadline, m.randomnessBlock, m.rangeStart);
    }

    function cancelUnfunded(uint256 matchId) external nonReentrant {
        MatchData storage m = _match(matchId);
        if (m.phase != Phase.LOBBY || m.playerB != address(0)) revert InvalidPhase();
        if (msg.sender != m.playerA) revert UnauthorizedPlayer();
        if (block.timestamp <= m.createdAt + JOIN_TIMEOUT) revert JoinWindowClosed();
        m.phase = Phase.CANCELLED;
        _safeTransfer(m.playerA, m.stake);
        emit MatchRefunded(
            matchId,
            m.game,
            ROUND,
            m.playerA,
            m.playerB,
            "join-timeout",
            m.stake,
            0,
            RULE_VERSION
        );
    }

    function submitCommitment(uint256 matchId, bytes32 commitment) external {
        MatchData storage m = _match(matchId);
        if (m.phase != Phase.SUBMISSION) revert InvalidPhase();
        if (block.timestamp >= m.submissionDeadline) revert SubmissionClosed();
        if (commitment == bytes32(0)) revert InvalidCommitment();
        if (msg.sender == m.playerA) {
            if (m.submittedA) revert AlreadySubmitted();
            m.commitmentA = commitment;
            m.submittedA = true;
        } else if (msg.sender == m.playerB) {
            if (m.submittedB) revert AlreadySubmitted();
            m.commitmentB = commitment;
            m.submittedB = true;
        } else {
            revert UnauthorizedPlayer();
        }
        m.lastActivity = block.timestamp;
        emit CommitmentSubmitted(matchId, msg.sender, commitment);
    }

    function revealChoice(uint256 matchId, uint256 choice, bytes32 salt) external {
        MatchData storage m = _match(matchId);
        if (m.phase != Phase.SUBMISSION && m.phase != Phase.REVEAL) revert InvalidPhase();
        if (block.timestamp < m.submissionDeadline) revert RevealNotOpen();
        if (block.timestamp > m.revealDeadline) revert RevealWindowClosed();
        if (!_validChoice(m, choice)) revert InvalidChoice();
        bytes32 expected = keccak256(abi.encode(matchId, uint256(1), msg.sender, m.game, choice, salt));

        if (msg.sender == m.playerA) {
            if (!m.submittedA || m.revealedA) revert AlreadyRevealed();
            if (expected != m.commitmentA) revert InvalidCommitment();
            m.choiceA = choice;
            m.revealedA = true;
        } else if (msg.sender == m.playerB) {
            if (!m.submittedB || m.revealedB) revert AlreadyRevealed();
            if (expected != m.commitmentB) revert InvalidCommitment();
            m.choiceB = choice;
            m.revealedB = true;
        } else {
            revert UnauthorizedPlayer();
        }

        m.phase = m.revealedA && m.revealedB ? Phase.AWAITING_RANDOMNESS : Phase.REVEAL;
        m.lastActivity = block.timestamp;
        emit ChoiceRevealed(matchId, msg.sender, choice);
    }

    function recordRandomness(uint256 matchId) external nonReentrant {
        MatchData storage m = _match(matchId);
        if (m.phase != Phase.AWAITING_RANDOMNESS || !m.revealedA || !m.revealedB) revert InvalidPhase();
        if (m.randomnessRecorded) revert InvalidPhase();
        bytes32 seed;
        if (address(randomnessSource) != address(0)) {
            bool ready;
            (seed, ready) = randomnessSource.randomness(matchId, m.randomnessBlock);
            if (!ready || seed == bytes32(0)) revert RandomnessUnavailable();
        } else {
            if (block.number <= m.randomnessBlock || block.number - m.randomnessBlock > 256) {
                revert RandomnessNotReady();
            }
            bytes32 blockEntropy = blockhash(m.randomnessBlock);
            if (blockEntropy == bytes32(0)) revert RandomnessUnavailable();
            seed = keccak256(abi.encode(blockEntropy, matchId, uint256(1)));
        }
        m.randomSeed = seed;
        m.randomnessRecorded = true;
        if (m.game == GAME_EXACT) {
            m.target = m.rangeStart + _uniform(seed, 10, 1) - 1;
        } else if (m.game == GAME_CLOSEST || m.game == GAME_HIGHER_LOWER) {
            m.target = _uniform(seed, 100, 1);
        } else if (m.game == GAME_DICE) {
            m.dieA = _uniform(seed, 6, 1);
            m.dieB = _uniform(seed, 6, 2);
        }
        m.lastActivity = block.timestamp;
        emit RandomnessRecorded(matchId, seed, m.randomnessBlock, address(randomnessSource) == address(0) ? "BLOCKHASH_DEMO" : "EXTERNAL_SOURCE");
    }

    function settle(uint256 matchId) external nonReentrant {
        MatchData storage m = _match(matchId);
        if (m.phase != Phase.AWAITING_RANDOMNESS || !m.randomnessRecorded || !m.revealedA || !m.revealedB) {
            revert InvalidPhase();
        }
        uint8 decision = _evaluate(matchId, m);
        if (decision == INVALID) {
            revert RefereeInvalid();
        }
        m.outcome = decision;
        emit RefereeEvaluated(
            matchId,
            m.game,
            ROUND,
            decision,
            address(processor),
            XOR_CIRCUIT,
            AND_CIRCUIT,
            OR_CIRCUIT,
            NAND_CIRCUIT,
            m.target,
            m.dieA,
            m.dieB,
            m.choiceA,
            m.choiceB,
            m.randomSeed,
            RULE_VERSION
        );
        _settlePayout(m, matchId, decision);
    }

    /// @notice Separate safe path when TapeOut or randomness cannot complete.
    function claimRefereeFailureRefund(uint256 matchId) external nonReentrant {
        MatchData storage m = _match(matchId);
        if (m.phase != Phase.AWAITING_RANDOMNESS) revert InvalidPhase();
        if (block.timestamp <= m.revealDeadline + REFEREE_FAIL_GRACE) revert RevealWindowClosed();
        _refund(m, matchId, "referee-or-randomness-timeout");
    }

    /// @notice Refunds an inactive funded match where nobody completed a reveal.
    function claimInactivityRefund(uint256 matchId) external nonReentrant {
        MatchData storage m = _match(matchId);
        if (m.phase != Phase.SUBMISSION && m.phase != Phase.REVEAL && m.phase != Phase.AWAITING_RANDOMNESS) {
            revert InvalidPhase();
        }
        if (block.timestamp < m.lastActivity + INACTIVITY_TIMEOUT) revert NotInactive();
        if (m.revealedA || m.revealedB) revert InvalidPhase();
        _refund(m, matchId, "inactivity");
    }

    /// @notice Forfeits a player who failed to submit or reveal after the applicable deadline.
    function claimForfeit(uint256 matchId) external nonReentrant {
        MatchData storage m = _match(matchId);
        if (m.phase != Phase.SUBMISSION && m.phase != Phase.REVEAL) revert InvalidPhase();
        if (block.timestamp <= m.revealDeadline) revert RevealWindowClosed();
        address winner;
        if (m.revealedA && !m.revealedB) winner = m.playerA;
        else if (m.revealedB && !m.revealedA) winner = m.playerB;
        else if (m.submittedA && !m.submittedB) winner = m.playerA;
        else if (m.submittedB && !m.submittedA) winner = m.playerB;
        else revert NothingToForfeit();
        m.phase = Phase.FORFEITED;
        m.outcome = winner == m.playerA ? PLAYER_A_WINS : PLAYER_B_WINS;
        m.settledAt = block.timestamp;
        uint256 pot = m.stake * 2;
        uint256 commission = (pot * commissionBps) / 10_000;
        uint256 payout = pot - commission;
        _safeTransfer(winner, payout);
        if (commission != 0) _safeTransfer(feeRecipient, commission);
        emit MatchForfeited(
            matchId,
            m.game,
            ROUND,
            winner,
            m.playerA,
            m.playerB,
            "missing-submit-or-reveal",
            payout,
            commission,
            RULE_VERSION
        );
        _emitMatchSettled(m, matchId, m.outcome, pot, commission, winner == m.playerA ? payout : 0, winner == m.playerB ? payout : 0);
    }

    function getMatch(uint256 matchId) external view returns (MatchData memory) {
        return _match(matchId);
    }

    function getAllMatchIds() external view returns (uint256[] memory) {
        return _allMatchIds;
    }

    function getPlayerMatchIds(address player) external view returns (uint256[] memory) {
        return _playerMatchIds[player];
    }

    function commitmentFor(
        uint256 matchId,
        address player,
        uint8 game,
        uint256 choice,
        bytes32 salt
    ) external pure returns (bytes32) {
        return keccak256(abi.encode(matchId, uint256(1), player, game, choice, salt));
    }

    function _settlePayout(MatchData storage m, uint256 matchId, uint8 decision) internal {
        m.phase = Phase.SETTLED;
        m.settledAt = block.timestamp;
        uint256 pot = m.stake * 2;
        uint256 commission = 0;
        uint256 payoutA = 0;
        uint256 payoutB = 0;
        if (decision == DRAW) {
            payoutA = m.stake;
            payoutB = m.stake;
            _safeTransfer(m.playerA, payoutA);
            _safeTransfer(m.playerB, payoutB);
        } else if (decision == PLAYER_A_WINS) {
            commission = (pot * commissionBps) / 10_000;
            payoutA = pot - commission;
            _safeTransfer(m.playerA, payoutA);
            if (commission != 0) _safeTransfer(feeRecipient, commission);
        } else if (decision == PLAYER_B_WINS) {
            commission = (pot * commissionBps) / 10_000;
            payoutB = pot - commission;
            _safeTransfer(m.playerB, payoutB);
            if (commission != 0) _safeTransfer(feeRecipient, commission);
        } else {
            revert RefereeInvalid();
        }
        _emitMatchSettled(m, matchId, decision, pot, commission, payoutA, payoutB);
    }

    function _refund(MatchData storage m, uint256 matchId, string memory reason) internal {
        m.phase = Phase.REFUNDED;
        m.outcome = DRAW;
        m.settledAt = block.timestamp;
        _safeTransfer(m.playerA, m.stake);
        _safeTransfer(m.playerB, m.stake);
        emit MatchRefunded(
            matchId,
            m.game,
            ROUND,
            m.playerA,
            m.playerB,
            reason,
            m.stake,
            m.stake,
            RULE_VERSION
        );
    }

    function _emitMatchSettled(
        MatchData storage m,
        uint256 matchId,
        uint8 decision,
        uint256 pot,
        uint256 commission,
        uint256 payoutA,
        uint256 payoutB
    ) internal {
        emit MatchSettled(
            matchId,
            m.game,
            ROUND,
            m.playerA,
            m.playerB,
            m.choiceA,
            m.choiceB,
            m.target,
            m.dieA,
            m.dieB,
            decision,
            pot,
            commission,
            payoutA,
            payoutB,
            m.randomSeed,
            m.randomnessBlock,
            address(processor),
            XOR_CIRCUIT,
            AND_CIRCUIT,
            OR_CIRCUIT,
            NAND_CIRCUIT,
            RULE_VERSION
        );
    }

    function _evaluate(uint256 matchId, MatchData storage m) internal returns (uint8) {
        if (m.game == GAME_EXACT) {
            if (m.target < m.rangeStart || m.target > m.rangeStart + 9 || m.choiceA < m.rangeStart || m.choiceA > m.rangeStart + 9 || m.choiceB < m.rangeStart || m.choiceB > m.rangeStart + 9) {
                return INVALID;
            }
            bool aCorrect = _equal7(matchId, m.choiceA, m.target);
            bool bCorrect = _equal7(matchId, m.choiceB, m.target);
            return _outcomeFromCorrect(matchId, aCorrect, bCorrect, _equal7(matchId, m.choiceA, m.choiceB));
        }
        if (m.game == GAME_CLOSEST) {
            if (m.target < 1 || m.target > 100 || m.choiceA < 1 || m.choiceA > 100 || m.choiceB < 1 || m.choiceB > 100) return INVALID;
            uint256 distanceA = m.choiceA > m.target ? m.choiceA - m.target : m.target - m.choiceA;
            uint256 distanceB = m.choiceB > m.target ? m.choiceB - m.target : m.target - m.choiceB;
            if (_equal7(matchId, m.choiceA, m.choiceB) || _equal7(matchId, distanceA, distanceB)) return DRAW;
            bool aCloser = _lessThan7(matchId, distanceA, distanceB);
            return aCloser ? PLAYER_A_WINS : PLAYER_B_WINS;
        }
        if (m.game == GAME_HIGHER_LOWER) {
            if (m.target < 1 || m.target > 100 || m.choiceA < 1 || m.choiceA > 2 || m.choiceB < 1 || m.choiceB > 2) return INVALID;
            if (_equal7(matchId, m.target, 50) || _equal7(matchId, m.choiceA, m.choiceB)) return DRAW;
            bool targetHigher = _lessThan7(matchId, 50, m.target);
            uint256 expected = targetHigher ? 1 : 2;
            bool aCorrect = _equal7(matchId, m.choiceA, expected);
            bool bCorrect = _equal7(matchId, m.choiceB, expected);
            return _outcomeFromCorrect(matchId, aCorrect, bCorrect, false);
        }
        if (m.game == GAME_DICE) {
            if (m.dieA < 1 || m.dieA > 6 || m.dieB < 1 || m.dieB > 6) return INVALID;
            if (_equal7(matchId, m.dieA, m.dieB)) return DRAW;
            bool aLower = _lessThan7(matchId, m.dieA, m.dieB);
            return aLower ? PLAYER_B_WINS : PLAYER_A_WINS;
        }
        return INVALID;
    }

    function _outcomeFromCorrect(uint256 matchId, bool aCorrect, bool bCorrect, bool identical) internal returns (uint8) {
        bool bothCorrect = _and(matchId, aCorrect, bCorrect);
        bool eitherCorrect = _or(matchId, aCorrect, bCorrect);
        bool exactlyOne = _xor(matchId, aCorrect, bCorrect);
        if (identical || bothCorrect || !eitherCorrect || !exactlyOne) return DRAW;
        return aCorrect ? PLAYER_A_WINS : PLAYER_B_WINS;
    }

    function _equal7(uint256 matchId, uint256 a, uint256 b) internal returns (bool) {
        bool mismatch = false;
        for (uint256 bit = 0; bit < 7; bit++) {
            mismatch = _or(matchId, mismatch, _xor(matchId, ((a >> bit) & 1) == 1, ((b >> bit) & 1) == 1));
        }
        return _not(matchId, mismatch);
    }

    function _lessThan7(uint256 matchId, uint256 a, uint256 b) internal returns (bool less) {
        bool equal = true;
        for (uint256 bit = 7; bit > 0; bit--) {
            uint256 index = bit - 1;
            bool aBit = ((a >> index) & 1) == 1;
            bool bBit = ((b >> index) & 1) == 1;
            bool aLessHere = _and(matchId, _not(matchId, aBit), bBit);
            bool sameHere = _not(matchId, _xor(matchId, aBit, bBit));
            less = _or(matchId, less, _and(matchId, equal, aLessHere));
            equal = _and(matchId, equal, sameHere);
        }
    }

    function _and(uint256 matchId, bool a, bool b) internal returns (bool result) {
        (result,,) = _evalBitResult(matchId, AND_CIRCUIT, a, b);
    }

    function _or(uint256 matchId, bool a, bool b) internal returns (bool result) {
        (result,,) = _evalBitResult(matchId, OR_CIRCUIT, a, b);
    }

    function _xor(uint256 matchId, bool a, bool b) internal returns (bool result) {
        (result,,) = _evalBitResult(matchId, XOR_CIRCUIT, a, b);
    }

    function _not(uint256 matchId, bool a) internal returns (bool result) {
        (result,,) = _evalBitResult(matchId, NAND_CIRCUIT, a, a);
    }

    function _evalBitResult(uint256 matchId, uint256 circuitId, bool a, bool b)
        internal
        returns (bool result, bytes memory packed, bytes memory output)
    {
        (result, packed, output) = TapeOutAdapter.evalBit(processor, TAPEOUT_CALL_GAS, circuitId, a, b);
        emit TapeOutEvaluation(matchId, circuitId, packed, output);
        if (output.length != 1 || uint8(output[0]) > 1) revert RefereeUnavailable();
    }

    function _validChoice(MatchData storage m, uint256 choice) internal view returns (bool) {
        if (m.game == GAME_EXACT) return choice >= m.rangeStart && choice <= m.rangeStart + 9;
        if (m.game == GAME_CLOSEST) return choice >= 1 && choice <= 100;
        if (m.game == GAME_HIGHER_LOWER) return choice == 1 || choice == 2;
        return m.game == GAME_DICE && choice == 0;
    }

    function _uniform(bytes32 seed, uint256 upper, uint256 salt) internal pure returns (uint256) {
        uint256 max = type(uint256).max;
        uint256 cutoff = max - (max % upper);
        for (uint256 attempt = 0; attempt < 8; attempt++) {
            uint256 candidate = uint256(keccak256(abi.encode(seed, salt, attempt)));
            if (candidate < cutoff) return (candidate % upper) + 1;
        }
        revert RandomnessUnavailable();
    }

    function _match(uint256 matchId) internal view returns (MatchData storage m) {
        m = matches[matchId];
        if (m.playerA == address(0)) revert InvalidPhase();
    }

    function _safeTransferFrom(address from, address to, uint256 amount) internal {
        (bool success, bytes memory data) = address(token).call(
            abi.encodeWithSelector(IERC20Minimal.transferFrom.selector, from, to, amount)
        );
        if (!success || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }

    function _safeTransfer(address to, uint256 amount) internal {
        (bool success, bytes memory data) = address(token).call(
            abi.encodeWithSelector(IERC20Minimal.transfer.selector, to, amount)
        );
        if (!success || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }
}
