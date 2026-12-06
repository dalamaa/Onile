// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../contracts/OnileArcade.sol";
import "../contracts/OnileDemoUSDT.sol";

interface VmDeploy {
    function envAddress(string calldata key)
        external returns (address);

    function startBroadcast() external;
    function stopBroadcast() external;
}

contract DeployOnile {
    VmDeploy internal constant vm = VmDeploy(
        address(uint160(uint256(
            keccak256("hevm cheat code")
        )))
    );

    function run() external returns (
        OnileDemoUSDT demoToken,
        OnileArcade arcade
    ) {
        address processor = vm.envAddress(
            "TAPEOUT_PROCESSOR_ADDRESS"
        );

        address deployer = vm.envAddress(
            "DEPLOYER_ADDRESS"
        );

        vm.startBroadcast();

        demoToken = new OnileDemoUSDT();

        arcade = new OnileArcade(
            address(demoToken),
            processor,
            deployer,
            500,
            address(0)
        );

        vm.stopBroadcast();
    }
}
