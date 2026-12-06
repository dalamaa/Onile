// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../contracts/OnileArcade.sol";
import "../contracts/OnileDemoUSDT.sol";
import "../contracts/mocks/MockRandomness.sol";
import "../contracts/mocks/MockTapeOut.sol";
import "./TestBase.sol";

contract OnileArcadeTest is TestBase {
    address internal constant ALICE = address(0xA11CE);
    address internal constant BOB = address(0xB0B);
    address internal constant TREASURY = address(0xFEE);
    uint256 internal constant STAKE = 10_000;
    bytes32 internal constant MATCH_SETTLED = keccak256("MatchSettled(uint256,uint8,uint256,address,address,uint256,uint256,uint256,uint256,uint256,uint8,uint256,uint256,uint256,uint256,bytes32,uint256,address,uint256,uint256,uint256,uint256,uint256)");
    bytes32 internal constant MATCH_REFUNDED = keccak256("MatchRefunded(uint256,uint8,uint256,address,address,string,uint256,uint256,uint256)");
    bytes32 internal constant MATCH_FORFEITED = keccak256("MatchForfeited(uint256,uint8,uint256,address,address,address,string,uint256,uint256,uint256)");

    OnileDemoUSDT internal token;
    OnileArcade internal arcade;
    MockTapeOut internal tapeout;
    MockRandomness internal randomness;

    function setUp() public {
        token = new OnileDemoUSDT();
        tapeout = new MockTapeOut();
        randomness = new MockRandomness(bytes32(uint256(123456789)));
        arcade = new OnileArcade(address(token), address(tapeout), TREASURY, 500, address(randomness));

        vm.prank(ALICE);
        token.faucet();
        vm.prank(BOB);
        token.faucet();
        vm.prank(ALICE);
        token.approve(address(arcade), type(uint256).max);
        vm.prank(BOB);
        token.approve(address(arcade), type(uint256).max);
    }

    function testExactGuessSingleCorrectUsesTapeOutAndCommission() public {
        uint256 matchId = _openMatch(arcade.GAME_EXACT());
        OnileArcade.MatchData memory beforeRandom = arcade.getMatch(matchId);
        uint256 target = beforeRandom.rangeStart + _uniform(randomness.seed(), 10, 1) - 1;
        uint256 other = target == beforeRandom.rangeStart ? beforeRandom.rangeStart + 1 : beforeRandom.rangeStart;
        if (other == target) other = beforeRandom.rangeStart + 2;
        bytes32 saltA = bytes32(uint256(11));
        bytes32 saltB = bytes32(uint256(22));
        _submitAndReveal(matchId, arcade.GAME_EXACT(), target, other, saltA, saltB);
        arcade.recordRandomness(matchId);
        vm.recordLogs();
        arcade.settle(matchId);
        assertTrue(hasEvent(vm.getRecordedLogs(), MATCH_SETTLED));
        OnileArcade.MatchData memory afterSettle = arcade.getMatch(matchId);
        assertEq(uint8(afterSettle.phase), uint8(OnileArcade.Phase.SETTLED));
        assertEq(afterSettle.outcome, arcade.PLAYER_A_WINS());
        assertEq(token.balanceOf(TREASURY), 1_000);
    }

    function testExactGuessBothCorrectIsDraw() public {
        uint256 matchId = _openMatch(arcade.GAME_EXACT());
        OnileArcade.MatchData memory beforeRandom = arcade.getMatch(matchId);
        uint256 target = beforeRandom.rangeStart + _uniform(randomness.seed(), 10, 1) - 1;
        _submitAndReveal(matchId, arcade.GAME_EXACT(), target, target, bytes32(uint256(31)), bytes32(uint256(32)));
        arcade.recordRandomness(matchId);
        arcade.settle(matchId);
        assertEq(arcade.getMatch(matchId).outcome, arcade.DRAW());
        assertEq(token.balanceOf(TREASURY), 0);
    }

    function testClosestGuessEqualDistancesDraw() public {
        randomness.setSeed(_seedForTarget(50));
        uint256 matchId = _openMatch(arcade.GAME_CLOSEST());
        _submitAndReveal(matchId, arcade.GAME_CLOSEST(), 25, 75, bytes32(uint256(41)), bytes32(uint256(42)));
        arcade.recordRandomness(matchId);
        arcade.settle(matchId);
        assertEq(arcade.getMatch(matchId).target, 50);
        assertEq(arcade.getMatch(matchId).outcome, arcade.DRAW());
    }

    function testHigherLowerTargetAtReferenceDraws() public {
        randomness.setSeed(_seedForTarget(50));
        uint256 matchId = _openMatch(arcade.GAME_HIGHER_LOWER());
        _submitAndReveal(matchId, arcade.GAME_HIGHER_LOWER(), 1, 2, bytes32(uint256(51)), bytes32(uint256(52)));
        arcade.recordRandomness(matchId);
        arcade.settle(matchId);
        assertEq(arcade.getMatch(matchId).target, 50);
        assertEq(arcade.getMatch(matchId).outcome, arcade.DRAW());
    }

    function testPrematureRevealAndIncorrectCommitmentRevert() public {
        uint256 matchId = _openMatch(arcade.GAME_CLOSEST());
        bytes32 salt = bytes32(uint256(61));
        bytes32 commitment = arcade.commitmentFor(matchId, ALICE, arcade.GAME_CLOSEST(), 50, salt);
        bytes32 bobCommitment = arcade.commitmentFor(matchId, BOB, arcade.GAME_CLOSEST(), 51, bytes32(uint256(62)));
        vm.prank(ALICE);
        arcade.submitCommitment(matchId, commitment);
        vm.prank(BOB);
        arcade.submitCommitment(matchId, bobCommitment);
        vm.prank(ALICE);
        vm.expectRevert(OnileArcade.RevealNotOpen.selector);
        arcade.revealChoice(matchId, 50, salt);
        vm.warp(block.timestamp + 61);
        vm.prank(ALICE);
        vm.expectRevert(OnileArcade.InvalidCommitment.selector);
        arcade.revealChoice(matchId, 49, salt);
    }

    function testTapeOutFailureBlocksSettlementAndEnablesSafeRefund() public {
        uint256 matchId = _openMatch(arcade.GAME_CLOSEST());
        _submitAndReveal(matchId, arcade.GAME_CLOSEST(), 1, 100, bytes32(uint256(71)), bytes32(uint256(72)));
        arcade.recordRandomness(matchId);
        tapeout.setShouldRevert(true);
        vm.expectRevert(OnileArcade.RefereeUnavailable.selector);
        arcade.settle(matchId);
        vm.warp(block.timestamp + arcade.REFEREE_FAIL_GRACE() + arcade.REVEAL_WINDOW() + 1);
        arcade.claimRefereeFailureRefund(matchId);
        assertEq(uint8(arcade.getMatch(matchId).phase), uint8(OnileArcade.Phase.REFUNDED));
    }

    function testTapeOutOutputControlsAuthoritativeOutcome() public {
        uint256 matchId = _openMatch(arcade.GAME_EXACT());
        OnileArcade.MatchData memory beforeRandom = arcade.getMatch(matchId);
        uint256 target = beforeRandom.rangeStart + _uniform(randomness.seed(), 10, 1) - 1;
        uint256 other = target == beforeRandom.rangeStart ? beforeRandom.rangeStart + 1 : beforeRandom.rangeStart;
        _submitAndReveal(matchId, arcade.GAME_EXACT(), target, other, bytes32(uint256(73)), bytes32(uint256(74)));
        arcade.recordRandomness(matchId);
        tapeout.setForceZero(true);
        arcade.settle(matchId);
        assertEq(arcade.getMatch(matchId).outcome, arcade.DRAW());
    }

    function testUnfundedCancellationAfterTenMinutes() public {
        uint8 diceGame = arcade.GAME_DICE();
        vm.prank(ALICE);
        uint256 matchId = arcade.createMatch(diceGame, STAKE);
        vm.warp(block.timestamp + arcade.JOIN_TIMEOUT() + 1);
        vm.prank(ALICE);
        arcade.cancelUnfunded(matchId);
        assertEq(uint8(arcade.getMatch(matchId).phase), uint8(OnileArcade.Phase.CANCELLED));
    }

    function testMissingSubmitterForfeitsAfterRevealDeadline() public {
        uint256 matchId = _openMatch(arcade.GAME_DICE());
        bytes32 salt = bytes32(uint256(81));
        bytes32 commitment = arcade.commitmentFor(matchId, ALICE, arcade.GAME_DICE(), 0, salt);
        vm.prank(ALICE);
        arcade.submitCommitment(matchId, commitment);
        OnileArcade.MatchData memory state = arcade.getMatch(matchId);
        vm.warp(state.revealDeadline + 1);
        vm.recordLogs();
        arcade.claimForfeit(matchId);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertTrue(hasEvent(logs, MATCH_FORFEITED));
        assertTrue(hasEvent(logs, MATCH_SETTLED));
        assertEq(uint8(arcade.getMatch(matchId).phase), uint8(OnileArcade.Phase.FORFEITED));
        assertEq(token.balanceOf(ALICE), 100_000_000 - STAKE + 19_000);
    }

    function testDoubleSettlementReverts() public {
        uint256 matchId = _openMatch(arcade.GAME_CLOSEST());
        _submitAndReveal(matchId, arcade.GAME_CLOSEST(), 50, 50, bytes32(uint256(91)), bytes32(uint256(92)));
        arcade.recordRandomness(matchId);
        arcade.settle(matchId);
        vm.expectRevert(OnileArcade.InvalidPhase.selector);
        arcade.settle(matchId);
    }

    function testInactivityRefundReturnsBothStakes() public {
        uint256 matchId = _openMatch(arcade.GAME_CLOSEST());
        OnileArcade.MatchData memory state = arcade.getMatch(matchId);
        vm.warp(state.lastActivity + arcade.INACTIVITY_TIMEOUT() + 1);
        vm.recordLogs();
        arcade.claimInactivityRefund(matchId);
        assertTrue(hasEvent(vm.getRecordedLogs(), MATCH_REFUNDED));
        assertEq(uint8(arcade.getMatch(matchId).phase), uint8(OnileArcade.Phase.REFUNDED));
        assertEq(token.balanceOf(ALICE), 100_000_000 - STAKE + STAKE);
        assertEq(token.balanceOf(BOB), 100_000_000 - STAKE + STAKE);
    }

    function testPlayerHistoryIsRecordedOnChain() public {
        uint256 matchId = _openMatch(arcade.GAME_DICE());
        uint256[] memory aliceIds = arcade.getPlayerMatchIds(ALICE);
        uint256[] memory bobIds = arcade.getPlayerMatchIds(BOB);
        assertEq(aliceIds.length, 1);
        assertEq(bobIds.length, 1);
        assertEq(aliceIds[0], matchId);
        assertEq(bobIds[0], matchId);
    }

    function testInvalidChoiceCannotReachReferee() public {
        uint256 matchId = _openMatch(arcade.GAME_HIGHER_LOWER());
        bytes32 saltA = bytes32(uint256(101));
        bytes32 saltB = bytes32(uint256(102));
        bytes32 commitmentA = arcade.commitmentFor(matchId, ALICE, arcade.GAME_HIGHER_LOWER(), 1, saltA);
        bytes32 commitmentB = arcade.commitmentFor(matchId, BOB, arcade.GAME_HIGHER_LOWER(), 2, saltB);
        vm.prank(ALICE);
        arcade.submitCommitment(matchId, commitmentA);
        vm.prank(BOB);
        arcade.submitCommitment(matchId, commitmentB);
        OnileArcade.MatchData memory state = arcade.getMatch(matchId);
        vm.warp(state.submissionDeadline + 1);
        vm.expectRevert(OnileArcade.InvalidChoice.selector);
        vm.prank(ALICE);
        arcade.revealChoice(matchId, 3, saltA);
    }

    function _openMatch(uint8 game) internal returns (uint256 matchId) {
        vm.prank(ALICE);
        matchId = arcade.createMatch(game, STAKE);
        vm.prank(BOB);
        arcade.joinMatch(matchId);
        vm.prank(ALICE);
        arcade.startMatch(matchId);
    }

    function _submitAndReveal(
        uint256 matchId,
        uint8 game,
        uint256 choiceA,
        uint256 choiceB,
        bytes32 saltA,
        bytes32 saltB
    ) internal {
        bytes32 commitmentA = arcade.commitmentFor(matchId, ALICE, game, choiceA, saltA);
        bytes32 commitmentB = arcade.commitmentFor(matchId, BOB, game, choiceB, saltB);
        vm.prank(ALICE);
        arcade.submitCommitment(matchId, commitmentA);
        vm.prank(BOB);
        arcade.submitCommitment(matchId, commitmentB);
        OnileArcade.MatchData memory state = arcade.getMatch(matchId);
        vm.warp(state.submissionDeadline + 1);
        vm.prank(ALICE);
        arcade.revealChoice(matchId, choiceA, saltA);
        vm.prank(BOB);
        arcade.revealChoice(matchId, choiceB, saltB);
    }

    function _uniform(bytes32 seed, uint256 upper, uint256 salt) internal pure returns (uint256) {
        uint256 max = type(uint256).max;
        uint256 cutoff = max - (max % upper);
        for (uint256 attempt = 0; attempt < 8; attempt++) {
            uint256 candidate = uint256(keccak256(abi.encode(seed, salt, attempt)));
            if (candidate < cutoff) return (candidate % upper) + 1;
        }
        revert();
    }

    function _seedForTarget(uint256 target) internal pure returns (bytes32) {
        for (uint256 value = 1; value < 10_000; value++) {
            bytes32 seed = bytes32(value);
            if (_uniform(seed, 100, 1) == target) return seed;
        }
        revert("seed not found");
    }
}
