// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../contracts/OnileArcade.sol";
import "../contracts/OnileDemoUSDT.sol";

interface VmTestnetDeploy {
    function envAddress(string calldata key) external returns (address);
    function envUint(string calldata key) external returns (uint256);
    function addr(uint256 privateKey) external returns (address);
    function startBroadcast(uint256 privateKey) external;
    function stopBroadcast() external;
}

contract DeployTestnet {
    VmTestnetDeploy internal constant vm = VmTestnetDeploy(address(uint160(uint256(keccak256("hevm cheat code")))));

    /// @notice Intended for X Layer testnet (chain 1952) with a pre-existing processor.
    function run() external returns (OnileDemoUSDT demoToken, OnileArcade arcade) {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address processor = vm.envAddress("TAPEOUT_PROCESSOR_ADDRESS");
        vm.startBroadcast(deployerKey);
        demoToken = new OnileDemoUSDT();
        arcade = new OnileArcade(address(demoToken), processor, vm.addr(deployerKey), 500, address(0));
        vm.stopBroadcast();
    }
}
