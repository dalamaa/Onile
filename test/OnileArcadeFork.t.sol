// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../contracts/OnileArcade.sol";
import "../contracts/OnileDemoUSDT.sol";
import "../contracts/mocks/MockRandomness.sol";
import "./TestBase.sol";

/// @notice Run with:
/// forge test --match-contract OnileArcadeForkTest --fork-url "$X_LAYER_RPC_URL" -vv
///
/// The test is intentionally a no-op when no fork is supplied so the default
/// local suite remains free of network assumptions. With the fork flag, the
/// deployed mainnet TapeOut processor is used directly; only the token and
/// randomness source are local test fixtures.
contract OnileArcadeForkTest is TestBase {
    address internal constant ALICE = address(0xA11CE);
    address internal constant BOB = address(0xB0B);
    address internal constant TREASURY = address(0xFEE);
    address internal constant PROCESSOR = 0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF;
    uint256 internal constant STAKE = 10_000;
    bytes32 internal constant MATCH_SETTLED = keccak256("MatchSettled(uint256,uint8,uint256,address,address,uint256,uint256,uint256,uint256,uint256,uint8,uint256,uint256,uint256,uint256,bytes32,uint256,address,uint256,uint256,uint256,uint256,uint256)");

    OnileDemoUSDT internal token;
    OnileArcade internal arcade;
    MockRandomness internal randomness;
    bool internal forkReady;

    function setUp() public {
        forkReady = PROCESSOR.code.length != 0;
        if (!forkReady) return;
        token = new OnileDemoUSDT();
        randomness = new MockRandomness(bytes32(uint256(123456789)));
        arcade = new OnileArcade(address(token), PROCESSOR, TREASURY, 500, address(randomness));
        vm.prank(ALICE);
        token.faucet();
        vm.prank(BOB);
        token.faucet();
        vm.prank(ALICE);
        token.approve(address(arcade), type(uint256).max);
        vm.prank(BOB);
        token.approve(address(arcade), type(uint256).max);
    }

    function testAllFourGamesUseLiveTapeOutProcessor() public {
        if (!forkReady) return;
        _play(arcade.GAME_EXACT(), 1, 2);
        _play(arcade.GAME_CLOSEST(), 50, 50);
        _play(arcade.GAME_HIGHER_LOWER(), 1, 2);
        _play(arcade.GAME_DICE(), 0, 0);
    }

    function testExactGuessLifecycleAgainstLiveTapeOut() public {
        if (forkReady) _play(arcade.GAME_EXACT(), 1, 2);
    }

    function testClosestGuessLifecycleAgainstLiveTapeOut() public {
        if (forkReady) _play(arcade.GAME_CLOSEST(), 50, 50);
    }

    function testHigherLowerLifecycleAgainstLiveTapeOut() public {
        if (forkReady) _play(arcade.GAME_HIGHER_LOWER(), 1, 2);
    }

    function testDiceDuelLifecycleAgainstLiveTapeOut() public {
        if (forkReady) _play(arcade.GAME_DICE(), 0, 0);
    }

    function _play(uint8 game, uint256 choiceA, uint256 choiceB) internal {
        vm.prank(ALICE);
        uint256 matchId = arcade.createMatch(game, STAKE);
        vm.prank(BOB);
        arcade.joinMatch(matchId);
        vm.prank(ALICE);
        arcade.startMatch(matchId);
        OnileArcade.MatchData memory started = arcade.getMatch(matchId);
        if (game == arcade.GAME_EXACT()) {
            choiceA = started.rangeStart;
            choiceB = started.rangeStart + 1;
        }
        bytes32 saltA = bytes32(keccak256(abi.encode(matchId, uint256(11))));
        bytes32 saltB = bytes32(keccak256(abi.encode(matchId, uint256(22))));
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
        arcade.recordRandomness(matchId);
        vm.recordLogs();
        arcade.settle(matchId);
        assertTrue(hasEvent(vm.getRecordedLogs(), MATCH_SETTLED));
        OnileArcade.MatchData memory settled = arcade.getMatch(matchId);
        assertEq(uint8(settled.phase), uint8(OnileArcade.Phase.SETTLED));
        assertTrue(settled.outcome <= arcade.PLAYER_B_WINS());
    }
}
