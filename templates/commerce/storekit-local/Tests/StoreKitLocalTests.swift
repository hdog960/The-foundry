import StoreKit
import StoreKitTest
import XCTest

final class StoreKitLocalTests: XCTestCase {
    private let productID = "com.example.foundry.storekit.fixture.overlay"
    private let askToBuyProductID = "com.example.foundry.storekit.fixture.pending-overlay"

    private func makeSession(askToBuy: Bool = false) throws -> SKTestSession {
        let config = try XCTUnwrap(Bundle.main.url(forResource: "Fixture", withExtension: "storekit"))
        let session = try SKTestSession(contentsOf: config)
        session.resetToDefaultState()
        session.clearTransactions()
        session.disableDialogs = true
        session.askToBuyEnabled = askToBuy
        return session
    }

    private func entitlement(for productID: String) async -> Transaction? {
        for await result in Transaction.currentEntitlements {
            switch result {
            case .verified(let transaction) where transaction.productID == productID:
                XCTAssertEqual(transaction.environment, .xcode)
                if transaction.environment == .xcode && transaction.revocationDate == nil {
                    return transaction
                }
            case .unverified(let transaction, _) where transaction.productID == productID:
                XCTFail("StoreKit returned an unverified entitlement for the local fixture product.")
            default:
                continue
            }
        }
        return nil
    }

    private func waitForEntitlement(for productID: String, present: Bool) async throws -> Transaction? {
        var observed: Transaction?
        for attempt in 0..<20 {
            observed = await entitlement(for: productID)
            if (observed != nil) == present { return observed }
            if attempt < 19 { try await Task.sleep(nanoseconds: 200_000_000) }
        }
        return observed
    }

    private func listenForUpdates() -> Task<Void, Never> {
        Task {
            // Explicit assertions below inspect the transaction before and after delivery.
            for await _ in Transaction.updates {}
        }
    }

    func testPurchaseFinishRestoreAndRefund() async throws {
        let session = try makeSession()
        let updates = listenForUpdates()
        defer {
            updates.cancel()
            session.clearTransactions()
        }

        let products = try await Product.products(for: [productID])
        let product = try XCTUnwrap(products.first)
        XCTAssertEqual(product.id, productID)
        XCTAssertEqual(product.type, .nonConsumable)
        XCTAssertFalse(product.displayPrice.isEmpty)
        let before = await entitlement(for: productID)
        XCTAssertNil(before)

        guard case .success(.verified(let purchase)) = try await product.purchase() else {
            return XCTFail("Expected a verified purchase from the local StoreKit session.")
        }
        XCTAssertEqual(purchase.environment, .xcode)
        XCTAssertEqual(purchase.productID, productID)
        let restoredBeforeFinish = try await waitForEntitlement(for: productID, present: true)
        XCTAssertEqual(restoredBeforeFinish?.id, purchase.id)

        await purchase.finish()
        // Recover a finished purchase from the store after discarding all app-owned state.
        let restoredAfterFinish = try await waitForEntitlement(for: productID, present: true)
        XCTAssertEqual(restoredAfterFinish?.originalID, purchase.originalID)

        let testID = try XCTUnwrap(UInt(exactly: purchase.id))
        try session.refundTransaction(identifier: testID)
        var revoked: Transaction?
        for _ in 0..<20 {
            if case .verified(let event)? = await Transaction.latest(for: productID),
               event.environment == .xcode, event.id == purchase.id, event.revocationDate != nil {
                revoked = event
                break
            }
            try await Task.sleep(nanoseconds: 200_000_000)
        }
        XCTAssertNotNil(revoked?.revocationDate)
        let afterRefund = try await waitForEntitlement(for: productID, present: false)
        XCTAssertNil(afterRefund)
    }

    func testDeclinedAskToBuyDoesNotGrantEntitlement() async throws {
        let session = try makeSession(askToBuy: true)
        let updates = listenForUpdates()
        defer {
            updates.cancel()
            session.clearTransactions()
        }
        let products = try await Product.products(for: [askToBuyProductID])
        let product = try XCTUnwrap(products.first)
        XCTAssertEqual(product.id, askToBuyProductID)

        let result = try await product.purchase()
        guard case .pending = result else {
            return XCTFail("Expected an Xcode Ask to Buy purchase to be pending.")
        }
        let pending = try XCTUnwrap(session.allTransactions().first {
            $0.productIdentifier == askToBuyProductID && $0.pendingAskToBuyConfirmation
        })
        let beforeDecline = await entitlement(for: askToBuyProductID)
        XCTAssertNil(beforeDecline)
        try session.declineAskToBuyTransaction(identifier: pending.identifier)
        let afterDecline = await entitlement(for: askToBuyProductID)
        XCTAssertNil(afterDecline)
        XCTAssertFalse(session.allTransactions().contains {
            $0.identifier == pending.identifier && $0.pendingAskToBuyConfirmation
        })
    }
}
