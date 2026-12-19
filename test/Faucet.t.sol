// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {FaucetToken} from "../src/FaucetToken.sol";
import {Faucet} from "../src/Faucet.sol";

contract FaucetTest is Test {
    FaucetToken token;
    Faucet faucet;
    address alice = makeAddr("alice");

    function setUp() public {
        token = new FaucetToken(1_000_000e18);
        faucet = new Faucet(token);
        token.transfer(address(faucet), 1_000e18);
    }

    function test_ClaimOnce() public {
        vm.prank(alice);
        faucet.claim();
        assertEq(token.balanceOf(alice), faucet.AMOUNT());
    }

    function test_RevertWhen_ClaimTooEarly() public {
        vm.startPrank(alice);
        faucet.claim();
        vm.expectRevert(abi.encodeWithSelector(Faucet.TooSoon.selector, block.timestamp + 1 days));
        faucet.claim();
    }

    function test_ClaimAfterCooldown() public {
        vm.startPrank(alice);
        faucet.claim();
        vm.warp(block.timestamp + 1 days);
        faucet.claim();
        assertEq(token.balanceOf(alice), 2 * faucet.AMOUNT());
    }

    function test_RevertWhen_FaucetEmpty() public {
        Faucet empty = new Faucet(token);
        vm.prank(alice);
        vm.expectRevert(Faucet.FaucetEmpty.selector);
        empty.claim();
    }

    // Attack: cooldown can't be shaved by even 1 second (passes today, guards regressions)
    function test_RevertWhen_ClaimOneSecondEarly() public {
        vm.startPrank(alice);
        faucet.claim();
        uint256 availableAt = block.timestamp + 1 days;
        vm.warp(availableAt - 1);
        vm.expectRevert(abi.encodeWithSelector(Faucet.TooSoon.selector, availableAt));
        faucet.claim();
    }

    // Attack: Sybil. One actor, many fresh addresses, same day. EXPECTED TO FAIL until a global cap exists.
    function test_Sybil_CannotDrainFaucetInOneDay() public {
        for (uint160 i = 1; i <= 10; i++) {
            vm.prank(address(0xBAD0000 + i));
            try faucet.claim() {} catch {}
        }
        // faucet started with 1000e18; no single day should empty more than half
        assertGe(token.balanceOf(address(faucet)), 500e18, "Sybil drained >50% in one day");
    }

    // Cap blocks the 4th claimant today, and the window reopens after 24h
    function test_DailyCapResetsAfterWindow() public {
        for (uint160 i = 1; i <= 3; i++) {
            vm.prank(address(0xCAFE0000 + i));
            faucet.claim();
        }
        address late = address(0xCAFE0004);
        vm.prank(late);
        vm.expectRevert(Faucet.DailyCapReached.selector);
        faucet.claim();

        vm.warp(block.timestamp + 1 days);
        vm.prank(late);
        faucet.claim();
        assertEq(token.balanceOf(late), faucet.AMOUNT());
    }
}
